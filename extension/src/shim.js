// Runs in the page's MAIN world, before Meet's own scripts.
//
// Wraps getUserMedia so the stream Meet receives is the one the Botonera engine
// produces. The engine lives in the extension's isolated world; the two worlds
// can't share JS objects, but they do share DOM nodes, so the real stream is
// handed over on a <video> element's srcObject and the processed one comes back
// the same way. Event dispatch is synchronous, so the swap is too.
(() => {
  'use strict';

  const proto = globalThis.MediaDevices && MediaDevices.prototype;
  if (!proto || !proto.getUserMedia || proto.getUserMedia.__botonera) return;
  const nativeGetUserMedia = proto.getUserMedia;

  function handOff(real) {
    const carrier = document.createElement('video');
    carrier.muted = true;
    carrier.style.display = 'none';
    carrier.srcObject = real;
    document.documentElement.appendChild(carrier);
    try {
      carrier.dispatchEvent(new CustomEvent('botonera:stream', { bubbles: true }));
      const out = carrier.srcObject;
      return out && out !== real ? out : null;
    } finally {
      carrier.srcObject = null;
      carrier.remove();
    }
  }

  // Makes a processed track behave like the device track it stands in for:
  // Meet reads settings and labels off it, and stopping it must release the
  // real device (otherwise the camera light stays on).
  function link(fake, real, group) {
    group.count++;
    let stopped = false;
    const nativeStop = fake.stop.bind(fake);
    const nativeClone = fake.clone.bind(fake);

    const release = () => {
      if (--group.count > 0) return;
      real.stop();
      document.dispatchEvent(new CustomEvent('botonera:released'));
    };

    Object.defineProperties(fake, {
      label: { get: () => real.label, configurable: true },
      muted: { get: () => real.muted, configurable: true },
      stop: {
        configurable: true,
        value() {
          if (stopped) return;
          stopped = true;
          nativeStop();
          release();
        },
      },
      clone: { configurable: true, value: () => link(nativeClone(), real, group) },
      getSettings: { configurable: true, value: () => real.getSettings() },
      getCapabilities: { configurable: true, value: () => real.getCapabilities() },
      getConstraints: { configurable: true, value: () => real.getConstraints() },
      applyConstraints: { configurable: true, value: (c) => real.applyConstraints(c) },
    });

    real.addEventListener('ended', () => {
      if (stopped) return;
      stopped = true;
      nativeStop();
      fake.dispatchEvent(new Event('ended'));
      release();
    });
    real.addEventListener('mute', () => fake.dispatchEvent(new Event('mute')));
    real.addEventListener('unmute', () => fake.dispatchEvent(new Event('unmute')));
    return fake;
  }

  async function getUserMedia(constraints) {
    const real = await nativeGetUserMedia.call(this, constraints);
    try {
      const out = handOff(real);
      if (!out) return real;
      const realTracks = real.getTracks();
      const pending = new Set(realTracks);
      for (const track of out.getTracks()) pending.delete(track);
      for (const track of out.getTracks()) {
        if (realTracks.includes(track)) continue;
        const source = [...pending].find((t) => t.kind === track.kind);
        if (!source) continue;
        pending.delete(source);
        link(track, source, { count: 0 });
      }
      return out;
    } catch (err) {
      console.warn('[Botonera] no se pudo interceptar el stream, se usa el original', err);
      return real;
    }
  }
  getUserMedia.__botonera = true;
  proto.getUserMedia = getUserMedia;
})();

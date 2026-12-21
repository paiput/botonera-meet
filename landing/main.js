// Demo de la landing: imita lo que hace la extensión en Meet.
// Los clips se dibujan en un canvas y el sonido se sintetiza, así no hay archivos que cargar.
(() => {
  'use strict';

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  // Exposure es la serif de paisanos.io (ver styles.css); Söhne, la sans.
  const DISPLAY_FONT = 'exposure, Georgia, serif';
  const TEXT_FONT = 'sohne, "Helvetica Neue", Helvetica, Arial, sans-serif';

  const self = document.getElementById('self');
  const canvas = document.getElementById('clip');
  const padsEl = document.getElementById('pads');
  const statusEl = document.getElementById('status');
  const micBadge = document.getElementById('mic-badge');
  const callMic = document.getElementById('call-mic');
  if (!self || !canvas || !padsEl) return;
  const ctx = canvas.getContext('2d');

  // ---------- Sonido ----------

  let audio = null;

  function getAudio() {
    if (!audio) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      const ac = new Ctor();
      const master = ac.createGain();
      master.gain.value = 0.5;
      master.connect(ac.destination);
      audio = { ac, master };
    }
    if (audio.ac.state === 'suspended') audio.ac.resume();
    return audio;
  }

  function noiseBuffer(ac, seconds, fill) {
    const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate * seconds), ac.sampleRate);
    fill(buffer.getChannelData(0), ac.sampleRate);
    return buffer;
  }

  function tone(ac, out, { type = 'sine', from, to = from, start, length, peak }) {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(to, start + length);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    osc.connect(gain).connect(out);
    osc.start(start);
    osc.stop(start + length + 0.05);
  }

  const SOUNDS = {
    aplausos(ac, out, t0) {
      const length = 3.1;
      const buffer = noiseBuffer(ac, length, (data, rate) => {
        const tau = rate * 0.006;
        const burst = Math.floor(rate * 0.03);
        for (let n = 0; n < 520; n++) {
          const at = Math.pow(Math.random(), 0.8) * (length - 0.25);
          const fade = Math.min(1, at / 0.3) * Math.min(1, (length - at) / 1.1);
          const amp = (0.25 + Math.random() * 0.55) * fade;
          const s0 = Math.floor(at * rate);
          for (let i = 0; i < burst && s0 + i < data.length; i++) {
            data[s0 + i] += (Math.random() * 2 - 1) * Math.exp(-i / tau) * amp;
          }
        }
      });
      const src = ac.createBufferSource();
      const band = ac.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 1900;
      band.Q.value = 0.6;
      const gain = ac.createGain();
      gain.gain.value = 0.55;
      src.buffer = buffer;
      src.connect(band).connect(gain).connect(out);
      src.start(t0);
    },

    badum(ac, out, t0) {
      tone(ac, out, { from: 190, to: 95, start: t0, length: 0.22, peak: 0.9 });
      tone(ac, out, { from: 150, to: 70, start: t0 + 0.28, length: 0.26, peak: 0.9 });
      const hit = t0 + 0.75;
      const src = ac.createBufferSource();
      src.buffer = noiseBuffer(ac, 1.2, (data, rate) => {
        for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (rate * 0.28));
      });
      const high = ac.createBiquadFilter();
      high.type = 'highpass';
      high.frequency.value = 5200;
      const gain = ac.createGain();
      gain.gain.value = 0.5;
      src.connect(high).connect(gain).connect(out);
      src.start(hit);
      tone(ac, out, { type: 'triangle', from: 220, to: 120, start: hit, length: 0.12, peak: 0.5 });
    },

    bocina(ac, out, t0) {
      const low = ac.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.value = 2600;
      low.connect(out);
      for (const [at, length] of BLASTS) {
        const start = t0 + at;
        const gain = ac.createGain();
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.11, start + 0.015);
        gain.gain.setValueAtTime(0.11, start + length - 0.05);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
        gain.connect(low);
        for (const freq of [392, 494, 587]) {
          const osc = ac.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(freq * 1.03, start);
          osc.frequency.exponentialRampToValueAtTime(freq, start + 0.06);
          if (length > 0.5) osc.frequency.exponentialRampToValueAtTime(freq * 0.93, start + length);
          osc.connect(gain);
          osc.start(start);
          osc.stop(start + length + 0.05);
        }
      }
    },

    vuelvo(ac, out, t0) {
      tone(ac, out, { type: 'triangle', from: 784, start: t0, length: 0.45, peak: 0.28 });
      tone(ac, out, { type: 'triangle', from: 523, start: t0 + 0.16, length: 0.7, peak: 0.28 });
    },
  };

  // ---------- Clips dibujados ----------

  const BLASTS = [[0, 0.16], [0.26, 0.16], [0.52, 1.25]];
  const CONFETTI_COLORS = ['#fff', '#ffe600', '#0038a8', '#18e07a', '#000'];
  const confetti = Array.from({ length: 64 }, (_, i) => ({
    x: (i * 0.6180339887) % 1,
    y: (i * 0.3819660113) % 1,
    speed: 0.22 + ((i * 7) % 10) / 22,
    size: 0.018 + ((i * 3) % 5) / 260,
    spin: 2 + (i % 5),
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
  }));

  function displayFont(px, family = DISPLAY_FONT, weight = 400) {
    ctx.font = `${weight} ${Math.round(px)}px ${family}`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${(-0.03 * px).toFixed(1)}px`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
  }

  function pop(t, at, length = 0.14) {
    if (t < at) return 0;
    const k = Math.min(1, (t - at) / length);
    return 1.35 - 0.35 * (1 - Math.pow(1 - k, 3));
  }

  const DRAW = {
    aplausos(t, w, h, still) {
      ctx.fillStyle = '#e31b23';
      ctx.fillRect(0, 0, w, h);
      for (const p of confetti) {
        const y = ((p.y + (still ? 0 : t * p.speed)) % 1.1) * h - h * 0.05;
        const size = p.size * w;
        ctx.save();
        ctx.translate(p.x * w, y);
        ctx.rotate(still ? p.spin : t * p.spin + p.spin);
        ctx.fillStyle = p.color;
        ctx.fillRect(-size / 2, -size / 4, size, size / 2);
        ctx.restore();
      }
      const scale = still ? 1 : 1 + 0.035 * Math.sin(t * 13);
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.scale(scale, scale);
      displayFont(w * 0.15);
      ctx.fillStyle = '#fff';
      ctx.fillText('¡BRAVO!', 0, 0);
      ctx.restore();
    },

    badum(t, w, h, still) {
      ctx.fillStyle = '#ff5f00';
      ctx.fillRect(0, 0, w, h);
      const words = [['BA', 0, 0.2], ['DUM', 0.28, 0.5], ['TSS', 0.75, 0.82]];
      if (still || t >= 0.75) {
        const k = still ? 1 : Math.min(1, (t - 0.75) / 0.5);
        ctx.save();
        ctx.translate(w * 0.82, h * 0.5);
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.9 * (still ? 0.5 : 1 - k * 0.6)})`;
        ctx.lineWidth = w * 0.008;
        ctx.lineCap = 'round';
        for (let i = 0; i < 12; i++) {
          const angle = (i / 12) * Math.PI * 2;
          const r0 = w * (0.12 + 0.04 * k);
          const r1 = w * (0.15 + 0.09 * k);
          ctx.beginPath();
          ctx.moveTo(Math.cos(angle) * r0, Math.sin(angle) * r0);
          ctx.lineTo(Math.cos(angle) * r1, Math.sin(angle) * r1);
          ctx.stroke();
        }
        ctx.restore();
      }
      for (const [word, at, x] of words) {
        const scale = still ? 1 : pop(t, at);
        if (!scale) continue;
        ctx.save();
        ctx.translate(w * x, h / 2);
        ctx.scale(scale, scale);
        displayFont(w * 0.1);
        ctx.fillStyle = '#000';
        ctx.fillText(word, 0, 0);
        ctx.restore();
      }
    },

    bocina(t, w, h, still) {
      ctx.fillStyle = '#ffe600';
      ctx.fillRect(0, 0, w, h);
      ctx.lineWidth = w * 0.012;
      ctx.strokeStyle = '#000';
      let blowing = still;
      for (const [at, length] of BLASTS) {
        if (t >= at && t < at + length) blowing = true;
        const rings = length > 0.5 ? 4 : 1;
        for (let i = 0; i < rings; i++) {
          const age = (still ? 0.25 + i * 0.12 : t - at - i * 0.28);
          if (age < 0 || age > 0.9) continue;
          ctx.globalAlpha = 1 - age / 0.9;
          ctx.beginPath();
          ctx.arc(w / 2, h / 2, w * (0.16 + age * 0.5), 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      const shake = blowing && !still ? Math.sin(t * 90) * w * 0.006 : 0;
      displayFont(w * 0.14);
      ctx.fillStyle = '#000';
      ctx.fillText('¡EPAAA!', w / 2 + shake, h / 2);
    },

    vuelvo(t, w, h, still) {
      ctx.fillStyle = '#0038a8';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(255, 255, 255, .1)';
      const offset = still ? 0 : (t * w * 0.04) % (w * 0.16);
      for (let x = -h; x < w + h; x += w * 0.16) {
        ctx.beginPath();
        ctx.moveTo(x + offset, h);
        ctx.lineTo(x + offset + h, 0);
        ctx.lineTo(x + offset + h + w * 0.08, 0);
        ctx.lineTo(x + offset + w * 0.08, h);
        ctx.fill();
      }
      displayFont(w * 0.115);
      ctx.fillStyle = '#fff';
      ctx.fillText('YA VUELVO', w / 2, h * 0.46);
      const dots = still ? 3 : 1 + (Math.floor(t * 1.6) % 3);
      displayFont(w * 0.042, TEXT_FONT, 500);
      ctx.fillStyle = '#ffe600';
      ctx.fillText('Fui a buscar un café' + '.'.repeat(dots), w / 2, h * 0.68);
    },
  };

  // ---------- Botones ----------

  const PADS = [
    { id: 'aplausos', kind: 'clip', label: 'Aplausos', color: '#e31b23', duration: 3.1 },
    { id: 'badum', kind: 'clip', label: 'Ba dum tss', color: '#ff5f00', ink: '#000', duration: 2 },
    { id: 'bocina', kind: 'clip', label: 'Bocina', color: '#ffe600', ink: '#000', duration: 2 },
    { id: 'vuelvo', kind: 'clip', label: 'Ya vuelvo', color: '#0038a8', loop: true },
    { id: 'playa', kind: 'background', label: 'Playa', color: '#18e07a', ink: '#000' },
    { id: 'blur', kind: 'background', label: 'Desenfoque', color: '#8b8d98', ink: '#000' },
  ];

  let takeover = null; // { pad, startedAt, voice }
  let background = null; // pad
  let frame = 0;
  let statusTimer = 0;

  function node(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text != null) el.textContent = text;
    return el;
  }

  PADS.forEach((pad, index) => {
    const button = node('button', 'pad');
    button.type = 'button';
    button.style.setProperty('--c', pad.color);
    if (pad.ink) button.style.setProperty('--on', pad.ink);
    button.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-keyshortcuts', String(index + 1));
    const foot = node('span', 'pad-foot');
    foot.append(node('span', '', pad.kind === 'clip' ? '▶' : '◐'), node('span', 'pad-key', String(index + 1)));
    foot.setAttribute('aria-hidden', 'true');
    pad.bar = node('span', 'pad-bar');
    button.append(node('span', 'pad-name', pad.label), foot, pad.bar);
    button.addEventListener('click', () => trigger(pad));
    pad.el = button;
    padsEl.append(button);
  });

  function say(text, thenIdleIn = 0) {
    clearTimeout(statusTimer);
    statusEl.textContent = text;
    if (thenIdleIn) statusTimer = setTimeout(() => say(idleText()), thenIdleIn);
  }

  function idleText() {
    if (!background) return 'En vivo: tu cámara y tu micrófono.';
    return background.id === 'blur'
      ? 'En vivo, con el fondo desenfocado. Tocá “Desenfoque” de nuevo para sacarlo.'
      : `En vivo, con el fondo “${background.label}”. Tocalo de nuevo para sacarlo.`;
  }

  function setMuted(muted) {
    micBadge.classList.toggle('muted', muted);
    callMic.classList.toggle('muted', muted);
  }

  function setOn(pad, on) {
    pad.el.classList.toggle('on', on);
    pad.el.setAttribute('aria-pressed', String(on));
  }

  function sizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function tick() {
    if (!takeover) return;
    const { pad, startedAt } = takeover;
    const t = (performance.now() - startedAt) / 1000;
    if (!pad.loop && t >= pad.duration) {
      stopTakeover(true);
      return;
    }
    sizeCanvas();
    DRAW[pad.id](t, canvas.width, canvas.height, reducedMotion.matches);
    pad.bar.style.transform = pad.loop ? 'scaleX(0)' : `scaleX(${Math.min(1, t / pad.duration)})`;
    frame = requestAnimationFrame(tick);
  }

  function startTakeover(pad) {
    if (takeover) stopTakeover(false);
    let voice = null;
    const a = getAudio();
    if (a && SOUNDS[pad.id]) {
      voice = a.ac.createGain();
      voice.connect(a.master);
      SOUNDS[pad.id](a.ac, voice, a.ac.currentTime + 0.02);
    }
    takeover = { pad, startedAt: performance.now(), voice };
    self.classList.add('playing');
    setMuted(true);
    setOn(pad, true);
    say(pad.loop
      ? `Sale “${pad.label}” en lugar de tu cámara, con el micrófono silenciado. Queda hasta que lo toques de nuevo.`
      : `Sale “${pad.label}” en lugar de tu cámara. Tu micrófono está silenciado.`);
    cancelAnimationFrame(frame);
    tick();
  }

  function stopTakeover(finished) {
    if (!takeover) return;
    const { pad, voice } = takeover;
    takeover = null;
    cancelAnimationFrame(frame);
    if (voice && audio) {
      const now = audio.ac.currentTime;
      voice.gain.setTargetAtTime(0, now, 0.015);
      setTimeout(() => voice.disconnect(), 200);
    }
    self.classList.remove('playing');
    pad.bar.style.transform = 'scaleX(0)';
    setMuted(false);
    setOn(pad, false);
    say(finished ? 'Terminó el clip. Volvieron solos tu cámara y tu micrófono.' : 'Clip cortado. Volvieron tu cámara y tu micrófono.', 2600);
  }

  function setBackground(pad) {
    if (background) setOn(background, false);
    background = background === pad ? null : pad;
    if (background) {
      setOn(background, true);
      self.dataset.bg = background.id;
    } else {
      delete self.dataset.bg;
    }
    if (!takeover) say(background ? idleText() : 'Fondo sacado. Volvió tu cámara tal cual.', background ? 0 : 2600);
  }

  function trigger(pad) {
    if (pad.kind === 'background') return setBackground(pad);
    if (takeover && takeover.pad === pad) return stopTakeover(false);
    startTakeover(pad);
  }

  document.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
    const pad = PADS[Number(event.key) - 1];
    if (pad) trigger(pad);
  });

  window.addEventListener('resize', () => {
    if (takeover) sizeCanvas();
  });

  // ---------- Datos de la última versión ----------
  // El ZIP se regenera en cada push a main del repo; acá solo se actualiza
  // la versión que muestra la página. Si GitHub no responde queda la escrita en el HTML.

  const RELEASE_API = 'https://api.github.com/repos/paiput/botonera-meet/releases/latest';

  function fill(key, text) {
    for (const el of document.querySelectorAll(`[data-release="${key}"]`)) el.textContent = text;
  }

  fetch(RELEASE_API, { headers: { Accept: 'application/vnd.github+json' } })
    .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
    .then((release) => {
      const version = /\d+(\.\d+)+/.exec(release.name || '');
      if (version) fill('version', version[0]);
    })
    .catch(() => {});

  // ---------- Copiar al portapapeles ----------

  for (const button of document.querySelectorAll('[data-copy]')) {
    const original = button.textContent;
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(button.dataset.copy);
        button.textContent = 'Copiado';
      } catch {
        const range = document.createRange();
        range.selectNodeContents(document.getElementById('ext-url'));
        const selection = getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        button.textContent = 'Seleccionado';
      }
      setTimeout(() => { button.textContent = original; }, 1600);
    });
  }
})();

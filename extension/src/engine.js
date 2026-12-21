// The media engine. Receives the real camera/mic streams from the shim and
// returns processed ones: video is redrawn frame by frame (camera, clip, or
// camera over a replaced background) and audio is the mic mixed with the clip.
(() => {
  'use strict';

  const B = (globalThis.Botonera ??= {});
  const Store = globalThis.BotoneraStore;

  const subscribers = new Set();
  const videoPipelines = new Set();
  const audioPipelines = new Set();
  const media = new Map(); // mediaId -> Promise<{ blob, url }>
  const clips = new Map(); // button id -> { mediaId, el, gain }

  let config = { enabled: true, monitor: true, buttons: [] };
  let takeover = null; // { button, type: 'video' | 'audio' | 'image', source }
  let background = null; // { button, type: 'image' | 'video' | 'blur', source }
  let audio = null;
  let micMuted = false;
  let sequence = 0;
  let backgroundSequence = 0;
  let lastError = null;

  function emit() {
    for (const fn of subscribers) {
      try { fn(); } catch (err) { console.error('[Botonera]', err); }
    }
  }

  function fail(message, err) {
    console.error('[Botonera] ' + message, err || '');
    lastError = { message, at: Date.now() };
    emit();
  }

  // ---------------------------------------------------------------- media

  function loadMedia(mediaId) {
    let entry = media.get(mediaId);
    if (!entry) {
      entry = Store.getMediaBlob(mediaId).then((blob) => {
        if (!blob) throw new Error('missing media ' + mediaId);
        return { blob, url: URL.createObjectURL(blob) };
      });
      entry.catch(() => media.delete(mediaId));
      media.set(mediaId, entry);
    }
    return entry;
  }

  function findButton(id) {
    return config.buttons.find((b) => b.id === id) || null;
  }

  // ---------------------------------------------------------------- audio

  function getAudio() {
    if (audio) return audio;
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    const clipBus = ctx.createGain(); // every clip; feeds the call and the monitor
    const monitor = ctx.createGain(); // what you hear locally
    monitor.gain.value = config.monitor ? 1 : 0;
    clipBus.connect(monitor).connect(ctx.destination);
    ctx.addEventListener('statechange', emit);
    audio = { ctx, clipBus, monitor };
    wakeAudio();
    return audio;
  }

  // A suspended context would send silence instead of the mic, so resume it at
  // every opportunity the autoplay policy gives us.
  function wakeAudio() {
    if (audio && audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {});
  }
  window.addEventListener('pointerdown', wakeAudio, true);
  window.addEventListener('keydown', wakeAudio, true);

  function setMicMuted(muted) {
    micMuted = muted;
    if (!audio) return;
    for (const pipeline of audioPipelines) {
      pipeline.gain.gain.setTargetAtTime(muted ? 0 : 1, audio.ctx.currentTime, 0.015);
    }
  }

  function createAudioPipeline(track) {
    const { ctx, clipBus } = getAudio();
    const source = ctx.createMediaStreamSource(new MediaStream([track]));
    const gain = ctx.createGain();
    gain.gain.value = micMuted ? 0 : 1;
    const destination = ctx.createMediaStreamDestination();
    destination.channelCount = track.getSettings().channelCount || 1;
    source.connect(gain).connect(destination);
    clipBus.connect(destination);

    const pipeline = {
      track,
      gain,
      output: destination.stream.getAudioTracks()[0],
      dispose() {
        if (!audioPipelines.delete(pipeline)) return;
        source.disconnect();
        gain.disconnect();
        try { clipBus.disconnect(destination); } catch {}
        pipeline.output.stop();
        emit();
      },
    };
    audioPipelines.add(pipeline);
    track.addEventListener('ended', pipeline.dispose);
    return pipeline;
  }

  // ---------------------------------------------------------------- video

  function drawFit(ctx, source, sw, sh, w, h, fit) {
    const contain = fit === 'contain';
    const scale = contain ? Math.min(w / sw, h / sh) : Math.max(w / sw, h / sh);
    const dw = sw * scale;
    const dh = sh * scale;
    if (contain) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(source, (w - dw) / 2, (h - dh) / 2, dw, dh);
  }

  function sourceSize(source) {
    if (source.videoWidth !== undefined) return [source.videoWidth, source.videoHeight];
    return [source.width, source.height];
  }

  function composite(ctx, camera, mask, bg, w, h) {
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    // The mask is low resolution; blurring it while scaling feathers the edge.
    ctx.filter = `blur(${Math.max(2, Math.round(w / 320))}px)`;
    ctx.drawImage(mask, 0, 0, w, h);
    ctx.filter = 'none';
    ctx.globalCompositeOperation = 'source-in';
    ctx.drawImage(camera, 0, 0, w, h);
    ctx.globalCompositeOperation = 'destination-over';
    if (bg.type === 'blur') {
      const radius = Math.max(6, Math.round(w / 64));
      ctx.filter = `blur(${radius}px)`;
      // Overscan so the blur doesn't fade to transparent at the frame edges.
      ctx.drawImage(camera, -radius * 2, -radius * 2, w + radius * 4, h + radius * 4);
      ctx.filter = 'none';
    } else {
      const [sw, sh] = sourceSize(bg.source);
      if (sw && sh) drawFit(ctx, bg.source, sw, sh, w, h, 'cover');
      else ctx.drawImage(camera, 0, 0, w, h);
    }
    ctx.restore();
  }

  // Draws one output frame. `camera` is the current camera image (a VideoFrame
  // or a <video>), already known to be w x h.
  function render(ctx, camera, w, h) {
    const t = takeover;
    if (t && t.type === 'image') {
      return drawFit(ctx, t.source, t.source.width, t.source.height, w, h, t.button.fit);
    }
    if (t && t.type === 'video' && t.source.readyState >= 2 && t.source.videoWidth > 0) {
      return drawFit(ctx, t.source, t.source.videoWidth, t.source.videoHeight, w, h, t.button.fit);
    }
    if (background) {
      const mask = B.segmenter.run(camera);
      if (mask) return composite(ctx, camera, mask, background, w, h);
    }
    ctx.drawImage(camera, 0, 0, w, h);
  }

  // Preferred path: one output frame per camera frame through insertable
  // streams. Unlike requestAnimationFrame it keeps running when the Meet tab
  // is in the background.
  function insertablePipeline(track, pipeline) {
    const processor = new MediaStreamTrackProcessor({ track, maxBufferSize: 2 });
    const generator = new MediaStreamTrackGenerator({ kind: 'video' });
    const canvas = new OffscreenCanvas(2, 2);
    const ctx = canvas.getContext('2d');
    const abort = new AbortController();
    let warned = false;

    const transform = new TransformStream({
      transform(frame, controller) {
        let out;
        try {
          const w = frame.displayWidth;
          const h = frame.displayHeight;
          if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
          }
          render(ctx, frame, w, h);
          out = new VideoFrame(canvas, { timestamp: frame.timestamp, alpha: 'discard' });
        } catch (err) {
          if (!warned) console.error('[Botonera] error al dibujar, se pasa la cámara sin procesar', err);
          warned = true;
          controller.enqueue(frame);
          return;
        }
        frame.close();
        controller.enqueue(out);
      },
    });

    processor.readable
      .pipeThrough(transform, { signal: abort.signal })
      .pipeTo(generator.writable)
      .catch(() => {})
      .finally(() => pipeline.dispose());

    pipeline.output = generator;
    pipeline.release = () => abort.abort();
  }

  function canvasPipeline(track, pipeline) {
    const settings = track.getSettings();
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.srcObject = new MediaStream([track]);
    video.play().catch(() => {});
    const canvas = document.createElement('canvas');
    canvas.width = settings.width || 1280;
    canvas.height = settings.height || 720;
    const ctx = canvas.getContext('2d');
    let alive = true;

    const tick = () => {
      if (!alive) return;
      const w = video.videoWidth;
      const h = video.videoHeight;
      if (w && h) {
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        try { render(ctx, video, w, h); } catch (err) { console.error('[Botonera]', err); }
      }
      video.requestVideoFrameCallback(tick);
    };
    video.requestVideoFrameCallback(tick);

    pipeline.output = canvas.captureStream(30).getVideoTracks()[0];
    pipeline.release = () => {
      alive = false;
      video.srcObject = null;
    };
  }

  function createVideoPipeline(track) {
    const pipeline = {
      track,
      output: null,
      release: null,
      dispose() {
        if (!videoPipelines.delete(pipeline)) return;
        pipeline.release();
        pipeline.output.stop();
        emit();
      },
    };
    const insertable = typeof MediaStreamTrackProcessor === 'function' &&
      typeof MediaStreamTrackGenerator === 'function' && !B.forceCanvasPipeline;
    if (insertable) insertablePipeline(track, pipeline);
    else canvasPipeline(track, pipeline);
    videoPipelines.add(pipeline);
    track.addEventListener('ended', pipeline.dispose);
    return pipeline;
  }

  // ------------------------------------------------------ stream hand-off

  document.addEventListener('botonera:stream', (event) => {
    const carrier = event.target;
    if (!config.enabled || !(carrier instanceof HTMLVideoElement)) return;
    const real = carrier.srcObject;
    if (!(real instanceof MediaStream)) return;
    const out = new MediaStream();
    for (const track of real.getTracks()) {
      try {
        const pipeline = track.kind === 'video' ? createVideoPipeline(track) : createAudioPipeline(track);
        out.addTrack(pipeline.output);
      } catch (err) {
        // A track we couldn't wrap goes through untouched rather than breaking the call.
        console.error('[Botonera] no se pudo procesar la pista de ' + track.kind, err);
        out.addTrack(track);
      }
    }
    carrier.srcObject = out;
    emit();
  }, true);

  // The shim stops the device track when Meet stops ours; drop what's left.
  document.addEventListener('botonera:released', () => {
    for (const pipeline of [...videoPipelines, ...audioPipelines]) {
      if (pipeline.track.readyState === 'ended') pipeline.dispose();
    }
  });

  // ------------------------------------------------------------- actions

  async function getClip(button) {
    const existing = clips.get(button.id);
    if (existing) return existing;
    const { url } = await loadMedia(button.mediaId);
    if (clips.has(button.id)) return clips.get(button.id);

    const { ctx, clipBus } = getAudio();
    const el = document.createElement('video');
    el.preload = 'auto';
    el.playsInline = true;
    el.src = url;
    const gain = ctx.createGain();
    ctx.createMediaElementSource(el).connect(gain).connect(clipBus);
    el.addEventListener('ended', () => {
      if (takeover && takeover.source === el) stopTakeover();
    });
    el.addEventListener('error', () => {
      if (takeover && takeover.source === el) {
        stopTakeover();
        fail(`No se pudo reproducir "${button.label}". Probá con MP4 (H.264) o WebM.`, el.error);
      }
    });
    const clip = { mediaId: button.mediaId, el, gain };
    clips.set(button.id, clip);
    return clip;
  }

  function dropClip(id) {
    const clip = clips.get(id);
    if (!clip) return;
    clips.delete(id);
    clip.el.pause();
    clip.el.removeAttribute('src');
    clip.el.load();
    clip.gain.disconnect();
  }

  function applyClipSettings(clip, button) {
    clip.el.loop = !!button.loop;
    clip.gain.gain.value = button.volume ?? 1;
  }

  function stopTakeover() {
    sequence++;
    if (!takeover) return;
    if (takeover.type !== 'image') takeover.source.pause();
    takeover = null;
    setMicMuted(false);
    emit();
  }

  async function startTakeover(button) {
    stopTakeover();
    const token = ++sequence;
    const type = Store.mediaType(button.mediaType);
    if (!button.mediaId || !type) return fail(`El botón "${button.label}" no tiene archivo cargado.`);

    try {
      if (type === 'image') {
        const { blob } = await loadMedia(button.mediaId);
        const source = await createImageBitmap(blob);
        if (token !== sequence) return;
        takeover = { button, type, source };
      } else {
        wakeAudio();
        const clip = await getClip(button);
        if (token !== sequence) return;
        applyClipSettings(clip, button);
        clip.el.currentTime = 0;
        takeover = { button, type, source: clip.el };
        // Mute before the first sample so the mic and the clip never overlap.
        setMicMuted(button.muteMic !== false);
        await clip.el.play();
        if (token !== sequence) return;
      }
    } catch (err) {
      if (token !== sequence) return; // superseded by a newer action
      takeover = null;
      setMicMuted(false);
      return fail(`No se pudo reproducir "${button.label}".`, err);
    }
    setMicMuted(button.muteMic !== false);
    emit();
  }

  function clearBackground() {
    backgroundSequence++;
    if (!background) return;
    if (background.type === 'video') {
      background.source.pause();
      background.source.removeAttribute('src');
      background.source.load();
    }
    background = null;
    emit();
  }

  async function setBackground(button) {
    clearBackground();
    const token = backgroundSequence;
    B.segmenter.load().then(emit);
    if (button.kind === 'blur') {
      background = { button, type: 'blur', source: null };
      return emit();
    }
    const type = Store.mediaType(button.mediaType);
    if (!button.mediaId || (type !== 'image' && type !== 'video')) {
      return fail(`El fondo "${button.label}" necesita una imagen o un video.`);
    }
    try {
      const { blob, url } = await loadMedia(button.mediaId);
      let source;
      if (type === 'image') {
        source = await createImageBitmap(blob);
      } else {
        source = document.createElement('video');
        source.muted = true;
        source.loop = true;
        source.playsInline = true;
        source.src = url;
        await source.play();
      }
      if (token !== backgroundSequence) {
        // Another background was picked (or this one cancelled) while loading.
        if (type === 'video') source.pause();
        return;
      }
      background = { button, type, source };
      emit();
    } catch (err) {
      if (token === backgroundSequence) fail(`No se pudo cargar el fondo "${button.label}".`, err);
    }
  }

  function trigger(id) {
    const button = findButton(id);
    if (!button) return;
    lastError = null;
    if (button.kind === 'clip') {
      if (takeover && takeover.button.id === id) return stopTakeover();
      return startTakeover(button);
    }
    if (background && background.button.id === id) return clearBackground();
    return setBackground(button);
  }

  function stopAll() {
    stopTakeover();
    clearBackground();
  }

  function setConfig(next) {
    config = next;
    const liveMedia = new Set(config.buttons.map((b) => b.mediaId).filter(Boolean));
    for (const [id, entry] of media) {
      if (liveMedia.has(id)) continue;
      media.delete(id);
      entry.then((m) => URL.revokeObjectURL(m.url), () => {});
    }

    const stillValid = (active) => {
      const button = findButton(active.button.id);
      return button && button.kind === active.button.kind && button.mediaId === active.button.mediaId ? button : null;
    };
    if (takeover) {
      const button = stillValid(takeover);
      if (!button) stopTakeover();
      else {
        takeover.button = button;
        if (takeover.type !== 'image') applyClipSettings(clips.get(button.id), button);
      }
    }
    if (background) {
      const button = stillValid(background);
      if (!button) clearBackground();
      else background.button = button;
    }
    for (const [id, clip] of clips) {
      const button = findButton(id);
      if (!button || button.mediaId !== clip.mediaId) dropClip(id);
    }

    if (audio) audio.monitor.gain.value = config.monitor ? 1 : 0;
    // Warm the cache so the first press of a button is instant.
    if (config.enabled) {
      for (const id of liveMedia) loadMedia(id).catch(() => {});
    }
    emit();
  }

  B.engine = {
    get config() { return config; },
    setConfig,
    trigger,
    stopAll,
    onChange(fn) {
      subscribers.add(fn);
      return () => subscribers.delete(fn);
    },
    status() {
      return {
        video: videoPipelines.size,
        audio: audioPipelines.size,
        audioState: audio ? audio.ctx.state : null,
        takeoverId: takeover ? takeover.button.id : null,
        backgroundId: background ? background.button.id : null,
        segmenter: B.segmenter.state,
        error: lastError,
      };
    },
    // Playback position of the running clip, 0..1, or null when there is none.
    progress() {
      if (!takeover || takeover.type === 'image') return null;
      const { currentTime, duration } = takeover.source;
      return duration > 0 && isFinite(duration) ? currentTime / duration : null;
    },
  };
})();

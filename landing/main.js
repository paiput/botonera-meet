// Demo de la landing: imita lo que hace la extensión en Meet.
// El rectángulo de la derecha es "tu cámara": vacío hasta que le das permiso
// para usar tu cámara de verdad. La botonera flota sobre la página y se arrastra
// como en Meet. Los clips y fondos son archivos reales (assets/media/).
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const self = $('self');
  const camera = $('camera');
  const padsEl = $('pads');
  const panel = $('panel');
  if (!self || !camera || !padsEl || !panel) return;

  const statusEl = $('status');
  const micBadge = $('mic-badge');
  const camOn = $('cam-on');
  const camOff = $('cam-off');
  const camPrompt = $('cam-prompt');
  const camNote = $('cam-note');
  const camInvite = $('cam-invite');
  const inviteText = camInvite.textContent; // ya traducido: i18n.js corre antes
  const soundTag = $('sound-tag');
  const ctx = camera.getContext('2d');

  // Idioma: lo decide el script del <head> (español o inglés).
  const EN = document.documentElement.lang.startsWith('en');
  const tr = (es, en) => (EN ? en : es);

  // ---------- Botones ----------

  const MEDIA = 'assets/media/';
  const PADS = [
    { id: 'basta', kind: 'clip', label: 'Basta chicos', color: '#e5484d', type: 'video', src: MEDIA + 'basta-chicos.mp4' },
    { id: 'tooodo', kind: 'clip', label: 'Tooodo tooodo', color: '#f76b15', type: 'video', src: MEDIA + 'tooodo-tooodo.mp4' },
    { id: 'politzia', kind: 'clip', label: 'La politzia', color: '#3e63dd', type: 'audio', src: MEDIA + 'la-politzia.mp3' },
    { id: 'playa', kind: 'background', label: tr('Playa', 'Beach'), color: '#46a758', type: 'video', src: MEDIA + 'playa.mp4' },
    { id: 'espacio', kind: 'background', label: tr('Espacio', 'Space'), color: '#8e4ec6', type: 'image', src: MEDIA + 'espacio.jpg' },
    { id: 'blur', kind: 'blur', label: tr('Desenfoque', 'Blur'), color: '#8b8d98' },
  ];

  // Texto negro o blanco según el contraste con el color del botón (igual que la extensión).
  function inkFor(color) {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(color.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#000' : '#fff';
  }

  function node(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text != null) el.textContent = text;
    return el;
  }

  const playable = (pad) => pad.type === 'video' || pad.type === 'audio';
  const GLYPH = { video: '▶', image: '▶', audio: '♪' };

  function mediaFor(pad) {
    const el = document.createElement(pad.type === 'image' ? 'img' : pad.type);
    el.className = pad.kind === 'clip' ? 'clip-media' : 'bg-media';
    el.setAttribute('aria-hidden', 'true');
    if (playable(pad)) {
      el.preload = 'auto';
      el.playsInline = true;
      if (pad.kind === 'background') {
        el.muted = true;
        el.loop = true;
      }
    } else {
      el.alt = '';
      el.decoding = 'async';
    }
    el.src = pad.src;
    return el;
  }

  PADS.forEach((pad, index) => {
    const button = node('button', 'pad');
    button.type = 'button';
    button.style.setProperty('--c', pad.color);
    button.style.setProperty('--on', inkFor(pad.color));
    button.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-keyshortcuts', String(index + 1));
    const foot = node('span', 'pad-foot');
    foot.append(node('span', '', pad.kind === 'clip' ? GLYPH[pad.type] : '◐'), node('span', 'pad-key', String(index + 1)));
    foot.setAttribute('aria-hidden', 'true');
    pad.bar = node('span', 'pad-bar');
    button.append(node('span', 'pad-name', pad.label), foot, pad.bar);
    button.addEventListener('click', () => trigger(pad));
    pad.button = button;
    padsEl.append(button);

    if (pad.src) {
      pad.media = mediaFor(pad);
      // Los fondos van al fondo del rectángulo; los clips, arriba de todo.
      // Un clip de solo audio no se ve: la cámara sigue y suena el clip.
      if (pad.type === 'audio') document.body.append(pad.media);
      else if (pad.kind === 'clip') self.insertBefore(pad.media, self.querySelector('.nametag'));
      else self.prepend(pad.media);
    }
  });

  // ---------- Estado ----------

  let takeover = null; // pad del clip que está saliendo
  let background = null; // pad del fondo o desenfoque activo
  let statusTimer = 0;
  let frame = 0;

  function say(text, thenIdleIn = 0) {
    clearTimeout(statusTimer);
    statusEl.textContent = text;
    if (thenIdleIn) statusTimer = setTimeout(() => say(idleText()), thenIdleIn);
  }

  function idleText() {
    if (!background) return tr('En vivo: tu cámara y tu micrófono.', 'Live: your camera and mic.');
    if (!stream) return tr(`Elegiste “${background.label}”. Prendé tu cámara para verlo.`, `You picked “${background.label}”. Turn on your camera to see it.`);
    return background.kind === 'blur'
      ? tr('En vivo, con el fondo desenfocado. Tocá “Desenfoque” de nuevo para sacarlo.', 'Live, with your background blurred. Press “Blur” again to turn it off.')
      : tr(`En vivo, con el fondo “${background.label}”. Tocalo de nuevo para sacarlo.`, `Live, with the “${background.label}” background. Press it again to turn it off.`);
  }

  function setOn(pad, on) {
    pad.button.classList.toggle('on', on);
    pad.button.setAttribute('aria-pressed', String(on));
  }

  function setMuted(muted) {
    micBadge.classList.toggle('muted', muted);
  }

  function note(text) {
    camNote.textContent = text || '';
    camNote.hidden = !text;
  }

  // ---------- Clips ----------

  function startTakeover(pad) {
    if (takeover) stopTakeover(false);
    takeover = pad;
    setMuted(true);
    setOn(pad, true);
    if (pad.type === 'audio') {
      soundTag.textContent = `♪ ${pad.label}`;
      soundTag.style.setProperty('--c', pad.color);
      soundTag.style.setProperty('--on', inkFor(pad.color));
      soundTag.hidden = false;
      say(tr(`Suena “${pad.label}” con tu cámara. Tu micrófono está silenciado.`, `“${pad.label}” is playing over your camera. Your mic is muted.`));
    } else {
      self.classList.add('playing');
      pad.media.classList.add('shown');
    }
    if (playable(pad)) {
      pad.media.currentTime = 0;
      pad.media.muted = false;
      pad.media.onended = () => stopTakeover(true);
      pad.media.play().catch(() => {});
      if (pad.type === 'video') say(tr(`Sale “${pad.label}” en lugar de tu cámara. Tu micrófono está silenciado.`, `“${pad.label}” is playing instead of your camera. Your mic is muted.`));
    } else {
      say(tr(`Sale “${pad.label}” en lugar de tu cámara, con el micrófono silenciado. Queda hasta que lo toques de nuevo.`, `“${pad.label}” is showing instead of your camera, with your mic muted. It stays until you press it again.`));
    }
    schedule();
  }

  function stopTakeover(finished) {
    const pad = takeover;
    if (!pad) return;
    takeover = null;
    if (playable(pad)) {
      pad.media.onended = null;
      pad.media.pause();
    }
    pad.media.classList.remove('shown');
    soundTag.hidden = true;
    pad.bar.style.transform = 'scaleX(0)';
    self.classList.remove('playing');
    setMuted(false);
    setOn(pad, false);
    say(finished
      ? tr('Terminó el clip. Volvieron solos tu cámara y tu micrófono.', 'The clip ended. Your camera and mic came back on their own.')
      : tr('Clip cortado. Volvieron tu cámara y tu micrófono.', 'Clip stopped. Your camera and mic are back.'), 2600);
  }

  // ---------- Fondos ----------

  function setBackground(pad) {
    const previous = background;
    background = previous === pad ? null : pad;
    if (previous) {
      setOn(previous, false);
      if (previous.media) {
        previous.media.classList.remove('shown');
        if (previous.type === 'video') previous.media.pause();
      }
    }
    if (background) {
      setOn(background, true);
      if (background.media) {
        background.media.classList.add('shown');
        if (background.type === 'video') background.media.play().catch(() => {});
      }
      self.dataset.bg = background.kind;
      if (stream) loadSegmenter();
    } else {
      delete self.dataset.bg;
    }
    updateInvite();
    if (!takeover) say(background ? idleText() : tr('Fondo sacado. Volvió tu cámara tal cual.', 'Background off. Your camera is back as it was.'), background ? 0 : 2600);
    schedule();
  }

  // Sin cámara, un fondo o el desenfoque no tienen sobre qué verse: la invitación lo dice.
  function updateInvite() {
    if (!background) camInvite.textContent = inviteText;
    else if (background.kind === 'blur') camInvite.textContent = tr('Prendé tu cámara para ver lo que hay detrás tuyo desenfocado.', 'Turn on your camera to see what’s behind you blurred.');
    else camInvite.textContent = tr(`Prendé tu cámara para verte con el fondo “${background.label}”.`, `Turn on your camera to see yourself with the “${background.label}” background.`);
  }

  function trigger(pad) {
    if (pad.kind === 'clip') {
      if (takeover === pad) stopTakeover(false);
      else startTakeover(pad);
    } else {
      setBackground(pad);
    }
  }

  // ---------- Cámara real ----------

  let stream = null;
  const cameraVideo = document.createElement('video');
  cameraVideo.muted = true;
  cameraVideo.playsInline = true;

  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      note(tr('Este navegador no deja usar la cámara desde la página.', 'This browser doesn’t let the page use your camera.'));
      return;
    }
    camOn.disabled = true;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: false,
      });
    } catch (error) {
      camOn.disabled = false;
      note(error && error.name === 'NotAllowedError'
        ? tr('No diste permiso para la cámara. Los clips se pueden probar igual.', 'Camera permission wasn’t granted. You can still try the clips.')
        : tr('No se pudo abrir la cámara. Los clips se pueden probar igual.', 'Couldn’t open the camera. You can still try the clips.'));
      return;
    }
    cameraVideo.srcObject = stream;
    await cameraVideo.play().catch(() => {});
    camOn.disabled = false;
    camPrompt.hidden = true;
    camOff.hidden = false;
    note('');
    self.classList.add('live');
    if (background && background.kind !== 'clip') loadSegmenter();
    say(tr('En vivo: tu cámara de verdad. Probá un fondo o un clip.', 'Live: your real camera. Try a background or a clip.'));
    schedule();
  }

  function stopCamera() {
    if (stream) for (const track of stream.getTracks()) track.stop();
    stream = null;
    cameraVideo.srcObject = null;
    self.classList.remove('live');
    camPrompt.hidden = false;
    camOff.hidden = true;
    note('');
    say(tr('Cámara apagada.', 'Camera off.'), 2600);
  }

  camOn.addEventListener('click', startCamera);
  camOff.addEventListener('click', stopCamera);
  window.addEventListener('pagehide', () => { if (stream) stopCamera(); });

  // ---------- Recorte de la silueta ----------
  // El mismo modelo que usa la extensión (MediaPipe, selfie_segmenter), cargado
  // desde jsDelivr y Google solo cuando hace falta: la primera vez que se usa un
  // fondo con la cámara prendida. Corre en el navegador; la imagen no sale.

  const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0';
  const MODEL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
  const LOW = 0.35;
  const HIGH = 0.7;

  const seg = { state: 'idle', segmenter: null, mask: null, maskCtx: null, image: null, last: 0 };

  function loadSegmenter() {
    if (seg.state !== 'idle') return;
    seg.state = 'loading';
    note(tr('Cargando el recorte de fondo…', 'Loading the background cutout…'));
    (async () => {
      const vision = await import(`${MP}/vision_bundle.mjs`);
      const fileset = await vision.FilesetResolver.forVisionTasks(`${MP}/wasm`);
      const create = (delegate) => vision.ImageSegmenter.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL, delegate },
        runningMode: 'VIDEO',
        outputConfidenceMasks: true,
        outputCategoryMask: false,
      });
      seg.segmenter = await create('GPU').catch(() => create('CPU'));
      seg.state = 'ready';
      note('');
      schedule();
    })().catch(() => {
      seg.state = 'error';
      note(tr('No se pudo cargar el recorte de fondo.', 'Couldn’t load the background cutout.'));
    });
  }

  function writeMask(mask) {
    const { width, height } = mask;
    if (!seg.mask || seg.mask.width !== width || seg.mask.height !== height) {
      seg.mask = new OffscreenCanvas(width, height);
      seg.maskCtx = seg.mask.getContext('2d');
      seg.image = seg.maskCtx.createImageData(width, height);
    }
    const confidence = mask.getAsFloat32Array();
    const pixels = seg.image.data;
    const scale = 255 / (HIGH - LOW);
    for (let i = 0, p = 3; i < confidence.length; i++, p += 4) {
      const alpha = (confidence[i] - LOW) * scale;
      pixels[p] = alpha < 0 ? 0 : alpha > 255 ? 255 : alpha;
    }
    seg.maskCtx.putImageData(seg.image, 0, 0);
  }

  function segment(source) {
    if (seg.state !== 'ready') return null;
    seg.last = Math.max(seg.last + 1, Math.round(performance.now()));
    try {
      seg.segmenter.segmentForVideo(source, seg.last, (result) => {
        const masks = result.confidenceMasks;
        if (masks && masks.length) writeMask(masks[masks.length - 1]);
      });
    } catch {
      return null;
    }
    return seg.mask;
  }

  // ---------- Dibujo ----------

  const person = document.createElement('canvas');
  const personCtx = person.getContext('2d');

  function sourceSize(source) {
    if (source instanceof HTMLVideoElement) return [source.videoWidth, source.videoHeight];
    if (source instanceof HTMLImageElement) return [source.naturalWidth, source.naturalHeight];
    return [source.width, source.height];
  }

  // Dibuja `source` cubriendo todo el lienzo, recortando lo que sobra (object-fit: cover).
  function drawCover(target, source, w, h) {
    const [sw, sh] = sourceSize(source);
    if (!sw || !sh) return;
    const scale = Math.max(w / sw, h / sh);
    const dw = sw * scale;
    const dh = sh * scale;
    target.drawImage(source, (w - dw) / 2, (h - dh) / 2, dw, dh);
  }

  function sizeCanvas() {
    const rect = camera.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    for (const canvas of [camera, person]) {
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    }
    return [w, h];
  }

  function drawCamera() {
    const [w, h] = sizeCanvas();
    if (cameraVideo.readyState < 2) return;
    const mask = background ? segment(cameraVideo) : null;
    ctx.filter = 'none';
    if (!mask) {
      drawCover(ctx, cameraVideo, w, h);
      return;
    }
    if (background.kind === 'blur') {
      ctx.filter = `blur(${Math.round(w / 90)}px)`;
      drawCover(ctx, cameraVideo, w, h);
      ctx.filter = 'none';
    } else {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, h);
      drawCover(ctx, background.media, w, h);
    }
    personCtx.globalCompositeOperation = 'copy';
    drawCover(personCtx, cameraVideo, w, h);
    personCtx.globalCompositeOperation = 'destination-in';
    drawCover(personCtx, mask, w, h);
    personCtx.globalCompositeOperation = 'source-over';
    ctx.drawImage(person, 0, 0);
  }

  function tick() {
    frame = 0;
    const clipPlaying = takeover && playable(takeover);
    if (clipPlaying) {
      const { currentTime, duration } = takeover.media;
      takeover.bar.style.transform = `scaleX(${duration ? Math.min(1, currentTime / duration) : 0})`;
    }
    // Con un clip de audio la cámara sigue en pantalla.
    if (stream && (!takeover || takeover.type === 'audio')) drawCamera();
    if (stream || clipPlaying) schedule();
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(tick);
  }

  // ---------- Teclado ----------

  document.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
    const pad = PADS[Number(event.key) - 1];
    if (pad) trigger(pad);
  });

  // ---------- Botonera flotante ----------
  // Como en Meet: se arrastra desde la cabecera, se minimiza y queda siempre dentro de la ventana.

  const head = $('panel-head');
  const collapse = $('panel-collapse');
  const position = { x: 0, y: 0 };
  const MARGIN = 8;

  function place() {
    const rect = panel.getBoundingClientRect();
    const maxX = Math.max(MARGIN, window.innerWidth - rect.width - MARGIN);
    const maxY = Math.max(MARGIN, window.innerHeight - rect.height - MARGIN);
    position.x = Math.min(Math.max(MARGIN, position.x), maxX);
    position.y = Math.min(Math.max(MARGIN, position.y), maxY);
    panel.style.transform = `translate(${Math.round(position.x)}px, ${Math.round(position.y)}px)`;
  }

  // Al cargar, la botonera se apoya sobre la esquina inferior derecha de la cámara, asomando
  // hacia afuera y siempre por debajo de la invitación a prender la cámara, para no taparla.
  // En pantallas angostas va abajo a la izquierda, arriba de la barra de descarga.
  function initialPlace() {
    const rect = panel.getBoundingClientRect();
    const cam = self.getBoundingClientRect();
    if (window.innerWidth > 760 && cam.bottom > 0 && cam.top < window.innerHeight) {
      const privacy = camPrompt.hidden ? null : camPrompt.querySelector('.cam-privacy');
      const clear = privacy ? privacy.getBoundingClientRect().bottom + 16 : 0;
      position.x = cam.right - rect.width * 0.5;
      position.y = Math.max(cam.bottom - rect.height * 0.4, clear);
    } else {
      // Debajo del texto de la cámara si entra; si no, abajo de todo.
      const wrap = self.parentElement.getBoundingClientRect();
      position.x = 16;
      position.y = Math.min(wrap.bottom + 12, window.innerHeight - rect.height - 76);
    }
    place();
    panel.classList.add('placed');
  }

  let drag = null;
  head.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || event.target.closest('button')) return;
    drag = { dx: event.clientX - position.x, dy: event.clientY - position.y };
    head.setPointerCapture(event.pointerId);
    panel.classList.add('dragging');
  });
  head.addEventListener('pointermove', (event) => {
    if (!drag) return;
    position.x = event.clientX - drag.dx;
    position.y = event.clientY - drag.dy;
    place();
  });
  const endDrag = () => {
    drag = null;
    panel.classList.remove('dragging');
  };
  head.addEventListener('pointerup', endDrag);
  head.addEventListener('pointercancel', endDrag);

  // Se minimiza hacia abajo: el borde inferior queda donde estaba.
  function setCollapsed(collapsed) {
    const bottom = position.y + panel.getBoundingClientRect().height;
    panel.classList.toggle('collapsed', collapsed);
    position.y = bottom - panel.getBoundingClientRect().height;
    collapse.setAttribute('aria-expanded', String(!collapsed));
    collapse.setAttribute('aria-label', collapsed ? tr('Expandir botonera', 'Expand soundboard') : tr('Minimizar botonera', 'Minimize soundboard'));
    place();
  }

  // Mientras no la toques, se minimiza sola cuando la cámara sale de la pantalla
  // y se vuelve a abrir cuando aparece, para no tapar el resto de la página.
  let touched = false;
  collapse.addEventListener('click', () => {
    touched = true;
    setCollapsed(!panel.classList.contains('collapsed'));
  });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      if (!touched && panel.classList.contains('placed')) setCollapsed(!entry.isIntersecting);
    }, { threshold: 0.15 }).observe(self);
  }

  window.addEventListener('resize', place);
  if (document.readyState === 'complete') initialPlace();
  else window.addEventListener('load', initialPlace, { once: true });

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
        button.textContent = tr('Copiado', 'Copied');
      } catch {
        const range = document.createRange();
        range.selectNodeContents(document.getElementById('ext-url'));
        const selection = getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        button.textContent = tr('Seleccionado', 'Selected');
      }
      setTimeout(() => { button.textContent = original; }, 1600);
    });
  }
})();

// The floating button panel shown on top of Meet. Lives in a shadow root so
// Meet's styles and ours don't touch each other.
(() => {
  'use strict';

  const B = (globalThis.Botonera ??= {});
  const Store = globalThis.BotoneraStore;
  const PANEL_KEY = 'panel';
  const SVG_NS = 'http://www.w3.org/2000/svg';

  // Visual language of paisanos.io: Söhne for text, Exposure for the
  // "(Botonera)" mark, 2px corners on the pads, a dark frosted-glass panel.
  // The fonts are loaded by loadFonts(); until then (or if they fail) the
  // stacks fall back to Helvetica and Georgia, as on paisanos.io itself.
  const SANS = '"Botonera Sohne", "Helvetica Neue", Helvetica, Arial, sans-serif';
  const SERIF = '"Botonera Exposure", Georgia, serif';
  const EASE = 'cubic-bezier(.215, .61, .355, 1)';

  const CSS = `
    :host { all: initial; position: fixed; left: 0; top: 0; z-index: 2147483647;
      font: 500 13px/1.1 ${SANS}; letter-spacing: -.02em; color: #fff;
      -webkit-font-smoothing: antialiased; font-synthesis: none; }
    * { box-sizing: border-box; }
    .panel { width: 270px; border-radius: 10px; overflow: hidden; user-select: none;
      background: color-mix(in srgb, #1a1a1a 86%, transparent);
      backdrop-filter: blur(8px) saturate(2.15);
      box-shadow: inset 0 0 0 .5px rgba(255, 255, 255, .14), 0 18px 40px -16px rgba(0, 0, 0, .7); }
    .head { display: flex; align-items: center; gap: 8px; padding: 6px 6px 6px 12px; cursor: grab; touch-action: none; }
    .head:active { cursor: grabbing; }
    .dot { width: 6px; height: 6px; border-radius: 50%; background: rgba(255, 255, 255, .3); flex: none; }
    .dot.live { background: #18e07a; box-shadow: 0 0 0 3px rgba(24, 224, 122, .2); }
    .title { flex: 1; font: 400 17px/1 ${SERIF}; letter-spacing: -.02em; }
    .icon-btn { width: 28px; height: 28px; border: 0; border-radius: 6px; background: transparent; color: #fff; opacity: .5;
      display: grid; place-items: center; cursor: pointer; padding: 0;
      transition: opacity .25s ${EASE}, background-color .25s ${EASE}; }
    .icon-btn:hover { background: rgba(255, 255, 255, .1); opacity: 1; }
    .icon-btn:focus-visible, .pad:focus-visible, .link:focus-visible { outline: 1px solid #fff; outline-offset: 2px; }
    .note { margin: 0 8px 8px; padding: 8px 9px; border-radius: 2px; background: rgba(255, 255, 255, .08);
      font-size: 12px; line-height: 1.25; letter-spacing: -.01em; color: rgba(255, 255, 255, .7); }
    .note.warn { background: rgba(255, 230, 0, .16); color: #ffe600; }
    .note.error { background: rgba(227, 27, 35, .24); color: #ffb3b6; }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; padding: 0 8px 8px; }
    .pad { position: relative; aspect-ratio: 1; min-width: 0; border: 0; border-radius: 2px; padding: 7px 6px 7px 7px; cursor: pointer;
      display: flex; flex-direction: column; justify-content: space-between; align-items: flex-start;
      text-align: left; overflow: hidden; color: #fff; font: inherit; letter-spacing: inherit;
      background: color-mix(in srgb, var(--c) 24%, #1f1f1f);
      transition: transform .16s ${EASE}, background-color .25s ${EASE}; }
    .pad:hover { background: color-mix(in srgb, var(--c) 38%, #1f1f1f); }
    .pad:active { transform: scale(.96); }
    .pad.on { background: var(--c); color: var(--on, #fff); }
    .pad.dim { opacity: .45; }
    .name { max-width: 100%; font-size: 12px; font-weight: 500; line-height: 1.1; overflow: hidden; overflow-wrap: break-word; hyphens: auto;
      display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
    .meta { display: flex; width: 100%; justify-content: space-between; align-items: center; gap: 4px;
      font-size: 10px; line-height: 1; opacity: .5; }
    .pad.on .meta { opacity: .7; }
    .key { font-family: ui-monospace, "SF Mono", Menlo, monospace; letter-spacing: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .bar { position: absolute; left: 0; bottom: 0; height: 2px; width: 0; background: currentColor; }
    .empty { padding: 2px 12px 12px; font-size: 12px; line-height: 1.25; color: rgba(255, 255, 255, .6); }
    .link { border: 0; background: none; padding: 0 0 1px; color: #fff; font: inherit; letter-spacing: inherit; cursor: pointer;
      text-decoration: none; background: linear-gradient(currentColor, currentColor) 0 100% / 100% 1px no-repeat; }
    .collapsed .body, .collapsed .title, .collapsed .gear { display: none; }
    .collapsed.panel { width: auto; }
    .collapsed .head { padding: 4px 4px 4px 10px; }
    @media (prefers-reduced-motion: reduce) { .pad, .icon-btn { transition: none; } }
  `;

  // Söhne and Exposure as served by paisanos.io (CORS open). They are fetched
  // as bytes and registered with the FontFace API, so Meet's font-src policy
  // does not apply; the family names are our own so nothing on Meet can pick
  // them up by accident. Any failure just leaves the fallback stacks.
  const FONT_BASE = 'https://www.paisanos.io/_next/static/immutable/media/';
  const FONTS = [
    ['Botonera Sohne', 'Soehne_Buch.0j322s2ibm76r.woff2', '400'],
    ['Botonera Sohne', 'Soehne_Kraftig.p.2q8j3n_aw5lp8.woff2', '500'],
    ['Botonera Exposure', 'Exposure_Neg30.23r_ekm-bpy3m.woff2', '400'],
  ];

  function loadFonts() {
    for (const [family, file, weight] of FONTS) {
      fetch(FONT_BASE + file)
        .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error(String(response.status)))))
        .then((data) => new FontFace(family, data, { weight }).load())
        .then((face) => document.fonts.add(face))
        .catch(() => {});
    }
  }

  const ICONS = {
    gear: 'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm7.4-2.6a7.5 7.5 0 0 0 0-1.8l2-1.5-2-3.4-2.3.9a7.6 7.6 0 0 0-1.6-.9L15.2 3.8h-4l-.4 2.4c-.6.2-1.1.5-1.6.9l-2.3-.9-2 3.4 2 1.5a7.5 7.5 0 0 0 0 1.8l-2 1.5 2 3.4 2.3-.9c.5.4 1 .7 1.6.9l.4 2.4h4l.4-2.4c.6-.2 1.1-.5 1.6-.9l2.3.9 2-3.4-2.1-1.5Z',
    collapse: 'M6 12h12',
    expand: 'M12 6v12M6 12h12',
  };

  function el(tag, props, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
      if (value == null || value === false) continue;
      if (key === 'class') node.className = value;
      // Custom properties go through the CSSOM: a style attribute could be
      // blocked by the page's content security policy.
      else if (key === 'vars') for (const [name, v] of Object.entries(value)) node.style.setProperty(name, v);
      else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value === true ? '' : value);
    }
    node.append(...children.filter((child) => child != null && child !== false));
    return node;
  }

  function icon(name) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '16');
    svg.setAttribute('height', '16');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', ICONS[name]);
    svg.append(path);
    return svg;
  }

  let host = null;
  let panel = null;
  let body = null;
  let dot = null;
  let collapseBtn = null;
  let activeBar = null;
  let position = null; // { x, y, collapsed }
  let progressFrame = 0;

  function openOptions() {
    try { chrome.runtime.sendMessage({ type: 'open-options' }); } catch {}
  }

  function savePosition() {
    try { chrome.storage.local.set({ [PANEL_KEY]: position }); } catch {}
  }

  function place() {
    const rect = panel.getBoundingClientRect();
    const maxX = Math.max(8, window.innerWidth - rect.width - 8);
    const maxY = Math.max(8, window.innerHeight - rect.height - 8);
    if (position.x == null) {
      // Default spot: bottom left, clear of Meet's control bar.
      position.x = 16;
      position.y = window.innerHeight - rect.height - 104;
    }
    const x = Math.min(Math.max(8, position.x), maxX);
    const y = Math.min(Math.max(8, position.y), maxY);
    host.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }

  function makeDraggable(handle) {
    let start = null;
    handle.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || event.target.closest('button')) return;
      const rect = panel.getBoundingClientRect();
      start = { dx: event.clientX - rect.left, dy: event.clientY - rect.top };
      handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener('pointermove', (event) => {
      if (!start) return;
      position.x = event.clientX - start.dx;
      position.y = event.clientY - start.dy;
      place();
    });
    const end = () => {
      if (!start) return;
      start = null;
      savePosition();
    };
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }

  function setCollapsed(collapsed) {
    position.collapsed = collapsed;
    panel.classList.toggle('collapsed', collapsed);
    collapseBtn.replaceChildren(icon(collapsed ? 'expand' : 'collapse'));
    collapseBtn.setAttribute('aria-label', collapsed ? 'Expandir botonera' : 'Minimizar botonera');
    collapseBtn.title = collapsed ? 'Expandir' : 'Minimizar';
    place();
  }

  function note(status) {
    if (status.error) return el('div', { class: 'note error', role: 'alert' }, status.error.message);
    if (!status.video && !status.audio) {
      return el('div', { class: 'note' },
        'Todavía no se interceptó tu cámara ni tu micrófono. Si ya estaban prendidos, recargá la pestaña.');
    }
    if (status.audio && status.audioState === 'suspended') {
      return el('div', { class: 'note warn' }, 'Audio en pausa: hacé click en cualquier parte de la página.');
    }
    if (status.backgroundId && status.segmenter === 'loading') {
      return el('div', { class: 'note' }, 'Cargando el recorte de fondo…');
    }
    if (status.backgroundId && status.segmenter === 'error') {
      return el('div', { class: 'note error', role: 'alert' }, 'No se pudo cargar el recorte de fondo.');
    }
    if (status.backgroundId && !status.video) {
      return el('div', { class: 'note' }, 'El fondo se va a ver cuando prendas la cámara.');
    }
    return null;
  }

  function pad(button, status) {
    const isClip = button.kind === 'clip';
    const on = status.takeoverId === button.id || status.backgroundId === button.id;
    const needsMedia = button.kind !== 'blur' && !button.mediaId;
    const hotkey = Store.formatHotkey(button.hotkey);
    const bar = on && isClip ? el('span', { class: 'bar' }) : null;
    if (bar) activeBar = bar;
    return el('button', {
      class: 'pad' + (on ? ' on' : '') + (needsMedia ? ' dim' : ''),
      vars: { '--c': button.color, '--on': Store.inkFor(button.color) },
      'aria-pressed': on ? 'true' : 'false',
      title: needsMedia ? 'Falta cargar el archivo' : (isClip ? 'Clip' : 'Fondo') + (hotkey ? ` · ${hotkey}` : ''),
      onclick: () => B.engine.trigger(button.id),
    },
      el('span', { class: 'name' }, button.label || 'Sin nombre'),
      el('span', { class: 'meta' },
        el('span', { 'aria-hidden': 'true' }, isClip ? '▶' : '◐'),
        hotkey ? el('span', { class: 'key' }, hotkey) : null),
      bar);
  }

  function tickProgress() {
    progressFrame = 0;
    if (!activeBar || !activeBar.isConnected) return;
    const progress = B.engine.progress();
    activeBar.style.width = progress == null ? '0' : `${(progress * 100).toFixed(1)}%`;
    progressFrame = requestAnimationFrame(tickProgress);
  }

  function update() {
    if (!host) return;
    const config = B.engine.config;
    const status = B.engine.status();
    host.style.display = config.enabled ? '' : 'none';
    if (!config.enabled) return;

    dot.classList.toggle('live', status.video + status.audio > 0);
    dot.title = status.video + status.audio > 0 ? 'Interceptando cámara/micrófono' : 'Sin cámara ni micrófono';
    activeBar = null;

    const children = [note(status)];
    if (config.buttons.length) {
      children.push(el('div', { class: 'grid' }, ...config.buttons.map((button) => pad(button, status))));
    } else {
      children.push(el('div', { class: 'empty' }, 'No hay botones todavía. ',
        el('button', { class: 'link', onclick: openOptions }, 'Configurar')));
    }
    body.replaceChildren(...children.filter(Boolean));
    place();
    if (activeBar && !progressFrame) progressFrame = requestAnimationFrame(tickProgress);
  }

  async function mount() {
    if (host) return;
    let stored = null;
    try { stored = (await chrome.storage.local.get(PANEL_KEY))[PANEL_KEY]; } catch {}
    position = { x: null, y: null, collapsed: false, ...(stored || {}) };
    loadFonts();

    host = document.createElement('div');
    host.id = 'botonera-root';
    host.lang = 'es';
    const root = host.attachShadow({ mode: 'open' });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    root.adoptedStyleSheets = [sheet];

    dot = el('span', { class: 'dot' });
    collapseBtn = el('button', { class: 'icon-btn', onclick: () => { setCollapsed(!position.collapsed); savePosition(); } });
    const head = el('div', { class: 'head' },
      dot,
      el('span', { class: 'title' }, '(Botonera)'),
      el('button', { class: 'icon-btn gear', title: 'Configurar botones', 'aria-label': 'Configurar botones', onclick: openOptions }, icon('gear')),
      collapseBtn);
    body = el('div', { class: 'body' });
    panel = el('div', { class: 'panel', role: 'region', 'aria-label': 'Botonera' }, head, body);
    root.append(panel);
    document.documentElement.append(host);

    makeDraggable(head);
    setCollapsed(!!position.collapsed);
    window.addEventListener('resize', place);
    B.engine.onChange(update);
    update();
  }

  B.panel = { mount };
})();

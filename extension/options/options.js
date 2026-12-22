(() => {
  'use strict';

  const Store = globalThis.BotoneraStore;
  const $ = (id) => document.getElementById(id);

  const KIND_LABEL = { clip: 'Clip', background: 'Fondo', blur: 'Desenfoque' };
  const ACCEPT = { clip: 'video/*,audio/*,image/*', background: 'image/*,video/*' };

  let config = null;
  let saveTimer = 0;
  let stopRecording = null;
  const previews = new Map(); // mediaId -> Promise<object URL>
  const errors = new Map(); // button id -> message

  function el(tag, props, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
      if (value == null || value === false) continue;
      if (key === 'class') node.className = value;
      else if (key === 'vars') for (const [name, v] of Object.entries(value)) node.style.setProperty(name, v);
      else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else if (key in node && key !== 'list') node[key] = value;
      else node.setAttribute(key, value === true ? '' : value);
    }
    node.append(...children.filter((child) => child != null && child !== false));
    return node;
  }

  function save() {
    clearTimeout(saveTimer);
    return Store.setConfig(config);
  }

  // For fields that change on every keystroke or slider tick.
  function saveSoon() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 250);
  }

  function previewUrl(mediaId) {
    if (!previews.has(mediaId)) {
      previews.set(mediaId, Store.getMediaBlob(mediaId).then((blob) => (blob ? URL.createObjectURL(blob) : null)));
    }
    return previews.get(mediaId);
  }

  function formatSize(bytes) {
    return bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  function newButton(kind) {
    const count = config.buttons.filter((b) => b.kind === kind).length;
    const button = {
      id: Store.uid(),
      kind,
      label: kind === 'blur' ? 'Desenfoque' : `${KIND_LABEL[kind]} ${count + 1}`,
      color: Store.COLORS[config.buttons.length % Store.COLORS.length],
      hotkey: null,
      mediaId: null,
      mediaName: null,
      mediaType: null,
      mediaSize: 0,
    };
    if (kind === 'clip') Object.assign(button, { muteMic: true, volume: 1, loop: false, fit: 'cover' });
    return button;
  }

  async function setFile(button, file) {
    errors.delete(button.id);
    const type = Store.mediaType(file.type);
    const allowed = button.kind === 'clip' ? ['video', 'audio', 'image'] : ['video', 'image'];
    if (!allowed.includes(type)) {
      errors.set(button.id, 'Ese tipo de archivo no sirve para este botón.');
      return render();
    }
    try {
      const mediaId = await Store.putMedia(file);
      const previous = button.mediaId;
      Object.assign(button, { mediaId, mediaName: file.name, mediaType: file.type, mediaSize: file.size });
      await save();
      await Store.removeMedia(previous);
    } catch (err) {
      errors.set(button.id, err.message || 'No se pudo guardar el archivo.');
    }
    render();
  }

  async function removeButton(button) {
    if (!confirm(`¿Eliminar el botón "${button.label}"?`)) return;
    config.buttons = config.buttons.filter((b) => b !== button);
    await save();
    await Store.removeMedia(button.mediaId);
    render();
  }

  function move(button, delta) {
    const from = config.buttons.indexOf(button);
    const to = from + delta;
    if (to < 0 || to >= config.buttons.length) return;
    config.buttons.splice(to, 0, config.buttons.splice(from, 1)[0]);
    save();
    render();
  }

  function recordHotkey(button, trigger) {
    if (stopRecording) stopRecording();
    trigger.textContent = 'Presioná las teclas…';
    trigger.classList.add('recording');

    const onKey = (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === 'Escape') return stop();
      const hotkey = Store.hotkeyFromEvent(event);
      if (!hotkey) return; // only modifiers so far
      // One hotkey, one button: take it away from whoever had it.
      for (const other of config.buttons) {
        if (other !== button && Store.hotkeyMatches(other.hotkey, event)) other.hotkey = null;
      }
      button.hotkey = hotkey;
      save();
      stop();
    };
    const stop = () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('pointerdown', onPointer, true);
      stopRecording = null;
      render();
    };
    const onPointer = (event) => {
      if (event.target !== trigger) stop();
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerdown', onPointer, true);
    stopRecording = stop;
  }

  function tile(button) {
    const type = Store.mediaType(button.mediaType);
    const node = el('div', { class: 'tile', vars: { '--c': button.color, '--on': Store.inkFor(button.color) } }, button.label || 'Sin nombre');
    if (!button.mediaId || !type) return node;
    previewUrl(button.mediaId).then((url) => {
      if (!url || !node.isConnected) return;
      let media;
      if (type === 'image') media = el('img', { src: url, alt: '' });
      else if (type === 'video') media = el('video', { src: url, controls: true, preload: 'auto' });
      else media = el('audio', { src: url, controls: true, preload: 'metadata' });
      if (type !== 'audio') node.classList.add('has-media');
      node.replaceChildren(media);
    });
    return node;
  }

  function clipOptions(button) {
    const type = Store.mediaType(button.mediaType);
    const timed = type !== 'image';
    const framed = type !== 'audio';
    const volumeValue = el('span', { class: 'value' }, `${Math.round((button.volume ?? 1) * 100)}%`);
    return el('div', { class: 'row' },
      el('label', { class: 'field' },
        el('input', { type: 'checkbox', checked: button.muteMic !== false, onchange: (e) => { button.muteMic = e.target.checked; save(); } }),
        'Silenciar mi micrófono mientras dura'),
      timed && el('label', { class: 'field' }, 'Volumen',
        el('input', {
          type: 'range', min: '0', max: '1.5', step: '0.05', value: String(button.volume ?? 1),
          oninput: (e) => {
            button.volume = Number(e.target.value);
            volumeValue.textContent = `${Math.round(button.volume * 100)}%`;
            saveSoon();
          },
        }),
        volumeValue),
      timed && el('label', { class: 'field' },
        el('input', { type: 'checkbox', checked: !!button.loop, onchange: (e) => { button.loop = e.target.checked; save(); } }),
        'Repetir hasta que lo corte'),
      framed && el('label', { class: 'field' }, 'Encuadre',
        el('select', { onchange: (e) => { button.fit = e.target.value; save(); } },
          el('option', { value: 'cover', selected: button.fit !== 'contain' }, 'Llenar (recorta bordes)'),
          el('option', { value: 'contain', selected: button.fit === 'contain' }, 'Completo (barras negras)'))));
  }

  function card(button, index) {
    const tileNode = tile(button);
    const fileInput = el('input', {
      type: 'file', accept: ACCEPT[button.kind], hidden: true,
      onchange: (e) => e.target.files[0] && setFile(button, e.target.files[0]),
    });
    const hotkeyButton = el('button', { type: 'button', class: 'hotkey', title: 'Click para grabar un atajo' },
      Store.formatHotkey(button.hotkey) || 'Sin atajo');
    hotkeyButton.addEventListener('click', () => recordHotkey(button, hotkeyButton));

    const preview = el('div', { class: 'preview' },
      tileNode,
      button.kind !== 'blur' && el('div', { class: 'file-name', title: button.mediaName || '' },
        button.mediaName ? `${button.mediaName} · ${formatSize(button.mediaSize)}` : 'Sin archivo'),
      button.kind !== 'blur' && el('button', { type: 'button', onclick: () => fileInput.click() },
        button.mediaId ? 'Cambiar archivo' : 'Elegir archivo'),
      button.kind !== 'blur' && fileInput);

    const fields = el('div', { class: 'fields' },
      el('div', { class: 'row head' },
        el('span', { class: 'kind' }, KIND_LABEL[button.kind]),
        el('input', {
          type: 'text', value: button.label, maxLength: 40, 'aria-label': 'Nombre del botón', placeholder: 'Nombre',
          oninput: (e) => {
            button.label = e.target.value;
            if (!tileNode.classList.contains('has-media') && !tileNode.querySelector('audio')) {
              tileNode.textContent = button.label || 'Sin nombre';
            }
            saveSoon();
          },
        }),
        el('div', { class: 'row-actions' },
          el('button', { type: 'button', class: 'ghost', title: 'Subir', 'aria-label': 'Subir', disabled: index === 0, onclick: () => move(button, -1) }, '↑'),
          el('button', { type: 'button', class: 'ghost', title: 'Bajar', 'aria-label': 'Bajar', disabled: index === config.buttons.length - 1, onclick: () => move(button, 1) }, '↓'),
          el('button', { type: 'button', class: 'ghost danger', onclick: () => removeButton(button) }, 'Eliminar'))),
      el('div', { class: 'row' },
        el('div', { class: 'swatches', role: 'group', 'aria-label': 'Color' },
          ...Store.COLORS.map((color) => el('button', {
            type: 'button', class: 'swatch', vars: { '--c': color }, title: color,
            'aria-label': `Color ${color}`, 'aria-pressed': String(button.color === color),
            onclick: () => { button.color = color; save(); render(); },
          })))),
      button.kind === 'clip' && clipOptions(button),
      button.kind === 'background' && el('p', { class: 'hint' }, 'Imagen o video que se ve detrás tuyo. Los videos se repiten en loop y sin sonido.'),
      button.kind === 'blur' && el('p', { class: 'hint' }, 'Desenfoca lo que hay detrás tuyo. No necesita archivo.'),
      el('div', { class: 'row' },
        el('span', { class: 'field' }, 'Atajo'),
        hotkeyButton,
        button.hotkey && el('button', { type: 'button', class: 'ghost', onclick: () => { button.hotkey = null; save(); render(); } }, 'Quitar'),
        index < 8 && el('span', { class: 'field' }, `Atajo global: botón ${index + 1}`)),
      errors.has(button.id) && el('p', { class: 'error', role: 'alert' }, errors.get(button.id)));

    return el('article', { class: 'card', 'data-id': button.id }, preview, fields);
  }

  function render() {
    $('enabled').checked = config.enabled;
    $('enabled-label').textContent = config.enabled ? 'Activa' : 'Desactivada';
    $('monitor').checked = config.monitor;
    $('empty').hidden = config.buttons.length > 0;
    $('buttons').replaceChildren(...config.buttons.map(card));
  }

  async function init() {
    config = await Store.getConfig();

    $('enabled').addEventListener('change', (e) => {
      config.enabled = e.target.checked;
      $('reload-hint').hidden = false;
      save();
      render();
    });
    $('monitor').addEventListener('change', (e) => {
      config.monitor = e.target.checked;
      save();
    });
    for (const add of document.querySelectorAll('[data-add]')) {
      add.addEventListener('click', () => {
        config.buttons.push(newButton(add.dataset.add));
        save();
        render();
        $('buttons').lastElementChild.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      });
    }
    render();
  }

  init();
})();

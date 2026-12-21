// Shared by the options page and the content scripts.
//
// Everything lives in chrome.storage.local because it is the one store both an
// extension page and a content script on meet.google.com can read directly.
// Media files are kept as data URLs under their own keys so the config stays
// small and a file is only read when it is needed.
(() => {
  'use strict';

  const CONFIG_KEY = 'config';
  const MEDIA_PREFIX = 'media:';
  // chrome.storage round-trips values as JSON over IPC; past this size a single
  // file gets close to the message limit once base64-encoded.
  const MAX_MEDIA_BYTES = 25 * 1024 * 1024;

  const DEFAULTS = { enabled: true, monitor: true, buttons: [], panel: null };

  // Plain, saturated tile colors, in the spirit of paisanos.io's case grid.
  const COLORS = ['#e31b23', '#ff5f00', '#ffe600', '#18e07a', '#00a3a3', '#0038a8', '#7b0fd6', '#e0004d', '#8b8d98'];

  // Text color for a button painted in `color`: whichever of black or white
  // contrasts more (WCAG relative luminance).
  function inkFor(color) {
    const hex = /^#?([0-9a-f]{6})$/i.exec(color || '');
    if (!hex) return '#fff';
    const [r, g, b] = [0, 2, 4].map((i) => {
      const c = parseInt(hex[1].slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return luminance > 0.179 ? '#000' : '#fff';
  }

  function uid() {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  }

  async function getConfig() {
    const stored = (await chrome.storage.local.get(CONFIG_KEY))[CONFIG_KEY];
    return { ...DEFAULTS, ...(stored || {}) };
  }

  function setConfig(config) {
    return chrome.storage.local.set({ [CONFIG_KEY]: config });
  }

  function readAsDataURL(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  function dataUrlToBlob(dataUrl) {
    const comma = dataUrl.indexOf(',');
    const mime = dataUrl.slice(5, comma).split(';')[0] || 'application/octet-stream';
    const binary = atob(dataUrl.slice(comma + 1));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: mime });
  }

  async function putMedia(file) {
    if (file.size > MAX_MEDIA_BYTES) {
      const mb = Math.round(MAX_MEDIA_BYTES / 1024 / 1024);
      throw new Error(`El archivo pesa ${(file.size / 1024 / 1024).toFixed(1)} MB; el máximo es ${mb} MB.`);
    }
    const id = uid();
    await chrome.storage.local.set({ [MEDIA_PREFIX + id]: await readAsDataURL(file) });
    return id;
  }

  async function getMediaBlob(id) {
    const key = MEDIA_PREFIX + id;
    const dataUrl = (await chrome.storage.local.get(key))[key];
    return dataUrl ? dataUrlToBlob(dataUrl) : null;
  }

  function removeMedia(id) {
    return id ? chrome.storage.local.remove(MEDIA_PREFIX + id) : Promise.resolve();
  }

  function mediaType(mime) {
    if (!mime) return null;
    if (mime.startsWith('video/')) return 'video';
    if (mime.startsWith('audio/')) return 'audio';
    if (mime.startsWith('image/')) return 'image';
    return null;
  }

  const KEY_NAMES = {
    Space: 'Espacio', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
    Enter: '↵', Backquote: '`', Minus: '-', Equal: '=', Comma: ',', Period: '.', Slash: '/',
    Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\',
  };

  function formatHotkey(hotkey) {
    if (!hotkey) return '';
    const code = hotkey.code;
    const key = KEY_NAMES[code] || code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
    return (hotkey.ctrl ? '⌃' : '') + (hotkey.alt ? '⌥' : '') + (hotkey.shift ? '⇧' : '') + (hotkey.meta ? '⌘' : '') + key;
  }

  function hotkeyFromEvent(event) {
    if (['Control', 'Alt', 'Shift', 'Meta'].includes(event.key)) return null;
    return { code: event.code, ctrl: event.ctrlKey, alt: event.altKey, shift: event.shiftKey, meta: event.metaKey };
  }

  function hotkeyMatches(hotkey, event) {
    return !!hotkey && hotkey.code === event.code && !!hotkey.ctrl === event.ctrlKey &&
      !!hotkey.alt === event.altKey && !!hotkey.shift === event.shiftKey && !!hotkey.meta === event.metaKey;
  }

  globalThis.BotoneraStore = {
    CONFIG_KEY, MEDIA_PREFIX, MAX_MEDIA_BYTES, COLORS, inkFor,
    uid, getConfig, setConfig, putMedia, getMediaBlob, removeMedia, mediaType,
    formatHotkey, hotkeyFromEvent, hotkeyMatches,
  };
})();

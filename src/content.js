// Glue for the Meet page: keeps the engine's config in sync with storage,
// mounts the panel, and routes hotkeys and extension commands to buttons.
(() => {
  'use strict';

  const B = globalThis.Botonera;
  const Store = globalThis.BotoneraStore;

  function isTyping(target) {
    if (!(target instanceof Element)) return false;
    return target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
  }

  window.addEventListener('keydown', (event) => {
    const config = B.engine.config;
    if (!config.enabled || event.repeat) return;
    const button = config.buttons.find((b) => Store.hotkeyMatches(b.hotkey, event));
    if (!button) return;
    // A bare key (no Ctrl/Alt/Cmd) must not fire while writing in the chat.
    const bare = !button.hotkey.ctrl && !button.hotkey.alt && !button.hotkey.meta;
    if (bare && isTyping(event.target)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    B.engine.trigger(button.id);
  }, true);

  chrome.runtime.onMessage.addListener((message) => {
    if (!message || message.type !== 'command' || !B.engine.config.enabled) return;
    if (message.command === 'stop') return B.engine.stopAll();
    const slot = /^slot-(\d+)$/.exec(message.command);
    const button = slot && B.engine.config.buttons[Number(slot[1]) - 1];
    if (button) B.engine.trigger(button.id);
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[Store.CONFIG_KEY]) Store.getConfig().then(B.engine.setConfig);
  });

  Store.getConfig().then(B.engine.setConfig);

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', B.panel.mount);
  else B.panel.mount();
})();

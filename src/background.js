// Service worker: opens the options page and relays keyboard commands
// (chrome://extensions/shortcuts) to whichever tabs are running the botonera.

const MATCHES = chrome.runtime.getManifest().content_scripts[0].matches;

chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());

chrome.commands.onCommand.addListener(async (command) => {
  const tabs = await chrome.tabs.query({ url: MATCHES });
  for (const tab of tabs) {
    chrome.tabs.sendMessage(tab.id, { type: 'command', command }).catch(() => {});
  }
});

chrome.runtime.onMessage.addListener((message) => {
  if (message && message.type === 'open-options') chrome.runtime.openOptionsPage();
});

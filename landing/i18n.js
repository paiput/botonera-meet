// Textos en inglés. La página está escrita en español; si el navegador no está
// en español, el script del <head> pone lang="en" y acá se reemplazan los textos
// marcados con data-i18n (contenido) y data-i18n-attr ("atributo:clave, …").
// Los textos que arma la demo están en main.js.
(() => {
  'use strict';

  const root = document.documentElement;
  if (!root.lang.startsWith('en')) return;

  const EN = {
    title: 'Botonera for Meet',
    description: 'Chrome extension that adds a soundboard to Google Meet: press a button and your camera becomes a clip with its audio. When it ends, your camera and mic come back on their own.',
    ogDescription: 'Press a button and your camera becomes a clip with its audio. When it ends, your camera and mic come back on their own.',
    skip: 'Skip to content',
    home: 'Botonera for Meet, home',
    navLabel: 'Main',
    navWhat: 'What it does',
    navInstall: 'How to install',
    navShortcuts: 'Shortcuts',
    navFaq: 'FAQ',

    heroTitle: 'Botonera for Meet.',
    tagline: 'The paisano soundboard for your meetings',
    download: 'Download the extension',
    camLabel: 'Your camera in the demo',
    you: 'You',
    camOn: 'Try it with my camera',
    camInvite: 'Turn on your camera to see the soundboard in action.',
    camPrivacy: 'The video never leaves your browser: nothing is recorded or uploaded.',
    camOff: 'Turn camera off',
    caption: 'Press a button on the soundboard or use keys 1 to 6. Drag it by the top to move it.',
    statusIdle: 'Live: your camera and mic.',

    kindsTitle: 'Three kinds of button',
    kindsLead: 'Each button gets the name, color, file and shortcut you want. Set up your soundboard once and it stays saved.',
    clip: 'Clip',
    clipText: 'Replaces your camera with a video and its audio, an image, or just a sound. Your mic is muted while it plays. When it ends your camera and mic come back on their own, and pressing it again cuts it short.',
    image: 'Image',
    options: 'Options',
    optionsList: 'Volume, loop, framing',
    background: 'Background',
    backgroundText: 'Puts an image or a video behind you and cuts out your silhouette. It stays on until you press it again, so you can have several and switch between them mid-meeting.',
    blur: 'Blur',
    blurText: 'Blurs whatever is behind you. No file needed.',
    file: 'File',
    none: 'None',

    installLead: 'It’s not on the Chrome Web Store yet, so you load it by hand. Four steps, and you only do them once.',
    step1Title: 'Download the ZIP and unzip it',
    step1Text: 'You get a <code>botonera-meet</code> folder. Keep it somewhere permanent: Chrome reads it from there every time it starts, and if you move or delete it the extension stops working.',
    downloadZip: 'Download the ZIP',
    step2Title: 'Open the extensions page',
    step2Text: 'Paste this address into Chrome’s address bar and turn on <strong>Developer mode</strong>, top right.',
    copy: 'Copy',
    step3Title: 'Load the folder',
    step3Text: 'Click <strong>Load unpacked</strong> and pick the <code>botonera-meet</code> folder.',
    step4Title: 'Set up your buttons and join Meet',
    step4Text: 'Click the extension icon to add your clips and backgrounds, then join the meeting. If the Meet tab was already open, reload it.',

    shortcutsTitle: 'Keyboard shortcuts',
    shortcut1Title: 'One shortcut per button',
    shortcut1Text: 'Record any combination you like in the settings. It works while the Meet tab is focused.',
    shortcut2Title: 'Global shortcuts',
    shortcut2Text: 'In <code>chrome://extensions/shortcuts</code> you can assign keys to the first 8 buttons and to stopping everything. Set to <em>Global</em>, they work from any app.',

    faqTitle: 'FAQ',
    q1: 'Why does a clip’s audio come through choppy?',
    a1: 'Because of Meet’s noise cancellation: it’s built for voice and can filter out music and sound effects. Turn it off in Settings → Audio.',
    q2: 'Why is the text in my clip backwards?',
    a2: 'Meet shows you your own camera mirrored, so you see text flipped. Everyone else sees it the right way.',
    q3: 'How big can each file be?',
    a3: 'Up to 25 MB. That’s plenty for short clips; if a video is bigger, trim it or lower its resolution.',
    q4: 'Can I use Meet’s backgrounds at the same time?',
    a4: 'Better not. If you use a background from the soundboard, turn off Meet’s own backgrounds so your silhouette isn’t cut out twice.',
    q5: 'Which browsers does it work in?',
    a5: 'It’s made for Chrome on desktop. It installs the same way in Brave, Edge and Arc, but we haven’t tested it there yet.',
    q6: 'Are my clips and backgrounds uploaded anywhere?',
    a6: 'No. They’re stored inside the extension and never leave your computer; the silhouette cutout is computed there too. No accounts, servers or analytics, and the extension only runs on meet.google.com.',
    q7: 'How do I update it?',
    a7: 'It doesn’t update itself. Download the ZIP again, replace the <code>botonera-meet</code> folder and press the extension’s reload button in <code>chrome://extensions</code>. If the folder stays in the same place, your buttons and files are kept.',

    footerMeta: 'Botonera for Meet · version <span data-release="version">0.1.0</span> · <a href="https://github.com/paiput/botonera-meet">Code on GitHub</a>',
    footerBy: 'Vibecoded with &lt;3 by <a href="https://lucaspiputto.com">paiput</a>',
    credits: 'Credits for the demo backgrounds',
    creditBeach: 'Beach: <a href="https://commons.wikimedia.org/wiki/File:Beach_in_Carrascal.webm">“Beach in Carrascal”</a> by Wazzup Carl, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>. Cropped and looped back and forth.',
    creditSpace: 'Space: <a href="https://commons.wikimedia.org/wiki/File:NASA-Apollo8-Dec24-Earthrise.jpg">“Earthrise”</a> by Bill Anders / NASA, public domain. Cropped.',

    panelLabel: 'Demo soundboard',
    collapse: 'Minimize soundboard',
    dockLabel: 'Download',
    dockMeta: 'Version <span data-release="version">0.1.0</span>',
    dockDownload: 'Download',
  };

  // La versión que ya estaba escrita (por si el HTML se actualizó y el diccionario no).
  const version = document.querySelector('[data-release="version"]')?.textContent || '0.1.0';

  for (const el of document.querySelectorAll('[data-i18n]')) {
    const text = EN[el.dataset.i18n];
    if (text == null) continue;
    if (el.tagName === 'TITLE') document.title = text;
    else el.innerHTML = text.replaceAll('>0.1.0<', `>${version}<`);
  }
  for (const el of document.querySelectorAll('[data-i18n-attr]')) {
    for (const pair of el.dataset.i18nAttr.split(',')) {
      const [attr, key] = pair.split(':').map((part) => part.trim());
      if (EN[key] != null) el.setAttribute(attr, EN[key]);
    }
  }

  root.classList.remove('i18n-pending');
})();

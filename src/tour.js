  /* ---------- tour: a guided walk through every feature, on the real page ---------- */
  // Who sees what: the tiles come up on every page load until "Don't show this again" (am-tour-hide) is ticked. Each
  // step has an id, and the ids already offered are kept (localStorage "am-tour-seen"): steps added since then are
  // shown as "What's new".
  // Start runs only the basics (basic: true); each tile runs its chapter; every run ends back on the tiles, where Start
  // becomes "Start listening". The steps shown are kept (am-tour-done: ticks on the tiles); once every part is done,
  // "Don't show this again" (am-tour-hide) ticks itself. Until then the settings show a hint (tourHint).
  // Settings > Misc > Updates opens the tiles any time.
  // Console: amTour() the full tour, amTour('2.0.0') as an update from that version would show it.
  // It starts on a page of tiles, one per chapter. In a step, the parts pointed at are cut out of the dark cover and
  // stay live: the user clicks, drags and points at the real bar and settings and sees the change. Everything else is
  // under the cover. A step can ask for something to try (try.done() turns it green), carry its own controls
  // (controls(box)), or wait for a song (the "play" step comes first while nothing is loaded and moves on by itself).
  // This file is before changelog.js and keys.js in SECTIONS: its key listener must come before theirs, so anything
  // from a later file is only used inside functions.
  const TOUR_SEEN_KEY = 'am-tour-seen';
  const TOUR_FRESH_KEY = 'am-tour-fresh';      // '1': this browser had no r1ytm before the tour, so nothing is "new" to it
  const TOUR_FULL_KEY = 'am-tour-full';       // '1': the whole tour was done or skipped once; before that, every step is shown
  const TOUR_FIRST = '2.0.0';                  // the first version with the tour: an update from before it shows everything
  const TOUR_WAIT_MS = 2500;
  const TOUR_DONE_KEY = 'am-tour-done';       // ids of the steps shown so far: the ticks on the tiles
  const TOUR_HIDE_KEY = 'am-tour-hide';       // '1': "Don't show this again" (ticked by hand, or by going through every part)
  const TOUR_HINT_KEY = 'am-tour-nohint';     // '1': the hint in the settings ("finish the tour") told never to come back
  const TOUR_KEYS_KEY = 'am-tour-keys';        // '1': the arrow keys were used, so the hint under the card is gone                   // after the page loads
  // worked out now, before any file below writes its own keys
  const tourFresh = store.get(TOUR_SEEN_KEY, null) === null && (store.get(TOUR_FRESH_KEY, '') === '1' ||
    ['am-settings', 'am-look', 'am-seen-version'].every(k => store.get(k, null) === null));
  if (tourFresh) store.set(TOUR_FRESH_KEY, '1');

  // the shortcut of an action (keys.js), as text; '' when it has none
  const tourKey = id => {
    const a = ACTIONS.find(x => x.id === id);
    return a && keyOf(a) ? showCombo(keyOf(a)) : '';
  };
  // our sidebar entry with that label. YTM keeps the other sidebar (expanded or collapsed) too, partly off-screen:
  // the one most on screen wins
  const tourGuide = label => {
    let best = null, most = 0;
    for (const g of document.querySelectorAll('.am-guide')) {
      const t = g.querySelector('.am-guide-title');
      if (!t || t.textContent !== label) continue;
      const r = g.getBoundingClientRect();
      const seen = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
      if (seen > most && getComputedStyle(g).visibility !== 'hidden') { most = seen; best = g; }
    }
    return best;
  };
  // a part of the gradient maker's panel: its heading and its card
  const tourGmPart = label => {
    if (!gmEl) return [];
    const head = [...gmEl.querySelectorAll('.am-set-group')].find(n => n.textContent.trim() === label);
    return head ? [head, head.nextElementSibling] : [];
  };
  // the gradient maker for a step: opened if it isn't, its panel scrolled to that part
  // the maker's Apply, once something was painted: cut out with the step so it can be pressed
  const tourGmApply = () => gmApi && gmApi.changed() && gmEl ? [gmEl.querySelector('.am-gm-panel .am-set-primary')].filter(Boolean) : [];
  const tourGmOpen = part => {
    openGradientMaker();             // Apply saves and shows it as the background by itself
    if (!part) return;
    let tries = 0;
    const go = () => {                    // it builds after reading the saved strokes: wait for the part
      const nodes = tourGmPart(part);
      if (!nodes.length) { if (++tries < 40) setTimeout(go, 50); return; }
      // the box that scrolls: the nearest one up from the part with more inside than it shows
      let body = nodes[0].parentElement;
      while (body && body !== gmEl && !(body.scrollHeight > body.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(body).overflowY))) body = body.parentElement;
      if (!body || body === gmEl) return;
      const b = body.getBoundingClientRect(), t = nodes[0].getBoundingClientRect(), e = (nodes[1] || nodes[0]).getBoundingClientRect();
      const h = e.bottom - t.top;
      const to = body.scrollTop + (h < b.height - 24 ? t.top - b.top - (b.height - h) / 2 : t.top - b.top - 12);
      body.scrollTo({ top: Math.max(0, to), behavior: reduceMotion.matches ? 'auto' : 'smooth' });
    };
    go();
  };
  // YTM's logo at the top left (the "R1ytm logo" setting changes it): its link, with our name in it when on
  const tourLogo = () => {
    if (settings.brand === 2) return null;               // hidden: nothing to point at
    const img = document.querySelector('ytmusic-nav-bar img.logo') || document.querySelector('ytmusic-nav-bar :is(.left-content, #left-content) a img');
    return img && (img.closest('a') || img);
  };
  const tourIdle = () => bar.classList.contains('am-idle');
  // the first song on the page that can be played: its play button
  const tourPlayable = () => [...document.querySelectorAll('ytmusic-app-layout ytmusic-play-button-renderer')].find(b => {
    const r = b.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && !b.closest('ytmusic-player-page');
  });

  // the chapters: the tiles on the first page. w / h: the tile's size in grid cells
  const TOUR_CHAPTERS = {
    'The bar': { color: '#fa586a', w: 2, h: 1, icon: P.play },
    'Visualiser': { color: '#2d89ef', w: 1, h: 1, icon: 'M3 9h3v6H3zm5-5h3v16H8zm5 3h3v10h-3zm5 4h3v2h-3z' },
    'Look': { color: '#9f00a7', w: 1, h: 1,
      icon: 'M12 3a9 9 0 000 18c.83 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c2.76 0 5-2.24 5-5 0-4.42-4.03-8-9-8zm-5.5 9a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm3-4a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm5 0a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm3 4a1.5 1.5 0 110-3 1.5 1.5 0 010 3z' },
    'Sound': { color: '#00a300', w: 2, h: 1, icon: 'M10 20h4V4h-4v16zm-6 0h4v-8H4v8zM16 9v11h4V9h-4z' },
    'AI songs': { color: '#da532c', w: 1, h: 1, icon: MI.ai[1] },
    'Zen': { color: '#2b2b30', w: 1, h: 1,
      icon: 'M12 3a9 9 0 109 9c0-.46-.04-.92-.1-1.36a5.39 5.39 0 01-4.4 2.26 5.4 5.4 0 01-3.14-9.8c-.44-.06-.9-.1-1.36-.1z' },
    'More': { color: '#00aba9', w: 1, h: 2,
      icon: 'M4 8h4V4H4v4zm6 12h4v-4h-4v4zm-6 0h4v-4H4v4zm0-6h4v-4H4v4zm6 0h4v-4h-4v4zm6-10v4h4V4h-4zm-6 4h4V4h-4v4zm6 6h4v-4h-4v4zm0 6h4v-4h-4v4z' },
  };

  // a row of choices inside the card (the layout step)
  const tourSeg = (box, label, options, now, pick) => {
    const row = el('div', 'am-tour-ctl', box);
    el('div', 'am-tour-ctl-label', row).textContent = label;
    const seg = el('div', 'am-tour-seg', row);
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', label);
    const btns = options.map(([t, v]) => {
      const b = el('button', 'am-tour-segbtn', seg);
      b.type = 'button';
      b.textContent = t;
      b.addEventListener('click', () => { pick(v); show(); tour && (tour.tried = true); });
      return [b, v];
    });
    const show = () => { for (const [b, v] of btns) { const on = now() === v; b.classList.toggle('am-on', on); b.setAttribute('aria-pressed', on); } };
    show();
  };

  /* The steps, in order. id: its name, what "seen" remembers (give a step rewritten for a big change a new id).
     since: the version that added the feature; until: the version that removed it; replaces: the id of an older step.
     ch: chapter (a key of TOUR_CHAPTERS). text: one short line (or a function giving it). Keep it short: the user
     finds the rest out by trying.
     target(): elements to point at, cut out together; none or not on screen: a card in the middle. whole: the window.
     set: { cat, rows, sub } a settings category by its label, to open for the step; rows / sub narrow the cut-out.
     also(): more elements, each cut out on its own (the bar, to see a setting change it).
     try: { text, done() } something to do; done() true turns it green.
     controls(box): its own buttons in the card. before(): sets the page up and returns what undoes it.
     when(): asked each time the step comes up; false skips it. auto: moves on by itself when try.done() turns true.
     zen: shown over a Zen preview (opened for it, closed after). */
  const TOUR_STEPS = [
    { id: 'play', since: '1.0.0', ch: 'The bar', title: 'Play any song',
      text: 'The bar comes alive with music. Pick anything on the page.',
      when: () => tourIdle(),
      whole: true,                                          // the whole window is open: no cover at all
      controls: box => {
        const b = el('button', 'am-set-btn am-tour-big', box);
        b.type = 'button';
        b.textContent = 'Play something for me';
        b.addEventListener('click', () => {
          const p = tourPlayable();
          if (p) p.click(); else toast('Pick a song on the page');
        });
      },
      try: { text: 'Waiting for a song…', done: () => !tourIdle() } },
    { id: 'bar', basic: true, since: '1.0.0', ch: 'The bar', title: 'Your new bar',
      text: 'Play, skip, shuffle, repeat. Drag the line to seek.',
      target: () => [bar],
      try: { text: 'Click the art to open the player', done: () => document.documentElement.classList.contains('am-player-open') } },
    { id: 'song', basic: true, since: '1.0.0', ch: 'The bar', title: 'Links everywhere',
      text: 'Title, artist and album take you there. The heart likes it.',
      when: () => formNow !== 'rail',                       // upright: the title is in the tape, not beside the art
      target: () => [art, info, likeBtn] },
    { id: 'layouts', basic: true, since: '1.8.0', ch: 'The bar', title: 'Put it anywhere',
      text: 'Pick a side and a shape.',
      when: () => !isMobile(),
      target: () => [bar],
      controls: box => {
        tourSeg(box, 'Side', POS_NAMES.map((n, i) => [n, i]), () => settings.barPos, v => setBarPos(v));
        tourSeg(box, 'Shape', LAYOUTS.map(m => [m[0].toUpperCase() + m.slice(1), m]), () => layoutNow,
          m => { applyMode(m); placeBar(); hideBase(); });
      } },
    { id: 'peek', since: '1.9.4', ch: 'The bar', title: "What's next?",
      text: 'The bar can show you the next song.',
      when: () => !isMobile() && !!settings.peek,
      target: () => [nextBtn, peekOn ? peekEl : null],
      try: { text: 'Point at ⏭', done: () => peekOn } },
    { id: 'tape', since: '1.9.0', ch: 'The bar', title: 'The tape',
      text: 'An upright bar keeps the song details in a tape.',
      when: () => formNow === 'rail',
      target: () => [artBox, flyOn ? flyIn : null],
      try: { text: 'Point at the art', done: () => flyOn } },
    { id: 'volume', since: '1.9.3', ch: 'The bar', title: 'Volume',
      text: 'Scroll on the speaker to change it. Click to mute.',
      target: () => [volWrap],
      try: { text: 'Point at the speaker', done: () => volWrap.matches(':hover, :focus-within') } },
    { id: 'menu', since: '1.2.0', ch: 'The bar', title: 'The ⋯ menu',
      text: 'Play next, save, share, speed and more. Right-click any song for the same.',
      target: () => [moreBtn, menuEl],
      before: () => () => closeMenu(),
      try: { text: 'Open it', done: () => !!menuEl } },
    { id: 'panels', since: '1.0.0', ch: 'The bar', title: 'Lyrics and Up next',
      text: 'Open one. Click it again to close.',
      target: () => [lyricsBtn, queueBtn] },

    { id: 'settings', basic: true, since: '1.3.0', ch: 'The bar', title: 'Settings live here',
      text: () => 'The r1ytm entry in the sidebar' + (tourKey('settings') ? ', or ' + tourKey('settings') : '') + '.',
      target: () => [tourGuide('r1ytm')], side: 'right' },
    { id: 'behavior', since: '1.9.4', ch: 'The bar', title: 'Auto-hide',
      text: 'The bar hides until you need it.',
      set: { cat: 'Bar & menus', rows: ['Auto-hide', 'Hide after', 'Show on a new song'] }, also: () => [bar] },
    { id: 'glass', since: '1.3.0', ch: 'The bar', title: 'Glass',
      text: 'Drag a slider and watch the bar.',
      set: { cat: 'Bar & menus', rows: ['Bar opacity', 'Bar blur', 'Bar size'] }, also: () => [bar] },

    // the visualiser in parts of a few rows each, side by side in the settings: each part fits on screen
    { id: 'visualiser', since: '2.0.0', ch: 'Visualiser', title: 'Visualiser',
      text: 'Audio visualiser on the player bar. Pick a style.',
      when: () => featHere('visualiser'),
      set: { cat: 'Visualiser', rows: ['Visualiser', 'Only on the player page', 'Style'] }, also: () => [bar],
      try: { text: 'Turn it on', done: () => !!settings.visualiser } },
    { id: 'visualiser-color', since: '2.0.0', ch: 'Visualiser', title: 'Its colors',
      text: "White, the cover's colors, a rainbow, your own gradient or glass.",
      when: () => featHere('visualiser'),
      set: { cat: 'Visualiser', rows: ['Color', 'Custom color', 'Gradient colors', 'Album colors'] }, also: () => [bar] },
    { id: 'visualiser-flow', since: '2.0.0', ch: 'Visualiser', title: 'Colors on the move',
      text: 'A gradient can flow along the bars or up them. Wave sends a ripple out from every jump.',
      when: () => featHere('visualiser'),
      set: { cat: 'Visualiser', rows: ['Gradient direction', 'Flow', 'Flow speed'] }, also: () => [bar] },
    { id: 'visualiser-size', since: '2.0.0', ch: 'Visualiser', title: 'Its size',
      text: 'How many bars, how wide, how tall, how see-through.',
      when: () => featHere('visualiser'),
      set: { cat: 'Visualiser', rows: ['Count', 'Width', 'Height', 'Opacity'] }, also: () => [bar] },
    { id: 'visualiser-feel', since: '2.0.0', ch: 'Visualiser', title: 'Its shape',
      text: 'From the middle out, soft ends, a glow.',
      when: () => featHere('visualiser'),
      set: { cat: 'Visualiser', rows: ['From the middle', 'Pin the ends', 'Glow'] }, also: () => [bar] },
    { id: 'visualiser-motion', since: '2.0.0', ch: 'Visualiser', title: 'How it moves',
      text: "cava's smooth motion, Monstercat hills, and peaks that fall, fade or bounce.",
      when: () => featHere('visualiser'),
      set: { cat: 'Visualiser', rows: ['Smoothing', 'Shape', 'Peaks', 'Peak gravity', 'Frame rate'] }, also: () => [bar] },

    { id: 'presets', basic: true, since: '1.9.5', ch: 'Look', title: 'One-click looks',
      text: 'Try one. You can always come back.',
      set: { cat: 'Look', sub: 'Presets' }, also: () => [bar] },
    { id: 'art', since: '2.0.0', ch: 'Look', title: 'Art and motion',
      text: 'Sharper art, a glow from the cover, and how fast things move.',
      set: { cat: 'Look', rows: ['High-quality art', 'Art circle', 'Ripple covers between songs', 'Water ripple (instead of soft circles)', 'Animations',
        'Animation speed'] } },
    { id: 'font', since: '1.5.0', ch: 'Look', title: 'Your font',
      text: 'From your device, Google Fonts or a file.',
      set: { cat: 'Font' }, also: () => [bar] },
    { id: 'background', since: '1.5.0', ch: 'Look', title: 'Your background',
      text: 'A color, a picture, a GIF or a gradient you paint.',
      set: { cat: 'Background' },
      // opening the gradient maker here (Gradient, or Edit) goes on to the maker's steps
      auto: true, try: { text: 'Open the gradient maker', done: () => !!gmEl } },

    // the gradient maker, opened for these steps (gm: true) and closed unsaved after them (Apply still saves)
    { id: 'gm-paint', since: '1.5.0', ch: 'Look', title: 'Paint a gradient', gm: true, corner: 'left',
      text: 'Drag anywhere to paint light. The strokes melt into one gradient.',
      target: () => [gmEl && gmEl.querySelector('.am-gm-view')],
      controls: box => {
        const b = el('button', 'am-set-btn am-tour-big', box);
        b.type = 'button';
        b.textContent = 'Surprise me';
        b.addEventListener('click', () => { if (gmApi) gmApi.surprise(); });
      },
      also: tourGmApply,
      try: { text: 'Paint a stroke', done: () => !!gmApi && gmApi.changed() } },
    { id: 'gm-brush', since: '1.5.0', ch: 'Look', title: 'Your brush', gm: 'Brush', side: 'left',
      text: 'Glow adds light, Paint covers, Erase takes away. Pick a color and a size.',
      target: () => tourGmPart('Brush'), also: tourGmApply },
    { id: 'gm-effects', since: '1.5.0', ch: 'Look', title: 'Effects', gm: 'Effects', side: 'left',
      text: 'Mix, color, bloom, grain and a vignette, on the whole picture.',
      target: () => tourGmPart('Effects'), also: tourGmApply },
    { id: 'gm-glass', since: '1.5.0', ch: 'Look', title: 'Glass on top', gm: 'Glass', side: 'left',
      text: 'Look at it through frosted, reeded, tiled or wavy glass. Apply makes it your background.',
      target: () => tourGmPart('Glass'), also: tourGmApply },

    { id: 'sound', since: '2.0.0', ch: 'Sound', title: 'Shape the sound',
      text: 'One pad: warm ↔ bright, mids up ↕ down.',
      when: () => featHere('equalizer'),
      set: { cat: 'Sound', sub: 'Equalizer' },
      try: { text: 'Drag the dot', done: () => !!settings.eqOn && !!(settings.eqX || settings.eqY) } },
    { id: 'spatial', since: '2.0.0', ch: 'Sound', title: 'Spatial sound',
      text: 'A wider sound with a little room. Best on headphones.',
      when: () => featHere('spatial-sound'),
      set: { cat: 'Sound', sub: 'Spatial sound' },
      try: { text: 'Turn it on', done: () => !!settings.spatialOn } },
    { id: 'speed', since: '1.9.3', ch: 'Sound', title: 'Speed and pitch',
      text: 'From 0.5× to 2×. Keep pitch off for nightcore.',
      set: { cat: 'Sound', rows: ['Speed', 'Keep pitch'] } },

    { id: 'crossfade', since: '2.0.0', ch: 'Sound', title: 'Crossfade',
      text: 'One song fades into the next. A glow on the progress line shows where it starts. Experimental.',
      when: () => featHere('crossfade'),
      set: { cat: 'Sound', sub: 'Crossfade (experimental)' }, also: () => [bar],
      try: { text: 'Turn it on', done: () => !!settings.automix } },

    { id: 'ai-songs', since: '2.0.0', ch: 'AI songs', title: 'AI songs',
      text: 'Mark them, skip them or hide them.',
      when: () => featHere('ai-songs'),
      set: { cat: 'AI songs' } },

    { id: 'zen', since: '1.6.0', ch: 'Zen', title: 'Zen mode',
      text: () => 'Fullscreen player' + (tourKey('zen') ? '. Or press ' + tourKey('zen') : '') + '. In the tour it never locks.',
      when: () => featOn(featOf('zen')),
      target: () => [tourGuide('Zen')], side: 'right',
      auto: true, try: { text: 'Click Zen', done: () => !!zenEl } },
    // inside a Zen preview (zen.js: openZenPreview): no lock, not saved, closed when the tour moves on
    { id: 'zen-card', since: '1.6.0', ch: 'Zen', title: 'A title card', zen: true,
      text: 'The song playing now, big. It changes with every song.',
      when: () => featOn(featOf('zen')),
      target: () => [zenEl && zenEl.querySelector('.am-zc')] },
    { id: 'zen-lock', since: '1.6.0', ch: 'Zen', title: 'Locked in', zen: true,
      text: 'Pause, next and a sleep timer. Close stays locked for the minutes you pick, so you stay with the music.',
      when: () => featOn(featOf('zen')),
      target: () => [zenEl && zenEl.querySelector('.am-zctl')] },
    { id: 'zen-look', since: '1.7.0', ch: 'Zen', title: 'Make Zen yours',
      text: () => hasBetterLyrics() ? 'Layouts, fonts, and the line being sung.' : 'Layouts, fonts and what shows.',
      when: () => featOn(featOf('zen')),
      set: { cat: 'Zen' } },

    { id: 'plugins', since: '2.0.0', ch: 'More', title: 'Plugins',
      text: () => (managerIds ? 'Turn them on and off here, and get more with Browse plugins.' : 'Turn them on and off here. To add more, get the r1ytm Plugins extension.') +
        ' Plugins made by other users run at your own risk.',
      set: { cat: 'Plugins' } },
    { id: 'keys', since: '1.9.4', ch: 'More', title: 'Shortcuts',
      text: () => (tourKey('palette') ? tourKey('palette') + ' does anything. ' : '') + 'Set your own keys here.',
      when: () => !isMobile(),
      set: { cat: 'Shortcuts' } },
    { id: 'sharing', since: '1.9.4', ch: 'More', title: 'Share a song',
      text: 'Links that play right in Discord.',
      set: { cat: 'Misc', rows: ['Copy link as'] } },
    { id: 'backup', since: '1.9.3', ch: 'More', title: 'Back up',
      text: 'Your whole setup in one file.',
      set: { cat: 'Misc', rows: ['Export settings', 'Import settings'] } },
    { id: 'logo', since: '2.0.0', ch: 'More', title: 'The logo',
      text: 'Music, R1ytm, or hidden, so the search moves over.',
      when: () => !isMobile(),
      set: { cat: 'Misc', rows: ['Logo'] }, also: () => [tourLogo()].filter(Boolean) },
    { id: 'extras', since: '1.9.1', ch: 'More', title: 'Small extras',
      text: () => (featHere('vinyl') ? 'Vinyl, a spinning record. ' : '') + 'Pop, a player page that grows out of the bar.',
      when: () => !isMobile(),
      set: { cat: 'Misc', rows: ['Vinyl', 'Spin', 'Player page pop'] }, also: () => [bar] },
  ];

  /* which steps. Start runs the basics (basic: true, and "play" before them); each tile runs its chapter. Every run
     ends back on the tiles */
  // ids seen before the whole tour was taken once (test builds) don't count: a user from 1.9 gets the whole tour
  const tourSeen = () => {
    if (store.get(TOUR_FULL_KEY, '') !== '1') return new Set();
    try { const a = JSON.parse(store.get(TOUR_SEEN_KEY, '[]')); return new Set(Array.isArray(a) ? a : []); } catch { return new Set(); }
  };
  const tourValid = () => {
    const list = TOUR_STEPS.filter(s => !s.until || cmpV(VERSION, s.until) < 0);
    const old = new Set(list.map(s => s.replaces));
    return list.filter(s => !old.has(s.id));
  };
  // a step that isn't offered now (when) still counts as seen once the tour is done: it must not bring the tour back
  const tourMark = () => {
    const seen = tourSeen();
    for (const s of tourValid()) seen.add(s.id);
    store.set(TOUR_SEEN_KEY, JSON.stringify([...seen]));
    store.set(TOUR_FULL_KEY, '1');
  };
  // "play" is a helper, never news on its own
  const tourUnseen = () => { const seen = tourSeen(); return tourValid().filter(s => !seen.has(s.id) && s.id !== 'play'); };
  // the tour takes over from the "What's new" popup (changelog.js asks)
  // the tiles come up on every page load until "Don't show this again" is ticked (by hand, or by doing every part)
  const tourDue = () => settings.tourAuto !== 0 && store.get(TOUR_HIDE_KEY, '') !== '1';
  // progress: the steps shown so far, and the parts (chapters) with steps left. Going through every part ticks
  // "Don't show this again"
  const tourDone = () => {
    try { const a = JSON.parse(store.get(TOUR_DONE_KEY, '[]')); return new Set(Array.isArray(a) ? a : []); } catch { return new Set(); }
  };
  // what isn't offered here at all (a phone, the peek off) is left out; "play", the tape and the rest are asked again
  // when they come up
  const tourHere = s => !s.when || s.id === 'tape' || s.when();
  const tourParts = () => {
    // only what is offered right now: a step skipped here (the tape with no tape) can't hold the tour open
    const d = tourDone(), all = tourValid().filter(s => s.id !== 'play' && (!s.when || s.when()));
    return Object.keys(TOUR_CHAPTERS).map(ch => {
      const st = all.filter(s => s.ch === ch);
      return { ch, n: st.length, left: st.filter(s => !d.has(s.id)).length };
    }).filter(p => p.n);
  };
  const tourDoneAdd = id => {
    const d = tourDone();
    if (d.has(id)) return;
    d.add(id);
    store.set(TOUR_DONE_KEY, JSON.stringify([...d]));
    if (!tourParts().some(p => p.left)) store.set(TOUR_HIDE_KEY, '1');
  };
  // the hint at the top of the settings (settings-panel.js): until the tour is done, hidden or the hint told to go
  const tourHint = head => {
    if (tourEl || store.get(TOUR_HIDE_KEY, '') === '1' || store.get(TOUR_HINT_KEY, '') === '1') return;
    const parts = tourParts(), left = parts.filter(p => p.left).length;
    if (!left) return;
    const box = el('div', 'am-tour-sethint', head);
    el('span', 'am-tour-sethint-t', box).textContent = left === parts.length ? 'New here? Take the tour' : 'Tour: ' + left + ' of ' + parts.length + ' parts left';
    const go = el('button', 'am-tour-sethint-go', box);
    go.type = 'button';
    go.textContent = left === parts.length ? 'Start' : 'Continue';
    go.addEventListener('click', () => startTour());
    const never = el('button', 'am-tour-sethint-x', box);
    never.type = 'button';
    never.textContent = 'Never show again';
    never.addEventListener('click', () => { store.set(TOUR_HINT_KEY, '1'); box.remove(); });
  };

  /* geometry: everything in window pixels, { left, top, right, bottom } */
  const tourShown = n => {
    if (!n || !n.isConnected) return false;
    const r = n.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && getComputedStyle(n).visibility !== 'hidden';
  };
  const tourRect = (nodes, clip, dy = 0) => {
    const c = clip || { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    let u = null;
    for (const n of nodes) {
      if (!tourShown(n)) continue;
      const r = n.getBoundingClientRect();
      const x = { left: Math.max(r.left, c.left, 0), top: Math.max(r.top + dy, c.top, 0),
        right: Math.min(r.right, c.right, innerWidth), bottom: Math.min(r.bottom + dy, c.bottom, innerHeight) };
      if (x.right - x.left < 2 || x.bottom - x.top < 2) continue;
      u = u ? { left: Math.min(u.left, x.left), top: Math.min(u.top, x.top), right: Math.max(u.right, x.right), bottom: Math.max(u.bottom, x.bottom) } : x;
    }
    return u;
  };
  const tourPad = (t, p = 6, py = p) => t && { left: Math.max(2, t.left - p), top: Math.max(2, t.top - py),
    right: Math.min(innerWidth - 2, t.right + p), bottom: Math.min(innerHeight - 2, t.bottom + py) };
  // where the card goes: beside the target on the side asked for (or the first with room), else the corner or edge
  // that covers the least of it
  const tourSpot = (t, w, h, prefer) => {
    const W = innerWidth, H = innerHeight, m = 14, g = 16;
    const inX = x => Math.max(m, Math.min(W - w - m, x)), inY = y => Math.max(m, Math.min(H - h - m, y));
    if (!t) return [inX((W - w) / 2), inY((H - h) / 2)];
    const cx = (t.left + t.right) / 2 - w / 2, cy = (t.top + t.bottom) / 2 - h / 2;
    const room = { top: t.top - g - m - h, bottom: H - t.bottom - g - m - h, left: t.left - g - m - w, right: W - t.right - g - m - w };
    const at = { top: [inX(cx), t.top - g - h], bottom: [inX(cx), t.bottom + g], left: [t.left - g - w, inY(cy)], right: [t.right + g, inY(cy)] };
    const side = [prefer, 'top', 'bottom', 'right', 'left'].find(s => s && room[s] >= 0);
    if (side) return [...at[side], side];
    const spots = [[W - w - m, H - h - m], [m, H - h - m], [W - w - m, m], [m, m], [inX(cx), H - h - m], [inX(cx), m]];
    const cover = ([x, y]) => Math.max(0, Math.min(x + w, t.right) - Math.max(x, t.left)) * Math.max(0, Math.min(y + h, t.bottom) - Math.max(y, t.top));
    return spots.reduce((a, b) => cover(b) < cover(a) ? b : a).map((v, i) => i ? inY(v) : inX(v));
  };
  // the dark cover with the holes cut out: a clip-path, so clicks in a hole reach the page under it
  const tourRound = (r, k) => {
    const w = r.right - r.left, h = r.bottom - r.top;
    k = Math.min(k, w / 2, h / 2);
    return `M${r.left + k} ${r.top}H${r.right - k}A${k} ${k} 0 0 1 ${r.right} ${r.top + k}V${r.bottom - k}` +
      `A${k} ${k} 0 0 1 ${r.right - k} ${r.bottom}H${r.left + k}A${k} ${k} 0 0 1 ${r.left} ${r.bottom - k}V${r.top + k}` +
      `A${k} ${k} 0 0 1 ${r.left + k} ${r.top}Z`;
  };

  /* the run */
  let tourEl = null;               // the overlay while the tour runs
  let tour = null;                 // { pages, i, undo, sheet, found, back, tried, doneAt }
  let tourTimer = 0, tourRaf = 0;
  const tourUi = {};

  // the settings, for a step: opened (quietly) if closed, on the category with that label; false when there is none
  const tourSheetOpen = spec => {
    const fresh = !setEl;                 // just opened: shown in place at once, no glide through the whole page
    if (!setEl) {
      tour.sheet = { cat: setCat };
      plugPick = '';                      // the Plugins page: all of them
      openSettings(true);
    }
    if (!setEl) return false;
    const find = (sel, t) => [...setEl.querySelectorAll(sel)].find(n => n.textContent.trim() === t);
    let nav = find('.am-set-navbtn', spec.cat);
    const head = find('.am-set-group', spec.cat) || find('.am-set-subhead', spec.cat);
    if (!nav && !head) return false;
    if (!nav && head && head.closest('.am-set-section')) {
      const g = head.closest('.am-set-section').querySelector('.am-set-group');
      nav = g && find('.am-set-navbtn', g.textContent.trim());
    }
    // the same page as the step before: stays where it is and glides on; another page: shown from where it starts
    const same = !fresh && nav && nav.classList.contains('am-on');
    if (nav && !nav.classList.contains('am-on')) nav.click();        // only shows that page of the panel
    tourSheetScroll(spec, same);
    return true;
  };
  // scroll the settings so the whole of what a step points at shows: in the middle when it fits, its top otherwise.
  // smooth: glide there (from one step to the next on the same page); else jump (a page just opened)
  const tourSheetScroll = (spec, smooth) => {
    tour.sheetEl = setEl;
    const nodes = tourSheetNodes(spec).filter(Boolean);
    const box = nodes[0] && nodes[0].closest('.am-set-pane, .am-set');
    if (!box || nodes[0] === box) return;
    const r = tourRect(nodes, { left: -1e5, top: -1e5, right: 1e5, bottom: 1e5 }) || null;
    let top = Infinity, bottom = -Infinity;
    for (const n of nodes) { const q = n.getBoundingClientRect(); top = Math.min(top, q.top); bottom = Math.max(bottom, q.bottom); }
    if (!r && !isFinite(top)) return;
    const b = box.getBoundingClientRect(), room = b.height - 24;
    const want = box.scrollTop + (bottom - top <= room ? top - b.top - (b.height - (bottom - top)) / 2 : top - b.top - 12);
    const to = Math.max(0, Math.min(box.scrollHeight - box.clientHeight, Math.round(want)));
    if (Math.abs(to - box.scrollTop) < 2) return;
    tour.scrollGoal = { box, to };        // the highlight goes where the rows end up (tourHoles), and they glide into it
    box.scrollTo({ top: to, behavior: smooth && !reduceMotion.matches ? 'smooth' : 'auto' });
  };
  // the parts of the open settings a step points at: its rows, its card (sub), or the whole category
  const tourSheetNodes = spec => {
    if (!setEl) return [];
    const visible = n => n.getClientRects().length > 0;
    if (spec.rows) {
      const rows = [...setEl.querySelectorAll('.am-set-label')].filter(n => spec.rows.includes(n.textContent) && visible(n))
        .map(n => n.closest('.am-set-row') || n);
      if (rows.length) return rows;
    }
    const heads = [...setEl.querySelectorAll('.am-set-subhead, .am-set-group')].filter(visible);
    const label = spec.sub || spec.cat;
    const head = heads.find(n => n.textContent.trim() === label);
    // a card inside a category (sub, or a label that is a card's heading): the heading and its card
    if (head && (spec.sub || head.matches('.am-set-subhead'))) return [head, head.nextElementSibling];
    const pane = setEl.querySelector('.am-set-pane');
    if (pane) return [pane];
    if (!head) return [];
    const out = [head];
    for (let n = head.nextElementSibling; n && !n.matches('.am-set-group, .am-set-foot'); n = n.nextElementSibling) out.push(n);
    return out;
  };
  const tourSheetClose = () => {
    if (!tour.sheet) return;
    closeSettings();
    setCat = tour.sheet.cat;
    tour.sheet = null;
  };

  // the holes now: [main, ...also], each a box or null. main null: a card in the middle
  const tourHoles = () => {
    const page = tour.pages[tour.i], s = page.step;
    if (!s || isMobile()) return [null];
    if (s.whole) return [{ left: 0, top: 0, right: innerWidth, bottom: innerHeight, k: 0 }];
    let main = null, edge = null;                      // edge: the settings' scroll box; its highlight stays inside
    if (s.set) {
      if (tour.found && setEl) {
        const nodes = tourSheetNodes(s.set);
        const box = nodes[0] && nodes[0].closest('.am-set-pane, .am-set');
        // still gliding there: where the rows will be once it stops (a user's own scroll ends it)
        const goal = tour.scrollGoal;
        let dy = 0;
        if (goal && goal.box === box && Math.abs(box.scrollTop - goal.to) > 1 && !tour.userScrolled) dy = box.scrollTop - goal.to;
        else tour.scrollGoal = null;
        edge = box && box.getBoundingClientRect();
        main = tourRect(nodes, edge, dy);
      }
    } else if (s.target) main = tourRect(s.target());
    const isBar = s.target && !s.set && (s.target()[0] === bar || bar.contains(s.target()[0] || null));
    // settings rows sit 14 px inside their card: the ring goes just past the card's edge, with room above and below
    main = s.set ? tourPad(main, 16, 10) : tourPad(main);
    // a whole page of the settings fills its box: the padding (and the ring's glow) must not spill over the panel
    if (main && edge) Object.assign(main, { left: Math.max(main.left, edge.left + 5), top: Math.max(main.top, edge.top + 5),
      right: Math.min(main.right, edge.right - 5), bottom: Math.min(main.bottom, edge.bottom - 5) });
    const out = [main && Object.assign(main, { k: isBar && formNow === 'rail' || s.target && s.target()[0] === bar ? 26 : 14 })];
    if (s.also && !tourIdle()) for (const n of s.also()) {
      const r = tourPad(tourRect([n]));
      if (r && !(main && r.left >= main.left && r.right <= main.right && r.top >= main.top && r.bottom <= main.bottom)) out.push(Object.assign(r, { k: 26 }));
    }
    return out;
  };
  // put the cover, the rings and the card in place. Runs a few times a second: the targets move (a menu opens, the
  // bar moves to another side, settings scroll)
  const tourPlace = () => {
    if (!tourEl) return;
    if (zenEl && !zenPreview || isFullscreen()) { endTour('later'); return; }
    // auto-hide: the bar stays while the tour is on, but on the Auto-hide step itself, so it can be seen working
    if (!(tour.pages[tour.i].step && tour.pages[tour.i].step.id === 'behavior')) revealBar(1500);
    if (bar.classList.contains('am-autohid')) syncAutoHide();
    const { dim, rings, card } = tourUi;
    const page = tour.pages[tour.i], s = page.step;
    if (page.kind === 'home') return;
    // Zen opened from somewhere else (its shortcut, the sidebar) on another step: on to the Zen steps
    if (zenPreview && !(s && (s.zen || s.id === 'zen'))) {
      const z = tour.pages.findIndex(p => p.step && p.step.zen);
      if (z >= 0) { tourShow(z); return; }
    }
    // the settings were built again (a preset, Reset): back to what the step points at
    if (s && s.set && tour.found && setEl && tour.sheetEl !== setEl) tourSheetScroll(s.set, false);

    // something to try: done turns it green, and "play" moves on by itself
    if (s && s.try) {
      const done = !!s.try.done();
      if (done !== tourUi.tryRow.classList.contains('am-done')) {
        tourUi.tryRow.classList.toggle('am-done', done);
        tourUi.tryText.textContent = done ? (s.id === 'play' ? 'Nice. Here we go.' : 'Nice!') : s.try.text;
        tourUi.main.classList.toggle('am-tour-pulse', done);
      }
      if (done && (s.id === 'play' || s.auto) && !tour.doneAt) {
        tour.doneAt = setTimeout(() => { if (tour && tour.pages[tour.i] === page) tourNext(1); }, 900);
      }
    }

    const holes = tourHoles();
    const W = innerWidth, H = innerHeight;
    // the cut-outs as drawn: each eases toward where its target is now (the cover and its outline together, every
    // frame). A new step glides there; a scroll is followed softly, never snapped. Reduced motion: at once
    const real = holes.filter(Boolean);
    const now0 = performance.now(), dt = Math.min(64, now0 - (tour.frameAt || now0)) / 1000;
    tour.frameAt = now0;
    // a critically damped spring for each edge: it starts slowly, speeds up and settles without overshooting, so no
    // frame jumps far (an ease that moves a share of the distance each frame starts with its biggest step)
    const W0 = 16, still = reduceMotion.matches;
    const was = tour.drawn || [];
    tour.drawn = real.map((r, i) => {
      // a new cut-out grows out of the one before it, or the middle of where it goes
      const from = was[i] || (was[0] && { ...was[0], v: {} }) ||
        { left: (r.left + r.right) / 2, right: (r.left + r.right) / 2, top: (r.top + r.bottom) / 2, bottom: (r.top + r.bottom) / 2, k: r.k, v: {} };
      const d = { v: {} };
      for (const e of ['left', 'top', 'right', 'bottom', 'k']) {
        let x = from[e], v = (from.v && from.v[e]) || 0;
        if (still) { x = r[e]; v = 0; } else {
          for (let t = dt; t > 0; t -= 1 / 120) {           // small steps: steady at any frame rate
            const h = Math.min(t, 1 / 120);
            v += (W0 * W0 * (r[e] - x) - 2 * W0 * v) * h;
            x += v * h;
          }
          if (Math.abs(x - r[e]) < 0.25 && Math.abs(v) < 4) { x = r[e]; v = 0; }
        }
        d[e] = x; d.v[e] = v;
      }
      return d;
    });
    const shown = tour.drawn;
    const path = `path(evenodd, "M0 0H${W}V${H}H0Z${shown.map(r => tourRound(r, r.k)).join('')}")`;
    if (dim.amKey !== path) { dim.amKey = path; dim.style.clipPath = path; }
    while (rings.children.length < shown.length) el('div', 'am-tour-ring', rings);
    [...rings.children].forEach((g, i) => {
      const r = shown[i];
      g.hidden = !r || (r.right - r.left) * (r.bottom - r.top) > W * H * .5;      // no ring around the whole window
      if (!r) return;
      const key = [r.left, r.top, r.right, r.bottom, r.k].map(v => v.toFixed(1)).join();
      if (g.amKey === key) return;
      g.amKey = key;
      Object.assign(g.style, { transform: `translate(${r.left}px, ${r.top}px)`, width: r.right - r.left + 'px', height: r.bottom - r.top + 'px', borderRadius: r.k + 'px' });
    });

    // the card: on the page side of a bar target, left of the settings. It moves only once the target has stopped
    // moving (a settings page gliding, a menu opening), then glides there once, and keeps to the side it took first:
    // following every frame of a scroll made it jump and flip sides
    const t = holes[0];
    const now = performance.now();
    const tk = t ? [t.left, t.top, t.right, t.bottom].map(Math.round).join() : '';
    if (tk !== tour.tKey) { tour.tKey = tk; tour.tAt = now; }
    if (now - tour.tAt < 180) return;
    const onBar = t && s && s.target && !s.whole && !s.set && (s.target()[0] === bar || bar.contains(s.target()[0] || null));
    const prefer = tour.side || (onBar ? { bottom: 'top', top: 'bottom', left: 'right', right: 'left' }[posNow] : s && s.side ? s.side : s && s.set ? 'left' : null);
    // a hole as big as the page ("play"): the card sits in a bottom corner instead of in the middle of it
    const big = t && (t.right - t.left) * (t.bottom - t.top) > W * H * .5;
    let x, y;
    if (big) {                                             // bottom right, above a bar at the bottom
      const br = bar.getBoundingClientRect();
      x = s && s.corner === 'left' ? 24 : W - card.offsetWidth - 24;
      y = H - card.offsetHeight - 24;
      if (br.height && br.top > H / 2 && br.right > x) y = Math.min(y, br.top - card.offsetHeight - 16);
    } else {
      let side;
      [x, y, side] = tourSpot(t, card.offsetWidth, card.offsetHeight, prefer);
      if (side) tour.side = side;
    }
    const ck = Math.round(x) + ',' + Math.round(y);
    if (card.amKey === ck) return;
    // a few pixels: not worth a move
    if (card.amKey && Math.abs(parseFloat(card.style.left) - x) < 4 && Math.abs(parseFloat(card.style.top) - y) < 4) return;
    const first = !card.amKey;
    if (first) card.style.transition = 'none';
    card.amKey = ck;
    card.style.left = Math.round(x) + 'px';
    card.style.top = Math.round(y) + 'px';
    card.style.visibility = '';
    if (first) { void card.offsetWidth; card.style.transition = ''; }
  };

  const tourUndo = () => {
    const u = tour.undo;
    tour.undo = null;
    clearTimeout(tour.doneAt);
    tour.doneAt = 0;
    if (u) u();
  };
  // end it. how: 'done' / 'skip' (marked as seen), 'later' (shown again on the next page load), 'off' (amOff)
  const endTour = how => {
    if (!tourEl) return;
    cancelAnimationFrame(tourTimer);
    cancelAnimationFrame(tourRaf);
    tourUndo();
    tourSheetClose();
    if (zenPreview) closeZen();
    if (tour.gm) gmShut();                   // opened by the tour: closed unsaved
    if (how === 'done' || how === 'skip') tourMark();
    const root = tourEl, back = tour.back;
    tourEl = null;
    tour = null;
    document.documentElement.classList.remove('am-tour-on');
    if (root.contains(document.activeElement)) document.activeElement.blur();
    // not back into the bar: focus there keeps an auto-hiding bar awake (autohide.js)
    if (back && back.isConnected && !bar.contains(back)) back.focus({ preventScroll: true });
    root.inert = true;
    root.classList.add('am-tour-out');
    if (how === 'off') root.remove(); else setTimeout(() => root.remove(), dur(180));
  };

  // the gradient maker's steps (every frame): its Cancel and Apply are locked while more of its steps follow in this run.
  // On the last one they work; closing it there (Apply or Cancel) goes on to the next step by itself
  const tourGmWatch = () => {
    const page = tour.pages[tour.i], s = page && page.step;
    if (!s || !s.gm) return;
    if (gmApi) {
      tour.gmSeen = true;
      const run = tour.run || [], k = run.indexOf(tour.i);
      gmApi.lock(run.slice(k + 1).some(j => tour.pages[j].step.gm));
    } else if (tour.gmSeen && !gmEl && !gmOpening) { tour.gmSeen = false; tour.gm = false; tourNext(1); }
  };
  // the next page of the run (tour.run: page numbers) in direction d whose step is offered now; past either end of
  // the run: back to the tiles
  const tourNext = d => {
    const run = tour.run || [];
    for (let k = run.indexOf(tour.i) + d; k >= 0 && k < run.length; k += d) {
      const s = tour.pages[run[k]].step;
      if (!s.when || s.when()) { tourShow(run[k]); return; }
    }
    tourShow(0);
  };
  const tourRun = run => { tour.run = run; tour.i = 0; tourNext(1); };
  // the basics done: Start closes the tour ("Start listening")
  const tourBasicsDone = () => { const d = tourDone(); return tour.pages.every(p => !p.step || !p.step.basic || d.has(p.step.id)); };

  const tourButton = (parent, text, cls, fn) => {
    const b = el('button', 'am-set-btn ' + cls, parent);
    b.type = 'button';
    b.textContent = text;
    b.addEventListener('click', fn);
    return b;
  };
  // a line of key hints: [[keys, what they do], ...]
  const tourKeyHint = (parent, list) => {
    const box = el('div', 'am-tour-hint', parent);
    for (const [k, what] of list) {
      const item = el('span', 'am-tour-hintitem', box);
      for (const part of k.split(' ')) el('kbd', null, item).textContent = part;
      el('span', null, item).textContent = what;
    }
    return box;
  };
  const tourIcon = (parent, d, cls) => { const s = svg(d); s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true'); parent.append(s); return s; };

  // the first page: a wall of tiles, one per chapter, and a big one to start
  const tourHome = () => {
    const { home } = tourUi;
    home.replaceChildren();
    const partial = tour.partial, done = tourDone(), basics = !partial && tourBasicsDone();
    const head = el('div', 'am-tour-hhead', home);
    el('div', 'am-tour-hkick', head).textContent = 'r1ytm ' + VERSION_NAME;
    el('div', 'am-tour-htitle', head).textContent = partial ? "What's new" : basics ? 'What next?' : tourFresh ? 'Welcome' : 'Take a tour';
    el('div', 'am-tour-hsub', head).textContent = partial ? 'A quick look at what was added.' :
      basics ? 'Pick a part to explore, or start listening.' : 'Start with the basics, or pick a tile.';
    // a pre-release (version_name like 2.0-pre): said so, under the title
    if (/pre|beta|rc/i.test(VERSION_NAME)) el('div', 'am-tour-hpre', head).textContent = 'Pre-release: things may still change before the full release.';
    const grid = el('div', 'am-tour-grid', home);
    let n = 0;
    const tile = (label, sub, cls, color, w, h, icon, go) => {
      const b = el('button', 'am-tour-tile ' + cls, grid);
      b.type = 'button';
      b.style.setProperty('--c', color);
      b.style.gridColumn = 'span ' + w;
      b.style.gridRow = 'span ' + h;
      b.style.animationDelay = n++ * 45 + 'ms';
      if (icon) tourIcon(b, icon, 'am-tour-ticon');
      const t = el('span', 'am-tour-tlabel', b);
      t.textContent = label;
      if (sub) el('span', 'am-tour-tsub', b).textContent = sub;
      b.addEventListener('click', go);
      return b;
    };
    // counted: what is offered right now (the tape step is left out while there is no tape)
    const steps = tour.pages.filter(p => p.step && p.step.id !== 'play' && (!p.step.when || p.step.when()));
    const ix = f => tour.pages.map((p, i) => p.step && f(p) ? i : -1).filter(i => i > 0);
    const nb = steps.filter(p => p.step.basic).length;
    // every step in order, then back to the tiles
    if (!partial) {
      const full = tourButton(head, '', 'am-tour-full', () => tourRun(ix(() => true)));
      tourIcon(full, P.play, 'am-tour-fullicon');
      el('span', null, full).textContent = 'Full tour';
      el('span', 'am-tour-fullsub', full).textContent = steps.length + ' steps';
    }
    const start = partial ? tile('See it', steps.length + (steps.length === 1 ? ' step' : ' steps'), 'am-tour-start', '#fa586a', 2, 2, P.play,
        () => tourRun(ix(() => true)))
      : basics ? tile('Start listening', 'Close the tour', 'am-tour-start', '#fa586a', 2, 2, P.play, () => endTour('done'))
      : tile('Start', 'The basics, ' + nb + ' steps', 'am-tour-start', '#fa586a', 2, 2, P.play,
        () => tourRun(ix(p => p.step.basic || p.step.id === 'play')));
    // the cover as the tile's own background, with the shade over it: a separate <img> could be painted over the
    // label and stay so until something else repainted the tile
    if (!tourIdle() && art.src) {
      start.classList.add('am-tour-hasart');
      start.style.setProperty('--art', 'url(' + JSON.stringify(art.src) + ')');
    }
    const chapters = [...new Set(steps.map(p => p.ch))];
    for (const ch of chapters) {
      const c = TOUR_CHAPTERS[ch] || { color: '#555', w: 1, h: 1 };
      const mine = steps.filter(p => p.ch === ch), k = mine.length, left = mine.filter(p => !done.has(p.step.id)).length, all = !left;
      const t = tile(ch, all ? 'Done' : left < k ? left + ' of ' + k + ' left' : k + (k === 1 ? ' step' : ' steps'), all ? 'am-tour-tdone' : '', c.color, partial ? 1 : c.w, c.h, c.icon,
        // on from where Start (or an earlier visit) got to: only what has not been shown; a finished part runs again.
        // ('play' goes before the bar's steps: seen, too, once they are)
        () => tourRun(ix(p => p.ch === ch && (all || (!done.has(p.step.id) && !(p.step.id === 'play' && done.has('bar')))))));
      if (all) tourIcon(t, 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z', 'am-tour-tcheck');
      else if (mine.some(p => p.isNew)) el('span', 'am-tour-tnew', t).textContent = 'New';
    }
    const foot = el('div', 'am-tour-hfoot', home);
    // "Don't show this again": no tiles after the page loads (Settings > Misc > Updates still opens them)
    const hide = tourButton(foot, '', 'am-tour-link am-tour-check', () => {
      const on = store.get(TOUR_HIDE_KEY, '') !== '1';
      store.set(TOUR_HIDE_KEY, on ? '1' : '0');
      showHide();
    });
    hide.setAttribute('role', 'checkbox');
    const box = el('span', 'am-tour-box', hide);
    box.append(svg('M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z'));
    el('span', null, hide).textContent = "Don't show this again";
    const showHide = () => { const on = store.get(TOUR_HIDE_KEY, '') === '1'; hide.setAttribute('aria-checked', String(on)); hide.classList.toggle('am-on', on); };
    showHide();
    if (partial) tourButton(foot, 'All changes', 'am-tour-link', () => { endTour('later'); openChangelog('all'); });
    tourButton(foot, 'Later', 'am-tour-link', () => endTour('later')).title = 'Remind me on the next page load';
    tourButton(foot, 'Close', 'am-tour-link', () => endTour('skip'));
    if (!isMobile()) tourKeyHint(foot, [['← ↑ ↓ →', 'pick a tile'], ['Enter', 'open it']]);
    start.focus({ preventScroll: true });
  };

  const tourShow = i => {
    tourUndo();
    tour.i = i;
    tour.tried = false;
    const page = tour.pages[i], s = page.step;
    tour.side = null;
    tour.scrollGoal = null;
    tour.userScrolled = false;
    const { root, home, card, tag, neu, count, title: head, body, ctl, tryRow, tryText, foot, main } = tourUi;
    root.classList.toggle('am-tour-athome', page.kind === 'home');
    if (page.kind === 'home') {
      tourSheetClose();
      if (zenPreview) closeZen();
      if (tour.gm) { tour.gm = false; gmShut(); }
      closeMenu();
      tourHome();
      return;
    }
    tour.found = false;
    tour.gmSeen = false;
    if (s && s.zen) openZenPreview();
    else if (zenPreview) closeZen();
    if (s && s.gm) { tour.gm = true; tourGmOpen(typeof s.gm === 'string' ? s.gm : ''); }
    else if (tour.gm) { tour.gm = false; gmShut(); }
    if (s && s.set && !isMobile()) {
      tour.found = tourSheetOpen(s.set);
      if (!tour.found) tourSheetClose();                   // no such category: a card in the middle, over the page
    } else tourSheetClose();
    if (s && s.before) tour.undo = s.before();

    if (s && s.id !== 'play') tourDoneAdd(s.id);
    const run = (tour.run || []).filter(k => { const t = tour.pages[k].step; return t.id !== 'play' && (!t.when || t.when()); }), last = tour.run && tour.run.indexOf(i) === tour.run.length - 1;
    tag.replaceChildren();
    const c = s && TOUR_CHAPTERS[page.ch];
    if (c && c.icon) tourIcon(tag, c.icon, 'am-tour-tagicon');
    el('span', null, tag).textContent = page.ch || 'r1ytm';
    tag.style.setProperty('--c', c ? c.color : '#fa586a');
    neu.hidden = !page.isNew;
    neu.textContent = page.isNew ? 'New' : '';
    count.textContent = s && s.id !== 'play' ? (run.indexOf(i) + 1) + ' / ' + run.length : '';
    head.textContent = s ? s.title : page.title;
    body.textContent = s ? (typeof s.text === 'function' ? s.text() : s.text) : page.text;
    ctl.replaceChildren();
    if (s && s.controls) s.controls(ctl);
    tryRow.hidden = !(s && s.try);
    tryRow.classList.remove('am-done');
    main.classList.remove('am-tour-pulse');
    if (s && s.try) tryText.textContent = s.try.text;

    foot.replaceChildren();
    tourButton(foot, 'Back', 'am-tour-push am-set-soft', () => tourNext(-1));
    const next = tourButton(foot, s && s.id === 'play' ? 'Skip' : last ? 'Done' : 'Next', 'am-set-primary', () => tourNext(1));
    next.focus({ preventScroll: true });
    // the keys, until they have been used once (then never again)
    tourUi.keys.replaceChildren();
    if (!isMobile() && store.get(TOUR_KEYS_KEY, '') !== '1') tourKeyHint(tourUi.keys, [['← →', 'back and next'], ['Esc', 'close']]);
    card.classList.remove('am-tour-swap');
    void card.offsetWidth;
    card.classList.add('am-tour-swap');
    tourPlace();
    cancelAnimationFrame(tourRaf);
    tourRaf = requestAnimationFrame(() => { tourPlace(); root.classList.remove('am-tour-first'); });
  };

  // from: undefined = every step; a version = as an update from it would show; list = just these steps
  // Settings > Misc > What's new (and its shortcut): the tour's page of what 2.0 added; the written list is linked from it
  const openWhatsNew = () => startTour(undefined, tourValid().filter(s => cmpV(s.since, TOUR_FIRST) >= 0));
  const startTour = (from, list) => {
    if (zenEl || isFullscreen()) return;
    endTour('later');
    closeMenu();
    closeSettings();
    closePalette();
    closeChangelog();
    const valid = tourValid();
    let steps = list || valid;
    if (!list && from !== undefined && cmpV(from, TOUR_FIRST) >= 0) steps = valid.filter(s => cmpV(s.since, from) > 0);
    const here = tourHere;
    const play = valid.find(s => s.id === 'play');
    steps = steps.filter(s => s.id !== 'play' && here(s));
    if (!steps.length) return;
    const partial = steps.length < valid.filter(s => s.id !== 'play' && here(s)).length;
    // a song first, when the bar is in it (the step skips itself if one is loaded)
    const firstBar = steps.findIndex(s => s.ch === 'The bar');
    if (play && firstBar >= 0) steps.splice(firstBar, 0, play);
    const pages = [{ kind: 'home' }];
    for (const s of steps) pages.push({ step: s, ch: s.ch, isNew: !tourFresh && cmpV(s.since, TOUR_FIRST) >= 0 });

    const root = tourEl = el('div', 'am-tour am-tour-first', document.body);
    document.documentElement.classList.add('am-tour-on');
    tour = { pages, i: 0, run: null, undo: null, sheet: null, found: false, back: document.activeElement, partial, tried: false, doneAt: 0 };
    const dim = el('div', 'am-tour-dim', root);
    const rings = el('div', 'am-tour-rings', root);
    const card = el('div', 'am-tour-card', root);
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-labelledby', 'am-tour-title');
    const top = el('div', 'am-tour-top', card);
    const tag = tourButton(top, '', 'am-tour-tag', () => tourShow(0));
    tag.title = 'All tiles';
    const neu = el('span', 'am-tour-new', top);
    const count = el('span', 'am-tour-count', top);
    const x = tourButton(top, '', 'am-tour-x', () => endTour('skip'));
    x.title = 'Close the tour';
    x.setAttribute('aria-label', 'Close the tour');
    x.append(svg(P_CLOSE));
    const main = el('div', 'am-tour-main', card);
    main.setAttribute('aria-live', 'polite');
    const title = el('div', 'am-tour-title', main);
    title.id = 'am-tour-title';
    const body = el('div', 'am-tour-body', main);
    const ctl = el('div', 'am-tour-ctls', main);
    const tryRow = el('div', 'am-tour-try', main);
    const tryText = el('span', null, tryRow);
    const foot = el('div', 'am-tour-foot', card);
    tourUi.keys = el('div', 'am-tour-keys', card);
    const home = el('div', 'am-tour-home', root);
    home.setAttribute('role', 'dialog');
    home.setAttribute('aria-modal', 'true');
    home.setAttribute('aria-label', 'r1ytm tour');
    Object.assign(tourUi, { root, dim, rings, card, tag, neu, count, title, body, ctl, tryRow, tryText, foot, main, home });
    root.classList.toggle('am-tour-still', reduceMotion.matches);
    // clicks on the cover and the card stay here; the holes are not ours, so the page gets those. A click on the
    // cover does nothing but nudge the card (only ×, Esc, Later or Skip end the tour): trying things, a click lands
    // beside the hole easily
    for (const t of ['click', 'dblclick', 'contextmenu', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend']) {
      root.addEventListener(t, e => {
        e.stopPropagation();
        if (t === 'contextmenu') e.preventDefault();
        if (t === 'click' && e.target === dim && !reduceMotion.matches) {
          card.classList.remove('am-tour-nudge');
          void card.offsetWidth;
          card.classList.add('am-tour-nudge');
        }
      });
    }
    root.addEventListener('wheel', e => { e.stopPropagation(); if (!card.contains(e.target) && !home.contains(e.target)) e.preventDefault(); }, { passive: false });
    // every frame: the cut-out follows a scroll exactly (rings and cover); the card waits for it to settle
    const loop = () => { if (!tourEl || tourEl !== root) return; tourPlace(); tourGmWatch(); tourTimer = requestAnimationFrame(loop); };
    tourTimer = requestAnimationFrame(loop);
    card.style.visibility = 'hidden';                     // until it has a place
    tourShow(0);
  };
  window.amTour = from => startTour(from);

  // While the tour runs, keys on the card or on nothing in particular are ours: no r1ytm shortcut and no YouTube Music
  // hotkey fires (Space would pause). Keys in something the user clicked in a hole (a slider, the pad) go there.
  const tourKeys = e => {
    if (!tourEl) return;
    const a = document.activeElement;
    const atHome = tour.pages[tour.i].kind === 'home';
    const box = atHome ? tourUi.home : tourUi.card;
    const inBox = box.contains(e.target);
    const live = !inBox && !atHome && a && a !== document.body && !tourEl.contains(a) && !(zenEl && zenEl.contains(a)) && a !== gmEl;
    if (e.key === 'Escape') {
      e.stopImmediatePropagation();
      e.preventDefault();
      if (e.type !== 'keydown' || e.repeat) return;
      if (menuEl) closeMenu(); else endTour('skip');
      return;
    }
    // ← → move the tour anywhere but where they mean something: a slider, a text box, the equalizer pad
    const arrowsTaken = a && a.matches && a.matches('input:not([type=button], [type=checkbox], [type=color]), textarea, select, [role=slider], [contenteditable=""], [contenteditable=true]');
    if (live && !((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !arrowsTaken)) return;
    e.stopImmediatePropagation();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Tab') {
      e.preventDefault();
      if (e.type !== 'keydown') return;
      const all = [...box.querySelectorAll('button')].filter(b => !b.hidden && b.getClientRects().length);
      const i = all.indexOf(a);
      const n = all[i < 0 ? 0 : (i + (e.shiftKey ? -1 : 1) + all.length) % all.length];
      if (n) n.focus({ preventScroll: true });
      return;
    }
    if (!atHome && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !(inBox && a.closest('.am-tour-seg'))) {
      e.preventDefault();
      if (e.type !== 'keydown' || e.repeat) return;
      if (store.get(TOUR_KEYS_KEY, '') !== '1') store.set(TOUR_KEYS_KEY, '1');      // learnt: no more hint
      tourNext(e.key === 'ArrowRight' ? 1 : -1);
      return;
    }
    if (atHome && /^Arrow/.test(e.key)) {
      e.preventDefault();
      if (e.type !== 'keydown') return;
      // move to the nearest tile that way
      const tiles = [...tourUi.home.querySelectorAll('.am-tour-tile')];
      const cur = tiles.includes(a) ? a.getBoundingClientRect() : null;
      if (!cur) { if (tiles[0]) tiles[0].focus(); return; }
      const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      const cx = (cur.left + cur.right) / 2, cy = (cur.top + cur.bottom) / 2;
      let best = null, bd = Infinity;
      for (const t of tiles) {
        if (t === a) continue;
        const r = t.getBoundingClientRect(), x = (r.left + r.right) / 2 - cx, y = (r.top + r.bottom) / 2 - cy;
        const along = x * dx + y * dy;
        if (along <= 4) continue;
        const d = along + Math.abs(x * dy + y * dx) * 2;
        if (d < bd) { bd = d; best = t; }
      }
      if (best) best.focus();
      return;
    }
    if (/^(Arrow|Page|Home|End)/.test(e.key) || (e.key === ' ' || e.key === 'Enter') && !inBox) e.preventDefault();
  };
  for (const type of ['keydown', 'keyup', 'keypress']) addEventListener(type, tourKeys, true);
  // the tiles are a modal page: focus stays on them
  addEventListener('focusin', e => {
    if (!tourEl || tour.pages[tour.i].kind !== 'home' || tourUi.home.contains(e.target)) return;
    const b = tourUi.home.querySelector('.am-tour-tile');
    if (b) b.focus({ preventScroll: true });
  }, true);
  addEventListener('resize', () => { if (tourEl) tourPlace(); });
  // the user scrolls the settings: the highlight follows the rows again, not where the tour's glide was going
  for (const t of ['wheel', 'touchmove']) addEventListener(t, e => { if (tourEl && setEl && setEl.contains(e.target)) tour.userScrolled = true; }, { capture: true, passive: true });

  const tourStyle = el('style', null, document.head);
  tourStyle.textContent = `
    .am-tour { position: fixed; inset: 0; z-index: 100006; overflow: hidden; pointer-events: none;
      font-family: var(--am-font, "Switzer", "SF Pro", system-ui, sans-serif); color: #fff; }
    .am-tour.am-tour-out { opacity: 0; transition: opacity .16s ease; }
    .am-tour-dim { position: absolute; inset: 0; background: rgb(0 0 0 / .6); pointer-events: auto; }
    .am-tour-ring { position: absolute; left: 0; top: 0; box-sizing: border-box; pointer-events: none; border: 2px solid rgb(255 255 255 / .55);
      box-shadow: 0 0 0 4px rgb(250 88 106 / .25); will-change: transform; }
    .am-tour-ring[hidden] { display: none; }
    html.am-tour-on .am-set-back { background: none; }
    html.am-zen-on .am-tour { z-index: 2147483001; }
    .am-tour-nudge { animation: am-tour-shake .3s ease; }
    @keyframes am-tour-shake { 25% { translate: -5px 0; } 75% { translate: 5px 0; } }

    .am-tour-card { position: absolute; box-sizing: border-box; width: min(380px, calc(100% - 28px)); max-height: calc(100% - 28px);
      overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; padding: 18px 20px 16px; border-radius: 22px;
      pointer-events: auto; text-align: left;
      background: rgb(30 30 33 / .9); backdrop-filter: blur(40px) saturate(190%); -webkit-backdrop-filter: blur(40px) saturate(190%);
      border: 1px solid rgb(255 255 255 / .14); box-shadow: 0 20px 60px rgb(0 0 0 / .55), inset 0 1px 0 rgb(255 255 255 / .07);
      transition: left .35s cubic-bezier(.2, .8, .2, 1), top .35s cubic-bezier(.2, .8, .2, 1); }
    .am-tour-swap .am-tour-main { animation: am-tour-in .26s cubic-bezier(.2, .8, .2, 1); }
    @keyframes am-tour-in { from { opacity: 0; translate: 10px 0; } }
    .am-tour-athome .am-tour-card, .am-tour-athome .am-tour-rings { display: none; }
    .am-tour-athome .am-tour-dim { clip-path: none !important; }
    .am-tour-first .am-tour-ring, .am-tour-first .am-tour-card { transition: none; }
    .am-tour-still .am-tour-ring, .am-tour-still .am-tour-card, .am-tour-still .am-tour-tile { transition: none; animation: none; }
    .am-tour-still .am-tour-main { animation: none; }
    .am-tour-top { display: flex; align-items: center; gap: 8px; min-height: 26px; }
    .am-tour-card .am-tour-tag { all: unset; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px 4px 7px;
      border-radius: 8px; background: var(--c); font-size: 12.5px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; }
    .am-tour-card .am-tour-tag:hover { filter: brightness(1.12); }
    .am-tour-card .am-tour-tag:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
    .am-tour-tagicon { width: 15px; height: 15px; fill: currentColor; }
    .am-tour-new { padding: 3px 8px; border-radius: 7px; background: #fff; color: #111; font-size: 12px; font-weight: 800;
      letter-spacing: .04em; text-transform: uppercase; }
    .am-tour-new[hidden] { display: none; }
    .am-tour-count { margin-left: auto; font-size: 13px; color: rgb(255 255 255 / .45); font-variant-numeric: tabular-nums; }
    .am-tour-card .am-tour-x { all: unset; cursor: pointer; display: grid; place-items: center; width: 28px; height: 28px; margin-right: -6px;
      border-radius: 50%; color: rgb(255 255 255 / .6); }
    .am-tour-card .am-tour-x:hover { background: rgb(255 255 255 / .1); color: #fff; }
    .am-tour-card .am-tour-x:focus-visible { outline: 2px solid #fff; }
    .am-tour-x svg { width: 18px; height: 18px; fill: currentColor; }
    .am-tour-title { font-size: 26px; font-weight: 800; margin: 12px 0 0; line-height: 1.15; letter-spacing: -.01em; }
    .am-tour-body { font-size: 16.5px; line-height: 1.45; margin-top: 8px; color: rgb(255 255 255 / .78); }
    .am-tour-body:empty { display: none; }
    .am-tour-ctls { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 14px; }
    .am-tour-ctls:empty { display: none; }
    .am-tour-ctl { flex: 1 1 100%; }
    .am-tour-ctl-label { font-size: 12.5px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: rgb(255 255 255 / .5); margin-bottom: 6px; }
    .am-tour-seg { display: flex; gap: 4px; padding: 4px; border-radius: 14px; background: rgb(255 255 255 / .08); }
    .am-tour-segbtn { all: unset; flex: 1; cursor: pointer; text-align: center; padding: 9px 4px; border-radius: 10px; font-size: 15px; font-weight: 600;
      color: rgb(255 255 255 / .75); transition: background .15s ease, color .15s ease; }
    .am-tour-segbtn:hover { background: rgb(255 255 255 / .1); color: #fff; }
    .am-tour-segbtn.am-on { background: #fff; color: #111; }
    .am-tour-segbtn:focus-visible { outline: 2px solid #fff; outline-offset: 1px; }
    .am-tour-card .am-tour-big { width: 100%; padding: 12px; font-size: 16px; font-weight: 700; background: #fa586a; color: #fff; }
    .am-tour-card .am-tour-big:hover { filter: brightness(1.1); }
    .am-tour-try { display: flex; align-items: center; gap: 10px; margin-top: 14px; padding: 11px 14px; border-radius: 14px;
      background: rgb(255 255 255 / .07); font-size: 16px; font-weight: 600; transition: background .25s ease; }
    .am-tour-try[hidden] { display: none; }
    .am-tour-try.am-done { background: rgb(48 209 88 / .22); }
    .am-tour-foot { display: flex; align-items: center; gap: 6px; margin-top: 18px; }
    .am-tour-foot .am-set-btn { padding: 10px 16px; font-size: 15px; white-space: nowrap; }
    .am-tour-foot .am-set-primary { padding: 10px 26px; margin-left: auto; }
    .am-tour-pulse ~ .am-tour-foot .am-set-primary { animation: am-tour-nudge 1.2s ease-in-out infinite; }
    @keyframes am-tour-nudge { 50% { box-shadow: 0 0 0 6px rgb(255 255 255 / .18); } }
    .am-tour-card .am-set-btn:focus-visible { outline: 2px solid rgb(255 255 255 / .7); outline-offset: 1px; }
    .am-tour-card .am-set-primary:focus:not(:focus-visible) { background: #fff; }

    /* the tiles */
    .am-tour-home { display: none; position: absolute; inset: 0; box-sizing: border-box; pointer-events: auto; overflow: auto;
      flex-direction: column; justify-content: center; gap: 4vh; padding: 6vh 7vw;
      background: radial-gradient(120% 90% at 0% 0%, rgb(250 88 106 / .22), transparent 60%), rgb(10 10 12 / .78);
      backdrop-filter: blur(28px) saturate(160%); -webkit-backdrop-filter: blur(28px) saturate(160%); }
    .am-tour-athome .am-tour-home { display: flex; }
    .am-tour-hkick { font-size: 14px; font-weight: 700; letter-spacing: .18em; text-transform: uppercase; color: rgb(255 255 255 / .55); }
    .am-tour-htitle { font-size: clamp(44px, 7vw, 92px); font-weight: 300; line-height: 1; letter-spacing: -.02em; margin-top: 6px; }
    .am-tour-hsub { font-size: 19px; color: rgb(255 255 255 / .7); margin-top: 12px; }
    .am-tour-hpre { display: inline-block; margin-top: 12px; padding: 5px 12px; border-radius: 999px; font-size: 14px;
      color: #ffd88a; background: rgb(255 190 60 / .14); border: 1px solid rgb(255 190 60 / .35); }
    .am-tour-grid { --t: clamp(104px, 11.5vw, 168px); display: grid; grid-auto-flow: column dense; grid-template-rows: repeat(2, var(--t));
      grid-auto-columns: var(--t); gap: 10px; perspective: 1200px; padding: 6px; margin: -6px; overflow-x: auto; scrollbar-width: none; }
    .am-tour-tile { all: unset; position: relative; overflow: hidden; box-sizing: border-box; cursor: pointer; display: flex; flex-direction: column;
      justify-content: flex-end; padding: 14px 16px; background: var(--c); color: #fff; outline: 3px solid transparent; outline-offset: -3px;
      transform-origin: 0 50%; animation: am-tour-tile .5s cubic-bezier(.15, .85, .25, 1) backwards;
      transition: transform .18s ease, outline-color .15s ease, filter .15s ease; }
    @keyframes am-tour-tile { from { opacity: 0; transform: translateX(80px) rotateY(-50deg); } }
    .am-tour-tile:hover, .am-tour-tile:focus-visible { outline-color: #fff; transform: scale(1.035); z-index: 1; filter: brightness(1.08); }
    .am-tour-tile:active { transform: scale(.97); }
    .am-tour-ticon { position: absolute; left: 16px; top: 14px; width: 34%; max-width: 46px; aspect-ratio: 1; fill: currentColor; }
    .am-tour-tlabel { position: relative; font-size: 19px; font-weight: 700; line-height: 1.1; }
    .am-tour-tsub { position: relative; font-size: 13.5px; font-weight: 500; opacity: .75; margin-top: 3px; }
    .am-tour-tnew { position: absolute; right: 10px; top: 10px; padding: 3px 7px; background: #fff; color: #111; font-size: 11px;
      font-weight: 800; letter-spacing: .06em; text-transform: uppercase; }
    .am-tour-start { background: linear-gradient(135deg, #fa586a, #b5179e 70%, #7209b7); }
    .am-tour-start .am-tour-ticon { width: 64px; max-width: none; height: 64px; }
    .am-tour-start .am-tour-tlabel { font-size: clamp(28px, 3vw, 40px); font-weight: 800; }
    .am-tour-start .am-tour-tsub { font-size: 15px; }
    .am-tour-start.am-tour-hasart { background: linear-gradient(to top, rgb(0 0 0 / .75), rgb(0 0 0 / .1) 60%, rgb(250 88 106 / .25)),
      var(--art) center / cover, #b5179e; }
    .am-tour-hasart .am-tour-ticon, .am-tour-hasart .am-tour-tlabel, .am-tour-hasart .am-tour-tsub { filter: drop-shadow(0 1px 6px rgb(0 0 0 / .6)); }
    .am-tour-home .am-tour-full { all: unset; cursor: pointer; display: flex; width: max-content; align-items: center; gap: 8px; margin-top: 14px;
      padding: 8px 16px 8px 12px; border-radius: 999px; background: rgb(255 255 255 / .1); font-size: 15px; font-weight: 700; color: #fff;
      transition: background .15s ease; }
    .am-tour-home .am-tour-full:hover, .am-tour-home .am-tour-full:focus-visible { background: rgb(255 255 255 / .2); }
    .am-tour-fullicon { width: 18px; height: 18px; fill: currentColor; }
    .am-tour-fullsub { font-weight: 500; color: rgb(255 255 255 / .6); }
    .am-tour-hfoot { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .am-tour-tcheck { position: absolute; right: 10px; top: 10px; width: 22px; height: 22px; padding: 3px; border-radius: 50%;
      background: #fff; fill: #111; }
    .am-tour-tdone .am-tour-tsub { opacity: .9; }
    .am-tour-home .am-tour-hfoot .am-tour-check { display: inline-flex; flex-direction: row; align-items: center; gap: 8px; margin-right: 8px; }
    .am-tour-box { width: 16px; height: 16px; border-radius: 4px; box-sizing: border-box; border: 1.5px solid rgb(255 255 255 / .55);
      display: grid; place-items: center; }
    .am-tour-box svg { width: 13px; height: 13px; fill: #111; opacity: 0; }
    .am-tour-check.am-on .am-tour-box { background: #fff; border-color: #fff; }
    .am-tour-check.am-on .am-tour-box svg { opacity: 1; }
    .am-tour-sethint { display: flex; align-items: center; gap: 2px; margin-left: auto; padding: 4px; border-radius: 999px; flex-shrink: 0;
      background: rgb(250 88 106 / .16); font-size: 13px; color: rgb(255 255 255 / .9); white-space: nowrap; }
    .am-tour-sethint + .am-set-x { margin-left: 0; }
    .am-tour-sethint-t { padding: 0 8px 0 10px; }
    .am-tour-sethint button { all: unset; cursor: pointer; padding: 5px 12px; border-radius: 999px; font-weight: 600; }
    .am-tour-sethint .am-tour-sethint-go { background: #fa586a; color: #fff; }
    .am-tour-sethint .am-tour-sethint-x { color: rgb(255 255 255 / .55); }
    .am-tour-sethint button:hover, .am-tour-sethint button:focus-visible { filter: brightness(1.15); color: #fff; }
    .am-tour-hfoot .am-tour-hint { margin-left: auto; }
    .am-tour-hint { display: flex; flex-wrap: wrap; gap: 6px 16px; font-size: 13px; color: rgb(255 255 255 / .5); }
    .am-tour-hintitem { display: inline-flex; align-items: center; gap: 4px; }
    .am-tour-hintitem span { margin-left: 3px; }
    .am-tour-hint kbd { min-width: 20px; padding: 2px 6px; box-sizing: border-box; border-radius: 6px; text-align: center;
      font-family: inherit; font-size: 12px; font-weight: 600; line-height: 1.3; color: rgb(255 255 255 / .8); background: rgb(255 255 255 / .1);
      box-shadow: inset 0 -1px 0 rgb(255 255 255 / .12); }
    .am-tour-home .am-tour-hint { font-size: 15px; }
    .am-tour-home .am-tour-hint kbd { font-size: 14px; padding: 3px 8px; }
    .am-tour-keys:empty { display: none; }
    .am-tour-keys { margin-top: 12px; display: flex; justify-content: center; }
    .am-tour-home .am-tour-link { all: unset; cursor: pointer; padding: 8px 4px; margin-right: 18px; font-size: 16px; font-weight: 600;
      color: rgb(255 255 255 / .6); }
    .am-tour-home .am-tour-link:hover, .am-tour-home .am-tour-link:focus-visible { color: #fff; text-decoration: underline; }
    @media (max-width: 700px) {
      .am-tour-home { justify-content: flex-start; }
      .am-tour-grid { grid-template-rows: repeat(3, var(--t)); --t: 30vw; }
    }
    @media (prefers-reduced-motion: reduce) { .am-tour-ring, .am-tour-card, .am-tour-tile, .am-tour-main { transition: none; animation: none; } }
  `;

  // after the page has loaded: the steps not seen yet. Not over zen, fullscreen, the settings or anything else of
  // ours, not while typing, not in a background tab; it waits for those (up to about 10 minutes)
  let tourWait = 0;
  const tourOffer = () => {
    let tries = 0;
    const go = () => {
      if (!tourDue() || tourEl) return;
      const a = document.activeElement;
      if (mobEl || zenEl || setEl || clEl || gmEl || palEl || menuEl || document.hidden || isFullscreen() ||
          a && (a.isContentEditable || /^(INPUT|TEXTAREA)$/.test(a.tagName))) {
        if (++tries < 300) tourWait = setTimeout(go, 2000);
        return;
      }
      const news = tourUnseen();                            // new steps since it was closed: shown as "What's new"
      startTour(undefined, news.length ? news : undefined);
    };
    tourWait = setTimeout(go, TOUR_WAIT_MS);
  };
  tourOffer();

  const tourOff = () => {
    clearTimeout(tourWait);
    endTour('off');
    tourStyle.remove();
  };

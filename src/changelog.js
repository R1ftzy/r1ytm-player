  /* ---------- "What's new": a popup with the changes, after an update ---------- */
  // The version last seen is kept in localStorage ("am-seen-version"). When the script's VERSION (put in by build.mjs
  // from the manifest) is newer, the popup lists every version since then, once, a moment after the page has loaded.
  // Setting "Show what's new after an update" (Misc) turns it off; Misc > What's new opens the whole list any time.
  // CHANGELOG: newest first. v is the manifest version; name (optional) is shown instead, like the manifest's version_name.
  // An entry newer than VERSION is the next update, still being made: it shows only in the
  // whole list (marked "Next update"), never as a popup.
  const CHANGELOG = [
    { v: '2.0.0', date: '2027-01-01', title: '2.0: plugins, and an API for your own scripts', items: [
      'Plugins: a new page in the settings to turn them on and off. Get more, and delete the ones you don\'t use, with the r1ytm Plugins extension',
      'New plugins: Trash bin (never play a song again) and A-B loop (drag A and B on the progress bar to repeat a part)',
      'The visualiser, Zen mode, AI songs, the equalizer, spatial sound, crossfade and vinyl are plugins now. Their settings are where they were',
      'Anyone can make a plugin: menu items, bar buttons, marks on the progress bar, shortcuts and settings',
      'Crossfade: off in albums now, and it leaves A-B loops alone. Sound has a switch for each',
      'The API: window.r1ytm has the song, the player, events, every setting and every shortcut action. Type r1ytm.help() in the console to start',
      'Settings export and import include your plugins\' settings and data',
      'A warning when YouTube Music shows its mobile version: r1ytm is made for desktop',
    ] },
    { v: '1.99992.0', name: '2.0-pre5', date: '2026-12-19', title: 'What is new, in the tour', items: [
      'After an update, the tour\'s What\'s new page comes up instead of the old popup',
    ] },
    { v: '1.9999.0', name: '2.0-pre3', date: '2026-12-19', title: 'Crossfade between songs (experimental)', items: [
      'Crossfade (Sound > Crossfade, off by default): a song fades out while the next one fades in, over 3 to 12 seconds. Pressing next gives a short one. It uses no extra data',
      'At every song change the new cover slowly fades in through soft circles (or water ripples), and an Album-colored visualiser blends the two songs\' colors (switches in Look)',
      'The visualiser has its own section in the settings',
      'Misc > Header > Logo: Music, R1ytm or Hidden. Hidden moves the search into its place',
      'A glow on the progress line, in the next cover\'s color, shows where the crossfade will start, once it is ready',
      'While it crossfades, the progress completes and turns into a wave in the album\'s color',
      'It goes through your equalizer and spatial sound. A song that fades out by itself is left to do so',
      'Songs that are made to run into each other (live albums, mixes) are crossfaded too: turn it off for those',
    ] },
    { v: '1.999.0', name: '2.0-pre2', date: '2026-12-17', title: 'Visualiser colours and motion, and a shorter tour', items: [
      'Visualiser motion now uses cava\'s maths and looks the same at any frame rate. New: Frame rate, Monstercat and Waves shapes, and Peaks that fall, fade or bounce',
      'Visualiser colours: your own gradient (2 to 8 colours) or one from the album cover, horizontal or vertical, with a flow speed and a Wave flow that ripples from every jump. Rainbow now moves. Pink is gone',
      'Visualiser size: Count and Width stay the same in any window, the ends are pinned to the bar (a setting), and it is taller by default',
      'Tour: Start shows just the basics, then you pick a part or start listening. There is also a Full tour button, and a new Visualiser part. It comes back on each load until you tick "Don\'t show this again"',
      'Gradient maker in the tour: Cancel and Apply wait until its steps are done',
      'Settings are tidier: most of the descriptions under them are gone',
    ] },
    { v: '1.99.0', name: '2.0-pre', date: '2026-12-14', title: '2.0: sound, a visualiser, AI songs and a tour', items: [
      'Sound (new settings page): an equalizer as one tone pad, warm to bright and mids forward or back, with Flat, Warm, Bright, Vocal and Scoop presets. Spatial sound makes the stereo wider and adds a small room. A limiter keeps it from clipping. Speed and the YouTube Music prompts moved here from Playback',
      'Visualiser (Look > Visualiser, off by default): the music as bars growing out of the player bar, on any side. Bars, Line, Dots or Matrix; white, the album\'s color, rainbow, pink, glass (blurred like the bar) or your own color; count, width, height, smoothing, glow, from the middle, and only on the player page',
      'AI songs: songs by known AI artists get a mark, or are skipped or hidden (Off / Mark / Skip / Hide). Mark an artist yourself from any 3-dot menu; "Not AI" always wins. The artist lists are downloaded and matched in your browser. A song you picked yourself is never skipped',
      'A tour: start from a page of tiles, or run it again from Misc > Updates. Every step is on the real page, so you click and see the change. It shows the bar, layouts, settings, the gradient maker, sound, AI songs and zen (as a preview, nothing is locked)',
      'Remove all r1ytm data (Misc > Your data): every setting, preset, font, background and mark is removed from this browser',
      'Gradient maker: Cancel and Apply stay at the bottom of the panel, and Apply lights up once you paint something',
      'New shortcuts, with no key until you set one: equalizer, spatial sound, visualiser, AI songs mode and the tour',
      'Fixed: auto-hide kept the bar up while the settings were open, and after you clicked a bar button',
      'Fixed: with the player page open, the wheel no longer scrolls the page behind it',
    ] },
    { v: '1.9.10', date: '2026-11-20', title: 'A tidier sidebar for the bar on the left', items: [
      'Left + Compact, in the sidebar: your library list now ends above the bar and scrolls in that space, instead of running behind the bar and the entries under it. Setting: Bar & menus > Size & position > Sidebar list ends above the bar',
      'No more line down the sidebar\'s edge (it showed with a custom background once you scrolled or opened the player). Setting: Hide sidebar edge line',
    ] },
    { v: '1.9.9', date: '2026-11-20', title: 'Faster everywhere, animation settings and fixes', items: [
      'Faster: the bar shows a click at once (play / pause, mute, like, shuffle, repeat), Lyrics and Up next open sooner from a closed player page, an auto-hidden bar comes back as soon as you point near it, the 3-dot menus open and run their actions about twice as fast, and the settings open faster',
      'Much less work in the background, in Firefox most of all: r1ytm no longer makes YouTube Music restyle the whole page several times a second, and does almost nothing in a background tab',
      'Animations (Look > Animations): turn every r1ytm animation off, or make them faster or slower (0.5× to 3×). Also in the Ctrl+K palette',
      'Art circle: when the player page closes (or you turn it off), the circle shrinks back into the bar. It, the custom background\'s blur and refraction are much lighter on the graphics card now',
      'Menus fade and slide in, shuffle gives a small press when clicked, and repeat one shows its 1 inside the icon',
      'Vinyl: the record goes away while the player page is closed',
      'Fixed: the repeat and shuffle icons didn\'t change on newer YouTube Music layouts',
      'Fixed: the bar could show the artist of another song (the one before, or one in the queue)',
      'Fixed: YouTube channels showed two round pictures with the artist picture on. High-quality art skipped many pictures',
    ] },
    { v: '1.9.8', date: '2026-11-16', title: 'Fixes: short windows, the up-next peek and the search box', items: [
      'Up-next peek: works again while the player page shows Lyrics or Related (or was left on them)',
      'The search box keeps its see-through look while you type (YouTube Music turned it black). The suggestions show in boxes styled like the search box, one for searches and one for songs and artists, with the text at the same size and a line between results',
      'Left / right bar: in a window too short for it, the bar moves to the bottom, and goes back to the side when the window is taller again. Before, the rail\'s buttons ran off the bottom of the window and the sidebar card covered YouTube Music\'s header',
    ] },
    { v: '1.9.7', date: '2026-11-16', title: 'Finer speed and more shortcuts', items: [
      'Speed: point at Speed in the 3-dot menu and it folds out a slider, from 0.5× to 2× in 0.01× steps (it snaps to 1×), and a Keep pitch switch. − and + now step by 0.05×, and so do the speed shortcuts',
      'New shortcuts (Settings > Shortcuts, and in the Ctrl+K palette): Art circle (Alt+Shift+A), Vinyl (Alt+Shift+V), next bar layout (Alt+Shift+L), and, with no key until you set one: shuffle, repeat, floating bar, auto-hide, up-next peek, refraction, high-quality art, player page pop, keep pitch and What\'s new',
    ] },
    { v: '1.9.6', date: '2026-11-15', title: 'Art circle', items: [
      'Art circle (Look > Art, off by default): when the player page opens, the bar bounces away from its edge, and a heavily blurred copy of the album art grows out of it in a circle until it covers the whole window, the header and sidebar too. The art turns slowly; on a new song the next art fades in',
    ] },
    { v: '1.9.5', date: '2026-11-15', title: 'Looks and sharper art', items: [
      'A new Look page in the settings: presets that set up everything in one click: a gradient background, where the bar goes and its layout, the glass and the font. Aurora, Sunset, Nebula, Candy and Ember. They hide the page banners, so the gradient shows everywhere. Their gradients can be edited in the gradient maker afterwards',
      'Save your current look as your own preset, with the bar\'s place too (it is in the settings backup)',
      'High-quality art (Look > Art, off by default): sharper art on the player page, in the queue and in lists',
      'Experimental (Misc, off by default): with the bar on the left or right, the player page zooms out of the bar\'s art and back into it',
      'Fixed: the up-next peek sometimes showed a song from earlier in the queue instead of the next one',
    ] },
    { v: '1.9.4', date: '2026-11-14', title: 'Links for Discord, shortcuts and a command palette', items: [
      'Share in the 3-dot menus opens a small popup of links: YouTube (plays inline in Discord), YouTube Music, short, Koutube (a richer Discord preview, through a third-party service) and Markdown, plus More for YouTube Music\'s own share options. “Start at” makes the link start where you are in the song',
      'Shortcuts: Ctrl+K opens a command palette for every action and setting. Change any key in Settings > Shortcuts',
      'YouTube Music\'s own pop-up notices now show as r1ytm\'s note at the bar (with their Undo button). A like just gives the heart a small bounce',
      'Volume: scrolling on the volume button glides smoothly; down turns it up (Bar & menus > Volume > Invert scroll for the other way). The volume % is off by default (Bar & menus > Volume)',
      'L likes the song playing now',
      'Auto-hide works on the left / right rail, and the What\'s new text is bigger',
      'Up-next peek: point at the next button and the bar flows out to show the next song, like the tape on the rail',
      'Auto-hide (Bar & menus > Behavior): the bar hides when you are not using it and comes back when you point near it',
      'Optional: answer YouTube Music\'s false “Listen on this device?” prompt with Switch automatically (Playback)',
      'With the bar on the left or right, the 3-dot menu opens centered on the bar',
    ] },
    { v: '1.9.3', date: '2026-11-12', title: 'Speed, volume and a settings backup', items: [
      'Possibly fixed: the progress bar and the time sometimes counted the songs before this one, after a new song started. If it still happens, please report it on GitHub: github.com/R1ftzy/r1ytm-player/issues',
      'Speed: 0.5× to 2× in Playback settings or in the 3-dot menu. Turn off Keep pitch for a nightcore / slowed sound. The 3-dot button shows the speed while it is not 1×',
      'The volume shows in % next to its slider. Scroll on the volume button to change it',
      'Misc > Backup: export every setting (with your font and background) to a file, and import it on another browser',
    ] },
    { v: '1.9.2', date: '2026-11-11', items: [
      'The player page slides in from the side the bar is on (top, left or right), and slides back toward it when it closes',
    ] },
    { v: '1.9.1', date: '2026-11-11', title: 'A Misc category, a vinyl to try and this list', items: [
      "What's new: this popup. It shows once after each update; turn it off under Misc",
      'Misc: one category at the end of the settings for the YouTube Music header, updates and experimental features',
      'Experimental: Vinyl (off by default). The art on the player page becomes a big spinning record, centered on the left column. It stops while the music is paused',
    ] },
    { v: '1.9.0', date: '2026-11-10', title: 'The bar on the left or right', items: [
      'New Left and Right positions: an upright rail with the art, the progress as an outline around it, the heart, playback and the rest',
      "Compact + Left sits in YouTube Music's sidebar: a rail when the sidebar is collapsed, a card when it is expanded",
      'Full runs the whole height of the window, and the page moves aside for it. On the right, your account picture goes into the rail',
      'Point at the art to roll out a tape with the song, the time and a progress bar you can drag',
      'The volume slider opens upright, and the outline shrinks around the art while paused',
      "Header settings: “R1ytm logo” shows R1ytm next to YouTube Music's red mark (off by default)",
    ] },
    { v: '1.8.0', date: '2026-11-10', title: 'The bar at the top, and a classic layout', items: [
      "Position: Bottom or Top. Top + Compact sits in YouTube Music's header, next to a shorter search box that grows while you search",
      "Classic layout, in YouTube Music's own order, next to Full and Compact",
      "Floating: turn it off to make the bar full width at the edge of the window, like YouTube Music's own",
      'Menus open on the page side of the bar, wherever the bar is',
    ] },
    { v: '1.7.0', date: '2026-11-09', title: 'Zen lyrics and a new settings layout', items: [
      'Zen shows the line being sung from Better Lyrics: 1 or 2 lines, at the bottom or under the title, with a hard cut or a smooth slide',
      'Zen settings: the layout, the fonts, which parts show, and what each line ends with',
      'Settings come in two layouts: Modern (categories on the side) or Legacy (one long list)',
      'Settings are faster, and sliders no longer slow the page down',
    ] },
    { v: '1.6.1', date: '2026-11-08', items: ['Zen mode uses less battery'] },
    { v: '1.6.0', date: '2026-11-08', title: 'Zen mode', items: [
      'A black title-card screen that locks the music for a time you pick (or with no limit)',
      'Only play / pause, next, a sleep timer and a close button that unlocks when the time is up',
    ] },
    { v: '1.5.3', date: '2026-11-08', items: [
      'Right-click works on the upcoming songs in the queue',
      'The playing song gets a rounded highlight that fits its row',
    ] },
    { v: '1.5.2', date: '2026-11-05', items: [
      'Hide the big banners at the top of pages',
      'Artist pages: show the banner, a round picture, both or neither, and remove the dark shadow',
      'Dim and blur the background separately for each kind of page',
    ] },
    { v: '1.5.1', date: '2026-11-05', items: ['Easy progress bar: it grows when you point at it, so it is easier to drag'] },
    { v: '1.5.0', date: '2026-11-05', title: 'Fonts, backgrounds and the gradient maker', items: [
      'Use any font from your device, from Google Fonts or from a font file',
      'Set your own background: a color, an image or GIF, or a gradient',
      'The gradient maker: paint with soft glowing brushes, then add grain, bloom and glass',
    ] },
    { v: '1.4.2', date: '2026-11-05', items: ['Clicking the bar no longer pauses the song in some YouTube Music layouts'] },
    { v: '1.4.1', date: '2026-11-03', items: ['The r1ytm settings entry also shows in the collapsed sidebar'] },
    { v: '1.4.0', date: '2026-11-03', items: ['Refraction: the edges of the bar bend the background like glass (Chrome, Edge and Brave)'] },
    { v: '1.3.0', date: '2026-11-03', items: ['A settings panel for the bar and menus: how see-through and blurred they are'] },
    { v: '1.2.0', date: '2026-11-03', items: ['Every 3-dot menu and right-click opens in one cleaner popup'] },
    { v: '1.1.0', date: '2026-11-01', items: ['Works in the phone layout of YouTube Music'] },
    { v: '1.0.0', date: '2026-11-01', title: 'The first version', items: [
      "A floating, Apple Music style bar in place of YouTube Music's own, with playback, like, volume, lyrics and the queue",
      'Click the bar to open the player page, with a smoother open animation',
    ] },
  ];
  const SEEN_KEY = 'am-seen-version';
  // -1, 0, 1 for "1.10.0" vs "1.9.0" (number by number, not as text)
  const cmpV = (a, b) => {
    const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      const d = (x[i] || 0) - (y[i] || 0);
      if (d) return Math.sign(d);
    }
    return 0;
  };

  let clEl = null;
  const closeChangelog = () => {
    if (!clEl) return;
    const c = clEl;
    clEl = null;
    c.classList.add('am-set-out');
    setTimeout(() => c.remove(), dur(180));
  };
  // which: 'all', or a list of entries (the ones since the last version seen)
  const openChangelog = which => {
    if (clEl) return;
    closeMenu();
    const all = which === 'all';
    const back = el('div', 'am-set-back am-cl-back', document.body);
    const p = el('div', 'am-set am-cl', back);
    p.setAttribute('role', 'dialog');
    p.setAttribute('aria-label', "What's new in r1ytm");
    const head = el('div', 'am-set-head', p);
    el('div', 'am-set-logo', head).append(ytLogo());
    const ht = el('div', 'am-set-htext', head);
    el('div', 'am-set-title', ht).textContent = "What's new";
    el('div', 'am-set-sub', ht).textContent = 'r1ytm ' + VERSION_NAME;
    const x = el('button', 'am-set-x', head);
    x.title = 'Close';
    x.append(svg(P_CLOSE));
    x.addEventListener('click', closeChangelog);

    const list = el('div', 'am-cl-list', p);
    const render = entries => {
      list.replaceChildren();
      for (const e of entries) {
        const box = el('div', 'am-cl-ver', list);
        const top = el('div', 'am-cl-top', box);
        el('span', 'am-cl-v', top).textContent = e.name || e.v;    // name: what people see (1.99.0 is 2.0-pre)
        const next = cmpV(e.v, VERSION) > 0;
        if (next || e.date) el('span', 'am-cl-date', top).textContent = next ? 'Next update' : e.date;
        if (e.title) el('div', 'am-cl-title', box).textContent = e.title;
        const ul = el('ul', 'am-cl-items', box);
        for (const t of e.items) el('li', null, ul).textContent = t;
      }
    };
    const shown = all ? CHANGELOG : which;
    render(shown);
    if (!all && shown.length < CHANGELOG.length) {
      const more = ui.button(el('div', 'am-cl-more', p), 'Earlier versions', () => { render(CHANGELOG); more.parentNode.remove(); });
    }

    const opt = el('div', 'am-set-card am-cl-opt', p);
    ui.toggle(opt, "Show what's new after an update", () => settings.whatsNew,
      v => { settings.whatsNew = v; saveSettings(); });
    const foot = el('div', 'am-set-foot', p);
    const done = el('button', 'am-set-btn am-set-primary', foot);
    done.textContent = 'Done';
    done.addEventListener('click', closeChangelog);
    done.style.marginLeft = 'auto';

    back.addEventListener('click', e => { if (e.target === back) closeChangelog(); });
    back.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Escape') closeChangelog();
    });
    clEl = back;
    done.focus({ preventScroll: true });
  };
  window.amWhatsNew = () => openChangelog('all');

  const clStyle = el('style', null, document.head);
  clStyle.textContent = `
    .am-cl-back { z-index: 100004; }
    .am-set.am-cl { width: min(540px, 100%); display: flex; flex-direction: column; }
    .am-cl-list { overflow-y: auto; min-height: 0; margin: 0 -4px; padding: 0 4px; scrollbar-width: thin; }
    .am-cl-ver { padding: 14px 16px; border-radius: 14px; background: rgb(255 255 255 / .06); }
    .am-cl-ver + .am-cl-ver { margin-top: 8px; }
    .am-cl-top { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; }
    .am-cl-v { font-size: 17px; font-weight: 700; font-variant-numeric: tabular-nums; }
    .am-cl-date { font-size: 13px; color: rgb(255 255 255 / .45); font-variant-numeric: tabular-nums; }
    .am-cl-title { font-size: 15px; font-weight: 600; margin-top: 4px; color: rgb(255 255 255 / .85); }
    .am-cl-items { margin: 8px 0 0; padding-left: 20px; font-size: 14.5px; line-height: 1.5; color: rgb(255 255 255 / .8); }
    .am-cl-items li + li { margin-top: 6px; }
    .am-cl-items li::marker { color: rgb(255 255 255 / .35); }
    .am-cl-more { display: flex; justify-content: center; margin-top: 10px; }
    .am-cl-opt { margin-top: 12px; }
  `;

  // after an update: the versions since the one last seen. Not on a new install, not over zen or the settings panel.
  // A new install is told apart from an update by any r1ytm settings saved before (a user who never changed a setting
  // looks like a new install, and sees the next update's list instead of this one).
  const whatsNewCheck = () => {
    const seen = store.get(SEEN_KEY, '');
    if (seen && cmpV(seen, VERSION) >= 0) { if (seen !== VERSION) store.set(SEEN_KEY, VERSION); return; }
    const before = store.get('am-settings', null) !== null || store.get('am-look', null) !== null;
    const entries = !settings.whatsNew || (!seen && !before) ? [] : CHANGELOG.filter(e =>
      cmpV(e.v, VERSION) <= 0 && (seen ? cmpV(e.v, seen) > 0 : e.v === VERSION));
    if (!entries.length) { store.set(SEEN_KEY, VERSION); return; }
    let tries = 0;
    const show = () => {
      // wait while something else covers the page or the tab is in the background (up to about 10 minutes)
      if (tourDue()) { store.set(SEEN_KEY, VERSION); return; }            // tour.js is coming up on this load anyway
      if (zenEl || setEl || clEl || gmEl || tourEl || mobEl || document.hidden) { if (++tries < 300) setTimeout(show, 2000); return; }
      store.set(SEEN_KEY, VERSION);
      // an update that brought things the tour can show gets the tour's "What's new" page; one of fixes only (or a
      // screen with none of those steps) the written list
      if (tourValid().some(s => cmpV(s.since, seen || '0') > 0)) openWhatsNew();
      if (!tourEl) openChangelog(entries);
    };
    setTimeout(show, 1500);
  };
  whatsNewCheck();

  const changelogOff = () => {
    if (clEl) clEl.remove();
    clEl = null;
    clStyle.remove();
  };

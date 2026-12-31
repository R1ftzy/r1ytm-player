  /* ---------- the Plugins page of the settings ---------- */
  // A library: what you have as covers, what you can get as a list under it, and a page for each plugin with its switch,
  // Delete and its options. The options are in the rest of the panel too, on the page they belong to (settings-panel.js:
  // buildPages). The look and the motion follow Pocket's design language (github.com/R1ftzy/pocket-design): tone
  // instead of lines, one shape cut in two for what belongs together, and things turn into each other: a cover flies to
  // where it goes next (to the plugin's page, from the list to the covers and back).
  const P_BACK = 'M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z';
  const P_CHECK = 'M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z';
  const P_OPEN = 'M19 19H5V5h7V3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z';
  const PLUGIN_GUIDE = 'https://r1ftzy.github.io/projects/r1ytm/make-a-plugin';
  const PLUG_SOFT = 'cubic-bezier(.32, .72, 0, 1)';
  const ADDED_PAGE = 'plugin:';        // the settings page of an added plugin: this and its id (its name may be a page's name too)

  /* one list for both kinds: the features (features.js) and what r1ytm.plugins.add() added (plugins.js).
     here: installed. fixed: no Delete (without the plugin manager, or a script added it). turn(on) also installs. remove() returns what
     undoes it. rows(box): its options; returns what shows the switch in them, or nothing (then they are built again).
     null: it has none now */
  const plugItems = () => [
    ...FEATURES.map(f => ({ id: f.id, name: f.name, about: f.about, color: f.color, cover: f.cover, error: '', here: !f.gone, on: featOn(f), fixed: !managerIds,
      rows: f.gone || f.off ? null : box => (f.rows || featRows)(box, f), turn: on => featTurn(f, on), remove: () => featDelete(f) })),
    ...[...plugins.values()].map(p => ({ id: p.id, name: p.name, about: p.about, color: p.color, cover: p.cover, error: p.error,
      here: pluginHere(p), on: !!p.run, fixed: !managerIds || !(p.shipped || managerIds.has(p.id)),
      rows: p.run && p.run.options ? box => { addedRows(p, box); } : null, turn: on => switchPlugin(p, on), remove: () => deletePlugin(p) })),
  ];
  const plugItem = id => plugItems().find(x => x.id === id);

  let plugPick = '';                   // the plugin whose page is open; '': the shelf (kept between openings)
  let plugView = null;                 // { head, box, state, rows } of the panel that is open; state() and rows(): show what changed
  let plugAt = 0;                      // where its heading was on the screen, for the way back
  // what the page changes itself it also shows itself: the panel is not built again for it (api.js: apiPanel)
  let plugBusy = false;
  const plugDo = fn => {
    plugBusy = true;
    try { return fn(); } finally {
      plugBusy = false;
      if (setPages) setPages.again();  // its settings and shortcuts came or went
      try { syncGuideEntry(); } catch {}                     // Zen's sidebar entry
    }
  };

  const coverSvg = rows => {
    const s = svgEl('svg', { viewBox: `0 0 ${rows[0].length} ${rows.length}`, 'shape-rendering': 'crispEdges', 'aria-hidden': 'true' });
    rows.forEach((row, y) => {
      for (const m of row.matchAll(/([^.])\1*/g)) svgEl('rect', { x: m.index, y, width: m[0].length, height: 1, style: 'fill: ' + COVER_COLORS[m[1]] }, s);
    });
    return s;
  };
  // the cover: always a square, so it can grow and shrink into any other place of it
  const plugCover = (x, parent) => {
    const c = el('span', 'am-pc', parent);
    c.dataset.plug = x.id;
    c.append(x.cover ? coverSvg(x.cover) : svg(P_PLUGIN));
    return c;
  };
  const plugPaint = (n, x) => {
    n.style.setProperty('--plug', x.color);
    n.classList.toggle('am-on', x.on);
  };

  const plugShelf = box => {
    const items = plugItems(), mine = items.filter(x => x.here), more = items.filter(x => !x.here);
    if (pluginSafe) el('div', 'am-set-subhead', box).textContent = 'Safe mode: added plugins start off';
    const grid = el('div', 'am-plug-grid', box);
    const tiles = mine.map(({ id, name }) => {
      const t = el('button', 'am-pt', grid);
      plugCover(plugItem(id), t);
      el('span', 'am-pt-name', t).textContent = name;
      const s = el('span', 'am-pt-sub', t);
      t.addEventListener('click', () => plugOpen(id));
      return () => {
        const x = plugItem(id);
        if (!x) return;
        plugPaint(t, x);
        s.classList.toggle('am-plug-err', !!x.error);
        s.textContent = x.error ? 'Stopped' : x.on ? 'On' : 'Off';
      };
    });
    plugView.state = () => tiles.forEach(f => f());
    plugView.state();
    el('div', 'am-set-subhead', box).textContent = 'Get more';
    const list = el('div', 'am-plug-more', box);
    for (const x of more) {
      const r = el('div', 'am-pr', list);
      plugPaint(r, x);
      const b = el('button', 'am-pr-main', r);
      plugCover(x, b);
      const tx = el('span', 'am-pr-text', b);
      el('span', 'am-pt-name', tx).textContent = x.name;
      el('span', 'am-pt-sub', tx).textContent = x.about;
      b.addEventListener('click', () => plugOpen(x.id));
      const get = el('button', 'am-plug-pill', r);
      get.textContent = 'Install';
      get.setAttribute('aria-label', 'Install ' + x.name);
      get.addEventListener('click', () => {
        plugGo(() => plugDo(() => x.turn(true)));
        const t = plugView.box.querySelector(`.am-pt > [data-plug="${x.id}"]`);
        if (t) t.parentElement.focus({ preventScroll: true });
      });
    }
    const browse = el('button', 'am-pr am-pr-main', list);
    el('span', 'am-pc', browse).append(svg(P_PLUGIN));
    browse.style.setProperty('--plug', '#fa586a');
    const bt = el('span', 'am-pr-text am-pr-grow', browse);
    el('span', 'am-pt-name', bt).textContent = 'Browse plugins';
    el('span', 'am-pt-sub', bt).textContent = managerIds ? 'In r1ytm Plugins' : 'Get r1ytm Plugins on GitHub';
    browse.append(svg(P_OPEN));
    browse.addEventListener('click', morePlugins);
    const make = el('button', 'am-pr am-pr-main am-pr-new', list);
    el('span', 'am-pc', make);
    el('span', 'am-pt-name', make).textContent = 'Make your own';
    make.append(svg(P_OPEN));
    make.addEventListener('click', () => window.open(PLUGIN_GUIDE, '_blank', 'noopener'));
  };

  const plugPage = (box, id) => {
    let x = plugItem(id);
    const hero = el('div', 'am-plug-hero', box);
    plugCover(x, hero);
    const tx = el('div', 'am-ph-text', hero);
    el('div', 'am-ph-name', tx).textContent = x.name;
    el('div', 'am-ph-about', tx).textContent = x.about;
    const err = el('div', 'am-ph-about am-plug-err', tx);
    // one shape, cut in pieces: the switch and Delete. Not installed: whole again, to install
    const pipe = el('div', 'am-pipe', hero);        // white: the thing to do; gray with a check: it is on
    const sw = el('button', 'am-pipe-a', pipe), del = x.fixed ? null : el('button', 'am-pipe-b', pipe);
    sw.append(svg(P_CHECK));
    const word = el('span', null, sw);
    if (del) {
      el('span', null, del).textContent = 'Delete';
      del.setAttribute('aria-label', 'Delete ' + x.name);
    }
    const opts = el('div', 'am-plug-rows', box);
    const state = () => {
      x = plugItem(id);
      if (!x) return;
      plugPaint(hero, x);
      word.textContent = !x.here ? 'Install' : x.on ? 'On' : 'Turn on';
      sw.setAttribute('aria-label', (x.here ? '' : 'Install ') + x.name);
      if (x.here) { sw.setAttribute('role', 'switch'); sw.setAttribute('aria-checked', String(x.on)); }
      else { sw.removeAttribute('role'); sw.removeAttribute('aria-checked'); }
      if (del) { del.classList.toggle('am-out', !x.here); del.disabled = !x.here; }
      err.textContent = x.error;
      err.hidden = !x.error;
    };
    let refresh = null;
    // rise: they come up when they were not there. anew: built again, any of them may have changed elsewhere
    const rows = (rise, anew) => {
      if (x.rows && refresh && !anew) { refresh(); return; }
      const had = !!opts.firstChild;
      opts.replaceChildren();
      refresh = (x.rows && x.rows(opts)) || null;
      if (rise && !had) plugRise([...opts.children]);
    };
    sw.addEventListener('click', () => { plugDo(() => x.turn(!x.here || !x.on)); state(); rows(true); });
    if (del) del.addEventListener('click', () => {
      const undo = plugDo(() => x.remove());
      if (plugItem(id)) {
        state();
        rows();
        sw.focus({ preventScroll: true });
      } else plugHome();                                     // one of the plugin manager is not here any more
      toast(x.name + ' deleted', { label: 'Undo', run: () => {
        plugDo(undo);
        if (!plugView || !plugView.box.isConnected) return;
        if (plugPick) plugSync(); else plugGo(() => {});
      } });
    });
    plugView.state = state;
    plugView.rows = rows;
    state();
    rows();
  };
  // shows again what is on, off or stopped: it was changed elsewhere in the panel
  const plugSync = () => {
    if (!plugView || !plugView.state || !plugView.box.isConnected) return;
    plugView.state();
    if (plugView.rows) plugView.rows(true, true);
  };

  const plugDraw = () => {
    const { box, head } = plugView, x = plugPick && plugItem(plugPick);
    if (!x) plugPick = '';
    box.replaceChildren();
    plugView.state = plugView.rows = null;
    head.classList.toggle('am-open', !!x);
    const back = head.querySelector('.am-plug-back');
    if (back) { back.disabled = !x; back.tabIndex = x ? 0 : -1; }
    if (x) plugPage(box, x.id); else plugShelf(box);
  };
  // small things come up one after the other
  const plugRise = nodes => {
    if (reduceMotion.matches) return;
    nodes.slice(0, 24).forEach((n, i) => n.animate([{ opacity: 0, translate: '0 10px' }, { opacity: 1, translate: '0 0' }],
      { duration: dur(260), delay: dur(Math.min(i, 11) * 30 + 50), easing: 'cubic-bezier(.2, .8, .2, 1)', fill: 'backwards' }));
  };
  // draw again after change(): each cover flies from where it was to where it is now, the rest comes up. scroll(): puts
  // the page where it should be, before the new places are read
  const plugGo = (change, scroll, back) => {
    const { box } = plugView, covers = () => [...box.querySelectorAll('.am-pc[data-plug]')];
    const was = new Map(covers().map(c => [c.dataset.plug, c.getBoundingClientRect()]));
    change();
    plugDraw();
    if (scroll) scroll();
    if (reduceMotion.matches) return;
    const flying = new Set();
    for (const c of covers()) {
      const a = was.get(c.dataset.plug), b = c.getBoundingClientRect();
      if (!a || !b.width || (Math.abs(a.left - b.left) < 1 && Math.abs(a.top - b.top) < 1 && Math.abs(a.width - b.width) < 1)) { if (a) flying.add(c); continue; }
      flying.add(c);
      c.classList.add('am-fly');
      c.animate([{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width})` }, { transform: 'none' }],
        { duration: dur(back ? 340 : 420), easing: PLUG_SOFT }).finished.catch(() => {}).then(() => c.classList.remove('am-fly'));
    }
    // a cover that was not there comes up with its name; beside one that flies, only the words do
    plugRise([...box.querySelectorAll('.am-pt, .am-pr, .am-set-subhead, .am-ph-text, .am-pipe, .am-plug-rows > *')]
      .filter(n => !n.closest('.am-plug-rows') || n.parentElement.matches('.am-plug-rows'))
      .flatMap(n => [...flying].some(c => n.contains(c)) ? [...n.querySelectorAll('.am-pt-name, .am-pt-sub, .am-plug-pill')] : [n]));
  };
  const plugOpen = id => {
    const { head, box } = plugView;
    plugAt = setPages.from(head);
    // all of the page in view: not above the top, not under the end
    plugGo(() => { plugPick = id; }, () => setPages.hold(head,
      Math.max(20, Math.min(plugAt, box.closest('.am-set-pane, .am-set').clientHeight - head.offsetHeight - box.offsetHeight - 60))));
    plugView.box.querySelector('.am-pipe-a').focus({ preventScroll: true });
  };
  // from a plugin's page back to the shelf; false when that is where we are
  const plugHome = () => {
    if (!plugPick || !plugView || !plugView.box.isConnected) return false;
    const id = plugPick;
    plugGo(() => { plugPick = ''; }, () => setPages.hold(plugView.head, plugAt), true);
    const c = plugView.box.querySelector(`[data-plug="${id}"]`);
    if (c) c.closest('button').focus({ preventScroll: true });
    return true;
  };

  // built by openSettings (settings-panel.js)
  const buildPluginSettings = p => {
    const head = el('div', 'am-set-group am-plug-head', p);
    const b = el('button', 'am-plug-back', head);
    b.setAttribute('aria-label', 'Back to all plugins');
    b.append(svg(P_BACK));
    b.addEventListener('click', plugHome);
    head.append('Plugins');
    plugView = { head, box: el('div', 'am-plug-stage', p), state: null, rows: null };
    // an option can be the switch too (the equalizer's dot, Off of AI songs)
    for (const t of ['click', 'change', 'keyup']) plugView.box.addEventListener(t, () => { if (plugView.state) plugView.state(); });
    plugDraw();
  };
  // the settings an added plugin registered, on a page of its own (settings-panel.js: buildPages)
  const buildAddedSettings = p => { for (const x of plugins.values()) if (x.run && x.run.options) addedPage(x, p); };
  const addedPage = (p, box) => {
    const h = el('div', 'am-set-group', box);
    h.textContent = p.name;
    h.dataset.page = ADDED_PAGE + p.id;
    addedRows(p, box);
  };
  const addedRows = (p, box) => {
    const card = el('div', 'am-set-card', box);
    const { opts, get, set } = p.run.options;
    for (const o of opts) {
      const now = () => get(o.key), put = v => set(o.key, v, true);
      if (o.kind === 'number') { ui.range(card, o.label, o.min, o.max, o.step, o.unit, now, put); continue; }
      if (o.kind === 'toggle') { ui.toggle(card, o.label, now, v => put(!!v)); continue; }
      const r = ui.row(card, 'am-set-inline');
      el('div', 'am-set-label', el('div', 'am-set-ltext', r)).textContent = o.label;
      if (o.kind === 'choice') ui.seg(r, o.options.map(x => [String(x), x]), now, put);
      else if (o.kind === 'color') ui.color(r, now(), put).setAttribute('aria-label', o.label);
      else {
        const i = el('input', 'am-plug-text', r);
        i.type = 'text';
        i.value = now();
        i.setAttribute('aria-label', o.label);
        i.addEventListener('change', () => put(i.value));
      }
    }
  };

  /* a link from the website: music.youtube.com/?r1ytm-plugin=<id> opens that plugin's page. It never installs or turns
     on anything by itself */
  let plugLinkT = 0;
  (() => {
    let id = '';
    try { id = new URL(performance.getEntriesByType('navigation')[0].name).searchParams.get('r1ytm-plugin') || ''; } catch {}
    if (!id) return;
    let tries = 0;
    const go = () => {
      if (document.hidden || mobEl || zenEl || tourEl || clEl || gmEl) { if (++tries < 300) plugLinkT = setTimeout(go, 1000); return; }
      try {                                                  // once: not again on a reload
        const u = new URL(location.href);
        if (u.searchParams.has('r1ytm-plugin')) { u.searchParams.delete('r1ytm-plugin'); history.replaceState(history.state, '', u); }
      } catch {}
      if (!plugItem(id)) {                                   // one of the store
        if (managerIds) managerDo('open', id); else toast('Get r1ytm Plugins to install this', { label: 'Get it', run: morePlugins });
        return;
      }
      plugPick = id;
      setCat = 'Plugins';
      if (setEl) rebuildSettings(); else openSettings();
      if (!settings.setLayout) setPages.hold(plugView.head, 12);
    };
    plugLinkT = setTimeout(go, 1500);
  })();

  const plugStyle = el('style', null, document.head);
  plugStyle.textContent = `
    .am-plug-stage { --spring: cubic-bezier(.3, 1.5, .5, 1); --soft: ${PLUG_SOFT}; position: relative; container-type: inline-size; }
    @supports (transition-timing-function: linear(0, 1)) {
      .am-plug-stage { --spring: linear(0, .009, .035 2.1%, .141, .281 6.7%, .723 12.9%, .938 16.7%, 1.017, 1.077, 1.121, 1.149 24.3%, 1.159, 1.163, 1.161,
        1.154 29.9%, 1.129 32.8%, 1.051 39.6%, 1.017 43.1%, .991, .977 51%, .974 53.8%, .975 57.1%, .997 69.8%, 1.003 76.9%, 1.004 83.8%, 1); } }
    /* the heading, and the way back in front of it on a plugin's page */
    .am-plug-head { display: flex; align-items: center; }
    .am-plug-back { all: unset; box-sizing: border-box; flex: none; display: grid; place-items: center; width: 0; height: 34px; margin-block: -4px; border-radius: 50%; cursor: pointer;
      opacity: 0; scale: .6; pointer-events: none; background: rgb(255 255 255 / .08);
      transition: width .35s cubic-bezier(.32, .72, 0, 1), margin .35s cubic-bezier(.32, .72, 0, 1), opacity .2s, scale .35s cubic-bezier(.2, .8, .2, 1), background .2s; }
    .am-open > .am-plug-back { width: 34px; margin-right: 12px; opacity: 1; scale: 1; pointer-events: auto; }
    .am-plug-back svg { width: 22px; height: 22px; fill: #fff; }
    .am-plug-back:active { scale: .9; }
    .am-plug-stage button { -webkit-tap-highlight-color: transparent; }

    .am-pc { position: relative; display: grid; place-items: center; box-sizing: border-box; aspect-ratio: 1; border-radius: 20%; transform-origin: 0 0;
      background: rgb(255 255 255 / .07); transition: background .3s, scale .4s var(--spring); }
    .am-pc > svg { width: 72%; height: 72%; fill: var(--plug); filter: saturate(.15) brightness(.72); transition: filter .3s; }
    .am-on .am-pc, .am-pr .am-pc { background: color-mix(in srgb, var(--plug) 26%, #17171a); }
    .am-on .am-pc > svg, .am-pr .am-pc > svg { filter: none; }
    .am-pc.am-fly { z-index: 2; }

    .am-plug-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 16px 12px; margin-bottom: 22px; }
    .am-pt { all: unset; box-sizing: border-box; display: block; min-width: 0; cursor: pointer; }
    .am-pt > .am-pc { margin-bottom: 8px; }
    .am-pt-name { display: block; font-size: 13.5px; font-weight: 600; line-height: 1.3; color: #fff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .am-pt-sub { display: block; font-size: 12px; line-height: 1.35; color: rgb(255 255 255 / .55); }
    .am-pt > .am-pt-name, .am-pt > .am-pt-sub { padding: 0 3px; }
    .am-pt:active > .am-pc { scale: .95; transition: background .3s, scale .12s; }
    .am-pt:focus-visible > .am-pc, .am-plug-stage button:not(.am-pt, .am-set-switch, .am-set-segbtn):focus-visible, .am-plug-back:focus-visible {
      outline: 2px solid #fff; outline-offset: 2px; }

    /* one block, cut into rows */
    .am-plug-more { display: grid; gap: 4px; }
    .am-pr { all: unset; box-sizing: border-box; display: flex; align-items: center; min-width: 0; min-height: 60px; border-radius: 9px; background: rgb(255 255 255 / .06);
      transition: background .2s; }
    .am-pr:first-child { border-top-left-radius: 24px; border-top-right-radius: 24px; }
    .am-pr:last-child { border-bottom-left-radius: 24px; border-bottom-right-radius: 24px; }
    .am-pr-main { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 12px; flex: 1; min-width: 0; min-height: 60px; padding: 8px 10px; cursor: pointer;
      border-radius: inherit; transition: scale .4s var(--spring); }
    .am-pr.am-pr-main { background: rgb(255 255 255 / .06); border-radius: 9px; padding-right: 20px; }
    .am-pr.am-pr-main:first-child { border-top-left-radius: 24px; border-top-right-radius: 24px; }
    .am-pr.am-pr-main:last-child { border-bottom-left-radius: 24px; border-bottom-right-radius: 24px; }
    .am-pr-grow { flex: 1; }
    .am-pr-main:active { scale: .985; transition: scale .12s; }
    .am-pr .am-pc { flex: none; width: 44px; }
    .am-pr-text { min-width: 0; }
    .am-pr-new > .am-pt-name { flex: 1; color: rgb(255 255 255 / .8); }
    .am-pr-new > .am-pc { background: linear-gradient(#fff 0 0) center / 14px 2px no-repeat, linear-gradient(#fff 0 0) center / 2px 14px no-repeat;
      border: 1.5px dashed rgb(255 255 255 / .28); }
    .am-pr.am-pr-main > svg { flex: none; width: 17px; height: 17px; fill: rgb(255 255 255 / .55); }
    .am-plug-pill { all: unset; box-sizing: border-box; flex: none; margin-right: 12px; padding: 9px 16px; border-radius: 18px; font-size: 13px; font-weight: 600; cursor: pointer;
      background: rgb(255 255 255 / .12); color: #fff; transition: background .2s, scale .4s var(--spring); }
    .am-plug-pill:active { scale: .94; transition: background .2s, scale .12s; }

    /* a plugin's page */
    .am-plug-hero { display: grid; grid-template-columns: 116px minmax(0, 1fr); column-gap: 20px; align-items: center; margin-top: 18px; }
    .am-plug-hero > .am-pc { grid-row: 1 / 3; }
    .am-ph-text { align-self: end; }
    .am-ph-name { font-size: 20px; font-weight: 700; line-height: 1.25; color: #fff; }
    .am-ph-about { margin-top: 3px; font-size: 13px; line-height: 1.4; color: rgb(255 255 255 / .62); }
    .am-pipe { display: flex; align-self: start; margin-top: 14px; }
    .am-pipe > button { all: unset; box-sizing: border-box; display: flex; align-items: center; justify-content: center; flex: none; width: 92px; min-height: 40px; margin-left: 4px;
      overflow: hidden; white-space: nowrap; font-size: 13.5px; font-weight: 600; cursor: pointer; background: rgb(255 255 255 / .1); color: #fff; border-radius: 9px;
      transition: background .25s, color .25s, border-radius .42s var(--soft), width .42s var(--soft), margin .42s var(--soft), opacity .25s, scale .4s var(--spring); }
    .am-pipe > .am-pipe-a { width: 104px; margin-left: 0; border-top-left-radius: 20px; border-bottom-left-radius: 20px; background: #fff; color: #141013; }
    .am-on > .am-pipe > .am-pipe-a { background: rgb(255 255 255 / .1); color: #fff; }
    .am-pipe > .am-out { width: 0; margin-left: 0; opacity: 0; pointer-events: none; transition-duration: .25s, .25s, .42s, .42s, .42s, .1s, .4s; }
    /* the last piece that is there has the round end */
    .am-pipe > button:not(.am-out):not(:has(~ button:not(.am-out))) { border-top-right-radius: 20px; border-bottom-right-radius: 20px; }
    .am-pipe > button:active { scale: .96; transition: background .25s, color .25s, scale .12s; }
    .am-pipe svg { width: 0; height: 17px; margin-right: 0; fill: currentColor; opacity: 0; transition: width .35s var(--soft), margin .35s var(--soft), opacity .2s; }
    .am-on .am-pipe-a > svg { width: 17px; margin-right: 6px; opacity: 1; }
    .am-plug-rows { margin-top: 24px; }
    /* narrow (a phone, the Legacy layout): the buttons under it, as wide as the page */
    @container (max-width: 460px) {
      .am-plug-hero { grid-template-columns: 84px minmax(0, 1fr); column-gap: 16px; }
      .am-plug-hero > .am-pc { grid-row: 1; }
      .am-ph-text { align-self: center; }
      .am-pipe { grid-column: 1 / -1; margin-top: 16px; }
      .am-pipe > .am-pipe-a { flex: 1; }
    }
    .am-plug-err { color: #ff8a80; overflow-wrap: anywhere; }
    .am-plug-text { all: unset; box-sizing: border-box; width: 180px; max-width: 50%; padding: 6px 10px; border-radius: 8px; font-size: 13px; background: rgb(255 255 255 / .08); }
    .am-plug-text:focus { background: rgb(255 255 255 / .14); }
    @media (hover: hover) {
      .am-pt:hover > .am-pc, .am-pr-main:hover .am-pc { filter: brightness(1.18); }
      .am-pr:has(.am-pr-main:hover), .am-pr.am-pr-main:hover { background: rgb(255 255 255 / .09); }
      .am-plug-pill:hover, .am-plug-back:hover, .am-pipe > button:hover, .am-on > .am-pipe > .am-pipe-a:hover { background: rgb(255 255 255 / .19); }
      .am-pipe > .am-pipe-a:hover { background: rgb(255 255 255 / .85); }
    }
    @media (prefers-reduced-motion: reduce) { .am-plug-stage *, .am-plug-back { transition: none !important; } }
    .am-bar.am-page-mode .am-plug-btn { display: none; }
  `;

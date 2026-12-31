  /* ---------- plugins, and window.r1ytm itself ---------- */
  // A plugin is { id, name, start(r1ytm) }. start() gets its own r1ytm object: everything added through it (listeners,
  // menu items, buttons, commands, styles) is kept in one list and taken away when the plugin is turned off, without a
  // reload. Some come with r1ytm (plugins/*.js, see build.mjs), off until turned on. The others come from the plugin manager
  // (manager.js): r1ytm never downloads code, which the add-on stores don't allow. A script on the page can add its own.
  // Kept per plugin, in localStorage "am-plugin:<id>": { on, set (its settings), data (its storage) }. { gone: true }: deleted,
  // which needs the plugin manager. features.js has r1ytm's older features that are plugins too; plugin-page.js shows both in the settings.
  // The guide is https://r1ftzy.github.io/projects/r1ytm/make-a-plugin (update it with this file).
  const P_PLUGIN = 'M20.5 11H19V7c0-1.1-.9-2-2-2h-4V3.5C13 2.12 11.88 1 10.5 1S8 2.12 8 3.5V5H4c-1.1 0-1.99.9-1.99 2v3.8H3.5c1.49 0 2.7 1.21 2.7 2.7s-1.21 2.7-2.7 2.7H2V20c0 1.1.9 2 2 2h3.8v-1.5c0-1.49 1.21-2.7 2.7-2.7 1.49 0 2.7 1.21 2.7 2.7V22H17c1.1 0 2-.9 2-2v-4h1.5c1.38 0 2.5-1.12 2.5-2.5S21.88 11 20.5 11z';
  const PLUGIN_FAILS = 10;                       // the same part of a plugin failing this many times in a row stops it
  const PLUGIN_KEY = 'am-plugin:';
  const API_ID = /^[\w-]{1,40}$/;
  // ?r1ytm-safe in the address YouTube Music was opened with: no plugin starts by itself (YTM may have changed it since)
  const pluginSafe = (() => {
    try { return /[?&]r1ytm-safe\b/.test(performance.getEntriesByType('navigation')[0].name); } catch { return false; }
  })();

  /* a "run": one start of a plugin (or all scripts that are not plugins, together), with what it added */
  const newRun = plugin => ({ plugin, offs: [], dead: false, options: null });
  const looseRun = newRun(null);
  // off() is kept to be called when the run ends; returned too, to take the thing away earlier
  const apiKeep = (run, off) => {
    const f = () => {
      const i = run.offs.indexOf(f);
      if (i < 0) return;
      run.offs.splice(i, 1);
      off();
    };
    run.offs.push(f);
    if (run.dead) f();                           // added by a plugin that was turned off meanwhile (after an await)
    return f;
  };
  const endRun = run => {
    run.dead = true;
    for (const f of [...run.offs].reverse()) { try { f(); } catch (e) { console.error('[am-bar] a plugin failed while it stopped:', e); } }
  };
  const apiFailed = (run, what, e) => {
    const p = run.plugin;
    console.error(`[am-bar] ${p ? `plugin "${p.id}"` : 'a script'}: ${what} failed:`, e);
    if (p) p.error = `${what}: ${(e && e.message) || e}`;
  };
  // every function a script gives is called through this: an error in it stays in it
  const guard = (run, what, fn) => {
    let fails = 0;
    const failed = e => {
      if (run.dead) return;
      apiFailed(run, what, e);
      if (++fails >= PLUGIN_FAILS && run.plugin) {
        stopPlugin(run.plugin);
        toast(`${run.plugin.name} was turned off: it keeps failing`);
      }
    };
    return (...args) => {
      if (run.dead) return undefined;
      try {
        const r = fn(...args);
        if (r && typeof r.then === 'function') r.then(() => { fails = 0; }, failed);
        else fails = 0;
        return r;
      } catch (e) { failed(e); return undefined; }
    };
  };
  const apiFn = (v, what) => typeof v === 'function' ? v : apiFail(`${what} must be a function`);
  const apiDef = (d, what) => d && typeof d === 'object' ? d : apiFail(`${what} needs an object`);
  // a text that can also be a function giving one
  const apiText = (run, v, what) => typeof v === 'function' ? guard(run, what, v) : typeof v === 'string' && v ? () => v : apiFail(`${what} must be a text`);
  // one of the bar's own icons by name ('heart'), or an SVG path on a 24 x 24 grid
  const apiIcon = icon => svg(icon === undefined ? P_PLUGIN : typeof icon !== 'string' ? apiFail('icon must be a text')
    : Object.hasOwn(P, icon) ? P[icon] : /^\s*[Mm][\s\d.,+-]/.test(icon) ? icon : apiFail(`no icon called "${icon}". Icons: ${Object.keys(P).join(', ')}, or an SVG path`));

  /* menu items: in the bar's 3-dot menu and in every song / album / playlist / artist menu, in a group of their own */
  const API_KINDS = ['song', 'album', 'playlist', 'artist'];
  const apiMenuAdds = [];
  const apiMenu = (model, t) => {
    if (!apiMenuAdds.length || !t || !t.id) return model;
    const item = Object.freeze({ kind: t.kind, id: t.id, title: t.title || '', subtitle: t.sub || '', url: linkFor(t, 'music'),
      playing: t.kind === 'song' && t.id === curVideoId() });
    const own = apiMenuAdds.filter(a => a.kinds.includes(t.kind) && a.show(item))
      .map(a => ({ svg: a.icon, label: String(a.label(item) || ''), run: () => a.run(item) })).filter(x => x.label);
    if (own.length) model.groups.splice(-1, 0, own);         // before the last, quieter group (Report...)
    return model;
  };

  /* buttons in the bar, before the volume */
  const apiButtons = new Set();
  const apiButtonsH = () => apiButtons.size * 34;             // the room they take in an upright bar (bar-position.js)

  /* a key as people write it ('Alt+Shift+X') as the combination keys.js keeps ('Alt+Shift+KeyX') */
  const apiCombo = key => {
    if (!key) return '';
    const parts = String(key).split('+').map(s => s.trim()), k = parts.pop();
    const mods = parts.map(m => ['Ctrl', 'Alt', 'Shift', 'Meta'].find(x => x.toLowerCase() === m.toLowerCase()) || apiFail(`"${key}": use Ctrl, Alt, Shift or Meta before the key`));
    const code = /^[a-z]$/i.test(k) ? 'Key' + k.toUpperCase() : /^\d$/.test(k) ? 'Digit' + k : /^[A-Z][A-Za-z0-9]+$/.test(k) ? k : apiFail(`"${key}" is not a key`);
    return ['Ctrl', 'Alt', 'Shift', 'Meta'].filter(m => mods.includes(m)).concat(code).join('+');
  };

  /* what is kept for a plugin */
  const pluginLoad = id => {
    let d = null;
    try { d = JSON.parse(store.get(PLUGIN_KEY + id, 'null')); } catch {}
    const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
    d = obj(d);
    return { on: typeof d.on === 'boolean' ? d.on : null, set: obj(d.set), data: obj(d.data), ...(d.gone === true ? { gone: true } : {}) };
  };
  // never switched (on: null): a plugin that comes with r1ytm is off, one a script adds is on
  const pluginSavedFor = p => { const s = pluginLoad(p.id); if (s.on === null && !p.shipped) s.on = true; return s; };
  const pluginHere = p => !p.shipped || !p.saved.gone;
  const pluginSave = p => {
    const s = JSON.stringify(p.saved);
    store.set(PLUGIN_KEY + p.id, s);
    return store.get(PLUGIN_KEY + p.id, '') === s;            // false: the browser's storage is full or off
  };

  /* a plugin's own settings. The kind of row follows from the default: true / false a switch, options a choice, a number
     a slider, '#rrggbb' a color, any other text a text box */
  const optionKind = o => o.options ? 'choice' : typeof o.default === 'boolean' ? 'toggle' : typeof o.default === 'number' ? 'number'
    : /^#[0-9a-f]{6}$/i.test(o.default) ? 'color' : 'text';
  const optionOk = (o, v) => o.kind === 'choice' ? o.options.includes(v) : o.kind === 'number' ? typeof v === 'number' && v >= o.min && v <= o.max
    : o.kind === 'color' ? /^#[0-9a-f]{6}$/i.test(v) : typeof v === typeof o.default;
  const readOption = d => {
    apiDef(d, 'a setting');
    if (!API_ID.test(d.key)) apiFail(`"${d.key}" can't be a setting's key: use letters, numbers, - and _`);
    const o = { key: d.key, label: String(d.label || d.key), default: d.default, options: d.options ? [...d.options] : null };
    if (!['boolean', 'number', 'string'].includes(typeof o.default)) apiFail(`setting "${o.key}" needs a default (true / false, a number or a text)`);
    o.kind = optionKind(o);
    if (o.kind === 'number') {
      Object.assign(o, { min: apiNum(d.min ?? 0, `${o.key}: min`), max: apiNum(d.max ?? 100, `${o.key}: max`), step: apiNum(d.step ?? 1, `${o.key}: step`), unit: String(d.unit || '') });
    }
    if (!optionOk(o, o.default)) apiFail(`setting "${o.key}": the default is not one of its values`);
    return o;
  };
  const registerOptions = (run, list, onChange) => {
    if (run.options) apiFail('settings.register() can be called once: give it all the settings');
    if (!Array.isArray(list)) apiFail('settings.register() needs a list of settings');
    const p = run.plugin, opts = list.map(readOption);
    if (new Set(opts.map(o => o.key)).size !== opts.length) apiFail('two settings have the same key');
    const changed = onChange === undefined ? null : guard(run, 'settings listener', apiFn(onChange, 'onChange'));
    const find = key => opts.find(o => o.key === key) || apiFail(`no setting called "${key}" in this plugin`);
    const get = key => { const o = find(key), v = p.saved.set[key]; return Object.hasOwn(p.saved.set, key) && optionOk(o, v) ? v : o.default; };
    // fromPanel: the row that was used already shows it
    const set = (key, v, fromPanel) => {
      const o = find(key);
      if (!optionOk(o, v)) apiFail(`${key} can't be ${JSON.stringify(v)}${o.options ? '. It is one of: ' + o.options.join(', ') : o.kind === 'number' ? `. It goes from ${o.min} to ${o.max}` : ''}`);
      if (get(key) === v) return;
      p.saved.set[key] = v;
      pluginSave(p);
      if (!fromPanel) apiPanel();
      if (changed) changed(key, v);
    };
    run.options = { opts, get, set };
    apiPanel();
    return Object.freeze({ get, set: (key, v) => set(key, v) });
  };

  /* the r1ytm object, for one run */
  const apiFor = run => {
    const p = run.plugin;
    const out = {
      version: VERSION,
      player: apiPlayer,
      settings: Object.freeze({ ...apiSettings,
        register: (list, onChange) => p ? registerOptions(run, list, onChange) : apiFail('settings.register() is for plugins: see r1ytm.plugins.add()') }),
      on(name, fn) {
        if (!Object.hasOwn(apiOn, name)) apiFail(`no event called "${name}". Events: ${Object.keys(apiOn).join(', ')}`);
        const g = guard(run, `"${name}" listener`, apiFn(fn, 'the listener'));
        if (!apiWas) { apiWas = apiNow(); apiNextKey = apiWas.key; }     // what changes from here on counts
        apiOn[name].add(g);
        return apiKeep(run, () => apiOn[name].delete(g));
      },
      // everything the shortcuts and the command palette can do. false: not now (zen mode covers the page)
      run(id) {
        const a = liveActions().find(x => x.id === id) || apiFail(`no action called "${id}". r1ytm.actions() shows them all`);
        if (zenEl) return false;
        a.run();
        kickState();
        return true;
      },
      actions: () => liveActions().map(a => ({ id: a.id, label: a.label, shortcut: keyOf(a) ? showCombo(keyOf(a)) : '' })),
      toast(text, button) {
        toast(String(text), button && { label: String(apiDef(button, 'the button').label), run: guard(run, 'toast button', apiFn(button.run, 'run')) });
      },
      css(text) {
        const s = el('style', null, document.head);
        s.textContent = String(text);
        return apiKeep(run, () => s.remove());
      },
      menu: Object.freeze({
        add(d) {
          apiDef(d, 'menu.add()');
          const kinds = d.kinds === undefined ? ['song'] : [].concat(d.kinds);
          for (const k of kinds) if (!API_KINDS.includes(k)) apiFail(`no kind called "${k}". Kinds: ${API_KINDS.join(', ')}`);
          const a = { kinds, icon: apiIcon(d.icon), label: apiText(run, d.label, 'a menu label'),
            show: d.show === undefined ? () => true : guard(run, 'menu show()', apiFn(d.show, 'show')), run: guard(run, 'menu item', apiFn(d.run, 'run')) };
          apiMenuAdds.push(a);
          return apiKeep(run, () => { apiMenuAdds.splice(apiMenuAdds.indexOf(a), 1); });
        },
      }),
      bar: Object.freeze({
        // label and active can be functions: they are asked again 4 times a second
        addButton(d) {
          apiDef(d, 'bar.addButton()');
          const label = apiText(run, d.label, 'a button label'), icon = apiIcon(d.icon), press = guard(run, 'button', apiFn(d.run, 'run'));
          const active = d.active === undefined ? null : guard(run, 'button active()', apiFn(d.active, 'active'));
          const b = el('button', 'am-btn am-plug-btn');
          b.append(icon);
          const one = { show: () => {
            const t = String(label() || '');
            if (b.title !== t) { b.title = t; b.setAttribute('aria-label', t); }
            if (active) { const on = !!active(); b.classList.toggle('am-on', on); b.setAttribute('aria-pressed', String(on)); }
          } };
          b.addEventListener('click', e => { e.stopPropagation(); press(); if (!run.dead) one.show(); kickState(); });
          one.show();
          right.insertBefore(b, volWrap);
          apiButtons.add(one);
          // sideFallback: a side bar that had no room for it may fit again (bar-position.js)
          return apiKeep(run, () => { apiButtons.delete(one); b.remove(); sideFallback = 0; });
        },
      }),
      commands: Object.freeze({
        // in the command palette and on the Shortcuts page (where its key can be changed)
        add(d) {
          apiDef(d, 'commands.add()');
          if (!API_ID.test(d.id)) apiFail(`"${d.id}" can't be a command's id: use letters, numbers, - and _`);
          const id = (p ? p.id : 'script') + '.' + d.id;
          if (ACTIONS.some(a => a.id === id)) apiFail(`there already is a command called "${d.id}"`);
          if (typeof d.label !== 'string' || !d.label) apiFail('a command needs a label');
          const a = { id, label: d.label, def: apiCombo(d.key), run: guard(run, `command "${d.id}"`, apiFn(d.run, 'run')) };
          ACTIONS.push(a);
          apiPanel();
          return apiKeep(run, () => { ACTIONS.splice(ACTIONS.indexOf(a), 1); apiPanel(); });
        },
      }),
    };
    if (p) out.storage = Object.freeze({
      // copies in and out: changing an object that was read changes nothing until it is set again
      get: (key, def = null) => Object.hasOwn(p.saved.data, key) ? JSON.parse(JSON.stringify(p.saved.data[key])) : def,
      set(key, v) {
        const s = JSON.stringify(v);
        if (s === undefined) apiFail(`storage can't keep "${key}": use texts, numbers, true / false, lists and plain objects`);
        p.saved.data[String(key)] = JSON.parse(s);
        return pluginSave(p);
      },
      remove(key) { delete p.saved.data[key]; return pluginSave(p); },
    });
    return out;
  };

  /* the plugins */
  const plugins = new Map();                                 // id -> { id, name, about, color, cover, start, shipped, saved, run (null: off), error }
  const startPlugin = p => {
    if (p.run) return;
    const run = p.run = newRun(p);
    p.error = '';
    const failed = e => {
      if (run.dead) return;
      apiFailed(run, 'start()', e);
      stopPlugin(p);
      toast(`${p.name} could not start`);
    };
    // start() can return a function that cleans up what r1ytm doesn't know about
    const cleanup = f => { if (typeof f === 'function') apiKeep(run, f); };
    try {
      const r = p.start(Object.freeze(apiFor(run)));
      if (r && typeof r.then === 'function') r.then(cleanup, failed); else cleanup(r);
    } catch (e) { failed(e); }
    apiPanel();
  };
  const stopPlugin = p => {
    const run = p.run;
    if (!run) return;
    p.run = null;
    endRun(run);
    apiPanel();
  };
  const switchPlugin = (p, on) => {
    p.saved.on = on;
    delete p.saved.gone;
    pluginSave(p);
    if (on) startPlugin(p); else { p.error = ''; stopPlugin(p); }
  };
  // one that is not there any more; its settings stay
  const dropPlugin = p => { stopPlugin(p); if (plugins.get(p.id) === p) plugins.delete(p.id); apiPanel(); };
  // its settings and data go, and what the manager has of it; returns what undoes it
  const deletePlugin = p => {
    const was = p.saved;
    stopPlugin(p);
    p.error = '';
    p.saved = { on: null, set: {}, data: {}, ...(p.shipped ? { gone: true } : {}) };
    if (p.shipped) pluginSave(p);
    else {
      try { localStorage.removeItem(PLUGIN_KEY + p.id); } catch {}
      dropPlugin(p);
      managerDo('delete', p.id);
    }
    return () => {
      if (p.shipped ? pluginHere(p) : plugins.has(p.id)) return;      // installed again since
      if (!p.shipped) { plugins.set(p.id, p); managerDo('restore', p.id); }
      p.saved = was;
      pluginSave(p);
      if (was.on) startPlugin(p);
    };
  };
  const pluginOf = id => plugins.get(id) || apiFail(`no plugin called "${id}"`);
  // the cover on the shelf: rows of the same length, one letter per pixel
  const COVER_COLORS = { '#': '#f5f4ef', A: 'var(--plug)', a: 'color-mix(in srgb, var(--plug) 60%, black)', l: '#8b939c', d: '#5b636b' };
  const readCover = c => {
    if (c === undefined) return null;
    if (!Array.isArray(c) || !c.length || c.length > 32 || c.some(r => typeof r !== 'string' || !/^[#Aald.]{1,32}$/.test(r) || r.length !== c[0].length)) {
      apiFail('cover must be up to 32 rows of the same length (up to 32), made of # A a l d and .');
    }
    return [...c];
  };
  // adding an id again replaces that plugin (a new version pasted in the console, for example)
  const addPlugin = (d, shipped) => {
    apiDef(d, 'plugins.add()');
    if (!API_ID.test(d.id) || d.id === 'script') apiFail(`"${d.id}" can't be a plugin's id: use letters, numbers, - and _`);
    if (featOf(d.id)) apiFail(`"${d.id}" is one of r1ytm's own plugins: use another id`);
    if (d.color !== undefined && !/^#[0-9a-f]{6}$/i.test(d.color)) apiFail("color must be '#rrggbb'");
    if (shipped && plugins.has(d.id)) return () => {};       // a script already added its own version of it
    const p = { id: d.id, name: String(d.name || d.id), about: String(d.about || ''), color: d.color || '#fa586a', cover: readCover(d.cover),
      start: apiFn(d.start, 'start'), shipped, saved: null, run: null, error: '' };
    p.saved = pluginSavedFor(p);
    const old = plugins.get(p.id);
    if (old) stopPlugin(old);
    plugins.set(p.id, p);
    if (p.saved.on && !pluginSafe) startPlugin(p);
    apiPanel();
    return () => { if (plugins.get(p.id) !== p) return; stopPlugin(p); plugins.delete(p.id); apiPanel(); };
  };
  const shippedPlugins = Object.freeze({ plugins: Object.freeze({ add: d => addPlugin(d, true) }) });      // the r1ytm that plugins/*.js see
  const apiPlugins = Object.freeze({
    add: d => addPlugin(d, false),
    list: () => plugItems().map(({ id, name, here, on, error }) => ({ id, name, installed: here, on, error })),
    // installs it too
    turnOn(id) { if (featOf(id)) { featTurn(featOf(id), true); apiPanel(); } else switchPlugin(pluginOf(id), true); },
    turnOff(id) {
      const f = featOf(id);
      if (!f) { if (pluginHere(pluginOf(id))) switchPlugin(pluginOf(id), false); return; }
      if (!f.gone) { featTurn(f, false); apiPanel(); }
    },
    // forgets its settings and data, and starts it again if it was on
    reset(id) {
      const f = featOf(id);
      if (f) { if (!f.gone) featDefaults(f, f.key ? settings[f.key] : 0); apiPanel(); return; }
      const p = pluginOf(id), on = !!p.run;
      if (!pluginHere(p)) return;
      stopPlugin(p);
      p.saved = { on: p.saved.on, set: {}, data: {} };
      pluginSave(p);
      if (on) startPlugin(p);
    },
  });

  /* backup.js: what is kept for every plugin ever used here, also ones whose script is not installed now */
  const pluginKeys = () => { try { return Object.keys(localStorage).filter(k => k.startsWith(PLUGIN_KEY)); } catch { return []; } };
  const pluginsSaved = () => Object.fromEntries(pluginKeys().map(k => k.slice(PLUGIN_KEY.length)).filter(id => API_ID.test(id)).map(id => [id, pluginLoad(id)]));
  // null: a file from before plugins, which leaves them as they are
  const pluginsRead = d => {
    if (!d || typeof d !== 'object') return null;
    const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
    return Object.fromEntries(Object.entries(d).filter(([id, v]) => API_ID.test(id) && v && typeof v === 'object')
      .map(([id, v]) => [id, { on: typeof v.on === 'boolean' ? v.on : null, set: obj(v.set), data: obj(v.data), ...(v.gone === true ? { gone: true } : {}) }]));
  };
  const pluginsImport = saved => {
    if (!saved) { featGuard(); return; }
    for (const k of pluginKeys()) { try { localStorage.removeItem(k); } catch {} }
    for (const [id, v] of Object.entries(saved)) store.set(PLUGIN_KEY + id, JSON.stringify(v));
    featLoad();
    featGuard();
    for (const p of plugins.values()) {
      stopPlugin(p);
      p.saved = pluginSavedFor(p);
      if (p.saved.on && !pluginSafe) startPlugin(p);
    }
  };

  const api = Object.freeze({
    ...apiFor(looseRun),
    plugins: apiPlugins,
    debug: Object.freeze({ hooks: () => window.amDebug(), perf: s => window.amPerf(s), time: () => window.amTimeProbe(), off: () => window.amOff() }),
    help() {
      console.log(`r1ytm ${VERSION_NAME}
  r1ytm.player.song                        the song playing now
  r1ytm.player.next()                      also play, pause, toggle, previous, seek(seconds), like
  r1ytm.player.volume = 40                 also muted, speed
  r1ytm.on('song', s => console.log(s))    also play, pause, time
  r1ytm.settings.set('barPos', 'Left')     also get, reset, list
  r1ytm.run('lyrics')                      r1ytm.actions() lists every action
  r1ytm.menu.add({ label, run })           also bar.addButton, commands.add, css, toast
  r1ytm.plugins.add({ id, name, start })   a plugin: can be turned off, has settings and storage
Guide: https://r1ftzy.github.io/projects/r1ytm/api`);
    },
  });
  Object.defineProperty(window, 'r1ytm', { value: api, configurable: true, enumerable: true });
  const apiOff = () => {                                     // amOff()
    clearTimeout(plugLinkT);
    document.removeEventListener('r1ytm-manager', onManager);
    for (const p of plugins.values()) stopPlugin(p);
    endRun(looseRun);
    plugStyle.remove();
    delete window.r1ytm;
  };
  dispatchEvent(new Event('r1ytm:ready'));                   // for scripts that started before r1ytm

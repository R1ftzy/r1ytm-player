  /* ---------- features that are plugins: on the Plugins page they are turned on and off, deleted and installed again ---------- */
  // They are older than plugins and use r1ytm's insides (the sound, the bar, the player page), so their code is in src and
  // not in plugins/. Installed from the start. Deleted: turned off, its settings back to how they come, and everything of
  // it gone (its settings, its shortcuts, its sidebar entry, its tour steps) until it is installed again.
  // at: where its settings are, a page of the settings and a card on it. key: the setting that is its switch (none: its own
  // switch, kept with the plugin). also: its other settings; every one of that page's group is its own when it has the page
  // for itself. rows(box): its options on its own page, if they are not just rows of SETTINGS. acts: its shortcuts (keys.js). lastKey: which "on" it was, for a switch with more than one.
  // forget(): clears what it keeps besides settings; returns what brings that back (Undo).
  // Kept like a plugin's state, in "am-plugin:<id>": { gone: true } deleted, { on: false } turned off (no key).
  const featForgetKey = k => {
    const was = store.get(k, null);
    try { localStorage.removeItem(k); } catch {}
    return () => { if (was !== null) store.set(k, was); };
  };
  const FEATURES = [
    { id: 'visualiser', name: 'Visualiser', about: 'Audio visualiser on the player bar', key: 'visualiser', at: ['Visualiser'], acts: ['visualiser'],
      rows: (box, f) => { const show = featRows(box, f); ui.toggle(box.lastElementChild, 'Blend colors between songs', () => settings.visBlend, v => { settings.visBlend = v; saveSettings(); }); return show; },
      also: ['visBlend', 'visG0', 'visG1', 'visG2', 'visG3', 'visG4', 'visG5', 'visG6', 'visG7'],
      icon: 'M7 18h2V6H7zm4 4h2V2h-2zm-8-8h2v-4H3zm12 4h2V6h-2zm4-8v4h2v-4z' },
    { id: 'zen', name: 'Zen mode', about: 'Fullscreen player with a lock timer', at: ['Zen'], acts: ['zen'],
      forget: () => featForgetKey(ZEN_MIN_KEY),
      get icon() { return P_ZEN; } },
    { id: 'ai-songs', name: 'AI songs', about: 'Mark, skip or hide AI artists', key: 'aiMode', at: ['AI songs'], also: ['aiListMusic', 'aiListAis'], acts: ['aiMode'],
      lastKey: 'am-ai-mode', rows: box => { buildAiSettings(box, true); }, forget: () => aiForget(),
      icon: 'M20 9V7c0-1.1-.9-2-2-2h-3c0-1.66-1.34-3-3-3S9 3.34 9 5H6c-1.1 0-2 .9-2 2v2c-1.66 0-3 1.34-3 3s1.34 3 3 3v4c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2v-4c1.66 0 3-1.34 3-3s-1.34-3-3-3M7.5 11.5c0-.83.67-1.5 1.5-1.5s1.5.67 1.5 1.5S9.83 13 9 13s-1.5-.67-1.5-1.5M16 17H8v-2h8zm-1-4c-.83 0-1.5-.67-1.5-1.5S14.17 10 15 10s1.5.67 1.5 1.5S15.83 13 15 13' },
    { id: 'equalizer', name: 'Equalizer', about: 'XY pad, presets and a limiter', key: 'eqOn', at: ['Sound', 'Equalizer'], also: ['eqX', 'eqY', 'eqFocus'], acts: ['eq'], rows: box => buildEqSettings(box, true),
      icon: 'M6 13c-.55 0-1 .45-1 1s.45 1 1 1 1-.45 1-1-.45-1-1-1m0 4c-.55 0-1 .45-1 1s.45 1 1 1 1-.45 1-1-.45-1-1-1m0-8c-.55 0-1 .45-1 1s.45 1 1 1 1-.45 1-1-.45-1-1-1m-3 .5c-.28 0-.5.22-.5.5s.22.5.5.5.5-.22.5-.5-.22-.5-.5-.5M6 5c-.55 0-1 .45-1 1s.45 1 1 1 1-.45 1-1-.45-1-1-1m15 5.5c.28 0 .5-.22.5-.5s-.22-.5-.5-.5-.5.22-.5.5.22.5.5.5M14 7c.55 0 1-.45 1-1s-.45-1-1-1-1 .45-1 1 .45 1 1 1m0-3.5c.28 0 .5-.22.5-.5s-.22-.5-.5-.5-.5.22-.5.5.22.5.5.5m-11 10c-.28 0-.5.22-.5.5s.22.5.5.5.5-.22.5-.5-.22-.5-.5-.5m7 7c-.28 0-.5.22-.5.5s.22.5.5.5.5-.22.5-.5-.22-.5-.5-.5m0-17c.28 0 .5-.22.5-.5s-.22-.5-.5-.5-.5.22-.5.5.22.5.5.5M10 7c.55 0 1-.45 1-1s-.45-1-1-1-1 .45-1 1 .45 1 1 1m0 5.5c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5-.67-1.5-1.5-1.5m8 .5c-.55 0-1 .45-1 1s.45 1 1 1 1-.45 1-1-.45-1-1-1m0 4c-.55 0-1 .45-1 1s.45 1 1 1 1-.45 1-1-.45-1-1-1m0-8c-.55 0-1 .45-1 1s.45 1 1 1 1-.45 1-1-.45-1-1-1m0-4c-.55 0-1 .45-1 1s.45 1 1 1 1-.45 1-1-.45-1-1-1m3 8.5c-.28 0-.5.22-.5.5s.22.5.5.5.5-.22.5-.5-.22-.5-.5-.5M14 17c-.55 0-1 .45-1 1s.45 1 1 1 1-.45 1-1-.45-1-1-1m0 3.5c-.28 0-.5.22-.5.5s.22.5.5.5.5-.22.5-.5-.22-.5-.5-.5m-4-12c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5-.67-1.5-1.5-1.5m0 8.5c-.55 0-1 .45-1 1s.45 1 1 1 1-.45 1-1-.45-1-1-1m4-4.5c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5-.67-1.5-1.5-1.5m0-4c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5-.67-1.5-1.5-1.5' },
    { id: 'spatial-sound', name: 'Spatial sound', about: 'Stereo width and reverb', key: 'spatialOn', at: ['Sound', 'Spatial sound'], also: ['spatialWidth', 'spatialRoom'], acts: ['spatial'], rows: box => buildSpatialSettings(box, true),
      icon: 'M12 3a9 9 0 0 0-9 9v7c0 1.1.9 2 2 2h4v-8H5v-1c0-3.87 3.13-7 7-7s7 3.13 7 7v1h-4v8h4c1.1 0 2-.9 2-2v-7a9 9 0 0 0-9-9' },
    { id: 'crossfade', name: 'Crossfade', about: '3 to 12 s overlap between songs (experimental)', key: 'automix', at: ['Sound', 'Crossfade (experimental)'], also: ['automixLen', 'automixAlbum', 'automixLoop'], acts: [],
      icon: 'M12 6.26a3 5.74 0 1 0 0 11.48 3 5.74 0 1 0 0-11.48zM9.04 16.87c-.33.08-.68.13-1.04.13-2.76 0-5-2.24-5-5s2.24-5 5-5c.36 0 .71.05 1.04.13.39-.56.88-1.12 1.49-1.63C9.75 5.19 8.9 5 8 5c-3.86 0-7 3.14-7 7s3.14 7 7 7c.9 0 1.75-.19 2.53-.5-.61-.51-1.1-1.07-1.49-1.63M16 5c-.9 0-1.75.19-2.53.5.61.51 1.1 1.07 1.49 1.63.33-.08.68-.13 1.04-.13 2.76 0 5 2.24 5 5s-2.24 5-5 5c-.36 0-.71-.05-1.04-.13-.39.56-.88 1.12-1.49 1.63.78.31 1.63.5 2.53.5 3.86 0 7-3.14 7-7s-3.14-7-7-7' },
    { id: 'vinyl', name: 'Vinyl', about: 'Spinning record on the player page', key: 'vinyl', at: ['Misc', 'Experimental'], also: ['vinylSpin'], acts: ['vinyl'],
      icon: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2m0 14.5c-2.49 0-4.5-2.01-4.5-4.5S9.51 7.5 12 7.5s4.5 2.01 4.5 4.5-2.01 4.5-4.5 4.5m0-5.5c-.55 0-1 .45-1 1s.45 1 1 1 1-.45 1-1-.45-1-1-1' },
  ];
  const FEAT_KEY = 'am-plugin:';
  // from what is stored: at the start, and after an import
  const featLoad = () => {
    for (const f of FEATURES) {
      let d = null;
      try { d = JSON.parse(store.get(FEAT_KEY + f.id, 'null')); } catch {}
      f.gone = !!(d && d.gone);
      f.off = !f.key && !!d && d.on === false;
    }
  };
  const featSave = f => {
    if (f.gone || f.off) store.set(FEAT_KEY + f.id, JSON.stringify(f.gone ? { gone: true } : { on: false }));
    else try { localStorage.removeItem(FEAT_KEY + f.id); } catch {}
  };
  featLoad();

  const featOf = id => FEATURES.find(f => f.id === id);
  const featHere = id => !featOf(id).gone;
  const featOn = f => !f.gone && (f.key ? !!settings[f.key] : !f.off);
  const featOwn = f => SETTINGS.filter(s => s.key === f.key || (!f.at[1] && s.group === f.at[0]) || (f.also || []).includes(s.key));
  const featOfKey = new Map(FEATURES.flatMap(f => featOwn(f).map(s => [s.key, f])));      // a setting's key -> its feature
  // what a deleted feature had is not offered anywhere: settings (command palette, API) and shortcuts
  const settingHere = s => !featOfKey.has(s.key) || !featOfKey.get(s.key).gone;
  // its rows in the settings: also not while it is off and has no switch there to turn it on again (Zen)
  const settingShown = s => settingHere(s) && !(featOfKey.has(s.key) && featOfKey.get(s.key).off);
  const liveActions = () => ACTIONS.filter(a => {
    const f = FEATURES.find(x => x.acts.includes(a.id));
    return !f || (!f.gone && !f.off);
  });

  // its rows of SETTINGS without the switch, which the plugin's page has; returns what shows the values again
  const featRows = (box, f) => {
    const kit = settingRows(box), list = featOwn(f).filter(s => s.group && s.key !== f.key);
    if (f.at[1]) { const card = el('div', 'am-set-card', box); list.forEach(s => kit.addRow(s, card)); } else kit.addGroups(list, true);
    kit.refresh();
    return kit.refresh;
  };
  const featSwitch = f => SETTINGS.find(s => s.key === f.key);
  const featKeep = f => { if (f.lastKey && settings[f.key]) store.set(f.lastKey, String(settings[f.key])); };
  const featTurn = (f, on) => {
    if (f.gone) { f.gone = false; f.off = false; featSave(f); }
    if (!f.key) { f.off = !on; featSave(f); return; }
    if (!on) featKeep(f);
    const last = f.lastKey ? Math.min(featSwitch(f).max, Number(store.get(f.lastKey, 1)) || 1) : 1;
    if (on !== !!settings[f.key]) applySetting(featSwitch(f), on ? last : 0);
  };
  // its settings back to how they come; its switch to v
  const featDefaults = (f, v) => {
    const was = f.key && settings[f.key];
    for (const s of featOwn(f)) settings[s.key] = s.key === f.key ? v : s.def;
    applySettings();
    saveSettings();
    if (f.key && was !== v && featSwitch(f).change) featSwitch(f).change();
  };
  // returns what undoes it
  const featDelete = f => {
    const set = Object.fromEntries(featOwn(f).map(s => [s.key, settings[s.key]])), off = f.off;
    const back = f.forget ? f.forget() : () => {};
    featDefaults(f, 0);
    f.gone = true;
    f.off = false;
    featSave(f);
    return () => {
      if (!f.gone) return;                                   // installed again since
      f.gone = false;
      f.off = off;
      featSave(f);
      back();
      Object.assign(settings, set);
      applySettings();
      saveSettings();
      if (f.key && set[f.key] && featSwitch(f).change) featSwitch(f).change();
    };
  };
  // after a reset or an import wrote every setting: a deleted feature stays off
  const featGuard = () => {
    for (const f of FEATURES) if (f.gone && f.key && settings[f.key]) featDefaults(f, 0);
  };

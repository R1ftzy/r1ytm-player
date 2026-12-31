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
    { id: 'visualiser', name: 'Visualiser', about: 'The music dances out of the bar', color: '#2d89ef', key: 'visualiser', at: ['Visualiser'], acts: ['visualiser'],
      rows: (box, f) => { const show = featRows(box, f); ui.toggle(box.lastElementChild, 'Blend colors between songs', () => settings.visBlend, v => { settings.visBlend = v; saveSettings(); }); return show; },
      also: ['visBlend', 'visG0', 'visG1', 'visG2', 'visG3', 'visG4', 'visG5', 'visG6', 'visG7'],
      cover: [
      '........................',
      '........................',
      '........................',
      '.................##.....',
      '.................##.....',
      '........##.......AA.....',
      '........##.......AA.....',
      '........AA.......AA.....',
      '........AA....##.AA.....',
      '........AA....##.AA.....',
      '.....##.AA....AA.AA.....',
      '.....##.AA....AA.AA.....',
      '.....AA.AA.##.AA.AA.....',
      '.....AA.AA.##.AA.AA.##..',
      '.....AA.AA.AA.AA.AA.##..',
      '..##.AA.AA.AA.AA.AA.AA..',
      '..##.AA.AA.AA.AA.AA.AA..',
      '..AA.AA.AA.AA.AA.AA.AA..',
      '..aa.aa.aa.aa.aa.aa.aa..',
      '..aa.aa.aa.aa.aa.aa.aa..',
      '..aa.aa.aa.aa.aa.aa.aa..',
      '........................',
      '........................',
      '........................',
    ] },
    { id: 'zen', name: 'Zen mode', about: 'Just the song, full screen, locked for a while', color: '#8e8cd8', at: ['Zen'], acts: ['zen'],
      forget: () => featForgetKey(ZEN_MIN_KEY),
      cover: [
      '........................',
      '........................',
      '........................',
      '........###....a........',
      '.......###..............',
      '......####..............',
      '......###........A......',
      '.....####...............',
      '.....####...............',
      '.....#####..............',
      '.....#####..........a...',
      '.....######.............',
      '......######............',
      '......############......',
      '.......##########.......',
      '........########........',
      '........................',
      '........................',
      '........................',
      '...AAAAAAAAAAAAAAAAAA...',
      '........................',
      '......aaaaaaaaaaaa......',
      '........................',
      '........................',
    ] },
    { id: 'ai-songs', name: 'AI songs', about: 'Marks, skips or hides AI-generated songs', color: '#ff8a3d', key: 'aiMode', at: ['AI songs'], also: ['aiListMusic', 'aiListAis'], acts: ['aiMode'],
      lastKey: 'am-ai-mode', rows: box => { buildAiSettings(box, true); }, forget: () => aiForget(),
      cover: [
      '........................',
      '..........AAAA..........',
      '..........AAAA..........',
      '...........ll...........',
      '...........ll...........',
      '........................',
      '.....llllllllllllll.....',
      '....llllllllllllllll....',
      '....llddddddddddddll....',
      '....llddddddddddddll....',
      '..ddllddAAAddAAAddlldd..',
      '..ddllddAAAddAAAddlldd..',
      '..ddllddAAAddAAAddlldd..',
      '..ddllddddddddddddlldd..',
      '..ddllddd######dddlldd..',
      '....llddddddddddddll....',
      '....llddddddddddddll....',
      '....llllllllllllllll....',
      '.....llllllllllllll.....',
      '........................',
      '........lll..lll........',
      '........lll..lll........',
      '........................',
      '........................',
    ] },
    { id: 'equalizer', name: 'Equalizer', about: 'One dot to shape the sound', color: '#34c77b', key: 'eqOn', at: ['Sound', 'Equalizer'], also: ['eqX', 'eqY', 'eqFocus'], acts: ['eq'], rows: box => buildEqSettings(box, true),
      cover: [
      '........................',
      '........................',
      '....dd.....dd.....dd....',
      '....dd.....dd.....dd....',
      '....dd...######...dd....',
      '....dd...######...dd....',
      '....dd...######...dd....',
      '....dd...llllll...dd....',
      '....dd.....AA.....dd....',
      '....dd.....AA...######..',
      '....dd.....AA...######..',
      '....dd.....AA...######..',
      '..######...AA...llllll..',
      '..######...AA.....AA....',
      '..######...AA.....AA....',
      '..llllll...AA.....AA....',
      '....AA.....AA.....AA....',
      '....AA.....AA.....AA....',
      '....AA.....AA.....AA....',
      '....AA.....AA.....AA....',
      '....AA.....AA.....AA....',
      '....AA.....AA.....AA....',
      '........................',
      '........................',
    ] },
    { id: 'spatial-sound', name: 'Spatial sound', about: 'A wider sound with a little room', color: '#b06cff', key: 'spatialOn', at: ['Sound', 'Spatial sound'], also: ['spatialWidth', 'spatialRoom'], acts: ['spatial'], rows: box => buildSpatialSettings(box, true),
      cover: [
      '........................',
      '........................',
      '.........######.........',
      '.......##########.......',
      '.....####......####.....',
      '....###..........###....',
      '....##............##....',
      '...##..............##...',
      '...##..............##...',
      '..##................##..',
      '..##................##..',
      '..##........l.......##..',
      '..AAAA......l.....AAAA..',
      '..AAAa....l.l.l...aAAA..',
      '..AAAa....l.l.l...aAAA..',
      '..AAAa..l.l.l.l...aAAA..',
      '..AAAa..l.l.l.l...aAAA..',
      '..AAAa..l.l.l.l...aAAA..',
      '..AAAa....l.l.l...aAAA..',
      '..AAAa....l.l.l...aAAA..',
      '..AAAA......l.....AAAA..',
      '............l...........',
      '........................',
      '........................',
    ] },
    { id: 'crossfade', name: 'Crossfade', about: 'One song fades into the next (experimental)', color: '#ff5fa2', key: 'automix', at: ['Sound', 'Crossfade (experimental)'], also: ['automixLen'], acts: [],
      cover: [
      '........................',
      '........................',
      '........................',
      '........................',
      '........................',
      '........................',
      '..A..................#..',
      '..AA................##..',
      '..AA.A............#.##..',
      '..AA.AA..........##.##..',
      '..AA.AA..........##.##..',
      '..AA.AA.A......#.##.##..',
      '..AA.AA.AA....##.##.##..',
      '..AA.AA.AA.A#.##.##.##..',
      '..AA.AA.AA.A#.##.##.##..',
      '..AA.AA.AA.A#.##.##.##..',
      '..AA.AA.AA.A#.##.##.##..',
      '..AA.AA.AA.A#.##.##.##..',
      '..AA.AA.AA.A#.##.##.##..',
      '..AA.AA.AA.A#.##.##.##..',
      '..AA.AA.AA.A#.##.##.##..',
      '..aa.aa.aa.aa.aa.aa.aa..',
      '........................',
      '........................',
    ] },
    { id: 'vinyl', name: 'Vinyl', about: 'The cover as a spinning record', color: '#fa586a', key: 'vinyl', at: ['Misc', 'Experimental'], also: ['vinylSpin'], acts: ['vinyl'],
      cover: [
      '........................',
      '...................llll.',
      '...................llll.',
      '........dddddd.....llll.',
      '......dddddddddd....##..',
      '....ddddlllllldddd..##..',
      '....ddllddddddlldd..##..',
      '...ddldddlllldddldd.##..',
      '..dddldllddddlldlddd##..',
      '..ddlddldAAAAdlddldd##..',
      '..ddldldAAAAAAdldldd##..',
      '.ddlddldAAAAAAdlddl###..',
      '.ddlddddAA##AAddddl##...',
      '.ddlddldAAAAAAdld####...',
      '..ddldldAAAAAAdld###....',
      '..ddlddldAAAAdlddldd....',
      '..dddldllddddlldlddd....',
      '...ddldddlllldddldd.....',
      '....ddllddddddlldd......',
      '....ddddlllllldddd......',
      '......dddddddddd........',
      '........dddddd..........',
      '........................',
      '........................',
    ] },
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

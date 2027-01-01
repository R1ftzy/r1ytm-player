  /* ---------- the API for user scripts and the console: player, settings, events ---------- */
  // plugins.js puts this together with menus, buttons, commands and plugins, as window.r1ytm. The guide is
  // https://r1ftzy.github.io/projects/r1ytm/api (update it with this file). Everything here only calls what the bar, the
  // shortcuts and the settings already use, so a script does the same thing a click does. Nothing internal (elements,
  // the settings object) is handed out: scripts get copies.
  const apiFail = msg => { throw new TypeError('r1ytm: ' + msg); };
  const apiNum = (v, what) => typeof v === 'number' && Number.isFinite(v) ? v : apiFail(`${what} must be a number, got ${JSON.stringify(v)}`);

  const apiSong = () => {
    const m = navigator.mediaSession.metadata;
    if (!m || !m.title) return null;
    const id = curVideoId();
    return { id, title: m.title, artist: m.artist || '', album: m.album || '',
      art: m.artwork && m.artwork.length ? m.artwork[m.artwork.length - 1].src : '',
      url: id ? 'https://music.youtube.com/watch?v=' + id : '' };
  };
  const apiPaused = () => { const v = video(); return !v || v.paused; };
  const apiPlay = on => { if (video() && apiPaused() === on) { clickYt('PlayPause')(); kickState(); } };

  const apiPlayer = Object.freeze({
    get song() { return apiSong(); },
    get time() { const t = songTime(); return t ? t.cur : 0; },
    get duration() { const t = songTime(); return t ? t.dur : 0; },
    get paused() { return apiPaused(); },
    get liked() { return isLiked(ytLike()); },
    get shuffle() { const m = ytQueueModes(); return m ? m.shuffle : shuf.classList.contains('am-on'); },
    get repeat() {
      const m = ytQueueModes();
      if (m) return { ALL: 'all', ONE: 'one' }[m.repeat] || 'off';
      return rep.classList.contains('am-one') ? 'one' : rep.classList.contains('am-on') ? 'all' : 'off';
    },
    get volume() { return getVolume(); },                             // 0 to 100
    set volume(n) { n = Math.round(clamp(apiNum(n, 'volume'), 0, 100)); setVolume(n); volRange.value = String(n); showVolPct(); },
    get muted() { const v = video(); return !!v && v.muted; },
    set muted(on) { const v = video(); if (v) v.muted = !!on; },
    get speed() { return settings.speed / 100; },                     // 0.5 to 2
    set speed(n) { setSpeed(apiNum(n, 'speed') * 100); },
    play() { apiPlay(true); },
    pause() { apiPlay(false); },
    toggle() { apiPlay(apiPaused()); },
    next() { clickYt('Next')(); kickState(); },
    previous() { clickYt('Previous')(); kickState(); },
    seek(s) { seekSong(apiNum(s, 'seek time')); },
    like(on = true) { if (isLiked(ytLike()) !== !!on) likeBtn.click(); },
  });

  /* settings, in values people read: a switch is true / false, a choice is its label ('Left'), a color is '#rrggbb' */
  const apiKind = s => s.type === 'choice' ? 'choice' : s.type === 'color' || /^visG\d$/.test(s.key) ? 'color'
    : s.type === 'toggle' || (!s.type && s.min === 0 && s.max === 1) ? 'toggle' : 'number';
  const API_SETTINGS = SETTINGS.filter(s => s.type !== 'action');      // an action row is a button, it has no value
  const apiSetting = key => {
    const s = API_SETTINGS.find(x => x.key === key) || apiFail(`no setting called "${key}". r1ytm.settings.list() shows them all`);
    if (!settingHere(s)) apiFail(`${key} belongs to a deleted plugin. r1ytm.plugins.turnOn('${featOfKey.get(key).id}') installs it again`);
    return s;
  };
  const apiShow = (s, v) => {
    const kind = apiKind(s);
    if (kind === 'toggle') return !!v;
    if (kind === 'color') return '#' + v.toString(16).padStart(6, '0');
    if (kind === 'choice') return (s.options.find(o => o[1] === v) || [v])[0];
    return v;
  };
  const apiRead = (s, v) => {
    const kind = apiKind(s);
    if (kind === 'toggle') return typeof v === 'boolean' || v === 0 || v === 1 ? +v : apiFail(`${s.key} is a switch: use true or false`);
    if (kind === 'color') return /^#[0-9a-f]{6}$/i.test(v) ? parseInt(v.slice(1), 16) : apiFail(`${s.key} is a color: use '#rrggbb'`);
    if (kind === 'choice') {
      // the label (any case), or the number r1ytm keeps for it
      const o = s.options.find(([label, n]) => n === v || label.toLowerCase() === String(v).toLowerCase());
      return o ? o[1] : apiFail(`${s.key} is one of: ${s.options.map(x => x[0]).join(', ')}`);
    }
    const step = s.step || 1;
    v = s.min + Math.round((apiNum(v, s.key) - s.min) / step) * step;
    return clamp(+v.toFixed(2), s.min, s.lim ? Math.min(s.max, s.lim()) : s.max);
  };
  // the open settings panel built again with the new values, at the same place. Not while something in it is being
  // dragged (it would lose the drag); many changes at once build it once
  let apiPanelT = 0, apiHeld = false;
  for (const t of ['pointerdown', 'pointerup', 'pointercancel']) addEventListener(t, () => { apiHeld = t === 'pointerdown'; }, true);
  const apiPanel = () => {
    if (plugBusy || apiPanelT || !setEl) return;              // plugin-page.js shows its own changes
    const go = () => {
      if (apiHeld) { apiPanelT = setTimeout(go, 150); return; }
      apiPanelT = 0;
      if (!setEl) return;
      const at = [...setEl.querySelectorAll('.am-set, .am-set-pane')].map(n => n.scrollTop);
      rebuildSettings();
      setEl.querySelectorAll('.am-set, .am-set-pane').forEach((n, i) => { n.scrollTop = at[i] || 0; });
    };
    apiPanelT = setTimeout(go, 0);
  };
  const apiSettings = Object.freeze({
    get(key) { const s = apiSetting(key); return apiShow(s, settings[key]); },
    // returns the value that is now set (a number is kept inside the setting's limits)
    set(key, value) {
      const s = apiSetting(key), v = apiRead(s, value);
      if (s.disabled && s.disabled()) apiFail(`${key} can't be used here${s.note && s.note() ? ' (' + s.note() + ')' : ''}`);
      applySetting(s, v);
      apiPanel();                                                     // the panel, if it is open, shows the new value
      return apiShow(s, v);
    },
    reset(key) { return apiSettings.set(key, apiShow(apiSetting(key), apiSetting(key).def)); },
    list() {
      return API_SETTINGS.filter(settingHere).map(s => {
        const type = apiKind(s), out = { key: s.key, label: s.label || s.key, type, value: apiShow(s, settings[s.key]), default: apiShow(s, s.def) };
        if (type === 'number') { out.min = s.min; out.max = s.max; }
        if (type === 'choice') out.options = s.options.map(o => o[0]);
        return out;
      });
    },
  });

  /* events. The loop calls syncApi() on every tick, in background tabs and in zen too; with no listeners it returns at once */
  const apiOn = { song: new Set(), play: new Set(), pause: new Set(), time: new Set() };
  let apiWas = null, apiNextKey = '';
  const apiNow = () => {
    const s = apiSong();
    return { key: s ? [s.id, s.title, s.artist].join('§') : '', paused: apiPaused(), time: apiPlayer.time };
  };
  // the listeners are guarded (plugins.js): one that fails never stops the others or the loop
  const apiTell = (name, data) => { for (const fn of [...apiOn[name]]) fn(data); };
  const syncApi = () => {
    apiRanges.forEach(r => r.show());                                // plugins.js: a part of the song on the progress line
    apiButtons.forEach(b => b.show());                                // plugins.js: buttons that are on / off
    if (!Object.values(apiOn).some(l => l.size)) { apiWas = null; return; }
    if (mixAd()) return;                                              // an ad is not a song
    const now = apiNow();
    if (!apiWas) { apiWas = now; apiNextKey = now.key; return; }
    // YTM changes the id and the names at slightly different moments: tell once they have been the same for a tick
    const song = now.key !== apiWas.key && now.key === apiNextKey && now.key !== '';
    apiNextKey = now.key;
    const was = apiWas;
    apiWas = { ...now, key: song ? now.key : was.key };
    if (song) apiTell('song', apiSong());
    if (now.paused !== was.paused) apiTell(now.paused ? 'pause' : 'play', apiSong());
    if (now.time !== was.time) apiTell('time', { time: now.time, duration: apiPlayer.duration });
  };

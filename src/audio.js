  /* ---------- sound: equalizer (a tone pad) and spatial sound ---------- */
  // YTM's <video> is routed through the Web Audio API. That routing can NOT be undone without a reload, so nothing is
  // connected until one of the two is first turned on. Turned off again, the graph passes the sound straight through.
  //   video -> [equalizer] -> [spatial] -> limiter -> speakers       (the limiter only while one of them is on)
  // Equalizer: one puck on a grid. Left / right tilts the sound (warmer / brighter: a low and a high shelf move by the
  // same amount in opposite directions), down / up scoops the mids or pushes them forward. Broad or Focused: how wide.
  // Spatial: the stereo image made wider, a little of each side fed late and dulled into the other, and a small room.
  // It is an effect on the stereo sound, not 3D audio or Dolby Atmos.
  const EQ_STEPS = 5, EQ_DB = 1.2;                       // the pad: -5..5 each way, 1.2 dB a step (a corner is 6 dB)
  const canSound = !!(window.AudioContext && window.GainNode);

  let actx = null, nodes = null, soundWired = '';
  const soundSources = new WeakMap();                    // video element -> its source node (one per element, for good)
  let soundSrc = null, soundVideo = null;
  let soundHeard = false, soundSilent = 0, soundTime = 0, soundBroken = false;
  const soundWanted = () => !soundBroken && !!(settings.eqOn || settings.spatialOn || settings.visualiser || settings.automix);

  // a small room: decaying noise, different on each side (made once, only when the room is first used)
  const roomImpulse = () => {
    const rate = actx.sampleRate, len = Math.round(rate * 0.5), buf = actx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let seed = ch ? 12345 : 67890;                     // the same room every time
      for (let i = Math.round(rate * 0.008); i < len; i++) {
        seed = (seed * 48271) % 2147483647;
        d[i] = (seed / 1073741823.5 - 1) * Math.pow(1 - i / len, 3);
      }
      let e = 0;
      for (let i = 0; i < len; i++) e += d[i] * d[i];
      const k = 1 / Math.sqrt(e);                        // energy 1: the wet gain below is then what you hear
      for (let i = 0; i < len; i++) d[i] *= k;
    }
    return buf;
  };

  const buildNodes = () => {
    const gain = () => actx.createGain();
    const filter = (type, freq) => { const f = actx.createBiquadFilter(); f.type = type; f.frequency.value = freq; return f; };
    const n = {
      in: gain(),                                        // the video's sound, and automix.js's copy of the song before
      // equalizer
      pre: gain(), low: filter('lowshelf', 250), mid: filter('peaking', 1000), high: filter('highshelf', 4000),
      // spatial: mid / side width, cross-feed, room
      sIn: gain(), split: actx.createChannelSplitter(2), ll: gain(), lr: gain(), rl: gain(), rr: gain(),
      merge: actx.createChannelMerger(2), cSplit: actx.createChannelSplitter(2), dl: actx.createDelay(0.01), dr: actx.createDelay(0.01),
      cl: filter('lowpass', 1500), cr: filter('lowpass', 1500), cgl: gain(), cgr: gain(), cMerge: actx.createChannelMerger(2),
      room: actx.createConvolver(), wet: gain(), sOut: gain(),
      match: actx.createAnalyser(),                      // automix.js: the last moment of the video's sound
      lim: actx.createDynamicsCompressor(), tap: actx.createAnalyser(), vis: actx.createAnalyser(),
    };
    n.vis.fftSize = 2048; n.vis.smoothingTimeConstant = 0.7; n.vis.minDecibels = -85; n.vis.maxDecibels = -20;   // visualiser.js
    n.room.normalize = false;                            // the browser's own levelling made the room all but silent
    n.sIn.channelCount = 2; n.sIn.channelCountMode = 'explicit';          // a mono source is made two equal sides
    n.dl.delayTime.value = n.dr.delayTime.value = 0.0003;
    n.lim.threshold.value = -1; n.lim.knee.value = 0; n.lim.ratio.value = 20; n.lim.attack.value = 0.003; n.lim.release.value = 0.1;
    n.tap.fftSize = 512;
    n.match.fftSize = 8192;
    return n;
  };

  // the gains for the current settings (no reconnecting: safe while the music plays, e.g. a drag on the pad)
  const soundLevels = () => {
    if (!nodes) return;
    const n = nodes, t = actx.currentTime;
    const glide = (p, v) => p.setTargetAtTime(v, t, 0.03);
    const tilt = settings.eqX * EQ_DB, contour = settings.eqY * EQ_DB, focused = !!settings.eqFocus;
    n.low.frequency.value = focused ? 150 : 250;
    n.high.frequency.value = focused ? 6000 : 4000;
    n.mid.Q.value = focused ? 2.2 : 0.7;
    glide(n.low.gain, -tilt); glide(n.high.gain, tilt); glide(n.mid.gain, contour);
    // turned down by half the biggest boost (all of it would make every boost sound quieter); the limiter takes the rest.
    // Worked out from the values set, not the gliding ones
    const hz = new Float32Array(64), mag = new Float32Array(64), phase = new Float32Array(64), sum = new Float32Array(64);
    for (let i = 0; i < 64; i++) hz[i] = 20 * Math.pow(1000, i / 63);
    for (const [f, db] of [[n.low, -tilt], [n.high, tilt], [n.mid, contour]]) {
      const c = new OfflineAudioContext(1, 1, actx.sampleRate).createBiquadFilter();
      c.type = f.type; c.frequency.value = f.frequency.value; c.Q.value = f.Q.value; c.gain.value = db;
      c.getFrequencyResponse(hz, mag, phase);
      for (let i = 0; i < 64; i++) sum[i] += 20 * Math.log10(mag[i] || 1);
    }
    glide(n.pre.gain, Math.pow(10, -Math.max(0, ...sum) / 2 / 20));
    const w = 1 + settings.spatialWidth / 100 * 1.2, a = (1 + w) / 2, b = (1 - w) / 2;
    glide(n.ll.gain, a); glide(n.rr.gain, a); glide(n.lr.gain, b); glide(n.rl.gain, b);
    glide(n.cgl.gain, 0.2); glide(n.cgr.gain, 0.2);
    glide(n.wet.gain, settings.spatialRoom / 100 * 0.4);
    glide(n.sOut.gain, 0.85);
  };

  const wireSound = () => {
    const key = (settings.eqOn && !soundBroken ? 'e' : '') + (settings.spatialOn && !soundBroken ? 's' : '') +
      (settings.spatialOn && settings.spatialRoom ? 'r' : '');
    if (key === soundWired) return;
    soundWired = key;
    const n = nodes, eq = key.includes('e'), sp = key.includes('s');
    for (const k in n) n[k].disconnect();
    soundSrc.disconnect();
    soundSrc.connect(n.tap);                             // only listened to (the silence check below)
    soundSrc.connect(n.in);
    soundSrc.connect(n.match);
    let out = n.in;
    if (eq) { out.connect(n.pre); n.pre.connect(n.low); n.low.connect(n.mid); n.mid.connect(n.high); out = n.high; }
    if (sp) {
      out.connect(n.sIn);
      n.sIn.connect(n.split);
      n.split.connect(n.ll, 0); n.split.connect(n.rl, 1); n.split.connect(n.lr, 0); n.split.connect(n.rr, 1);
      n.ll.connect(n.merge, 0, 0); n.rl.connect(n.merge, 0, 0); n.lr.connect(n.merge, 0, 1); n.rr.connect(n.merge, 0, 1);
      n.merge.connect(n.sOut);
      n.sIn.connect(n.cSplit);                           // the other side, a little, late and dulled
      n.cSplit.connect(n.dl, 0); n.dl.connect(n.cl); n.cl.connect(n.cgl); n.cgl.connect(n.cMerge, 0, 1);
      n.cSplit.connect(n.dr, 1); n.dr.connect(n.cr); n.cr.connect(n.cgr); n.cgr.connect(n.cMerge, 0, 0);
      n.cMerge.connect(n.sOut);
      if (settings.spatialRoom) {
        if (!n.room.buffer) n.room.buffer = roomImpulse();
        n.sIn.connect(n.room); n.room.connect(n.wet); n.wet.connect(n.sOut);
      }
      out = n.sOut;
    }
    if (eq || sp) { out.connect(n.lim); n.lim.connect(actx.destination); out = n.lim; }
    else out.connect(actx.destination);
    out.connect(n.vis);                                  // the visualiser shows what is heard
  };

  // connect (when wanted), and bring the graph in line with the settings. Safe to call often
  const applySound = () => {
    if (!canSound || (!actx && !soundWanted())) return;
    const v = video();
    if (!actx) {
      // a context made before any click starts suspended, and a connected video would then be silent: wait for one
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
      actx = new AudioContext({ latencyHint: 'playback' });
      actx.addEventListener('statechange', () => applySound());
    }
    if (actx.state !== 'running') { actx.resume().catch(() => {}); return; }
    if (v && v !== soundVideo) {
      let src = soundSources.get(v);
      if (!src) {
        if (!soundWanted()) return;
        try { src = actx.createMediaElementSource(v); }
        catch (e) {                                      // another extension has it already
          console.warn('[am-bar] sound: cannot connect to the video', e);
          soundBroken = true;
          toast("Sound effects can't be used: something else (another extension?) is processing the audio");
          return;
        }
        soundSources.set(v, src);
      }
      if (soundSrc) soundSrc.disconnect();
      if (!nodes) nodes = buildNodes();
      soundSrc = src; soundVideo = v; soundWired = '#'; soundHeard = false; soundSilent = 0;
    }
    if (!soundSrc) return;
    wireSound();
    soundLevels();
  };
  for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => { if (soundWanted() || actx) applySound(); }, { capture: true, passive: true });

  // every tick (sync-loop.js): a new <video> gets connected; and if the graph hears only silence while the video plays,
  // the browser is not letting us read this audio: say so (only a reload brings the sound back)
  const syncSound = () => {
    syncVis();
    if (!actx && !soundWanted()) return;
    const v = video();
    if (v && (v !== soundVideo || actx?.state !== 'running')) applySound();
    if (!soundSrc || mixing || soundHeard || soundBroken || !v || v.paused || v.muted || !v.volume || v.currentTime === soundTime) return;
    soundTime = v.currentTime;
    const d = new Float32Array(nodes.tap.fftSize);
    nodes.tap.getFloatTimeDomainData(d);
    if (d.some(x => x !== 0)) { soundHeard = true; soundSilent = 0; return; }
    if (++soundSilent < 24) return;                      // ~6 s of playing with nothing at all
    soundBroken = true;
    wireSound();
    console.warn('[am-bar] sound: the graph hears only silence');
    toast("Sound effects can't read this audio. Reload the page to get the sound back", { label: 'Reload', run: () => location.reload() });
    settings.eqOn = settings.spatialOn = settings.visualiser = settings.automix = 0;      // off after the reload
    saveSettings();
  };
  const soundOff = () => {                               // amOff(): straight through (the routing itself stays)
    soundBroken = true;
    if (soundSrc) wireSound();
  };

  /* the settings page "Sound" (built by openSettings) */
  const EQ_PRESETS = [['Flat', 0, 0], ['Warm', -3, 0], ['Bright', 3, 0], ['Vocal', 1, 3], ['Scoop', 0, -3]];
  const eqWords = (x, y) => [x ? (x < 0 ? 'Warmer ' : 'Brighter ') + Math.abs(x) : '', y ? (y < 0 ? 'Mids back ' : 'Mids forward ') + Math.abs(y) : '']
    .filter(Boolean).join(' · ') || 'Flat';

  // the dot grid and its puck. Pointer: drag or click. Keys: arrows move, Home or a double click: back to the middle
  const eqPad = (parent, changed) => {
    const wrap = el('div', 'am-eq-wrap', parent);
    el('span', 'am-eq-side am-eq-top', wrap).textContent = 'Forward';
    el('span', 'am-eq-side am-eq-left', wrap).textContent = 'Warm';
    const pad = el('div', 'am-eq-pad', wrap);
    el('span', 'am-eq-side am-eq-right', wrap).textContent = 'Bright';
    el('span', 'am-eq-side am-eq-bottom', wrap).textContent = 'Back';
    pad.tabIndex = 0;
    pad.setAttribute('role', 'slider');
    pad.setAttribute('aria-label', 'Tone: left and right for warm or bright, up and down for the mids');
    const puck = el('div', 'am-eq-puck', pad);
    const size = EQ_STEPS * 2 + 1;
    const show = () => {
      puck.style.left = ((settings.eqX + EQ_STEPS + 0.5) / size * 100) + '%';
      puck.style.top = ((EQ_STEPS - settings.eqY + 0.5) / size * 100) + '%';
      pad.setAttribute('aria-valuetext', eqWords(settings.eqX, settings.eqY));
      pad.setAttribute('aria-valuenow', String(settings.eqX));
    };
    const set = (x, y) => {
      const c = v => Math.max(-EQ_STEPS, Math.min(EQ_STEPS, v));
      if (c(x) === settings.eqX && c(y) === settings.eqY) return;
      settings.eqX = c(x); settings.eqY = c(y);
      if (!settings.eqOn) settings.eqOn = 1;             // moving the puck turns it on
      show();
      applySound();
      changed();
    };
    const at = e => {
      const r = pad.getBoundingClientRect();
      set(Math.floor((e.clientX - r.left) / r.width * size) - EQ_STEPS, EQ_STEPS - Math.floor((e.clientY - r.top) / r.height * size));
    };
    pad.addEventListener('pointerdown', e => {
      e.preventDefault();
      pad.focus({ preventScroll: true });
      pad.setPointerCapture(e.pointerId);
      pad.classList.add('am-eq-drag');
      at(e);
    });
    pad.addEventListener('pointermove', e => { if (pad.hasPointerCapture(e.pointerId)) at(e); });
    pad.addEventListener('lostpointercapture', () => { pad.classList.remove('am-eq-drag'); saveSettings(); });
    pad.addEventListener('dblclick', () => { set(0, 0); saveSettings(); });
    pad.addEventListener('keydown', e => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
      if (!d && e.key !== 'Home') return;
      e.preventDefault();
      e.stopPropagation();
      set(d ? settings.eqX + d[0] : 0, d ? settings.eqY + d[1] : 0);
      saveSettings();
    });
    show();
    return show;
  };

  const buildSoundSettings = p => {
    el('div', 'am-set-group', p).textContent = 'Sound';
    if (featHere('equalizer')) buildEqSettings(p);           // plugins (features.js): only while they are installed
    if (featHere('spatial-sound')) buildSpatialSettings(p);
  };
  const cantSound = card => { el('div', 'am-set-note', card).textContent = "This browser can't process the audio"; };
  const saveSound = () => { saveSettings(); applySound(); };
  // own: on the plugin's own page, which has its name and switch already. Both return what shows the values again
  const buildEqSettings = (p, own) => {
    if (!own) el('div', 'am-set-subhead', p).textContent = 'Equalizer';
    const card = el('div', 'am-set-card', p);
    if (!canSound) { cantSound(card); return () => {}; }     // speed etc. still follow
    let showPad = null, showPreset = null, words = null, eqRow = null;
    const refresh = () => {
      words.textContent = eqWords(settings.eqX, settings.eqY);
      showPreset();
      const sw = eqRow && eqRow.querySelector('.am-set-switch');
      if (sw) { sw.classList.toggle('am-on', !!settings.eqOn); sw.setAttribute('aria-checked', String(!!settings.eqOn)); }
      card.classList.toggle('am-eq-off', !settings.eqOn);
    };
    if (!own) eqRow = ui.toggle(card, 'Equalizer', () => settings.eqOn, v => { settings.eqOn = v; saveSound(); refresh(); });
    showPad = eqPad(card, refresh);
    words = el('div', 'am-eq-words', card);
    const chips = el('div', 'am-set-row am-eq-chips', card);
    showPreset = ui.seg(chips, EQ_PRESETS.map((q, i) => [q[0], i]),
      () => EQ_PRESETS.findIndex(q => q[1] === settings.eqX && q[2] === settings.eqY),
      i => { settings.eqX = EQ_PRESETS[i][1]; settings.eqY = EQ_PRESETS[i][2]; settings.eqOn = 1; saveSound(); showPad(); refresh(); }, 'am-set-wide');
    const wide = el('div', 'am-set-row am-set-inline', card);
    el('div', 'am-set-label', wide).textContent = 'Range';
    const showWide = ui.seg(wide, [['Broad', 0], ['Focused', 1]], () => settings.eqFocus, v => { settings.eqFocus = v; saveSound(); });
    refresh();
    return () => { showPad(); showWide(); refresh(); };
  };
  const buildSpatialSettings = (p, own) => {
    if (!own) el('div', 'am-set-subhead', p).textContent = 'Spatial sound';
    const s = el('div', 'am-set-card', p);
    if (!canSound) { cantSound(s); return () => {}; }
    if (!own) ui.toggle(s, 'Spatial sound', () => settings.spatialOn, v => { settings.spatialOn = v; saveSound(); dim(); });
    const wRow = ui.range(s, 'Width', 0, 100, 5, '%', () => settings.spatialWidth, v => { settings.spatialWidth = v; saveSound(); });
    const rRow = ui.range(s, 'Room', 0, 100, 5, '%', () => settings.spatialRoom, v => { settings.spatialRoom = v; saveSound(); });
    const dim = () => { for (const r of [wRow, rRow]) r.classList.toggle('am-set-dim', !settings.spatialOn); };
    dim();
    return dim;
  };

  const soundStyle = el('style', null, document.head);
  soundStyle.textContent = `
    .am-eq-wrap { display: grid; grid-template-columns: 44px minmax(0, 260px) 44px; justify-content: center; align-items: center;
      gap: 4px 8px; padding: 6px 0 2px; }
    .am-eq-side { font-size: 11px; color: rgb(255 255 255 / .45); text-align: center; }
    .am-eq-top { grid-column: 2; } .am-eq-bottom { grid-column: 2; }
    /* 11 x 11 dots: each cell's dot in its middle; the middle row and column are brighter */
    .am-eq-pad { position: relative; grid-column: 2; aspect-ratio: 1; touch-action: none; cursor: grab; border-radius: 16px; outline: none;
      background: radial-gradient(circle, rgb(255 255 255 / .26) 0 1.8px, transparent 2.4px) 0 0 / calc(100% / 11) calc(100% / 11); }
    .am-eq-pad::before, .am-eq-pad::after { content: ""; position: absolute; pointer-events: none;
      background: radial-gradient(circle, rgb(255 255 255 / .45) 0 2px, transparent 2.6px); }
    .am-eq-pad::before { left: calc(100% * 5 / 11); width: calc(100% / 11); top: 0; bottom: 0; background-size: 100% calc(100% / 11); }
    .am-eq-pad::after { top: calc(100% * 5 / 11); height: calc(100% / 11); left: 0; right: 0; background-size: calc(100% / 11) 100%; }
    .am-eq-left { grid-row: 2; grid-column: 1; } .am-eq-right { grid-row: 2; grid-column: 3; }
    .am-eq-pad:focus-visible { box-shadow: 0 0 0 2px rgb(255 255 255 / .35); }
    .am-eq-drag { cursor: grabbing; }
    .am-eq-puck { position: absolute; z-index: 1; width: 30px; height: 30px; margin: -15px 0 0 -15px; border-radius: 50%; pointer-events: none;
      background: #fff; box-shadow: 0 6px 16px rgb(0 0 0 / .45), inset 0 0 0 8px #fa586a;
      transition: left .16s cubic-bezier(.2, .9, .3, 1.3), top .16s cubic-bezier(.2, .9, .3, 1.3); }
    .am-eq-off .am-eq-puck { box-shadow: 0 6px 16px rgb(0 0 0 / .45), inset 0 0 0 8px #777; }
    .am-eq-words { text-align: center; font-size: 12.5px; color: rgb(255 255 255 / .7); padding: 6px 0 2px; }
    .am-eq-off .am-eq-wrap, .am-eq-off .am-eq-words { opacity: .55; }
  `;

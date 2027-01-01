  /* ---------- crossfade between songs (experimental) ---------- */
  // YTM has one player and fetches the next song only about 10 s before the end, so the next song cannot be played
  // beside it. Instead the song that is ending is handed over: a copy of the audio YTM fed its player is played here
  // (Web Audio), YTM is told to skip, and the old copy fades out while the next song fades in.
  // Nothing extra is downloaded. When the audio wasn't copied (or anything else is off) the songs change as always.
  const MIX_LOOKAHEAD = 35;                              // the ending is decoded this long before the end
  const MIX_SKIP_S = 3;                                  // crossfade when the user presses next
  const mixTracks = [];                                  // the newest audio streams: { kind, init, off, parts, size }
  const mixBySb = new WeakMap();
  let mixCtx = null, mixing = null, mixPlan = null, mixBusy = false, mixOwnClick = false, mixLoad = 1, mixSeek = 0.3, mixTried = 0;

  const u32 = (b, i) => b[i] * 16777216 + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
  const tagAt = (b, i, t) => { for (let k = 0; k < t.length; k++) if (b[i + k] !== t[k]) return false; return true; };
  const tagFind = (b, t, from = 0, to = b.length) => {
    for (let i = b.indexOf(t[0], from); i >= 0 && i <= to - t.length; i = b.indexOf(t[0], i + 1)) if (tagAt(b, i, t)) return i;
    return -1;
  };
  const chars = s => [...s].map(c => c.charCodeAt(0));
  const FTYP = chars('ftyp'), SOUN = chars('soun'), MDHD = chars('mdhd'), MOOF = chars('moof'), TFDT = chars('tfdt');
  const EBML = [0x1A, 0x45, 0xDF, 0xA3], CLUSTER = [0x1F, 0x43, 0xB6, 0x75], TCSCALE = [0x2A, 0xD7, 0xB1];
  const joinBytes = parts => {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of parts) { out.set(p, at); at += p.length; }
    return out;
  };
  // an EBML variable-length integer at i: [value, its length]
  const vint = (b, i) => {
    let len = 1, mask = 0x80;
    while (len < 8 && !(b[i] & mask)) { len++; mask >>= 1; }
    let v = b[i] & (mask - 1);
    for (let k = 1; k < len; k++) v = v * 256 + b[i + k];
    return [v, len];
  };
  const uint = (b, i, n) => { let v = 0; for (let k = 0; k < n; k++) v = v * 256 + b[i + k]; return v; };

  /* copying what YTM appends */
  // a new stream starts with its init segment: fragmented MP4 (AAC) or WebM (Opus)
  const mixNewTrack = b => {
    if (b.length > 8 && tagAt(b, 4, FTYP)) {
      let end = 0;
      while (end + 8 <= b.length && u32(b, end) >= 8) {
        const moov = tagAt(b, end + 4, chars('moov'));
        end += u32(b, end);
        if (moov) break;
      }
      const init = b.slice(0, end), p = tagFind(init, MDHD);
      if (tagFind(init, SOUN) < 0 || p < 0) return false;          // a video stream
      return { kind: 'mp4', init, scale: u32(init, p + (init[p + 4] ? 24 : 16)), rest: b.slice(end) };
    }
    if (b.length > 4 && tagAt(b, 0, EBML)) {
      const at = tagFind(b, CLUSTER), init = b.slice(0, at < 0 ? b.length : at);
      if (tagFind(init, chars('A_OPUS')) < 0 && tagFind(init, chars('A_VORBIS')) < 0) return false;
      const s = tagFind(init, TCSCALE);
      const scale = s < 0 ? 1e6 : uint(init, s + 3 + vint(init, s + 3)[1], vint(init, s + 3)[0]);
      return { kind: 'webm', init, scale: 1e9 / scale, rest: at < 0 ? new Uint8Array(0) : b.slice(at) };
    }
    return null;                                                   // not an init segment
  };
  const mixKeep = (sb, data) => {
    const b = new Uint8Array(ArrayBuffer.isView(data)
      ? data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) : data.slice(0));
    const fresh = mixNewTrack(b);
    if (fresh === false) { mixBySb.delete(sb); return; }
    let t = mixBySb.get(sb);
    if (fresh) {
      const { rest, ...info } = fresh;
      // YTM can send a song's init segment again (a seek, a reconnect): the same stream goes on
      // (only into the same buffer: a song picked by hand gets a new one, and its init can be byte for byte the same)
      const same = mixBySb.get(sb);
      if (same && same.id === mixSongId() && Math.abs(same.off - sb.timestampOffset) < 0.5 && same.init.length === info.init.length &&
        same.init.every((c, i) => c === info.init[i])) { same.parts.push(rest); same.size += rest.length; return; }
      t = { ...info, id: mixSongId(), off: sb.timestampOffset, parts: [rest], size: rest.length };
      mixBySb.set(sb, t);
      mixTracks.push(t);
      if (mixTracks.length > 3) mixTracks.shift();
      return;
    }
    if (!t) return;
    t.off = sb.timestampOffset;
    t.id = mixSongId();
    t.parts.push(b);
    t.size += b.length;
    while (t.size > 24e6 && t.parts.length > 1) t.size -= t.parts.shift().length;      // long mixes: the recent part only
  };
  const mixRealAppend = window.SourceBuffer && SourceBuffer.prototype.appendBuffer;
  if (mixRealAppend) SourceBuffer.prototype.appendBuffer = function (data) {
    if (settings.automix) { try { mixKeep(this, data); } catch (e) { console.warn('[am-bar] crossfade: copy', e); } }
    return mixRealAppend.call(this, data);
  };

  // the whole pieces of a stream (MP4: moof + mdat, WebM: a cluster) with their time on the video's clock. Seeking
  // leaves cut-off pieces (the next one starts inside them): they are left out
  const mixPieces = t => {
    const s = joinBytes(t.parts);
    t.parts = [s];
    const mp4 = t.kind === 'mp4', tag = mp4 ? MOOF : CLUSTER, starts = [];
    for (let i = tagFind(s, tag); i >= 0; i = tagFind(s, tag, i + 4)) starts.push(mp4 ? i - 4 : i);
    const out = new Map();
    starts.forEach((at, n) => {
      if (at < 0) return;
      let end, ticks = null;
      if (mp4) {
        const moof = u32(s, at);
        if (at + moof + 8 > s.length) return;
        end = at + moof + u32(s, at + moof);
        const p = tagFind(s, TFDT, at, at + moof);
        if (p >= 0) ticks = s[p + 4] ? u32(s, p + 8) * 4294967296 + u32(s, p + 12) : u32(s, p + 8);
      } else {
        const [size, len] = vint(s, at + 4);
        end = at + 4 + len + size;
        const i = at + 4 + len;                                    // its first child: the cluster's time
        if (s[i] === 0xE7) { const [l, ll] = vint(s, i + 1); ticks = uint(s, i + 1 + ll, l); }
      }
      if (ticks === null || end > s.length || (n + 1 < starts.length && starts[n + 1] < end)) return;
      out.set(ticks, { t: ticks / t.scale + t.off, bytes: s.subarray(at, end) });
    });
    return [...out.values()].sort((a, b) => a.t - b.t);
  };
  // the unbroken copy of the playing song (it starts at songStart on the video's clock) from before `from` up to `to`
  const mixRun = (songStart, from, to, songEnd) => {
    for (let k = mixTracks.length - 1; k >= 0; k--) {
      const t = mixTracks[k];
      // only this song's: songs picked by hand all start at 0, so the time alone says nothing
      if (t.id !== mixSongId() || Math.abs(t.off - songStart) > 2) continue;
      const all = mixPieces(t);
      let i = all.findLastIndex(p => p.t <= Math.max(from, songStart + 0.5));
      if (i < 0) continue;
      const run = [all[i]];
      while (all[i + 1] && all[i + 1].t - all[i].t < 15 && all[i + 1].t < to + 0.5) run.push(all[++i]);
      const step = run.length > 1 ? run[run.length - 1].t - run[run.length - 2].t : 10;
      const stop = run[run.length - 1].t + step;
      if (stop >= to - 1.5 && run[run.length - 1].t < songEnd + 0.5) return { init: t.init, run, start: run[0].t, length: stop - run[0].t };
      return null;                                                 // never an older copy instead
    }
    return null;
  };

  /* what it looks like: the progress runs out to the end and becomes a wave, and the ring glows */
  const MIX_PUSH_MS = 450;                               // the progress runs out to the end this fast
  let mixUi = null;                                      // { p: the progress shown (%), ... } while a crossfade runs
  const mixStyle = el('style', null, document.head);
  // on <html>: the progress line is not always inside the bar (the rail's tape has it)
  mixStyle.textContent = `
    /* the line becomes a wave (drawn on a canvas over it, mixDrawWave below) */
    html.am-mixing .am-track .am-fill { opacity: 0; }
    html.am-mixing .am-track::before { opacity: .35; }
    .am-mix-mark { position: absolute; right: 0; top: 3px; height: 3px; border-radius: 2px; pointer-events: none;
      background: linear-gradient(90deg, rgb(var(--am-next)), rgb(var(--am-next) / .35)); box-shadow: 0 0 7px rgb(var(--am-next) / .8); }
    .am-mix-mark::before { content: ""; position: absolute; left: -4px; top: -2.5px; width: 8px; height: 8px; border-radius: 50%;
      background: rgb(var(--am-next)); box-shadow: 0 0 8px 3px rgb(var(--am-next) / .75); }
    /* it comes in slowly from the right end; the clip leaves room around for the glow and the dot */
    .am-mix-mark { clip-path: inset(-14px -14px -14px -14px); animation: am-mix-mark-in 3s cubic-bezier(.35, 0, .25, 1) backwards; }
    @keyframes am-mix-mark-in { from { clip-path: inset(-14px -14px -14px 100%); opacity: .3; } }
    @media (prefers-reduced-motion: reduce) { .am-mix-mark { animation: none; } }
    html.am-mixing .am-mix-mark { display: none; }
    .am-mix-wave { position: absolute; left: 0; top: -3.5px; width: 100%; height: 16px; pointer-events: none; }
    html.am-mixing .am-ring-fg { opacity: 0; }
    html.am-mixing .am-rope .am-ring-fg { opacity: 1; stroke: rgb(var(--am-mix-c)); }
    /* the ring: a turning gradient cut to the outline (the mask leaves only the padding) */
    .am-mix-ring { display: none; position: absolute; inset: -4px; box-sizing: border-box; padding: 2.5px; pointer-events: none;
      background: conic-gradient(from var(--am-mix-a, 0deg), rgb(var(--am-mix-c)) 0 45%, rgb(var(--am-mix-l)) 75%, rgb(var(--am-mix-c)));
      -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor;
      mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0); }
    html.am-mixing .am-artbox .am-mix-ring { display: block; }
    html.am-mixing .am-artbox { filter: drop-shadow(0 0 7px rgb(var(--am-mix-c) / .9)); }
    html.am-mix-out .am-fill { transition: width calc(.5s * var(--am-k, 1)) cubic-bezier(.2, .8, .2, 1) !important; }
    html.am-mix-out .am-ring-fg { transition: stroke-dasharray calc(.5s * var(--am-k, 1)) ease, stroke .5s; }
  `;
  const mixRing = el('div', 'am-mix-ring');
  // the light takes the cover's color, and glides to the next song's when the cover changes
  const mixColors = new Map();                           // cover address -> [[r, g, b]], most first
  const mixTint = u => {
    const src = art.src;
    if (src && !mixColors.has(src)) {
      mixColors.set(src, null);
      if (mixColors.size > 20) mixColors.delete(mixColors.keys().next().value);
      coverColors(src, c => { if (c && c[0]) mixColors.set(src, c); });
    }
    const found = mixColors.get(src), to = found ? found[0] : u.color || [250, 88, 106];
    u.color = u.color ? u.color.map((v, i) => v + (to[i] - v) * 0.06) : to;
    const root = document.documentElement.style;
    root.setProperty('--am-mix-c', u.color.map(Math.round).join(' '));
    root.setProperty('--am-mix-l', u.color.map(v => Math.round(v + (255 - v) * 0.7)).join(' '));
  };
  const MIX_WAVE_SPEED = 60;                             // px a second, the line's wave and the visualiser's colors
  // the progress as a wave running to the right. It swells as the crossfade starts and lies flat again as it ends
  const mixWave = el('canvas', 'am-mix-wave');
  const mixDrawWave = (u, now) => {
    if (mixWave.parentNode !== track) track.append(mixWave);
    const w = track.clientWidth, h = 16, dpr = devicePixelRatio || 1;
    if (!w) return;
    if (mixWave.width !== Math.round(w * dpr) || mixWave.height !== Math.round(h * dpr)) {
      mixWave.width = Math.round(w * dpr); mixWave.height = Math.round(h * dpr);
    }
    const g = mixWave.getContext('2d'), len = w * u.p / 100, color = `rgb(${u.color.map(Math.round).join(' ')})`;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const amp = 2.8 * Math.max(0, Math.min(1, (now - u.born) / 700, (u.endAt - now) / 700));
    const shift = motionOff ? 0 : (now - u.born) / 1000 * MIX_WAVE_SPEED;
    g.beginPath();
    for (let x = 1.5; x <= len - 1.5; x++) {
      // both ends stay put on the line; the wave swells between them
      const y = h / 2 + amp * Math.max(0, Math.min(1, (x - 1.5) / 20, (len - 1.5 - x) / 20)) * Math.sin((x - shift) / 26 * 2 * Math.PI);
      if (x === 1.5) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.lineWidth = 3; g.lineCap = g.lineJoin = 'round';
    g.strokeStyle = color; g.shadowColor = color; g.shadowBlur = 6 * dpr;
    g.stroke();
  };

  const mixFrame = () => {
    const u = mixUi;
    if (!u) return;
    u.raf = requestAnimationFrame(mixFrame);
    const now = performance.now();
    const x = Math.min(1, (now - u.t0) / MIX_PUSH_MS);
    u.p = u.p0 + (100 - u.p0) * (motionOff ? 1 : easeOut(x));
    if (seeking === null) fill.style.width = u.p + '%';
    if (formNow === 'rail') setProgress(u.p);
    mixTint(u);
    mixDrawWave(u, now);
    if (formNow === 'rail') {
      if (!mixRing.isConnected) artBox.append(mixRing);         // a layout change fills the box anew
      mixRing.style.borderRadius = (ringR() + 1.25) + 'px';
      mixRing.style.opacity = ring.style.opacity;                  // gone while the tape is out, like the ring
      if (!motionOff) mixRing.style.setProperty('--am-mix-a', ((now - u.born) * 0.14 % 360).toFixed(1) + 'deg');
    }
  };
  const mixUiStart = len => {
    mixUiEnd(true);
    const st = songTime(), p = st ? st.cur / st.dur * 100 : 0, now = performance.now();
    mixUi = { p, p0: p, t0: now, born: now, endAt: now + (mixLoad + len) * 1000, color: null };
    mixFrame();
    document.documentElement.classList.add('am-mixing');
  };
  // the next song has started: the real length of the fade is known now
  const mixUiFade = fade => {
    if (!mixUi) return;
    mixUi.endAt = performance.now() + fade * 1000;
  };
  const mixUiEnd = quiet => {
    if (!mixUi) return;
    cancelAnimationFrame(mixUi.raf);
    mixWave.remove();
    mixUi = null;
    const html = document.documentElement;
    html.classList.remove('am-mixing');
    if (quiet) return;
    html.classList.add('am-mix-out');                    // the progress springs back to the new song's place
    setTimeout(() => html.classList.remove('am-mix-out'), 700);
    const st = songTime();
    if (st && seeking === null) fill.style.width = st.cur / st.dur * 100 + '%';
    if (st && formNow === 'rail') setProgress(st.cur / st.dur * 100);
  };

  // on the progress line: where the next crossfade will start, glowing in the next song's cover color
  const mixMark = el('div', 'am-mix-mark');
  let mixNext = null, mixNextAt = 0;                     // peek.js nextSong(), read once a second (it scans the queue)
  const mixMarkTick = () => {
    const st = songTime(), v = video();
    // only once the crossfade is ready for this song: its ending decoded (mixTick) and the next song known
    const on = settings.automix && !mixUi && v && st && st.dur >= 45 && mixPlan?.id === mixSongId() && !mixPlan.loop && !mixAd() &&
      ytQueueModes()?.repeat !== 'ONE' &&
      !(settings.speed !== 100 && settings.keepPitch);
    if (on && performance.now() - mixNextAt > 1000) { mixNextAt = performance.now(); mixNext = nextSong(); }
    if (!on || !mixNext) { mixMark.remove(); return; }
    // the hand-over's moment (mixTick): a fade's length and the next song's start-up before the sound ends
    const songEnd = v.currentTime - st.cur + st.dur;
    const quiet = Math.max(0, songEnd - mixPlan.end);                        // silence at the end
    const at = st.dur - quiet - (settings.automixLen + Math.max(3, Math.min(8, mixLoad + 2))) * v.playbackRate;
    if (at <= 0) { mixMark.remove(); return; }
    const src = mixNext.img;
    if (src && !mixColors.has(src)) {
      mixColors.set(src, null);
      if (mixColors.size > 20) mixColors.delete(mixColors.keys().next().value);
      coverColors(src, c => { if (c && c[0]) mixColors.set(src, c); });
    }
    if (mixMark.parentNode !== track) track.insertBefore(mixMark, fill);       // under the progress: it passes over
    mixMark.style.left = (at / st.dur * 100).toFixed(2) + '%';
    mixMark.style.setProperty('--am-next', (mixColors.get(src)?.[0] || [255, 255, 255]).map(Math.round).join(' '));
  };
  const mixMarkTimer = setInterval(mixMarkTick, 250);

  /* playing the copy */
  // Where in the copy the player is right now, found by ear: the last moment of its sound (both are in the same audio
  // graph) is looked for in the copy around where the clock says it is. The clock alone is off by enough to hear a
  // beat twice. Returns the position (s) of the newest sample heard and the context's time then, or null
  const mixHeard = (buffer, guess) => {
    const n = nodes.match.fftSize, now = new Float32Array(n), data = buffer.getChannelData(0), rate = buffer.sampleRate;
    const time = nodes.match.context.currentTime;
    nodes.match.getFloatTimeDomainData(now);
    const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : data;    // the analyser hears both, averaged
    const at = i => (data[i] + right[i]) / 2;
    const score = (end, step) => {
      let dot = 0, a = 0, b = 0;
      for (let i = 0; i < n; i += step) { const x = now[i], y = at(end - n + i); dot += x * y; a += x * x; b += y * y; }
      return a > 1e-4 && b > 0 ? dot / Math.sqrt(a * b) : 0;
    };
    const mid = Math.round(guess * rate), lo = Math.max(n, mid - rate * 0.6 | 0), hi = Math.min(data.length, mid + rate * 0.6 | 0);
    // a loop repeats itself sample for sample: of equally good places, the one nearest the clock wins
    const near = end => 0.05 * Math.abs(end - mid) / (rate * 0.6);
    let best = -1, found = -1;
    for (let end = lo; end < hi; end += 2) { const s = score(end, 7) - near(end); if (s > best) { best = s; found = end; } }
    if (found < 0) return null;
    let match = 0;
    for (let end = Math.max(lo, found - 8), top = Math.min(hi, found + 8), fine = -1; end <= top; end++) {
      const raw = score(end, 1), s = raw - near(end);
      if (s > fine) { fine = s; match = raw; found = end; }
    }
    return match > 0.6 ? { at: found / rate, time, score: match } : null;
  };

  const mixContext = () => {
    if (actx && actx.state === 'running') return actx;             // audio.js: the old song goes through the same effects
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return null;
    mixCtx ||= new AudioContext({ latencyHint: 'playback' });
    if (mixCtx.state !== 'running') { mixCtx.resume().catch(() => {}); return null; }
    return mixCtx;
  };
  // ready before it is needed: a new context takes a moment to start, and needs a click or a key first
  const mixWake = () => { if (settings.automix) mixContext(); };
  for (const t of ['pointerdown', 'keydown']) addEventListener(t, mixWake, { capture: true, passive: true });

  const mixDecode = async got => {
    const ctx = mixContext();
    if (!ctx) return null;
    const buffer = await ctx.decodeAudioData(joinBytes([got.init, ...got.run.map(p => p.bytes)]).buffer);
    const pad = buffer.duration - got.length;                      // some decoders count the time before the first piece
    return { ctx, buffer, start: got.start - (pad > 1 ? pad : 0) };
  };
  // where the sound really ends, and whether the recording fades itself out
  const mixEnding = ({ buffer, start }) => {
    const rate = buffer.sampleRate, n = Math.round(rate / 10), data = buffer.getChannelData(0), levels = [];
    for (let i = 0; i + n <= data.length; i += n) {
      let sum = 0;
      for (let k = i; k < i + n; k += 4) sum += data[k] * data[k];
      levels.push(Math.sqrt(sum / (n / 4)));
    }
    const loud = [...levels].sort((a, b) => a - b)[Math.floor(levels.length * 0.8)] || 0;
    let last = levels.length - 1;
    while (last > 0 && levels[last] < loud * 0.05) last--;
    const tailLevels = levels.slice(Math.max(0, last - 39), last + 1);
    const mean = tailLevels.reduce((a, b) => a + b, 0) / (tailLevels.length || 1);
    return { end: start + (last + 1) / 10, fades: mean < loud * 0.45 };
  };

  const mixSongId = () => { try { return ytPlayer().getVideoData().video_id; } catch { return ''; } };
  const mixAd = () => !!document.querySelector('#movie_player.ad-showing');
  const mixPressNext = () => {
    const b = yt('Next');
    if (!b) return key('N', true);
    mixOwnClick = true;
    try { b.click(); } finally { mixOwnClick = false; }
  };

  // hand the playing song over: our copy takes its place, YTM skips, then the two cross over
  // jump: { to, until }: not the next song but a place in this one (s); the copy is heard up to `until` (video's clock)
  const mixHandOff = (copy, { len, fades, jump }) => {
    const v = video(), { ctx, buffer } = copy;
    const shared = ctx === actx && soundSrc && !soundBroken;
    let guess = v.currentTime - copy.start;
    const heard = shared && v.playbackRate === 1 ? mixHeard(buffer, guess) : null;
    if (heard) {
      console.log(`[am-bar] crossfade: aligned by ear, ${Math.round((heard.at - guess) * 1000)} ms from the clock (match ${heard.score.toFixed(2)})`);
      guess = heard.at;
    } else if (!shared) guess += ctx.outputLatency || 0;           // our output is later than the player's own
    const at = ctx.currentTime + 0.05;
    const from = heard ? heard.at + (at - heard.time) * v.playbackRate : guess + 0.05 * v.playbackRate;
    if (from < 0 || from > buffer.duration - 1) return false;
    const prop = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'volume');
    let wanted = prop.get.call(v), mix = 1;
    const level = wanted;
    const apply = () => prop.set.call(v, Math.min(1, Math.max(0, wanted * mix)));
    // YTM sets the volume per song (and the user can move it): keep its value and scale it
    Object.defineProperty(v, 'volume', { configurable: true, get: () => wanted, set: x => { wanted = x; apply(); } });

    const deck = ctx.createBufferSource(), low = ctx.createBiquadFilter(), gain = ctx.createGain(), out = ctx.createGain();   // out: to stop early
    deck.buffer = buffer;
    deck.playbackRate.value = v.playbackRate;
    low.type = 'highpass'; low.frequency.value = 10; low.Q.value = 0.5;
    deck.connect(low).connect(gain).connect(out).connect(shared ? nodes.in : ctx.destination);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + 0.06);
    deck.start(at, from);
    const deckEnds = at + (Math.min(buffer.duration, jump ? jump.until - copy.start : Infinity) - from) / v.playbackRate;

    const oldId = mixSongId(), t0 = performance.now();
    let skipped = 0, faded = 0, fade = 0, newId = '', lastCur = 0, timer = 0;
    const finish = why => {
      clearInterval(timer);
      mix = 1;
      delete v.volume;
      prop.set.call(v, wanted);
      const t = ctx.currentTime;
      out.gain.setTargetAtTime(0, t, 0.03);
      deck.stop(t + 0.2);
      mixing = null;
      mixUiEnd();
      mixTold = mixSongId();
      console.log('[am-bar] crossfade:', why);
      if (why === 'the next song did not start') toast('No crossfade: ' + why);
    };
    mixing = { stop: () => finish('stopped') };
    if (!jump) mixUiStart(Math.min(len, deckEnds - at));
    timer = setInterval(() => {
      const now = performance.now();
      if (!skipped) {
        mix = Math.max(0, 1 - (now - t0 - 50) / 60);               // the two copies of the old song cross over in 60 ms
        apply();
        if (now - t0 >= 120) {
          // YTM may have moved on by itself in these 120 ms: pressing next then would skip a song
          if (mixSongId() !== oldId || v.ended) return finish('the song changed by itself');
          skipped = now;
          if (jump) seekSong(jump.to); else mixPressNext();
        }
        return;
      }
      const cur = songTime()?.cur ?? 0;
      if (!faded) {
        mix = 0;
        apply();
        if (mixAd()) return finish('an ad came');
        const there = jump ? !v.seeking && cur > jump.to + 0.02 && cur < jump.to + 6 : mixSongId() !== oldId && cur > 0.02 && cur < 6;
        if (there && !v.paused && v.readyState >= 3) {
          faded = now;
          newId = mixSongId();
          const load = (now - skipped) / 1000;
          if (jump) mixSeek = load; else mixLoad = load;
          const t = ctx.currentTime;
          fade = Math.max(1, Math.min(len, deckEnds - t));
          mixUiFade(fade);
          // a recording that fades out by itself is left to do so; else equal power, and its bass goes first
          if (!fades) {
            gain.gain.cancelScheduledValues(t);
            gain.gain.setValueCurveAtTime(Float32Array.from({ length: 64 }, (_, i) => level * Math.cos(i / 63 * Math.PI / 2)), t + 0.01, fade);
            low.frequency.setValueAtTime(20, t);
            low.frequency.exponentialRampToValueAtTime(400, t + fade * 0.6);
          }
          console.log(`[am-bar] crossfade: ${jump ? 'back in the loop' : 'next song'} after ${load.toFixed(2)} s, ${fade.toFixed(1)} s${fades ? ', the old one fades itself' : ''}`);
        } else if (now - skipped > 12000 || ctx.currentTime > deckEnds + 4) finish(jump ? 'the loop did not go back' : 'the next song did not start');
        lastCur = cur;
        return;
      }
      if (v.paused) return finish('paused');
      if (mixSongId() !== newId) return finish('another song');
      if (Math.abs(cur - lastCur) > 2) return finish('seeked');
      lastCur = cur;
      const x = Math.min(1, (now - faded) / 1000 / fade);
      mix = Math.sin(x * Math.PI / 2);
      apply();
      if (x === 1) finish('done');
    }, 20);
    return true;
  };

  // why a transition can't start now, or null
  const mixBlock = loop => {
    const v = video();
    if (!v || !songTime()) return 'nothing is playing';
    if (v.paused) return 'paused';
    if (v.muted || !v.volume) return 'muted';
    if (mixAd()) return 'an ad is playing';
    if (settings.speed !== 100 && settings.keepPitch) return 'the speed is not 1× (or turn off Keep pitch)';
    if (!loop && ytQueueModes()?.repeat === 'ONE') return 'repeat one is on';
    return null;
  };
  // may one start? The song's time and where it starts on the video's clock
  const mixReady = loop => {
    if (!settings.automix || mixing || mixBusy || mixBlock(loop)) return null;
    const v = video(), st = songTime();
    return { v, st, songStart: v.currentTime - st.cur, id: mixSongId() };
  };
  // why there is no copy to play
  const mixNoCopy = () => !mixTracks.length ? 'no song was copied yet (it starts with the next one that loads)'
    : 'this song\'s audio was not copied completely';
  let mixError = '', mixTold = '';
  // said once a song, so a missing crossfade is never a mystery
  const mixSay = why => {
    console.log('[am-bar] crossfade skipped:', why);
    toast('No crossfade: ' + why);
  };

  const MIX_SETTLE_MS = 2500, MIX_MIN_LEFT = 4;         // after a jump; a song this close to its end changes by itself
  let mixJumpAt = 0, mixLastId = '';
  const mixJumped = () => { mixJumpAt = performance.now(); };
  document.addEventListener('seeking', mixJumped, true);
  // the user takes the progress line: whatever is crossing over stops at once
  const mixOnSeek = e => { if (e.target instanceof Element && e.target.closest('.am-track, #progress-bar')) { mixJumped(); mixing?.stop(); } };
  addEventListener('pointerdown', mixOnSeek, true);

  // an album played from its page: its songs often run into each other. After the last one YTM goes on with other songs,
  // from another list
  const mixInAlbum = () => {
    if (settings.automixAlbum) return false;
    const items = queueItems(), i = queueAt(items), list = n => n?.data.navigationEndpoint?.watchEndpoint?.playlistId || '';
    return i >= 0 && /^OLAK5uy_/.test(list(items[i])) && (i + 1 >= items.length || list(items[i + 1]) === list(items[i]));
  };
  // a loop on the progress line (plugins.js: makeRange): the song goes back before it ends, or from its end to its start, so
  // the next one must not come in. Next still crossfades
  const mixLoop = () => [...apiRanges].find(r => r.loop);
  const MIX_LOOP_MIN = 6;                                // s: a shorter part just jumps back
  // the jump back as a crossfade: the same hand-over, to the start of the loop
  const mixLoopTick = async r => {
    const ok = !r.held && mixReady(true);
    if (!ok) return;
    const [a, b] = r.loop, { v, st, songStart, id } = ok, rate = v.playbackRate;
    const last = a > b && st.cur >= a - 0.5;             // A after B, in the last part of the song: on to its start
    const end = last ? st.dur : Math.min(b, st.dur), to = last ? 0 : a, size = last ? end - a : a > b ? b : end - a;
    if (size < MIX_LOOP_MIN || st.cur > end) return;
    const len = Math.min(settings.automixLen, size / 3), margin = Math.max(0.4, Math.min(2, mixSeek + 0.3));
    if (end - st.cur > MIX_LOOKAHEAD) return;
    const key = [id, end.toFixed(1), to.toFixed(1)].join();
    if (mixPlan?.loop !== key || Math.abs(mixPlan.songStart - songStart) > 2) {
      if ((end - st.cur) / rate < len + margin + 0.5 || performance.now() - mixTried < 1000) return;
      mixTried = performance.now();
      const got = mixRun(songStart, songStart + Math.max(0, end - 20), songStart + end, songStart + st.dur);
      if (!got) return;
      mixBusy = true;
      try {
        const copy = await mixDecode(got);
        if (copy) mixPlan = { id, loop: key, songStart, copy, ...(last ? mixEnding(copy) : { end: songStart + end, fades: false }) };
      } catch (e) { console.warn('[am-bar] crossfade: decode', e); }
      mixBusy = false;
      return;
    }
    const sound = (mixPlan.end - v.currentTime) / rate;
    if (v.seeking || v.readyState < 3 || sound > len + margin || sound < 1.5) return;
    mixHandOff(mixPlan.copy, { len, fades: mixPlan.fades, jump: { to, until: mixPlan.end } });       // the plan is kept for the next round
  };
  let mixAlbum = false, mixAlbumAt = 0;
  const mixTick = async () => {
    if (mixSongId() !== mixLastId) { mixLastId = mixSongId(); mixJumped(); }
    const loop = mixLoop();
    if (loop) { if (settings.automixLoop) await mixLoopTick(loop); else mixPlan = null; return; }
    if (mixPlan?.loop) mixPlan = null;
    // the song is about to end and nothing is ready: say why
    const now = songTime(), v0 = video();
    if (settings.automix && !mixing && !mixBusy && v0 && !v0.paused && now && now.dur >= 45 && now.dur - now.cur < 3 &&
        performance.now() - mixJumpAt > 5000 &&
        mixTold !== mixSongId() && !mixInAlbum()) {
      mixTold = mixSongId();
      mixSay(mixBlock() || (!mixContext() ? 'click the page once so sound can start' : mixError || mixNoCopy()));
    }
    const r = mixReady();
    if (!r || r.st.dur < 45) return;
    const { v, st, songStart, id } = r, left = st.dur - st.cur;
    if (left > MIX_LOOKAHEAD) { mixPlan = null; return; }
    if (performance.now() - mixAlbumAt > 1000) { mixAlbumAt = performance.now(); mixAlbum = mixInAlbum(); }       // it scans the queue
    if (mixAlbum) { mixPlan = null; return; }
    if (mixPlan?.id !== id || Math.abs(mixPlan.songStart - songStart) > 2) {
      if (left < 4 || performance.now() - mixTried < 1000) return;
      mixTried = performance.now();
      const got = mixRun(songStart, songStart + st.dur - 30, songStart + st.dur, songStart + st.dur);
      if (!got) return;
      mixBusy = true;
      try {
        const copy = await mixDecode(got);
        if (copy) mixPlan = { id, songStart, copy, ...mixEnding(copy) };
        mixError = '';
      } catch (e) { mixError = 'the audio could not be decoded'; console.warn('[am-bar] crossfade: decode', e); }
      mixBusy = false;
      return;
    }
    const sound = (mixPlan.end - v.currentTime) / v.playbackRate;       // until the old song's sound is over
    if (v.seeking || v.readyState < 3 || performance.now() - mixJumpAt < MIX_SETTLE_MS || left < MIX_MIN_LEFT) return;
    const margin = Math.max(3, Math.min(8, mixLoad + 2));               // time for the next song to start
    if (sound > settings.automixLen + margin || sound < 2.5) return;
    const plan = mixPlan;
    mixPlan = null;
    mixHandOff(plan.copy, { len: settings.automixLen, fades: plan.fades });
  };
  const mixTimer = setInterval(mixTick, 100);

  // the user presses next (YTM's button, or ours, which clicks it): a short crossfade. Held back until the copy of the
  // song is decoded, then pressed again
  const mixOnClick = e => {
    if (mixOwnClick || !(e.target instanceof Element) || !e.target.closest('.next-button')) return;
    if (mixing) { mixing.stop(); return; }
    if (!settings.automix || mixBusy || mixInAlbum()) return;
    const r = mixReady();
    if (!r) return mixSay(mixBlock() || 'still busy');
    if (!mixContext()) return mixSay('click the page once so sound can start');
    const len = Math.min(MIX_SKIP_S, settings.automixLen), end = r.songStart + r.st.dur;
    const to = Math.min(end, r.v.currentTime + len + 6);
    const got = to - r.v.currentTime > 3 && mixRun(r.songStart, r.v.currentTime - 1, to, end);
    if (!got) return mixSay(mixNoCopy());
    e.preventDefault();
    e.stopImmediatePropagation();
    mixBusy = true;
    mixDecode(got)
      .then(copy => { if (!copy || mixSongId() !== r.id || !mixHandOff(copy, { len, fades: false })) mixPressNext(); })
      .catch(err => { console.warn('[am-bar] crossfade: decode', err); mixPressNext(); })
      .finally(() => { mixBusy = false; });
  };
  addEventListener('click', mixOnClick, true);

  window.amMix = () => console.log('[am-bar] crossfade:', {
    on: !!settings.automix, blocked: mixBlock(), copied: mixTracks.map(t => ({ kind: t.kind, from: +t.off.toFixed(1), MB: +(t.size / 1e6).toFixed(1) })),
    endingReady: mixPlan ? { soundEndsIn: +(mixPlan.end - video().currentTime).toFixed(1), fadesItself: mixPlan.fades } : null,
    lastLoad: +mixLoad.toFixed(2),
  });
  const mixOff = () => {                                 // amOff()
    clearInterval(mixTimer);
    mixing?.stop();
    mixStyle.remove();
    clearInterval(mixMarkTimer);
    mixMark.remove();
    document.removeEventListener('seeking', mixJumped, true);
    removeEventListener('pointerdown', mixOnSeek, true);
    mixRing.remove();
    removeEventListener('click', mixOnClick, true);
    for (const t of ['pointerdown', 'keydown']) removeEventListener(t, mixWake, { capture: true });
    if (mixRealAppend) SourceBuffer.prototype.appendBuffer = mixRealAppend;
    mixTracks.length = 0;
  };

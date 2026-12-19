  /* ---------- visualiser: the music as bars growing out of the player bar ---------- */
  // Reads the sound after the equalizer and spatial sound (audio.js; turning this on connects the audio the same way).
  // One canvas just behind the bar's edge that faces the page: up from a bar at the bottom or from a card in the sidebar,
  // down from a bar at the top, sideways from a rail. It draws only while there is something to show: a playing song,
  // the bar visible, the tab in front, animations on.
  // Its look is on the Look page (settings-panel.js: visStyle, visColor, visCustom, visGradN, visG0-7, visArtN, visGradDir,
  // visFlow, visBars, visWidth, visMirror, visGlow, visSmooth, visShape, visPeaks, visGravity, visFps, visPin,
  // visHeight, visOpacity). Everything is drawn as if the bars grew up from a bar at the bottom; a transform turns that
  // to the real side.
  const VIS_MAX = 400, VIS_INSET = 18;
  // Matrix: half-width katakana, digits and a few signs, as in the film
  const VIS_GLYPHS = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789Z:.=*+-<>¦';
  let visGrid = null;                                                      // the glyph in each cell, changing a few at a time
  const visCanvas = el('canvas', 'am-vis');
  // Glass: a layer with the bar's own tint and blur (backdrop-filter), cut to the shapes each frame (clip-path); the
  // canvas draws only their light rims on top. Matrix has no shapes to cut: its glyphs stay plain
  const visGlass = el('div', 'am-vis-glass');
  const visLevels = new Float32Array(VIS_MAX);
  // Motion, from cava (github.com/karlstav/cava, cavacore.c): bands spaced by pitch, 50 Hz - 10 kHz; each band the
  //  average magnitude times its top frequency^0.85; then gravity falloff (out = peak * (1 - fall^2 * g), fall += 0.028
  //  a frame, g = (66 / fps)^2.5 * 2 / noise reduction), the integral (out = mem * nr / (66 / fps)^0.1 + out) and auto
  //  sensitivity (x (1 - 0.02 * 66 / fps) on overshoot, x (1 + 0.001 * 66 / fps) else, x 1.1 more until the first).
  //  cava's constants are taken at 60 fps, and each step is scaled to the frame's real length (f), so it moves the same
  //  at 30, 60 or 240 frames a second.
  // Shape (visShape, from cava's monstercat_filter): 1 Monstercat, each bar lifts the ones beside it to at least its
  //  height / 1.5^distance; 2 Waves, each bar / 1.25, then lifts the ones beside it to its height - distance^2 (px).
  // Peaks (visPeaks, from audioMotion-analyzer): held 500 ms, then 1 Fall (free fall, gravity visGravity thousand
  //  px/s^2 on a 1080 px analyser, so scaled to the visualiser's height) or 2 Fade (gone over 750 ms). Worked out from
  //  the time since the last frame, so they move the same at any frame rate. 3 Bounce (r1ytm's): the peak is a ball
  //  thrown up by its bar, falling with the same gravity and bouncing off the bar.
  const visOut = new Float32Array(VIS_MAX), visHold = new Float32Array(VIS_MAX), visPk = new Float32Array(VIS_MAX);
  const visPkV = new Float32Array(VIS_MAX), visPkA = new Float32Array(VIS_MAX), visPrevO = new Float32Array(VIS_MAX), visEq = new Float32Array(VIS_MAX);
  const cava = { peak: new Float32Array(VIS_MAX), fall: new Float32Array(VIS_MAX), mem: new Float32Array(VIS_MAX),
    prev: new Float32Array(VIS_MAX), sens: 1, init: true };
  const VIS_LO = 50, VIS_HI = 10000, VIS_FFT = 4096;                      // cava's cut-offs; 4096 for the bass
  let visF = null, visCtx = null;
  let visRaf = 0, visAt = 0, visLast = 0, visEdges = null, visEdgesFor = '', visBox = null, visBoxAt = 0;
  let visArtSrc = '', visArt = null;                                       // the cover's main colors, most first: [[r, g, b]], or null
  // gradients (Rainbow, Gradient, Album with more than one color): the colors go round a loop; visPhase is how far
  // the flow has moved them (0-1). A still one is made once and kept (visGradKey)
  let visPhase = 0, visGradKey = '', visGradFill = null;
  // Flow: Wave (visFlowMode 1): a sudden jump of a bar sends a ripple of color out from where it is (along the bar), or
  // up from the base (Vertical). Cheap: nothing is drawn for it; the ripples only move the gradient's color stops,
  // which a moving gradient makes again each frame anyway. At most VIS_WAVES at a time (the oldest gives way), each
  // a place (0-1 along the gradient), an age (s) and a strength (part of the loop the colors move by)
  const VIS_WAVES = 8, visWx = new Float32Array(VIS_WAVES), visWt = new Float32Array(VIS_WAVES).fill(9), visWa = new Float32Array(VIS_WAVES);
  const visWPrev = new Float32Array(VIS_MAX);
  let visWNext = 0, visWGap = 0;
  const VIS_W_SPEED = 0.7, VIS_W_LIFE = 0.9, VIS_W_WIDTH = 0.07;   // part of the length a second, s, part of the length
  const visWaving = () => settings.visFlowMode === 1 && visWt.some(t => t < VIS_W_LIFE * 4);
  // how far the ripples move the colors at x (0-1 along the gradient)
  const visWaveAt = x => {
    let o = 0;
    for (let w = 0; w < VIS_WAVES; w++) {
      const t = visWt[w];
      if (t >= VIS_W_LIFE * 4) continue;
      const d = (Math.abs(x - visWx[w]) - t * VIS_W_SPEED) / VIS_W_WIDTH;
      if (d > -3 && d < 3) o += visWa[w] * Math.exp(-d * d - t / VIS_W_LIFE);
    }
    return o;
  };
  const visGradOn = () => !!settings.visualiser &&
    (settings.visColor === 2 || settings.visColor === 6 || (settings.visColor === 1 && settings.visArtN > 1));
  const visHex = n => [n >> 16 & 255, n >> 8 & 255, n & 255];
  // the gradient's colors ('rainbow', or [[r, g, b]]), or null for one plain color
  const VIS_BLEND_MS = 2500;
  let visBlend = null;                                   // { from, to: two colors each, t0, ms } while they blend
  const visTwo = c => [c[0], c[1] || c[0].map(v => v + (255 - v) * 0.5 | 0)];
  // one loop of four colors: the new pair comes in first, then the old pair gives way to it
  const visBlendPalette = () => {
    if (!visBlend) return null;
    const { from, to, t0, ms } = visBlend, k = (performance.now() - t0) / ms;
    if (k >= 1 || settings.visColor !== 1 || !settings.visBlend) { visBlend = null; visGradKey = ''; return null; }
    const lerp = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u | 0), inK = Math.min(1, k / 0.3), outK = Math.max(0, (k - 0.7) / 0.3);
    return [0, 1].map(i => lerp(from[i], to[i], outK)).concat([0, 1].map(i => lerp(from[i], to[i], inK)));
  };
  const visPalette = () => {
    const c = settings.visColor;
    const both = visBlendPalette();                      // two songs' colors, at a song change
    if (both) return both;
    if (c === 2) return 'rainbow';
    if (c === 6) return Array.from({ length: settings.visGradN || 3 }, (_, i) => visHex(settings['visG' + i] | 0));
    if (c === 1 && visArt && settings.visArtN > 1) return visArt.slice(0, settings.visArtN);
    return null;
  };
  // the color at t around the loop (it goes back to the first color, so a moving gradient has no seam)
  const visMix = (pal, t) => {
    t -= Math.floor(t);
    if (pal === 'rainbow') return `hsl(${(t * 360).toFixed(1)} 90% 65%)`;
    const x = t * pal.length, i = Math.floor(x) % pal.length, a = pal[i], b = pal[(i + 1) % pal.length], u = x - Math.floor(x);
    return `rgb(${a[0] + (b[0] - a[0]) * u | 0} ${a[1] + (b[1] - a[1]) * u | 0} ${a[2] + (b[2] - a[2]) * u | 0})`;
  };
  // how much of the loop shows across the bars: a still gradient runs first color to last (no way back), a moving one
  // the whole loop
  const visSpan = pal => +settings.visFlow || settings.visFlowMode === 1 || visBlend ? 1 : pal === 'rainbow' ? 300 / 360 : (pal.length - 1) / pal.length;
  // the fill from p0 (t = 0) to p1, in the space g draws in now; mirror: from the middle out to both ends
  const visGrad = (g, pal, p0, p1, mirror) => {
    const wave = visWaving(), gr = g.createLinearGradient(p0[0], p0[1], p1[0], p1[1]), span = visSpan(pal), S = wave ? 48 : 32;
    for (let s = 0; s <= S; s++) {
      const x = s / S;
      gr.addColorStop(x, visMix(pal, (mirror ? Math.abs(x - 0.5) * 2 : x) * span - visPhase - (wave ? visWaveAt(x) : 0)));
    }
    return gr;
  };

  const visStop = () => {
    if (visRaf) cancelAnimationFrame(visRaf);
    visRaf = 0;
    visLevels.fill(0);
    visBox = null;
    visLast = 0;
    visGradKey = '';
    visCanvas.remove();
    visGlass.remove();
    visGlass.amPath = '';
  };
  // a look setting changed: placed and measured again on the next frame
  const visRedo = () => { visBox = null; visEdgesFor = ''; visGradKey = ''; visLevels.fill(0); visPk.fill(0); visPkV.fill(0); visPrevO.fill(0); visWPrev.fill(0); visWt.fill(9); cava.mem.fill(0); cava.peak.fill(0); syncVis(); };
  const visShowable = () => !!settings.visualiser && !soundBroken && !reduceMotion.matches && !zenEl && !document.hidden &&
    (!settings.visPlayerOnly || document.documentElement.classList.contains('am-player-open')) &&
    !['am-hidden', 'am-autohid', 'am-idle'].some(c => bar.classList.contains(c));
  // Count is how many fit across a bar as wide as the screen: one slot's size, the same on every bar and in any window.
  // A shorter bar (Compact, a rail, a smaller window) shows fewer, not thinner. The screen, not the window: with the
  // window, resizing it changed the size of the bars and the top of Width
  const visSlot = () => Math.max(2, (Math.max(screen.width || 0, 320) - 2 * VIS_INSET) / Math.max(4, settings.visBars || 64));
  const visCount = len => Math.max(4, Math.min(VIS_MAX, Math.round(len / visSlot())));
  // the most Width can be at this Count: a whole slot (the bars touch)
  const visWidthMax = () => Math.max(2, Math.min(40, Math.floor(visSlot())));
  // the number of bands: half the bars from the middle (each band shows twice)
  const visBands = n => settings.visMirror ? Math.ceil(n / 2) : n;

  // which FFT bins each band covers: spaced by pitch, not by frequency
  const visBins = (n, rate, size, lo = VIS_LO, hi = VIS_HI) => {
    const out = [];
    for (let i = 0; i <= n; i++) out.push(Math.round(lo * Math.pow(hi / lo, i / n) / rate * size));
    for (let i = 1; i <= n; i++) out[i] = Math.max(out[i], out[i - 1] + 1);     // at least one bin each
    return out;
  };

  // the cover's main colors, for Color: Album. Read from a small copy of the art (the art hosts allow it): its pixels
  // in 12 hue groups and one of grays, the most colorful counting most; the biggest groups, each made light enough to
  // see on a dark page. Only when the cover changes
  // the colors of the image at src, most first ([[r, g, b]]), or null when it can't be read (also used by automix.js)
  const coverColors = (src, done) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = c.height = 32;
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0, 32, 32);
        const d = g.getImageData(0, 0, 32, 32).data;
        const bk = Array.from({ length: 13 }, () => [0, 0, 0, 0]);
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], gr = d[i + 1], b = d[i + 2], mx = Math.max(r, gr, b), s = mx - Math.min(r, gr, b);
          let h = 12;
          if (s > 28) {
            h = mx === r ? (gr - b) / s : mx === gr ? 2 + (b - r) / s : 4 + (r - gr) / s;
            h = Math.floor(((h + 6) % 6) * 2) % 12;
          }
          const k = s * s + 1, o = bk[h];
          o[0] += r * k; o[1] += gr * k; o[2] += b * k; o[3] += k;
        }
        const total = bk.reduce((a, o) => a + o[3], 0);
        done(bk.filter(o => o[3] > total * 0.04).sort((a, b) => b[3] - a[3]).map(o => {
          const rgb = o.slice(0, 3).map(x => x / o[3]), lift = 220 / Math.max(1, ...rgb);
          return rgb.map(x => Math.min(255, x * lift) | 0);
        }));
      } catch { done(null); }
    };
    img.onerror = () => done(null);
    img.src = src;
  };
  const visArtColor = () => {
    const src = !bar.classList.contains('am-idle') && art.src;
    if (!src || src === visArtSrc) return;
    visArtSrc = src;
    coverColors(src, colors => {
      if (visArtSrc !== src) return;
      // Look > Blend visualiser colors: from the last cover's to this one's, over the crossfade when there is one
      if (settings.visBlend && visArt && colors && settings.visColor === 1) {
        const ms = mixUi ? Math.max(VIS_BLEND_MS, mixUi.endAt - performance.now()) : VIS_BLEND_MS;
        visBlend = { from: visTwo(visArt), to: visTwo(colors), t0: performance.now(), ms };
      }
      visArt = colors;
      visGradKey = '';
    });
  };

  // under the bar and everything that grows out of it (the rail's tape, the peek): one below the lowest of them
  const visUnder = () => {
    const zs = [bar, fly, peekEl].filter(n => n && n.isConnected).map(n => parseInt(getComputedStyle(n).zIndex, 10)).filter(Number.isFinite);
    return (zs.length ? Math.min(...zs) : 100000) - 1;
  };
  // the canvas along the bar's page-facing edge: { len, depth, dir, k }; dir = the way the bars grow
  const visPlace = () => {
    const r = bar.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    const upright = r.height > r.width * 1.5;                             // the rail
    const dir = upright ? (posNow === 'right' ? 'left' : 'right') : posNow === 'top' ? 'down' : 'up';
    const depth = Math.round((settings.visHeight || 80) * (parseFloat(getComputedStyle(bar).getPropertyValue('--am-size')) || 1));
    const len = Math.max(0, Math.round((upright ? r.height : r.width) - 2 * VIS_INSET));
    const w = upright ? depth : len, h = upright ? len : depth;
    const left = upright ? (dir === 'right' ? r.right : r.left - depth) : r.left + VIS_INSET;
    const top = upright ? r.top + VIS_INSET : (dir === 'down' ? r.bottom : r.top - depth);
    Object.assign(visCanvas.style, { left: Math.round(left) + 'px', top: Math.round(top) + 'px', width: w + 'px', height: h + 'px',
      zIndex: String(visUnder()) });
    Object.assign(visGlass.style, { left: visCanvas.style.left, top: visCanvas.style.top, width: w + 'px', height: h + 'px',
      zIndex: String(visUnder() - 1) });
    const k = Math.min(2, devicePixelRatio || 1);
    if (visCanvas.width !== Math.round(w * k) || visCanvas.height !== Math.round(h * k)) {
      visCanvas.width = Math.round(w * k); visCanvas.height = Math.round(h * k);
    }
    return { len, depth, dir, k };
  };
  // draw as "up from the bottom" (x along the bar, y down from the tips to the base at y = depth); this turns it
  const visTurn = (g, { len, depth, dir, k }) => {
    if (dir === 'up') g.setTransform(k, 0, 0, k, 0, 0);
    else if (dir === 'down') g.setTransform(k, 0, 0, -k, 0, depth * k);
    else if (dir === 'right') g.setTransform(0, -k, -k, 0, depth * k, len * k);    // low notes at the bottom
    else g.setTransform(0, -k, k, 0, 0, len * k);
  };

  const visFrame = now => {
    visRaf = 0;
    if (!visShowable() || !nodes || !soundSrc) { visStop(); return; }
    visRaf = requestAnimationFrame(visFrame);
    // Frame rate (visFps): 30 or 60 a second, or 0 = every frame the screen shows. The next frame is due one interval
    // after the last was due (not after it was drawn), so on a 144 Hz screen 60 stays 60 on average
    const iv = settings.visFps ? 1000 / settings.visFps : 0;
    if (iv && now - visAt < iv - 1.5) return;
    visAt = iv ? Math.max(visAt + iv, now - iv) : now;
    // the time since the last frame drawn, in 60ths of a second: the motion below is the same at any frame rate
    const f = Math.min(6, Math.max(0.05, (now - (visLast || now - 1000 / 60)) / (1000 / 60)));
    visLast = now;
    if (!visCanvas.isConnected) document.body.append(visCanvas);
    // placed and measured again 6 times a second (not every frame: at 240 a second that would be costly)
    if (!visBox || now - visBoxAt > 160) { visBoxAt = now; visBox = visPlace(); if (settings.visColor === 1) visArtColor(); }
    if (!visBox || !visBox.len) return;
    const an = nodes.vis, n = visCount(visBox.len), bands = visBands(n);
    if (an.fftSize !== VIS_FFT) an.fftSize = VIS_FFT;
    if (an.smoothingTimeConstant !== 0) an.smoothingTimeConstant = 0;  // cava smooths by itself
    const rate = actx.sampleRate, size = an.fftSize, bins = an.frequencyBinCount;
    if (!visF || visF.length !== bins) visF = new Float32Array(bins);
    const key = bands + '/' + size + '/' + rate;
    if (visEdgesFor !== key) {
      visEdgesFor = key;
      visEdges = visBins(bands, rate, size);
      for (let i = 0; i < bands; i++) visEq[i] = Math.pow(visEdges[i + 1] * rate / size, 0.85);    // cava's eq
    }
    const v = video(), playing = !!v && !v.paused;
    if (playing) an.getFloatFrequencyData(visF); else visF.fill(-200);
    const nr = Math.max(0, Math.min(100, settings.visSmooth ?? 80)) / 100;    // Smoothing: cava's noise reduction
    let any = false;
    // cava's steps for one 60th of a second, scaled to this frame (f): gravity by the time fallen, the integral kept
    // by keep^f with the input scaled so the level it settles at is the same, auto sensitivity per 60th
    const fm = 66 / 60, grav = Math.pow(fm, 2.5) * 2 / Math.max(0.01, nr), a60 = nr / Math.pow(fm, 0.1);
    const keep = Math.pow(a60, f), gain = a60 < 1 ? (1 - keep) / (1 - a60) : f;
    let over = false, silent = true;
    for (let i = 0; i < bands; i++) {
      const b0 = visEdges[i], b1 = Math.max(b0, Math.min(bins - 1, visEdges[i + 1] - 1));
      let sum = 0;
      for (let b = b0; b <= b1; b++) { const x = visF[b]; if (x > -200) sum += Math.exp(x * 0.1151292546); }    // dB to magnitude
      let out = sum / (b1 - b0 + 1) * visEq[i];
      if (out > 1e-7) silent = false;
      out *= cava.sens;
      if (out < cava.prev[i] && nr > 0.1) {                               // gravity
        out = cava.peak[i] * (1 - cava.fall[i] * cava.fall[i] * grav);
        if (out < 0) out = 0;
        cava.fall[i] += 0.028 * f;
      } else { cava.peak[i] = out; cava.fall[i] = 0; }
      cava.prev[i] = out;
      out = cava.mem[i] * keep + out * gain;                              // integral
      cava.mem[i] = out;
      if (out > 1) { over = true; out = 1; }
      visLevels[i] = out;
      if (out > 0.01) any = true;
    }
    if (over) { cava.sens *= Math.pow(1 - 0.02 * fm, f); cava.init = false; }    // auto sensitivity
    else if (!silent) { cava.sens *= Math.pow(1 + 0.001 * fm, f); if (cava.init) cava.sens *= Math.pow(1 + 0.1 * fm, f); }
    // Shape: cava's monstercat filter or its waves, on a copy (the smoothing keeps its own values)
    const dpx = visBox.depth, shape = settings.visShape | 0;
    for (let i = 0; i < bands; i++) visOut[i] = visLevels[i] * dpx;
    if (shape === 2) {
      for (let z = 0; z < bands; z++) {
        visOut[z] /= 1.25;
        // each lift is d^2 px less: past sqrt(height) it is nothing, so it stops there
        const top = visOut[z], reach = Math.min(bands, Math.ceil(Math.sqrt(Math.max(0, top))));
        for (let d = 1; d < reach; d++) {
          const h = top - d * d;
          if (z - d >= 0 && visOut[z - d] < h) visOut[z - d] = h;
          if (z + d < bands && visOut[z + d] < h) visOut[z + d] = h;
        }
      }
    } else if (shape === 1) {
      for (let z = 0; z < bands; z++) {
        let p = 1;
        for (let d = 1; d < bands; d++) {
          p *= 1.5;
          const h = visOut[z] / p;
          if (h < 0.3) break;                                            // too small to see: the rest are smaller
          if (z - d >= 0 && visOut[z - d] < h) visOut[z - d] = h;
          if (z + d < bands && visOut[z + d] < h) visOut[z + d] = h;
        }
      }
    }
    for (let i = 0; i < bands; i++) visOut[i] = Math.min(1, visOut[i] / dpx);
    // Peaks: audioMotion's hold, then free fall or fade
    const peaks = settings.visPeaks | 0, dt = f / 60;
    if (peaks === 3) {
      // Bounce: each peak is a ball on its bar. A rising bar carries it up; when the bar slows, the ball flies on above
      // it, falls with gravity and bounces off the bar, a little less each time (visPkV: its speed up, heights/s).
      // The speed it takes from the bar is eased toward vMax: the biggest throw goes up to 0.35 of the height higher,
      // less near the top, so it stays inside
      const gH = (settings.visGravity || 3.8) * 1000 / 1080;
      for (let i = 0; i < bands; i++) {
        const o = visOut[i], bv = (o - visPrevO[i]) / Math.max(0.001, dt);
        const vMax = Math.sqrt(2 * gH * Math.max(0.04, Math.min(0.35, (1 - o) * 0.85)));
        visPrevO[i] = o;
        visPkV[i] -= gH * dt;
        visPk[i] += visPkV[i] * dt;
        if (visPk[i] > 1) { visPk[i] = 1; if (visPkV[i] > 0) visPkV[i] = 0; }
        if (visPk[i] <= o) {                                               // on the bar
          const hit = -visPkV[i];                                         // how fast it came down onto it
          visPk[i] = o;
          // pushed by the bar: it keeps the speed it has (gravity takes it away), the bar can only add to it
          const push = bv > 0 ? vMax * (1 - Math.exp(-bv / vMax)) : 0;
          visPkV[i] = Math.max(hit > 0.25 ? hit * 0.45 : 0, Math.min(vMax, Math.max(-hit, push)));    // or a bounce
        }
        visPkA[i] = 1;
        if (visPk[i] > 0.01) any = true;
      }
    } else if (peaks) {
      const gH = (settings.visGravity || 3.8) * 1000 / 1080;            // heights per second squared
      for (let i = 0; i < bands; i++) {
        if (visPk[i] > 0 && visPkA[i] > 0) {
          visHold[i] -= dt * 1000;
          if (visHold[i] < 0) {
            if (peaks === 2) visPkA[i] = Math.max(0, 1 + visHold[i] / 750);
            else { visPkV[i] += gH * dt; visPk[i] -= visPkV[i] * dt; }
            if (visPkA[i] <= 0 || visPk[i] <= 0) visPk[i] = 0;
          }
        }
        if (visOut[i] >= visPk[i]) { visPk[i] = visOut[i]; visHold[i] = 500; visPkV[i] = 0; visPkA[i] = 1; }
        if (visPk[i] > 0.01) any = true;
      }
    }
    const { len, depth, k } = visBox;
    const g = visCtx || (visCtx = visCanvas.getContext('2d'));
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, visCanvas.width, visCanvas.height);
    if (!any && !playing) { visStop(); return; }                          // paused and fallen: nothing left to draw
    visTurn(g, visBox);

    // the level of each slot along the bar: low to high, or from the middle out
    const half = (n - 1) / 2;
    const bandOf = j => settings.visMirror ? Math.min(bands - 1, Math.round(Math.abs(j - half) / half * (bands - 1))) : j;
    // Pin the ends (visPin): the outer bars eased down to the base (smoothstep over 5% of them, at least 2), so no end
    // stands tall at the edge; Line also starts and ends on the base
    const pinW = Math.max(2, n * 0.05);
    const pin = j => {
      if (!settings.visPin) return 1;
      const e = Math.min(1, (Math.min(j, n - 1 - j) + 0.5) / pinW);
      return e * e * (3 - 2 * e);
    };
    const level = j => visOut[bandOf(j)] * pin(j);
    // the peak marks, drawn last: a short line over each bar (a dot for Dots, a glyph's place for Matrix)
    const drawPeaks = (shapeAt) => {
      if (!peaks) return;
      const a0 = g.globalAlpha;
      g.shadowBlur = 0;
      for (let j = 0; j < n; j++) {
        const b = bandOf(j), pk = visPk[b] * pin(j);
        if (pk <= 0.01) continue;
        g.globalAlpha = a0 * (peaks === 2 ? visPkA[b] : 1);
        shapeAt(j, pk);
      }
      g.globalAlpha = a0;
    };
    const pal = visPalette(), flow = +settings.visFlow || 0, vert = settings.visGradDir === 1;
    // Flow speed 1: once round in 25 s. While two songs' colors blend it runs faster (in step with a crossfade's wave)
    const rush = visBlend && settings.visColor === 1 ? Math.max(flow * 0.1, MIX_WAVE_SPEED * 1.5 / Math.max(1, len)) : 0;
    if (pal && (flow || rush)) visPhase = (visPhase + (rush || flow * 0.04) * dt) % 1;
    const gEnds = vert ? [[0, depth], [0, 0]] : [[0, 0], [len, 0]], gMirror = !vert && !!settings.visMirror;
    if (pal && settings.visFlowMode === 1) {
      // Wave: the ripples age; a new one from the bar that jumped the most this frame, if it jumped fast enough (in
      // heights a second, so the same at any frame rate) and the last one is at least 90 ms old
      for (let w = 0; w < VIS_WAVES; w++) if (visWt[w] < 9) visWt[w] += dt;
      visWGap -= dt;
      let best = 0, at = -1;
      for (let i = 0; i < bands; i++) {
        const r = (visOut[i] - visWPrev[i]) / Math.max(0.001, dt);
        visWPrev[i] = visOut[i];
        if (r > best && visOut[i] > 0.2) { best = r; at = i; }
      }
      if (best > 2.5 && at >= 0 && visWGap <= 0) {
        visWGap = 0.09;
        const a = 0.06 + 0.22 * Math.min(1, (best - 2.5) / 8);
        // its place along the gradient: the bar's; from the middle, the bar on the right-hand side (the gradient
        // there is mirrored, so the ripple shows on both); Vertical: the base
        const x = vert ? 0 : gMirror ? 0.5 + 0.5 * (at + 0.5) / bands : (at + 0.5) / bands;
        visWx[visWNext] = x; visWt[visWNext] = 0; visWa[visWNext] = a;
        visWNext = (visWNext + 1) % VIS_WAVES;
        if (gMirror) { visWx[visWNext] = 1 - x; visWt[visWNext] = 0; visWa[visWNext] = a; visWNext = (visWNext + 1) % VIS_WAVES; }
      }
    }
    let color = settings.visColor === 1 && visArt ? `rgb(${visArt[0].join(' ')})` :
      settings.visColor === 4 ? '#' + (settings.visCustom | 0).toString(16).padStart(6, '0') : '#ffffff';
    let glowColor = color;
    if (pal) {
      // a still one is kept until something changes; a moving one is made again each frame (33 stops: cheap)
      const gk = flow || visBlend || visWaving() ? '' : [JSON.stringify(pal), len, depth, vert, gMirror].join('/');
      if (!gk || gk !== visGradKey || !visGradFill) { visGradFill = visGrad(g, pal, gEnds[0], gEnds[1], gMirror); visGradKey = gk; }
      color = visGradFill;
      glowColor = visMix(pal, visSpan(pal) / 2 - visPhase);
    }
    // Glass: the blurred layer is cut to the shapes (glassCut below); here a faint sheen, brighter at the tips, and rims
    const glass = settings.visColor === 5;
    const cut = glass && settings.visStyle !== 3;
    if (glass) {
      color = g.createLinearGradient(0, depth, 0, 0);
      color.addColorStop(0, 'rgba(255, 255, 255, 0.02)');
      color.addColorStop(1, 'rgba(255, 255, 255, 0.16)');
    }
    const rim = () => { if (!glass) return; g.shadowBlur = 0; g.strokeStyle = 'rgba(255, 255, 255, 0.45)'; g.lineWidth = 1; g.stroke(); };
    g.globalAlpha = glass ? 1 : (settings.visOpacity || 100) / 100;     // Glass: the bar's opacity, on the layer
    // the cut for the glass layer, in its own (page) pixels: the same shapes, turned to the bar's side
    const { dir } = visBox;
    const P = (x, y) => (dir === 'up' ? [x, y] : dir === 'down' ? [x, depth - y] : dir === 'right' ? [depth - y, len - x] : [y, len - x])
      .map(v => v.toFixed(1)).join(' ');
    let cutPath = '';
    g.fillStyle = g.strokeStyle = color;
    g.shadowBlur = settings.visGlow ? 10 * k : 0;
    g.shadowColor = glass ? 'rgba(255, 255, 255, .8)' : glowColor;
    const step = len / n, bw = Math.max(1, Math.min(settings.visWidth || 10, step));     // Width, at most a slot

    if (settings.visStyle === 3) {                                        // Matrix: columns of changing glyphs
      // drawn upright on every side: each glyph's place is turned, not the glyph
      const size = Math.max(7, Math.min(step * 0.95, bw + 4)), rows = Math.max(1, Math.floor(depth / size));
      if (!visGrid || visGrid.length !== n * rows) visGrid = Array.from({ length: n * rows }, () => Math.random() * VIS_GLYPHS.length | 0);
      for (let c = 0; c < visGrid.length * 0.04; c++) visGrid[Math.random() * visGrid.length | 0] = Math.random() * VIS_GLYPHS.length | 0;
      const { dir } = visBox;
      const at = (x, y) => dir === 'up' ? [x, y] : dir === 'down' ? [x, depth - y] : dir === 'right' ? [depth - y, len - x] : [y, len - x];
      const a0 = g.globalAlpha;
      g.setTransform(k, 0, 0, k, 0, 0);
      if (glass) color = 'rgba(255, 255, 255, 0.45)';
      else if (pal) color = visGrad(g, pal, at(...gEnds[0]), at(...gEnds[1]), gMirror);    // in page space here
      g.font = `600 ${size}px ui-monospace, "MS Gothic", "Noto Sans Mono CJK JP", monospace`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      for (let j = 0; j < n; j++) {
        const lit = Math.round(level(j) * rows);
        for (let m = 0; m < lit; m++) {
          const [cx, cy] = at(j * step + step / 2, depth - size / 2 - m * size);
          const head = m === lit - 1;
          g.globalAlpha = a0 * (head ? 1 : 0.3 + 0.6 * (m + 1) / lit);
          g.fillStyle = head ? '#ffffff' : color;
          g.fillText(VIS_GLYPHS[visGrid[j * rows + m]], cx, cy);
        }
      }
      g.globalAlpha = a0;
      g.fillStyle = '#ffffff';
      drawPeaks((j, pk) => {                                              // the peak: a white glyph left at its row
        const m = Math.min(rows - 1, Math.max(0, Math.round(pk * rows) - 1));
        if (m < Math.round(level(j) * rows)) return;
        const [cx, cy] = at(j * step + step / 2, depth - size / 2 - m * size);
        g.fillText(VIS_GLYPHS[visGrid[j * rows + m]], cx, cy);
      });
    } else if (settings.visStyle === 1) {                                        // Line: a smooth curve over the tops
      const pts = [];
      for (let j = 0; j < n; j++) pts.push([j * step + step / 2, depth - Math.max(1, level(j) * depth)]);
      // the two ends: on the base when pinned, else level with the first and last points
      pts.unshift([0, settings.visPin ? depth - 1 : pts[0][1]]);
      pts.push([len, settings.visPin ? depth - 1 : pts[n][1]]);
      const m = pts.length;
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      for (let j = 1; j < m - 1; j++) g.quadraticCurveTo(pts[j][0], pts[j][1], (pts[j][0] + pts[j + 1][0]) / 2, (pts[j][1] + pts[j + 1][1]) / 2);
      g.lineTo(pts[m - 1][0], pts[m - 1][1]);
      g.lineWidth = glass ? 1.5 : 2;
      g.lineJoin = g.lineCap = 'round';
      if (glass) g.strokeStyle = 'rgba(255, 255, 255, 0.7)';
      g.stroke();
      g.lineTo(len, depth);
      g.lineTo(0, depth);
      g.closePath();
      if (cut) {
        cutPath = `M${P(0, depth)}L${P(0, pts[0][1])}`;
        for (let j = 1; j < m - 1; j++) cutPath += `Q${P(pts[j][0], pts[j][1])} ${P((pts[j][0] + pts[j + 1][0]) / 2, (pts[j][1] + pts[j + 1][1]) / 2)}`;
        cutPath += `L${P(len, pts[m - 1][1])}L${P(len, depth)}Z`;
      }
      const la = g.globalAlpha;
      g.globalAlpha *= glass ? 1 : 0.3;
      g.shadowBlur = 0;
      g.fill();
      g.globalAlpha = la;
      if (glass) g.fillStyle = 'rgba(255, 255, 255, 0.7)';
      drawPeaks((j, pk) => { g.beginPath(); g.arc(j * step + step / 2, depth - pk * depth - 2, 1.3, 0, Math.PI * 2); g.fill(); });
    } else if (settings.visStyle === 2) {                                 // Dots: a column of dots for each slot
      const d = Math.max(2, Math.min(bw, step * 0.9)), gap = Math.max(1.5, d * 0.45);
      g.beginPath();
      for (let j = 0; j < n; j++) {
        const dots = Math.max(1, Math.round(level(j) * depth / (d + gap)));
        const x = j * step + step / 2;
        for (let m = 0; m < dots; m++) {
          const y = depth - d / 2 - m * (d + gap);
          g.moveTo(x + d / 2, y);
          g.arc(x, y, d / 2, 0, Math.PI * 2);
          if (cut) { const [cx, cy] = P(x, y).split(' ').map(Number), r = (d / 2).toFixed(1); cutPath += `M${(cx - d / 2).toFixed(1)} ${cy}a${r} ${r} 0 1 0 ${d.toFixed(1)} 0a${r} ${r} 0 1 0 ${(-d).toFixed(1)} 0Z`; }
        }
      }
      g.fill();
      rim();
      if (glass) g.fillStyle = 'rgba(255, 255, 255, 0.7)';
      drawPeaks((j, pk) => {                                              // the peak: one dot left on its row
        const m = Math.max(0, Math.round(pk * depth / (d + gap)) - 1);
        if (m < Math.max(1, Math.round(level(j) * depth / (d + gap)))) return;
        g.beginPath(); g.arc(j * step + step / 2, depth - d / 2 - m * (d + gap), d / 2, 0, Math.PI * 2); g.fill();
      });
    } else {                                                              // Bars
      g.beginPath();
      for (let j = 0; j < n; j++) {
        const h = Math.max(2, level(j) * depth), rad = bw / 2;
        g.roundRect(j * step + (step - bw) / 2, depth - h, bw, h, [rad, rad, 0, 0]);
        if (cut) {
          const x0 = j * step + (step - bw) / 2, x1 = x0 + bw, top = depth - h, q = Math.min(rad, h);
          cutPath += `M${P(x0, depth)}L${P(x0, top + q)}Q${P(x0, top)} ${P(x0 + q, top)}L${P(x1 - q, top)}Q${P(x1, top)} ${P(x1, top + q)}L${P(x1, depth)}Z`;
        }
      }
      g.fill();
      rim();
      if (glass) g.fillStyle = 'rgba(255, 255, 255, 0.7)';
      drawPeaks((j, pk) => {                                              // the peak: a short line over the bar
        const y = depth - pk * depth - 3;
        if (pk * depth < Math.max(2, level(j) * depth) + 1) return;
        g.fillRect(j * step + (step - bw) / 2, Math.max(0, y), bw, 2);
      });
    }
    if (cut) {
      if (!visGlass.isConnected) document.body.append(visGlass);
      const c = `path("${cutPath || 'M0 0'}")`;
      if (visGlass.amPath !== c) { visGlass.amPath = c; visGlass.style.clipPath = c; }
    } else if (visGlass.isConnected) { visGlass.remove(); visGlass.amPath = ''; }
  };
  // from syncSound (every tick) and when the setting changes
  const syncVis = () => {
    if (!settings.visualiser) { if (visRaf || visCanvas.isConnected) visStop(); return; }
    const v = video();
    if (!visRaf && visShowable() && soundSrc && v && !v.paused) visRaf = requestAnimationFrame(visFrame);
  };

  const visStyle = el('style', null, document.head);
  visStyle.textContent = `
    .am-vis { position: fixed; pointer-events: none; }
    .am-vis-glass { position: fixed; pointer-events: none; background: rgb(40 40 40 / var(--am-bar-a, .28));
      backdrop-filter: blur(var(--am-bar-blur, 28px)) saturate(200%); -webkit-backdrop-filter: blur(var(--am-bar-blur, 28px)) saturate(200%); }
  `;

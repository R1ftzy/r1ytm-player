  /* ---------- visualiser: the music as bars growing out of the player bar ---------- */
  // Reads the sound after the equalizer and spatial sound (audio.js; turning this on connects the audio the same way).
  // One canvas just behind the bar's edge that faces the page: up from a bar at the bottom or from a card in the sidebar,
  // down from a bar at the top, sideways from a rail. It draws only while there is something to show: a playing song,
  // the bar visible, the tab in front, animations on.
  // Its look is on the Look page (settings-panel.js: visStyle, visColor, visBars, visWidth, visMirror, visGlow, visSmooth,
  // visHeight, visOpacity, visCustom). Everything is drawn as if the bars grew up from a bar at the bottom; a transform turns that
  // to the real side.
  const VIS_MAX = 400, VIS_INSET = 18, VIS_LOW_HZ = 40, VIS_HIGH_HZ = 14000, VIS_FRAME_MS = 15;
  const VIS_COLORS = ['#ffffff', null, null, '#fa586a'];                  // Album, Rainbow and Custom are worked out
  // Matrix: half-width katakana, digits and a few signs, as in the film
  const VIS_GLYPHS = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789Z:.=*+-<>¦';
  let visGrid = null;                                                      // the glyph in each cell, changing a few at a time
  const visCanvas = el('canvas', 'am-vis');
  // Glass: a layer with the bar's own tint and blur (backdrop-filter), cut to the shapes each frame (clip-path); the
  // canvas draws only their light rims on top. Matrix has no shapes to cut: its glyphs stay plain
  const visGlass = el('div', 'am-vis-glass');
  const visLevels = new Float32Array(VIS_MAX);
  let visRaf = 0, visAt = 0, visData = null, visEdges = null, visEdgesFor = '', visBox = null, visFrames = 0;
  let visArtSrc = '', visArt = null;                                       // the cover's color: 'rgb(...)', or null

  const visStop = () => {
    if (visRaf) cancelAnimationFrame(visRaf);
    visRaf = 0;
    visLevels.fill(0);
    visBox = null;
    visCanvas.remove();
    visGlass.remove();
    visGlass.amPath = '';
  };
  // a look setting changed: placed and measured again on the next frame
  const visRedo = () => { visBox = null; visEdgesFor = ''; visLevels.fill(0); syncVis(); };
  const visShowable = () => !!settings.visualiser && !soundBroken && !reduceMotion.matches && !zenEl && !document.hidden &&
    (!settings.visPlayerOnly || document.documentElement.classList.contains('am-player-open')) &&
    !['am-hidden', 'am-autohid', 'am-idle'].some(c => bar.classList.contains(c));
  // Count is how many fit across a bar as wide as the window: one slot's size, the same on every bar. A shorter bar
  // (Compact, a rail) shows fewer, not thinner
  const visSlot = () => Math.max(2, (innerWidth - 2 * VIS_INSET) / Math.max(4, settings.visBars || 64));
  const visCount = len => Math.max(4, Math.min(VIS_MAX, Math.round(len / visSlot())));
  // the most Width can be at this Count: a whole slot (the bars touch)
  const visWidthMax = () => Math.max(2, Math.min(40, Math.floor(visSlot())));
  // the number of bands: half the bars from the middle (each band shows twice)
  const visBands = n => settings.visMirror ? Math.ceil(n / 2) : n;

  // which FFT bins each band covers: spaced by pitch, not by frequency
  const visBins = (n, rate, size) => {
    const out = [];
    for (let i = 0; i <= n; i++) out.push(Math.round(VIS_LOW_HZ * Math.pow(VIS_HIGH_HZ / VIS_LOW_HZ, i / n) / rate * size));
    for (let i = 1; i <= n; i++) out[i] = Math.max(out[i], out[i - 1] + 1);     // at least one bin each
    return out;
  };

  // the cover's main color, for Color: Album. Read from a small copy of the art (the art hosts allow it); the most
  // colorful pixels count most, then it is made light enough to see on a dark page
  const visArtColor = () => {
    const src = !bar.classList.contains('am-idle') && art.src;
    if (!src || src === visArtSrc) return;
    visArtSrc = src;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (visArtSrc !== src) return;
      try {
        const c = document.createElement('canvas');
        c.width = c.height = 24;
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0, 24, 24);
        const d = g.getImageData(0, 0, 24, 24).data;
        let r = 0, gr = 0, b = 0, w = 0;
        for (let i = 0; i < d.length; i += 4) {
          const s = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]);
          const k = s * s + 1;
          r += d[i] * k; gr += d[i + 1] * k; b += d[i + 2] * k; w += k;
        }
        r /= w; gr /= w; b /= w;
        const lift = 220 / Math.max(1, r, gr, b);
        visArt = `rgb(${Math.min(255, r * lift) | 0}, ${Math.min(255, gr * lift) | 0}, ${Math.min(255, b * lift) | 0})`;
      } catch { visArt = null; }
    };
    img.onerror = () => { if (visArtSrc === src) visArt = null; };
    img.src = src;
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
    const depth = Math.round((settings.visHeight || 46) * (parseFloat(getComputedStyle(bar).getPropertyValue('--am-size')) || 1));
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
    if (now - visAt < VIS_FRAME_MS) return;                               // about 60 a second on any screen
    visAt = now;
    if (!visCanvas.isConnected) document.body.append(visCanvas);
    if (!visBox || visFrames++ % 8 === 0) { visBox = visPlace(); if (settings.visColor === 1) visArtColor(); }
    if (!visBox || !visBox.len) return;
    const an = nodes.vis, n = visCount(visBox.len), bands = visBands(n);
    if (!visData || visData.length !== an.frequencyBinCount) visData = new Uint8Array(an.frequencyBinCount);
    if (visEdgesFor !== bands + '/' + an.fftSize) { visEdgesFor = bands + '/' + an.fftSize; visEdges = visBins(bands, actx.sampleRate, an.fftSize); }
    const v = video(), playing = !!v && !v.paused;
    if (playing) an.getByteFrequencyData(visData);
    // the sound reaches us at the player's volume: made up for, so quiet listening still moves the bars
    const boost = playing && v.volume > 0 ? Math.min(2.5, Math.pow(1 / v.volume, 0.25)) : 1;
    // Smoothing (0-100): how much each frame keeps of the last. 0: the bars follow every hit; 100: they glide
    const sm = Math.max(0, Math.min(100, settings.visSmooth ?? 50)) / 100;
    if (Math.abs(an.smoothingTimeConstant - (0.3 + 0.6 * sm)) > 0.001) an.smoothingTimeConstant = 0.3 + 0.6 * sm;
    const fall = 0.62 + 0.34 * sm, rise = 1 - 0.75 * sm;
    let any = false;
    for (let i = 0; i < bands; i++) {
      let peak = 0;
      if (playing) for (let b = visEdges[i]; b < visEdges[i + 1] && b < visData.length; b++) peak = Math.max(peak, visData[b]);
      const want = Math.min(1, Math.pow(peak / 255, 1.6) * boost * (1 + i / bands * 0.35));    // highs carry less energy
      visLevels[i] = want > visLevels[i] ? visLevels[i] + (want - visLevels[i]) * rise : visLevels[i] * fall;    // up fast, down slowly
      if (visLevels[i] > 0.01) any = true;
    }
    const { len, depth, k } = visBox;
    const g = visCanvas.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, visCanvas.width, visCanvas.height);
    if (!any && !playing) { visStop(); return; }                          // paused and fallen: nothing left to draw
    visTurn(g, visBox);

    // the level of each slot along the bar: low to high, or from the middle out
    const half = (n - 1) / 2;
    const level = j => visLevels[settings.visMirror ? Math.min(bands - 1, Math.round(Math.abs(j - half) / half * (bands - 1))) : j];
    let color = VIS_COLORS[settings.visColor] || (settings.visColor === 1 ? visArt : null) ||
      (settings.visColor === 4 ? '#' + (settings.visCustom | 0).toString(16).padStart(6, '0') : null) || '#ffffff';
    if (settings.visColor === 2) {
      color = g.createLinearGradient(0, 0, len, 0);
      for (let s = 0; s <= 6; s++) color.addColorStop(s / 6, `hsl(${(settings.visMirror ? Math.abs(s - 3) / 3 : s / 6) * 300} 90% 65%)`);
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
    g.shadowColor = typeof color === 'string' ? color : 'rgba(255, 255, 255, .8)';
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
      else if (typeof color !== 'string') {                               // Rainbow: along the bar, as the page sees it
        const up = dir === 'up' || dir === 'down';
        const gr = up ? g.createLinearGradient(0, 0, len, 0) : g.createLinearGradient(0, len, 0, 0);
        for (let s = 0; s <= 6; s++) gr.addColorStop(s / 6, `hsl(${(settings.visMirror ? Math.abs(s - 3) / 3 : s / 6) * 300} 90% 65%)`);
        color = gr;
      }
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
    } else if (settings.visStyle === 1) {                                        // Line: a smooth curve over the tops
      const pts = [];
      for (let j = 0; j < n; j++) pts.push([j * step + step / 2, depth - Math.max(1, level(j) * depth)]);
      g.beginPath();
      g.moveTo(0, pts[0][1]);
      for (let j = 0; j < n - 1; j++) g.quadraticCurveTo(pts[j][0], pts[j][1], (pts[j][0] + pts[j + 1][0]) / 2, (pts[j][1] + pts[j + 1][1]) / 2);
      g.lineTo(len, pts[n - 1][1]);
      g.lineWidth = glass ? 1.5 : 2;
      g.lineJoin = g.lineCap = 'round';
      if (glass) g.strokeStyle = 'rgba(255, 255, 255, 0.7)';
      g.stroke();
      g.lineTo(len, depth);
      g.lineTo(0, depth);
      g.closePath();
      if (cut) {
        cutPath = `M${P(0, depth)}L${P(0, pts[0][1])}`;
        for (let j = 0; j < n - 1; j++) cutPath += `Q${P(pts[j][0], pts[j][1])} ${P((pts[j][0] + pts[j + 1][0]) / 2, (pts[j][1] + pts[j + 1][1]) / 2)}`;
        cutPath += `L${P(len, pts[n - 1][1])}L${P(len, depth)}Z`;
      }
      g.globalAlpha *= glass ? 1 : 0.3;
      g.shadowBlur = 0;
      g.fill();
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

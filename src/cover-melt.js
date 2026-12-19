  /* ---------- the new cover ripples in like water (Look > Ripple covers between songs) ---------- */
  // On the bar and on the player page: when a cover's address changes with the song, a canvas is laid over it that shows
  // the old one, then drops land at a few points: the picture bends around each ring as it would under water, and the new
  // cover spreads out behind it. During a crossfade (automix.js) it takes as long as the crossfade. One WebGL context
  // draws every cover. It is used with "Water ripple" on; otherwise (the default), without WebGL, or for a picture it may
  // not read, soft circles open in the old one instead. Both draw on every frame the screen shows (240 a second on a
  // 240 Hz screen), so a frame does as little as it can. The cover on show is kept loaded, so the old one can be drawn
  // the moment the address changes.
  const MELT_MS = 3500;
  const melts = new Map();                               // img -> { c, a, b, tex, pts, at, ms, born }
  const meltHeld = {};                                   // 'bar' / 'page' -> { id, src, pic }: the cover on show there
  const meltLast = {};                                   // 'bar' / 'page' -> { title, at }: its last ripple
  let meltRaf = 0, meltPage = null, meltGl = null;       // meltGl: null not tried yet, false not to be had
  const meltStyle = el('style', null, document.head);
  meltStyle.textContent = '.am-melt { position: absolute; pointer-events: none; z-index: 2; margin: 0; }';
  const MELT_SHADER = `
    precision mediump float;
    uniform sampler2D a, b;
    uniform vec3 drop[4];
    uniform float y, side;
    void main() {
      vec2 uv = vec2(gl_FragCoord.x, side - gl_FragCoord.y) / side, bend = vec2(0.0);
      float edge = 10.0, light = 0.0, calm = 1.0 - smoothstep(0.75, 1.0, y);
      for (int i = 0; i < 4; i++) {
        float t = clamp((y - drop[i].z) / (1.0 - drop[i].z), 0.0, 1.0);
        if (t <= 0.0) continue;
        vec2 to = uv - drop[i].xy;
        float d = length(to), front = 1.15 * t * (1.4 - 0.4 * t), x = d - front;
        vec2 dir = to / max(d, 0.001);
        // a few rings around the front, dying out as they travel, more behind it than ahead
        float env = exp(-x * x * (x < 0.0 ? 28.0 : 220.0)) * (1.0 - 0.6 * t) * min(1.0, t * 6.0) * calm;
        float wave = sin(x * 42.0) * env, slope = cos(x * 42.0) * env;
        bend += dir * wave * 0.045;
        light += slope * dot(dir, vec2(-0.6, -0.8));
        // the drops' areas run into one another, as water does
        float s = d - front * 0.92 + 0.04, h = clamp(0.5 + 0.5 * (s - edge) / 0.18, 0.0, 1.0);
        edge = mix(s, edge, h) - 0.18 * h * (1.0 - h);
      }
      vec2 at = clamp(uv - bend, 0.0, 1.0);
      // a slow fade over the whole cover, which the water runs a little ahead of
      float m = mix(smoothstep(0.0, 1.0, y), smoothstep(0.22, -0.22, edge), 0.4 * (1.0 - smoothstep(0.6, 1.0, y)));
      vec3 col = mix(texture2D(a, at).rgb, texture2D(b, at).rgb, m);
      col += 0.16 * light + 0.22 * pow(max(light, 0.0), 3.0);
      gl_FragColor = vec4(col, 1.0);
    }`;
  const meltContext = () => {
    if (meltGl !== null) return meltGl;
    meltGl = false;
    const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl', { antialias: false });
    if (!gl) return false;
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }'],
      [gl.FRAGMENT_SHADER, MELT_SHADER]]) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      gl.attachShader(prog, sh);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);   // one triangle over it all
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const u = n => gl.getUniformLocation(prog, n);
    gl.uniform1i(u('a'), 0);
    gl.uniform1i(u('b'), 1);
    meltGl = { canvas, gl, y: u('y'), side: u('side'), drop: u('drop') };
    return meltGl;
  };
  // the middle square of a picture, as object-fit: cover shows it
  const meltSquare = (g, pic, side) => {
    const cut = Math.min(pic.naturalWidth, pic.naturalHeight);
    g.drawImage(pic, (pic.naturalWidth - cut) / 2, (pic.naturalHeight - cut) / 2, cut, cut, 0, 0, side, side);
  };
  const meltTextures = m => {
    const { gl } = meltGl;
    return [m.a, m.b].map(pic => {
      const sq = document.createElement('canvas');
      sq.width = sq.height = 512;
      meltSquare(sq.getContext('2d'), pic, 512);
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, sq); }
      catch { gl.deleteTexture(t); return null; }                // a picture from elsewhere that may not be read
      return t;
    });
  };
  const meltRender = (m, y) => {
    const { canvas, gl } = meltGl, side = m.c.width;
    if (canvas.width !== side) canvas.width = canvas.height = side;
    gl.viewport(0, 0, side, side);
    m.tex.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
    gl.uniform1f(meltGl.y, y);
    gl.uniform1f(meltGl.side, side);
    gl.uniform3fv(meltGl.drop, m.pts);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    m.c.getContext('2d').drawImage(canvas, 0, 0);
  };
  // one drop in each quarter of the picture, in a random order, so the water always reaches everywhere: x, y, when
  const meltPoints = () => new Float32Array([[0, 0], [1, 0], [0, 1], [1, 1]].sort(() => Math.random() - 0.5)
    .flatMap(([x, y], i) => [(x + 0.3 + 0.4 * Math.random()) / 2, (y + 0.3 + 0.4 * Math.random()) / 2, i * 0.11]));
  // one soft-edged dot, drawn once and scaled: a gradient made anew for each circle each frame costs far more
  let meltDot = null;
  const meltSoft = () => {
    if (meltDot) return meltDot;
    meltDot = document.createElement('canvas');
    meltDot.width = meltDot.height = 256;
    const g = meltDot.getContext('2d'), soft = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    soft.addColorStop(0, '#000');
    soft.addColorStop(0.45, 'rgba(0,0,0,.85)');
    soft.addColorStop(1, 'transparent');
    g.fillStyle = soft;
    g.fillRect(0, 0, 256, 256);
    return meltDot;
  };
  // the old cover, with soft-edged circles opening from the same points
  const meltCircles = (m, y) => {
    const g = m.c.getContext('2d'), s = m.c.width;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, s, s);
    if (m.sq?.width !== s) {                                    // cut and scaled once, then only copied
      m.sq = document.createElement('canvas');
      m.sq.width = m.sq.height = s;
      meltSquare(m.sq.getContext('2d'), m.a, s);
    }
    g.drawImage(m.sq, 0, 0);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 4; i++) {
      const wait = m.pts[i * 3 + 2], t = Math.max(0, (y - wait) / (1 - wait));
      if (!t) continue;
      const x = m.pts[i * 3] * s, py = m.pts[i * 3 + 1] * s, r = t * s * 0.9;
      g.globalAlpha = Math.min(1, t * 2.5);
      g.drawImage(meltSoft(), x - r, py - r, 2 * r, 2 * r);
    }
    g.globalAlpha = 1;
    m.c.style.opacity = String(1 - y * y * (3 - 2 * y));       // and it all fades slowly underneath
  };
  // asked for with CORS, so WebGL may read it; if the server says no, as a plain picture that can only be faded
  const meltPicture = src => {
    const pic = new Image();
    pic.crossOrigin = 'anonymous';
    pic.onerror = () => { pic.onerror = null; pic.removeAttribute('crossorigin'); pic.src = src; };
    pic.src = src;
    return pic;
  };
  const meltDrop = img => {
    const m = melts.get(img);
    if (!m) return;
    m.c.remove();
    for (const t of m.tex || []) if (t) meltGl.gl.deleteTexture(t);
    melts.delete(img);
  };
  const meltFrame = () => {
    meltRaf = 0;
    const now = performance.now();
    for (const [img, m] of melts) {
      const { c } = m;
      if (!img.isConnected || !img.offsetWidth || now - m.born > m.ms + 4000) { meltDrop(img); continue; }
      c.style.left = img.offsetLeft + 'px'; c.style.top = img.offsetTop + 'px';
      c.style.width = img.offsetWidth + 'px'; c.style.height = img.offsetHeight + 'px';
      if (!m.at && m.b.complete && m.b.naturalWidth && meltOld(m, img)) {
        m.at = now;
        if (!motionOff && settings.coverWater && meltContext()) meltLoad(m);
      }
      if (!m.at) continue;
      if (m.tex && m.drawn !== m.b && m.b.complete && m.b.naturalWidth) meltLoad(m);   // a newer picture came in
      const y = Math.min(1, (now - m.at) / m.ms);
      if (m.tex) meltRender(m, y);
      else if (motionOff) c.style.opacity = String(1 - y);        // reduced motion: a plain fade
      else meltCircles(m, y);
      if (y === 1) meltDrop(img);
    }
    if (melts.size) meltRaf = requestAnimationFrame(meltFrame);
  };
  // both pictures for WebGL; none (so the soft circles) if one may not be read
  const meltLoad = m => {
    for (const t of m.tex || []) if (t) meltGl.gl.deleteTexture(t);
    m.drawn = m.b;
    m.tex = meltTextures(m);
    if (m.tex.includes(null)) { for (const t of m.tex) if (t) meltGl.gl.deleteTexture(t); m.tex = null; }
  };
  // the old cover on the canvas, as soon as it can be: true once it is there
  const meltOld = (m, img) => {
    if (!m.a.complete || !m.a.naturalWidth) return false;
    const side = Math.min(512, Math.round(img.offsetWidth * devicePixelRatio));
    if (m.c.width !== side) {
      m.c.width = m.c.height = side;
      meltSquare(m.c.getContext('2d'), m.a, side);
    }
    return true;
  };
  // which picture an address is of: the same cover comes in several sizes
  const meltId = src => /\/vi(?:_webp)?\/([\w-]{11})\//.exec(src)?.[1] ||
    (/googleusercontent|ggpht/.test(src) ? src.replace(/=[^/=]*$/, '') : src);
  // called whenever a cover's picture may have changed; it does nothing unless it is another picture
  const melt = img => {
    const src = img.getAttribute('src');
    if (!src || src.startsWith('data:image/gif')) return;          // YTM's blank while the next one loads
    const slot = img === art ? 'bar' : 'page', was = meltHeld[slot], id = meltId(src);
    if (was && was.src === src) return;
    const held = meltHeld[slot] = { id, src, pic: meltPicture(src) };
    const running = melts.get(img);
    // one ripple a song: YTM (or the next press) can hand out two different pictures for it, one after the other
    const title = navigator.mediaSession.metadata?.title || '', now = performance.now(), last = meltLast[slot];
    if (!was || was.id === id ||                                   // the first one, or a sharper copy of the same one
        (running && (now - running.born < 2500 || last?.title === title)) || (last?.title === title && now - last.at < 6000)) {
      if (running) running.b = held.pic;                           // it ripples on, towards the newer one
      return;
    }
    meltDrop(img);
    if (!settings.coverMelt || document.hidden || !img.offsetWidth || !img.offsetParent) return;
    const c = el('canvas', 'am-melt', img.offsetParent);
    c.width = c.height = 0;
    c.style.borderRadius = getComputedStyle(img).borderRadius;
    c.style.left = img.offsetLeft + 'px'; c.style.top = img.offsetTop + 'px';
    c.style.width = img.offsetWidth + 'px'; c.style.height = img.offsetHeight + 'px';
    meltLast[slot] = { title, at: now };
    const m = { c, a: was.pic, b: held.pic, tex: null, pts: meltPoints(), at: 0, born: now,
      ms: mixUi ? Math.max(MELT_MS, mixUi.endAt - now) : MELT_MS };
    melts.set(img, m);
    meltOld(m, img);                                               // before the new picture is painted
    if (!meltRaf) meltRaf = requestAnimationFrame(meltFrame);
  };
  const meltPageArt = () => document.querySelector('ytmusic-player-page #song-image img');
  const meltWatch = new MutationObserver(list => {
    for (const r of list) {
      const n = r.target;
      if (n instanceof HTMLImageElement && (n === art || n.closest('#song-image'))) melt(n);
    }
  });
  const MELT_WHAT = { attributes: true, attributeFilter: ['src'], subtree: true };
  meltWatch.observe(art, MELT_WHAT);
  // the player page is made by YTM, maybe after us, and it may swap its <img> for another one
  const meltTimer = setInterval(() => {
    const p = document.querySelector('ytmusic-player-page');
    if (p && p !== meltPage) { meltPage = p; meltWatch.observe(p, MELT_WHAT); }
    const img = meltPageArt();
    if (img) melt(img);
  }, 300);
  const meltOff = () => {                                // amOff()
    clearInterval(meltTimer);
    meltWatch.disconnect();
    cancelAnimationFrame(meltRaf);
    for (const img of [...melts.keys()]) meltDrop(img);
    meltStyle.remove();
    meltGl?.gl.getExtension('WEBGL_lose_context')?.loseContext();
  };

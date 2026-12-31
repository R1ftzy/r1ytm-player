  /* ---------- AI songs: mark, skip or hide songs by artists that publish AI-generated music ---------- */
  // Settings page "AI songs", a plugin (features.js). A song is AI when its artist (a YouTube channel id, UC...) is:
  //   1. marked by you ("Mark artist as AI" / "Not AI" in the 3-dot menus; "Not AI" always wins), else
  //   2. on a list you turned on. Lists are downloaded and matched in the browser: nothing about what you play leaves it.
  //      - "AI music artists" (Flow-Tube's aimusic list: Soul Over AI, CC BY 4.0, and Spotify AI Blocker, MIT), on by default
  //      - "AiSList" (AI-generated YouTube channels, CC BY-NC 4.0, as channel ids by theSiegs/aislist-channel-ids), off
  // Modes: Off, Mark (an "AI" badge), Skip (also skips them when they start, but never a song you picked yourself),
  // Hide (also hides them from lists; in the queue and on your playlists they are only dimmed: removing queue rows can
  // break radio, and your playlists are yours).
  const AI_LISTS = [
    { id: 'aimusic', name: 'AI music artists', key: 'aiListMusic', def: 1, size: '250 KB',
      manifest: 'https://ailist.flow-tube.org/v1/aimusic/manifest.json', base: 'https://ailist.flow-tube.org/v1/aimusic/',
      credit: 'Flow-Tube AIlist: Soul Over AI (souloverai.com, CC BY 4.0) and Spotify AI Blocker by CennoxX (MIT)' },
    { id: 'aislist', name: 'AiSList (YouTube AI channels)', key: 'aiListAis', def: 0, size: '2 MB',
      txt: 'https://raw.githubusercontent.com/theSiegs/aislist-channel-ids/main/lists/aislist_blocklist_ids.txt',
      credit: 'AiSList contributors (aisloplist.com, CC BY-NC 4.0), as channel ids by theSiegs' },
  ];
  const AI_REFRESH_MS = 12 * 3600 * 1000, AI_MARKS_KEY = 'am-ai-marks', AI_PICK_MS = 20000;
  const AI_SKIP_MODE = 2, AI_HIDE_MODE = 3;
  const aiSets = {};                                     // list id -> Set of channel ids
  const aiInfo = {};                                     // list id -> { version, at, count, error }
  let aiMarks = {};
  try { aiMarks = JSON.parse(store.get(AI_MARKS_KEY, '{}')) || {}; } catch {}
  const saveAiMarks = () => store.set(AI_MARKS_KEY, JSON.stringify(aiMarks));

  // why a channel is AI: '' (not), or the reason (also the badge's tooltip)
  const aiWhy = id => {
    if (!id || !settings.aiMode) return '';
    if (aiMarks[id] === 0) return '';
    if (aiMarks[id] === 1) return 'Marked by you';
    for (const l of AI_LISTS) if (settings[l.key] && aiSets[l.id] && aiSets[l.id].has(id)) return 'On the list: ' + l.name;
    return '';
  };
  const aiWhyAny = ids => { if (ids.some(id => aiMarks[id] === 0)) return ''; for (const id of ids) { const w = aiWhy(id); if (w) return w; } return ''; };

  /* the lists: kept in IndexedDB, checked for a new version twice a day */
  const sha256 = async buf => [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map(b => b.toString(16).padStart(2, '0')).join('');
  const aiFetchList = async l => {
    if (l.manifest) {
      const m = await (await fetch(l.manifest, { cache: 'no-store' })).json();
      const pay = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m.payload), c => c.charCodeAt(0))));
      if (aiInfo[l.id] && aiInfo[l.id].version === pay.version && aiSets[l.id]) return null;          // no change
      const buf = await (await fetch(l.base + pay.snapshot.path)).arrayBuffer();
      if (await sha256(buf) !== pay.snapshot.sha256) throw new Error('the download was damaged');
      const snap = JSON.parse(new TextDecoder().decode(buf));
      return { version: pay.version, ids: (snap.block && snap.block.ids) || [] };
    }
    const text = await (await fetch(l.txt, { cache: 'no-store' })).text();
    return { version: text.length, ids: text.split('\n').map(s => s.trim()).filter(s => /^UC[\w-]{22}$/.test(s)) };
  };
  let aiLoading = false;
  const aiLoadLists = async force => {
    if (aiLoading) return;
    aiLoading = true;
    try {
      for (const l of AI_LISTS) {
        if (!settings[l.key] || !settings.aiMode) continue;
        if (!aiSets[l.id]) {                             // from the copy kept in the browser first
          try { const c = await idb.get('ai-list-' + l.id); if (c && c.ids) { aiSets[l.id] = new Set(c.ids); aiInfo[l.id] = { version: c.version, at: c.at, count: c.ids.length }; } } catch {}
        }
        const info = aiInfo[l.id];
        if (!force && info && Date.now() - info.at < AI_REFRESH_MS) continue;
        try {
          const got = await aiFetchList(l);
          const at = Date.now();
          if (got) {
            aiSets[l.id] = new Set(got.ids);
            try { await idb.set('ai-list-' + l.id, { version: got.version, at, ids: got.ids }); } catch {}
          }
          aiInfo[l.id] = { version: got ? got.version : info.version, at, count: aiSets[l.id].size };
          if (!got) try { const c = await idb.get('ai-list-' + l.id); if (c) { c.at = at; await idb.set('ai-list-' + l.id, c); } } catch {}
        } catch (e) {
          console.warn('[am-bar] AI songs: list ' + l.id + ' not updated', e);
          aiInfo[l.id] = Object.assign({}, aiInfo[l.id], { error: (e && e.message) || String(e) });
        }
      }
    } finally { aiLoading = false; aiScanAll(); aiPanels.forEach(f => f()); }
  };

  /* channel ids of a song row, a queue item or the song playing now */
  // YTM's data for a row: every browseId that is a channel (UC...), at most a few levels deep
  const aiIdsIn = (o, out = [], depth = 0) => {
    if (!o || typeof o !== 'object' || depth > 9 || out.length > 6) return out;
    if (Array.isArray(o)) { for (const x of o) aiIdsIn(x, out, depth + 1); return out; }
    for (const k in o) {
      const v = o[k];
      if (k === 'browseId' && typeof v === 'string' && /^UC[\w-]{22}$/.test(v)) { if (!out.includes(v)) out.push(v); }
      else if (v && typeof v === 'object' && !/^(thumbnail|menu|overlay|badges|trackingParams|accessibility)/.test(k)) aiIdsIn(v, out, depth + 1);
    }
    return out;
  };
  const aiIdsOfEl = n => {
    let ids = [];
    try { ids = aiIdsIn(n.data || (n.__data && n.__data.data)); } catch {}
    if (!ids.length) for (const a of n.querySelectorAll('a[href*="channel/UC"], a[href*="browse/UC"]')) {
      const m = (a.getAttribute('href') || '').match(/(UC[\w-]{22})/);
      if (m && !ids.includes(m[1])) ids.push(m[1]);
    }
    return ids;
  };
  const aiVideoIdOf = n => {
    const find = (o, d = 0) => { if (!o || typeof o !== 'object' || d > 8) return ''; if (typeof o.videoId === 'string') return o.videoId;
      for (const k in o) { if (/^(thumbnail|menu|trackingParams)/.test(k)) continue; const r = find(o[k], d + 1); if (r) return r; } return ''; };
    try { return find(n.data || (n.__data && n.__data.data)); } catch { return ''; }
  };
  const aiNowIds = () => {
    const ids = [];
    for (const a of ytLinks()) { const m = (a.getAttribute('href') || '').match(/(UC[\w-]{22})/); if (m && !ids.includes(m[1])) ids.push(m[1]); }
    try { const r = ytPlayer() && ytPlayer().getPlayerResponse && ytPlayer().getPlayerResponse(); const c = r && r.videoDetails && r.videoDetails.channelId; if (c && !ids.includes(c)) ids.push(c); } catch {}
    return ids;
  };
  const aiNowVideo = () => { try { const d = ytPlayer() && ytPlayer().getVideoData && ytPlayer().getVideoData(); return (d && d.video_id) || ''; } catch { return ''; } };

  /* the badge */
  const aiBadge = why => {
    const b = el('span', 'am-ai-badge');
    b.textContent = 'AI';
    b.title = 'AI-generated. ' + why;
    return b;
  };
  const aiSetBadge = (holder, why) => {
    let b = holder.querySelector(':scope > .am-ai-badge');
    if (!why) { if (b) b.remove(); return; }
    if (!b) holder.append(b = aiBadge(why));
    else if (b.title !== 'AI-generated. ' + why) b.title = 'AI-generated. ' + why;
  };

  /* song rows and queue items: badge, dim or hide. Each row is looked at again only when YTM gives it other data */
  const AI_ROWS = 'ytmusic-responsive-list-item-renderer, ytmusic-two-row-item-renderer, ytmusic-player-queue-item';
  const aiSeen = new WeakMap();                          // row -> [its data object, the settings it was done for]
  const aiOwnPage = () => /^\/(playlist|library)/.test(location.pathname) || /^\/browse\/(VL|FEmusic_(library|liked))/.test(location.pathname);
  const aiRow = (n, force) => {
    const data = n.data || (n.__data && n.__data.data) || null;
    const key = settings.aiMode + '|' + aiStamp + '|' + aiOwnPage();
    const was = aiSeen.get(n);
    if (!force && was && was[0] === data && was[1] === key) return;
    aiSeen.set(n, [data, key]);
    const why = aiWhyAny(aiIdsOfEl(n));
    const title = n.querySelector('.title-column .title, .song-title, .details .title, .title');
    if (title) aiSetBadge(title.closest('yt-formatted-string, .title-group, .song-info, .details') || title.parentElement, why);
    const queue = n.matches('ytmusic-player-queue-item');
    const hide = !!why && settings.aiMode >= AI_HIDE_MODE;
    n.classList.toggle('am-ai-hide', hide && !queue && !aiOwnPage());
    n.classList.toggle('am-ai-dim', hide && (queue || aiOwnPage()));
  };
  let aiStamp = 0;                                       // goes up when marks or lists change: every row is done again
  const aiScanAll = () => { aiStamp++; aiScan(true); };
  const aiScan = force => {
    if (!settings.aiMode && !document.querySelector('.am-ai-badge, .am-ai-hide, .am-ai-dim')) return;
    let n = 0;
    for (const r of document.querySelectorAll(AI_ROWS)) { aiRow(r, force); if (++n > 600) break; }
  };

  /* the song playing now: the bar's badge, and the skip */
  let aiNowKey = '', aiSkipped = '';
  const aiPicked = new Map();                            // videoId -> when you clicked it (a song you picked is never skipped)
  addEventListener('click', e => {
    const row = e.target.closest && e.target.closest(AI_ROWS);
    const id = row && aiVideoIdOf(row);
    if (id) aiPicked.set(id, Date.now());
  }, true);
  // the bar: a class on the title (the badge is its ::before: the loop rewrites the title's text, and a long title
  // would cut a badge after it), the reason as its tooltip
  const aiBarBadge = why => {
    if (title.classList.toggle('am-ai', !!why) || why) title.title = why ? 'AI-generated. ' + why : '';
    else if (title.title.startsWith('AI-generated')) title.title = '';
  };
  const syncAi = () => {
    if (!settings.aiMode) {
      if (aiNowKey) { aiNowKey = ''; aiBarBadge(''); aiScan(true); }
      return;
    }
    if (tick % 4 === 2 && !document.hidden && !zenEl) aiScan(false);   // the lists on screen (the skip runs anyway)
    const vid = aiNowVideo(), ids = aiNowIds();
    const key = vid + '|' + ids.join(',') + '|' + aiStamp + '|' + settings.aiMode;
    if (key === aiNowKey) return;
    aiNowKey = key;
    const why = aiWhyAny(ids);
    aiBarBadge(why);
    if (!why || settings.aiMode < AI_SKIP_MODE || !vid || aiSkipped === vid) return;
    const at = aiPicked.get(vid);
    if (at && Date.now() - at < AI_PICK_MS) return;      // you picked this one
    aiSkipped = vid;
    clickYt('Next')();
    toast('Skipped an AI song', { label: 'Play it', run: () => { aiPicked.set(vid, Date.now()); clickYt('Previous')(); } });
  };

  /* your own marks, from the menus (the artist of the song or of the row) */
  const aiMenuItem = ids => {
    if (!ids.length) return null;
    const id = ids[0], ai = !!aiWhyAny(ids);
    return { icon: 'ai', label: ai ? 'Not AI (this artist)' : 'Mark artist as AI', run: () => {
      for (const i of ids) delete aiMarks[i];
      aiMarks[id] = ai ? 0 : 1;
      saveAiMarks();
      aiNowKey = '';
      aiScanAll();
      toast(ai ? 'Marked as not AI' : 'Marked as AI', { label: 'Undo', run: () => { delete aiMarks[id]; saveAiMarks(); aiNowKey = ''; aiScanAll(); } });
    } };
  };

  /* console: amAiProbe() for the song playing now */
  window.amAiProbe = () => {
    const ids = aiNowIds(), out = { video: aiNowVideo(), mode: ['off', 'mark', 'skip', 'hide'][settings.aiMode], channels: {} };
    for (const id of ids) out.channels[id] = { yours: aiMarks[id] === 1 ? 'AI' : aiMarks[id] === 0 ? 'not AI' : '-',
      lists: AI_LISTS.filter(l => aiSets[l.id] && aiSets[l.id].has(id)).map(l => l.name + (settings[l.key] ? '' : ' (off)')) };
    out.verdict = aiWhyAny(ids) || 'not AI';
    out.lists = Object.fromEntries(AI_LISTS.map(l => [l.id, aiInfo[l.id] || 'not loaded']));
    console.log('[am-bar] AI songs:', out);
    return out;
  };

  /* the settings page "AI songs" (built by openSettings), and the same on the plugin's own page (own: it has the name) */
  const aiPanels = new Set();                    // shows the lists' state in each place that is open
  const buildAiSettings = (p, own) => {
    if (!own) {
      el('div', 'am-set-group', p).textContent = 'AI songs';
      el('div', 'am-set-subhead', p).textContent = 'Filter';
    }
    const card = el('div', 'am-set-card', p);
    const row = el('div', 'am-set-row', card);
    el('div', 'am-set-label', row).textContent = 'AI-generated songs';
    ui.seg(row, [['Off', 0], ['Mark', 1], ['Skip', 2], ['Hide', 3]], () => settings.aiMode,
      v => { if (!v) featKeep(featOf('ai-songs')); settings.aiMode = v; saveSettings(); aiNowKey = ''; aiScanAll(); aiLoadLists(); }, 'am-set-wide');

    el('div', 'am-set-subhead', p).textContent = 'Lists';
    const lc = el('div', 'am-set-card', p);
    const infos = [];
    for (const l of AI_LISTS) {
      const r = ui.toggle(lc, l.name, () => settings[l.key], v => { settings[l.key] = v; saveSettings(); aiScanAll(); aiLoadLists(); });
      const lt = el('div', 'am-set-ltext'); r.prepend(lt); lt.append(r.querySelector('.am-set-label'));
      infos.push([l, el('div', 'am-set-note', lt)]);
    }
    const act = el('div', 'am-set-row am-set-inline', lc);
    const mine = el('div', 'am-set-note', act);
    ui.button(act, 'Update now', () => aiLoadLists(true));
    let shown = false;
    const refresh = () => {
      if (lc.isConnected) shown = true; else if (shown) { aiPanels.delete(refresh); return; }      // that page is gone
      for (const [l, n] of infos) {
        const i = aiInfo[l.id];
        n.textContent = (i && i.count ? i.count.toLocaleString() + ' channels, updated ' + new Date(i.at).toLocaleDateString() : settings[l.key] ? 'Not downloaded yet (' + l.size + ')' : l.size + ' download') +
          (i && i.error ? '. Last update failed: ' + i.error : '');
      }
      const v = Object.values(aiMarks);
      mine.textContent = 'Your marks: ' + v.filter(x => x === 1).length + ' AI, ' + v.filter(x => x === 0).length + ' not AI';
    };
    aiPanels.add(refresh);
    refresh();
    const cr = el('div', 'am-set-note', p);
    cr.style.margin = '8px 4px 0';
    cr.textContent = 'The lists are downloaded and matched in your browser; nothing about what you play is sent. Lists by ' +
      AI_LISTS.map(l => l.credit).join('; ') + '.';
  };

  // deleted (features.js): your marks and the downloaded lists go. Returns what brings them back
  const aiForget = () => {
    const marks = aiMarks, sets = Object.assign({}, aiSets), info = Object.assign({}, aiInfo);
    aiMarks = {};
    saveAiMarks();
    for (const l of AI_LISTS) { delete aiSets[l.id]; delete aiInfo[l.id]; idb.del('ai-list-' + l.id).catch(() => {}); }
    return () => {
      aiMarks = marks;
      saveAiMarks();
      Object.assign(aiSets, sets);
      Object.assign(aiInfo, info);
      for (const l of AI_LISTS) if (sets[l.id]) idb.set('ai-list-' + l.id, { version: info[l.id].version, at: info[l.id].at, ids: [...sets[l.id]] }).catch(() => {});
    };
  };

  const aiStyle = el('style', null, document.head);
  aiStyle.textContent = `
    .am-ai-badge { display: inline-flex; align-items: center; justify-content: center; height: 14px; padding: 0 3px; margin-left: 6px;
      border-radius: 3px; background: rgb(255 255 255 / .82); color: #111; font: 700 9px/1 system-ui, sans-serif; letter-spacing: .02em;
      vertical-align: middle; flex: none; cursor: help; }
    .am-title.am-ai::before { content: "AI"; display: inline-block; padding: 0 3px; margin-right: 6px; border-radius: 3px;
      background: rgb(255 255 255 / .82); color: #111; font: 700 calc(9px * var(--am-s, 1))/calc(14px * var(--am-s, 1)) system-ui, sans-serif;
      vertical-align: 1px; }
    .am-ai-hide { display: none !important; }
    .am-ai-dim { opacity: .4; }
  `;
  const aiOff = () => {
    aiStyle.remove();
    document.querySelectorAll('.am-ai-badge').forEach(b => b.remove());
    title.classList.remove('am-ai');
    document.querySelectorAll('.am-ai-hide, .am-ai-dim').forEach(n => n.classList.remove('am-ai-hide', 'am-ai-dim'));
  };
  setTimeout(() => aiLoadLists(), 3000);

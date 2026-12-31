  /* ---------- r1ytm Plugins, the plugin manager: an extension of its own (github.com/R1ftzy/r1ytm-plugins) ---------- */
  // It downloads, keeps and runs plugins; r1ytm never does. Its plugins come in with r1ytm.plugins.add() like any script's.
  // The two talk with events on the document, their detail is JSON text:
  //   'r1ytm-manager', from it: { plugins: [ids it has] }. When r1ytm is ready, and after every change
  //   'r1ytm-manager-do', to it: { type: 'open' | 'delete' | 'restore', id }. It never installs because a page says so
  // Without it nothing can be deleted, only turned off.
  const MANAGER_URL = 'https://github.com/R1ftzy/r1ytm-plugins#install';
  let managerIds = null;                         // a Set; null: the manager is not here
  const managerDo = (type, id) => document.dispatchEvent(new CustomEvent('r1ytm-manager-do', { detail: JSON.stringify({ type, id }) }));
  const onManager = e => {
    let d = null;
    try { d = JSON.parse(e.detail); } catch {}
    if (!d || !Array.isArray(d.plugins)) return;
    const was = managerIds;
    managerIds = new Set(d.plugins.map(String));
    // deleted in the manager: gone here at once
    for (const id of was || []) {
      const p = plugins.get(id);
      if (managerIds.has(id) || !p || p.shipped) continue;
      dropPlugin(p);
      if (p.saved.on === false) { p.saved.on = null; pluginSave(p); }        // installed again: it is on
    }
    if (!was || was.size !== managerIds.size || [...was].some(id => !managerIds.has(id))) apiPanel();
  };
  document.addEventListener('r1ytm-manager', onManager);
  const morePlugins = () => { if (managerIds) managerDo('open'); else window.open(MANAGER_URL, '_blank', 'noopener'); };

  /* ---------- "Not made for mobile": covers the page while YouTube Music shows its mobile UI ---------- */
  // Shown on a phone, or when a window is made that narrow; not on a tablet. Goes away by itself with the mobile UI; after
  // "Use it anyway" it never comes back on this browser. Waits while zen or the tour is up.
  const MOBILE_OK_KEY = 'am-mobile-ok';
  let mobEl = null;
  // measured 2027-01-01: its phone site has is-mobile-web at any width; the desktop site switches at 615px and has
  // is-mweb-modernization-enabled while it is that narrow. The width too, in case a layout has no such mark
  const ytMobileMq = matchMedia('(max-width: 615px)');
  const ytMobile = () => {
    const l = layout();
    return ytMobileMq.matches || !!l && (l.hasAttribute('is-mobile-web') || l.hasAttribute('is-mweb-modernization-enabled'));
  };
  const closeMobile = () => {
    if (!mobEl) return;
    const m = mobEl;
    mobEl = null;
    m.classList.add('am-mob-out');
    setTimeout(() => m.remove(), dur(180));
  };
  const mobileCheck = () => {                    // on every tick of the loop (sync-loop.js)
    if (!ytMobile()) { closeMobile(); return; }
    if (mobEl || store.get(MOBILE_OK_KEY, '') === '1') return;
    if (zenEl || tourEl) return;
    closeMenu();
    const was = document.activeElement;
    mobEl = el('div', 'am-mob', document.body);
    mobEl.setAttribute('role', 'alertdialog');
    mobEl.setAttribute('aria-modal', 'true');
    mobEl.setAttribute('aria-label', 'r1ytm is not made for mobile');
    el('div', 'am-mob-title', mobEl).textContent = 'Not made for mobile';
    el('div', 'am-mob-text', mobEl).textContent = 'r1ytm is designed for desktop. Using it on mobile is not recommended: parts of it are missing or can look broken.' +
      (matchMedia('(pointer: fine)').matches ? ' Make the window wider to go back.' : '');
    const b = el('button', 'am-mob-btn', mobEl);
    b.textContent = 'Use it anyway';
    b.addEventListener('click', () => {
      store.set(MOBILE_OK_KEY, '1');
      closeMobile();
      if (was && was.isConnected) was.focus({ preventScroll: true });
    });
    mobEl.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Tab') e.preventDefault(); });
    b.focus({ preventScroll: true });
  };
  const mobStyle = el('style', null, document.head);
  mobStyle.textContent = `
    .am-mob { position: fixed; inset: 0; z-index: 100007; box-sizing: border-box; overflow-y: auto; display: flex; flex-direction: column; justify-content: safe center;
      gap: 20px; padding: 28px; background: #0b0b0d; color: #fff; font-family: var(--am-font, "Switzer", "SF Pro", system-ui, sans-serif); animation: am-mob-in .25s ease-out; }
    .am-mob-out { opacity: 0; pointer-events: none; transition: opacity .18s; }
    .am-mob-title { font-size: clamp(48px, 17vw, 104px); font-weight: 800; line-height: .98; letter-spacing: -.03em; }
    .am-mob-text { max-width: 30em; font-size: 18px; line-height: 1.5; color: rgb(255 255 255 / .72); }
    .am-mob-btn { all: unset; box-sizing: border-box; flex: none; margin-top: 8px; min-height: 56px; max-width: 420px; border-radius: 20px; text-align: center; font-size: 17px; font-weight: 600;
      cursor: pointer; background: #fff; color: #141013; }
    .am-mob-btn:active { background: rgb(255 255 255 / .8); }
    .am-mob-btn:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }
    @keyframes am-mob-in { from { opacity: 0; } }
    @media (prefers-reduced-motion: reduce) { .am-mob { animation: none; } }
  `;
  const mobileOff = () => {
    if (mobEl) mobEl.remove();
    mobEl = null;
    mobStyle.remove();
  };

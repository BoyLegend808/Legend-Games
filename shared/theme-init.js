(() => {
  let theme = 'dark';
  try {
    const saved = localStorage.getItem('naijaplay_theme_v4');
    if (saved === 'dark' || saved === 'light') theme = saved;
  } catch (error) {
    console.error('[Theme] Unable to read the saved appearance preference.', error);
  }
  document.documentElement.setAttribute('data-theme', theme);
})();

/* Simple page loading animation.
   It gives the browser something to show while the next page loads. */
(() => {
  if (!document.head || !document.documentElement) return;

  const style = document.createElement('style');
  style.textContent = [
    '.legend-page-loader{position:fixed;inset:0;z-index:2147483000;display:grid;place-content:center;justify-items:center;gap:16px;background:#080a0f;cursor:progress;transition:opacity .28s ease,visibility .28s ease}',
    '.legend-page-loader.is-hidden{opacity:0;visibility:hidden}',
    'html[data-theme="light"] .legend-page-loader{background:#f4f6f7}',
    '.legend-page-loader .lpl-mark{font-family:"Chakra Petch","Outfit",sans-serif;font-size:13px;font-weight:600;letter-spacing:.24em;text-transform:uppercase;color:#7c8797}',
    '.legend-page-loader .lpl-bar{display:block;width:140px;height:3px;border-radius:99px;background:rgba(127,135,151,.22);overflow:hidden}',
    '.legend-page-loader .lpl-bar > span{display:block;width:45%;height:100%;border-radius:99px;background:#0dbb8d;animation:lpl-progress .9s cubic-bezier(.4,0,.2,1) infinite}',
    '@keyframes lpl-progress{0%{transform:translateX(-110%)}100%{transform:translateX(260%)}}',
    '@media (prefers-reduced-motion: reduce){.legend-page-loader .lpl-bar > span{animation-duration:1.8s}}'
  ].join('');
  document.head.appendChild(style);

  const loader = document.createElement('div');
  loader.className = 'legend-page-loader';
  loader.setAttribute('aria-hidden', 'true');
  loader.innerHTML = '<span class="lpl-mark">Legend Games</span><span class="lpl-bar"><span></span></span>';
  document.documentElement.appendChild(loader);

  let safetyTimer = 0;
  const hide = () => {
    clearTimeout(safetyTimer);
    loader.classList.add('is-hidden');
  };
  const show = () => {
    loader.classList.remove('is-hidden');
    clearTimeout(safetyTimer);
    safetyTimer = setTimeout(hide, 10000);
  };

  /* Hide as soon as the page can be used.
     Waiting for images made every click feel slow on a phone. */
  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    setTimeout(hide, 120);
  } else {
    document.addEventListener('DOMContentLoaded', () => setTimeout(hide, 120), { once: true });
    window.addEventListener('load', hide, { once: true });
    /* A slow image must never leave the animation on screen. */
    safetyTimer = setTimeout(hide, 5000);
  }

  /* Show the animation only when a real page change starts. */
  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    const link = event.target && event.target.closest ? event.target.closest('a[href]') : null;
    if (!link || link.hasAttribute('download')) return;
    if (link.target && link.target !== '_self') return;

    const href = link.getAttribute('href') || '';
    if (!href || href.startsWith('#') || /^(javascript|mailto|tel):/i.test(href)) return;

    let url;
    try {
      url = new URL(link.href, location.href);
    } catch (error) {
      return;
    }
    if (url.origin !== location.origin) return;
    if (url.pathname === location.pathname && url.search === location.search) return;

    setTimeout(show, 140);
  }, true);

  window.addEventListener('pageshow', (event) => {
    if (event.persisted) hide();
  });
})();

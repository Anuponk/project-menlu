// Temporary diagnostic (#1331): seeds a guest profile, opens a quest, reports metrics.
(() => {
  const q = new URLSearchParams(location.search);
  // The variant comes from the address, else from the diagnostic server (home-screen app).
  let variant = q.get('diag');
  if (!variant) {
    try {
      const x = new XMLHttpRequest();
      x.open('GET', '/__diag-variant', false);
      x.send();
      variant = x.status === 200 ? x.responseText.trim() : '';
    } catch {}
  }
  if (!variant) return;
  // No cloud during the diagnostic: the page must not open a guest session in production.
  Object.defineProperty(window, 'supabase', { configurable: true, get: () => undefined, set: () => {} });
  const steps = variant.split('-');
  localStorage.setItem('lumenTutorialSeen', '1');
  localStorage.setItem('lumenTutorialCompletedV1', '1');
  localStorage.setItem('lumenSound', 'off');
  localStorage.setItem('lumenIntroPresentedV1', '1');
  if (!localStorage.getItem('lumenProgressV1'))
    localStorage.setItem(
      'lumenProgressV1',
      JSON.stringify({ solved: { 0: 1, 1: 1, 2: 1 }, historyBackup: { 0: 1, 1: 1, 2: 1 }, badges: {}, stars: {}, performances: {}, noHint: {}, xp: 0, skyScore: 0 }),
    );
  const css = q.get('css');
  if (css) {
    const style = document.createElement('style');
    style.textContent = css;
    document.documentElement.append(style);
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const probe = (name) => {
    const el = document.createElement('div');
    el.style.cssText = `position:fixed;top:0;left:0;width:0;height:env(${name},0px);visibility:hidden`;
    document.body.append(el);
    const h = el.getBoundingClientRect().height;
    el.remove();
    return h;
  };
  const rect = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return { x: r.x, y: r.y, w: r.width, h: r.height, position: s.position, paddingTop: s.paddingTop, transform: s.transform, filter: s.filter, willChange: s.willChange, opacity: s.opacity };
  };
  const report = async (stage, extra = {}) => {
    const vv = window.visualViewport;
    const top = document.querySelector('.v2-top');
    const layers = [];
    if (top) {
      const r = top.getBoundingClientRect();
      for (const el of document.elementsFromPoint(r.x + r.width / 2, r.y + r.height / 2))
        layers.push((el.id ? '#' + el.id : el.tagName.toLowerCase()) + '.' + String(el.className).slice(0, 40));
    }
    const body = {
      variant, stage, ua: navigator.userAgent, lang: navigator.language, standalone: navigator.standalone === true,
      inner: [innerWidth, innerHeight], outer: [outerWidth, outerHeight], screen: [screen.width, screen.height], dpr: devicePixelRatio,
      vv: vv ? { scale: vv.scale, top: vv.offsetTop, left: vv.offsetLeft, w: vv.width, h: vv.height } : null,
      safe: { top: probe('safe-area-inset-top'), bottom: probe('safe-area-inset-bottom') },
      scroll: { y: scrollY, h: document.documentElement.scrollHeight, client: document.documentElement.clientHeight, w: document.documentElement.scrollWidth },
      ux: document.documentElement.dataset.ux, top: rect('.v2-top'), nav: rect('.v2-nav'), context: rect('#v2HeaderContext'),
      contextText: document.querySelector('#v2HeaderContext')?.textContent?.slice(0, 80), layers, ...extra,
    };
    await fetch('/__diag-report', { method: 'POST', body: JSON.stringify(body) }).catch(() => {});
  };
  window.addEventListener('error', (e) => report('error', { message: String(e.message).slice(0, 200) }));
  (async () => {
    for (let i = 0; i < 300 && !window.lumenDiagnostics; i++) await sleep(100);
    if (!window.lumenDiagnostics) return report('no-diagnostics');
    await sleep(800);
    if (steps.includes('quest')) {
      lumenDiagnostics.setupQuest(3);
      for (const id of ['returnToast', 'manualCrossTip', 'autonomyOverlay']) document.getElementById(id)?.setAttribute('hidden', '');
      await sleep(1200);
    }
    if (steps.includes('tap')) {
      const mask = document.getElementById('attemptMask');
      if (mask && !mask.hidden) mask.click();
      await sleep(400);
      document.querySelector('#board .cell')?.click();
      await sleep(1200);
    }
    if (steps.includes('scroll')) {
      scrollTo(0, 60);
      await sleep(800);
    }
    await report('ready');
  })();
})();

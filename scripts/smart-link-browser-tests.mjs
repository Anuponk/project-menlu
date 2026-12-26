// #1507: the smart link in a real browser: Android (Chrome and the browsers inside Facebook,
// Instagram and LinkedIn), iPhone and computer. Google Play itself is not tested.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { closeBrowser, connectBrowser } from './cdp-client.mjs';

const { send, evaluate, errors } = await connectBrowser();
const base = new URL(process.env.LUMEN_TEST_URL || 'http://127.0.0.1:8000/');
const ID = '00000000-0000-4000-8000-000000001507';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 6; wv) AppleWebKit/537.36 Version/4.0 Chrome/143.0 Mobile Safari/537.36 ';
const AGENTS = {
  chrome: 'Mozilla/5.0 (Linux; Android 16; Pixel 6) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36',
  facebook: ANDROID + '[FB_IAB/FB4A;FBAV/540.0.0;]',
  instagram: ANDROID + 'Instagram 400.0.0 Android',
  linkedin: ANDROID + '[LinkedInApp]',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
  desktop: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0 Safari/537.36',
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (expr, label) => {
  for (let i = 0; i < 120; i++) {
    try {
      if (await evaluate(expr)) return;
    } catch {}
    await sleep(100);
  }
  throw Error('Timed out: ' + label + ' ' + (await evaluate('location.href').catch(() => '')));
};
const visible = `[...document.querySelectorAll('[data-smart][href]')].filter(a=>a.getClientRects().length).map(a=>a.dataset.smart).join()`;
const results = [];
try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  // Google Play opens or, without network, ends on the browser's error page: both are the store.
  await send('Network.setBlockedURLs', { urls: ['*play.google.com*'] });
  const clear = async () => {
    await send('Page.navigate', { url: new URL('/icon.svg', base).href });
    await until("location.pathname==='/icon.svg'", 'neutral page');
    await evaluate('localStorage.clear();sessionStorage.clear()');
  };
  const agent = (name) => send('Emulation.setUserAgentOverride', { userAgent: AGENTS[name], platform: name === 'desktop' ? 'Win32' : name === 'iphone' ? 'iPhone' : 'Linux armv81' });

  for (const name of ['facebook', 'instagram', 'linkedin']) {
    await agent(name);
    await clear();
    // Google Play cannot open here: the page and its buttons must remain, without a loop.
    const shared = new URL('/go/?s=fb&c=noel&p=post-1&fbclid=PRIVATE', base).href;
    await evaluate(`sessionStorage.setItem('lumenSmartLinkTriedV1',${JSON.stringify(shared)})`);
    await send('Page.navigate', { url: shared });
    await until("document.getElementById('smart-link')?.dataset.device==='android'", name);
    await sleep(300);
    assert.equal(await evaluate('location.pathname'), '/go/', name + ': no second automatic move');
    assert.equal(await evaluate(visible), 'store,open', name + ': no web play on Android');
    const store = new URL(await evaluate("document.querySelector('[data-smart=store]').href"));
    assert.equal(store.origin + store.pathname, 'https://play.google.com/store/apps/details');
    assert.equal(store.searchParams.get('referrer'), 'utm_source=facebook&utm_medium=social&utm_campaign=noel&utm_content=post-1');
    const kept = await evaluate("localStorage.getItem('lumenAcquisitionV1')");
    assert.match(kept, /"source":"facebook".*"content":"post-1"/);
    assert.doesNotMatch(kept, /PRIVATE/);
    if (name === 'facebook' && process.env.LUMEN_SHOT)
      fs.writeFileSync(process.env.LUMEN_SHOT + '-go.png', Buffer.from((await send('Page.captureScreenshot')).data, 'base64'));
  }
  results.push('Facebook, Instagram and LinkedIn on Android: Google Play, campaign kept, no loop');

  await agent('facebook');
  await clear();
  await send('Page.navigate', { url: new URL('/go/?s=fb', base).href });
  await until("/^(?:chrome-error:|https:\\/\\/play\\.google\\.com\\/)/.test(location.href)", 'first automatic move');
  results.push('the first visit leaves for Google Play by itself');

  // The badge on a Pixel 6 (412 × 915) and on narrower screens, in Chrome and in Facebook.
  const badge = `(()=>{const box=e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]};
    const root=[...document.querySelectorAll('.play-callout')].find(e=>e.getClientRects().length),title=root.querySelector('.play-callout-title'),link=root.querySelector('.google-play-badge');
    const [start,end]=root.querySelectorAll('.play-arrow');
    const [l,t,r,b]=box(link),hit=document.elementFromPoint((l+r)/2,Math.min((t+b)/2,innerHeight-1));
    return {title:title.textContent,titleBox:box(title),link:[l,t,r,b],start:box(start),end:box(end),width:document.documentElement.clientWidth,overflow:document.documentElement.scrollWidth>innerWidth,
     clickable:link.contains(hit),loaded:link.firstElementChild.naturalWidth>0,hidden:[start,end].every(e=>e.getAttribute('aria-hidden')==='true'&&getComputedStyle(e).pointerEvents==='none'),
     animation:[start,end].map(e=>{const c=getComputedStyle(e);return [c.animationDuration,c.animationIterationCount].join()}),
     web:[...document.querySelectorAll('a[href]')].filter(a=>a.getClientRects().length&&a.origin===location.origin&&a.pathname==='/').length}})()`;
  const PAGES = {
    '/decouvrir.html': 'Téléchargez LUMEN gratuitement', '/discover.html': 'Download LUMEN for free', '/descubrir.html': 'Descarga LUMEN gratis',
    '/jeu-de-logique/': 'Téléchargez LUMEN gratuitement', '/comment-jouer.html': 'Téléchargez LUMEN gratuitement', '/constellations/': 'Téléchargez LUMEN gratuitement',
    '/d/2027-01-31/?lang=fr': 'Téléchargez LUMEN gratuitement', '/go/': 'Téléchargez LUMEN gratuitement',
  };
  for (const name of ['chrome', 'facebook']) {
    await agent(name);
    await clear();
    for (const width of [412, 360, 320, 280])
      for (const [path, title] of Object.entries(PAGES)) {
        const where = [name, width, path].join(' ');
        await send('Emulation.setDeviceMetricsOverride', { width, height: 915, deviceScaleFactor: 1, mobile: true });
        const page = new URL(path, base).href;
        await evaluate(`sessionStorage.setItem('lumenSmartLinkTriedV1',${JSON.stringify(page)})`);
        await send('Page.navigate', { url: page });
        await until(`location.href===${JSON.stringify(page)}&&document.readyState==='complete'&&[...document.querySelectorAll('.play-callout')].some(e=>e.getClientRects().length&&e.querySelector('img').complete)`, where);
        const b = await evaluate(badge);
        assert.equal(b.title, title, where);
        assert.ok(b.loaded && b.clickable && b.hidden && !b.overflow, where + ' ' + JSON.stringify(b));
        // The arrows frame the badge, even at the end of their 6 px movement.
        assert.ok(b.start[2] + 6 <= b.link[0] && b.end[0] - 6 >= b.link[2] && b.start[0] >= 0 && b.end[2] <= b.width, where + ' ' + JSON.stringify(b));
        assert.ok(b.titleBox[3] <= b.link[1] && b.titleBox[0] >= 0 && b.titleBox[2] <= b.width, where + ' title above');
        assert.ok(Math.abs((b.titleBox[0] + b.titleBox[2]) / 2 - (b.link[0] + b.link[2]) / 2) < 1, where + ' centred');
        assert.deepEqual(b.animation, ['2s,3', '2s,3'], where);
        assert.equal(b.web, 0, where + ': no web game next to it');
        if (process.env.LUMEN_SHOT && name === 'facebook' && [412, 280].includes(width) && ['/decouvrir.html', '/jeu-de-logique/', '/go/'].includes(path)) {
          await sleep(900);
          fs.writeFileSync(process.env.LUMEN_SHOT + '-' + width + '-' + path.replace(/\W+/g, '') + '.png', Buffer.from((await send('Page.captureScreenshot')).data, 'base64'));
        }
      }
  }
  // Reduced motion: the same arrows, still.
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  assert.equal(await evaluate("getComputedStyle(document.querySelector('.play-arrow')).animationName"), 'none');
  await send('Emulation.setEmulatedMedia', { features: [] });
  // The secondary link of the discovery page leads to the first board, playable on the page.
  await send('Page.navigate', { url: new URL('/decouvrir.html?utm_source=facebook&utm_campaign=noel', base).href });
  await until("document.readyState==='complete'&&!!document.querySelector('.hero .play-callout')", 'discovery');
  await evaluate("document.querySelector('.hero a[href=\"/jeu-de-logique/\"]').click()");
  await until("location.pathname==='/jeu-de-logique/'&&document.querySelectorAll('.quest-cell').length===25", 'first board');
  assert.match(await evaluate("localStorage.getItem('lumenAcquisitionV1')"), /"source":/, 'the first arrival is kept on the way');
  results.push('Google Play badge, title and arrows on 8 pages, 4 widths, Chrome and Facebook; reduced motion; first board');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });

  await agent('iphone');
  await clear();
  await send('Page.navigate', { url: new URL('/go/?s=ig&c=noel', base).href });
  await until("location.pathname==='/'&&!!document.querySelector('.first-welcome:not([hidden])')", 'iPhone plays on the web, with its welcome');
  assert.match(await evaluate("localStorage.getItem('lumenAcquisitionV1')"), /"source":"instagram".*"platform":"iphone"/);
  await clear();
  await send('Page.navigate', { url: new URL('/go/?challenge=' + ID, base).href });
  await until(`location.pathname==='/'&&new URL(location).searchParams.get('challenge')==='${ID}'`, 'iPhone opens the challenge');
  results.push('iPhone: web game and challenge');

  await agent('desktop');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await clear();
  await send('Page.navigate', { url: new URL('/go/?s=invite', base).href });
  await until("location.pathname==='/decouvrir.html'", 'computer: the discovery page');
  results.push('computer: discovery page of an invitation');

  // The application opens the challenge asked for before the installation, once.
  await agent('facebook');
  await clear();
  const launch = '/#lumen-app-language=fr&lumen-native=1.1.0+20&lumen-referrer=' + encodeURIComponent('utm_source=challenge&utm_medium=referral&lumen_to=challenge.' + ID);
  await send('Page.navigate', { url: new URL(launch, base).href });
  await until(`new URL(location).searchParams.get('challenge')==='${ID}'`, 'the application resumes the challenge');
  assert.match(await evaluate("localStorage.getItem('lumenAcquisitionV1')"), /"source":"challenge".*"method":"play_referrer"/);
  results.push('application: the challenge is resumed after the installation');
  assert.deepEqual(errors ?? [], []);
  console.log(JSON.stringify({ results }));
} finally {
  await closeBrowser(send);
}

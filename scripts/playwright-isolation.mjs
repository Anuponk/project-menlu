// #1503: the only way a Playwright test of this repository opens a page (same rule as
// cdp-client.mjs for the CDP suites): the real game service is unreachable, the page knows
// it is automated (no guest session), and an answer that still got through is reported.
export const PRODUCTION_HOST = 'tjdjlavmusmncuszhsuw.supabase.co';

// Runs in the page before the game. A request that goes through the service worker is not
// seen by context.route: the page refuses it itself.
export function markAutomated(host) {
  Object.defineProperty(navigator, 'webdriver', { configurable: true, get: () => true });
  const real = window.fetch;
  window.fetch = function (input, options) {
    const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url, location.href);
    if (url.hostname === host) return Promise.reject(new TypeError('Failed to fetch (automated browser)'));
    return real.call(this, input, options);
  };
}

export async function isolatedContext(browser, options, seed, leaks = []) {
  const context = await browser.newContext(options);
  await context.route((url) => url.hostname === PRODUCTION_HOST, (route) => route.abort());
  await context.addInitScript(markAutomated, PRODUCTION_HOST);
  if (seed) await context.addInitScript(seed);
  context.on('response', (response) => {
    const url = new URL(response.url());
    if (url.hostname === PRODUCTION_HOST) leaks.push(url.pathname);
  });
  return context;
}

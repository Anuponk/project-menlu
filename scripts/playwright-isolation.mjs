// #1503: the only way a Playwright test of this repository opens a page (same rule as
// cdp-client.mjs for the CDP suites): the real game service is unreachable, the page knows
// it is automated (no guest session), and an answer that still got through is reported.
export const PRODUCTION_HOST = 'tjdjlavmusmncuszhsuw.supabase.co';

export async function isolatedContext(browser, options, seed, leaks = []) {
  const context = await browser.newContext(options);
  await context.route((url) => url.hostname === PRODUCTION_HOST, (route) => route.abort());
  await context.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { configurable: true, get: () => true }));
  if (seed) await context.addInitScript(seed);
  context.on('response', (response) => {
    const url = new URL(response.url());
    if (url.hostname === PRODUCTION_HOST) leaks.push(url.pathname);
  });
  return context;
}

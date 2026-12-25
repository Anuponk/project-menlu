// #1503: no automated browser may ever reach the real game service. A test that plays there
// creates a temporary profile that looks like a player who stopped on the quest it opened.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { isolatedContext, markAutomated, PRODUCTION_HOST } from './playwright-isolation.mjs';
import { PRODUCTION_SUPABASE_BLOCK } from './cdp-client.mjs';

const read = (file) => fs.readFileSync(file, 'utf8');
// The host blocked is the one the game is built with, for both browser drivers.
const url = /LUMEN_SUPABASE_URL\s*=\s*["']https:\/\/([^"'/]+)/.exec(read('src/persistence/config.js'));
assert.ok(url, 'service host found in the game');
assert.equal(PRODUCTION_HOST, url[1]);
assert.ok(PRODUCTION_SUPABASE_BLOCK.includes(PRODUCTION_HOST));

// Every script or workflow driving Playwright opens its pages through the isolated context.
const files = [
  ...fs.readdirSync('scripts').map((name) => path.join('scripts', name)),
  ...fs.readdirSync('.github/workflows').map((name) => path.join('.github/workflows', name)),
].filter((file) => fs.statSync(file).isFile() && !/browser-isolation-1503-tests|playwright-isolation/.test(file));
const drivers = files.filter((file) => /\b(webkit|chromium|firefox)\.launch\(/.test(read(file)));
assert.ok(drivers.includes(path.join('scripts', 'webkit-smoke-tests.mjs')));
for (const file of drivers) {
  assert.doesNotMatch(read(file), /\.newContext\(|browser\.newPage\(/, file + ' opens a page that can reach the real service');
  assert.match(read(file), /isolatedContext\(/, file);
}

// The context refuses the host, says it is automated and reports any answer that got through.
const calls = { routes: [], scripts: [], events: {} };
const context = {
  route: async (match, handler) => calls.routes.push({ match, handler }),
  addInitScript: async (script, arg) => calls.scripts.push([script, arg]),
  on: (name, handler) => (calls.events[name] = handler),
};
const leaks = [];
assert.equal(await isolatedContext({ newContext: async (options) => ((calls.options = options), context) }, { viewport: 1 }, () => 'seed', leaks), context);
assert.deepEqual(calls.options, { viewport: 1 });
const [{ match, handler }] = calls.routes;
assert.equal(match(new URL(`https://${PRODUCTION_HOST}/auth/v1/signup`)), true);
assert.equal(match(new URL('http://127.0.0.1:8000/index.html')), false);
let aborted = 0;
await handler({ abort: async () => aborted++ });
assert.equal(aborted, 1);
assert.equal(calls.scripts.length, 2, 'automation mark, then the seed of the test');
assert.deepEqual(calls.scripts[0], [markAutomated, PRODUCTION_HOST]);
// In the page: the service is refused before any service worker sees the request (a route of
// the test tool does not), everything else goes through.
const sent = [];
const page = { navigator: {}, URL, TypeError, Promise, location: { href: 'http://127.0.0.1:8000/' } };
page.window = { fetch: async (input) => sent.push(String(input.url ?? input)) };
vm.runInNewContext(`(${markAutomated})(${JSON.stringify(PRODUCTION_HOST)})`, page);
assert.equal(page.navigator.webdriver, true);
await assert.rejects(page.window.fetch(`https://${PRODUCTION_HOST}/rest/v1/rpc/x`));
await assert.rejects(page.window.fetch({ url: `https://${PRODUCTION_HOST}/auth/v1/signup` }));
await page.window.fetch('/src/main.js');
assert.deepEqual(sent, ['/src/main.js']);
calls.events.response({ url: () => 'http://127.0.0.1:8000/' });
assert.equal(leaks.length, 0);
calls.events.response({ url: () => `https://${PRODUCTION_HOST}/rest/v1/rpc/x` });
assert.deepEqual(leaks, ['/rest/v1/rpc/x']);
console.log('browser isolation #1503: ok');

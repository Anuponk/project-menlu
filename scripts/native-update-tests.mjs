// #1510: the Play listing link of « Mon espace », for an outdated Android app only.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createNativeUpdate, nativeUpdateAvailable, PLAY_LISTING } from '../src/ui/native-update.js';

const policy = { recommendedVersionCode: 13 };
assert.equal(nativeUpdateAvailable('android-app', '1.0.10+12', policy), true);
for (const [where, version, rule] of [
  ['android-app', '1.0.11+13', policy], ['android-app', '1.0.12+14', policy], ['android-app', null, policy],
  ['android-app', '1.0.10+12', {}], ['android-app', '1.0.10+12', null], ['android-app', '1.0.10+12', { recommendedVersionCode: '13' }],
  ['android-browser', '1.0.10+12', policy], ['ios', '1.0.10+12', policy], [null, '1.0.10+12', policy],
]) assert.equal(nativeUpdateAvailable(where, version, rule), false, JSON.stringify([where, version, rule]));

let reads = 0, fail = true;
const link = { hidden: true };
const update = createNativeUpdate({ link, where: () => 'android-app', nativeVersion: '1.0.10+12',
  load: async () => { reads++; if (fail) throw Error('offline'); return policy; } });
assert.equal(await update.refresh(), false, 'offline: nothing shown, nothing thrown');
fail = false;
await Promise.all([update.refresh(), update.refresh()]);
assert.equal(link.hidden, false);
await update.refresh();
assert.equal(reads, 2, 'one successful read per visit');
let browserReads = 0;
const web = { hidden: false };
await createNativeUpdate({ link: web, where: () => 'android-browser', nativeVersion: null, load: async () => { browserReads++; return policy; } }).refresh();
assert.deepEqual([web.hidden, browserReads], [true, 0], 'a browser neither asks nor shows');

const html = readFileSync('index.html', 'utf8');
assert(html.includes(`id="nativeAppUpdate" class="native-app-update" href="${PLAY_LISTING}"`) && /id="nativeAppUpdate"[^>]*\shidden/.test(html), 'hidden by default');
const file = readFileSync('src/android-update-policy.json', 'utf8'), rules = JSON.parse(file);
assert(Buffer.byteLength(file) <= 256, 'the launcher refuses a longer policy');
assert.equal(rules.minimumVersionCode, 2, 'no mandatory update without the owner');
assert(Number.isInteger(rules.recommendedVersionCode) && rules.recommendedVersionCode >= rules.minimumVersionCode);
console.log('native update link tests passed');

// #1081 PR 2 · Real page: the V2 Mon ciel overview under a LUMEN Lab grant and a stored
// V2 choice (fixture backend). Arrival in Mon ciel, one card per catalogue
// constellation, no scrolling at 360×640 and 390×844, the Badges view, a card opening
// the V1 detail and back, a locked adventure opening the shop, and V1 for everyone else.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { connectBrowser, navigateAndWait, acknowledgeLearningMilestones } from './cdp-client.mjs';

const { send, evaluate, errors } = await connectBrowser();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OWNER = '00000000-0000-4000-8000-000001081002';
const BASE = process.env.LUMEN_TEST_URL || 'http://127.0.0.1:8000/';
const solved = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [i, 1]));
const profile = (n) => ({
  solved: solved(n),
  historyBackup: solved(n),
  badges: {},
  stars: {},
  performances: {},
  noHint: {},
  canonicalQuestState: {},
  xp: 100,
  shards: 10,
  skyScore: 10,
  skyHistoryVersion: 4,
  walletRevision: 1,
  daily: { dates: {}, rewards: {} },
  challenges: {},
});
function fixture(grant) {
  const p = profile(12);
  return `localStorage.clear();localStorage.setItem('lumen.locale','fr');localStorage.setItem('lumenPushChoice','off');
  localStorage.setItem('lumenUxVariantV1:'+${JSON.stringify(OWNER)},'v2');
  localStorage.setItem('lumenProgressV1',${JSON.stringify(JSON.stringify(p))});for(const k of ['lumenTutorialSeen','lumenTutorialCompletedV1','lumenSkyTourSeen'])localStorage.setItem(k,'1');
  localStorage.setItem('lumenCloudOwnerId',${JSON.stringify(OWNER)});
  window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{user:{id:${JSON.stringify(OWNER)}}}}}),
   getUser:async()=>({data:{user:{id:${JSON.stringify(OWNER)}}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
   rpc:async(name)=>{if(name==='lumen_ranking_account')return {data:{nicknameRequired:false,withdrawn:false,participating:true}};
    if(name==='lumen_get_internal_capabilities')return {data:${grant ? "['ux_v2_preview']" : '[]'}};
    if(name==='lumen_ux_v2_access')return {data:${grant}};
    if(name==='lumen_restore_profile')return {data:${JSON.stringify(p)}};if(name==='lumen_get_progress')return {data:Array.from({length:12},(_,i)=>({puzzle_id:i+1}))};
    if(name==='lumen_get_engagement')return {data:[{rewarded_days:{}}]};if(name==='lumen_cas_profile')return {data:true};
    if(name==='lumen_canonical_command_version'||name==='lumen_legacy_command_version')return {error:{code:'PGRST202'},status:404};return {data:[]}}})};`;
}
async function open({ width, height, grant = true }) {
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    mobile: width < 700,
    deviceScaleFactor: 1,
  });
  const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', {
    source: fixture(grant),
  });
  await navigateAndWait({ send, evaluate }, 'Page.navigate', { url: BASE });
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  await sleep(1200);
  await acknowledgeLearningMilestones(evaluate).catch(() => {});
}
const state = () =>
  evaluate(`(()=>{const v=el=>!!el&&getComputedStyle(el).display!=='none'&&!el.closest('[hidden]');
    const sheet=document.querySelector('#mapModal .map-sheet'),sky=document.getElementById('v2Sky');
    const nav=document.getElementById('v2Nav');
    const bottom=Math.max(...[...(sky?.querySelectorAll('*')??[])].map(e=>e.getBoundingClientRect().bottom));
    return {ux:document.documentElement.dataset.ux??'v1',map:!document.getElementById('mapModal').hidden,
     sky:v(sky),v1:v(document.getElementById('sectorTabs')),detail:v(document.getElementById('mapDetail')),
     cards:sky?sky.querySelectorAll('.v2-card').length:0,
     fits:!!sheet&&sheet.scrollHeight<=sheet.clientHeight+1&&bottom<=(nav&&!nav.hidden?nav.getBoundingClientRect().top:innerHeight)+1,
     states:[...(sky?.querySelectorAll('.v2-card')??[])].map(c=>c.dataset.state),
     percents:[...(sky?.querySelectorAll('.v2-card-percent')??[])].map(c=>c.textContent),
     notice:!document.getElementById('adventureNotice')?.hidden}})()`);

const results = [];
try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Network.setBlockedURLs', { urls: ['*supabase*'] });
  for (const [width, height] of [
    [360, 640],
    [390, 844],
  ]) {
    await open({ width, height });
    let s = await state();
    assert.equal(s.ux, 'v2', 'the grant and the stored choice render V2');
    assert.equal(s.map, true, 'D6: V2 arrives in Mon ciel');
    assert.equal(s.sky && !s.v1 && !s.detail, true, 'the V2 overview replaces the V1 pages');
    const expected = await evaluate(
      `document.getElementById('v2Sky').querySelectorAll('[data-constellation-id]').length`,
    );
    assert(s.cards >= 1 && s.cards === expected, 'one card per catalogue constellation');
    assert.equal(s.fits, true, 'D30: Mon ciel fits ' + width + 'x' + height + ' without scrolling');
    assert(
      s.percents.every((p) => /^\d{1,3} %$/.test(p)),
      'every card shows its percentage: ' + s.percents,
    );
    assert(s.states.includes('active') || s.states.includes('complete'), 'progress is reflected');
    await evaluate(`document.querySelector('#v2Sky .v2-sky-badges').click()`);
    await sleep(100);
    assert.equal(
      await evaluate(`document.querySelectorAll('#v2Sky .v2-card-badges').length`),
      s.cards,
      'D1: the Badges view adds the four counters per card',
    );
    assert.equal((await state()).fits, true, 'the Badges view also fits ' + width + 'x' + height);
    await evaluate(`document.querySelector('#v2Sky .v2-sky-badges').click()`);
    await evaluate(`document.querySelector('#v2Sky .v2-card[aria-disabled="false"]').click()`);
    await sleep(200);
    s = await state();
    assert.equal(s.detail && !s.sky, true, 'a card opens the constellation detail');
    await evaluate(`document.getElementById('constellationBack').click()`);
    await sleep(150);
    s = await state();
    assert.equal(s.sky && !s.detail, true, 'back returns to the V2 overview');
    results.push({ width, height, cards: s.cards, fits: true });
  }
  // D18: stepping to a locked adventure opens its offer, the page stays.
  let locked = false;
  for (let i = 0; i < 12 && !locked; i++) {
    const moved = await evaluate(
      `(()=>{const next=document.querySelector('#v2Sky [data-v2-step="1"]');if(!next||next.disabled)return false;next.click();return true})()`,
    );
    if (!moved) break;
    await sleep(150);
    locked = (await state()).notice;
  }
  assert.equal(locked, true, 'a locked adventure opens the shop');
  results.push({ lockedAdventureShop: true });
  // Without the grant the same stored choice stays inert.
  await open({ width: 390, height: 844, grant: false });
  const v1 = await state();
  assert.equal(v1.ux, 'v1');
  assert.equal(v1.sky, false);
  results.push({ withoutGrant: 'v1' });
  assert.deepEqual(errors, []);
  if (process.argv[2])
    fs.writeFileSync(process.argv[2], JSON.stringify({ results, physicalDevice: false }, null, 2));
  console.log(JSON.stringify(results));
} finally {
  await send('Browser.close').catch(() => {});
}

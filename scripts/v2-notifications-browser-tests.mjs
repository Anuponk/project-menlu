// #1101 §3 · V2 bell on a phone: several active notifications, open one, set one aside by
// a horizontal swipe and one with the accessible button, then zero (neutral bell), a reload
// and a new arrival (bell lit again). No accept, decline or delete is ever sent.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { connectBrowser, navigateAndWait, acknowledgeLearningMilestones } from './cdp-client.mjs';
import { BASE, fixture } from './v2-browser-fixture.mjs';

const { send, evaluate, errors } = await connectBrowser();
await send('Page.enable');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
// Social reads served by the mocked client: one friend request, one received
// challenge, one unread result. window.__social can gain a new event later.
const social = `(()=>{
  window.__social={friends:[{nickname:'Ami Alpha',state:'incoming',since:'2026-11-29T10:00:00Z'}],
   received:[{challenge_id:'c-recv',status:'pending',sender:'Bea',created_at:'2026-11-29T11:00:00Z'}],
   sent:[{challenge_id:'c-sent',unread_count:1,created_at:'2026-11-28T09:00:00Z',participants:[{name:'Cyr',status:'completed',completed_at:'2026-11-29T12:00:00Z'}]}]};
  window.__writes=[];
  if(localStorage.getItem('test:report')==='1')window.__social.report=true;
  if(localStorage.getItem('test:podium')==='1'){window.__social.friends=[];window.__social.received=[];window.__social.sent=[];window.__social.podium=[
   {id:'m11',scope:'chapter',chapterId:'chapter-01',at:new Date(Date.now()-60000).toISOString(),oldPlace:null,newPlace:2},
   {id:'m10',scope:'adventure',adventureId:'base-real-sky',at:new Date(Date.now()-120000).toISOString(),oldPlace:2,newPlace:1},
   {id:'m9',scope:'adventure',adventureId:'base-real-sky',at:new Date(Date.now()-600000).toISOString(),oldPlace:1,newPlace:2}]}
  const make=window.supabase.createClient;
  const mocked={createClient:(...args)=>{const client=make(...args),rpc=client.rpc;
   client.rpc=async(name,params)=>{
    if(/respond|remove|decline|accept|delete|mark|abandon/.test(name))window.__writes.push(name);
    if(name==='lumen_friend_list')return {data:window.__social.friends};
    if(name==='lumen_challenge_inbox')return {data:{received:window.__social.received,sent:[]}};
    if(name==='lumen_list_quest_challenges_v2')return {data:window.__social.sent};
    // #1413: podium moves, when the test asks for them.
    if(name==='lumen_adventure_podium_v1')return {data:{enabled:true,events:window.__social.podium||[]}};
    // #1415: « Mes signalements »: the summary names the latest unread answer.
    if(name==='lumen_my_feedback'){window.__reportReads=(window.__reportReads||0)+1;const r=!!window.__social.report;
     if(params?.p_summary)return {data:{unread:r?1:0,latest_answer_at:r?'2026-11-29T13:00:00Z':null,items:[]}};
     if(params?.p_mark_read)window.__social.report=false;
     return {data:{unread:0,items:[{id:41,kind:'bug',status:'answered',created_at:'2026-11-29T08:00:00Z',message:'Bloqué',unread:r,thread:[{by:'admin',body:'Corrigé',at:'2026-11-29T13:00:00Z'}]}]}}}
    return rpc(name,params)};
   return client}};
  // The vendored SDK script assigns the global; keep the mocked client in place.
  Object.defineProperty(window,'supabase',{configurable:true,get:()=>mocked,set:()=>{}});
})();`;
async function open({ width = 360, height = 640, keep = false } = {}) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, mobile: true, deviceScaleFactor: 1 });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const base = fixture(true, null, undefined, false, 'fr');
  const source = (keep ? base.replace('localStorage.clear();', '') : base) + social;
  const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', { source });
  await navigateAndWait({ send, evaluate }, 'Page.navigate', { url: BASE });
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  await sleep(1500);
  await acknowledgeLearningMilestones(evaluate).catch(() => {});
}
const bell = () =>
  evaluate(`(()=>{const b=document.getElementById('v2Bell');return {lit:b.classList.contains('is-active'),
    count:b.querySelector('.v2-bell-count').textContent,label:b.getAttribute('aria-label')}})()`);
const rows = () =>
  evaluate(
    `[...document.querySelectorAll('#socialNotificationsList .social-notification')].map(r=>r.dataset.kind)`,
  );
const openBell = async () => {
  await evaluate(`document.getElementById('v2Bell').click()`);
  await sleep(400);
};
const swipe = async (kind, dx = -160, dy = 4) => {
  const r = await evaluate(`(()=>{const e=document.querySelector('#socialNotificationsList [data-kind="${kind}"]').getBoundingClientRect();
    return {x:e.left+e.width*0.7,y:e.top+e.height/2}})()`);
  const point = (x, y) => [{ x, y, id: 1 }];
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(r.x, r.y) });
  for (let i = 1; i <= 8; i++)
    await send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: point(r.x + (dx * i) / 8, r.y + (dy * i) / 8),
    });
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(300);
};

try {
  await open();
  assert.equal(await evaluate("document.documentElement.dataset.ux"), 'v2');
  // Several notifications: lit bell with the active count.
  assert.deepEqual(await bell(), { lit: true, count: '3', label: (await bell()).label });
  await openBell();
  assert.deepEqual(
    (await rows()).sort(),
    ['challenge-received', 'challenge-result', 'friend-request'],
    'the three active notifications are listed',
  );
  // A vertical stroke scrolls/keeps the row; it never sets it aside.
  await swipe('friend-request', 6, -120);
  assert.equal((await rows()).length, 3, 'vertical movement keeps every notification');
  // A tap opens the destination (friends screen) and leaves the active list.
  await evaluate(`document.querySelector('#socialNotificationsList [data-kind="friend-request"]').click()`);
  await sleep(400);
  assert.equal(await evaluate(`!document.getElementById('friendsModal')?.hidden`), true, 'tap opens the friends screen');
  assert.equal((await bell()).count, '2');
  await evaluate(`document.getElementById('friendsClose')?.click()`);
  await openBell();
  assert.deepEqual((await rows()).sort(), ['challenge-received', 'challenge-result']);
  // A horizontal swipe sets the received challenge aside unopened.
  const href = await evaluate('location.href');
  await swipe('challenge-received');
  assert.equal(await evaluate('location.href'), href, 'the swipe never opens the challenge');
  assert.deepEqual(await rows(), ['challenge-result']);
  assert.deepEqual(await bell(), { lit: true, count: '1', label: (await bell()).label });
  // Navigation and reload keep the state: the bell shows 1 from the first frame.
  await evaluate(`document.querySelector('#v2Nav [data-v2-tab="sky"]').click()`);
  await sleep(300);
  assert.equal((await bell()).count, '1', 'after navigation');
  await open({ keep: true });
  assert.deepEqual(await bell(), { lit: true, count: '1', label: (await bell()).label }, 'after reload');
  // Accessible equivalent: the « Écarter » button sets the last one aside → neutral bell.
  await openBell();
  const aside = await evaluate(`(()=>{const b=document.querySelector('#socialNotificationsList .social-notification-row:has([data-kind="challenge-result"]) [data-notification-dismiss]');
    return b?{name:b.getAttribute('aria-label'),tag:b.tagName}:null})()`);
  assert.ok(aside?.name, 'each active notification has a named « Écarter » button');
  await evaluate(`document.querySelector('#socialNotificationsList [data-notification-dismiss]').click()`);
  await sleep(300);
  assert.deepEqual(await rows(), []);
  assert.deepEqual(await bell(), { lit: false, count: '', label: (await bell()).label }, 'neutral at zero');
  assert.equal(await evaluate(`!document.getElementById('socialNotificationsEmpty').hidden`), true);
  // #1416: the three notifications read stay reachable under « Déjà lues (3) », folded.
  const history = () =>
    evaluate(`(()=>{const t=document.querySelector('#socialNotificationsList .social-history-toggle'),p=document.getElementById('socialNotificationsHistory');
      return t?{text:t.textContent,expanded:t.getAttribute('aria-expanded'),hidden:p.hidden,kinds:[...p.querySelectorAll('[data-history-id]')].map(b=>b.dataset.kind),dismiss:p.querySelectorAll('[data-notification-dismiss]').length}:null})()`);
  assert.deepEqual(await history(), {
    text: 'Déjà lues (3)',
    expanded: 'false',
    hidden: true,
    kinds: ['challenge-result', 'challenge-received', 'friend-request'],
    dismiss: 0,
  });
  await evaluate(`document.querySelector('#socialNotificationsList .social-history-toggle').click()`);
  assert.equal((await history()).hidden, false, 'the history unfolds');
  assert.equal((await bell()).lit, false, 'history entries are never counted on the bell');
  await evaluate(`document.querySelector('#socialNotificationsHistory [data-kind="friend-request"]').click()`);
  await sleep(400);
  assert.equal(await evaluate(`!document.getElementById('friendsModal')?.hidden`), true, 'an entry read opens its destination again');
  await evaluate(`document.getElementById('friendsClose')?.click()`);
  await open({ keep: true });
  await openBell();
  assert.equal((await history())?.text, 'Déjà lues (3)', 'the history survives a reload');
  await open({ keep: true });
  assert.equal((await bell()).lit, false, 'still neutral after reload');
  // A new notification arrives: the bell lights up again.
  await evaluate(`window.__social.received.push({challenge_id:'c-new',status:'pending',sender:'Dan',created_at:new Date().toISOString()});
    const real=Date.now;Date.now=()=>real()+61000;window.dispatchEvent(new Event('online'));Date.now=real;`);
  await sleep(600);
  assert.deepEqual(await bell(), { lit: true, count: '1', label: (await bell()).label }, 'new arrival');
  assert.deepEqual(await evaluate('window.__writes'), [], 'no business action on the player’s behalf');
  // #1415: an answer to a report lights the bell (no dot on Mon espace), opens the
  // discussion, then leaves the bell; only the existing summary and the list are read.
  await evaluate("localStorage.setItem('test:report','1')");
  await open({ keep: true });
  await sleep(8000);
  await openBell();
  assert.deepEqual(await rows(), ['report-reply'], 'the answer is in the bell');
  assert.equal(
    await evaluate("document.querySelector('#socialNotificationsList [data-kind=\"report-reply\"] strong').textContent"),
    '1 nouvelle réponse à ton signalement',
  );
  assert.equal(await evaluate("document.getElementById('mobileAccount').hasAttribute('data-reports-unread')"), false, 'no dot');
  assert.equal(await evaluate('window.__reportReads'), 1, 'one summary read, nothing more');
  await evaluate("localStorage.removeItem('test:report')");
  await evaluate(`document.querySelector('#socialNotificationsList [data-kind="report-reply"]').click()`);
  await sleep(500);
  assert.equal(await evaluate("!document.getElementById('myReportsModal').hidden"), true, 'opens « Mes signalements »');
  assert.equal(await evaluate("!document.querySelector('.my-report .my-report-body').hidden"), true, 'on the discussion');
  await evaluate("document.getElementById('myReportsClose').click()");
  assert.equal((await bell()).lit, false, 'read: the bell is neutral again');
  results.push({ reportReply: true });
  // #1413: podium moves on the adventure and the chapter, with their arrow, their time and
  // the older one of the same ranking marked out of date; tapping opens that ranking.
  await evaluate("localStorage.setItem('test:podium','1')");
  await open({ keep: true });
  await openBell();
  const moves = await evaluate(`[...document.querySelectorAll('#socialNotificationsList [data-kind="adventure-podium"]')].map(b=>{const a=b.querySelector('.social-podium-move');
    return [a?.dataset.move,a?.getAttribute('aria-label'),getComputedStyle(a).color,b.querySelector('strong').textContent,b.querySelector('small').textContent]})`);
  assert.deepEqual(moves.map((m) => [m[0], m[1]]), [['up', 'Progression'], ['up', 'Progression'], ['down', 'Recul']], JSON.stringify(moves));
  assert.match(moves[0][3], /^Tu entres sur le podium de .+ : place n°2$/);
  assert.match(moves[1][3], /^Tu prends la 1re place de /);
  assert.equal(moves[0][2], 'rgb(70, 209, 138)', 'green up');
  assert.equal(moves[2][2], 'rgb(255, 107, 107)', 'red down');
  assert.match(moves[2][4], /plus à jour$/, 'the older move of the adventure is out of date');
  assert.doesNotMatch(moves[1][4], /plus à jour/);
  await evaluate(`document.querySelector('#socialNotificationsList [data-notification-id="adventure-podium:m11"]').click()`);
  await sleep(400);
  assert.deepEqual(
    await evaluate("({open:!document.getElementById('groupRankingModal').hidden,title:document.getElementById('groupRankingTitle').textContent})"),
    { open: true, title: 'Classement du chapitre' },
    'a chapter move opens the chapter ranking',
  );
  await evaluate("document.getElementById('groupRankingClose').click();localStorage.removeItem('test:podium')");
  results.push({ podiumMoves: true });
  results.push({ several: true, tapConsults: true, swipeAside: true, verticalKept: true, accessibleAside: true, navigation: true, reload: true, zeroNeutral: true, newArrival: true, readHistory: true });
  assert.deepEqual(errors, []);
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ results, physicalDevice: false }, null, 2));
  console.log(JSON.stringify(results));
} finally {
  await send('Browser.close').catch(() => {});
}

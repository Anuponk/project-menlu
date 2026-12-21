// #1323 · « Le défi d’hier » when Lumen is never closed. The game's own wiring, a
// signed-in profile, a fictitious daily backend and a controlled clock and visibility:
// night in the background, several days, midnight (Paris) with Lumen in front, a quest
// left or under way, an open window, failed or offline resume, today already started,
// Monday's order. Nothing reads a real account; no physical device is simulated.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { connectBrowser, navigateAndWait } from './cdp-client.mjs';
import { BASE, dailyQuest } from './v2-browser-fixture.mjs';
import { masteryFixture } from './fixtures/mastery-states.mjs';

const { send, evaluate, errors } = await connectBrowser();
await send('Page.enable');
await send('Network.enable');
await send('Network.setBlockedURLs', { urls: ['*supabase.co*'] });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const results = [];

// The clock and the visibility a phone gives a page, under the suite's control.
const device = (iso) => `(()=>{
 const Real=Date;let offset=Number(sessionStorage.getItem('__offset')??Real.parse(${JSON.stringify(iso)})-Real.now());
 sessionStorage.setItem('__offset',offset);
 window.Date=class Date extends Real{constructor(...args){if(args.length)super(...args);else super(Real.now()+offset)}static now(){return Real.now()+offset}};
 window.__clock=iso=>{offset=Real.parse(iso)-Real.now();sessionStorage.setItem('__offset',offset)};
 let state='visible';
 Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>state});
 Object.defineProperty(document,'hidden',{configurable:true,get:()=>state!=='visible'});
 window.__visible=next=>{state=next?'visible':'hidden';document.dispatchEvent(new Event('visibilitychange'))};
})();`;
const server = `(()=>{
 const paris=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris'}).format(d);
 window.__daily={reads:[],fail:null,started:null,closure:false};
 const make=window.supabase.createClient;
 window.supabase.createClient=function(){const client=make.apply(this,arguments),rpc=client.rpc;
  client.rpc=async(name,args)=>{
   if(!/^lumen_daily_/.test(name))return rpc(name,args);
   const s=window.__daily,now=Date.now(),day=paris(new Date(now)); // One instant per answer, like a SQL transaction.
   s.reads.push(name==='lumen_daily_board'?args.p_day:name.replace('lumen_daily_',''));
   if(navigator.onLine===false||s.fail?.test(name))return {data:null,error:{message:'Failed to fetch'}};
   let close=Math.floor(now/60000)*60000;while(paris(new Date(close))===day)close+=60000;
   const closes_at=new Date(close).toISOString(),friends={participants:0,top:[],me:null};
   if(name==='lumen_daily_today')return {data:{enabled:true,day,quest_id:${JSON.stringify(dailyQuest.id)},grid_revision:${dailyQuest.gridRevision},server_now:new Date(now).toISOString(),closes_at},error:null};
   if(name==='lumen_daily_board'){
    const top=[['Nébula',44],['Orion',48],['Sélène',52]].map(([nickname,score],i)=>({rank:i+1,nickname,score,mine:false}));
    if(args.p_day===day)return {data:{day,final:false,closes_at,my_run:s.started===day?{day,status:'started'}:null,general:{participants:9,top,me:null},friends},error:null};
    return {data:{day:args.p_day,final:true,my_run:{day:args.p_day,status:'completed',score:61},general:{participants:31,top,me:{rank:8,score:61}},friends},error:null};
   }
   // #1393: read until the page acknowledges it, once displayed.
   if(name==='lumen_daily_recap_seen'){s.closure=false;return {data:true,error:null}}
   if(name==='lumen_daily_recap_peek'&&s.closure){
    return {data:{kind:'week_closure',day,board:{final:true,monday:'2026-12-07',participants:31,top:[{rank:1,nickname:'Nébula',score:465}],me:{rank:8,score:520}}},error:null}}
   if(name==='lumen_daily_push_v1')return {data:{version:1,available:false,dailyEnabled:false,deviceRegistered:false},error:null};
   return {data:null,error:null};
  };return client};
})();`;

const shown = "!!document.getElementById('dailyMorningRecap')";
const until = async (expression, ms = 8000) => {
  for (let waited = 0; waited < ms; waited += 100) {
    if (await evaluate(expression).catch(() => false)) return true;
    await sleep(100);
  }
  return false;
};
const period = () =>
  evaluate("document.querySelector('#dailyMorningRecap .daily-closure-period')?.textContent");
const closeRecap = () =>
  evaluate(`document.querySelector('#dailyMorningRecap [data-action="close"]').click()`);
const boards = () => evaluate('window.__daily.reads.filter(r=>/^\\d{4}/.test(r))');
const count = (name) =>
  evaluate(`window.__daily.reads.filter(r=>r===${JSON.stringify(name)}).length`);
const attempt = () => evaluate("localStorage.getItem('lumenActiveAttemptV1')").then(JSON.parse);
const tab = (name) => evaluate(`document.querySelector('#v2Nav [data-v2-tab="${name}"]').click()`);

let script = null;
// Day D, evening: the recap of the day before is seen and closed, as on any day.
async function evening(iso, { timezone = 'Europe/Paris' } = {}) {
  if (script) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: script });
  await send('Emulation.setDeviceMetricsOverride', {
    width: 412,
    height: 915,
    mobile: true,
    deviceScaleFactor: 1,
  });
  await send('Emulation.setTimezoneOverride', { timezoneId: timezone });
  await evaluate('(()=>{try{sessionStorage.clear();localStorage.clear()}catch{}})()');
  const source = device(iso) + masteryFixture('done') + ';' + server;
  script = (await send('Page.addScriptToEvaluateOnNewDocument', { source })).identifier;
  await navigateAndWait({ send, evaluate }, 'Page.navigate', { url: BASE });
  assert.equal(await until(shown), true, 'ordinary start-up still shows the recap');
  await closeRecap();
  await sleep(400);
}
const background = () => evaluate('window.__daily.reads.length=0;window.__visible(false)');
const resume = (iso) => evaluate(`window.__clock(${JSON.stringify(iso)});window.__visible(true)`);
async function startQuest() {
  await tab('play');
  await sleep(300);
  await evaluate("document.getElementById('questGo').click()");
  await sleep(300);
  const [x, y] = await evaluate(
    "(()=>{const r=document.querySelector('#board .cell').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()",
  );
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(400);
  assert.equal((await attempt()).state, 'RUNNING');
}

try {
  // A night in the background on Mon ciel; every event a phone may send on return.
  await evening('2026-12-15T20:00:00Z');
  await background();
  await evaluate(`window.__clock('2026-12-16T06:10:00Z');window.__visible(true);
    window.dispatchEvent(new Event('focus'));window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
    window.dispatchEvent(new Event('online'));window.__visible(true);window.dispatchEvent(new Event('focus'))`);
  assert.equal(await until(shown), true, 'shown after a night, without any restart');
  assert.equal(await period(), 'mardi 15 décembre');
  assert.equal(await evaluate("document.querySelectorAll('#dailyMorningRecap').length"), 1);
  assert.deepEqual(await boards(), ['2026-12-16', '2026-12-15'], 'two bounded reads');
  assert.equal(await count('today'), 1, 'today’s challenge is read again, once');
  assert.equal(await evaluate('window.lumenDiagnostics.dailyEntry().day'), '2026-12-16');
  await closeRecap();
  await background();
  await resume('2026-12-16T11:00:00Z');
  assert.equal(await until(shown, 1500), false, 'once a day');
  assert.deepEqual(await evaluate('window.__daily.reads'), [], 'and no read at all');
  await navigateAndWait({ send, evaluate }, 'Page.reload');
  assert.equal(await until(shown, 2500), false, 'not after a reload either');
  assert.deepEqual(await boards(), []);
  // Several days away: yesterday only. The recap then left open overnight is replaced.
  await background();
  await resume('2026-12-19T07:00:00Z');
  assert.equal(await until(shown), true);
  assert.equal(await period(), 'vendredi 18 décembre');
  await background();
  await resume('2026-12-20T07:00:00Z');
  assert.equal(
    await until(
      "document.querySelector('#dailyMorningRecap .daily-closure-period')?.textContent==='samedi 19 décembre'",
    ),
    true,
  );
  assert.equal(await evaluate("document.querySelectorAll('#dailyMorningRecap').length"), 1);
  results.push({ overnight: true, burst: true, onceADay: true, severalDays: true });

  // A quest started then left for Mon ciel stays paused: it no longer hides the recap.
  await evening('2026-12-15T20:00:00Z');
  await startQuest();
  await tab('sky');
  await sleep(400);
  const paused = await attempt();
  assert.equal(paused.state, 'PAUSED');
  await background();
  await resume('2026-12-16T06:10:00Z');
  assert.equal(await until(shown), true, 'a paused quest under Mon ciel does not hold it back');
  await closeRecap();
  assert.deepEqual(
    [(await attempt()).attemptId, (await attempt()).state],
    [paused.attemptId, 'PAUSED'],
    'the quest is untouched',
  );
  // On the board itself, nothing: the recap waits for Mon ciel.
  await tab('play');
  await sleep(300);
  await evaluate(
    "[...document.querySelectorAll('#v2PlayHome button')].filter(b=>b.getClientRects().length).at(-1)?.click()",
  );
  await sleep(300);
  await evaluate("document.getElementById('attemptMask')?.click()");
  assert.equal(
    await until("JSON.parse(localStorage.getItem('lumenActiveAttemptV1')).state==='RUNNING'"),
    true,
  );
  await background();
  await resume('2026-12-17T06:10:00Z');
  assert.equal(await until(shown, 2000), false, 'never over a quest');
  assert.deepEqual(await boards(), [], 'and nothing is read for it');
  await tab('sky');
  assert.equal(await until(shown), true, 'shown on the return to Mon ciel');
  assert.equal(await period(), 'mercredi 16 décembre');
  assert.equal((await attempt()).attemptId, paused.attemptId);
  // « Jouer le défi du jour » over a paused quest: the quest keeps its own save.
  await evaluate(`document.querySelector('#dailyMorningRecap [data-action="play"]').click()`);
  assert.equal(await until("document.getElementById('dailyIntro')?.hidden===false"), true);
  assert.equal((await attempt()).attemptId, paused.attemptId);
  assert.equal((await attempt()).state, 'PAUSED');
  results.push({ pausedQuest: true, questUnderWay: true, attemptKept: true });

  // An open window holds it back; closing it is enough, without any page event.
  await evening('2026-12-15T20:00:00Z');
  await evaluate("document.getElementById('rulesModal').hidden=false");
  await background();
  await resume('2026-12-16T06:10:00Z');
  assert.equal(await until(shown, 1500), false);
  assert.deepEqual(await boards(), []);
  await evaluate("document.getElementById('rulesModal').hidden=true");
  assert.equal(await until(shown), true, 'shown once the window is closed');
  results.push({ openWindow: true });

  // Midnight in Paris with Lumen in front: winter, the spring change, another time zone.
  for (const [before, timezone, label] of [
    ['2026-12-15T22:59:5', 'Europe/Paris', 'mardi 15 décembre'],
    ['2027-03-28T21:59:5', 'America/Los_Angeles', 'dimanche 28 mars'],
  ]) {
    await evening(before.slice(0, -4) + '30:00Z', { timezone });
    await background();
    await resume(before + '0Z');
    // The memoized challenge closes at midnight; its timer follows the moved clock.
    await evaluate('window.__daily.reads.length=0');
    assert.equal(await until(shown, 20000), true, 'midnight, device in ' + timezone);
    assert.equal(await period(), label);
    assert.equal(await count('today'), 1, 'one read for the new day');
  }
  await send('Emulation.setTimezoneOverride', { timezoneId: 'Europe/Paris' });
  results.push({ midnight: true, daylightSaving: true, otherTimeZone: true });

  // The radio is not back yet, then a board fails: retried shortly, never marked as seen.
  await evening('2026-12-15T20:00:00Z');
  await evaluate('window.__daily.fail=/./');
  await background();
  await resume('2026-12-16T06:10:00Z');
  await sleep(1000);
  assert.equal(await count('today'), 1, 'one attempt while the delay runs');
  assert.equal(
    await evaluate("localStorage.getItem('lumenDailyMorningV1:synthetic-frontier')"),
    '2026-12-15',
  );
  await evaluate('window.__daily.fail=/_board/');
  await sleep(2500);
  assert.deepEqual(await boards(), ['2026-12-16'], 'one failed board read');
  assert.equal(
    await evaluate("localStorage.getItem('lumenDailyMorningV1:synthetic-frontier')"),
    '2026-12-15',
  );
  await evaluate('window.__daily.fail=null');
  assert.equal(await until(shown), true, 'shown by itself once the network answers');
  // Offline: no request at all; the return of the network is enough.
  await closeRecap();
  await background();
  const network = (offline) =>
    send('Network.emulateNetworkConditions', {
      offline,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    });
  await network(true);
  await resume('2026-12-17T06:10:00Z');
  await sleep(1200);
  assert.deepEqual(await evaluate('window.__daily.reads'), []);
  await network(false);
  assert.equal(await until(shown), true, 'shown when back online');
  assert.deepEqual(await boards(), ['2026-12-17', '2026-12-16']);
  results.push({ failedResume: true, offlineResume: true });

  // Today already started, on another device then on this one.
  await evening('2026-12-15T20:00:00Z');
  await evaluate("window.__daily.started='2026-12-16'");
  await background();
  await resume('2026-12-16T06:10:00Z');
  assert.equal(await until(shown, 2000), false);
  assert.deepEqual(await boards(), ['2026-12-16'], 'yesterday is not even read');
  await evaluate(
    "localStorage.setItem('lumenDailyStartedV1',JSON.stringify({day:'2026-12-17',owner:'synthetic-frontier'}))",
  );
  await background();
  await resume('2026-12-17T06:10:00Z');
  assert.equal(await until(shown, 2000), false);
  assert.deepEqual(await boards(), [], 'this device knows: no read');
  results.push({ startedElsewhere: true, startedHere: true });

  // Monday after a Sunday evening left open: the recap, then the week closure.
  await evening('2026-12-13T20:00:00Z');
  await evaluate('window.__daily.closure=true');
  await background();
  await resume('2026-12-14T06:10:00Z');
  assert.equal(await until(shown), true);
  await sleep(600);
  assert.equal(await count('recap'), 0, 'the closure is not even asked for yet');
  await closeRecap();
  assert.equal(await until("!!document.getElementById('dailyWeekClosure')"), true);
  assert.equal(await evaluate(shown), false, 'never stacked');
  results.push({ mondayOrder: true });

  assert.deepEqual(errors, []);
  if (process.argv[2])
    fs.writeFileSync(process.argv[2], JSON.stringify({ results, physicalDevice: false }, null, 2));
  console.log(JSON.stringify(results));
} finally {
  await send('Browser.close').catch(() => {});
}

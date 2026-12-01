// #1101 · Real page on the shipped V2: « Ma semaine » opens on the provisional
// weekly chrono ranking, marks every day (✓ done, ✕ missed, nothing ahead), offers
// a Premium catch-up of a missed day (free accounts: « Découvrir Premium »),
// engages the catch-up only at the first gesture, and the closure pop-up appears
// once with its podium and a single « Jouer le défi du jour » action.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { connectBrowser, navigateAndWait, acknowledgeLearningMilestones } from './cdp-client.mjs';
import { competitionFixture } from './v2-competition-fixture.mjs';
import { BASE, dailyQuest } from './v2-browser-fixture.mjs';

const TODAY = '2026-12-10',
  MISSED = '2026-12-09';
const { send, evaluate, errors } = await connectBrowser();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(expression) {
  for (let i = 0; i < 120; i++) {
    if (await evaluate(expression)) return;
    await sleep(50);
  }
  throw Error('Timed out: ' + expression);
}
const time = (s) => s;
// Weekly totals and daily times as in the validated mock-ups.
const weekRows = [
  ['Nébula', 253], ['Orion', 269], ['Sélène', 276], ['Vega', 287], ['Nova', 298], ['Mira', 310],
  ['Sirius', 321], ['Altair', 330], ['Lyra', 342], ['Deneb', 351], ['Rigel', 360], ['Capella', 371],
];
const dayRows = [
  ['Orion', 43], ['Nébula', 46], ['Vega', 49], ['Sélène', 54], ['Mira', 57], ['Nova', 61], ['Sirius', 65],
  ...Array.from({ length: 24 }, (_, i) => ['Étoile ' + (i + 8), 66 + i * 2]),
];
function source({ premium = true, closure = false, locale = 'fr' } = {}) {
  const handlers = `
    if(name==='lumen_daily_week'){
      const days=['2026-12-07','2026-12-08','2026-12-09','2026-12-10','2026-12-11','2026-12-12','2026-12-13'];
      const catchup=JSON.parse(localStorage.getItem('__catchupRun')||'null');
      return {data:{monday:'2026-12-07',scoring:'chrono',closed:false,premium:${premium},required:4,completed:catchup?.status==='completed'?4:3,
        closes_at:'2026-12-13T23:00:00Z',days:days.map((day,i)=>i>3?{day,state:'future'}:i===2?
          (catchup?{day,state:catchup.status,run:catchup,catchup_open:catchup.status==='started'}:{day,state:'missed',final:true,catchup_open:true}):
          {day,state:'completed',final:i<3,run:{score:40+i*3}})}};
    }
    if(name==='lumen_daily_board'){
      (window.__boardRequests??=[]).push(args.p_day);
      // As in production: a day ahead of the Paris day has no board, and a failure can be forced.
      if(args.p_day>'${TODAY}'||window.__failBoard)return {error:{message:args.p_day>'${TODAY}'?'daily_unavailable':'network'}};
    }
    if(name==='lumen_daily_board'&&args.p_day==='${MISSED}'){
      return {data:{day:args.p_day,final:true,closes_at:'2026-12-09T23:00:00Z',my_run:JSON.parse(localStorage.getItem('__catchupRun')||'null'),general:{participants:31,top:[],me:null},friends:{participants:4,top:[],me:null}}};
    }
    if(name==='lumen_competition_ranking'&&(args.p_kind==='week'||args.p_day==='${MISSED}')){
      (window.__competitionRequests??=[]).push(args);
      const source=args.p_kind==='week'?${JSON.stringify(weekRows)}:${JSON.stringify(dayRows)};
      const rows=source.map(([nickname,score],i)=>({position:i+1,place:i+1,nickname,score,points:null,quests:null,mine:false,virtual:false}));
      return {data:{kind:args.p_kind,scope:args.p_scope,scoringVersion:2,scoring:'chrono',provisional:args.p_kind==='week',participants:rows.length,realParticipants:rows.length,
        top:rows.slice(0,3),personal:null,rows:rows.slice(args.p_offset,args.p_offset+args.p_limit),offset:args.p_offset,more:args.p_offset+args.p_limit<rows.length}};
    }
    if(name==='lumen_daily_catchup'){
      if(!${premium})return {error:{message:'premium_required'}};
      window.__catchupReads=(window.__catchupReads||0)+1;
      return {data:{day:args.p_day,quest_id:'${dailyQuest.id}',grid_revision:${dailyQuest.gridRevision},catchup:true,closes_at:'2026-12-13T23:00:00Z',server_now:new Date().toISOString(),run:JSON.parse(localStorage.getItem('__catchupRun')||'null')}};
    }
    if(name==='lumen_daily_catchup_begin'){
      localStorage.setItem('__catchupBegins',String(Number(localStorage.getItem('__catchupBegins')||0)+1));
      const run=JSON.parse(localStorage.getItem('__catchupRun')||'null')??{day:args.p_day,status:'started',operation_id:args.p_operation_id,started_at:new Date().toISOString(),catchup:true};
      localStorage.setItem('__catchupRun',JSON.stringify(run));
      return {data:{...run,server_now:new Date().toISOString(),closes_at:'2026-12-13T23:00:00Z'}};
    }
    if(name==='lumen_daily_finish'&&args.p_day==='${MISSED}'){
      const run={...JSON.parse(localStorage.getItem('__catchupRun')),status:args.p_status,score:args.p_seconds};
      localStorage.setItem('__catchupRun',JSON.stringify(run));return {data:run};
    }
    if(name==='lumen_daily_recap'){
      window.__recapReads=(window.__recapReads||0)+1;
      if(!${closure}||localStorage.getItem('__closureSeen'))return {data:null};
      localStorage.setItem('__closureSeen','1');
      return {data:{kind:'week_closure',day:'2026-11-30',board:{final:true,monday:'2026-11-30',participants:31,
        top:[{rank:1,nickname:'Nébula',score:465},{rank:2,nickname:'Orion',score:478},{rank:3,nickname:'Sélène',score:486}],me:{rank:8,score:520}}}};
    }
  `;
  const base = competitionFixture(locale, true, TODAY);
  const marker = "if(name==='lumen_competition_ranking'){";
  return base.replace(marker, handlers + marker);
}
let installed = null;
async function open(options = {}, width = 390, height = 844) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, mobile: true, deviceScaleFactor: 1 });
  if (installed) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: installed });
  await evaluate(
    `(()=>{try{for(const k of ['__competitionSeeded','__dailyRun','__dailyBegins','__catchupRun','__catchupBegins','__closureSeen'])localStorage.removeItem(k)}catch{}})()`,
  );
  installed = (await send('Page.addScriptToEvaluateOnNewDocument', { source: source(options) })).identifier;
  await navigateAndWait({ send, evaluate }, 'Page.navigate', { url: BASE });
  await sleep(1400);
  await acknowledgeLearningMilestones(evaluate);
}
const dir = process.env.LUMEN_WEEK_CAPTURE_DIR;
async function capture(name) {
  if (!dir) return;
  fs.mkdirSync(dir, { recursive: true });
  await sleep(300);
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(dir + '/' + name + '.png', Buffer.from(data, 'base64'));
}
const click = async (selector) => {
  await evaluate('document.querySelector(' + JSON.stringify(selector) + ').click()');
  await sleep(150);
};
const settled = () => waitFor(`document.querySelector('#v2Competition .v2-competition-board')?.getAttribute('aria-busy')==='false'`);
const tab = async () => {
  await click('#v2Nav [data-v2-tab="rankings"]');
  await settled();
};
const results = [];
try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Network.setBlockedURLs', { urls: ['*supabase*'] });
  for (const [width, height] of [
    [390, 844],
    [360, 640],
  ]) {
    // 01 · Défis opens on today's challenge; the week's provisional chrono ranking is
    // one tap away.
    await open({}, width, height);
    await tab();
    assert.equal(
      await evaluate("document.querySelector('[data-competition-week]').getAttribute('aria-pressed')"),
      'false',
      'Défis opens on the day',
    );
    await click('[data-competition-week]');
    await settled();
    const week = await evaluate(`(()=>{const sheet=document.querySelector('.v2-competition-sheet'),q=s=>sheet.querySelector(s);
      return {weekly:q('[data-competition-week]').getAttribute('aria-pressed'),title:q('.v2-competition-heading h3').textContent,
       provisional:!!q('[data-provisional]'),marks:[...sheet.querySelectorAll('[data-daily-day]')].map(b=>b.dataset.mark||''),
       progress:q('.v2-week-progress')?.textContent,caption:q('.v2-competition-caption')?.textContent,
       podium:[...sheet.querySelectorAll('.lumen-podium .ranking-time')].map(e=>e.textContent),
       period:document.querySelector('.v2-period-label')?.textContent,
       arrows:[...document.querySelectorAll('.v2-period .v2-sky-step')].map(b=>Math.round(b.getBoundingClientRect().width))}})()`);
    assert.equal(week.weekly, 'true', 'the week ranking is selected');
    assert.equal(week.title, 'Classement général');
    assert.equal(week.provisional, true, '« Provisoire » during the week');
    assert.deepEqual(week.marks, ['done', 'done', 'missed', 'done', '', '', ''], 'check, cross, nothing ahead');
    assert.match(week.progress, /3 \/ 4.*terminés.*Non classé pour l’instant.*Il te manque mercredi/s);
    assert.equal(week.caption, '12 joueurs classés · cumul des chronos officiels');
    assert.deepEqual(week.podium, ['4:29', '4:13', '4:36'], 'cumulated official times on the podium');
    assert.equal(week.period, '7–13 déc.');
    assert(week.arrows.every((w) => w >= 36), 'previous/next arrows are large: ' + week.arrows);
    assert.equal(await evaluate(`document.querySelector('.v2-competition-sheet').textContent.includes('indisponible')`), false);
    await capture(`01-semaine-provisoire-${width}`);

    // 02 · Missed day, Premium: « Rattrapage Premium » without the old sentence.
    await click(`[data-daily-day="${MISSED}"]`);
    await settled();
    const missed = await evaluate(`(()=>{const sheet=document.querySelector('.v2-competition-sheet');return {title:sheet.querySelector('.v2-competition-heading h3').textContent,
      chip:sheet.querySelector('.v2-competition-chip')?.textContent,card:sheet.querySelector('.v2-catchup')?.textContent,
      action:sheet.querySelector('[data-competition-catchup]')?.dataset.competitionCatchup,caption:sheet.querySelector('.v2-competition-caption')?.textContent,
      weekly:sheet.querySelector('[data-competition-week]').getAttribute('aria-pressed')}})()`);
    assert.match(missed.title, /^mercredi 9 décembre$/i);
    assert.equal(missed.chip, 'Défi manqué');
    assert.match(missed.card, /Rattrapage Premium.*Rattraper le défi.*Jusqu’à dimanche à minuit, heure de Paris\./s);
    assert.doesNotMatch(missed.card, /pas commencé/);
    assert.equal(missed.action, 'premium');
    assert.equal(missed.caption, '31 joueurs classés · chrono officiel');
    assert.equal(missed.weekly, 'false', 'the choice updates the ranking in place');
    await capture(`02-jour-manque-premium-${width}`);

    // 03 · Free account: « Rattrapable avec Premium » and the existing offer.
    await open({ premium: false }, width, height);
    await tab();
    await click(`[data-daily-day="${MISSED}"]`);
    await settled();
    const free = await evaluate(`(()=>{const c=document.querySelector('.v2-catchup');return {text:c?.textContent,action:c?.querySelector('[data-competition-catchup]')?.dataset.competitionCatchup}})()`);
    assert.match(free.text, /Rattrapable avec Premium.*Découvrir Premium.*Jusqu’à dimanche à minuit/s);
    assert.doesNotMatch(free.text, /pas commencé/);
    assert.equal(free.action, 'offer');
    await capture(`03-jour-manque-gratuit-${width}`);
    await click('[data-competition-catchup="offer"]');
    assert.equal(await evaluate(`Number(window.__catchupReads||0)`), 0, 'free accounts never open the grid');
    results.push({ width, provisional: true, marks: true, premiumOffer: true, freeOffer: true });
  }

  // 03b · #1152: a day ahead is « pas encore ouvert » with « Retour », never a failed
  // ranking to retry. Nothing is read or begun for it; the week and filters stay.
  for (const [locale, copy, back] of [
    ['fr', 'Ce défi n’est pas encore ouvert. Reviens plus tard.', 'Retour'],
    ['en', 'This challenge is not open yet. Come back later.', 'Back'],
    ['es', 'Este desafío aún no está abierto. Vuelve más tarde.', 'Volver'],
  ]) {
    await open({ locale });
    await tab();
    await click('.v2-ranking-tabs.is-scope button:nth-child(2)');
    await settled();
    await evaluate('window.__boardRequests=[];window.__competitionRequests=[]');
    const futureState = () =>
      evaluate(`(()=>{const sheet=document.querySelector('.v2-competition-sheet'),n=sheet.querySelector('[data-competition-future]');
        return {day:n?.dataset.competitionFuture??null,copy:n?.querySelector('p')?.textContent??null,
          buttons:n?[...n.querySelectorAll('button')].map(b=>b.textContent):[],retry:!!sheet.querySelector('.v2-retry'),
          board:!!sheet.querySelector('.v2-competition-board'),play:!!sheet.querySelector('[data-competition-play],[data-competition-catchup],[data-competition-training]'),
          text:sheet.textContent,focus:document.activeElement?.dataset.competitionFutureBack==='true',
          pressed:[...sheet.querySelectorAll('[data-daily-day][aria-pressed="true"]')].map(b=>b.dataset.dailyDay),
          weekly:sheet.querySelector('[data-competition-week]').getAttribute('aria-pressed'),
          scope:[...sheet.querySelectorAll('.is-scope button')].map(b=>b.getAttribute('aria-pressed')),
          period:document.querySelector('.v2-period-label')?.textContent,
          boards:(window.__boardRequests||[]).filter(d=>d>'${TODAY}'),rankings:(window.__competitionRequests||[]).filter(a=>a.p_day>'${TODAY}').length,
          begins:Number(localStorage.getItem('__dailyBegins')||0)+Number(localStorage.getItem('__catchupBegins')||0)}})()`);
    const period = (await futureState()).period;
    for (const [day, weekly] of [
      ['2026-12-11', false],
      ['2026-12-13', true],
    ]) {
      if (weekly) {
        await click('[data-competition-week]');
        await settled();
      }
      await click(`[data-daily-day="${day}"]`);
      await waitFor(`!!document.querySelector('[data-competition-future="${day}"]')`);
      const future = await futureState();
      assert.equal(future.copy, copy, locale + ' copy');
      assert.deepEqual(future.buttons, [back], 'a single « Retour »');
      assert.equal(future.retry, false, 'not an error to retry');
      assert.equal(future.board, false, 'no ranking for a day not open');
      assert.equal(future.play, false, 'nothing to play');
      assert.doesNotMatch(future.text, /indisponible|unavailable|no disponible/i);
      assert.equal(future.focus, true, '« Retour » takes the focus');
      assert.deepEqual(future.pressed, [day]);
      assert.deepEqual(future.boards, [], 'no day board requested ahead of the Paris day');
      assert.equal(future.rankings, 0, 'no ranking requested ahead of the Paris day');
      assert.equal(future.begins, 0, 'no attempt begun');
      if (locale === 'fr') await capture(`03b-jour-futur-${day}`);
      await click('[data-competition-future-back]');
      await settled();
      const returned = await futureState();
      assert.equal(returned.day, null);
      assert.equal(returned.weekly, String(weekly), 'back to the view shown before');
      assert.deepEqual(returned.pressed, weekly ? [] : [TODAY]);
      assert.deepEqual(returned.scope, ['false', 'true'], 'the friends filter is kept');
      assert.equal(returned.period, period, 'the week is kept');
      assert.equal(returned.begins, 0);
    }
  }
  // A real failure on an available day still offers « Réessayer ».
  await evaluate('window.__failBoard=true');
  await click('[data-daily-day="2026-12-08"]');
  await waitFor(`!!document.querySelector('.v2-competition-sheet .v2-retry')`);
  assert.equal(await evaluate(`!!document.querySelector('[data-competition-future]')`), false);
  await evaluate('window.__failBoard=false');
  await click('.v2-competition-sheet .v2-retry');
  await settled();
  assert.deepEqual(
    await evaluate(`[...document.querySelectorAll('[data-daily-day][aria-pressed="true"]')].map(b=>b.dataset.dailyDay)`),
    ['2026-12-08'],
    '« Réessayer » reloads the available day',
  );
  results.push({ futureDay: true, futureLocales: 3, retryKept: true });

  // 04 · Catch-up: opening is free, the first gesture engages the only attempt.
  await open();
  await tab();
  await click(`[data-daily-day="${MISSED}"]`);
  await settled();
  await click('[data-competition-catchup="premium"]');
  await waitFor("document.body.classList.contains('daily-mode')");
  await acknowledgeLearningMilestones(evaluate);
  assert.equal(await evaluate("Number(localStorage.getItem('__catchupBegins')||0)"), 0, 'opening does not engage');
  assert.match(await evaluate('location.search'), /catchup=2026-12-09/);
  await click('#attemptMask');
  await waitFor("Number(localStorage.getItem('__catchupBegins')||0)===1");
  assert.equal(await evaluate("JSON.parse(localStorage.getItem('__catchupRun')).catchup"), true);
  assert.equal(await evaluate("Number(localStorage.getItem('__dailyBegins')||0)"), 0, 'today stays untouched');
  await evaluate(
    '(()=>{const d=lumenDiagnostics.snapshot();lumenDiagnostics.setBoard(d.puz.sol.map(c=>Array.from({length:d.n},(_,i)=>i===c?2:0)))})()',
  );
  await waitFor("JSON.parse(localStorage.getItem('__catchupRun')).status==='completed'");
  await waitFor("!document.getElementById('v2Competition').hidden");
  await settled();
  assert.equal(await evaluate(`document.querySelector('[data-daily-day="${MISSED}"]').dataset.mark`), 'done');
  assert.equal(await evaluate(`!!document.querySelector('[data-competition-training]')`), false, 'a catch-up offers no training');
  await capture('04-rattrapage-termine-390');
  results.push({ catchupFirstGesture: true, catchupCounted: true });

  // 05 · Closure pop-up over Mon ciel: the real recap scheduler and pop-up module in
  // the page (the fixture backend does not hydrate a cloud profile). The server
  // watermark answers once; the scheduler shows it once; « Jouer » hands off.
  for (const [width, height] of [
    [390, 844],
    [360, 640],
  ]) {
    await open({}, width, height);
    await waitFor("!document.getElementById('mapModal').hidden");
    const closure = await evaluate(
      `(async()=>{
      const {setupDailyRecaps}=await import('/src/ui/daily-recaps.js');
      const {createTranslator}=await import('/src/ui/i18n.js');
      let reads=0,played=0,served=false;const client={};
      const board={final:true,monday:'2026-12-07',participants:31,top:[{rank:1,nickname:'Nébula',score:465},{rank:2,nickname:'Orion',score:478},{rank:3,nickname:'Sélène',score:486}],me:{rank:8,score:520}};
      const recap=setupDailyRecaps({document,context:()=>({owner:'closure-owner',client,day:'2026-12-14',safe:true}),
        read:async()=>{reads++;if(served)return null;served=true;return {kind:'week_closure',day:'2026-12-07',board}},
        t:createTranslator({locale:'fr'}).t,locale:()=>'fr',formatDuration:s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0'),
        playDaily:()=>played++});
      await recap.wake();
      const r=document.getElementById('dailyWeekClosure');
      const card=r.querySelector('.daily-closure-card').getBoundingClientRect(),cross=r.querySelector('.daily-closure-close').getBoundingClientRect();
      window.__closureCheck={recap,get played(){return played},get reads(){return reads}};
      return {text:r.textContent,buttons:[...r.querySelectorAll('button')].map(b=>b.dataset.action).sort(),
        focus:r.contains(document.activeElement),fits:card.top>=0&&card.bottom<=innerHeight&&card.width<=innerWidth,
        cross:cross.right>card.right-34&&cross.top<card.top+34,podium:[...r.querySelectorAll('.ranking-time')].map(e=>e.textContent)};
    })()`,
      true,
    );
    assert.match(closure.text, /La semaine est terminée !/);
    assert.match(closure.text, /7–13 décembre/);
    assert.match(closure.text, /Bravo, tu finis 8e !/);
    assert.deepEqual(closure.podium, ['7:58', '7:45', '8:06'], 'cumulated times, podium order 2-1-3');
    assert.match(closure.text, /Chronos cumulés sur les sept défis/);
    assert.deepEqual(closure.buttons, ['close', 'play'], 'a cross and one action');
    assert.equal(closure.focus, true);
    assert.equal(closure.fits, true, 'fits ' + width + 'x' + height);
    assert.equal(closure.cross, true, 'cross at the top right');
    await capture(`05-cloture-${width}`);
    const after = await evaluate(`(async()=>{
      document.querySelector('#dailyWeekClosure [data-action="play"]').click();
      const gone=!document.getElementById('dailyWeekClosure');
      await window.__closureCheck.recap.wake();
      return {gone,played:window.__closureCheck.played,again:!!document.getElementById('dailyWeekClosure')}})()`, true);
    assert.deepEqual(after, { gone: true, played: 1, again: false }, 'shown once; « Jouer le défi du jour »');
  }
  // A week without podium invents nothing.
  const empty = await evaluate(`(async()=>{
    const {createWeekClosure}=await import('/src/ui/daily-recaps.js');const {createTranslator}=await import('/src/ui/i18n.js');
    const v=createWeekClosure(document,{kind:'week_closure',day:'2026-12-07',board:{final:true,top:[],me:null}},{t:createTranslator({locale:'fr'}).t,locale:()=>'fr',formatDuration:String,onClose(){},onPlay(){}});
    return {text:v.root.textContent,podium:!!v.root.querySelector('.lumen-podium')}})()`, true);
  assert.match(empty.text, /Personne n’a terminé les sept défis/);
  assert.doesNotMatch(empty.text, /Bravo/);
  assert.equal(empty.podium, false);
  results.push({ closureOnce: true, playDaily: true, emptyWeek: true });
  assert.deepEqual(errors, []);
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ results, physicalDevice: false }, null, 2));
  console.log(JSON.stringify(results));
} finally {
  await send('Browser.close').catch(() => {});
}

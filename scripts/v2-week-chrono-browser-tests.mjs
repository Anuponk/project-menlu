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
const weekCard = () =>
  evaluate(`(()=>{const c=document.querySelector('[data-competition-week]'),q=s=>c.querySelector(s),box=e=>e.getBoundingClientRect();
    const cup=box(q('.v2-week-cup')),copy=box(q('.v2-week-copy')),see=box(q('.v2-week-see')),all=box(c);
    return {title:q('.v2-week-title').textContent,rank:q('.v2-week-rank').textContent,isNew:q('.v2-week-see').classList.contains('is-new'),
      buttons:c.querySelectorAll('button,a').length+(c.tagName==='BUTTON'?1:0),
      fits:cup.right<=copy.left&&copy.right<=see.left&&see.right<=all.right&&all.right<=innerWidth&&q('.v2-week-title').scrollWidth<=copy.width+1,
      gold:getComputedStyle(c).borderTopColor==='rgb(243, 206, 122)'}})()`);
// Weekly totals and daily times as in the validated mock-ups.
const weekRows = [
  ['Nébula', 253], ['Orion', 269], ['Sélène', 276], ['Vega', 287], ['Nova', 298], ['Mira', 310],
  ['Sirius', 321], ['Altair', 330], ['Lyra', 342], ['Deneb', 351], ['Rigel', 360], ['Capella', 371],
];
const dayRows = [
  ['Orion', 43], ['Nébula', 46], ['Vega', 49], ['Sélène', 54], ['Mira', 57], ['Nova', 61], ['Sirius', 65],
  ...Array.from({ length: 24 }, (_, i) => ['Étoile ' + (i + 8), 66 + i * 2]),
];
// #1324: `counted` plays a week ranked from the first finished challenge (more
// challenges first, then the smallest cumulated time); `done` is the player's count.
function source({ premium = true, closure = false, locale = 'fr', counted = false, done = 3 } = {}) {
  const handlers = `
    if(name==='lumen_daily_week'){
      const days=['2026-12-07','2026-12-08','2026-12-09','2026-12-10','2026-12-11','2026-12-12','2026-12-13'];
      const catchup=JSON.parse(localStorage.getItem('__catchupRun')||'null');
      if(${counted}&&${done}===0)return {data:{monday:'2026-12-07',scoring:'chrono',ranking_rule:'count',closed:false,premium:${premium},required:4,completed:0,
        closes_at:'2026-12-13T23:00:00Z',days:days.map((day,i)=>i>3?{day,state:'future'}:i===3?{day,state:'missed'}:{day,state:'missed',final:true,catchup_open:true})}};
      return {data:{monday:'2026-12-07',scoring:'chrono',ranking_rule:${counted}?'count':'all',closed:false,premium:${premium},required:4,completed:catchup?.status==='completed'?4:3,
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
      if(args.p_kind==='week'&&window.__weekFails)return {error:{message:'offline'}};
      const source=args.p_kind==='week'?${JSON.stringify(weekRows)}:${JSON.stringify(dayRows)};
      const extra=${counted}&&args.p_kind==='week'?Array.from({length:8},(_,i)=>['Étoile '+(i+13),0]):[];
      let rows=[...source,...extra].map(([nickname,score],i)=>({position:i+1,place:i+1,nickname,score,points:null,quests:null,mine:false,virtual:false}));
      if(${counted}&&args.p_kind==='week'){
        // Server order: four challenges ahead of three, ahead of one, whatever the time.
        const done=i=>i<5?4:i<9?3:1,seconds=i=>i<5?600+i*45:i<9?330+(i-5)*40:55+(i-9)*8;
        rows=rows.map((row,i)=>({...row,score:seconds(i),completed:done(i),required:4,mine:${done}>0&&i===6}));
      }
      return {data:{kind:args.p_kind,scope:args.p_scope,scoringVersion:2,scoring:'chrono',rule:${counted}?'count':'all',required:4,provisional:args.p_kind==='week',participants:rows.length,realParticipants:rows.length,
        top:rows.slice(0,3),personal:rows.find(r=>r.mine)??null,rows:rows.slice(args.p_offset,args.p_offset+args.p_limit),offset:args.p_offset,more:args.p_offset+args.p_limit<rows.length}};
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
    // #1393: read until the page acknowledges it, once displayed.
    if(name==='lumen_daily_recap_seen'){localStorage.setItem('__closureSeen','1');return {data:true}}
    if(name==='lumen_daily_recap_peek'){
      window.__recapReads=(window.__recapReads||0)+1;
      if(!${closure}||localStorage.getItem('__closureSeen'))return {data:null};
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
// #1598: the week is a tab of its own, without the days; « Défi du jour » brings them back.
const WEEKLY = `document.querySelector('#v2Competition [data-competition-tab="rankings"]')?.getAttribute('aria-pressed')`;
const toDay = async () => {
  if ((await evaluate(WEEKLY)) !== 'true') return;
  await evaluate(`document.querySelector('#v2Competition [data-competition-tab="day"]').click()`);
  await waitFor(`!!document.querySelector('#v2Competition [data-daily-day]')`);
};
const click = async (selector) => {
  if (selector.startsWith('[data-daily-day')) await toDay();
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
      await evaluate(WEEKLY),
      'false',
      'Défis opens on the day',
    );
    await waitFor(`!!document.querySelector('#v2Competition [data-competition-week]')`);
    const marks = await evaluate(`[...document.querySelectorAll('.v2-competition-sheet [data-daily-day]')].map(b=>b.dataset.mark||'')`);
    await click('[data-competition-week]');
    await settled();
    const week = await evaluate(`(()=>{const sheet=document.querySelector('.v2-competition-sheet'),q=s=>sheet.querySelector(s);
      return {weekly:${WEEKLY},title:q('.v2-competition-heading h3').textContent,
       provisional:!!q('[data-provisional]'),days:sheet.querySelectorAll('[data-daily-day]').length,
       progress:q('.v2-week-progress')?.textContent,caption:q('.v2-competition-caption')?.textContent,
       podium:[...sheet.querySelectorAll('.lumen-podium .ranking-time')].map(e=>e.textContent),
       period:document.querySelector('.v2-period-label')?.textContent,
       arrows:[...document.querySelectorAll('.v2-period .v2-sky-step')].map(b=>Math.round(b.getBoundingClientRect().width))}})()`);
    assert.equal(week.weekly, 'true', 'the week ranking is selected');
    assert.equal(week.title, 'Classement général');
    assert.equal(week.provisional, true, '« Provisoire » during the week');
    assert.deepEqual(marks, ['done', 'done', 'missed', 'done', '', '', ''], 'check, cross, nothing ahead');
    assert.equal(week.days, 0, 'no day above the ranking of the week');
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
      weekly:${WEEKLY}}})()`);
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

  // 03a · #1324: a week ranked from the first finished challenge. 3/4 is ranked (no
  // « Non classé »), each row shows the count then the cumulated time, in the server
  // order, on the podium, in the list and beyond the first page.
  for (const [locale, note, caption, need] of [
    ['fr', 'Plus de défis terminés d’abord. À nombre égal, le meilleur temps cumulé gagne.', '20 joueurs classés · défis terminés, puis temps cumulé', 'Termine un défi officiel pour entrer au classement.'],
    ['en', 'More completed challenges first. With the same number, the best total time wins.', '20 ranked players · completed challenges, then total time', 'Complete one official challenge to enter the ranking.'],
    ['es', 'Primero, más desafíos terminados. Con el mismo número, gana el mejor tiempo acumulado.', '20 jugadores clasificados · desafíos terminados, luego tiempo acumulado', 'Termina un desafío oficial para entrar en la clasificación.'],
  ]) {
    for (const [width, height] of locale === 'fr' ? [[390, 844], [360, 640], [320, 568]] : [[360, 640]]) {
      await open({ locale, counted: true }, width, height);
      await tab();
      // #1512: the card names the general rank of the week, before and after opening it.
      await waitFor(`document.querySelector('[data-week-rank]')?.dataset.weekRank==='ranked'`);
      const card = await weekCard();
      assert.equal(card.rank, { fr: '7e sur 20 joueurs', en: '7th of 20 players', es: '7.º de 20 jugadores' }[locale]);
      assert.equal(card.title, { fr: 'Classement de la semaine', en: 'Weekly ranking', es: 'Clasificación semanal' }[locale]);
      assert.deepEqual([card.buttons, card.fits, card.gold], [1, true, true], 'one target, nothing overlaps at ' + width + ': ' + JSON.stringify(card));
      assert.equal(card.isNew, true, '« Voir » is highlighted until the first visit');
      if (locale === 'fr') await capture(`00-carte-classement-${width}`);
      const day = await evaluate(`document.querySelector('[data-daily-day][aria-pressed="true"]').dataset.dailyDay`);
      await click('[data-competition-week]');
      await settled();
      assert.equal(await evaluate("window.__competitionRequests.filter(a=>a.p_kind==='week').length"), 1, 'the card and the ranking share one read');
      await click(`[data-daily-day="${day}"]`);
      await settled();
      assert.equal((await weekCard()).isNew, false, 'no highlight after the first visit');
      await click('[data-competition-week]');
      await settled();
      const read = () =>
        evaluate(`(()=>{const sheet=document.querySelector('.v2-competition-sheet'),q=s=>sheet.querySelector(s),box=e=>e.getBoundingClientRect();
          const values=[...sheet.querySelectorAll('.lumen-podium .ranking-time,.lumen-rank-value')];
          return {note:q('.v2-competition-note')?.textContent,progress:q('.v2-week-progress')?.textContent??null,caption:q('.v2-competition-caption')?.textContent,
            podium:[...sheet.querySelectorAll('.lumen-podium .ranking-time')].map(e=>e.textContent),
            rows:[...sheet.querySelectorAll('.lumen-rank-row')].map(e=>e.querySelector('.lumen-rank').textContent+' '+e.querySelector('.lumen-rank-value').textContent),
            mine:sheet.querySelector('.lumen-rank-row.is-mine')?.textContent??null,pinned:sheet.querySelector('.lumen-my-position')?.textContent??null,
            inside:values.every(e=>box(e).left>=0&&box(e).right<=innerWidth&&e.scrollWidth<=e.clientWidth+1),
            oneLine:values.every(e=>box(e).height<=parseFloat(getComputedStyle(e).lineHeight||'0')*1.6||box(e).height<30),
            overflow:document.documentElement.scrollWidth>innerWidth}})()`);
      const counted = await read();
      assert.equal(counted.note, note, locale + ' rule in one sentence');
      assert.equal(counted.progress, null, locale + ' 3/4 is ranked: no « Non classé »');
      assert.equal(counted.caption, caption);
      assert.deepEqual(counted.podium, ['4/4 · 10:45', '4/4 · 10:00', '4/4 · 11:30'], 'count then cumulated time, podium order 2-1-3');
      assert.match(counted.rows.join('|'), /4 4\/4 · 12:15\|5 4\/4 · 13:00\|6 3\/4 · 5:30\|7 3\/4 · 6:10/, 'four challenges ahead of three, even with a longer time: ' + counted.rows);
      assert.match(String(counted.mine), /3\/4 · 6:10/, 'the player reads their own count and time');
      assert.equal(counted.inside, true, 'values stay inside ' + width);
      assert.equal(counted.oneLine, true, 'values on one line ' + width);
      assert.equal(counted.overflow, false);
      if (locale === 'fr') await capture(`03a-classement-des-le-premier-defi-${width}`);
      if (locale === 'fr' && width === 390) {
        // Beyond the first page: one challenge, the shortest times, still behind; the
        // player's own line stays pinned with their count and time.
        await click('.v2-competition-sheet .v2-competition-pages button:last-child');
        await settled();
        const next = await read();
        assert.equal(next.rows[0], '14 1/4 · 1:27', 'second page follows the server order: ' + next.rows);
        assert.equal(next.rows.at(-1), '20 1/4 · 2:15');
        assert.match(String(next.pinned), /3\/4 · 6:10/, 'own position pinned beyond the first page');
        assert.equal(next.inside, true);
      }
    }
    // No official result yet: no rank, and the sentence says what gives one.
    await open({ locale, counted: true, done: 0 }, 360, 640);
    await tab();
    await waitFor(`document.querySelector('[data-week-rank]')?.dataset.weekRank==='unranked'`);
    assert.equal((await weekCard()).rank, { fr: 'Découvrir le classement', en: 'See how you rank', es: 'Descubrir la clasificación' }[locale]);
    // A failed read invents no rank and keeps the way in.
    await evaluate("window.__weekFails=true;document.querySelector('.v2-period .v2-sky-step').click()");
    await waitFor(`document.querySelector('[data-week-rank]')?.dataset.weekRank==='unavailable'`);
    assert.doesNotMatch((await weekCard()).rank, /[0-9]/);
    await evaluate("window.__weekFails=false;document.querySelectorAll('.v2-period .v2-sky-step')[1].click()");
    await waitFor(`document.querySelector('[data-week-rank]')?.dataset.weekRank==='unranked'`);
    await click('[data-competition-week]');
    await settled();
    const none = await evaluate(`(()=>{const p=document.querySelector('.v2-competition-sheet .v2-week-progress');return {text:p?.textContent??null,small:p?.querySelector('small')?.textContent??null}})()`);
    assert.match(String(none.text), /0 \/ 4/);
    assert.equal(none.small, need, locale + ' zero result gives no rank');
    assert.doesNotMatch(none.text, /manque|missing|falta/i, 'the missing days are no longer a condition');
    if (locale === 'fr') await capture('03a-aucun-defi-termine-360');
  }
  results.push({ countRule: true, countLocales: 3, sixOfSevenRanked: true, zeroUnranked: true });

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
          weekly:${WEEKLY},
          scope:[...sheet.querySelectorAll('.is-scope button')].map(b=>b.getAttribute('aria-pressed')),
          period:document.querySelector('.v2-period-label')?.textContent,
          boards:(window.__boardRequests||[]).filter(d=>d>'${TODAY}'),rankings:(window.__competitionRequests||[]).filter(a=>a.p_day>'${TODAY}').length,
          begins:Number(localStorage.getItem('__dailyBegins')||0)+Number(localStorage.getItem('__catchupBegins')||0)}})()`);
    const period = (await futureState()).period;
    for (const day of ['2026-12-11', '2026-12-13']) {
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
      assert.equal(returned.weekly, 'false', 'back to the day shown before');
      assert.deepEqual(returned.pressed, [TODAY]);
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
  // #1324: the closure of a week ranked from the first challenge shows the count then
  // the cumulated time, and its own sentences; the podium still fits a small screen.
  for (const [width, height] of [
    [390, 844],
    [360, 640],
    [320, 568],
  ]) {
    await open({}, width, height);
    await waitFor("!document.getElementById('mapModal').hidden");
    const counted = await evaluate(`(async()=>{
      const {createWeekClosure}=await import('/src/ui/daily-recaps.js');const {createTranslator}=await import('/src/ui/i18n.js');
      const board={final:true,rule:'count',monday:'2026-12-14',participants:31,top:[{rank:1,nickname:'Nébula',score:760,completed:7},{rank:2,nickname:'Orion',score:845,completed:7},{rank:3,nickname:'Sélène',score:570,completed:6}],me:{rank:8,score:340,completed:4}};
      const v=createWeekClosure(document,{kind:'week_closure',day:'2026-12-14',board},{t:createTranslator({locale:'fr'}).t,locale:()=>'fr',formatDuration:s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0'),onClose(){},onPlay(){}});
      document.body.append(v.root);
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const card=v.root.querySelector('.daily-closure-card').getBoundingClientRect(),values=[...v.root.querySelectorAll('.ranking-time')];
      const out={text:v.root.textContent,podium:values.map(e=>e.textContent),fits:card.top>=0&&card.bottom<=innerHeight&&card.width<=innerWidth,
        inside:values.every(e=>{const b=e.getBoundingClientRect();return b.left>=card.left&&b.right<=card.right&&e.scrollWidth<=e.clientWidth+1})};
      window.__countClosure=v.root;return out})()`, true);
    assert.deepEqual(counted.podium, ['7/7 · 14:05', '7/7 · 12:40', '6/7 · 9:30'], 'count then cumulated time');
    assert.match(counted.text, /Bravo, tu finis 8e !/);
    assert.match(counted.text, /Défis terminés, puis temps cumulé/);
    assert.doesNotMatch(counted.text, /sept défis/);
    assert.equal(counted.fits, true, 'fits ' + width + 'x' + height);
    assert.equal(counted.inside, true, 'podium values inside the card at ' + width);
    await capture(`05b-cloture-des-le-premier-defi-${width}`);
    await evaluate('window.__countClosure.remove()');
  }
  const noneRanked = await evaluate(`(async()=>{
    const {createWeekClosure}=await import('/src/ui/daily-recaps.js');const {createTranslator}=await import('/src/ui/i18n.js');
    const v=createWeekClosure(document,{kind:'week_closure',day:'2026-12-14',board:{final:true,rule:'count',top:[],me:null}},{t:createTranslator({locale:'fr'}).t,locale:()=>'fr',formatDuration:String,onClose(){},onPlay(){}});
    return v.root.textContent})()`, true);
  assert.match(noneRanked, /Personne n’a terminé de défi officiel cette semaine/);
  results.push({ closureOnce: true, playDaily: true, emptyWeek: true, closureCountRule: true });
  assert.deepEqual(errors, []);
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ results, physicalDevice: false }, null, 2));
  console.log(JSON.stringify(results));
} finally {
  await send('Browser.close').catch(() => {});
}

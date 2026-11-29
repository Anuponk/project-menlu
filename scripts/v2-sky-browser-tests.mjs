// #1081 PR 2 · Real page: the V2 Mon ciel overview under a LUMEN Lab grant and a stored
// V2 choice (fixture backend). Arrival in Mon ciel, one card per catalogue
// constellation, vertical scrolling, overview filter, detail and return, and the V1 witness.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { connectBrowser, navigateAndWait, acknowledgeLearningMilestones } from './cdp-client.mjs';
import { canonicalQuestList } from '../src/campaign/canonical-quests.js';

const { send, evaluate, errors } = await connectBrowser();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OWNER = '00000000-0000-4000-8000-000001081002';
const BASE = process.env.LUMEN_TEST_URL || 'http://127.0.0.1:8000/';
const DAY = '2026-11-28';
const dailyQuest = canonicalQuestList().find((quest) => quest.gridRevision === 2);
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
function fixture(grant, daily, variant, controlled, locale = 'fr') {
  const count = variant === 'mastered' ? 100 : variant === 'mixed' ? 34 : 12;
  const p = profile(count);
  if (variant) {
    const marks = ['autonomy', 'speed', 'noError', 'mastery'];
    p.solved = {};
    const quests = canonicalQuestList();
    const pack = quests.filter((q) => q.packId === quests[0].packId);
    const entries = [...new Set(pack.map((q) => q.constellationId))];
    for (const q of pack) {
      const index = entries.indexOf(q.constellationId);
      if (variant === 'complete' && index > 0) continue;
      if (variant === 'journey' && (index > 0 || q.position > 4)) continue;
      if (variant === 'mixed' && (index > 3 || (index === 3 && q.position > 4))) continue;
      const earned =
        variant === 'mastered' || (index === 0 && !['journey', 'complete'].includes(variant))
          ? 4
          : index === 1
            ? q.position <= 7
              ? 3
              : 2
            : index === 2
              ? 3
              : q.position <= 2
                ? 3
                : 2;
      const badges = Object.fromEntries(marks.slice(0, earned).map((key) => [key, true]));
      if (q.legacyIndex === null)
        p.canonicalQuestState[q.id] = {
          solved: true,
          version: 3,
          badges,
          officialTimes: { [q.gridRevision ?? 0]: q.position === 3 ? null : 23 + q.position * 7 },
        };
      else {
        p.solved[q.legacyIndex] = 1;
        p.performances[q.legacyIndex] = {
          version: 3,
          badges,
          officialTimes: { [q.gridRevision ?? 0]: q.position === 3 ? null : 23 + q.position * 7 },
        };
      }
    }
    p.historyBackup = { ...p.solved };
  }
  return `localStorage.clear();localStorage.setItem("lumenWelcomeDayV1",new Date().toLocaleDateString("en-CA"));localStorage.setItem('lumen.locale',${JSON.stringify(locale)});localStorage.setItem('lumenPushChoice','off');
  localStorage.setItem('lumenUxVariantV1:'+${JSON.stringify(OWNER)},'v2');
  localStorage.setItem('lumenProgressV1',${JSON.stringify(JSON.stringify(p))});for(const k of ['lumenTutorialSeen','lumenTutorialCompletedV1','lumenSkyTourSeen'])localStorage.setItem(k,'1');
  localStorage.setItem('lumenCloudOwnerId',${JSON.stringify(OWNER)});
  ${daily === 'done' ? `localStorage.setItem('lumenDailyDoneV1', JSON.stringify({day:'${DAY}',owner:'${OWNER}'}));` : ''}
  window.__controlRank=${!!controlled};if(window.__controlRank){window.__rankClockOffset=0;window.__realNow=Date.now;Date.now=()=>window.__realNow()+window.__rankClockOffset};window.__rankPending=[];window.__rankTargets=[];
  window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{user:{id:${JSON.stringify(OWNER)}}}}}),
   getUser:async()=>({data:{user:{id:${JSON.stringify(OWNER)}}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
   rpc:async(name,args)=>{if(name==='lumen_ranking_account')return {data:{nicknameRequired:false,withdrawn:false,participating:true}};
    if(name==='lumen_daily_today'&&${!!daily})return {data:{enabled:true,day:'${DAY}',quest_id:'${dailyQuest.id}',grid_revision:${dailyQuest.gridRevision},server_now:'${DAY}T12:00:00Z',closes_at:'${DAY}T23:00:00Z'}};
    if(name==='lumen_group_ranking'){
      window.__rankingReads=(window.__rankingReads||0)+1;
      window.__rankTargets.push(args.p_id);
      if(window.__controlRank)return new Promise(resolve=>window.__rankPending.push({id:args.p_id,resolve}));
      const rows=Array.from({length:20},(_,i)=>({place:i+1,points:100-i,nickname:'QA '+(i+1),mine:i===19}));
      return {data:{scoringVersion:2,participating:true,participants:rows.length,questTotal:100,top:args.p_limit?[]:rows.slice(0,3),personal:args.p_limit?null:rows[19],rows:args.p_limit?rows.slice(args.p_offset,args.p_offset+args.p_limit):[],more:args.p_offset+args.p_limit<rows.length}};
    }
    if(name==='lumen_my_quest_places')return {data:${!!variant}?Object.fromEntries(${JSON.stringify(canonicalQuestList().map((q) => [q.id, q.constellationId, q.position]))}.filter(q=>q[1]===args.p_constellation&&q[2]!==3).map(q=>[q[0],q[2]%3+1])):{}};
    if(name==='lumen_get_internal_capabilities')return {data:${grant ? "['ux_v2_preview']" : '[]'}};
    if(name==='lumen_ux_v2_access')return {data:${grant}};
    if(name==='lumen_restore_profile')return {data:${JSON.stringify(p)}};if(name==='lumen_get_progress')return {data:${JSON.stringify(Object.keys(p.solved).map((i) => ({ puzzle_id: Number(i) + 1 })))}};
    if(name==='lumen_get_engagement')return {data:[{rewarded_days:{}}]};if(name==='lumen_cas_profile')return {data:true};
    if(name==='lumen_canonical_command_version'||name==='lumen_legacy_command_version')return {error:{code:'PGRST202'},status:404};return {data:[]}}})};`;
}
async function open({
  width,
  height,
  grant = true,
  daily = null,
  variant,
  controlled = false,
  locale = 'fr',
}) {
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    mobile: width < 700,
    deviceScaleFactor: 1,
  });
  const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', {
    source: fixture(grant, daily, variant, controlled, locale),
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
     cards:sky?sky.querySelectorAll('.v2-card').length:0,mode:sky?.dataset.mode,rows:sky?sky.querySelectorAll('.v2-quest-row').length:0,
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
  await open({ width: 390, height: 804, controlled: true });
  const pair = await evaluate(
    `(async()=>{
    const {contentMapModel}=await import('./src/campaign/content.js');
    const model=contentMapModel();
    const packs=model.skies.flatMap(s=>s.packs).slice(0,2).map(p=>({...p,accessible:true,constellations:p.constellations.map(c=>({...c,accessible:true}))}));
    lumenDiagnostics.setSkyCatalogue({...model,skies:[{...model.skies[0],packs}]});
    return packs.map(p=>p.id);
  })()`,
    true,
  );
  const rankCopy = () => evaluate("v2Sky.querySelector('.v2-sky-ranking').textContent");
  assert.equal(await rankCopy(), 'Voir le classement');
  await evaluate(`v2Sky.querySelector('[data-v2-step="1"]').click()`);
  await sleep(100);
  assert.deepEqual(await evaluate('window.__rankPending.map(r=>r.id)'), pair);
  const answer = async (index, place) =>
    evaluate(`(()=>{
    const pending=window.__rankPending[${index}];
    pending.resolve({data:{scoringVersion:2,participating:true,participants:30,questTotal:100,
      personal:${place === null ? 'null' : JSON.stringify({ place, points: 10, quests: 1 })},top:[],rows:[],more:false}});
  })()`);
  await answer(1, 7);
  await sleep(60);
  assert.equal(await rankCopy(), '7e · Voir le classement');
  await answer(0, 20);
  await sleep(60);
  assert.equal(
    await rankCopy(),
    '7e · Voir le classement',
    'old adventure response cannot replace visible adventure',
  );
  await evaluate(`v2Sky.querySelector('[data-v2-step="-1"]').click()`);
  await sleep(60);
  assert.equal(await rankCopy(), '20e · Voir le classement');
  assert.equal(await evaluate('window.__rankingReads'), 2, 'return uses cache');
  await evaluate(`v2Sky.querySelector('[data-v2-step="1"]').click()`);
  await sleep(60);
  await evaluate("window.__rankClockOffset=61000;v2Sky.querySelector('.v2-sky-filter').click()");
  await sleep(60);
  assert.equal(await rankCopy(), 'Voir le classement', 'expired rank is hidden while refreshing');
  await answer(2, null);
  await sleep(60);
  assert.equal(await rankCopy(), 'Voir le classement', 'no official rank leaves usable link');
  const adventureTitle = await evaluate("v2Sky.querySelector('.v2-sky-adventure').textContent");
  await evaluate("v2Sky.querySelector('.v2-sky-ranking').click()");
  await sleep(60);
  assert.equal(
    await evaluate('window.__rankPending[3].id'),
    pair[1],
    'link opens the visible adventure',
  );
  await answer(3, null);
  await sleep(60);
  assert.equal(await evaluate("!document.getElementById('groupRankingModal').hidden"), true);
  await evaluate("document.getElementById('groupRankingClose').click()");
  assert.equal(
    await evaluate("v2Sky.querySelector('.v2-sky-adventure').textContent"),
    adventureTitle,
  );
  assert.equal(await rankCopy(), 'Voir le classement');
  await evaluate('Date.now=window.__realNow');
  results.push({
    twoAccessibleAdventures: true,
    reversedResponses: true,
    expiredRank: true,
    noRankLink: true,
    destinationAndReturn: true,
    reads: 4,
  });
  for (const [width, height] of [
    [390, 804],
    [412, 915],
  ]) {
    for (const variant of ['mixed', 'mastered']) {
      await open({ width, height, variant });
      const measure = () =>
        evaluate(`(()=>{
        const root=document.getElementById('v2Sky'), cards=[...root.querySelectorAll('.v2-card')];
        const box=root.getBoundingClientRect(), navTop=document.getElementById("v2Nav").getBoundingClientRect().top;
        return { visible:cards.filter(c=>{const r=c.getBoundingClientRect();return r.top>=box.top && r.bottom<=Math.min(box.bottom,navTop)}).length,
          top:cards[0]?.getBoundingClientRect().top, figure:cards[0]?.querySelector('svg')?.getBoundingClientRect().height,
          states:cards.map(c=>c.dataset.state), hint:getComputedStyle(root.querySelector('.v2-sky-hint')).visibility,
          pressed:root.querySelector('.v2-sky-filter').getAttribute('aria-pressed') };
      })()`);
      const first = await measure();
      const capture = async (position) => {
        if (!process.env.LUMEN_SKY_CAPTURE_DIR) return;
        const { data } = await send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(
          process.env.LUMEN_SKY_CAPTURE_DIR + '/' + variant + '-' + width + '-' + position + '.png',
          Buffer.from(data, 'base64'),
        );
      };
      assert.match(
        await evaluate("v2Sky.querySelector('.v2-sky-ranking').textContent"),
        /^20e · Voir le classement$/,
      );
      assert.equal(await evaluate('window.__rankingReads'), 1);
      await capture('open');
      results.push({ width, height, variant, visible: first.visible, figure: first.figure });
      assert.equal(first.pressed, 'false');
      assert(first.visible >= 6);
      assert(first.figure >= 60);
      assert.equal(
        first.states.filter((s) => s === 'mastered').length,
        variant === 'mastered' ? 10 : 1,
      );
      if (width === 390 && variant === 'mixed') {
        assert.equal(first.hint, 'visible');
        await sleep(5600);
        const after = await measure();
        assert.equal(after.hint, 'hidden');
        assert.equal(after.top, first.top);
      }
      await evaluate('v2Sky.scrollTop=v2Sky.scrollHeight');
      await capture('scroll');
      const beforeRank = await evaluate("v2Sky.querySelector('.v2-sky-adventure').textContent");
      await evaluate('v2Sky.scrollTop=0');
      const linkBox = await evaluate(
        "(()=>{const r=v2Sky.querySelector('.v2-sky-ranking').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()",
      );
      await send('Input.dispatchMouseEvent', {
        type: 'mousePressed',
        ...linkBox,
        button: 'left',
        clickCount: 1,
      });
      await send('Input.dispatchMouseEvent', {
        type: 'mouseReleased',
        ...linkBox,
        button: 'left',
        clickCount: 1,
      });
      await sleep(200);
      assert.equal(await evaluate("!document.getElementById('groupRankingModal').hidden"), true);
      await evaluate("document.getElementById('groupRankingClose').click()");
      assert.equal(
        await evaluate("v2Sky.querySelector('.v2-sky-adventure').textContent"),
        beforeRank,
      );
      assert.match(await evaluate("v2Sky.querySelector('.v2-sky-ranking').textContent"), /^20e/);
      assert.equal(await evaluate('document.activeElement.className'), 'v2-sky-ranking');
      assert.equal(await evaluate('window.__rankingReads'), 2);
      assert.equal(await evaluate('document.activeElement.matches(":focus-visible")'), false);
      await evaluate('v2Sky.scrollTop=0');
      await capture('rank');
      const title = await evaluate("v2Sky.querySelector('.v2-sky-adventure').textContent");
      for (const [dx, dy] of [
        [10, 160],
        [70, 100],
        [100, 0],
      ]) {
        await evaluate(`(()=>{
          const card=v2Sky.querySelector('.v2-card');
          card.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:1,clientX:40,clientY:300}));
          card.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:1,clientX:40+${dx},clientY:300+${dy}}));
          if(${dy}===0)card.click();
        })()`);
        assert.equal(await evaluate('v2Sky.dataset.mode'), 'overview');
        assert.equal(await evaluate("v2Sky.querySelector('.v2-sky-adventure').textContent"), title);
      }
      await send('Input.dispatchMouseEvent', {
        type: 'mouseWheel',
        x: 200,
        y: 400,
        deltaX: 0,
        deltaY: 150,
      });
      await sleep(100);
      assert((await evaluate('v2Sky.scrollTop')) > 0);

      if (variant === 'mastered') {
        await evaluate("v2Sky.querySelector('.v2-sky-filter').click()");
        assert.equal(await evaluate("!!v2Sky.querySelector('.v2-sky-empty')"), true);
        await evaluate("v2Sky.querySelector('.v2-sky-filter').click()");
        assert.equal((await measure()).states.length, 10);
      }
    }
  }
  // #1098: exercise an eligible quest and its real hint handler in the V2 layout.
  await open({ width: 360, height: 640 });
  await evaluate(`document.querySelector('#v2Nav [data-v2-tab="play"]').click()`);
  await sleep(250);
  // Jouer V2: no game in progress → the Jouer home; « Ouvrir la grille » shows the board.
  assert.equal(await evaluate(`!document.getElementById('v2PlayHome').hidden`), true, 'Jouer home');
  await evaluate(`document.querySelector('#v2PlayHome .v2-home-quest .v2-home-action').click()`);
  await evaluate(`(()=>{
    const go=()=>{if(!document.getElementById('questStart').hidden)document.getElementById('questGo').click()};
    go();
    lumenDiagnostics.setupQuest(13);
    go();
    document.querySelector('#board .cell').click();
  })()`);
  await sleep(200);
  const boardRect = () =>
    evaluate(
      `JSON.stringify(['board','time'].map(id=>{const r=document.getElementById(id).getBoundingClientRect();return [r.top,r.left,r.width,r.height].map(Math.round)}).concat([document.querySelector('.actions').getBoundingClientRect().top|0]))`,
    );
  const beforeHint = await boardRect();
  await evaluate(`document.getElementById('hint').click()`);
  await sleep(300);
  const clue = await evaluate(`(()=>{
    const hint=document.getElementById('hintCard'),commands=document.querySelector('.actions'),nav=document.getElementById('v2Nav');
    const copy=document.getElementById('hintCopy');
    return {copy:hint.hidden?'':copy.textContent.trim(),color:getComputedStyle(copy).color,
     after:hint.getBoundingClientRect().top>=commands.getBoundingClientRect().bottom-1,
     commands:getComputedStyle(commands).visibility,blocked:commands.inert,
     fits:hint.getBoundingClientRect().bottom<=nav.getBoundingClientRect().top+1&&document.documentElement.scrollHeight<=innerHeight+1,
     time:document.getElementById('time').textContent.trim()};
  })()`);
  // Jouer V2: the hint opens in the reserved zone; board, clock and commands do not move.
  assert.equal(await boardRect(), beforeHint, 'the hint never moves nor shrinks the board');
  // Header: « Constellation · Quête x/y » in full, the difficulty without « n × n », the
  // official clock and its reserved Rapidité band (the existing countdown, near the threshold).
  const header = await evaluate(
    `(()=>{const c=document.getElementById('speedCountdown');
    const q=document.querySelector('.v2-play-quest'),d=document.querySelector('.v2-play-difficulty');
    const before=document.getElementById('board').getBoundingClientRect().top;
    const force=()=>{if(c.hidden||c.dataset.remaining!=='5'){c.hidden=false;c.dataset.remaining='5'}};force();const keep=new MutationObserver(force);keep.observe(c,{attributes:true});
    return new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
      const out={wraps:getComputedStyle(q).whiteSpace!=='nowrap'&&q.scrollWidth<=q.clientWidth+1,
        title:q.textContent.includes(' · ')&&q.textContent.includes('/')&&!q.textContent.includes('('),size:/×/.test(d.textContent),
        band:document.querySelector('.v2-play-speed').classList.contains('is-visible'),
        still:document.getElementById('board').getBoundingClientRect().top===before,
        inClock:!!c.closest('.v2-play-clock'),scroll:document.documentElement.scrollHeight<=innerHeight+1};
      keep.disconnect();c.hidden=true;done(out)})))})()`,
    true,
  );
  assert.deepEqual(
    header,
    { wraps: true, title: true, size: false, band: true, still: true, inClock: true, scroll: true },
    'V2 game header at 360 × 640',
  );
  // #1101: without an active notification the bell is neutral.
  assert.equal(
    await evaluate(`document.getElementById('v2Bell').classList.contains('is-active')`),
    false,
    'neutral bell with no active notification',
  );
  assert.match(clue.copy, /^.+ · \+15 s$/, 'the live hint includes its penalty');
  assert.equal(clue.color, 'rgb(255, 223, 153)', 'the feedback retains the gold from E11');
  assert.equal(clue.after, true, 'the hint appears beneath the command row');
  assert.equal(clue.commands, 'visible', 'commands stay visible above the hint');
  assert.equal(clue.blocked, true, 'showing the controls does not enable new actions');
  assert.equal(clue.fits, true, 'the hint fits above the bottom bar at 360 × 640');
  assert.match(clue.time, /0:1[56]/, 'the existing hint penalty is reflected in the clock');
  await evaluate(`document.getElementById('hintClose').click()`);
  assert.equal(
    await evaluate(
      `document.getElementById('hintCard').hidden&&document.activeElement.id==='hint'`,
    ),
    true,
    'dismissing the hint returns focus to Indice',
  );
  results.push({ hintBelowCommands: true });
  // #1082: primary tab changes create history entries within the same document.
  await open({ width: 390, height: 844 });
  const selectTab = (tab) =>
    evaluate(`document.querySelector('#v2Nav [data-v2-tab="${tab}"]').click()`);
  const selectedTab = () =>
    evaluate(`document.querySelector('#v2Nav [aria-current]')?.dataset.v2Tab`);
  const origin = await evaluate('performance.timeOrigin');
  await selectTab('rankings');
  await sleep(150);
  await selectTab('sky');
  await sleep(250);
  assert.equal(await selectedTab(), 'sky');
  await evaluate('history.back()');
  await sleep(200);
  assert.equal(await selectedTab(), 'rankings', 'Retour opens the previous tab');
  await evaluate('history.back()');
  await sleep(200);
  assert.equal(await selectedTab(), 'sky', 'Retour reaches the original Mon ciel');
  await evaluate('history.forward()');
  await sleep(200);
  assert.equal(await selectedTab(), 'rankings', 'Forward restores the next tab');
  assert.equal(await evaluate('performance.timeOrigin'), origin, 'navigation stays in the app');
  results.push({ browserBack: true });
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
    assert.equal(await evaluate('v2Sky.scrollHeight > v2Sky.clientHeight'), true);
    assert.equal(
      await evaluate(
        `[...document.querySelectorAll('.v2-card-name')].every(e=>getComputedStyle(e).whiteSpace!=='nowrap'&&e.scrollWidth<=e.clientWidth+1)`,
      ),
      true,
      'long constellation names can wrap without clipping',
    );
    assert(
      s.percents.every((p) => /^\d{1,3} %$/.test(p)),
      'every card shows its percentage: ' + s.percents,
    );
    assert(s.states.includes('active') || s.states.includes('complete'), 'progress is reflected');
    await evaluate(`document.querySelector('#v2Sky .v2-sky-filter').click()`);
    assert.equal(
      await evaluate(`!!document.querySelector('#v2Sky .v2-card[data-state="mastered"]')`),
      false,
    );
    await evaluate(`document.querySelector('#v2Sky .v2-sky-filter').click()`);
    await evaluate(`document.querySelector('#v2Sky .v2-card[aria-disabled="false"]').click()`);
    await sleep(200);
    s = await state();
    assert.equal(s.mode, 'detail', 'a card opens the V2 constellation detail');
    assert.equal(s.sky && !s.detail && !s.v1, true, 'the V1 detail stays hidden behind the V2 one');
    assert(s.rows >= 1 && s.rows <= 10, 'one row per quest: ' + s.rows);
    // #1101 §6: no scrolling from 390 px wide; on 360 × 640 the list may scroll rather
    // than shrinking the drawing or the touch targets.
    if (width >= 390)
      assert.equal(s.fits, true, 'the detail fits ' + width + 'x' + height + ' without scrolling');
    assert.equal(
      await evaluate(
        `[...document.querySelectorAll('#v2Sky .v2-quest-row')].every(r=>r.getBoundingClientRect().height>=38)&&document.querySelector('#v2Sky .v2-detail-figure').getBoundingClientRect().height>=80`,
      ),
      true,
      'rows keep their touch height and the drawing its size',
    );
    // D9: a locked row reveals its prerequisite.
    const reason =
      await evaluate(`(()=>{const row=document.querySelector('#v2Sky .v2-quest-row[data-state="locked"]');if(!row)return 'none';row.click();
      const again=document.querySelector('#v2Sky .v2-quest-row[data-state="locked"]');const r=document.getElementById(again.getAttribute('aria-controls'));return r&&!r.hidden&&r.textContent.trim().length>0})()`);
    assert.notEqual(reason, false, 'a locked quest explains its prerequisite');
    // #1101: rows are numbered 1–10 within the constellation, without prefix; every quest
    // is listed by default (« À compléter » offered, inactive) and the fact sheet keeps its name.
    const rows = await evaluate(
      `JSON.stringify({numbers:[...document.querySelectorAll('#v2Sky .v2-quest-number')].map(e=>e.textContent),
        filter:document.querySelector('#v2Sky .v2-detail-filter')?.getAttribute('aria-pressed')??null,fact:document.querySelector('#v2Sky .v2-detail-fact')?.textContent.trim()??null,
        ranks:[...document.querySelectorAll('#v2Sky .v2-quest-rank')].map(e=>e.textContent)})`,
    ).then(JSON.parse);
    assert.deepEqual(
      rows.numbers,
      rows.numbers.map((_, i) => String(i + 1)),
      'quests numbered from 1 without prefix',
    );
    assert.equal(rows.filter, 'false', '« À compléter » is offered and inactive by default');
    assert.equal(rows.numbers.length, s.rows, 'every quest is listed');
    if (rows.fact !== null) assert.match(rows.fact, /Fiche astronomique$/);
    assert(
      rows.ranks.every((rank) => rank === ''),
      'no invented place without a server answer',
    );
    await evaluate(`document.querySelector('#v2Sky .v2-detail-back').click()`);
    await sleep(150);
    s = await state();
    assert.equal(s.mode === 'overview' && s.sky, true, 'back returns to the V2 overview');
    results.push({
      width,
      height,
      overviewCards: expected,
      returnedToOverview: s.mode === 'overview',
    });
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
  // A quest row acts through the V1 card (same access guards and holds): a solved,
  // replayable quest leaves Mon ciel for its review or replay.
  await open({ width: 390, height: 844 });
  await evaluate(`document.querySelector('#v2Sky .v2-card[aria-disabled="false"]').click()`);
  await sleep(150);
  assert.equal(
    await evaluate(
      `(()=>{const row=document.querySelector('#v2Sky .v2-quest-row[data-state="solved"]');if(!row)return false;row.click();return true})()`,
    ),
    true,
    'a solved quest row exists',
  );
  await sleep(400);
  assert.equal(
    await evaluate(
      `document.getElementById('mapModal').hidden||!document.getElementById('skyReveal').hidden`,
    ),
    true,
    'a quest row leaves Mon ciel for the quest',
  );
  results.push({ questRowActs: true });
  // D21/D22: the Classements tab opens the production adventure ranking with the V2 bar.
  await open({ width: 360, height: 640 });
  await evaluate(`document.querySelector('#v2Nav [data-v2-tab="rankings"]').click()`);
  await sleep(300);
  const ranking =
    await evaluate(`(()=>{const m=document.getElementById('groupRankingModal'),bar=m.querySelector('.v2-ranking-bar');
    return {open:!m.hidden,bar:!!bar&&getComputedStyle(bar).display!=='none',tab:document.querySelector('#v2Nav [aria-current]')?.dataset.v2Tab,
     friends:bar?.querySelectorAll('.is-scope button')[1]?.disabled===false,nav:!document.getElementById('v2Nav').hidden}})()`);
  assert.deepEqual(ranking, { open: true, bar: true, tab: 'rankings', friends: true, nav: true });
  assert.deepEqual(
    await evaluate(
      `[...document.querySelectorAll('#groupRankingBody .lumen-rank-row')].map(row=>Number(row.dataset.place))`,
    ),
    [4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
    'Classements opens the first page below the podium without a second gesture',
  );
  await evaluate(`document.querySelectorAll('.v2-ranking-bar .is-scope button')[1].click()`);
  await sleep(150);
  assert.equal(
    await evaluate(
      `document.querySelectorAll('.v2-ranking-bar .is-scope button')[1].getAttribute('aria-pressed')`,
    ),
    'true',
    'D21: « Mes amis » selects the friends board',
  );
  await evaluate(`document.querySelector('#v2Nav [data-v2-tab="sky"]').click()`);
  await sleep(200);
  assert.equal(
    await evaluate(
      `document.getElementById('groupRankingModal').hidden&&!document.getElementById('mapModal').hidden`,
    ),
    true,
    'another tab closes the ranking',
  );
  results.push({ rankings: true });
  // D12/D44: « Reprendre » shows the V2 game screen (header, quest line, labelled status, bar).
  await open({ width: 360, height: 640 });
  await evaluate(`document.querySelector('#v2Nav [data-v2-tab="play"]').click()`);
  await sleep(300);
  await evaluate(`document.querySelector('#v2PlayHome .v2-home-quest .v2-home-action')?.click()`);
  await evaluate(
    `(()=>{const go=document.getElementById('questGo');if(go&&!document.getElementById('questStart').hidden)go.click()})()`,
  );
  await evaluate(`document.querySelector('#board .cell')?.click()`);
  await sleep(300);
  const play =
    await evaluate(`(()=>{const v=el=>!!el&&getComputedStyle(el).display!=='none';const head=document.getElementById('v2PlayHead');
    return {head:v(head),v1Head:v(document.querySelector('.game-core>.head')),journey:v(document.querySelector('.game-core>.journey')),
     nav:!document.getElementById('v2Nav').hidden,labels:document.querySelectorAll('.v2-play-clock-label,.v2-play-guardians-label').length,
     pause:v(document.querySelector('#v2PlayBar .v2-play-pause')),
     mastery:document.querySelector('.actions')?.nextElementSibling?.id==='v2PlayZone'?document.getElementById('rewardLive').parentElement.id:null,
     fits:document.documentElement.scrollHeight<=innerHeight+1}})()`);
  assert.deepEqual(play, {
    head: true,
    v1Head: true,
    journey: false,
    nav: true,
    labels: 2,
    pause: true,
    mastery: 'v2PlayZone',
    fits: true,
  });
  await evaluate(`document.querySelector('#v2PlayBar .v2-play-pause').click()`);
  await sleep(150);
  assert.equal(
    await evaluate(`!document.getElementById('attemptMask').hidden`),
    true,
    'Pause in the V2 header pauses the attempt',
  );
  // D44: the bar stays on the board; Mon ciel is one tab away.
  await evaluate(`document.querySelector('#v2Nav [data-v2-tab="sky"]').click()`);
  await sleep(200);
  assert.equal(
    await evaluate(`!document.getElementById('mapModal').hidden`),
    true,
    'the Mon ciel tab leaves the grid',
  );
  assert.equal(
    await evaluate(
      `getComputedStyle(document.getElementById('mobileAccount')).display!=='none'&&document.getElementById('mobileAccount').getBoundingClientRect().top<60`,
    ),
    true,
    'Mon espace stays reachable above Mon ciel',
  );
  const boardBeforeBack = await evaluate('JSON.stringify(lumenDiagnostics.snapshot().state)');
  await evaluate('history.back()');
  await sleep(250);
  assert.equal(await selectedTab(), 'play', 'Retour reopens the paused board');
  assert.equal(
    await evaluate('JSON.stringify(lumenDiagnostics.snapshot().state)'),
    boardBeforeBack,
    'Retour preserves the marked cells',
  );
  results.push({ game: true });
  // D45: swipes act like the arrows (constellation in the detail, adventure on the overview).
  await open({ width: 390, height: 844 });
  const swipe = (x0, x1) =>
    evaluate(`(()=>{const el=document.getElementById('v2Sky'),r=el.getBoundingClientRect(),y=r.top+r.height/2;
      el.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,clientX:${x0},clientY:y,pointerId:7}));
      el.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,clientX:${x1},clientY:y+5,pointerId:7}))})()`);
  await evaluate(`document.querySelector('#v2Sky .v2-card[aria-disabled="false"]').click()`);
  await sleep(150);
  const page = () => evaluate(`document.querySelector('#v2Sky .v2-detail-page')?.textContent`);
  const before = await page();
  await swipe(320, 80);
  await sleep(150);
  assert.notEqual(await page(), before, 'a left swipe shows the next constellation');
  await swipe(80, 320);
  await sleep(150);
  assert.equal(await page(), before, 'a right swipe comes back');
  await sleep(450); // past the click that ends a swipe
  await evaluate(`document.querySelector('#v2Sky .v2-detail-back').click()`);
  await sleep(150);
  let shop = false;
  for (let i = 0; i < 12 && !shop; i++) {
    await swipe(320, 80);
    await sleep(150);
    shop = await evaluate(`!document.getElementById('adventureNotice').hidden`);
  }
  assert.equal(shop, true, 'swiping across adventures reaches the locked one and its shop');
  results.push({ swipe: true });
  // #1101 §6: constellation detail — the drawing first, ten rows without scrolling at
  // 390 × 804, gold only when mastered, « À compléter », « Badges ⓘ », swipes never open a quest.
  {
    await open({ width: 390, height: 804, variant: 'mixed' });
    await evaluate(`document.querySelector('#v2Sky .v2-card[aria-disabled="false"]').click()`);
    await sleep(200);
    const detail = () =>
      evaluate(`JSON.stringify((()=>{const s=document.getElementById('v2Sky'),h=s.querySelector('.v2-detail-hero');
        return {state:h.dataset.state,gold:getComputedStyle(h).borderTopColor==='rgb(217, 168, 80)',page:s.querySelector('.v2-detail-page').textContent,
          rows:s.querySelectorAll('.v2-quest-row').length,numbers:[...s.querySelectorAll('.v2-quest-number')].map(e=>e.textContent),
          title:s.querySelector('.v2-detail-list-title').textContent,empty:s.querySelector('.v2-quest-empty strong')?.textContent??null,
          pressed:s.querySelector('.v2-detail-filter').getAttribute('aria-pressed'),scroll:s.scrollHeight>s.clientHeight+1,
          times:[...s.querySelectorAll('.v2-quest-time')].map(e=>e.textContent),
          adventureArrows:s.querySelectorAll('[data-v2-adventure-step],.v2-detail-bottom').length,
          figure:Math.round(s.querySelector('.v2-detail-figure').getBoundingClientRect().height)}})())`).then(
        JSON.parse,
      );
    let d = await detail();
    assert.deepEqual(
      [d.state, d.gold, d.rows, d.scroll, d.adventureArrows, d.pressed, d.title],
      ['mastered', true, 10, false, 0, 'false', 'Quêtes'],
      'mastered constellation, ten rows, no scrolling at 390 × 804, a single navigation',
    );
    assert(d.figure >= 80, 'the drawing comes first');
    assert(
      d.times.every((time) => /^(\d+:\d\d|—)$/.test(time)),
      'best times in m:ss or —',
    );
    // The filter keeps the original numbers; nothing left shows the message and stays switchable.
    await evaluate(`document.querySelector('#v2Sky .v2-detail-filter').click()`);
    d = await detail();
    assert.deepEqual(
      [d.title, d.rows, d.empty, d.pressed],
      ['À compléter', 0, 'Toutes les quêtes sont terminées.', 'true'],
    );
    assert.equal(
      await evaluate(`document.activeElement.classList.contains('v2-detail-filter')`),
      true,
    );
    await evaluate(`document.querySelector('#v2Sky [data-v2-constellation-step="1"]').click()`);
    d = await detail();
    assert.deepEqual(
      [d.state, d.gold, d.title],
      ['complete', false, 'À compléter'],
      'complete is not gold; the filter follows the arrows',
    );
    assert.equal(d.rows, 0, 'completed quests with missing badges stay outside the detail filter');
    assert.match(d.empty, /Toutes les quêtes sont terminées/);
    await evaluate(`document.querySelector('#v2Sky .v2-detail-filter').click()`);
    // « Badges ⓘ » opens the existing rules panel; Escape closes it and returns focus.
    await evaluate(`document.querySelector('#v2Sky .v2-detail-badges').click()`);
    assert.equal(await evaluate(`!document.getElementById('badgeRulesModal').hidden`), true);
    await evaluate(
      `document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`,
    );
    assert.deepEqual(
      await evaluate(
        `({open:!document.getElementById('badgeRulesModal').hidden,focus:document.activeElement.classList.contains('v2-detail-badges'),page:document.querySelector('#v2Sky .v2-detail-page').textContent})`,
      ),
      { open: false, focus: true, page: d.page },
      'the panel closes back on « Badges ⓘ », same constellation',
    );
    // A swipe that ends on a quest row changes constellation and never opens the quest.
    const row = await evaluate(
      `JSON.stringify(document.querySelector('#v2Sky .v2-quest-row').getBoundingClientRect())`,
    ).then(JSON.parse);
    await evaluate(`(()=>{const r=document.querySelector('#v2Sky .v2-quest-row');const y=${row.y + row.height / 2};
      r.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,clientX:320,clientY:y,pointerId:9}));
      r.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,clientX:80,clientY:y+4,pointerId:9}));
      r.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:80,clientY:y+4}))})()`);
    await sleep(200);
    assert.deepEqual(
      await evaluate(
        `({map:!document.getElementById('mapModal').hidden,mode:document.getElementById('v2Sky').dataset.mode,page:document.querySelector('#v2Sky .v2-detail-page').textContent})`,
      ),
      { map: true, mode: 'detail', page: '3 / 10' },
    );
    // At the end of the adventure, the next (locked) adventure opens its offer; the page stays.
    let notice = false;
    for (let i = 0; i < 10 && !notice; i++) {
      await evaluate(
        `document.querySelector('#v2Sky [data-v2-constellation-step="1"]:not(:disabled)')?.click()`,
      );
      await sleep(120);
      notice = await evaluate(`!document.getElementById('adventureNotice').hidden`);
    }
    assert.equal(notice, true, 'a locked neighbouring adventure opens its offer');
    assert.equal(
      await evaluate(`document.querySelector('#v2Sky .v2-detail-page').textContent`),
      '10 / 10',
    );
    results.push({ constellationDetail: true });
  }
  // The overview has no challenge or resume row in either daily state.
  for (const daily of ['open', 'done']) {
    await open({ width: 360, height: 640, daily });
    assert.equal(
      await evaluate(`!!document.querySelector('#v2Sky .v2-sky-resume,#v2Sky .v2-daily-card')`),
      false,
    );
  }
  // #1094: tapping the backdrop of a listed dialog closes it; inside never does.
  const dismiss =
    await evaluate(`(()=>{const m=document.getElementById('friendsModal');m.hidden=false;
    const card=m.firstElementChild;const tap=el=>{el.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));el.dispatchEvent(new MouseEvent('click',{bubbles:true}))};
    tap(card);const inside=m.hidden;tap(m);return {inside,outside:m.hidden}})()`);
  assert.deepEqual(dismiss, { inside: false, outside: true });
  results.push({ overviewDailyRemoved: true, outsideTap: true });
  // Jouer V2 home: Défi du jour first, then the current quest; the week opens without any
  // attempt; a game in progress reopens directly with the same attempt and clock.
  {
    await open({ width: 390, height: 804, daily: 'open' });
    const home = () =>
      evaluate(`JSON.stringify((()=>{const h=document.getElementById('v2PlayHome'),d=h.querySelector('.v2-home-daily');
        return {home:!h.hidden,state:d?.dataset.state??null,primary:!!d?.querySelector('.v2-home-action.is-primary'),
          rank:d?.querySelector('.v2-home-rank')?.textContent??null,week:!!d?.querySelector('.v2-home-week'),
          quest:!!h.querySelector('.v2-home-quest'),order:[...h.querySelectorAll('article')].map(a=>a.className.includes('daily')?'daily':'quest'),
          dot:document.querySelector('#v2Nav [data-v2-tab=play]').classList.contains('has-daily'),
          scroll:document.documentElement.scrollHeight<=innerHeight+1}})())`).then(JSON.parse);
    await evaluate(`document.querySelector('#v2Nav [data-v2-tab="play"]').click()`);
    await sleep(250);
    assert.deepEqual(await home(), {
      home: true,
      state: 'open',
      primary: true,
      rank: null,
      week: true,
      quest: true,
      order: ['daily', 'quest'],
      dot: true,
      scroll: true,
    });
    const stored = await evaluate(`localStorage.getItem('lumenActiveAttemptV1')`);
    await evaluate(`document.querySelector('#v2PlayHome .v2-home-week').click()`);
    await sleep(400);
    assert.deepEqual(
      await evaluate(
        `({week:!document.getElementById('dailyWeekModal').hidden,intro:!document.getElementById('dailyIntro').hidden,daily:new URL(location.href).searchParams.has('daily'),attempt:localStorage.getItem('lumenActiveAttemptV1')})`,
      ),
      { week: true, intro: false, daily: false, attempt: stored },
      'the week opens directly, without starting or consuming the daily attempt',
    );
    await evaluate(`document.getElementById('dailyWeekClose').click()`);
    await evaluate(`document.querySelector('#v2PlayHome .v2-home-quest .v2-home-action').click()`);
    await evaluate(
      `(()=>{if(!document.getElementById('questStart').hidden)document.getElementById('questGo').click();document.querySelector('#board .cell').click()})()`,
    );
    await sleep(1200);
    const attempt = () =>
      evaluate(
        `JSON.stringify({id:JSON.parse(localStorage.getItem('lumenActiveAttemptV1')||'{}').attemptId,home:!document.getElementById('v2PlayHome').hidden})`,
      ).then(JSON.parse);
    const playing = await attempt();
    await evaluate(`document.querySelector('#v2Nav [data-v2-tab="sky"]').click()`);
    await sleep(400);
    await evaluate(`document.querySelector('#v2Nav [data-v2-tab="play"]').click()`);
    await sleep(250);
    assert.deepEqual(
      await attempt(),
      { ...playing, home: false },
      'Jouer reopens the same game directly',
    );
    // ⋯ : Options de partie (Contrôle guidé), Règles, Quitter; Escape closes and returns focus.
    await evaluate(`document.getElementById('v2PlayMore').click()`);
    assert.deepEqual(
      await evaluate(`(()=>{const m=document.getElementById('v2PlayMenu');return {open:!m.hidden,guided:!!m.querySelector('#guidedErrors'),
        items:[...m.querySelectorAll('.v2-play-menu-item:not([hidden])')].map(b=>b.dataset.v2Menu),
        expanded:document.getElementById('v2PlayMore').getAttribute('aria-expanded')}})()`),
      { open: true, guided: true, items: ['rules', 'quit'], expanded: 'true' },
    );
    await evaluate(
      `document.getElementById('v2PlayMenu').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`,
    );
    assert.deepEqual(
      await evaluate(
        `({open:!document.getElementById('v2PlayMenu').hidden,focus:document.activeElement.id})`,
      ),
      { open: false, focus: 'v2PlayMore' },
    );
    // Played today: secondary « Voir mon résultat », the rank only when one was shown.
    await open({ width: 390, height: 804, daily: 'done' });
    await evaluate(
      `localStorage.setItem('lumenDailyRankV1',JSON.stringify({day:'${DAY}',owner:'${OWNER}',rank:20}))`,
    );
    await evaluate(`document.querySelector('#v2Nav [data-v2-tab="play"]').click()`);
    await sleep(250);
    const done = await home();
    assert.deepEqual(
      { state: done.state, primary: done.primary, rank: done.rank, week: done.week, dot: done.dot },
      { state: 'done', primary: false, rank: '20e', week: true, dot: false },
    );
    results.push({ jouerHome: true, weekWithoutAttempt: true, sameGame: true, menu: true });
  }
  // #1101 §6 star journey: the six reference states, normal entry, synthetic accounts.
  {
    const dir = process.env.LUMEN_STARPATH_CAPTURE_DIR;
    if (dir) fs.mkdirSync(dir, { recursive: true });
    const capture = async (name) => {
      if (!dir) return;
      for (let tries=0;tries<40;tries++) {
        if (await evaluate(`!v2Nav.hidden`)) break;
        await sleep(50);
      }
      assert.equal(await evaluate(`!v2Nav.hidden`),true,'navigation is settled before capture');
      await send('Page.bringToFront');
      await evaluate(`new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))`,true);
      await evaluate(`v2Nav.getBoundingClientRect().bottom`);
      await sleep(200); // allow fixed navigation and focus paint to settle
      await send('Page.captureScreenshot', { format: 'png' }); // flush the headless compositor after navigation
      await sleep(80);
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(`${dir}/${name}.png`, Buffer.from(data, 'base64'));
    };
    const arrow = async (delta) => {
      await evaluate(
        `document.querySelector('#v2Sky [data-v2-constellation-step="${delta}"]').click()`,
      );
      await sleep(100);
    };
    const toggle = () => evaluate(`document.querySelector('#v2Sky .v2-detail-filter').click()`);
    await open({ width: 390, height: 804, variant: 'mixed' });
    await evaluate(`document.querySelector('#v2Sky .v2-card').click()`);
    await capture('04-mastered-390');
    await open({ width: 390, height: 804, variant: 'complete' });
    await evaluate(`document.querySelector('#v2Sky .v2-card').click()`);
    await capture('03-complete-missing-badges-390');
    await toggle();
    assert.equal(await evaluate(`document.querySelectorAll('#v2Sky .v2-quest-row').length`), 0);
    await capture('05-empty-390');
    await evaluate(`document.querySelector('#v2Sky .v2-show-all').click()`);
    assert.equal(await evaluate(`document.querySelectorAll('#v2Sky .v2-quest-row').length`), 10);
    await open({ width: 390, height: 804, variant: 'journey' });
    await evaluate(`document.querySelector('#v2Sky .v2-card').click()`);
    await sleep(100);
    await capture('01-progress-locks-390');
    assert.equal(
      await evaluate(`!v2Nav.hidden&&v2Nav.getBoundingClientRect().bottom<=innerHeight`),
      true,
      'bottom navigation remains visible',
    );
    assert.deepEqual(
      await evaluate(
        `[...document.querySelectorAll('#v2Sky .v2-quest-number')].map(e=>Number(e.textContent))`,
      ),
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    );
    assert.equal(
      await evaluate(
        `!!document.querySelector('#v2Sky .v2-quest-row[data-state="locked"] :is(.v2-quest-rank,.v2-quest-time,.v2-quest-badges)')`,
      ),
      false,
    );
    assert.equal(
      await evaluate(
        `document.querySelector('#v2Sky .v2-quest-row[data-state="ready"] .v2-quest-status').textContent`,
      ),
      '▶ Jouer',
    );
    assert.equal(
      await evaluate(`v2Sky.scrollHeight<=v2Sky.clientHeight+1`),
      true,
      'ten journey steps fit at 390 × 804',
    );
    const visual = await evaluate(
      `[...document.querySelectorAll('#v2Sky .v2-quest-number')].map(e=>{const r=e.getBoundingClientRect();return [r.x,r.y]})`,
    );
    assert(
      visual[0][0] < visual[1][0] && visual[2][0] > visual[3][0] && visual[4][0] < visual[5][0],
      'two-column snake keeps catalogue DOM order',
    );
    await evaluate(`document.querySelector('#v2Sky .v2-quest-row').focus()`);
    for (let number = 1; number <= 10; number++) {
      assert.equal(
        await evaluate(
          `Number(document.activeElement.querySelector('.v2-quest-number')?.textContent)`,
        ),
        number,
        'Tab follows the catalogue',
      );
      await send('Input.dispatchKeyEvent', {
        type: 'keyDown',
        key: 'Tab',
        code: 'Tab',
        windowsVirtualKeyCode: 9,
      });
      await send('Input.dispatchKeyEvent', {
        type: 'keyUp',
        key: 'Tab',
        code: 'Tab',
        windowsVirtualKeyCode: 9,
      });
    }
    const badgeLabels = await evaluate(
      `[...document.querySelectorAll('#v2Sky .v2-quest-row[data-state="solved"]')][0].getAttribute('aria-label')`,
    );
    assert.match(
      badgeLabels,
      /Rapidité.*obtenu.*Autonomie.*obtenu.*Sans erreur.*obtenu.*Maîtrise.*manquant/,
    );
    await toggle();
    assert.deepEqual(
      await evaluate(
        `[...document.querySelectorAll('#v2Sky .v2-quest-number')].map(e=>Number(e.textContent))`,
      ),
      [5, 6, 7, 8, 9, 10],
    );
    await capture('02-filtered-390');
    await toggle();
    await evaluate(`document.querySelector('#v2Sky .v2-detail-badges').click()`);
    await capture('06-rules-390');
    await evaluate(`document.getElementById('closeBadgeRules').click()`);
    assert.equal(
      await evaluate(`document.activeElement.classList.contains('v2-detail-badges')`),
      true,
    );
    await send('Emulation.setDeviceMetricsOverride', {
      width: 360,
      height: 640,
      mobile: true,
      deviceScaleFactor: 1,
    });
    await capture('progress-360');
    assert.equal(
      await evaluate(`v2Sky.scrollHeight>v2Sky.clientHeight`),
      true,
      'short screen scrolls',
    );
    assert.equal(
      await evaluate(`v2Sky.scrollWidth<=v2Sky.clientWidth`),
      true,
      'no horizontal clipping',
    );
    await evaluate(`document.documentElement.style.fontSize='24px'`);
    assert.equal(
      await evaluate(`v2Sky.scrollHeight>v2Sky.clientHeight`),
      true,
      'enlarged root text keeps scrolling',
    );
    await capture('text-150-360');
    for (const [locale, play, badges] of [
      ['en', 'Play', 'Badges'],
      ['es', 'Jugar', 'Insignias'],
    ]) {
      await open({ width: 360, height: 640, variant: 'journey', locale });
      await evaluate(`document.querySelector('#v2Sky .v2-card').click()`);
      assert.equal(await evaluate(`document.documentElement.lang`), locale);
      assert.equal(
        await evaluate(
          `document.querySelector('#v2Sky .v2-quest-row[data-state="ready"] .v2-quest-status').textContent`,
        ),
        '▶ ' + play,
      );
      assert.match(
        await evaluate(`document.querySelector('#v2Sky .v2-detail-badges').textContent`),
        new RegExp(badges),
      );
      await capture(locale + '-360');
      await toggle();
      const before = await evaluate(`v2Sky.querySelector('.v2-detail-page').textContent`);
      await evaluate(`document.querySelector('#v2Sky .v2-detail-badges').click()`);
      await capture(locale + '-rules-360');
      await evaluate(`document.getElementById('badgeRulesModal').click()`);
      assert.equal(
        await evaluate(
          `document.getElementById('badgeRulesModal').hidden&&document.activeElement.classList.contains('v2-detail-badges')`,
        ),
        true,
      );
      assert.equal(await evaluate(`v2Sky.scrollWidth<=v2Sky.clientWidth`), true);
      assert.equal(
        await evaluate(`v2Sky.querySelector('.v2-detail-filter').getAttribute('aria-pressed')`),
        'true',
      );
      assert.equal(await evaluate(`v2Sky.querySelector('.v2-detail-page').textContent`), before);
    }
    await open({ width: 390, height: 804, variant: 'journey' });
    await evaluate(`document.querySelector('#v2Sky .v2-card').click()`);
    await evaluate(`document.querySelector('#v2Sky .v2-quest-row[data-state="ready"]').click()`);
    assert.equal(
      await evaluate(`document.getElementById('mapModal').hidden`),
      true,
      'Jouer uses the existing quest destination',
    );
    results.push({
      starJourney: true,
      sixReferenceStates: true,
      shortScreenScroll: true,
      locales: ['fr', 'en', 'es'],
      enlargedRootText: true,
    });
  }
  // Without the grant the same stored choice stays inert.
  await open({ width: 390, height: 844, grant: false, daily: 'open' });
  const v1 = await state();
  assert.equal(v1.ux, 'v1');
  assert.equal(v1.sky, false);
  assert.equal(
    await evaluate(
      `!document.getElementById('openDaily').hidden&&getComputedStyle(document.getElementById('openDaily')).display!=='none'`,
    ),
    true,
    'V1 shows its established daily entry',
  );
  assert.equal(
    await evaluate(
      `!!(document.getElementById('hintCard').compareDocumentPosition(document.querySelector('.actions'))&Node.DOCUMENT_POSITION_FOLLOWING)`,
    ),
    true,
    'V1 retains the original hint placement',
  );
  assert.deepEqual(
    await evaluate(`({home:!!document.getElementById('v2PlayHome')&&!document.getElementById('v2PlayHome').hidden,
      clock:!!document.getElementById('time').closest('.game-core>.status'),
      count:!!document.getElementById('count').closest('.game-core>.status'),
      guided:!!document.getElementById('guidedErrors').closest('.game-core>.play-options')})`),
    { home: false, clock: true, count: true, guided: true },
    'V1 keeps its own layout',
  );
  results.push({ withoutGrant: 'v1' });
  assert.deepEqual(errors, []);
  if (process.argv[2])
    fs.writeFileSync(process.argv[2], JSON.stringify({ results, physicalDevice: false }, null, 2));
  console.log(JSON.stringify(results));
} finally {
  await send('Browser.close').catch(() => {});
}

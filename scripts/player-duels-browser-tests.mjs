// #1547: real page, on a phone: a name of a ranking opens a short card with two separate
// actions and sends nothing by itself; a result already obtained is sent as a challenge
// without playing; a virtual companion is challenged, played, beaten and challenged again
// while the campaign attempt stays untouched. The backend is a page fixture.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { connectBrowser, navigateAndWait, acknowledgeLearningMilestones } from './cdp-client.mjs';
import { competitionFixture } from './v2-competition-fixture.mjs';
import { BASE } from './v2-browser-fixture.mjs';
import { canonicalQuestList } from '../src/campaign/canonical-quests.js';

const { send, evaluate, errors } = await connectBrowser();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DUEL = '00000000-0000-4000-8000-000000001547';
const catalogue = canonicalQuestList();
const target = catalogue[2];
const results = [];
async function waitFor(expression) {
  for (let i = 0; i < 160; i++) {
    if (await evaluate(expression)) return;
    await sleep(50);
  }
  throw Error('Timed out: ' + expression);
}
const click = async (selector) => {
  await evaluate('document.querySelector(' + JSON.stringify(selector) + ').click()');
  await sleep(120);
};
const capture = async (name) => {
  const dir = process.env.LUMEN_DUEL_CAPTURE_DIR;
  if (!dir) return;
  fs.mkdirSync(dir, { recursive: true });
  await sleep(250);
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(dir + '/' + name + '.png', Buffer.from(data, 'base64'));
};
const stubs = `
    if(name==='lumen_player_card'){(window.__duelCalls??=[]).push([name,args]);return {data:{ref:'${DUEL}',nickname:args.p_nickname,friend:'none',duel:'open',blocked:false,seconds:args.p_quest_id?44:null,assisted:false}}}
    if(name==='lumen_player_act'){(window.__duelCalls??=[]).push([name,args]);await new Promise(r=>setTimeout(r,120));
      return {data:{ref:args.p_ref,nickname:'All 2',friend:args.p_action==='friend'?'outgoing':'none',duel:'open',blocked:false,seconds:44,assisted:false,result:args.p_action==='challenge'?'sent':args.p_action}}}
    if(name==='lumen_challenge_best'){(window.__duelCalls??=[]).push([name,args]);return {data:{available:true,seconds:44,assisted:false,challenge_id:args.p_create?'${DUEL}':null}}}
    if(name==='lumen_challenge_quests')return {data:[{quest_id:'${target.id}',grid_revision:${target.gridRevision ?? 0},seconds:44,assisted:false}]};
    if(name==='lumen_virtual_duel'){(window.__duelCalls??=[]).push([name,args]);
      const saved=JSON.parse(localStorage.getItem('__virtualDuel')||'null');
      const row=saved??{virtual:true,companion:args.p_companion,challenge_id:'${DUEL}',sender_display_name:'Vega77',puzzle_id:${target.legacyIndex === null ? null : target.legacyIndex + 1},stable_quest_id:'${target.id}',grid_revision:${target.gridRevision ?? 0},source_duration_seconds:900,source_autonomy:true,source_assistance_used:false,source_first_play:null,participant_status:null,server_now:new Date().toISOString(),previously_played:null};
      if(args.p_action==='list')return {data:saved?.participant_status?[saved]:[]};
      if(args.p_action==='create'){row.participant_status=null;row.participant_duration_seconds=null}
      if(args.p_action==='start'){row.participant_status='started';row.participant_started_at=new Date().toISOString()}
      if(args.p_action==='finish'){if(window.__failDuel)return {error:{message:'offline'}};Object.assign(row,{participant_status:args.p_result.status,participant_duration_seconds:args.p_result.duration_seconds,participant_autonomy:true,participant_assistance_used:false})}
      localStorage.setItem('__virtualDuel',JSON.stringify(row));return {data:row}}
`;
async function open(width = 390, height = 844) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, mobile: true, deviceScaleFactor: 1 });
  const marker = "if(name==='lumen_competition_ranking'){";
  const source = competitionFixture('fr').replace(marker, () => stubs + marker) +
    `;window.__companions=Array.from({length:30},(_,i)=>({id:i,nickname:'Compagnon'+i,score:60+i*4}));`;
  await send('Page.addScriptToEvaluateOnNewDocument', { source });
  await navigateAndWait({ send, evaluate }, 'Page.navigate', { url: BASE });
  await sleep(1400);
  await acknowledgeLearningMilestones(evaluate);
}
const calls = (name) => evaluate(`(window.__duelCalls??[]).filter(c=>c[0]==='${name}').map(c=>c[1])`);
const cardOpen = "!document.getElementById('playerCard')?.hidden&&!!document.querySelector('#playerCard h2')";
const fits = () => evaluate(`(()=>{const c=document.querySelector('.player-card').getBoundingClientRect();
  return c.left>=0&&c.right<=innerWidth&&[...document.querySelectorAll('.player-card button')].every(b=>b.getBoundingClientRect().height>=24&&b.scrollWidth<=b.clientWidth+1)})()`);

// A card under another window would still answer to a scripted click.
const onTop = async () =>
  assert.equal(
    await evaluate(`[...document.querySelectorAll('.player-card button')].every(b=>{const r=b.getBoundingClientRect();
      return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')===b})`),
    true,
    'the card is above everything else',
  );

try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Network.setBlockedURLs', { urls: ['*supabase*'] });
  await open();
  const campaign = () => evaluate("localStorage.getItem('lumenActiveAttemptV1')");

  // 1. The ranking of a quest: the podium and the list.
  await click('#v2Nav [data-v2-tab="sky"]');
  if ((await evaluate("document.getElementById('v2Sky').dataset.view")) !== 'chapters') await click('#v2Sky .v2-sky-back');
  await click('#v2Sky .v2-adventure-card[data-current="true"] .v2-adventure-ranking');
  await waitFor("!!document.querySelector('#v2Competition .lumen-podium')");
  await click('[data-competition-view="quest"]');
  await waitFor("!!document.querySelector('#v2Competition .is-companion')");
  await evaluate("(()=>{const s=document.querySelector('.v2-competition-sheet');s.scrollTop=60;window.__scroll=s.scrollTop})()");
  for (const width of [390, 320]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height: width === 320 ? 568 : 844, mobile: true, deviceScaleFactor: 1 });
    await click('#v2Competition .ranking-step-2 .lumen-medal');
    await waitFor(cardOpen + "&&!!document.querySelector('.player-card-duel')");
    assert.equal(await fits(), true, 'card fits ' + width);
    await onTop();
    await capture('01-card-' + width);
    assert.deepEqual(await calls('lumen_player_act'), [], 'opening sends nothing');
    await evaluate("document.getElementById('playerCard').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))");
    assert.equal(await evaluate("document.getElementById('playerCard').hidden"), true);
    assert.equal(await evaluate("document.activeElement?.dataset?.player"), 'All 2', 'focus returns to the name');
  }
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, mobile: true, deviceScaleFactor: 1 });
  const first = (await calls('lumen_player_card'))[0];
  assert.deepEqual([first.p_nickname, first.p_quest_id], ['All 2', catalogue[0].id]);
  await click('#v2Competition [data-player="All 2"]');
  await waitFor("!!document.querySelector('.player-card-friend')");
  await evaluate("(()=>{const b=document.querySelector('.player-card-friend');b.click();b.click()})()");
  await waitFor("/Demande/.test(document.querySelector('.player-card').textContent)&&!document.querySelector('.player-card-friend')");
  assert.deepEqual((await calls('lumen_player_act')).map((a) => a.p_action), ['friend'], 'a double tap asks once');
  await click('.player-card-duel');
  await waitFor("/0:44/.test(document.querySelector('.player-card').textContent)");
  await capture('02-confirm');
  assert.equal((await calls('lumen_player_act')).length, 1, 'the challenge waits for its confirmation');
  await click('.player-card-send');
  await waitFor("/Défi envoyé à All 2/.test(document.querySelector('.player-card').textContent)");
  assert.deepEqual((await calls('lumen_player_act')).at(-1), {
    p_ref: DUEL,
    p_action: 'challenge',
    p_quest_id: catalogue[0].id,
    p_grid_revision: catalogue[0].gridRevision ?? 0,
  });
  await click('.player-card-close');
  assert.equal(await evaluate("document.getElementById('v2Competition').hidden"), false, 'the ranking is still there');
  results.push({ card: true, friendAndDuelApart: true, focusBack: true });

  // 2. A ranking without a grid: one of my ranked quests is chosen.
  await click('[data-competition-view="board"]');
  await waitFor("!!document.querySelector('#v2Competition .lumen-podium [data-player]')");
  await click('#v2Competition .ranking-step-1');
  await waitFor("!!document.querySelector('.player-card-duel')");
  await click('.player-card-duel');
  await waitFor("!!document.querySelector('.player-card-choice select option')");
  await capture('03-choose');
  await click('.player-card-close');
  results.push({ chooseQuest: true });

  // 3. A virtual companion: no friend request, its time, then a training duel.
  await click('[data-competition-view="quest"]');
  await waitFor("!!document.querySelector('#v2Competition .is-companion')");
  await click('#v2Competition .is-companion');
  await waitFor(cardOpen);
  await onTop();
  await capture('04-companion');
  assert.match(await evaluate("document.querySelector('.player-card').textContent"), /1:00.*Duel d’entraînement/s);
  assert.equal(await evaluate("/virtuel/i.test(document.querySelector('.player-card').textContent)"), false, 'no badge (#1580)');
  assert.equal(await evaluate("!!document.querySelector('.player-card-friend,.player-card-block')"), false);
  const before = await campaign();
  await click('.player-card-duel');
  await waitFor("location.search.includes('duel=')&&document.getElementById('challengeIntro')?.hidden===false");
  await capture('05-intro');
  assert.match(await evaluate("document.getElementById('challengeIntroCopy').textContent"), /Vega77, compagnon virtuel.*15:00/s);
  await click('#challengeStart');
  await waitFor("document.getElementById('challengeIntro').hidden");
  await sleep(600);
  await acknowledgeLearningMilestones(evaluate);
  if (await evaluate("!document.getElementById('attemptMask').hidden")) await click('#attemptMask');
  await evaluate('window.__failDuel=true');
  await evaluate('(()=>{const d=lumenDiagnostics.snapshot();lumenDiagnostics.setBoard(d.puz.sol.map(c=>Array.from({length:d.n},(_,i)=>i===c?2:0)))})()');
  await waitFor("/Résultat pas encore enregistré/.test(document.body.textContent)");
  assert.equal(await evaluate("document.getElementById('challengeResultModal').hidden"), true, 'no result the server does not have');
  await evaluate('window.__failDuel=false');
  await evaluate("[...document.querySelectorAll('.lumen-dialog button')].find(b=>b.textContent==='Réessayer'&&b.getClientRects().length).click()");
  await waitFor("!document.getElementById('challengeResultModal').hidden");
  await capture('06-won');
  assert.equal(await evaluate("!!document.querySelector('#challengeResultModal.duel-celebration .duel-won')"), true);
  assert.equal(await evaluate("document.getElementById('challengeResultReshare').hidden"), true);
  assert.equal(await campaign(), before, 'the campaign attempt is untouched');
  await click('#challengeResultRematch');
  await waitFor("document.getElementById('challengeIntro')?.hidden===false");
  results.push({ companionDuel: true, retry: true, rematch: true, campaignPreserved: true });

  // 4. « Défier un ami » from a result, without playing again.
  await evaluate("localStorage.removeItem('__virtualDuel')");
  await navigateAndWait({ send, evaluate }, 'Page.navigate', { url: BASE });
  await sleep(1400);
  await acknowledgeLearningMilestones(evaluate);
  await click('#v2Nav [data-v2-tab="sky"]');
  if ((await evaluate("document.getElementById('v2Sky').dataset.view")) === 'chapters')
    await click('#v2Sky .v2-adventure-card[data-current="true"] .v2-adventure-open');
  await sleep(500);
  await click('#v2Sky .v2-quest-row[data-state="solved"]');
  await waitFor("!document.getElementById('skyReveal').hidden");
  for (const [width, height] of [[390, 844], [320, 568]]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, mobile: true, deviceScaleFactor: 1 });
    await sleep(200);
    await capture('07-review-' + width);
    assert.deepEqual(
      await evaluate(`(()=>{const at=id=>document.getElementById(id).getBoundingClientRect(),s=at('skyRevealShare'),k=at('skyRevealSky'),r=at('skyRevealRetry');
        return [s.height>30,s.bottom<=k.top+1,s.bottom<=r.top+1,r.bottom<=innerHeight+1,document.getElementById('skyRevealShare').textContent]})()`),
      [true, true, true, true, 'Défier un ami'],
      'above both buttons, nothing cut at ' + width,
    );
  }
  const stored = await campaign();
  await click('#skyRevealShare');
  await waitFor("/0:44/.test(document.querySelector('.player-card')?.textContent??'')");
  await onTop();
  await capture('08-review-card');
  assert.deepEqual((await calls('lumen_challenge_best')).map((a) => a.p_create), [false]);
  await click('.player-card-send');
  await waitFor("!document.getElementById('challengeShareModal').hidden");
  assert.equal(await evaluate("document.getElementById('challengeSendFriend').hidden"), false);
  assert.equal(await campaign(), stored, 'no attempt started');
  results.push({ review: true });
  assert.deepEqual(errors, []);
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ results, physicalDevice: false }, null, 2));
  console.log(JSON.stringify(results));
} catch (error) {
  console.error(await evaluate(`JSON.stringify({url:location.href,body:document.body.className,visible:[...document.querySelectorAll('[role=dialog]')].filter(e=>!e.hidden&&e.getClientRects().length).map(e=>[e.id,e.textContent.slice(0,200)]),card:document.getElementById('playerCard')?.textContent})`));
  await capture('99-error');
  throw error;
} finally {
  await send('Browser.close').catch(() => {});
}

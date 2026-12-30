// #682: stable victory layout, five badges on one row, performance block with a
// reserved podium slot, stepped podium, one row of secondary actions, no
// participant counters, reduced motion. Real Chrome portrait viewports (Lumen is
// portrait-only: manifest orientation portrait-primary), synthetic board.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { connectBrowser, closeBrowser, revealVictoryResults } from './cdp-client.mjs';
import { verifyMasteredGold } from './victory-mastered-gold-cases.mjs';
import { verifyVictoryRankingAccess } from './victory-ranking-access-browser.mjs';
const { send, evaluate, errors } = await connectBrowser(),
  results = [];
async function until(expr) {
  for (let i = 0; i < 160; i++) {
    if (await evaluate(expr)) return;
    await new Promise((r) => setTimeout(r, 80));
  }
  throw Error('Timed out: ' + expr);
}
const ZONES = `(()=>{const q=s=>document.querySelector(s),r=e=>{const b=e.getBoundingClientRect();return [Math.round(b.top),Math.round(b.height)]};
 return {canvas:r(q('#skyRevealCanvas')),rewards:r(q('#skyRevealRewards')),performance:r(q('#skyRevealPerformance')),row:r(q('.victory-performance-row')),slot:r(q('#skyRevealPodium')),next:r(q('#skyRevealNext')),retry:r(q('#skyRevealRetry'))}})()`;
// #1318: the line of this attempt on the victory screen, and its detail in the rules dialog.
const ATTEMPT = `(()=>{const e=document.getElementById('skyRevealAttempt'),r=e.getBoundingClientRect(),box=id=>document.getElementById(id).getBoundingClientRect(),
  rewards=box('skyRevealRewards'),performance=box('skyRevealPerformance'),card=document.querySelector('#skyReveal .sky-reveal-card').getBoundingClientRect();
 return {tag:e.tagName,hidden:e.hidden,state:e.dataset.state,text:e.querySelector('.victory-attempt-text').textContent,name:e.getAttribute('aria-label'),
  under:r.top>=rewards.bottom-1,inside:r.width>0&&r.left>=card.left-1&&r.right<=card.right+1,target:parseFloat(getComputedStyle(e,'::after').height)>=44,
  clear:r.bottom<=performance.top+1}})()`;
const ATTEMPT_DETAIL = `(()=>{const m=document.getElementById('badgeRulesModal'),a=document.getElementById('badgeRulesAttempt'),sheet=m.firstElementChild.getBoundingClientRect();
 return {open:!m.hidden&&!a.hidden,title:a.querySelector('h3').textContent,state:a.dataset.state,
  met:[...a.querySelectorAll('li')].map(li=>li.children[1].textContent+':'+li.dataset.met),note:document.getElementById('badgeRulesAttemptNote').textContent,
  fits:sheet.left>=-1&&sheet.right<=innerWidth+1&&document.documentElement.scrollWidth<=innerWidth}})()`;
try {
  await send('Page.enable');
  await send('Runtime.enable');
  for (const [width, height] of [
    [320, 568],
    [360, 640],
    [390, 844],
  ]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 });
    const fixture = await send('Page.addScriptToEvaluateOnNewDocument', {
      source: `localStorage.clear();localStorage.setItem('lumenOnboardingV1:guest','{"auto":true}');localStorage.setItem('lumenSound','off');`,
    });
    const url = new URL(process.env.LUMEN_TEST_URL || 'http://127.0.0.1:8000/');
    url.searchParams.set('qa', 'new');
    await send('Page.navigate', { url: url.href });
    await until('!!window.lumenDiagnostics');
    await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: fixture.identifier });
    await evaluate(
      `lumenDiagnostics.setupQuest(20);(()=>{const s=lumenDiagnostics.snapshot();lumenDiagnostics.setBoard(s.puz.sol.map(c=>Array.from({length:s.n},(_,i)=>i===c?2:0)))})()`,
    );
    await until('!document.getElementById("skyReveal").hidden');
    await revealVictoryResults(evaluate);
    // Five stable reward slots on a single row.
    const rewards = await evaluate(
      `(()=>{const items=[...document.querySelectorAll('#skyRevealRewards .victory-reward')];return {count:items.length,tops:[...new Set(items.map(e=>Math.round(e.getBoundingClientRect().top)))].length,keys:items.map(e=>e.dataset.reward),overflow:items.some(e=>e.scrollWidth>e.clientWidth+1)}})()`,
    );
    assert.deepEqual(rewards.keys, ['star', 'autonomy', 'speed', 'noError', 'mastery']);
    assert.equal(rewards.tops, 1, 'Five badges on one row at ' + width + 'x' + height);
    // #1318: one line under the badges reads this attempt against the mastery conditions
    // and opens their detail. This first success was clean and fast: it is mastered.
    assert.deepEqual(await evaluate(ATTEMPT), {
      tag: 'BUTTON',
      hidden: false,
      state: 'mastered',
      text: '✦ Quête maîtrisée sur cette tentative',
      name: '✦ Quête maîtrisée sur cette tentative — Conditions de maîtrise',
      under: true,
      inside: true,
      target: true,
      clear: true,
    });
    await evaluate(`document.getElementById('skyRevealAttempt').click()`);
    assert.deepEqual(await evaluate(ATTEMPT_DETAIL), {
      open: true,
      title: 'Cette tentative',
      state: 'mastered',
      met: ['Sans aide:true', 'Sans erreur:true', 'Moins de 60 s:true'],
      note: 'Quête maîtrisée : les trois conditions sont réunies sur cette tentative.',
      fits: true,
    });
    await evaluate(`document.getElementById('closeBadgeRules').click()`);
    await until(`document.getElementById('badgeRulesModal').hidden&&document.activeElement.id==='skyRevealAttempt'`);
    // Navigation: dominant next action, then three equal secondary actions on one row.
    const actions = await evaluate(
      `(()=>{const r=id=>document.getElementById(id).getBoundingClientRect(),n=r('skyRevealNext'),s=['skyRevealSky','skyRevealShare','skyRevealRetry'].map(r);return {nextWide:n.width>=s[0].width*2.5,below:s.every(b=>b.top>=n.bottom-1),oneRow:new Set(s.map(b=>Math.round(b.top))).size===1,sameWidth:Math.max(...s.map(b=>b.width))-Math.min(...s.map(b=>b.width))<2,tall:s.every(b=>b.height>=44),labels:['skyRevealSky','skyRevealShare','skyRevealRetry'].map(id=>document.getElementById(id).textContent.trim())}})()`,
    );
    assert.deepEqual(
      { ...actions, labels: undefined },
      { nextWide: true, below: true, oneRow: true, sameWidth: true, tall: true, labels: undefined },
      JSON.stringify({ width, height, actions }),
    );
    assert.deepEqual(actions.labels, ['✦ Mon ciel', '➤ Défier', '↻ Rejouer']);
    // A signed-in player expects a ranking: reserve the slot, then let the board
    // arrive late (0 s, 1 s, 5 s). No other zone may move.
    await evaluate(`(async()=>{
      document.getElementById('skyRevealPerformance').classList.add('victory-performance-ranked');
      const tile=document.getElementById('skyRevealRank');tile.hidden=false;tile.textContent='Classement…';
      const {createRankingView}=await import('./src/ui/ranking.js');
      window.layoutBoard={participating:true,realParticipants:6,top:[1,2,3].map(p=>({place:p,position:p,nickname:p===2?'Anupon':'Écho '+p,score:p*40,mine:p===2,virtual:p!==2})),personal:{place:2,position:2,nickname:'Anupon',score:80,mine:true}};
      window.layoutDelay=0;
      window.layoutView=createRankingView({client:{flush:async()=>[],takeResult:()=>({status:'ineligible'}),board:()=>new Promise(r=>setTimeout(()=>r(window.layoutBoard),window.layoutDelay))},getContext:()=>({owner:'synthetic',client:null}),format:s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0')});
    })()`, true);
    for (const delay of [0, 1000, 5000]) {
      await evaluate(`window.layoutView.clear();window.layoutDelay=${delay};window.layoutView.show({id:'layout'});window.layoutView.mount()`);
      const before = await evaluate(ZONES);
      await until('document.querySelectorAll("#skyRevealPodium .ranking-row").length===3');
      const after = await evaluate(ZONES);
      for (const zone of Object.keys(before))
        assert(
          Math.abs(before[zone][0] - after[zone][0]) <= 1 && Math.abs(before[zone][1] - after[zone][1]) <= 1,
          'Late board (' + delay + ' ms) moved ' + zone + ' ' + JSON.stringify({ width, height, before: before[zone], after: after[zone] }),
        );
    }
    // A top-three player with an older unranked record: the trophy opening the Adventure
    // ranking stays a small disc clear of the podium and the two times, and the actions
    // are whole above the navigation without scrolling from 620 px high, also at 360x737 (Android WebView).
    for (const [w, h] of [
      [width, height],
      [360, 737],
    ]) {
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: true });
      for (const personalBest of [33, 40]) {
        await evaluate(
          `(async()=>{const {createRankingView}=await import('./src/ui/ranking.js');
        const top=[1,2,3].map(p=>({place:p,position:p,nickname:'Joueur '+p,score:p*40,mine:p===1}));
        window.layoutView.clear();window.trophyView?.clear();
        window.trophyView=createRankingView({client:{flush:async()=>[],takeResult:()=>null,board:async()=>({participating:true,reason:'improved',top,personal:top[0]})},getContext:()=>({owner:'synthetic',client:null}),format:s=>'0:'+s,onGroups:()=>{}});
        window.trophyView.show({id:'layout',packId:'pack'},null,{personalBest:${personalBest}});window.trophyView.mount()})()`,
          true,
        );
        await until('!!document.querySelector("#skyRevealPodium .ranking-groups")');
        // The steps rise into place: measure where they rest.
        await until('document.querySelector("#skyRevealPodium").getAnimations({subtree:true}).every(a=>a.playState==="finished"||a.effect.getTiming().iterations===Infinity)');
        const trophy = await evaluate(`(()=>{const box=e=>e.getBoundingClientRect(),b=box(document.querySelector('#skyRevealPodium .ranking-groups'));
          const clear=[...document.querySelectorAll('#skyRevealPodium :is(.ranking-row,.ranking-compare span,.ranking-excluded)')].every(e=>{const r=box(e);return r.right<=b.left+1||r.left>=b.right-1||r.bottom<=b.top+1||r.top>=b.bottom-1});
          const nav=document.getElementById('v2Nav'),floor=nav&&box(nav).height?box(nav).top:innerHeight;
          return {disc:b.width===28&&b.height===28,clear,actions:innerHeight<620||box(document.getElementById('skyRevealRetry')).bottom<=floor+1}})()`);
        assert.deepEqual(trophy, { disc: true, clear: true, actions: true }, JSON.stringify({ w, h, personalBest, trophy }));
      }
    }
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 });
    await evaluate(`window.trophyView.clear();window.layoutDelay=0;window.layoutView.show({id:'layout'});window.layoutView.mount()`);
    await until('document.querySelectorAll("#skyRevealPodium .ranking-row").length===3');
    // Stepped podium 2-1-3, decreasing heights, only the player's step highlighted.
    const podium = await evaluate(
      `(()=>{const step=p=>document.querySelector('#skyRevealPodium .ranking-step-'+p).getBoundingClientRect();const s=[1,2,3].map(step);return {order:s[1].left<s[0].left&&s[0].left<s[2].left,heights:s[0].height>s[1].height&&s[1].height>s[2].height,mine:[...document.querySelectorAll('#skyRevealPodium .ranking-mine')].map(e=>Number(e.dataset.position))}})()`,
    );
    assert.deepEqual(podium, { order: true, heights: true, mine: [2] }, JSON.stringify({ width, height, podium }));
    await evaluate(`window.layoutDelay=0;window.layoutBoard.personal={place:9,position:9,nickname:'Joueur',score:130,mine:true};
      document.getElementById('skyReveal').dataset.celestial='constellation';
      window.layoutView.show({id:'layout'},'excluded-attempt');window.layoutView.mount();
      const unavailable=document.querySelector('#skyReveal .challenge-unavailable');
      unavailable.hidden=false;unavailable.textContent='Un défi se crée uniquement après une première réussite, sans rejeu.';`);
    await until('!!document.querySelector("#skyReveal .ranking-excluded")');
    const readable = await evaluate(`(()=>{const elements=['.ranking-personal','.ranking-excluded','.challenge-unavailable'].map(s=>document.querySelector('#skyReveal '+s));
      const boxes=elements.map(e=>e.getBoundingClientRect());
      return elements.every(e=>e.scrollHeight<=e.clientHeight+1)&&boxes.every((r,i)=>i===0||r.top>=boxes[i-1].bottom-1)})()`);
    assert.equal(readable, true, 'Personal rank, exclusion and challenge explanations are fully readable in order');
    const text = await evaluate(`document.getElementById('skyReveal').innerText`);
    assert.doesNotMatch(text, /\d+\s+joueurs?\b|joueurs? réels?|\d+\s+virtuels?\b/i, 'No participant counter on the victory screen');
    assert.equal(
      await evaluate(`document.documentElement.scrollWidth>innerWidth`),
      false,
      'No horizontal scrolling at ' + width + 'x' + height,
    );
    // #932: an ordinary quest (even one completing a constellation) keeps « Défier »;
    // « Partager ma réussite » is reserved for a completed or mastered Adventure.
    assert.equal(await evaluate(`document.getElementById('skyRevealShareResult').hidden`), true, 'no result share after an ordinary quest');
    results.push({ width, height, rewards: rewards.count, actions: true, lateBoard: [0, 1000, 5000], podium: true });
  }
  // #1318: replayed at once, a quest mastered a moment ago is not an admissible attempt:
  // the line says so, nothing is presented as new and the detail explains why.
  {
    const start = new URL(process.env.LUMEN_TEST_URL || 'http://127.0.0.1:8000/');
    start.searchParams.set('qa', 'new');
    await send('Page.navigate', { url: start.href });
    await until('!!window.lumenDiagnostics');
    const solve = `document.getElementById('attemptMask')?.click();(()=>{const s=lumenDiagnostics.snapshot();lumenDiagnostics.setBoard(s.puz.sol.map(c=>Array.from({length:s.n},(_,i)=>i===c?2:0)))})()`;
    await evaluate(`lumenDiagnostics.setupQuest(21);` + solve);
    await until('!document.getElementById("skyReveal").hidden');
    await revealVictoryResults(evaluate);
    assert.equal((await evaluate(ATTEMPT)).state, 'mastered');
    const owned = () =>
      evaluate(
        `[...document.querySelectorAll('#skyRevealRewards .victory-reward')].filter(e=>!e.classList.contains('victory-reward-missing')).map(e=>e.dataset.reward).join()`,
      );
    const held = await owned();
    await evaluate(`document.getElementById('skyRevealRetry').click()`);
    await until('document.getElementById("skyReveal").hidden&&lumenDiagnostics.snapshot().replayMode');
    await evaluate(solve);
    await until('!document.getElementById("skyReveal").hidden');
    await revealVictoryResults(evaluate);
    const replayed = await evaluate(ATTEMPT);
    assert.deepEqual(
      [replayed.hidden, replayed.state, replayed.text, replayed.under, replayed.inside],
      [false, 'not-admissible', 'Tentative non admissible : badges inchangés', true, true],
    );
    assert.equal(
      await evaluate(`document.querySelectorAll('#skyRevealRewards .victory-reward-new').length`),
      0,
      'a replay that is not admissible presents nothing as new',
    );
    assert.equal(await owned(), held, 'and removes nothing');
    await evaluate(`document.getElementById('skyRevealAttempt').click()`);
    const detail = await evaluate(ATTEMPT_DETAIL);
    assert.equal(detail.open, true);
    assert.equal(detail.state, 'not-admissible');
    assert.match(detail.note, /^Tentative non admissible : rejouée moins de \d+ minutes après ta dernière tentative admissible\. Elle ne change ni tes badges ni ta maîtrise\..*Cette quête reste maîtrisée : un rejeu moins réussi ne retire rien\.$/);
    await evaluate(`document.getElementById('closeBadgeRules').click()`);
    results.push({ masteryLine: ['mastered', 'not-admissible'] });
  }
  results.push(...(await verifyMasteredGold({ send, evaluate, until })));
  // #1531 / #1569: a guest's real victory on a 360 px phone: the trophy under the finger, the
  // Adventure ranking above the summary, the full ranking of the quest and back.
  results.push(...(await verifyVictoryRankingAccess({ send, evaluate })));
  // Reduced motion: the shared celebration renders no particles.
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  const url = new URL(process.env.LUMEN_TEST_URL || 'http://127.0.0.1:8000/');
  url.searchParams.set('qa', 'new');
  await send('Page.navigate', { url: url.href });
  await until('!!window.lumenDiagnostics');
  await evaluate(
    `lumenDiagnostics.setupQuest(20);(()=>{const s=lumenDiagnostics.snapshot();lumenDiagnostics.setBoard(s.puz.sol.map(c=>Array.from({length:s.n},(_,i)=>i===c?2:0)))})()`,
  );
  await until('!document.getElementById("skyReveal").hidden');
  assert.equal(await evaluate(`document.querySelectorAll('.victory-particle').length`), 0, 'Reduced motion: no particles');
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  results.push({ reducedMotion: true });
  assert.deepEqual(errors, []);
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ results, errors }, null, 2));
  console.log(JSON.stringify(results));
} finally {
  await closeBrowser(send);
}

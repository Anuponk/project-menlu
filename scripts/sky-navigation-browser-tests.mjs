// #1115 (lot 2h): Mon ciel navigation guarantees on the shipped V2 surface. V1 layout
// checks (pages of six cards, adventure rail, sky card) left with the V1 map; the V2
// layout itself is covered by v2-sky-browser-tests.
import {REPLAY_FROM_REVIEW,revealVictoryResults,openV2Constellation} from './cdp-client.mjs';
import {evidencePath} from './evidence-path.mjs';
import assert from 'node:assert/strict';
import {verifyCelestialUX} from './celestial-ux-browser.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {connectBrowser,closeBrowser,acknowledgeLearningMilestones,navigateAndWait} from './cdp-client.mjs';
import {CONTENT_CONSTELLATIONS,CONTENT_PACKS} from '../src/campaign/content.js';
// #1175: until Chapter I is finished the player's map holds its nine adventures only.
const REAL_SKY=CONTENT_PACKS.filter(pack=>pack.skyId==='real-sky').map(pack=>pack.id);
import {canonicalQuestList} from '../src/campaign/canonical-quests.js';
import {PERFORMANCE_BADGES} from '../src/campaign/performance.js';
import {verifyAstronomicalRendering} from './astronomical-rendering-browser.mjs';
import {verifySkyIssueRegressions} from './sky-issue-513-514-browser.mjs';
import {skyDriver} from './v2-sky-driver.mjs';
const {send,evaluate:rawEvaluate,errors}=await connectBrowser(),sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function evaluate(expression,awaitPromise=false){
 try{return await rawEvaluate(expression,awaitPromise)}
 catch(error){throw new Error('Sky navigation evaluation '+expression.slice(0,120)+': '+error.message,{cause:error})}
}
const url=new URL(process.env.LUMEN_TEST_URL||'http://127.0.0.1:8000/');url.searchParams.set('qa','new');
const snapshot=()=>evaluate('lumenDiagnostics.snapshot()');
async function ready(controlled=false){for(let i=0;i<150;i++){if(await evaluate(`!!window.lumenDiagnostics?.uxArrived?.() && (!${controlled} || !!navigator.serviceWorker.controller)`))return;await sleep(100)}throw Error('Application did not start: '+JSON.stringify(errors))}
async function until(expression){for(let i=0;i<100;i++){if(await evaluate(expression,true))return;await sleep(100)}throw Error('Timed out: '+expression)}
// A real pointer press at the centre of a visible control.
async function click(selector){
 if(/^#skyReveal/.test(selector))await revealVictoryResults(evaluate);
 const p=await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error('Missing target '+${JSON.stringify(selector)});e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();if(!r.width||!r.height)throw Error('Hidden target '+${JSON.stringify(selector)});return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
 await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...p});await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...p});
 await sleep(60);
}
async function press(key){
 await send('Input.dispatchKeyEvent',{type:'keyDown',key,code:key});
 await send('Input.dispatchKeyEvent',{type:'keyUp',key,code:key});
}
async function captureFact(view,viewport){
 const destination=process.env.LUMEN_FACT_SCREENSHOTS;
 if(!destination||viewport.width!==390)return;
 const shot=await send('Page.captureScreenshot',{format:'png'});
 fs.writeFileSync(path.join(destination,'ci-constellations-'+view+'.png'),Buffer.from(shot.data,'base64'));
}
// V2 Mon ciel: show the adventure surface, alongside its detail on touch portrait.
async function overview(expectedMode){
 await evaluate(`(async()=>{const wait=ms=>new Promise(r=>setTimeout(r,ms));document.querySelector('#v2Nav [data-v2-tab="sky"]').click();await wait(80);
  const sky=document.getElementById('v2Sky');if(sky.dataset.mode==='detail'){sky.querySelector('.v2-detail-back').click();await wait(60)}})()`,true);
 assert.equal(await evaluate(`document.getElementById('v2Sky').dataset.mode`),expectedMode);
}
// The compact rail renders a moving window over one continuous sky (#1255). Read the
// active card of this adventure only, through the arrows, and check the same identities
// as the desktop overview.
async function constellationCards(mode,total){
 if(mode!=='compact')return evaluate(`[...document.querySelectorAll('#v2Sky .v2-card')].map(card=>card.dataset.constellationId)`);
 const current=()=>evaluate(`document.querySelector('#v2Sky .v2-compact-slide[aria-current]')?.dataset.constellationId`);
 const railStep=dir=>evaluate(`(()=>{const arrow=document.querySelector('#v2Sky [data-v2-constellation-step="${dir}"]:not(:disabled)');arrow?.click();return !!arrow})()`);
 const start=await adventurePage();
 for(let i=0;i<=total;i++){
  if(!(await railStep(-1)))break;
  if(await adventurePage()!==start){await railStep(1);break}
 }
 const ids=[];
 for(let i=0;i<=total;i++){
  ids.push(await current());
  if(!(await railStep(1)))break;
  if(await adventurePage()!==start){await railStep(-1);break}
 }
 return ids;
}
// #1315: Mon ciel shows one adventure, named on the line that leads back to « Chapitres et
// aventures »; another one is chosen on its card.
const adventurePage=()=>evaluate(`document.querySelector('#v2Sky .v2-sky-back')?.dataset.adventure??null`);
const skyNav=skyDriver({evaluate,sleep});
async function stepAdventure(delta){assert.equal(await skyNav.stepAdventure(delta,80),true,'adventure card '+delta)}
const rows='[...document.querySelectorAll("#v2Sky .v2-quest-row")]';
const victory='(()=>{const s=lumenDiagnostics.snapshot();lumenDiagnostics.setBoard(s.puz.sol.map(c=>Array.from({length:s.n},(_,i)=>i===c?2:0)))})()';
async function reseed(progress){
 await evaluate(`localStorage.setItem('lumenQaProgressV1',${JSON.stringify(JSON.stringify(progress))});localStorage.removeItem('lumenQaActiveAttemptV1');localStorage.removeItem('lumenActiveAttemptV1');localStorage.removeItem('lumenQualifyingStartsV1')`);
 await navigateAndWait({send,evaluate},'Page.reload',{ignoreCache:true});await ready();await acknowledgeLearningMilestones(evaluate);
}

// Seventeen minutes in one piece on a CI runner, mostly the three scenes: the gate runs one
// screen and one scene per suite (three suites, three shards). Without LUMEN_SKY_PART everything runs, as before.
export const SKY_PARTS={
 360:{viewports:[{width:360,height:640,mobile:true}],scene:'celestial'},
 390:{viewports:[{width:390,height:844,mobile:true}],scene:'issueRegressions'},
 1440:{viewports:[{width:1440,height:900,mobile:false}],scene:'astronomy'},
};
const wanted=process.env.LUMEN_SKY_PART;
const parts=wanted?[SKY_PARTS[wanted]]:Object.values(SKY_PARTS);
assert.ok(parts.every(Boolean),'Unknown LUMEN_SKY_PART: '+wanted);
const viewports=parts.flatMap(part=>part.viewports),scenes=new Set(parts.map(part=>part.scene));
const results=[];
try{
 await send('Page.enable');await send('Runtime.enable');
 for(const viewport of viewports){
  // #1255: one screen on every device.
  const overviewMode='compact',detailMode='compact';
  await send('Emulation.setDeviceMetricsOverride',{...viewport,deviceScaleFactor:1});
  await send('Emulation.setTouchEmulationEnabled',{enabled:viewport.mobile,maxTouchPoints:1});
  const fixture=await send('Page.addScriptToEvaluateOnNewDocument',{source:'localStorage.clear();localStorage.setItem("lumenQaProgressV1",JSON.stringify({solved:{0:1,1:1},badges:{historical:1},performances:{0:{version:3,badges:{autonomy:true,speed:true,noError:true,mastery:true}}}}));localStorage.setItem("lumenSound","off");localStorage.setItem("lumenTutorialSeen","1");localStorage.setItem("lumenQaTutorialSeen","1");localStorage.setItem("lumenQaTutorialCompletedV1","1");localStorage.setItem("lumenWelcomeDayV1",new Date().toLocaleDateString("en-CA"));localStorage.setItem("lumenInstallLater",String(Date.now()));localStorage.setItem("lumenPushChoice","later");'});
  await navigateAndWait({send,evaluate},'Page.navigate',{url:url.href});await ready(true);await sleep(1500);await ready();await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:fixture.identifier});await acknowledgeLearningMilestones(evaluate);
  await overview(overviewMode);const original=await snapshot();
  // #985 · #1319: « À maîtriser » keeps only constellations still missing a quest or a badge.
  await click('#v2Sky .v2-sky-filter');
  assert.equal(await evaluate(`document.querySelector('#v2Sky .v2-sky-filter').getAttribute('aria-pressed')`),'true');
  assert.equal(await evaluate(`document.documentElement.scrollWidth<=innerWidth`),true,'no horizontal scroll with the filter');
  await click('#v2Sky .v2-sky-filter');
  assert.equal(await evaluate(`document.querySelector('#v2Sky .v2-sky-filter').getAttribute('aria-pressed')`),'false');
  const adventureConstellations=CONTENT_CONSTELLATIONS.filter(c=>c.packId===CONTENT_PACKS[0].id).map(c=>c.id);
  assert.deepEqual(await constellationCards(overviewMode,adventureConstellations.length),adventureConstellations,'one card per constellation of the adventure, in catalogue order');

  // Constellation facts: the same editorial sheet from the V2 detail, read-only.
  assert.equal(await openV2Constellation(evaluate,{constellationId:CONTENT_CONSTELLATIONS[0].id}),'detail');
  const factButton='#v2Sky .v2-detail-fact',factRead='document.querySelector("#constellationFact").textContent';
  const beforeFact=await snapshot();
  await captureFact('mon-ciel-detail',viewport);
  await click(factButton);
  assert.equal(await evaluate('document.getElementById("constellationFact").open'),true);
  assert.equal(await evaluate('document.activeElement.textContent'),'Fermer');
  const fact=await evaluate(factRead);
  assert.match(fact,/Grande Ourse/);assert.match(fact,/1[\s ]280\s*°²/);assert.match(fact,/3e sur 88/);
  assert.equal(await evaluate('document.querySelector("#constellationFact select").options.length'),88);
  await captureFact('mon-ciel-fiche',viewport);
  await press('Tab');assert.equal(await evaluate('document.activeElement.tagName'),'SELECT');
  await press('Tab');assert.equal(await evaluate('document.activeElement.textContent'),'Fermer');
  await press('Escape');
  await until('!document.getElementById("constellationFact").open');
  await until(`document.activeElement.matches(${JSON.stringify(factButton)})`);
  assert.equal(await evaluate(`document.getElementById('v2Sky').dataset.mode`),detailMode,'closing the sheet keeps the detail');
  if(viewport.mobile)assert.equal(await evaluate(`document.querySelector('#v2Sky .v2-compact-panel')?.dataset.constellationId`),CONTENT_CONSTELLATIONS[0].id,'closing the sheet keeps the same constellation');
  if(viewport.width===390){
   await send('Network.enable');
   await until(`caches.match('/src/campaign/constellation-facts.js').then(Boolean)`);
   await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
   try{
    await click(factButton);
    await evaluate(`(()=>{const select=document.querySelector('#constellationFact select');select.selectedIndex=0;select.dispatchEvent(new Event('change'))})()`);
    assert.notEqual(await evaluate(factRead),fact,'A second constellation is readable without network');
    assert.equal(await evaluate(`fetch('/src/campaign/constellation-facts.js',{cache:'reload'}).then(response=>response.ok)`,true),true,'Worker serves the editorial module offline');
    await click('#constellationFact button');
    await until(`document.activeElement.matches(${JSON.stringify(factButton)})`);
   }finally{
    await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
   }
  }
  assert.deepEqual((await snapshot()).progress,beforeFact.progress,'Reading facts cannot edit player progress or badges');

  // Detail « À maîtriser »: only quests still missing a badge, in catalogue order.
  const detailBefore=await evaluate(rows+'.map(row=>({id:row.dataset.questId,full:row.classList.contains("is-mastered")}))');
  assert(detailBefore.some(row=>row.full),'fixture includes a completed quest with all badges');
  assert(detailBefore.some(row=>!row.full),'fixture includes quests with missing badges');
  await click('#v2Sky .v2-sky-filter');
  assert.deepEqual(await evaluate(rows+'.map(row=>row.dataset.questId)'),detailBefore.filter(row=>!row.full).map(row=>row.id),'detail shows only quests still missing badges in catalogue order');
  await click('#v2Sky .v2-sky-filter');
  assert.deepEqual(await evaluate(rows+'.map(row=>row.dataset.questId)'),detailBefore.map(row=>row.id),'toggling off restores every quest');
  if(viewport.width===360){
   // A fully mastered constellation disappears from the rail and its rows are replaced.
   const allBadges=Object.fromEntries(PERFORMANCE_BADGES.map(key=>[key,true]));
   const completed={solved:{},performances:{},canonicalQuestState:{}};
   for(const quest of canonicalQuestList().filter(q=>q.constellationId===CONTENT_CONSTELLATIONS[0].id)){
    if(quest.legacyIndex===null)completed.canonicalQuestState[quest.id]={solved:true,badges:allBadges};
    else{completed.solved[quest.legacyIndex]=1;completed.performances[quest.legacyIndex]={version:3,badges:allBadges}}
   }
   await evaluate(`(()=>{const progress=lumenDiagnostics.snapshot().progress,completed=${JSON.stringify(completed)};
    window.__badgeFilterFixture=Object.fromEntries(Object.keys(completed).map(key=>[key,progress[key]]));
    for(const key of Object.keys(completed))progress[key]={...progress[key],...completed[key]}})()`);
   assert.equal(await openV2Constellation(evaluate,{constellationId:CONTENT_CONSTELLATIONS[0].id}),'detail');
   await click('#v2Sky .v2-sky-filter');
   assert.notEqual(await evaluate(`document.querySelector('#v2Sky .v2-compact-panel')?.dataset.constellationId`),CONTENT_CONSTELLATIONS[0].id);
   assert.equal(await evaluate(`!!document.querySelector('#v2Sky .v2-quest-row.is-mastered')`),false);
   assert.equal(await evaluate(`document.querySelectorAll('#v2Sky .v2-sky-filter').length`),1);
   await click('#v2Sky .v2-sky-filter');
   await evaluate(`Object.assign(lumenDiagnostics.snapshot().progress,window.__badgeFilterFixture)`);
   assert.equal(await openV2Constellation(evaluate,{constellationId:CONTENT_CONSTELLATIONS[0].id}),'detail');
  }

  // A completed quest opens its review; browsing Mon ciel preserves the replay.
  await click('#v2Sky .v2-quest-row[data-state="solved"]');
  assert.equal(await evaluate("document.getElementById('skyReveal').classList.contains('quest-review')"),true,'A completed quest opens its review');
  await evaluate(REPLAY_FROM_REVIEW);assert((await snapshot()).replayMode);assert.deepEqual((await snapshot()).progress,original.progress);
  await overview(overviewMode);await evaluate(`document.querySelector('#v2Nav [data-v2-tab="play"]').click()`);
  assert((await snapshot()).replayMode,'Browsing must preserve replay');

  // #731/#819/#1044/#1240: the locked next adventure opens in place with a « Découvrir
  // Premium » strip; only a tap on the strip opens the shop, once per voluntary display.
  await overview(overviewMode);
  await stepAdventure(1);
  assert.equal(await evaluate('document.getElementById("adventureNotice").hidden'),true,'No redirect to the shop');
  assert.equal(await evaluate(`document.getElementById('v2Sky').dataset.locked`),'true');
  assert.ok(await evaluate(`document.querySelectorAll('#v2Sky .v2-compact-slide').length`)>0,'its constellations stay visible');
  assert.equal(await evaluate(`!!document.querySelector('#v2Sky .v2-compact-panel[data-locked]')&&!document.querySelector('#v2Sky .v2-quest-row[data-state=ready]')`),true,'its sheet shows padlocked quests');
  await click('#v2Sky .v2-premium-banner');
  assert.equal(await evaluate('document.getElementById("adventureNotice").hidden'),false);
  assert.equal(await evaluate('document.getElementById("adventureNotice").dataset.offerVisits'),'1');
  const offer=await evaluate(`(()=>{const o=document.getElementById('adventureNoticeOffer'),q=s=>o.querySelector(s);return {visible:!o.hidden,copyHidden:document.getElementById('adventureNoticeCopy').hidden,unit:q('[data-offer=unit]')?.getAttribute('aria-label'),unitDisabled:q('[data-offer=unit]')?.disabled,sky:q('[data-offer=sky]')?.getAttribute('aria-label'),skyDisabled:q('[data-offer=sky]')?.disabled,soon:!!q('.adventure-offer-soon'),cap:q('.adventure-offer-cap')?.textContent,mastery:q('[data-offer-mastery]')?.textContent,signin:!!q('[data-offer=signin]'),whyHidden:q('.adventure-offer-why-text').hidden}})()`);
  assert.equal(offer.visible&&offer.copyHidden,true,'The offer replaces the generic lock text');
  assert.match(offer.unit,/1 €/);assert.match(offer.sky,/5 €/);assert.equal(offer.unitDisabled&&offer.skyDisabled,true,'No purchase before a payment provider is connected');
  assert.equal(offer.soon,true);assert.equal(offer.cap,'','Guest QA cannot show a confirmed purchase count');
  assert.match(offer.mastery,/en maîtrisant à 100 % l’aventure précédente/);
  assert.match(offer.mastery,/Il te reste \d+ quêtes? et \d+ badges? à acquérir pour la débloquer gratuitement/);
  assert.equal(offer.signin,false,'QA sessions never offer account creation');assert.equal(offer.whyHidden,true);
  const offerLayout=await evaluate(`(()=>{const offers=[...document.querySelectorAll('#adventureNoticeOffer .adventure-offer-card')];
   return {order:offers.map(card=>card.querySelector('button').dataset.offer),scope:offers[0].querySelector('.adventure-offer-extent')?.textContent,
    terms:document.querySelector('.adventure-offer-terms-summary').textContent,free:document.getElementById('adventureNoticeClose').textContent}})()`);
  assert.deepEqual(offerLayout.order,['sky','unit'],'The whole sky is the primary offer');
  assert.match(offerLayout.scope,/\d+ aventures? .* \d+ constellations?/);
  assert.match(offerLayout.terms,/Achat unique .* Sans abonnement .* Sans publicité/);
  assert.equal(offerLayout.free,'Continuer gratuitement');
  assert.equal(await evaluate("document.activeElement.id"),'adventureNoticeTitle','initial focus presents the offer from the start');
  if(process.env.LUMEN_SHOP_CAPTURES){const shot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(process.env.LUMEN_SHOP_CAPTURES,'shop-'+viewport.width+'.png'),Buffer.from(shot.data,'base64'))}
  await press('Tab');
  assert.equal(await evaluate("document.activeElement.dataset.offer"),'terms','keyboard reaches offer links');
  await click('#adventureNoticeOffer [data-offer=why]');
  assert.equal(await evaluate(`!document.querySelector('#adventureNoticeOffer .adventure-offer-why-text').hidden&&document.querySelector('#adventureNoticeOffer [data-offer=why]').getAttribute('aria-expanded')==='true'`),true,'Pourquoi reveals the funding text');
  assert.equal(await evaluate(`(()=>{const d=document.querySelector('#adventureNotice>div'),r=d.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&document.documentElement.scrollWidth<=innerWidth})()`),true,'The offer never overflows horizontally');
  await click('#adventureNoticeClose');
  assert.equal(await evaluate('document.getElementById("adventureNotice").hidden'),true);
  assert.equal(await adventurePage(),REAL_SKY[1],'the locked adventure stays shown');
  await click('#v2Sky .v2-premium-banner');
  assert.equal(await evaluate('document.getElementById("adventureNotice").dataset.offerVisits'),'2','a second voluntary display is a second visit');
  await press('Escape');
  assert.equal(await evaluate('document.getElementById("adventureNotice").hidden'),true);
  assert.equal(await evaluate(`document.getElementById('v2Sky').dataset.locked`),'true','Escape closes only the offer');
  await stepAdventure(-1);
  assert.equal(await adventurePage(),REAL_SKY[0]);

  if(viewport.width===360){
   // « Quête suivante » follows the detail filter, then offers Mon ciel at its end.
   const base=canonicalQuestList().filter(q=>q.packId===CONTENT_PACKS[0].id);
   const first=base.findLast(q=>q.constellationId===base[0].constellationId&&q.legacyIndex!==null);
   const next=base.find(q=>q.constellationId!==first.constellationId);
   const all=Object.fromEntries(PERFORMANCE_BADGES.map(key=>[key,true]));
   const seeded={solved:{},performances:{},canonicalQuestState:{},badges:{historical:1}};
   for(const quest of base){
    const badges=quest===first||quest===next?{}:all;
    if(quest.legacyIndex===null)seeded.canonicalQuestState[quest.id]={solved:true,badges};
    else{seeded.solved[quest.legacyIndex]=1;seeded.performances[quest.legacyIndex]={version:3,badges}}
   }
   await reseed(seeded);
   assert.equal(await openV2Constellation(evaluate,{constellationId:first.constellationId}),'detail');
   await click('#v2Sky .v2-sky-filter');
   await click(`#v2Sky .v2-quest-row[data-quest-id="${first.id}"]`);
   await evaluate(REPLAY_FROM_REVIEW);
   await evaluate(victory);
   await until('!document.getElementById("skyReveal").hidden');
   await evaluate('document.getElementById("skyRevealNext").click()');
   await until(`lumenDiagnostics.snapshot().levelIndex===${next.legacyIndex}`);
   await evaluate(victory);
   await until('!document.getElementById("skyReveal").hidden');
   assert.match(await evaluate('document.getElementById("skyRevealNext").textContent'),/Mon ciel/i,'last matching quest offers Mon ciel');
   await evaluate('document.getElementById("skyRevealNext").click()');
   await until('!document.getElementById("mapModal").hidden');
   assert.equal(await evaluate("v2Sky.querySelector('.v2-sky-filter').getAttribute('aria-pressed')"),'true','return keeps the shared filter on');
   const afterVictory=(await snapshot()).progress;
   assert.equal(afterVictory.badges.historical,1);
   const mastered=await evaluate(`(async()=>{const {celestialScope,celestialMastered}=await import('./src/ui/celestial-progress.js');
    const {canonicalQuestList}=await import('./src/campaign/canonical-quests.js');
    return celestialMastered(celestialScope(lumenDiagnostics.snapshot().progress,canonicalQuestList().filter(q=>q.constellationId===${JSON.stringify(next.constellationId)})))})()`,true);
   assert.equal(mastered,true,'the replay earns the last missing badges in the constellation');
   assert.notEqual(await evaluate("v2Sky.querySelector('.v2-compact-panel')?.dataset.constellationId"),next.constellationId,'the mastered constellation is replaced on return');
  }
  // Real prior progression beyond Adventure 1 remains accessible after reload.
  await reseed({solved:Object.fromEntries(Array.from({length:100},(_,i)=>[i,1])),badges:{historical:1}});
  await overview(overviewMode);
  const restored=await snapshot();assert.equal(restored.levelIndex,100);
  assert.equal(await adventurePage(),REAL_SKY[1],'Mon ciel opens on the current adventure');
  await stepAdventure(-1);
  assert.equal(await adventurePage(),REAL_SKY[0],'the previous adventure stays browsable');
  assert.deepEqual(await snapshot(),restored,'Browsing adventures cannot mutate progression');
  // A synthetic catalogue: every constellation of the adventure is one card, nothing paged.
  for(const count of [1,7,103]){
   const model={version:1,skies:[{id:'fixture-sky',label:'Ciel de test',packs:Array.from({length:3},(_,p)=>({id:'fixture-'+p,skyId:'fixture-sky',order:p,displayName:'Aventure '+(p+1),legacyQuestStart:p*count,questCount:count,accessible:p<2,constellations:Array.from({length:count},(_,i)=>({id:`fixture-${p}-${i}`,packId:'fixture-'+p,label:'Constellation '+(i+1),questStart:p*count+i,questCount:1,legacyIndex:i%24,accessible:p<2}))}))}]};
   model.skies[0].packs[0].legacyQuestStart=0;model.skies[0].packs[0].questCount=1000;
   await evaluate(`lumenDiagnostics.setSkyCatalogue(${JSON.stringify(model)})`);
   await overview(overviewMode);
   assert.equal(await skyNav.openAdventure('fixture-0',80),true);
   assert.deepEqual(await constellationCards(overviewMode,count),model.skies[0].packs[0].constellations.map(c=>c.id),'one card per synthetic constellation, in catalogue order');
   assert.equal(await evaluate(`document.documentElement.scrollWidth<=innerWidth`),true);
   await stepAdventure(1);assert.equal(await adventurePage(),'fixture-1');
   // #1240: the locked synthetic adventure opens in place with its offer, no dialog.
   await stepAdventure(1);assert.equal(await evaluate('document.getElementById("adventureNotice").hidden'),true,'no shop dialog');
   assert.equal(await adventurePage(),'fixture-2');assert.equal(await evaluate(`document.getElementById('v2Sky').dataset.locked`),'true','the locked synthetic adventure is shown with its offer');
   await stepAdventure(-1);assert.equal(await adventurePage(),'fixture-1');
   // #1315 (was #1255): the carousel ends with its adventure. It never enters the locked
   // adventure 3, which is opened from its card, and never wraps.
   if(overviewMode==='compact'){
    const nextOpen=()=>evaluate(`!document.querySelector('#v2Sky [data-v2-constellation-step="1"]').disabled`);
    for(let i=0;i<=count&&await nextOpen();i++)await click('#v2Sky [data-v2-constellation-step="1"]');
    assert.equal(await nextOpen(),false,'the arrow stops at the last constellation of the adventure');
    assert.equal(await adventurePage(),'fixture-1','the carousel stays in its adventure');
    await stepAdventure(1);
    for(let i=0;i<=count&&await nextOpen();i++)await click('#v2Sky [data-v2-constellation-step="1"]');
    assert.equal(await adventurePage(),'fixture-2','no wrap at the end of the sky');
    await stepAdventure(-1);
   }
   assert.deepEqual((await snapshot()).progress,restored.progress,'Synthetic browsing cannot mutate real progression');
  }
  await evaluate('lumenDiagnostics.setSkyCatalogue(null)');
  const shot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(evidencePath(`issue96-${viewport.width}.png`),Buffer.from(shot.data,'base64'));
  // New player completes the free Adventure and sees a locked next Adventure.
  await reseed({solved:Object.fromEntries(Array.from({length:CONTENT_PACKS[0].questCount-1},(_,i)=>[i,1])),badges:{historical:1}});
  await evaluate(`document.querySelector('#v2Nav [data-v2-tab="play"]').click()`);
  assert.equal((await snapshot()).levelIndex,CONTENT_PACKS[0].questCount-1);
  await evaluate(victory);await until('!document.getElementById("skyReveal").hidden');await until('!document.getElementById("skyRevealResults").hidden');
  assert(await evaluate('document.querySelectorAll("#skyReveal .new-star,#skyReveal .new-secondary").length')>0,'Every victory visibly changes the sky');
  assert.equal(await evaluate('document.querySelectorAll("#skyReveal .quest-reward-orbit").length'),0);
  await click('#skyRevealNext');
  assert.doesNotMatch(await evaluate('document.getElementById("adventureNoticeTitle").textContent'),/Aventure terminée/,'An Adventure with unplayed canonical quests must not celebrate completion');
  const won=await snapshot();assert.equal(won.progress.solved[CONTENT_PACKS[0].questCount],undefined);
  await navigateAndWait({send,evaluate},'Page.reload',{ignoreCache:true});await ready();assert.equal((await snapshot()).levelIndex,CONTENT_PACKS[0].questCount-1);assert.deepEqual((await snapshot()).progress,won.progress);
  results.push({viewport,facts:true,filters:true,lockedAdventure:true,replay:true,accessPreserved:true,browsingIsolated:true,completion:true});
 }
 const astronomy=scenes.has('astronomy')?await verifyAstronomicalRendering({send,evaluate},url):null;
 const issueRegressions=scenes.has('issueRegressions')?await verifySkyIssueRegressions({send,evaluate},url):null;
 const celestial=scenes.has('celestial')?await verifyCelestialUX({send,evaluate},url):null;
 assert.deepEqual(errors,[]);const report={results,astronomy,issueRegressions,celestial,uncaughtErrors:errors};if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await closeBrowser(send)}

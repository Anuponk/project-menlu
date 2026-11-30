import {REPLAY_FROM_REVIEW} from './cdp-client.mjs';
import {revealVictoryResults} from './cdp-client.mjs';
import assert from 'node:assert/strict';
import {verifyCelestialUX} from './celestial-ux-browser.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {connectBrowser,closeBrowser,acknowledgeLearningMilestones} from './cdp-client.mjs';
import {CONTENT_CONSTELLATIONS,CONTENT_PACKS} from '../src/campaign/content.js';
import {canonicalQuestList} from '../src/campaign/canonical-quests.js';
import {PERFORMANCE_BADGES} from '../src/campaign/performance.js';
import {verifyAstronomicalRendering} from './astronomical-rendering-browser.mjs';
import {verifySkyIssueRegressions} from './sky-issue-513-514-browser.mjs';
const {send,evaluate,errors}=await connectBrowser({legacyUx:true}),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const url=new URL(process.env.LUMEN_TEST_URL||'http://127.0.0.1:8000/');url.searchParams.set('qa','new');
const snapshot=()=>evaluate('lumenDiagnostics.snapshot()');
async function ready(controlled=false){for(let i=0;i<150;i++){if(await evaluate(`!!window.lumenDiagnostics && (!${controlled} || !!navigator.serviceWorker.controller)`))return;await sleep(100)}throw Error('Application did not start: '+JSON.stringify(errors))}
async function click(selector){if(/^#skyReveal/.test(selector))await revealVictoryResults(evaluate);const p=await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)}),r=e.getBoundingClientRect();if(!r.width||!r.height)throw Error('Hidden target '+${JSON.stringify(selector)});return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...p});await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...p})}
async function fit(){const result=await evaluate(`(()=>{const sheet=document.querySelector('#mapModal .map-sheet'),modal=document.getElementById('mapModal'),r=sheet.getBoundingClientRect(),selectors=['#closeMap','#adventureRail','#sectorTabs','#constellationPages','#openMyChallenges'];return {height:r.height,overflow:Math.max(sheet.scrollHeight-sheet.clientHeight,modal.scrollHeight-modal.clientHeight),targets:selectors.map(s=>{const e=document.querySelector(s),q=e.getBoundingClientRect();return {s,visible:!e.hidden&&!!q.height,inside:q.top>=0&&q.bottom<=innerHeight&&q.left>=0&&q.right<=innerWidth}})}})()`);assert(result.overflow<=2,'Vertical overflow: '+JSON.stringify(result));assert(result.targets.every(t=>!t.visible||t.inside),'Controls outside viewport: '+JSON.stringify(result));return result.height}
async function until(expression){for(let i=0;i<100;i++){if(await evaluate(expression,true))return;await sleep(100)}throw Error('Timed out: '+expression)}
async function cardTextFits(){
 const failures=await evaluate(`(()=>{
  const failures=[];
  for(const card of document.querySelectorAll('#sectorTabs .constellation-card')){
   const bounds=card.getBoundingClientRect();
   const texts=[...card.querySelectorAll('strong,small')].map(text=>{const range=document.createRange();range.selectNodeContents(text);return {label:text.textContent,r:range.getBoundingClientRect()}});
   for(const {label,r} of texts)if(r.top<bounds.top+1||r.bottom>bounds.bottom-1||r.left<bounds.left+1||r.right>bounds.right-1)failures.push({label,card:bounds.toJSON(),text:r.toJSON()});
   for(let i=0;i<texts.length;i++)for(let j=i+1;j<texts.length;j++){const a=texts[i],b=texts[j];if(Math.min(a.r.bottom,b.r.bottom)-Math.max(a.r.top,b.r.top)>1&&Math.min(a.r.right,b.r.right)-Math.max(a.r.left,b.r.left)>1)failures.push({overlap:[a.label,b.label]});}
  }
  return failures;
 })()`);
 assert.deepEqual(failures,[],'Every constellation label, status and badge percentage must fit completely without overlapping');
}

async function press(key) {
 await send('Input.dispatchKeyEvent',{type:'keyDown',key,code:key});
 await send('Input.dispatchKeyEvent',{type:'keyUp',key,code:key});
}
async function captureFact(view, viewport) {
 const destination=process.env.LUMEN_FACT_SCREENSHOTS;
 if(!destination||viewport.width!==390)return;
 const shot=await send('Page.captureScreenshot',{format:'png'});
 fs.writeFileSync(path.join(destination,'ci-constellations-'+view+'.png'),Buffer.from(shot.data,'base64'));
}

const results=[];
try{
 await send('Page.enable');await send('Runtime.enable');
 for(const viewport of [{width:360,height:640,mobile:true},{width:390,height:844,mobile:true},{width:1440,height:900,mobile:false}]){
  await send('Emulation.setDeviceMetricsOverride',{...viewport,deviceScaleFactor:1});
  await send('Emulation.setTouchEmulationEnabled',{enabled:viewport.mobile,maxTouchPoints:1});
  const fixture=await send('Page.addScriptToEvaluateOnNewDocument',{source:'localStorage.clear();localStorage.setItem("lumenQaProgressV1",JSON.stringify({solved:{0:1,1:1},badges:{historical:1},performances:{0:{version:3,badges:{autonomy:true,speed:true,noError:true,mastery:true}}}}));localStorage.setItem("lumenSound","off");localStorage.setItem("lumenTutorialSeen","1");localStorage.setItem("lumenQaTutorialSeen","1");localStorage.setItem("lumenQaTutorialCompletedV1","1");localStorage.setItem("lumenWelcomeDayV1",new Date().toLocaleDateString("en-CA"));localStorage.setItem("lumenInstallLater",String(Date.now()));localStorage.setItem("lumenPushChoice","later");'});
  await send('Page.navigate',{url:url.href});await ready(true);await sleep(1500);await ready();await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:fixture.identifier});await acknowledgeLearningMilestones(evaluate);
  await click('#openSky');const original=await snapshot(),height=await fit();
  // #985: badge completion is local: adventure line, accessible vs whole catalogue, « À compléter ».
  assert.match(await evaluate(`document.getElementById('adventureBadges').textContent`),/^Badges \d+\/400 · \d+ %$/,'4 badges x 100 quests in the first Adventure');
  assert.match(await evaluate(`document.getElementById('adventureBadges').title`),/Aventures accessibles : \d+\/\d+ badges .*Catalogue complet : \d+\/3\s?520 /,'catalogue figure stays separate');
  await click('#badgeFilter');
  assert.equal(await evaluate(`document.getElementById('badgeFilter').getAttribute('aria-pressed')`),'true');
  assert.equal(await evaluate(`[...document.querySelectorAll('#sectorTabs .constellation-card-slot')].filter(s=>!s.hidden).length`),await evaluate(`document.querySelectorAll('#sectorTabs .constellation-card[data-badges-complete="false"]').length`),'only constellations missing a badge stay visible');
  assert.equal(await evaluate(`document.documentElement.scrollWidth<=innerWidth`),true,'no horizontal scroll with the filter');
  await click('#badgeFilter');
  assert.equal(await evaluate(`document.getElementById('badgeFilter').getAttribute('aria-pressed')`),'false');
  await cardTextFits();
  const rewardCounts=await evaluate(`Array.from(document.querySelectorAll('#sectorTabs .constellation-card')).map(card=>({counts:card.getAttribute('aria-label').match(new RegExp('([0-9]+)[/]([0-9]+)')).slice(1).map(Number),primary:card.querySelectorAll('.sky-star').length,total:card.querySelectorAll('.quest-secondary-star').length,earned:card.querySelectorAll('.quest-secondary-star.on').length,crowns:card.querySelectorAll('.quest-reward-orbit').length}))`);
  for(const card of rewardCounts){assert.equal(card.total,Math.max(0,card.counts[1]-card.primary));assert.equal(card.earned,Math.max(0,card.counts[0]-card.primary));assert.equal(card.crowns,0);}
  if(viewport.width===360){
   for(const [width,height,font] of [[320,568,11],[360,640,14],[390,844,16]]){
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
    await evaluate(`(()=>{const style=document.createElement('style');style.id='fixtureCardFont';style.textContent='#sectorTabs .constellation-card strong,#sectorTabs .constellation-card small{font-size:${font}px!important}';document.head.appendChild(style)})()`);
    await cardTextFits();
    await evaluate(`document.getElementById('fixtureCardFont').remove()`);
   }
   await send('Emulation.setDeviceMetricsOverride',{...viewport,deviceScaleFactor:1});
  }
  assert.equal(await evaluate('document.querySelectorAll(".sky-navigation").length'),1);assert.equal(await evaluate('document.querySelectorAll("#sectorTabs").length'),1);assert.equal(await evaluate('document.querySelectorAll("#mapDetail").length'),1);
  assert.equal(await evaluate('document.querySelectorAll("#sectorTabs .constellation-card").length'),6,JSON.stringify(await evaluate('({rect:document.getElementById("openSky").getBoundingClientRect().toJSON(),viewport:[innerWidth,innerHeight],mapHidden:document.getElementById("mapModal").hidden,sky:lumenDiagnostics.skySnapshot(),overlays:[...document.querySelectorAll("[id$=Overlay]")].filter(e=>!e.hidden).map(e=>e.id),hit:(()=>{const r=document.getElementById("openSky").getBoundingClientRect();return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.outerHTML})()})')));
  assert.equal(await evaluate('lumenDiagnostics.skySnapshot().pages'),2);
  await until('document.querySelectorAll("#sectorTabs .constellation-fact-button").length===6');
  const overviewButton = '#sectorTabs .constellation-card-slot:first-child .constellation-fact-button';
  const factDialog = '#constellationFact';
  const factRead = 'document.querySelector("#constellationFact").textContent';
  const beforeFact = await snapshot();
  const beforeFactView = await evaluate('lumenDiagnostics.skySnapshot()');
  const beforeFactLayout = await evaluate('document.getElementById("sectorTabs").getBoundingClientRect().toJSON()');
  await captureFact('mon-ciel-apercu', viewport);
  await click(overviewButton);
  assert.equal(await evaluate('document.getElementById("constellationFact").open'), true);
  assert.equal(await evaluate('lumenDiagnostics.skySnapshot().view'), 'overview');
  assert.equal(await evaluate('document.activeElement.textContent'), 'Fermer');
  const overviewFact = await evaluate(factRead);
  assert.match(overviewFact, /Grande Ourse/);
  assert.match(overviewFact, /1[\s\u202f]280\s*°²/);
  assert.match(overviewFact, /3e sur 88/);
  assert.equal(await evaluate('document.querySelector("#constellationFact select").options.length'), 88);
  await captureFact('mon-ciel-fiche', viewport);
  await press('Tab');
  assert.equal(await evaluate('document.activeElement.tagName'), 'SELECT');
  await press('Tab');
  assert.equal(await evaluate('document.activeElement.textContent'), 'Fermer');
  await press('Escape');
  await until('!document.getElementById("constellationFact").open');
  await until(`document.activeElement.matches(${JSON.stringify(overviewButton)})`);
  assert.deepEqual(await evaluate('lumenDiagnostics.skySnapshot()'), beforeFactView);
  assert.deepEqual(await evaluate('document.getElementById("sectorTabs").getBoundingClientRect().toJSON()'), beforeFactLayout);
  assert.deepEqual((await snapshot()).progress, beforeFact.progress);
  await click('#constellationNext');assert.equal(await evaluate('document.querySelectorAll("#sectorTabs .constellation-card").length'),4);await fit();
  await click('#adventureRail .locked');assert.equal(await evaluate('document.getElementById("adventureNotice").hidden'),false);
  // #1044: one shop visit per voluntary display (re-renders of the offer never count).
  assert.equal(await evaluate('document.getElementById("adventureNotice").dataset.offerVisits'),'1');
  // #731/#819: guest pricing, hidden server purchase count and the free mastery path.
  const offer=await evaluate(`(()=>{const o=document.getElementById('adventureNoticeOffer'),q=s=>o.querySelector(s);return {visible:!o.hidden,copyHidden:document.getElementById('adventureNoticeCopy').hidden,unit:q('[data-offer=unit]')?.getAttribute('aria-label'),unitDisabled:q('[data-offer=unit]')?.disabled,sky:q('[data-offer=sky]')?.getAttribute('aria-label'),skyDisabled:q('[data-offer=sky]')?.disabled,soon:!!q('.adventure-offer-soon'),cap:q('.adventure-offer-cap')?.textContent,mastery:q('[data-offer-mastery]')?.textContent,signin:!!q('[data-offer=signin]'),whyHidden:q('.adventure-offer-why-text').hidden}})()`);
  assert.equal(offer.visible&&offer.copyHidden,true,'The offer replaces the generic lock text');
  assert.match(offer.unit,/1 €/);assert.match(offer.sky,/5 €/);assert.equal(offer.unitDisabled&&offer.skyDisabled,true,'No purchase before a payment provider is connected');
  assert.equal(offer.soon,true);assert.equal(offer.cap,'','Guest QA cannot show a confirmed purchase count');
  assert.match(offer.mastery,/en maîtrisant à 100 % l’aventure précédente/);
  assert.match(offer.mastery,/Il te reste \d+ quêtes? et \d+ badges? à acquérir pour la débloquer gratuitement/);
  assert.equal(await evaluate('document.documentElement.scrollTop'),0,'The offer keeps the page stationary');
  assert.equal(offer.signin,false,'QA sessions never offer account creation');assert.equal(offer.whyHidden,true);
  const offerLayout=await evaluate(`(()=>{
   const offers=[...document.querySelectorAll('#adventureNoticeOffer .adventure-offer-card')];
   return {order:offers.map(card=>card.querySelector('button').dataset.offer),
    scope:offers[0].querySelector('.adventure-offer-extent')?.textContent,
    terms:document.querySelector('.adventure-offer-terms-summary').textContent,
    free:document.getElementById('adventureNoticeClose').textContent};
  })()`);
  assert.deepEqual(offerLayout.order,['sky','unit'],'The whole sky is the primary offer');
  assert.match(offerLayout.scope,/\d+ aventures? .* \d+ constellations?/);
  assert.match(offerLayout.terms,/Achat unique .* Sans abonnement .* Sans publicit\u00e9/);
  assert.equal(offerLayout.free,'Continuer gratuitement');
  assert.equal(await evaluate("document.activeElement.id"),'adventureNoticeTitle','initial focus presents the offer from the start');
  if(process.env.LUMEN_SHOP_CAPTURES){
   const shot=await send('Page.captureScreenshot',{format:'png'});
   fs.writeFileSync(path.join(process.env.LUMEN_SHOP_CAPTURES,'shop-'+viewport.width+'.png'),Buffer.from(shot.data,'base64'));
  }
  await press('Tab');
  assert.equal(await evaluate("document.activeElement.dataset.offer"),'terms','keyboard reaches offer links');
  await evaluate(`document.querySelector('#adventureNoticeOffer [data-offer=why]').scrollIntoView({block:'center'})`);await click('#adventureNoticeOffer [data-offer=why]');
  assert.equal(await evaluate(`!document.querySelector('#adventureNoticeOffer .adventure-offer-why-text').hidden&&document.querySelector('#adventureNoticeOffer [data-offer=why]').getAttribute('aria-expanded')==='true'`),true,'Pourquoi reveals the funding text');
  assert.equal(await evaluate(`(()=>{const d=document.querySelector('#adventureNotice>div'),r=d.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&document.documentElement.scrollWidth<=innerWidth})()`),true,'The offer never overflows horizontally');
  await evaluate(`document.getElementById('adventureNoticeClose').scrollIntoView({block:'center'})`);assert.equal(await evaluate('lumenDiagnostics.skySnapshot().viewedAdventure'),CONTENT_PACKS[0].id);await click('#adventureNoticeClose');
  await click('#adventureRail .locked');assert.equal(await evaluate('document.getElementById("adventureNotice").dataset.offerVisits'),'2','a second voluntary display is a second visit');await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape'});assert.equal(await evaluate('document.getElementById("adventureNotice").hidden'),true);assert.equal(await evaluate('document.getElementById("mapModal").hidden'),false);assert.equal(await evaluate('document.activeElement.dataset.packId'),CONTENT_PACKS[1].id,'Locked notice restores focus without closing Mon ciel');
  await click('#constellationPrevious');await click('#sectorTabs .constellation-card');assert.equal(await evaluate('lumenDiagnostics.skySnapshot().view'),'detail');
  const questCards='[...document.querySelectorAll("#puzzleGrid .puzzle-card")]';
  const detailBeforeFilter=await evaluate(questCards+'.map(card=>({id:card.dataset.questId,hidden:card.hidden,full:card.querySelectorAll(".performance-slot.earned").length===4}))');
  assert(detailBeforeFilter.some(card=>card.full),'fixture includes a completed quest with all badges');
  assert(detailBeforeFilter.some(card=>!card.full),'fixture includes quests with missing badges');
  await click('#badgeFilter');
  assert.deepEqual(await evaluate(questCards+'.filter(card=>!card.hidden).map(card=>card.dataset.questId)'),
   detailBeforeFilter.filter(card=>!card.full).map(card=>card.id),'detail shows only quests still missing badges in catalogue order');
  await click('#constellationBack');
  assert.equal(await evaluate("document.getElementById('badgeFilter').getAttribute('aria-pressed')"),'true','filter persists back to the overview');
  await click('#sectorTabs .constellation-card-slot:not([hidden]) .constellation-card');
  assert.deepEqual(await evaluate(questCards+'.filter(card=>!card.hidden).map(card=>card.dataset.questId)'),
   detailBeforeFilter.filter(card=>!card.full).map(card=>card.id),'returning to detail reapplies the same filter');
  await click('#badgeFilter');
  assert.deepEqual(await evaluate(questCards+'.filter(card=>!card.hidden).map(card=>card.dataset.questId)'),
   detailBeforeFilter.map(card=>card.id),'toggling off restores every quest');
  if(viewport.width===360){
   // Keep a completed constellation open, as when the last badge becomes available.
   const allBadges=Object.fromEntries(PERFORMANCE_BADGES.map(key=>[key,true]));
   const completed={solved:{},performances:{},canonicalQuestState:{}};
   for(const quest of canonicalQuestList().filter(q=>q.constellationId===CONTENT_CONSTELLATIONS[0].id)){
    if(quest.legacyIndex===null)completed.canonicalQuestState[quest.id]={solved:true,badges:allBadges};
    else{
     completed.solved[quest.legacyIndex]=1;
     completed.performances[quest.legacyIndex]={version:3,badges:allBadges};
    }
   }
   await evaluate(`(()=>{
    const progress=lumenDiagnostics.snapshot().progress;
    const completed=${JSON.stringify(completed)};
    window.__badgeFilterFixture=Object.fromEntries(Object.keys(completed).map(key=>[key,progress[key]]));
    for(const key of Object.keys(completed))progress[key]={...progress[key],...completed[key]};
   })()`);
   await click('#constellationBack');await click('#sectorTabs .constellation-card');
   await click('#badgeFilter');
   assert.equal(await evaluate(`document.querySelectorAll('#puzzleGrid .puzzle-card:not([hidden])').length`),0);
   assert.equal(await evaluate(`document.querySelector('#mapDetail [role=status].badge-filter-empty').hidden`),false);
   await click('#badgeFilter');
   assert.equal(await evaluate(`document.querySelector('#mapDetail [role=status].badge-filter-empty').hidden`),true);
   await evaluate(`Object.assign(lumenDiagnostics.snapshot().progress,window.__badgeFilterFixture)`);
   await click('#constellationBack');await click('#sectorTabs .constellation-card');
  }
  const detailButton = '#skyCard .constellation-fact-button';
  await captureFact('mon-ciel-detail', viewport);
  await click(detailButton);
  assert.equal(await evaluate(factRead), overviewFact, 'Both entry points show the same content');
  await click(factDialog + ' button');
  await until(`document.activeElement.matches(${JSON.stringify(detailButton)})`);
  if (viewport.width === 390) {
   await send('Network.enable');
   await until(`caches.match('/src/campaign/constellation-facts.js').then(Boolean)`);
   await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
   try {
    await click(detailButton);
    await evaluate(`(()=>{const select=document.querySelector('#constellationFact select');select.selectedIndex=0;select.dispatchEvent(new Event('change'))})()`);
    assert.notEqual(await evaluate(factRead), overviewFact, 'A second constellation is readable without network');
    assert.equal(await evaluate('navigator.onLine'),false);
    assert.equal(await evaluate(`fetch('/src/campaign/constellation-facts.js',{cache:'reload'}).then(response=>response.ok)`,true),true,'Worker serves the editorial module offline');
    await click(factDialog + ' button');
    await until(`document.activeElement.matches(${JSON.stringify(detailButton)})`);
   } finally {
    await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
   }
  }
  assert.deepEqual((await snapshot()).progress, beforeFact.progress, 'Reading facts cannot edit player progress or badges');
  const overviewRewardCount=rewardCounts[0];
  assert.equal(await evaluate('document.querySelectorAll("#skyCard .quest-secondary-star").length'),overviewRewardCount.total,'Detail and overview share actual reward totals');
  assert.equal(await evaluate('document.querySelectorAll("#skyCard .quest-secondary-star.on").length'),overviewRewardCount.earned);

  await click('#puzzleGrid .puzzle-card.done');assert.equal(await evaluate("document.getElementById('skyReveal').classList.contains('quest-review')"),true,'A completed quest opens its review');await evaluate(REPLAY_FROM_REVIEW);assert((await snapshot()).replayMode);assert.deepEqual((await snapshot()).progress,original.progress);
  await click('#openSky');await click('#closeMap');assert((await snapshot()).replayMode,'Browsing must preserve replay');

  if(viewport.width===360){
   const base=canonicalQuestList().filter(q=>q.packId===CONTENT_PACKS[0].id);
   const first=base.findLast(q=>q.constellationId===base[0].constellationId&&q.legacyIndex!==null);
   const next=base.find(q=>q.constellationId!==first.constellationId);
   const all=Object.fromEntries(PERFORMANCE_BADGES.map(key=>[key,true]));
   const seeded={solved:{},performances:{},canonicalQuestState:{},badges:{historical:1}};
   for(const quest of base){
    const badges=quest===first||quest===next?{}:all;
    if(quest.legacyIndex===null)seeded.canonicalQuestState[quest.id]={solved:true,badges};
    else{
     seeded.solved[quest.legacyIndex]=1;
     seeded.performances[quest.legacyIndex]={version:3,badges};
    }
   }
   await evaluate(`localStorage.setItem('lumenQaProgressV1',${JSON.stringify(JSON.stringify(seeded))});localStorage.removeItem('lumenActiveAttemptV1');localStorage.removeItem('lumenQualifyingStartsV1')`);
   await send('Page.reload',{ignoreCache:true});await sleep(500);await ready();await acknowledgeLearningMilestones(evaluate);
   await click('#openSky');
   await evaluate(`document.querySelector('#adventureRail button').click();document.querySelector('#sectorTabs .constellation-card').click()`);
   await click('#badgeFilter');
   await evaluate(`document.querySelector('[data-quest-id="${first.id}"]').click()`);
   await evaluate(REPLAY_FROM_REVIEW);
   await evaluate('(()=>{const s=lumenDiagnostics.snapshot();lumenDiagnostics.setBoard(s.puz.sol.map(c=>Array.from({length:s.n},(_,i)=>i===c?2:0)))})()');
   await until('!document.getElementById("skyReveal").hidden');
   await evaluate('document.getElementById("skyRevealNext").click()');
   await until(`lumenDiagnostics.snapshot().levelIndex===${next.legacyIndex}`);
   await evaluate('(()=>{const s=lumenDiagnostics.snapshot();lumenDiagnostics.setBoard(s.puz.sol.map(c=>Array.from({length:s.n},(_,i)=>i===c?2:0)))})()');
   await until('!document.getElementById("skyReveal").hidden');
   assert.match(await evaluate('document.getElementById("skyRevealNext").textContent'),/Mon ciel/i,'last matching quest offers Mon ciel');
   await evaluate('document.getElementById("skyRevealNext").click()');
   await until('!document.getElementById("mapModal").hidden');
   assert.equal(await evaluate("document.getElementById('badgeFilter').getAttribute('aria-pressed')"),'true');
  }
  // Real prior progression beyond Adventure 1 remains accessible after reload.
  await evaluate(`localStorage.setItem('lumenQaProgressV1',JSON.stringify({solved:Object.fromEntries(Array.from({length:100},(_,i)=>[i,1])),badges:{historical:1}}));localStorage.removeItem('lumenActiveAttemptV1');localStorage.removeItem('lumenQualifyingStartsV1')`);
  await send('Page.reload',{ignoreCache:true});await sleep(500);await ready();await acknowledgeLearningMilestones(evaluate);await click('#openSky');
  const restored=await snapshot();assert.equal(restored.levelIndex,100);assert.equal(await evaluate('lumenDiagnostics.skySnapshot().activeAdventure'),CONTENT_PACKS[1].id);
  await click('#adventureRail button');assert.equal(await evaluate('lumenDiagnostics.skySnapshot().viewedAdventure'),CONTENT_PACKS[0].id);assert.equal(await evaluate('lumenDiagnostics.skySnapshot().activeAdventure'),CONTENT_PACKS[1].id);assert.deepEqual(await snapshot(),restored);
  for(const count of [1,6,7,12,103]){
   const model={version:1,skies:[{id:'fixture-sky',label:'Ciel de test',packs:Array.from({length:40},(_,p)=>({id:'fixture-'+p,skyId:'fixture-sky',order:p,displayName:'Aventure '+(p+1),legacyQuestStart:p*count,questCount:count,accessible:p===0||p===1,constellations:Array.from({length:count},(_,i)=>({id:`fixture-${p}-${i}`,packId:'fixture-'+p,label:'Constellation '+(i+1),questStart:p*count+i,questCount:1,legacyIndex:i%24,accessible:p===0||p===1}))}))},{id:'locked-sky',label:'Ciel extraordinaire',packs:[{id:'future',skyId:'locked-sky',displayName:'Future aventure',accessible:false,constellations:[]}]}]};
   // Use a stable fixture current quest inside the first synthetic Adventure.
   model.skies[0].packs[0].legacyQuestStart=0;model.skies[0].packs[0].questCount=1000;
   await evaluate(`lumenDiagnostics.setSkyCatalogue(${JSON.stringify(model)})`);
   while(await evaluate('lumenDiagnostics.skySnapshot().page>0'))await click('#constellationPrevious');
   assert.equal(await evaluate('document.querySelectorAll("#sectorTabs .constellation-card").length'),Math.min(6,count));
   assert.equal(await evaluate('document.getElementById("constellationPages").hidden'),count<=6);
   const largeHeight=await fit();assert(Math.abs(largeHeight-height)<=2,'Catalogue growth changes height');
   if(count===7&&viewport.mobile){const r=await evaluate('(()=>{const r=document.getElementById("sectorTabs").getBoundingClientRect();return {left:r.left,right:r.right,top:r.top}})()');const point={x:r.right-25,y:r.top+35};await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});for(let step=1;step<=8;step++)await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:point.x-(r.right-r.left-50)*step/8,y:point.y}]});await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});assert.equal(await evaluate('lumenDiagnostics.skySnapshot().page'),1,'Real touch swipe advances one page');assert.equal(await evaluate('lumenDiagnostics.skySnapshot().view'),'overview','Swipe cannot open a constellation');await click('#constellationPrevious')}
   for(let page=1;page<Math.ceil(count/6);page++)await click('#constellationNext');
   assert.equal(await evaluate('document.querySelectorAll("#sectorTabs .constellation-card").length'),count%6||6);
   assert.equal(await evaluate('document.getElementById("skyPicker")===null'),true,'Obsolete sky selector must be absent');
   await click('#adventureRail button:nth-child(2)');assert.equal(await evaluate('lumenDiagnostics.skySnapshot().viewedAdventure'),'fixture-1');
   model.skies[0].packs[1].accessible=false;
   await evaluate(`lumenDiagnostics.setSkyCatalogue(${JSON.stringify(model)},{reset:false})`);assert.equal(await evaluate('lumenDiagnostics.skySnapshot().viewedAdventure'),'fixture-0');
   assert.deepEqual((await snapshot()).progress,restored.progress,'Synthetic browsing cannot mutate real progression');
  }
  await evaluate('lumenDiagnostics.setSkyCatalogue(null)');await fit();
  const shot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(`docs/validation/issue96-${viewport.width}.png`,Buffer.from(shot.data,'base64'));
  // New player completes the free Adventure and sees a locked next Adventure.
  await evaluate(`localStorage.setItem('lumenQaProgressV1',JSON.stringify({solved:Object.fromEntries(Array.from({length:${CONTENT_PACKS[0].questCount-1}},(_,i)=>[i,1])),badges:{historical:1}}));localStorage.removeItem('lumenActiveAttemptV1');localStorage.removeItem('lumenQualifyingStartsV1')`);
  await send('Page.reload',{ignoreCache:true});await sleep(500);await ready();await acknowledgeLearningMilestones(evaluate);
  assert.equal((await snapshot()).levelIndex,CONTENT_PACKS[0].questCount-1);
  await evaluate('(()=>{const s=lumenDiagnostics.snapshot();lumenDiagnostics.setBoard(s.puz.sol.map(c=>Array.from({length:s.n},(_,i)=>i===c?2:0)))})()');await until('!document.getElementById("skyReveal").hidden');await until('!document.getElementById("skyRevealResults").hidden');assert(await evaluate('document.querySelectorAll("#skyReveal .new-star,#skyReveal .new-secondary").length')>0,'Every victory visibly changes the sky');assert.equal(await evaluate('document.querySelectorAll("#skyReveal .quest-reward-orbit").length'),0);await evaluate('document.getElementById("skyRevealNext").scrollIntoView({block:"center",behavior:"instant"})');await click('#skyRevealNext');
  assert.doesNotMatch(await evaluate('document.getElementById("adventureNoticeTitle").textContent'),/Aventure terminée/,'An Adventure with unplayed canonical quests must not celebrate completion');
  const won=await snapshot();assert.equal(won.progress.solved[CONTENT_PACKS[0].questCount],undefined);
  await send('Page.reload',{ignoreCache:true});await sleep(500);await ready();assert.equal((await snapshot()).levelIndex,CONTENT_PACKS[0].questCount-1);assert.deepEqual((await snapshot()).progress,won.progress);
  results.push({viewport,height,pagination:[1,6,7,12,103],adventures:40,multipleSkies:true,accessPreserved:true,browsingIsolated:true,lockedAdventure:true,replay:true,completion:true,noVerticalOverflow:true,cardTextFits:true,secondaryStarsForShortfalls:true,noCrowns:true});
 }
 const astronomy=await verifyAstronomicalRendering({send,evaluate},url);
 const issueRegressions=await verifySkyIssueRegressions({send,evaluate},url);
 const celestial=await verifyCelestialUX({send,evaluate},url);
 assert.deepEqual(errors,[]);const report={results,astronomy,issueRegressions,celestial,uncaughtErrors:errors};if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await closeBrowser(send)}

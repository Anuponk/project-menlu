import assert from 'node:assert/strict';
import fs from 'node:fs';
import {connectBrowser,navigateAndWait,closeBrowser,acknowledgeLearningMilestones,openV2Quest} from './cdp-client.mjs';
import {multiAccountFixture} from './fixtures/multi-account-browser.mjs';
import {canonicalQuestList} from '../src/campaign/canonical-quests.js';
import {currentCatalogueOrigin} from '../src/campaign/catalogue-origin.js';
import {CONTENT_PACKS} from '../src/campaign/content.js';

// #1115: two adjacent owned adventures. V2 Mon ciel steps one adventure at a time and a
// locked one opens its offer (D18), so the reviewer reaches owned adventures in order.
const quests=canonicalQuestList(),owned=[CONTENT_PACKS[1].id,CONTENT_PACKS[2].id];
const lateLegacy=quests.findLast(q=>q.packId===owned[0]&&q.legacyIndex!==null);
const lateCanonical=quests.findLast(q=>q.packId===owned[1]&&q.legacyIndex===null);
const profile={catalogueOrigin:currentCatalogueOrigin,solved:{},historyBackup:{},badges:{},stars:{},performances:{},noHint:{},canonicalQuestState:{},daily:{dates:{},rewards:{}},challenges:{},xp:0,shards:3,walletRevision:1,skyScore:0,skyHistoryVersion:4};
const {send,evaluate,errors}=await connectBrowser();
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(expression){
 for(let i=0;i<140;i++){if(await evaluate(expression,true))return;await wait(100)}
 const detail=await evaluate(`({
  reads:window.__reviewReads,online:navigator.onLine,
  map:document.getElementById('mapModal')?.hidden,owner:localStorage.getItem('lumenCloudOwnerId'),
  status:document.getElementById('playReviewStatus')?.textContent,
  auth:document.getElementById('authUser')?.textContent
 })`);
 throw Error('Timed out: '+expression+' '+JSON.stringify({detail,errors}));
}
// #1115: the shipped V2 Mon ciel; quest rows act through the same review guards as the V1 cards.
const card=q=>'#v2Sky .v2-quest-row[data-quest-id="'+q.id+'"]';
const openSky=()=>evaluate(`(async()=>{document.querySelector('#v2Nav [data-v2-tab="sky"]').click();await new Promise(r=>setTimeout(r,80))})()`,true);
const click=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
const visibleStatus="!document.getElementById('playReviewStatus').hidden";
const mapOpen="!document.getElementById('mapModal').hidden";
const currentQuest=q=>`document.getElementById('campaignMapLabel').textContent.startsWith(${JSON.stringify('Quête '+q.ordinal+' - ')})`;
const activeAttempt="JSON.parse(localStorage.getItem('lumenActiveAttemptV1')||'null')";
async function selectConstellation(q){
 await openSky();
 assert.notEqual(await evaluate(`(async()=>{const wait=ms=>new Promise(r=>setTimeout(r,ms)),sky=document.getElementById('v2Sky');
  if(sky.dataset.mode==='detail'){sky.querySelector('.v2-detail-back')?.click();await wait(60)}
  const card=()=>sky.querySelector('.v2-card[data-constellation-id="${q.constellationId}"]');
  // #1255: another adventure is reached through the header's explorer.
  if(!card()){sky.querySelector('.v2-sky-explore')?.click();
   for(let i=0;i<80&&!sky.querySelector('[data-v2-explore-constellation="${q.constellationId}"]');i++){const t=sky.querySelector('.v2-explorer-toggle[aria-expanded="false"]');if(!t)break;t.click()}
   sky.querySelector('[data-v2-explore-constellation="${q.constellationId}"]')?.closest('.v2-explorer-adventure').querySelector('.v2-explorer-go').click();await wait(40)}
  if(!card())return 'no card';card().click();await wait(80);return sky.dataset.mode})()`,true),'no card','V2 constellation '+q.constellationId);
}
async function selectQuest(q){
 assert.equal(await openV2Quest(evaluate,{constellationId:q.constellationId,questId:q.id}),'ok');
 await until(currentQuest(q));
 assert.equal(await evaluate(mapOpen),false);
}

try{
 await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
 await send('Network.setBlockedURLs',{urls:['*supabase.co*']});
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await send('Page.addScriptToEvaluateOnNewDocument',{source:multiAccountFixture({reviewer:profile,ordinary:profile},'reviewer')+`
  localStorage.setItem('lumenIntroPresentedV1','1');
  const factory=window.supabase.createClient;
  window.supabase.createClient=(...params)=>{
   const client=factory(...params),rpc=client.rpc;
   return {...client,auth:{...client.auth,onAuthStateChange(callback){
    client.auth.onAuthStateChange(callback);
    window.__switchReviewAccount=id=>{
     const session={user:{id}};window.__server.session=session;window.__saveServer();
     callback('SIGNED_IN',session);
    };
   }},rpc:async(name,args)=>{
    if(name==='lumen_get_profile')return {data:[{nickname:'Fixture'}]};
    if(name==='lumen_get_entitlements')return {data:${JSON.stringify(owned.map(entitlement=>({entitlement,source:'admin'})))}};
    if(name==='lumen_can_use_play_review'){
     window.__reviewReads=(window.__reviewReads||0)+1;
     const granted=window.__server.session.user.id==='reviewer'&&args.p_expected_user_id==='reviewer'&&!window.__reviewRevoked;
     if(window.__holdReview)await new Promise(resolve=>window.__releaseReview=resolve);
     return {data:granted};
    }
    return rpc(name,args);
   }};
  };
 `});
 await navigateAndWait({send,evaluate},'Page.navigate',{url:process.env.LUMEN_TEST_URL||'http://127.0.0.1:8000/'});
 await until("document.getElementById('authUser').textContent==='Fixture'&&JSON.parse(localStorage.getItem('lumenCloudDiagnosticsV1')||'[]').some(e=>e.event==='hydration_ready')");
 await acknowledgeLearningMilestones(evaluate);
 await openSky();await until(visibleStatus);
 const stored=await evaluate('structuredClone(window.__server.accounts.reviewer.profile)');
 await selectQuest(lateLegacy);
 assert.equal(await evaluate("localStorage.getItem('lumenActiveAttemptV1')"),null,'Idle direct selection is ephemeral');
 assert.deepEqual(await evaluate('window.__server.accounts.reviewer.profile'),stored);
 await evaluate("document.getElementById('questGo').click();document.getElementById('attemptMask').click()");
 const before=await evaluate(activeAttempt);
 assert.equal(before.state,'RUNNING');
 await openSky();await until(visibleStatus);
 assert.equal(await evaluate("document.getElementById('v2Sky').dataset.mode"),'detail','Review returns to the quest selection');
 await selectQuest(lateCanonical);
 await openSky();await until(visibleStatus);
 await selectQuest(lateLegacy);
 const resumed=await evaluate(activeAttempt);
 assert.equal(resumed.attemptId,before.attemptId);
 assert.equal(resumed.state,'PAUSED');
 assert.equal(resumed.qualifying,before.qualifying);
 assert.deepEqual(resumed.board,before.board);

 await openSky();await until(visibleStatus);
 await selectConstellation(lateCanonical);
 await evaluate("window.__holdReview=true");
 await click(card(lateCanonical));await until('!!window.__releaseReview');
 await evaluate("window.__switchReviewAccount('ordinary');window.__holdReview=false;window.__releaseReview()");
 await until("localStorage.getItem('lumenCloudOwnerId')==='ordinary'");
 assert.equal(await evaluate(currentQuest(lateCanonical)),false,'A delayed grant cannot open the other account board');
 await openSky();await until(mapOpen);
 await selectConstellation(quests.find(q=>q.packId===owned[0]));
 assert.equal(await evaluate(visibleStatus),false);
 const second=quests.filter(q=>q.packId===owned[0])[1];
 assert.equal(await evaluate('document.querySelector('+JSON.stringify(card(second))+').dataset.state'),'locked');
 assert.deepEqual(await evaluate('window.__server.accounts.ordinary.profile.solved'),{});
 await evaluate("window.__switchReviewAccount('reviewer')");
 await until("localStorage.getItem('lumenCloudOwnerId')==='reviewer'");
 await openSky();await until(visibleStatus);
 await selectConstellation(lateCanonical);
 await evaluate("Object.defineProperty(navigator,'onLine',{configurable:true,value:false});window.dispatchEvent(new Event('offline'));");
 await until('!('+visibleStatus+')');
 assert.equal(await evaluate('document.querySelector('+JSON.stringify(card(lateCanonical))+').dataset.state'),'locked');
 await evaluate("delete navigator.onLine;window.dispatchEvent(new Event('online'));");
 await until(visibleStatus);
 await selectQuest(lateCanonical);
 await evaluate(`document.getElementById('attemptMask').click();const s=lumenDiagnostics.snapshot();
  lumenDiagnostics.setBoard(s.puz.sol.map(c=>Array.from({length:s.n},(_,i)=>i===c?2:0)))`);
 await until(`!!window.__server.accounts.reviewer.profile.canonicalQuestState[${JSON.stringify(lateCanonical.id)}]?.solved`);
 assert.deepEqual(await evaluate('Object.keys(window.__server.accounts.reviewer.profile.canonicalQuestState)'),[lateCanonical.id]);
 assert.deepEqual(await evaluate('window.__server.accounts.reviewer.profile.solved'),{});

 await openSky();await until(visibleStatus);
 const next=quests.filter(q=>q.constellationId===lateCanonical.constellationId).find(q=>q.id!==lateCanonical.id);
 await selectConstellation(next);
 await evaluate('window.__reviewRevoked=true');
 await click(card(next));await until("document.getElementById('playReviewStatus').textContent.includes('indisponible')");
 assert.equal(await evaluate(mapOpen),true);
 assert.equal(await evaluate(currentQuest(lateCanonical)),true);
 await evaluate(`(async()=>{const sky=document.getElementById('v2Sky');sky.querySelector('.v2-detail-back')?.click();await new Promise(r=>setTimeout(r,60))})()`,true);
 assert.notEqual(await evaluate(`document.querySelector('#v2Sky .v2-card[data-constellation-id="${lateCanonical.constellationId}"]')?.dataset.state`),'locked','The owned adventure stays open after the review grant is revoked');
 assert.deepEqual(errors,[]);
 const report={mobileViewport:390,syntheticServer:true,legacy:true,canonicalVictory:true,resume:true,accountSwitch:true,offline:true,revocation:true};
 if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report));
}finally{await closeBrowser(send)}

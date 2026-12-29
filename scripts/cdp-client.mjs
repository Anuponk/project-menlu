import { SKY_NAV } from './v2-sky-driver.mjs';

// Chromium can exit before acknowledging its close command. The quality runner
// still owns process cleanup. Never hide a navigation/evaluation/assertion error.
// #695: touching a completed quest in Mon ciel opens its read-only review;
// its Rejouer keeps the former replay entry. No-op for unfinished quests.
export const REPLAY_FROM_REVIEW="(()=>{const r=document.getElementById('skyReveal');if(r&&!r.hidden&&r.classList.contains('quest-review'))document.getElementById('skyRevealRetry').click()})()";
// #682 (I) / #699: a pending local victory uses the single result screen, never
// the historical successOverlay card.
export const PENDING_VICTORY_SHOWN="(()=>{const o=document.getElementById('skyReveal'),old=document.getElementById('successOverlay');return !!o&&!o.hidden&&o.dataset.sync==='pending'&&!old.classList.contains('show')&&document.getElementById('successSub').textContent.includes('en attente')&&!!document.getElementById('skyRevealSync')})()";
export async function closeBrowser(send){
 try{await send('Browser.close')}
 catch(error){if(error?.message!=='CDP timeout after 15s: Browser.close')throw error;}
}

// Navigation regressions wait for and activate the explicit ranking button.
// The ranking suite verifies that the surface never advances automatically.
export async function revealVictoryResults(evaluate){
 for(let i=0;i<150;i++){const phase=await evaluate("document.getElementById('skyReveal')?.dataset.victoryPhase");if(!['celebration','admire'].includes(phase))return;if(phase==='admire'){await evaluate("document.getElementById('skyRevealRanking').click()");return}await new Promise(r=>setTimeout(r,80))}throw Error('Victory ranking button unavailable');
}

// CDP acknowledges navigation before the old document is necessarily replaced.
export async function navigateAndWait({send,evaluate},method,params={}) {
 const previous=await evaluate('performance.timeOrigin');
 await send(method,params);
 for(let i=0;i<100;i++) {
  try{
   if(await evaluate(`performance.timeOrigin !== ${JSON.stringify(previous)} && document.readyState === 'complete' && !!window.lumenDiagnostics`))return;
  }catch(error){
   if(!/Cannot find context|Execution context was destroyed|Inspected target navigated/.test(error.message))throw error;
  }
  await new Promise(resolve=>setTimeout(resolve,100));
 }
 throw Error('Navigation timed out: '+method);
}

// #1115: the shipped V2 arrives once in Mon ciel (D6). A suite exercising the board
// waits for that arrival, then returns to the board through the Jouer tab like a
// player. No-op on the legacy V1 shell or when the arrival kept the board.
export async function playFromSky(evaluate){
 for(let i=0;i<100&&!(await evaluate('!!window.lumenDiagnostics?.uxArrived?.()'));i++)await new Promise(resolve=>setTimeout(resolve,50));
 return evaluate(`(()=>{const map=document.getElementById('mapModal'),tab=document.querySelector('#v2Nav [data-v2-tab="play"]');
  if(document.documentElement.dataset.ux!=='v2'||!map||map.hidden||!tab)return false;tab.click();return map.hidden})()`);
}

// Follow the shipped Mon ciel controls to a constellation, then verify its detail
// is displayed. The portrait carousel keeps the detail inline with the adventure.
export async function openV2Constellation(evaluate, { constellationId, enter = true, activate }){
 // #1255: Mon ciel is one screen and its carousel crosses the whole sky. The adventure
 // arrows first reach the adventure of a catalogue constellation, so that the walk through
 // the carousel stays within one adventure (a synthetic catalogue keeps the full walk).
 const {CONTENT_CONSTELLATIONS,CONTENT_PACKS}=await import('../src/campaign/content.js');
 const packOrder=CONTENT_PACKS.map(pack=>pack.id),packTarget=CONTENT_CONSTELLATIONS.find(entry=>entry.id===constellationId)?.packId??null;
 const target = await evaluate(`(async()=>{
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  if(${enter}){document.querySelector('#v2Nav [data-v2-tab="sky"]').click();await wait(80)}
  const sky=document.getElementById('v2Sky');
  if(!sky||sky.closest('[hidden]'))return null;
  if(sky.dataset.mode==='detail'){sky.querySelector('.v2-detail-back').click();await wait(60)}
  const compact=sky.dataset.mode==='compact';
  const id=${JSON.stringify(constellationId)};
  const selector='#v2Sky '+(compact?'.v2-compact-slide':'.v2-card')+'[data-constellation-id="'+CSS.escape(id)+'"]';
  const card=()=>document.querySelector(selector);
  const step=(attribute,dir)=>sky.querySelector('['+attribute+'="'+dir+'"]:not(:disabled)');
  ${SKY_NAV}
  const adventure=()=>skyNav.shown();
  const dismiss=()=>{const notice=document.getElementById('adventureNotice');
   if(notice&&!notice.hidden){document.getElementById('adventureNoticeClose').click();return true}return false};
  // #1315: the adventure of a catalogue constellation is chosen on its card.
  const wanted=${JSON.stringify(packTarget)};
  if(wanted&&!card()&&adventure()!==wanted){skyNav.open(wanted);dismiss()}
  function findInAdventure(){
   if(!compact)return card();
   const home=adventure();
   for(const dir of [-1,1]){
    const visited=new Set();
    while(!card()){
     const selected=sky.querySelector('.v2-compact-slide[aria-current]')?.dataset.constellationId;
     const arrow=step('data-v2-constellation-step',dir);
     if(!arrow||visited.has(selected))break;
     visited.add(selected);
     arrow.click();
     // The carousel left the adventure: come back and try the other way.
     if(adventure()!==home&&!card()){step('data-v2-constellation-step',-dir)?.click();break}
    }
   }
   return card();
  }
  // A synthetic catalogue names no adventure: walk the cards both ways.
  if(!findInAdventure())for(const dir of [-1,1]){
   const visited=new Set();
   while(!card()){
    const page=adventure();
    if(visited.has(page)||!skyNav.step(dir))break;
    visited.add(page);
    if(dismiss())break;
    if(findInAdventure())break;
   }
  }
  if(skyNav.listed())return null;
  return card()?{selector,compact}:null;
 })()`,true);
 if(!target)return 'no card';
 if(activate)await activate(target.selector);
 else await evaluate(`document.querySelector(${JSON.stringify(target.selector)}).click()`);
 return evaluate(`(async()=>{
  await new Promise(resolve=>setTimeout(resolve,80));
  const sky=document.getElementById('v2Sky');
  if(${target.compact})return sky.querySelector('.v2-compact-panel')?.dataset.constellationId===${JSON.stringify(constellationId)}?'detail':sky.dataset.mode;
  return sky.dataset.mode;
 })()`,true);
}

export async function openV2Quest(evaluate,{constellationId,questId}){
 const detail=await openV2Constellation(evaluate,{constellationId});
 if(detail!=='detail')return detail==='no card'?detail:'no row';
 return evaluate(`(async()=>{
  const row=document.querySelector('#v2Sky .v2-quest-row[data-quest-id="'+CSS.escape(${JSON.stringify(questId)})+'"]');
  if(!row)return 'no row';
  row.click();
  await new Promise(resolve=>setTimeout(resolve,60));
  return 'ok';
 })()`,true);
}

// Test fixtures enter quests directly. Acknowledge teaching milestones through
// their real buttons before exercising the board or opening another modal.
export async function acknowledgeLearningMilestones(evaluate){
 return evaluate(`(()=>{
  const acknowledged=[];
  for(const [overlayId,buttonId] of [["badgeUnlockOverlay","badgeUnlockOk"],["autoCrossUnlockOverlay","autoCrossUnlockOk"]]){
   const overlay=document.getElementById(overlayId);
   if(overlay&&!overlay.hidden){document.getElementById(buttonId).click();if(!overlay.hidden)throw Error("Milestone did not close: "+overlayId);acknowledged.push(overlayId)}
  }
  return acknowledged;
 })()`);
}

// #962: the production Supabase host, blocked for every browser test unless a run
// explicitly opts in (LUMEN_TEST_ALLOW_PRODUCTION=1, never set in CI).
export const PRODUCTION_SUPABASE_BLOCK=process.env.LUMEN_TEST_ALLOW_PRODUCTION==='1'?null:'*://tjdjlavmusmncuszhsuw.supabase.co/*';
// #1483: a navigation that commits while an evaluation is in flight destroys its context and
// Chrome answers « Inspected target navigated or closed » (two CI reruns on 2026-12-23).
// The evaluation is run again once, on the page that replaced it, after that page has loaded;
// the retry is announced, and a second failure is thrown with the expression.
export const NAVIGATED=/Inspected target navigated or closed|Execution context was destroyed|Cannot find context with specified id|Script not found/;
export function createEvaluate(getSend,{wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),log=message=>console.error(message)}={}){
 const once=async(expression,awaitPromise)=>{
  const result=await getSend()('Runtime.evaluate',{expression,awaitPromise,returnByValue:true});
  if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||JSON.stringify(result.exceptionDetails));
  return result.result.value;
 };
 return async function evaluate(expression,awaitPromise=false){
  try{return await once(expression,awaitPromise)}
  catch(error){
   if(!NAVIGATED.test(String(error?.message)))throw error;
   log('cdp: evaluation retried once after a navigation · '+String(expression).slice(0,120));
   for(let n=0;n<50;n++){
    try{if(await once("document.readyState==='complete'",false))break}catch(e){if(!NAVIGATED.test(String(e?.message)))throw e}
    await wait(100);
   }
   try{return await once(expression,awaitPromise)}
   catch(second){throw Error(String(second?.message)+' · after one retry · '+String(expression).slice(0,240))}
  }
 };
}
export async function connectBrowser(){
 const endpoint=process.env.LUMEN_CDP_URL||'http://127.0.0.1:9222';
 let page=null;
 for(let attempt=0;attempt<40&&!page;attempt++){
  try{
   const targets=await(await fetch(endpoint+'/json')).json();
   page=targets.find(t=>t.type==='page'&&t.webSocketDebuggerUrl)||null;
  }catch(_){}
  if(!page)await new Promise(resolve=>setTimeout(resolve,250));
 }
 if(!page)throw Error("No CDP page target available after 10s at "+endpoint);
 const ws=new WebSocket(page.webSocketDebuggerUrl);
 await new Promise(resolve=>ws.onopen=resolve);
 let id=0;const pending=new Map(),errors=[];
 ws.onmessage=event=>{
  const message=JSON.parse(event.data);
  if(message.id){pending.get(message.id)?.(message);pending.delete(message.id)}
  else if(message.method==='Runtime.exceptionThrown')errors.push(message.params.exceptionDetails);
  else if(message.method==='Runtime.consoleAPICalled'){const values=(message.params.args||[]).map(a=>a.value??a.description);if(values.some(v=>String(v).startsWith('lumen-init:')))console.log(...values)}
 };
 function send(method,params={}){return new Promise((resolve,reject)=>{const key=++id;const timeout=setTimeout(()=>{pending.delete(key);reject(Error("CDP timeout after 15s: "+method+(params.expression?" · "+String(params.expression).slice(0,240):"")))},15000);pending.set(key,message=>{clearTimeout(timeout);message.error?reject(Error(JSON.stringify(message.error))):resolve(message.result)});ws.send(JSON.stringify({id:key,method,params}))})}
 const evaluate=createEvaluate(()=>send);
 // #962: browser tests never reach the production Supabase project (they sent ~65k
 // anonymous reads a day to it). Every blocked-URL list a suite sets keeps this host.
 if(PRODUCTION_SUPABASE_BLOCK){
  const raw=send;
  send=(method,params={})=>raw(method,method==='Network.setBlockedURLs'?{...params,urls:[...new Set([...(params.urls||[]),PRODUCTION_SUPABASE_BLOCK])]}:params);
  await send('Network.enable');
  await send('Network.setBlockedURLs',{urls:[]});
 }
 // #1109/#1115: production ships V2 and so does every suite (the V1 test harness is gone).
 return {send,evaluate,errors};
}

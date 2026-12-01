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

// #1115: opens a quest the way a player does in the shipped V2 Mon ciel: the Mon ciel
// tab, the adventure arrows until the constellation card shows, the card, then its
// quest row (the row acts through the same access guards as the former V1 card).
// Resolves to 'ok', 'no card' or 'no row'; never bypasses a locked or hidden control.
// #1115: opens a constellation detail in the shipped V2 Mon ciel (tab, adventure arrows,
// card). Resolves to the sky mode ('detail') or 'no card'; a locked adventure is never crossed.
export function openV2Constellation(evaluate,{constellationId}){
 return evaluate(`(async()=>{const wait=ms=>new Promise(r=>setTimeout(r,ms));
  document.querySelector('#v2Nav [data-v2-tab="sky"]').click();await wait(80);const sky=document.getElementById('v2Sky');
  if(sky.dataset.mode==='detail'){sky.querySelector('.v2-detail-back')?.click();await wait(60)}
  const card=()=>sky.querySelector('.v2-card[data-constellation-id='+${JSON.stringify(JSON.stringify(constellationId))}+']');
  for(const dir of ['-1','1'])for(let i=0;i<14&&!card();i++){const b=sky.querySelector('[data-v2-step="'+dir+'"]');if(!b||b.disabled)break;b.click();await wait(40)}
  if(!card())return 'no card';card().click();await wait(80);return sky.dataset.mode})()`,true);
}

export function openV2Quest(evaluate,{constellationId,questId}){
 return evaluate(`(async()=>{const wait=ms=>new Promise(r=>setTimeout(r,ms)),sky=document.getElementById('v2Sky');
  document.querySelector('#v2Nav [data-v2-tab="sky"]').click();await wait(80);
  if(sky.dataset.mode==='detail'){sky.querySelector('.v2-detail-back')?.click();await wait(60)}
  const card=()=>sky.querySelector('.v2-card[data-constellation-id='+${JSON.stringify(JSON.stringify(constellationId))}+']');
  for(const dir of ['-1','1'])for(let i=0;i<14&&!card();i++){const b=sky.querySelector('[data-v2-step="'+dir+'"]');if(!b||b.disabled)break;b.click();await wait(40)}
  if(!card())return 'no card';card().click();await wait(80);
  const row=sky.querySelector('.v2-quest-row[data-quest-id='+${JSON.stringify(JSON.stringify(questId))}+']');
  if(!row)return 'no row';row.click();await wait(60);return 'ok'})()`,true);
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
// #1115: switches the V1 test harness for the next documents of this connection, for a
// suite whose V2 part is migrated but which still runs a V1-only module afterwards.
export function useLegacyUx(send,legacyUx){
 return send('Page.addScriptToEvaluateOnNewDocument',{source:'window.lumenLegacyUxTestHarness='+!!legacyUx});
}

export async function connectBrowser({legacyUx=false}={}){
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
 function send(method,params={}){return new Promise((resolve,reject)=>{const key=++id;const timeout=setTimeout(()=>{pending.delete(key);reject(Error("CDP timeout after 15s: "+method))},15000);pending.set(key,message=>{clearTimeout(timeout);message.error?reject(Error(JSON.stringify(message.error))):resolve(message.result)});ws.send(JSON.stringify({id:key,method,params}))})}
 async function evaluate(expression,awaitPromise=false){const result=await send('Runtime.evaluate',{expression,awaitPromise,returnByValue:true});if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||JSON.stringify(result.exceptionDetails));return result.result.value}
 // #962: browser tests never reach the production Supabase project (they sent ~65k
 // anonymous reads a day to it). Every blocked-URL list a suite sets keeps this host.
 if(PRODUCTION_SUPABASE_BLOCK){
  const raw=send;
  send=(method,params={})=>raw(method,method==='Network.setBlockedURLs'?{...params,urls:[...new Set([...(params.urls||[]),PRODUCTION_SUPABASE_BLOCK])]}:params);
  await send('Network.enable');
  await send('Network.setBlockedURLs',{urls:[]});
 }
 // #1109/#1115: production always ships V2 (UX_V2_RELEASED) and so do the suites by
 // default. Suites not yet migrated pass {legacyUx:true} to keep the V1 shell on the
 // local test origin only (127.0.0.1); each family drops it once it runs in V2.
 await send('Page.addScriptToEvaluateOnNewDocument',{source:'window.lumenLegacyUxTestHarness='+legacyUx});
 return {send,evaluate,errors};
}

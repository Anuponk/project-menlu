import assert from 'node:assert/strict';
import {canonicalQuestList} from '../src/campaign/canonical-quests.js';
import {acknowledgeLearningMilestones} from './cdp-client.mjs';

// Native app/DOM and real browser storage; Auth/RPC and all player facts synthetic.
export async function verifyCompletedQuestHold({send,evaluate,navigate,url}){
 await send('Page.enable');await send('Runtime.enable');
 const quests=canonicalQuestList(),quest=quests.find(q=>q.legacyIndex===null);
 const owner='00000000-0000-0000-0000-000000000537';
 const solved=Object.fromEntries(quests.filter(q=>q.legacyIndex!==null&&q.ordinal<quest.ordinal).map(q=>[q.legacyIndex,1]));
 const profile={solved,historyBackup:{...solved},badges:{},stars:{},performances:{},noHint:{},
  canonicalQuestState:{[quest.id]:{solved:true,stars:1,badges:{speed:true}}},
  xp:100,shards:10,skyScore:Object.keys(solved).length+1,skyHistoryVersion:4,walletRevision:1,
  daily:{dates:{},rewards:{}},challenges:{}};
 const fixture=`
 const owner=${JSON.stringify(owner)},profile=${JSON.stringify(profile)};
 localStorage.setItem('lumenCloudOwnerId',owner);localStorage.setItem('lumenProgressV1',JSON.stringify(profile));
 localStorage.removeItem('lumenActiveAttemptV1');localStorage.removeItem('lumenQualifyingStartsV1');
 for(const key of ['lumenTutorialSeen','lumenTutorialCompletedV1','lumenSkyTourSeen','lumenSound'])localStorage.setItem(key,key==='lumenSound'?'off':'1');
 window.__questProfile=structuredClone(profile);window.__questHold=true;window.__questWaiting=false;window.__questWrites=0;
 window.supabase={createClient:()=>({auth:{
  getSession:async()=>({data:{session:{user:{id:owner}}}}),getUser:async()=>({data:{user:{id:owner}}}),
  onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},rpc:async(name,args={})=>{
   if(name==='lumen_restore_profile'){
    if(window.__questHold){window.__questWaiting=true;await new Promise(resolve=>window.__releaseQuestRead=resolve)}
    return {data:structuredClone(window.__questProfile)};
   }
   if(name==='lumen_get_progress')return {data:Object.keys(profile.solved).map(key=>({puzzle_id:Number(key)+1}))};
   if(name==='lumen_get_daily')return {data:[]};
   if(name==='lumen_get_engagement')return {data:[{rewarded_days:{}}]};
   if(name==='lumen_cas_profile'){window.__questWrites++;window.__questProfile=structuredClone(args.p_payload);return {data:true}};
   if(name==='lumen_canonical_command_version'||name==='lumen_legacy_command_version')return {error:{code:'PGRST202'},status:404};
   return {data:[]};
  }})};
 `;
 const {identifier}=await send('Page.addScriptToEvaluateOnNewDocument',{source:fixture});
 const until=async expression=>{
  for(let i=0;i<150;i++){if(await evaluate(expression))return;await new Promise(r=>setTimeout(r,100))}
  const blocked=await evaluate(`(()=>{const e=document.querySelector('#v2Nav [data-v2-tab="sky"]'),r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {hit:hit?.id,parent:hit?.parentElement?.id,dialogs:[...document.querySelectorAll('[role="dialog"]')].filter(e=>!e.hidden&&getComputedStyle(e).display!=='none').map(e=>e.id)}})()`);
  throw Error('Quest hold browser timeout: '+expression+' '+JSON.stringify(blocked));
 };
 async function touch(selector){
  await evaluate(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({block:'center',behavior:'instant'})`);
  await until(`(()=>{const e=document.querySelector(${JSON.stringify(selector)}),r=e.getBoundingClientRect();for(let p=e;p;p=p.parentElement){if(p.getAnimations().some(a=>a.playState==='running'&&Number.isFinite(a.effect.getComputedTiming().endTime)))return false}return r.width>0&&r.height>0&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')===e})()`);
  const point=await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)}),r=e.getBoundingClientRect();if(!r.width||!r.height)throw Error('Invisible quest test target');return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
  await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await new Promise(r=>setTimeout(r,50));
 }
 // #1115: the shipped V2 Mon ciel row (#537 sync mark and reason on the row).
 const cardSelector='#v2Sky .v2-quest-row[data-quest-id="'+quest.id+'"]';
 async function openDetail(){
  await acknowledgeLearningMilestones(evaluate);
  await evaluate(`if(!document.getElementById('questStart').hidden)document.getElementById('questGo').click()`);
  await touch('#v2Nav [data-v2-tab="sky"]');await until('!document.getElementById("mapModal").hidden');
  await evaluate(`(async()=>{const sky=document.getElementById('v2Sky'),wait=ms=>new Promise(r=>setTimeout(r,ms));
   if(sky.dataset.mode==='detail'){sky.querySelector('.v2-detail-back')?.click();await wait(60)}
   const card=()=>sky.querySelector('.v2-card[data-constellation-id="${quest.constellationId}"]');
   for(const dir of ['-1','1'])for(let i=0;i<14&&!card();i++){const b=sky.querySelector('[data-v2-step="'+dir+'"]');if(!b||b.disabled)break;b.click();await wait(40)}})()`,true);
  await touch('#v2Sky .v2-card[data-constellation-id="'+quest.constellationId+'"]');
  await until('!!document.querySelector('+JSON.stringify(cardSelector)+')');
 }
 try{
  await send('Network.enable');await send('Network.setBlockedURLs',{urls:['*supabase*']});
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await send('Emulation.setTouchEmulationEnabled',{enabled:true});
  await navigate('Page.navigate',{url:url.href});
  // A first PWA installation reloads its uncontrolled document. Exercise the
  // controlled document, as the existing sky/browser runners do.
  await until('!!navigator.serviceWorker.controller');await navigate('Page.reload');
  await until('window.__questWaiting');
  await openDetail();
  const before=await evaluate('JSON.stringify(lumenDiagnostics.snapshot().progress)');
  const held=await evaluate(`(()=>{const c=document.querySelector(${JSON.stringify(cardSelector)});return {state:c.dataset.state,mark:!!c.querySelector('.v2-quest-held'),label:c.getAttribute('aria-label'),badges:c.querySelector('.v2-quest-badges')?.innerHTML}})()`);
  assert.equal(held.state,'solved','the completed quest stays completed while held');
  assert.equal(held.mark,true,'#537: a discreet sync mark beside the circle');
  assert.match(held.label,/synchronisation/i,'#537: the row label gives the reason');
  const attemptBefore=await evaluate("localStorage.getItem('lumenActiveAttemptV1')");
  await touch(cardSelector);
  assert.match(await evaluate(`document.getElementById('v2Reason-${quest.id}')?.hidden===false?document.getElementById('v2Reason-${quest.id}').textContent:''`),/synchronisation/i,'touching the held row shows the reason');
  assert.equal(await evaluate("localStorage.getItem('lumenActiveAttemptV1')"),attemptBefore,'Disabled replay cannot start an attempt');
  assert.equal(await evaluate('JSON.stringify(lumenDiagnostics.snapshot().progress)'),before,'Browsing/touch cannot grant rewards');
  assert.equal(await evaluate('__questWrites'),0,'Pending hydration has not written a snapshot');
  await evaluate('__questHold=false;__releaseQuestRead()');
  await until(`JSON.parse(localStorage.getItem('lumenCloudDiagnosticsV1')||'[]').some(e=>e.event==='hydration_ready')`);
  await evaluate(`document.querySelector('#v2Nav [data-v2-tab="play"]').click()`);await openDetail();
  await until(`!document.querySelector(${JSON.stringify(cardSelector)}+' .v2-quest-held')`);
  const ready=await evaluate(`(()=>{const c=document.querySelector(${JSON.stringify(cardSelector)});return {label:c.getAttribute('aria-label'),badges:c.querySelector('.v2-quest-badges')?.innerHTML,solved:lumenDiagnostics.snapshot().progress.canonicalQuestState[${JSON.stringify(quest.id)}]}})()`);
  assert.doesNotMatch(ready.label,/synchronisation/i,'released: no sync reason any more');assert.equal(ready.badges,held.badges);
  assert.deepEqual(ready.solved,profile.canonicalQuestState[quest.id]);
  // #695: a completed quest opens its review; touching Rejouer starts the replay.
  await touch(cardSelector);await until('!document.getElementById("skyReveal").hidden');
  await touch('#skyRevealRetry');await until('document.getElementById("mapModal").hidden');
  assert.equal(await evaluate("JSON.parse(localStorage.getItem('lumenActiveAttemptV1')).questId"),quest.id);
  return {mobileTouch:true,completedHeld:true,visibleReason:true,disabledReplay:true,verifiedHydrationReleasesReplay:true,rewardsPreserved:true};
 }finally{await send('Page.removeScriptToEvaluateOnNewDocument',{identifier})}
}

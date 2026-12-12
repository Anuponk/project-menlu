// #1294 lot 2: a guest's win in the shipped page, with a simulated Supabase (no real
// account, no network). Switch closed: nothing new happens. Switch open: a separate
// anonymous session, an empty shadow profile, the server receipt, then the ranking
// run under the guest's id, never through the account client.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {connectBrowser,navigateAndWait,playFromSky} from './cdp-client.mjs';
import {canonicalQuestList} from '../src/campaign/canonical-quests.js';
import {currentCatalogueOrigin} from '../src/campaign/catalogue-origin.js';

const {send,evaluate,errors}=await connectBrowser();
const BASE=process.env.LUMEN_TEST_URL||'http://127.0.0.1:8000/';
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(expression,label=expression){for(let i=0;i<150;i++){try{if(await evaluate(expression))return}catch{}await sleep(100)}throw Error('Timed out: '+label)}
const quest=canonicalQuestList().find(q=>q.ordinal===3&&q.legacyIndex!==null);
assert.ok(quest,'a discovery quest playable as a guest');
const progress={catalogueOrigin:currentCatalogueOrigin,solved:{0:1,1:1},historyBackup:{0:1,1:1},badges:{},stars:{},performances:{},noHint:{},
 daily:{dates:{},rewards:{}},challenges:{},xp:20,skyScore:2,skyHistoryVersion:4,shards:3};
const fixture=open=>`
localStorage.clear();localStorage.setItem('lumenSound','off');localStorage.setItem('lumenPushChoice','off');localStorage.setItem('lumen.locale','fr');
localStorage.setItem('lumenWelcomeDayV1',new Date().toLocaleDateString('en-CA'));
for(const k of ['lumenTutorialSeen','lumenTutorialCompletedV1','lumenSkyTourSeen'])localStorage.setItem(k,'1');
localStorage.setItem('lumenProgressV1',${JSON.stringify(JSON.stringify(progress))});
window.__clients=[];window.__guestCalls=[];window.__mainCalls=[];window.__anonymousSignIns=0;
window.__guestServer={profile:null,receipts:new Map(),runs:new Map()};
const make=(url,key,options)=>{
 const guest=options?.auth?.storageKey==='lumenGuestAuthV1';
 window.__clients.push({guest,storageKey:options?.auth?.storageKey??null,detectSessionInUrl:options?.auth?.detectSessionInUrl??null});
 if(!guest)return {auth:{getSession:async()=>({data:{session:null},error:null}),getUser:async()=>({data:{user:null},error:null}),
   onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>({error:null})},
  rpc:async(name,args)=>{window.__mainCalls.push(name);if(name==='lumen_guest_rankings_open')return {data:${open},error:null};return {data:[],error:null}}};
 const store=options.auth.storage,server=window.__guestServer;
 return {auth:{
   getSession:async()=>({data:{session:JSON.parse(store.getItem('lumenGuestAuthV1')||'null')},error:null}),
   signInAnonymously:async()=>{window.__anonymousSignIns++;const session={access_token:'t',user:{id:'00000000-0000-4000-8000-00000000a001',is_anonymous:true}};store.setItem('lumenGuestAuthV1',JSON.stringify(session));return {data:{user:session.user,session},error:null}},
   signOut:async()=>{store.removeItem('lumenGuestAuthV1');return {error:null}},onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
  rpc:async(name,args)=>{
   window.__guestCalls.push({name,args:structuredClone(args??null)});
   if(name==='lumen_profile_digest')return {data:null,error:{code:'PGRST202'},status:404};
   if(name==='lumen_restore_profile')return {data:structuredClone(server.profile),error:null};
   if(name==='lumen_initialize_profile'){server.profile??=structuredClone(args.p_payload);return {data:structuredClone(server.profile),error:null}}
   if(name==='lumen_guest_merge_ticket')return {data:'ab'.repeat(32),error:null};
   if(name==='lumen_commit_legacy_command'){
    const request={version:1,operationId:args.p_operation_id,questId:args.p_quest_id,facts:args.p_facts};
    if(!server.receipts.has(args.p_operation_id)){
     const {applyLegacyVictory,legacyVictoryRules}=await import('/src/campaign/legacy-victory.js');
     const index=legacyVictoryRules().find(q=>q.questId===args.p_quest_id).index;
     const outcome=applyLegacyVictory(server.profile,index,args.p_facts);
     server.receipts.set(args.p_operation_id,{request,outcome,recordedAt:new Date().toISOString()});
    }
    return {data:server.receipts.get(args.p_operation_id),error:null};
   }
   if(name==='lumen_get_legacy_command')return {data:server.receipts.get(args.p_operation_id)??null,error:null};
   if(name==='lumen_ranking_begin'){server.runs.set(args.p_operation_id,args);return {data:{eligible:true},error:null}}
   if(name==='lumen_ranking_finish')return {data:server.receipts.has(args.p_operation_id)?{status:'confirmed',improved:true}:{status:'pending'},error:null};
   if(name==='lumen_ranking_board')return {data:{participating:true,realParticipants:2,top:[{place:1,position:1,nickname:'Gardien-4821',score:40,mine:true},{place:2,position:2,nickname:'Lyra',score:55,mine:false}],personal:{place:1,position:1,nickname:'Gardien-4821',score:40,mine:true}},error:null};
   return {data:null,error:{code:'PGRST202'},status:404};
  }};
};
const mocked={createClient:make};
Object.defineProperty(window,'supabase',{configurable:true,get:()=>mocked,set:()=>{}});
`;
async function winAsGuest(open){
 const {identifier}=await send('Page.addScriptToEvaluateOnNewDocument',{source:fixture(open)});
 await navigateAndWait({send,evaluate},'Page.navigate',{url:BASE});
 await send('Page.removeScriptToEvaluateOnNewDocument',{identifier});
 await until('!!window.lumenDiagnostics');await playFromSky(evaluate).catch(()=>{});
 await evaluate(`lumenDiagnostics.setupQuest(${quest.legacyIndex})`);
 await until(`lumenDiagnostics.snapshot().levelIndex===${quest.legacyIndex}`);
 await evaluate(`(()=>{const m=document.getElementById('attemptMask');if(m&&!m.hidden)m.click()})()`);
 await sleep(1200);
 await evaluate(`(()=>{const s=lumenDiagnostics.snapshot();lumenDiagnostics.setBoard(s.puz.sol.map(c=>Array.from({length:s.n},(_,i)=>i===c?2:0)))})()`);
 await until('lumenDiagnostics.snapshot().celebrated===true','local victory');
}
try{
 await send('Page.enable');await send('Runtime.enable');
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});

 // Switch closed: the win stays local; no second client, no anonymous sign-in.
 await winAsGuest(false);
 await sleep(1500);
 const closed=await evaluate(`({clients:window.__clients,signIns:window.__anonymousSignIns,guest:window.__guestCalls.length,
  keys:Object.keys(localStorage).filter(k=>/^lumenGuest(Auth|Merge|Victories)V1/.test(k)),solved:!!lumenDiagnostics.snapshot().progress.solved[${quest.legacyIndex}],
  asked:window.__mainCalls.filter(n=>n==='lumen_guest_rankings_open').length})`);
 assert.deepEqual(closed.clients.map(c=>c.guest),[false],'only the account client exists');
 assert.equal(closed.signIns,0);assert.equal(closed.guest,0);assert.deepEqual(closed.keys,[]);
 assert.equal(closed.solved,true,'the guest keeps the local win');
 assert.ok(closed.asked>=1&&closed.asked<=2,'the switch is asked, at most once a minute');

 // Switch open: guest session, empty shadow profile, receipt, then the ranking run.
 await winAsGuest(true);
 await until(`window.__guestCalls.some(c=>c.name==='lumen_ranking_finish')`,'guest ranking finish');
 // #1316: the result screen shows at once and may ask for the ranking while the receipt is
 // still on its way; the win leaves the queue when the server has answered the receipt.
 await until(`localStorage.getItem('lumenGuestVictoriesV1')===null`,'the receipt is acknowledged');
 const opened=await evaluate(`({clients:window.__clients,signIns:window.__anonymousSignIns,calls:window.__guestCalls,main:window.__mainCalls,
  ticket:JSON.parse(localStorage.getItem('lumenGuestMergeV1')||'null'),queue:localStorage.getItem('lumenGuestVictoriesV1')})`);
 const guestClient=opened.clients.find(c=>c.guest);
 assert.deepEqual(guestClient,{guest:true,storageKey:'lumenGuestAuthV1',detectSessionInUrl:false},'separate session, never reads the sign-in URL');
 assert.equal(opened.signIns,1,'one anonymous sign-in');
 const init=opened.calls.find(c=>c.name==='lumen_initialize_profile');
 assert.deepEqual(init.args.p_payload.solved,{},'the shadow profile never carries the local progress');
 assert.equal(init.args.p_payload.xp,0);
 const commit=opened.calls.find(c=>c.name==='lumen_commit_legacy_command'),begin=opened.calls.find(c=>c.name==='lumen_ranking_begin'),finish=opened.calls.find(c=>c.name==='lumen_ranking_finish');
 assert.equal(commit.args.p_expected_user_id,'00000000-0000-4000-8000-00000000a001');
 assert.equal(commit.args.p_quest_id,quest.id);
 assert.equal(commit.args.p_operation_id,begin.args.p_operation_id);assert.equal(finish.args.p_operation_id,begin.args.p_operation_id);
 assert.equal(commit.args.p_facts.qualifiedAt,begin.args.p_started_at,'the receipt and the run share the start');
 assert.ok(opened.calls.findIndex(c=>c.name==='lumen_commit_legacy_command')<opened.calls.findIndex(c=>c.name==='lumen_ranking_finish'),'receipt before the ranking');
 assert.deepEqual(opened.main.filter(n=>/ranking|legacy_command|guest_merge/.test(n)&&n!=='lumen_guest_rankings_open'),[],'nothing through the account client');
 assert.equal(opened.ticket.ticket,'ab'.repeat(32));assert.equal(opened.ticket.owner,'00000000-0000-4000-8000-00000000a001');
 assert.equal(opened.queue,null,'the confirmed win left the queue');
 const results=[{closedSwitch:true,separateSession:true,emptyShadowProfile:true,receiptThenRanking:true,ticket:true}];
 assert.deepEqual(errors,[]);
 if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify({results,physicalDevice:false},null,2));
 console.log(JSON.stringify(results));
}finally{await send('Browser.close').catch(()=>{})}

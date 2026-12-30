// #1294 lot 2: a guest's win in the shipped page, with a simulated Supabase (no real
// account, no network). Switch closed: nothing new happens. Switch open: a separate
// anonymous session, an empty shadow profile, the server receipt, then the ranking
// run under the guest's id, never through the account client.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {connectBrowser,navigateAndWait,openV2Constellation,openV2Quest,playFromSky} from './cdp-client.mjs';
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
// The simulated Supabase alone (kept across a reload) and the fresh device around it.
const fixture=(open,signInDelay=0,start=progress)=>`
localStorage.clear();localStorage.setItem('lumenSound','off');localStorage.setItem('lumenPushChoice','off');localStorage.setItem('lumen.locale','fr');
localStorage.setItem('lumenWelcomeDayV1',new Date().toLocaleDateString('en-CA'));
for(const k of ['lumenTutorialSeen','lumenTutorialCompletedV1','lumenSkyTourSeen'])localStorage.setItem(k,'1');
localStorage.setItem('lumenProgressV1',${JSON.stringify(JSON.stringify(start))});
${server(open,signInDelay)}`;
// account: the browser's account session is signed in (#1361: the guest signs in here).
const ACCOUNT='00000000-0000-4000-8000-0000000acc01';
// automated: this suite plays as a real browser would (#1503: the game opens no guest
// session in an automated one, which headless Chrome declares itself to be).
const server=(open,signInDelay=0,account=false)=>`
Object.defineProperty(navigator,'webdriver',{configurable:true,get:()=>window.__automated===true});
window.__clients=[];window.__guestCalls=[];window.__mainCalls=[];window.__mainArgs=[];window.__anonymousSignIns=0;
window.__guestServer={profile:null,receipts:new Map(),runs:new Map(),merged:new Set(),begins:[]};
const make=(url,key,options)=>{
 const guest=options?.auth?.storageKey==='lumenGuestAuthV1';
 window.__clients.push({guest,storageKey:options?.auth?.storageKey??null,detectSessionInUrl:options?.auth?.detectSessionInUrl??null});
 const accountSession=${account?`{access_token:'acc',user:{id:'${ACCOUNT}',email:'player@example.test',is_anonymous:false}}`:'null'};
 if(!guest)return {auth:{getSession:async()=>({data:{session:accountSession},error:null}),getUser:async()=>({data:{user:accountSession?.user??null},error:null}),
   onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>({error:null})},
  rpc:async(name,args)=>{window.__mainCalls.push(name);window.__mainArgs.push({name,args:structuredClone(args??null)});if(window.__down&&name==='lumen_guest_rankings_open')throw Error('offline');if(name==='lumen_guest_rankings_open')return {data:${open},error:null};
   if(name==='lumen_guest_merge')return {data:{status:'merged',scores:6,kept:6,replay:false},error:null};return {data:[],error:null}}};
 const store=options.auth.storage,server=window.__guestServer;
 return {auth:{
   // __guestSessionDelay: a slow read-back of the guest session (token refresh on a real network).
   getSession:async()=>{if(window.__guestSessionDelay)await new Promise(r=>setTimeout(r,window.__guestSessionDelay));return {data:{session:JSON.parse(store.getItem('lumenGuestAuthV1')||'null')},error:null}},
   signInAnonymously:async()=>{await new Promise(r=>setTimeout(r,${signInDelay}));window.__anonymousSignIns++;const session={access_token:'t',user:{id:'00000000-0000-4000-8000-00000000a00'+window.__anonymousSignIns,is_anonymous:true}};store.setItem('lumenGuestAuthV1',JSON.stringify(session));return {data:{user:session.user,session},error:null}},
   signOut:async()=>{store.removeItem('lumenGuestAuthV1');return {error:null}},onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
  rpc:async(name,args)=>{
   if(window.__down)throw Error('offline');window.__guestCalls.push({name,args:structuredClone(args??null)});
   // #1371: a guest merged into an account elsewhere (server.merged), as the server sees it.
   const me=JSON.parse(store.getItem('lumenGuestAuthV1')||'null')?.user?.id,merged=server.merged.has(me);
   if(name==='lumen_guest_identity')return {data:{open:true,pseudonym:merged?null:'Gardien-4821',withdrawn:merged,participating:!merged,merged},error:null};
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
   if(name==='lumen_get_legacy_command'&&window.__loseRead)throw Error('lost receipt');
   if(name==='lumen_get_legacy_command')return {data:server.receipts.get(args.p_operation_id)??null,error:null};
   // #1365: past quest 6 a guest also plays inserted quests, committed as quest commands.
   if(name==='lumen_commit_quest_command'){
    if(!server.receipts.has(args.p_operation_id)){
     const [{applyQuestVictory},{canonicalQuestList}]=await Promise.all([import('/src/campaign/quest-victory.js'),import('/src/campaign/canonical-quests.js')]);
     const outcome=applyQuestVictory(server.profile,canonicalQuestList().find(q=>q.id===args.p_quest_id),args.p_facts);
     server.receipts.set(args.p_operation_id,{request:{version:2,operationId:args.p_operation_id,questId:args.p_quest_id,facts:args.p_facts},outcome,recordedAt:new Date().toISOString()});
    }
    return {data:null,error:null};
   }
   if(name==='lumen_get_quest_command_verified'){const receipt=server.receipts.get(args.p_operation_id)??null;
    return {data:{version:1,receipt,profile:receipt?structuredClone(server.profile):null},error:null}}
   if(name==='lumen_ranking_begin'){server.runs.set(args.p_operation_id,args);server.begins.push({quest:args.p_quest_id,user:me});return {data:{eligible:true},error:null}}
   if(name==='lumen_ranking_finish'&&merged)return {data:{status:'membership_required'},error:null};
   if(name==='lumen_ranking_board'&&merged)return {data:{participating:false,withdrawn:true,realParticipants:1,top:[{place:1,position:1,nickname:'Lyra',score:55,mine:false}],personal:null},error:null};
   if(name==='lumen_ranking_finish')return {data:server.receipts.has(args.p_operation_id)?{status:'confirmed',improved:true}:{status:'pending'},error:null};
   // #1294: the reopened quest reads its general list; the guest sits outside the podium.
   if(name==='lumen_competition_ranking'){const row=place=>({position:place,place,nickname:place===5?'Gardien-4821':'Joueur '+place,score:place*30,mine:place===5});
    return {data:{scoringVersion:2,participating:true,participants:8,realParticipants:8,top:[1,2,3].map(row),rows:Array.from({length:8},(_,i)=>row(i+1)),more:false,personal:{position:5,place:5,score:150}},error:null}}
   // The guest's places in « Mon ciel »: its quest row, its constellation.
   if(name==='lumen_signup_funnel_step')return {data:null,error:null};
   if(name==='lumen_guest_journey_sync')return {data:true,error:null};
   if(name==='lumen_my_quest_places')return {data:{${JSON.stringify(quest.id)}:5},error:null};
   if(name==='lumen_group_ranking'&&args?.p_kind==='constellation')return {data:{scoringVersion:2,participating:true,participants:8,top:[],personal:{place:4,position:4}},error:null};
   if(name==='lumen_ranking_board')return {data:{participating:true,realParticipants:2,top:[{place:1,position:1,nickname:'Gardien-4821',score:40,mine:true},{place:2,position:2,nickname:'Lyra',score:55,mine:false}],personal:{place:1,position:1,nickname:'Gardien-4821',score:40,mine:true}},error:null};
   return {data:null,error:{code:'PGRST202'},status:404};
  }};
};
const mocked={createClient:make};
Object.defineProperty(window,'supabase',{configurable:true,get:()=>mocked,set:()=>{}});
`;
// #1294 (recette du 19/12, KO): the same quest reopened from « Mon ciel » showed no list
// for a guest. Leaves the result screen, reopens the quest, reads what the review shows.
async function reopenedBoard(label){
 await evaluate(`(()=>{const o=document.getElementById('skyReveal');if(o&&!o.hidden)document.getElementById('skyRevealSky')?.click();
  for(const id of ['successModal']){const m=document.getElementById(id);if(m&&!m.hidden)m.querySelector('[data-close],.success-close')?.click()}})()`);
 await until('!!window.lumenDiagnostics?.uxArrived?.()',label+': back on the sky');
 assert.equal(await openV2Quest(evaluate,{constellationId:quest.constellationId,questId:quest.id}),'ok',label+': the quest row opens');
 await until(`document.getElementById('skyReveal')?.classList.contains('quest-review')`,label+': the quest review opens');
 try{await until(`document.querySelector('#skyRevealPodium .ranking')?.dataset.state==='ready'`,label+': the list is ready')}catch(error){
  const seen=await evaluate(`({podium:document.getElementById('skyRevealPodium')?.innerHTML.slice(0,200)??null,rank:document.getElementById('skyRevealRank')?.hidden})`);
  throw Error(label+': the reopened quest shows no ranking list for the guest '+JSON.stringify(seen),{cause:error})}
 return evaluate(`(()=>{const rows=[...document.querySelectorAll('#skyRevealPodium .v2-competition-board li, #skyRevealPodium .v2-competition-board .ranking-row')].filter(e=>e.getClientRects().length);
  const rank=document.getElementById('skyRevealRank');
  return {rows:rows.length,mine:rows.filter(e=>/mine|self|me\b/.test(e.className)||e.getAttribute('aria-current')).map(e=>e.textContent.replace(/\s+/g,' ').trim()),
   rank:rank&&!rank.hidden?rank.textContent.trim():null,
   guestCalls:window.__guestCalls.filter(c=>c.name==='lumen_competition_ranking').length,
   mainCalls:window.__mainCalls.filter(n=>n==='lumen_competition_ranking').length}})()`);
}
// The places beside the quest row and the constellation of « Mon ciel » were read through
// the account only, so a ranked guest saw none.
async function skyPlaces(label){
 await evaluate(`(()=>{const o=document.getElementById('skyReveal');if(o&&!o.hidden)document.getElementById('skyRevealSky')?.click()})()`);
 await until('!!window.lumenDiagnostics?.uxArrived?.()',label+': back on the sky');
 assert.equal(await openV2Constellation(evaluate,{constellationId:quest.constellationId}),'detail',label+': the constellation opens');
 const row=`document.querySelector('#v2Sky .v2-quest-row[data-quest-id="${quest.id}"]')`;
 try{await until(`/5/.test(${row}?.closest('li')?.querySelector('.v2-quest-rank')?.textContent??'')&&document.querySelector('#v2Sky .v2-constellation-ranking')?.dataset.ranked==='true'`,label+': places shown')}catch(error){
  const seen=await evaluate(`({row:${row}?.closest('li')?.querySelector('.v2-quest-rank')?.textContent??null,constellation:document.querySelector('#v2Sky .v2-constellation-ranking')?.textContent??null})`);
  throw Error(label+': « Mon ciel » shows no place for the ranked guest '+JSON.stringify(seen),{cause:error})}
 return evaluate(`({row:${row}.closest('li').querySelector('.v2-quest-rank').textContent.trim(),
  constellation:document.querySelector('#v2Sky .v2-constellation-ranking .v2-sky-rank').textContent.trim(),
  guest:window.__guestCalls.filter(c=>c.name==='lumen_my_quest_places'||(c.name==='lumen_group_ranking'&&c.args?.p_kind==='constellation')).length,
  main:window.__mainCalls.filter(n=>n==='lumen_my_quest_places'||n==='lumen_group_ranking'||n==='lumen_my_revised_quest_stats').length})`);
}
function assertSkyPlaces(places,label){
 assert.match(places.row,/5/,label+': the quest row shows the guest place');
 assert.match(places.constellation,/4/,label+': the constellation shows the guest place');
 assert.ok(places.guest>=2,label+': read through the guest session');
 assert.equal(places.main,0,label+': never through the account client');
}
function assertReopenedBoard(board,label){
 assert.ok(board.rows>=5,label+': the list is shown, got '+board.rows+' rows');
 assert.equal(board.mine.length,1,label+': the guest row is marked as theirs '+JSON.stringify(board.mine));
 assert.match(board.mine[0],/Gardien-4821/,label+': under the temporary nickname');
 assert.match(board.mine[0],/5/,label+': with the guest rank outside the podium');
 assert.match(board.rank??'',/5/,label+': the rank tile shows the place, got '+board.rank);
 assert.ok(board.guestCalls>=1,label+': read through the guest session');
 assert.equal(board.mainCalls,0,label+': never through the account client');
}
// signInDelay: the guest session opens only after the win (slow network, quick solve).
async function winAsGuest(open,{signInDelay=0,start=progress,target=quest,interrupt=false,automated=false}={}){
 const {identifier}=await send('Page.addScriptToEvaluateOnNewDocument',{source:fixture(open,signInDelay,start)+(automated?'window.__automated=true;':'')});
 await navigateAndWait({send,evaluate},'Page.navigate',{url:BASE});
 await send('Page.removeScriptToEvaluateOnNewDocument',{identifier});
 await until('!!window.lumenDiagnostics');await playFromSky(evaluate).catch(()=>{});
 await evaluate(`lumenDiagnostics.setupQuest(${target.legacyIndex})`);
 await until(`lumenDiagnostics.snapshot().levelIndex===${target.legacyIndex}`);
 await evaluate(`(()=>{const m=document.getElementById('attemptMask');if(m&&!m.hidden)m.click()})()`);
 await sleep(signInDelay?200:1200);
 if(interrupt)await evaluate('window.__down=true;const time=Date.now();Date.now=()=>time+660000');
 await evaluate(`(()=>{const s=lumenDiagnostics.snapshot();lumenDiagnostics.setBoard(s.puz.sol.map(c=>Array.from({length:s.n},(_,i)=>i===c?2:0)))})()`);
 await until('lumenDiagnostics.snapshot().celebrated===true','local victory');
}
// #1294 (recette du 19/12): the win was ranked but the reopened quest said « Pas encore de
// temps officiel »: the guest's official time was neither kept on the device nor sent
// with the receipt. What the device keeps and what the reopened quest would show:
const kept=()=>evaluate(`(async()=>{
 const [{questReviewModel,NO_OFFICIAL_TIME},{questPerformanceRecord},{canonicalQuestList}]=await Promise.all([import('/src/ui/quest-review.js'),import('/src/campaign/quest-rules.js'),import('/src/campaign/canonical-quests.js')]);
 const quest=canonicalQuestList().find(q=>q.id===${JSON.stringify(quest.id)}),record=questPerformanceRecord(quest,JSON.parse(localStorage.getItem('lumenProgressV1')));
 const time=questReviewModel({quest,record,format:String}).time;
 return {official:record.officialTimes??null,best:record.bestTime??null,review:time,missing:time===NO_OFFICIAL_TIME};
})()`,true);
function assertOfficialTime(calls,device,label){
 const commit=calls.find(c=>c.name==='lumen_commit_legacy_command'),finish=calls.find(c=>c.name==='lumen_ranking_finish'),revision=quest.gridRevision??0;
 assert.deepEqual(commit.args.p_facts.timing,{version:1,gridRevision:revision,helpUses:{hint:0,verify:0,guided:0}},label+': the receipt carries the official timing');
 assert.equal(finish.args.p_hint_uses,0);assert.equal(finish.args.p_verify_uses,0);
 assert.deepEqual(device.official,{[revision]:commit.args.p_facts.seconds},label+': the device keeps the same official time');
 assert.equal(device.missing,false,label+': the reopened quest shows its official time, got « '+device.review+' »');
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
 assert.equal((await kept()).official,null,'switch closed: no official time is invented for a guest');
 assert.ok(closed.asked>=1&&closed.asked<=2,'the switch is asked, at most once a minute');

 // #1503: an automated browser plays the same grid without any temporary profile, so a
 // test can never look like a player who stopped on the quest it opened.
 await winAsGuest(true,{automated:true});
 await sleep(1500);
 const robot=await evaluate(`({clients:window.__clients.filter(c=>c.guest).length,signIns:window.__anonymousSignIns,guest:window.__guestCalls.length,
  keys:Object.keys(localStorage).filter(k=>/^lumenGuest/.test(k)),solved:!!lumenDiagnostics.snapshot().progress.solved[${quest.legacyIndex}]})`);
 assert.deepEqual(robot,{clients:0,signIns:0,guest:0,keys:[],solved:true},'no guest identity in an automated browser');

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
 assertOfficialTime(opened.calls,await kept(),'session before the win');
 // The result screen itself announces the record: the time was official at the win, not patched later.
 const announced=await evaluate(`(()=>{const e=document.getElementById('successRecord');return {hidden:e.hidden,text:e.textContent}})()`);
 assert.equal(announced.hidden,false,'the result screen shows the official record');assert.match(announced.text,/\d/);
 // #1294: the same quest reopened from « Mon ciel », in the same visit then after a reload.
 assertReopenedBoard(await reopenedBoard('same visit'),'same visit');
 assertSkyPlaces(await skyPlaces('same visit'),'same visit');
 {const {identifier}=await send('Page.addScriptToEvaluateOnNewDocument',{source:server(true)});
  await navigateAndWait({send,evaluate},'Page.reload',{});
  await send('Page.removeScriptToEvaluateOnNewDocument',{identifier});
  // Straight to « Mon ciel »: no new quest starts, so nothing else reopens the guest session.
  await until('!!window.lumenDiagnostics?.uxArrived?.()');
  assertReopenedBoard(await reopenedBoard('after a reload'),'after a reload');
  assertSkyPlaces(await skyPlaces('after a reload'),'after a reload');}

 // The same when the session opens only after the win.
 await winAsGuest(true,{signInDelay:1500});
 await until(`window.__guestCalls.some(c=>c.name==='lumen_ranking_finish')`,'late guest ranking finish');
 await until(`localStorage.getItem('lumenGuestVictoriesV1')===null`,'the late receipt is acknowledged');
 const late=await evaluate(`({calls:window.__guestCalls,signIns:window.__anonymousSignIns})`);
 assert.equal(late.signIns,1);
 assertOfficialTime(late.calls,await kept(),'session after the win');
 // #1365 (measured as #1360 asks): a guest wins quest 6 and, leaving the result, gets the
 // invitation (never during the victory). It picks « Créer mon compte gratuitement »,
 // closes the account screen and plays on: quest 7, an inserted quest, is won and ranked
 // through the guest session too. Each step goes through the guest session only, as a
 // step name and a closed category.
 {
  const q6=canonicalQuestList().find(q=>q.ordinal===6&&q.legacyIndex!==null),q7=canonicalQuestList().find(q=>q.ordinal===7);
  assert.equal(q7.legacyIndex,null,'quest 7 is an inserted quest');
  const five=Object.fromEntries([0,1,2,3,4].map(i=>[i,1]));
  const steps=()=>evaluate(`window.__guestCalls.filter(c=>c.name==='lumen_signup_funnel_step').map(c=>c.args.p_step+':'+c.args.p_detail)`);
  const leaveResult=async()=>{
   await until(`!document.getElementById('skyReveal').hidden||document.getElementById('successOverlay').classList.contains('show')`,'the quest 6 result');
   assert.equal(await evaluate(`document.getElementById('accountInvite').hidden`),true,'never during the victory');
   await evaluate(`(()=>{const h=document.getElementById('skyReveal');if(h&&!h.hidden){if(h.dataset.victoryPhase==='celebration')h.click();document.getElementById('skyRevealNext').click()}else document.getElementById('successNew').click()})()`);
   await until(`!document.getElementById('accountInvite').hidden`,'the invitation follows the quest 6 victory');
  };
  // #1386: lose the network after begin, with the switch cache expired.
  await winAsGuest(true,{interrupt:true,target:q6,start:{...progress,solved:five,historyBackup:five,xp:50,skyScore:5}});
  const op=await evaluate("JSON.parse(localStorage.lumenGuestVictoriesV1||'[]')[0]?.operationId");
  assert.ok(op,'Q6 is durable before refreshing the switch');
  const reload=await send('Page.addScriptToEvaluateOnNewDocument',{source:server(true)+
   'window.__guestServer.profile='+JSON.stringify(await evaluate('window.__guestServer.profile'))+';window.__down=true;'});
  await navigateAndWait({send,evaluate},'Page.reload',{});
  await send('Page.removeScriptToEvaluateOnNewDocument',reload);
  await until('!!window.lumenDiagnostics');
  await evaluate("window.__loseRead=true;window.__down=false;window.dispatchEvent(new Event('online'))");
  await until("JSON.parse(localStorage.lumenGuestVictoriesV1)[0].tries===1",'lost read-back');
  await evaluate("for(let i=0;i<5;i++)window.dispatchEvent(new Event('online'))");
  await sleep(200);
  assert.equal(await evaluate("window.__guestCalls.filter(c=>c.name==='lumen_ranking_finish').length"),0);
  assert.equal(await evaluate("window.__guestCalls.filter(c=>c.name==='lumen_commit_legacy_command').length"),1);
  await evaluate("window.__loseRead=false;const due=JSON.parse(localStorage.lumenGuestVictoriesV1)[0].nextAt;Date.now=()=>due+1;window.dispatchEvent(new Event('online'))");
  await until("window.__guestCalls.some(c=>c.name==='lumen_ranking_finish')",'recovered Q6');
  assert.deepEqual(await evaluate("window.__guestCalls.filter(c=>c.name==='lumen_commit_legacy_command').map(c=>c.args.p_operation_id)"),[op,op]);
  assert.deepEqual(await evaluate('[...window.__guestServer.receipts.keys()]'),[op]);
  assert.equal(await evaluate("window.__guestCalls.filter(c=>c.name==='lumen_ranking_finish').length"),1);
  await winAsGuest(true,{target:q6,start:{...progress,solved:five,historyBackup:five,xp:50,skyScore:5}});
  await until(`localStorage.getItem('lumenGuestVictoriesV1')===null`,'the Q6 receipt is acknowledged');
  await leaveResult();
  await evaluate(`document.querySelector('#accountInvite [data-invite="signup"]').click()`);
  await until(`!document.getElementById('accountOptin').hidden`,'the account screen opens on signup');
  await evaluate(`document.getElementById('accountOptinClose').click()`);
  await until(`window.__guestCalls.filter(c=>c.name==='lumen_signup_funnel_step').length>=3`,'three steps');
  assert.deepEqual(await steps(),['invite_shown:quest_milestone','cta_signup:quest_milestone','closed:'],'the journey, in order, with its provenance');
  assert.deepEqual(await evaluate(`window.__mainCalls.filter(n=>n==='lumen_signup_funnel_step')`),[],'never through the account client');
  assert.equal(await evaluate(`document.getElementById('accountInvite').hidden&&document.getElementById('accountOptin').hidden`),true);
  // Quest 7 as a guest: local victory, quest command and ranked run under the guest's id.
  assert.equal(await openV2Quest(evaluate,{constellationId:q7.constellationId,questId:q7.id}),'ok');
  await evaluate(`(()=>{const m=document.getElementById('attemptMask');if(m&&!m.hidden)m.click();const g=document.getElementById('questGo');if(g&&!document.getElementById('questStart').hidden)g.click()})()`);
  await until(`window.__guestCalls.some(c=>c.name==='lumen_ranking_begin'&&c.args.p_quest_id===${JSON.stringify(q7.id)})`,'the guest ranked run of quest 7 starts');
  await evaluate(`(()=>{const s=lumenDiagnostics.snapshot();lumenDiagnostics.setBoard(s.puz.sol.map(c=>Array.from({length:s.n},(_,i)=>i===c?2:0)))})()`);
  await until(`!!JSON.parse(localStorage.getItem('lumenProgressV1')).canonicalQuestState?.[${JSON.stringify(q7.id)}]?.solved`,'quest 7 is kept on the device');
  await until(`window.__guestCalls.some(c=>c.name==='lumen_commit_quest_command'&&c.args.p_quest_id===${JSON.stringify(q7.id)})`,'the quest command goes through the guest session');
  await until(`localStorage.getItem('lumenGuestVictoriesV1')===null`,'the Q7 receipt is acknowledged');
  const q7calls=await evaluate(`window.__guestCalls`);
  const commit=q7calls.find(c=>c.name==='lumen_commit_quest_command');
  assert.ok(commit&&q7calls.some(c=>c.name==='lumen_ranking_finish'&&c.args.p_operation_id===commit.args.p_operation_id),'the ranked run finishes with the same operation');
  assert.deepEqual(await evaluate(`window.__mainCalls.filter(n=>['lumen_commit_quest_command','lumen_ranking_begin','lumen_ranking_finish'].includes(n))`),[],'nothing through the account client');
  // #1503 / #1504: « Continuer à jouer » after quest 6 really starts quest 7, without an
  // account; the journal then says how that attempt was left, in one call when the app is.
  {
   const syncs=()=>evaluate(`window.__guestCalls.filter(c=>c.name==='lumen_guest_journey_sync').map(c=>c.args)`);
   const visible=state=>evaluate(`(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'${state}'});Object.defineProperty(document,'hidden',{configurable:true,get:()=>${state==='hidden'}});document.dispatchEvent(new Event('visibilitychange'))})()`);
   await winAsGuest(true,{target:q6,start:{...progress,solved:five,historyBackup:five,xp:50,skyScore:5}});
   await until(`localStorage.getItem('lumenGuestVictoriesV1')===null`,'the Q6 receipt is acknowledged');
   await until(`window.__guestCalls.some(c=>c.name==='lumen_guest_journey_sync')`,'the end of quest 6 is noted');
   const [won]=await syncs();
   assert.deepEqual(won.p_attempts.map(a=>[a.quest,a.outcome]),[[q6.id,'won']]);
   assert.equal(won.p_attempts[0].id,(await evaluate(`window.__guestCalls.find(c=>c.name==='lumen_commit_legacy_command').args.p_operation_id`)).replace(/-reset-\d+$/,''),'same attempt as the receipt');
   await leaveResult();
   await evaluate(`document.querySelector('#accountInvite [data-invite="continue"]').click()`);
   await sleep(600);
   await evaluate(`(()=>{const g=document.getElementById('questGo');if(g&&!document.getElementById('questStart').hidden)g.click();const m=document.getElementById('attemptMask');if(m&&!m.hidden)m.click()})()`);
   await until(`window.__guestCalls.some(c=>c.name==='lumen_ranking_begin'&&c.args.p_quest_id===${JSON.stringify(q7.id)})`,'« Continuer à jouer » leads to quest 7');
   const before=(await syncs()).length;
   await evaluate(`(()=>{const s=lumenDiagnostics.snapshot(),b=s.state.map(r=>[...r]);for(let i=0;i<20;i++){b[0][0]=i%2;lumenDiagnostics.setBoard(b)}})()`);
   assert.equal((await syncs()).length,before,'no call per gesture');
   // Left offline, then back: the same attempt, once, with the return counted.
   await evaluate('window.__down=true');await visible('hidden');await sleep(300);
   assert.equal((await syncs()).length,before);
   await visible('visible');await evaluate('window.__down=false');await visible('hidden');
   await until(`window.__guestCalls.filter(c=>c.name==='lumen_guest_journey_sync').length===${before+1}`,'one call when the app is left');
   const left=(await syncs()).at(-1),q7attempt=left.p_attempts.filter(a=>a.quest===q7.id);
   assert.equal(q7attempt.length,1);
   assert.deepEqual([q7attempt[0].outcome,q7attempt[0].signal,q7attempt[0].backgrounds,q7attempt[0].resumes],['open','background',2,1],'an interruption, not an abandon');
   assert.equal(left.p_journey.entry,'direct');assert.equal(left.p_journey.platform,'web');
   assert.deepEqual(await evaluate(`window.__mainCalls.filter(n=>n==='lumen_guest_journey_sync')`),[],'never through the account client');
   await visible('visible');
   // The confirmed abandon is the only one counted as such.
   await evaluate(`document.getElementById('attemptAbandon').click()`);
   await until(`!document.getElementById('abandonConfirm').hidden`,'the abandon is confirmed first');
   await evaluate(`[...document.querySelectorAll('#abandonConfirm button')].find(b=>/abandonner/i.test(b.textContent)&&!/annuler|continuer/i.test(b.textContent)).click()`);
   await until(`window.__guestCalls.some(c=>c.name==='lumen_guest_journey_sync'&&c.args.p_attempts.some(a=>a.quest===${JSON.stringify(q7.id)}&&a.outcome==='abandoned'))`,'the confirmed abandon is noted');
   // Opposition: the device forgets, nothing more is sent.
   await evaluate(`(()=>{const i=document.getElementById('audienceMeasure');i.checked=false;i.onchange()})()`);
   assert.equal(await evaluate(`localStorage.getItem('lumenJourneyV1')`),null);
   const last=(await syncs()).length;await visible('hidden');await sleep(300);
   assert.equal((await syncs()).length,last,'opted out: nothing sent');
  }
  // The audience opt-out (Mon espace › Données et confidentialité) stops the measurement,
  // not the invitation.
  assert.equal(await evaluate(`!!document.getElementById('audienceMeasure')`),true,'the opt-out exists for a guest');
  await winAsGuest(true,{target:q6,start:{...progress,solved:five,historyBackup:five,xp:50,skyScore:5}});
  await evaluate(`localStorage.setItem('lumenAudienceOptOutV1','1')`);
  await leaveResult();await sleep(1500);
  assert.deepEqual(await steps(),[],'opted out: nothing measured');
  // The 72 h pacing, kept on the device: an invitation shown an hour ago keeps this one silent,
  // and « Quête suivante » goes straight on.
  await evaluate(`document.querySelector('#accountInvite [data-invite="continue"]').click()`);
  await winAsGuest(true,{target:q6,start:{...progress,solved:five,historyBackup:five,xp:50,skyScore:5}});
  await evaluate(`localStorage.setItem('lumenAccountInviteV1',JSON.stringify({at:Date.now()-3600e3,source:'constellation'}))`);
  await until(`!document.getElementById('skyReveal').hidden||document.getElementById('successOverlay').classList.contains('show')`,'the quest 6 result');
  await evaluate(`(()=>{const h=document.getElementById('skyReveal');if(h&&!h.hidden){if(h.dataset.victoryPhase==='celebration')h.click();document.getElementById('skyRevealNext').click()}else document.getElementById('successNew').click()})()`);
  await until(`lumenDiagnostics.snapshot().celebrated===false`,'the next quest starts');
  assert.equal(await evaluate(`document.getElementById('accountInvite').hidden&&document.getElementById('accountOptin').hidden`),true,'no second invitation within 72 h');
  // Back to an invitation on screen for the section below.
  await winAsGuest(true,{target:q6,start:{...progress,solved:five,historyBackup:five,xp:50,skyScore:5}});
  await leaveResult();
 }
 // #1365 / #1355: what a guest finds outside the game. Mon ciel: a discreet line offers the
 // account. A ranking read by a guest: the nickname line. Défis: the guest screen, never
 // the daily board; its « J'ai déjà un compte » brings the player back to Défis once
 // signed in (checked with the sign-in below).
 {
  await evaluate(`document.querySelector('#accountInvite [data-invite="continue"]')?.click()`);
  await until(`document.getElementById('accountInvite').hidden`);
  await evaluate(`document.querySelector('#v2Nav [data-v2-tab="sky"]').click()`);
  await until(`!!document.querySelector('#v2Sky [data-sky-account] button')`,'the Mon ciel account line');
  assert.equal(await evaluate(`document.querySelector('#v2Sky [data-sky-account] button').textContent`),'Créer mon compte gratuitement');
  await evaluate(`document.querySelector('#v2Sky [data-sky-account] button').click()`);
  await until(`!document.getElementById('accountOptin').hidden`,'the line opens the account screen');
  assert.equal(await evaluate(`document.getElementById('accountPassword').autocomplete`),'new-password','on the signup form');
  await evaluate(`document.getElementById('accountOptinClose').click()`);
  await until(`document.getElementById('accountOptin').hidden`);
  // The Adventure ranking, read by the guest under its pseudonym: choosing one is the account's.
  // Up to the chapters, where each Adventure card carries its ranking.
  for(let i=0;i<4&&!(await evaluate(`!!document.querySelector('#v2Sky .v2-adventure-ranking')`));i++){
   await evaluate(`(document.querySelector('#v2Sky .v2-sky-back-chapter')||document.querySelector('#v2Sky .v2-sky-back'))?.click()`);await sleep(400);
  }
  await until(`!!document.querySelector('#v2Sky .v2-adventure-ranking')`,'the Adventure ranking entry');
  await evaluate(`document.querySelector('#v2Sky .v2-adventure-ranking').click()`);
  await until(`!!document.querySelector('#v2Competition [data-nickname-invite]')`,'the nickname line under the ranking');
  assert.match(await evaluate(`document.querySelector('#v2Competition [data-nickname-invite]').textContent`),/Envie de choisir ton pseudo \? Crée gratuitement ton compte\./);
  await evaluate(`document.getElementById('v2CompetitionClose').click()`);
  // Défis.
  await evaluate(`document.querySelector('#v2Nav [data-v2-tab="rankings"]').click()`);
  await until(`!!document.querySelector('#v2Competition [data-competition-guest]')`,'the Défis guest screen');
  const guestScreen=await evaluate(`(()=>{const p=document.querySelector('#v2Competition [data-competition-guest]');return {title:p.querySelector('h2').textContent,copy:p.querySelector('.account-invite-copy').textContent,
   buttons:[...p.querySelectorAll('button')].map(b=>b.dataset.invite+':'+b.textContent),boards:document.querySelectorAll('#v2Competition .v2-ranking-tabs').length}})()`);
  assert.deepEqual(guestScreen,{title:'Relève le défi du jour !',copy:'Crée gratuitement ton compte pour participer aux défis du jour et apparaître dans le classement.',
   buttons:['signup:Créer mon compte','signin:J’ai déjà un compte'],boards:0},'#1355 wording, no daily board');
  await evaluate(`document.querySelector('#v2Competition [data-competition-guest] [data-invite="signin"]').click()`);
  await until(`!document.getElementById('accountOptin').hidden`,'« J’ai déjà un compte » opens the sign-in');
  assert.equal(await evaluate(`document.getElementById('accountPassword').autocomplete`),'current-password');
  assert.equal(await evaluate(`JSON.parse(sessionStorage.getItem('lumenAuthReturnV1')).target`),'daily','the way back is kept for the sign-in');
 }
 // #1361: the guest then signs in to an account in this browser (e-mail or Google, new or
 // existing account, back from a confirmation link): once the account session is known,
 // the account claims the guest with its ticket, through the account client, once.
 const before=await evaluate(`({ticket:JSON.parse(localStorage.getItem('lumenGuestMergeV1')||'null')?.ticket??null,auth:localStorage.getItem('lumenGuestAuthV1')!==null})`);
 assert.equal(before.ticket,'ab'.repeat(32),'the guest browser holds its ticket before the sign-in');assert.equal(before.auth,true);
 const signedIn=async()=>{const {identifier}=await send('Page.addScriptToEvaluateOnNewDocument',{source:server(true,0,true)});
  await navigateAndWait({send,evaluate},'Page.reload',{});
  await send('Page.removeScriptToEvaluateOnNewDocument',{identifier});
  await until('!!window.lumenDiagnostics');};
 await signedIn();
 await until(`window.__mainArgs.some(c=>c.name==='lumen_guest_merge')`,'the account claims the guest');
 await until(`localStorage.getItem('lumenGuestMergeV1')===null&&localStorage.getItem('lumenGuestAuthV1')===null`,'the claimed guest leaves this browser');
 const claim=await evaluate(`({merges:window.__mainArgs.filter(c=>c.name==='lumen_guest_merge').map(c=>c.args),
  guestWrites:window.__guestCalls.filter(c=>/ranking|legacy_command|guest_merge/.test(c.name)).map(c=>c.name),
  victories:localStorage.getItem('lumenGuestVictoriesV1')})`);
 assert.deepEqual(claim.merges,[{p_ticket:'ab'.repeat(32)}],'one claim, with the guest ticket, through the account client');
 assert.deepEqual(claim.guestWrites,[],'the guest session is not used once an account is signed in');
 assert.equal(claim.victories,null,'no guest win left queued');
 // #1355: back on Défis after the sign-in, now as the account (no guest screen), the way back used once.
 await until(`!document.getElementById('v2Competition')?.hidden&&!document.querySelector('#v2Competition [data-competition-guest]')`,'Défis reopens for the account');
 assert.equal(await evaluate(`sessionStorage.getItem('lumenAuthReturnV1')`),null);
 assert.equal(await evaluate(`!!document.querySelector('#v2Sky [data-sky-account]')`),false,'no account line for an account');
 // The next visit of the same account claims nothing more.
 await signedIn();await sleep(1500);
 assert.deepEqual(await evaluate(`window.__mainArgs.filter(c=>c.name==='lumen_guest_merge').length`),0,'a settled claim is not repeated');
 // #1371 (owner's test of 30/12/2026): a guest signs up by email from the quest 6
 // invitation; the confirmation opens in ANOTHER browser, which merges the guest there.
 // Back in this page, without a reload, quest 7 must play under a new guest (never the
 // merged one: « Participation désactivée », no competitive time). Then a merge in the
 // middle of quest 8 (no signup mark): the result says the guest joined an account and
 // offers the sign-in, never « Participation désactivée ».
 {
  const q6=canonicalQuestList().find(q=>q.ordinal===6&&q.legacyIndex!==null),q7=canonicalQuestList().find(q=>q.ordinal===7),q8=canonicalQuestList().find(q=>q.ordinal===8);
  const five=Object.fromEntries([0,1,2,3,4].map(i=>[i,1])),first='00000000-0000-4000-8000-00000000a001',second='00000000-0000-4000-8000-00000000a002';
  const resultText=`(()=>{const r=document.querySelector('#skyRevealPodium .ranking, .ranking');return r&&r.dataset.state==='ready'?r.textContent:null})()`;
  const play=async(target,label)=>{
   assert.equal(await openV2Quest(evaluate,{constellationId:target.constellationId,questId:target.id}),'ok',label+': the quest opens');
   await evaluate(`(()=>{const m=document.getElementById('attemptMask');if(m&&!m.hidden)m.click();const g=document.getElementById('questGo');if(g&&!document.getElementById('questStart').hidden)g.click()})()`);
   await until(`window.__guestServer.begins.some(b=>b.quest===${JSON.stringify(target.id)})`,label+': the ranked run starts');
  };
  const win=async label=>{await evaluate(`(()=>{const s=lumenDiagnostics.snapshot();lumenDiagnostics.setBoard(s.puz.sol.map(c=>Array.from({length:s.n},(_,i)=>i===c?2:0)))})()`);
   await until(`localStorage.getItem('lumenGuestVictoriesV1')===null&&window.__guestCalls.some(c=>c.name==='lumen_ranking_board')`,label+': the receipt and the board');
   await until(resultText+'!==null',label+': the ranking result is ready');return evaluate(resultText)};
  const leave=()=>evaluate(`(()=>{const h=document.getElementById('skyReveal');if(h&&!h.hidden){if(h.dataset.victoryPhase==='celebration')h.click();document.getElementById('skyRevealSky')?.click()}else document.getElementById('successNew')?.click()})()`);
  await winAsGuest(true,{target:q6,start:{...progress,solved:five,historyBackup:five,xp:50,skyScore:5}});
  await until(`localStorage.getItem('lumenGuestVictoriesV1')===null`,'#1371: the Q6 receipt is acknowledged');
  await evaluate(`(()=>{const h=document.getElementById('skyReveal');if(h&&!h.hidden){if(h.dataset.victoryPhase==='celebration')h.click();document.getElementById('skyRevealNext').click()}else document.getElementById('successNew').click()})()`);
  await until(`!document.getElementById('accountInvite').hidden`,'#1371: the invitation after quest 6');
  await evaluate(`document.querySelector('#accountInvite [data-invite="signup"]').click()`);
  await until(`!document.getElementById('accountOptin').hidden`,'#1371: the signup form');
  await evaluate(`(()=>{const original=window.fetch;window.__signups=[];
   window.fetch=(url,init)=>String(url).endsWith('/functions/v1/lumen-auth-mail')?(window.__signups.push(JSON.parse(init.body)),Promise.resolve(new Response(JSON.stringify({ok:true}),{status:200}))):original(url,init);
   document.getElementById('accountEmail').value='fixture@example.test';document.getElementById('accountPassword').value='test-password-only';
   document.getElementById('accountPasswordSubmit').click()})()`);
  await until(`window.__signups.length===1`,'#1371: the signup is sent');
  assert.equal(await evaluate(`window.__signups[0].guestTicket`),'ab'.repeat(32),'#1371: the guest ticket travels with the signup');
  await evaluate(`document.getElementById('accountOptinClose').click()`);
  await until(`document.getElementById('accountOptin').hidden`);
  // The confirmation opens in another browser: the server merges the guest there. A
  // couple of minutes later, this page plays quest 7.
  await evaluate(`window.__guestServer.merged.add(${JSON.stringify(first)});{const real=Date.now.bind(Date);Date.now=()=>real()+120000}`);
  await leave();await sleep(400);
  await play(q7,'#1371 quest 7');
  const q7begin=await evaluate(`window.__guestServer.begins.filter(b=>b.quest===${JSON.stringify(q7.id)}).map(b=>b.user)`);
  assert.deepEqual(q7begin,[second],'#1371: quest 7 runs under a new guest, never under the merged one');
  assert.equal(await evaluate('window.__anonymousSignIns'),2,'#1371: one new anonymous sign-in');
  let text=await win('#1371 quest 7');
  assert.doesNotMatch(text,/Participation désactivée|Réinscription|Aucun temps compétitif/,'#1371: quest 7 is ranked: '+text);
  assert.match(text,/Gardien-4821/,'#1371: under the new guest pseudonym');
  assert.equal(await evaluate(`JSON.parse(localStorage.getItem('lumenGuestMergeV1')).owner`),second,'#1371: the new guest holds its own ticket');
  // Merge in the middle of quest 8 (the new guest's ticket left with no signup).
  await leave();await sleep(400);
  await play(q8,'#1371 quest 8');
  const identityBefore=await evaluate(`window.__guestCalls.filter(c=>c.name==='lumen_guest_identity').length`);
  await evaluate(`window.__guestServer.merged.add(${JSON.stringify(second)})`);
  text=await win('#1371 quest 8');
  assert.doesNotMatch(text,/Participation désactivée|Réinscription/,'#1371: no opt-out line for a merged guest: '+text);
  assert.match(text,/rejoint ton compte/,'#1371: the result says the guest joined an account');
  assert.match(text,/Connecte-toi/,'#1371: and offers the sign-in');
  assert.equal(await evaluate(`window.__guestCalls.filter(c=>c.name==='lumen_guest_identity').length`),identityBefore+1,'#1371: one question, only for the withdrawn board');
  assert.deepEqual(await evaluate(`window.__mainCalls.filter(n=>/ranking|legacy_command|quest_command|guest_identity/.test(n)&&n!=='lumen_guest_rankings_open')`),[],'#1371: nothing through the account client');
 }
 const results=[{offlineQ6Reload:true,lostReceipt:true,closedSwitch:true,separateSession:true,emptyShadowProfile:true,receiptThenRanking:true,ticket:true,officialTime:true,officialTimeLateSession:true,reopenedQuestBoard:true,reopenedAfterReload:true,skyPlaces:true,claimedAtSignIn:true,signupFunnel:true,voluntaryInvite:true,guestQuest7Ranked:true,mergedElsewhereReplaced:true,invitePacing72h:true,skyAccountLine:true,nicknameLine:true,dailyGuestScreen:true,dailyReturnAfterSignIn:true}];
 assert.deepEqual(errors,[]);
 if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify({results,physicalDevice:false},null,2));
 console.log(JSON.stringify(results));
}finally{await send('Browser.close').catch(()=>{})}

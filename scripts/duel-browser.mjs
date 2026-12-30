import assert from 'node:assert/strict';
import fs from 'node:fs';
import {navigateAndWait,acknowledgeLearningMilestones} from './cdp-client.mjs';

// #896: readable friend duels through the real page. RPCs are in-page models of
// the #18/#35/#889 contracts (list_quest_challenges_v2, challenge_inbox, get_v2).
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(evaluate,expression,label=expression){for(let i=0;i<150;i++){if(await evaluate(expression))return;await sleep(100)}throw Error('Timed out: '+label)}
const OWNER='00000000-0000-4000-8000-000000089601';
const id=n=>'00000000-0000-4000-8000-0000000896'+String(n).padStart(2,'0');
const solved=Object.fromEntries(Array.from({length:10},(_,i)=>[i,1]));
const profile={solved,historyBackup:{...solved},badges:{},stars:{},performances:{},noHint:{},canonicalQuestState:{},
 xp:100,shards:10,skyScore:10,skyHistoryVersion:4,walletRevision:1,daily:{dates:{},rewards:{}},challenges:{}};
// #1570: dates relative to now, like the page's own clock (results sorted by result date,
// unanswered invitations archived after 30 days).
const NOW=Date.now(),H=3600e3,D=24*H,at=ago=>new Date(NOW-ago).toISOString();
const part=(name,status,duration_seconds,done=null,extra={})=>({name,status,duration_seconds,autonomy:true,speed:false,mastery:false,previously_played:false,completed_at:done===null?null:at(done),...extra});
const row=(n,source,participants,{unread=0,created=D}={})=>({challenge_id:id(n),puzzle_id:12,stable_quest_id:'base-q012',grid_revision:0,source_first_play:true,created_at:at(created),
 source_duration_seconds:source,source_autonomy:true,source_speed:false,source_mastery:false,participant_count:participants.length,unread_count:unread,participants});
const mine=[
 row(1,84,[part('Loutre','completed',98,3*H)],{unread:1}),  // won
 row(2,98,[part('Loutre','completed',84,4*H)]),             // lost
 row(3,90,[part('Loutre','completed',90,5*H)]),             // tied
 row(4,84,[part('Loutre','started',null)]),                 // playing
 row(5,84,[part('Loutre','abandoned',null)]),               // abandoned
 // Several players on one challenge: one card each.
 row(6,84,[part('Loutre','completed',98,6*H),part('Bo','started',null),part('Cyrielle-au-pseudonyme-très-long','completed',70,7*H)]),
 row(7,84,[],{created:2*D}),                                // unanswered
 row(8,84,[],{created:45*D}),                               // unanswered for 45 days: archived
 row(9,84,[],{created:3*D}),                                // unanswered
];
const inbox={received:[
  {challenge_id:id(10),sender:'Loutre',puzzle_id:12,stable_quest_id:'base-q012',grid_revision:0,source_first_play:true,created_at:at(2*H),status:'pending'},
  {challenge_id:id(11),sender:'Loutre',puzzle_id:12,stable_quest_id:'base-q012',grid_revision:0,source_first_play:true,created_at:at(9*H),status:'completed'}],
 sent:[{challenge_id:id(1),recipient:'Loutre',puzzle_id:12,stable_quest_id:'base-q012',grid_revision:0,created_at:at(D),status:'completed',duration_seconds:98}]};
const got={[id(11)]:{challenge_id:id(11),puzzle_id:12,stable_quest_id:'base-q012',grid_revision:0,sender_display_name:'Loutre',source_duration_seconds:70,source_autonomy:true,source_speed:false,source_mastery:false,source_first_play:true,
 participant_display_name:'Moi896',participant_status:'completed',participant_duration_seconds:77,participant_autonomy:true,participant_mastery:false,previously_played:false}};
// #1570 regression (30/12): a duel taken up from a shared link, without any invitation, won
// half an hour ago. Only lumen_list_played_challenges_v1 knows it.
const PLAYED=[{...got[id(11)],participant_started_at:at(8.2*H),participant_completed_at:at(8*H),invited:true},
 {challenge_id:id(20),puzzle_id:12,stable_quest_id:'base-q012',grid_revision:0,sender_display_name:'Nouveau1570',source_duration_seconds:98,source_autonomy:true,source_speed:false,source_mastery:false,
  source_first_play:false,created_at:at(H),participant_display_name:'Moi896',participant_status:'completed',participant_started_at:at(0.6*H),participant_completed_at:at(0.5*H),
  participant_duration_seconds:84,participant_autonomy:true,participant_mastery:false,participant_assistance_used:false,previously_played:false,invited:false}];
function fixture({locale='fr',played:reader=true}={}){
 const played=reader?PLAYED:null;
 return `
  localStorage.clear();
  localStorage.setItem('lumenProgressV1',${JSON.stringify(JSON.stringify(profile))});
  for(const k of ['lumenTutorialSeen','lumenTutorialCompletedV1','lumenSkyTourSeen','lumenQaTutorialSeen','lumenQaTutorialCompletedV1'])localStorage.setItem(k,'1');
  localStorage.setItem('lumenPushChoice','off');localStorage.setItem('lumenGuestName','Moi896');
  ${locale!=='fr'?`localStorage.setItem('lumen.locale',${JSON.stringify(locale)});`:''}
  localStorage.setItem('lumenCloudOwnerId',${JSON.stringify(OWNER)});
  window.__duelCalls=[];
  const mine=${JSON.stringify(mine)};
  window.supabase={createClient:()=>({auth:{
   getSession:async()=>({data:{session:{user:{id:${JSON.stringify(OWNER)}}}}}),
   getUser:async()=>({data:{user:{id:${JSON.stringify(OWNER)}}}}),
   onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
   rpc:async(name,args={})=>{
    window.__duelCalls.push(name);
    if(name==='lumen_ranking_account')return {data:{nicknameRequired:false,withdrawn:false,participating:false}};
    if(name==='lumen_restore_profile')return {data:${JSON.stringify(profile)}};
    if(name==='lumen_get_progress')return {data:Array.from({length:10},(_,i)=>({puzzle_id:i+1}))};
    if(name==='lumen_get_engagement')return {data:[{rewarded_days:{}}]};
    if(name==='lumen_cas_profile')return {data:true};
    if(name==='lumen_friend_list')return {data:[{nickname:'Loutre',state:'friends',since:'2026-11-01T00:00:00Z'}]};
    if(name==='lumen_challenge_inbox')return {data:${JSON.stringify(inbox)}};
    if(name==='lumen_list_quest_challenges_v2')return {data:JSON.parse(JSON.stringify(mine))};
    if(name==='lumen_list_played_challenges_v1')return ${played?'{data:'+JSON.stringify(played)+'}':"{error:{code:'PGRST202'},status:404}"};
    if(name==='lumen_get_quest_challenge_v2')return {data:(${JSON.stringify(got)})[args.p_challenge_id]||null};
    if(name==='lumen_mark_social_challenge_read'){for(const r of mine)if(r.challenge_id===args.p_challenge_id)r.unread_count=0;return {data:1}}
    if(name==='lumen_canonical_command_version'||name==='lumen_legacy_command_version')return {error:{code:'PGRST202'},status:404};
    return {data:[]};
   }})};`;
}
// A previous suite may end on a navigation (e.g. a challenge link): wait until
// the page has settled, tolerating the destroyed execution context meanwhile.
async function settle(evaluate){for(let i=0;i<150;i++){try{if(await evaluate("document.readyState==='complete'&&!!window.lumenDiagnostics"))return}catch{}await sleep(100)}}
async function open({send,evaluate},url,{width=390,height=844,locale='fr',played=true}={}){
 await settle(evaluate);
 await send('Emulation.setDeviceMetricsOverride',{width,height,mobile:width<700,deviceScaleFactor:1});
 const {identifier}=await send('Page.addScriptToEvaluateOnNewDocument',{source:fixture({locale,played})});
 const target=new URL(url);for(const k of ['qa','challenge','daily','training'])target.searchParams.delete(k);
 await navigateAndWait({send,evaluate},'Page.navigate',{url:String(target)});
 await send('Page.removeScriptToEvaluateOnNewDocument',{identifier});
 await acknowledgeLearningMilestones(evaluate);
}
const capture=async(send,dir,name)=>{if(dir)fs.writeFileSync(dir+'/'+name+'.png',Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'))};
const key=async(send,k,code,vk)=>{await send('Input.dispatchKeyEvent',{type:'keyDown',key:k,code,windowsVirtualKeyCode:vk});await send('Input.dispatchKeyEvent',{type:'keyUp',key:k,code,windowsVirtualKeyCode:vk})};
const inSection=(kind,sel='.history-item')=>`[...document.querySelectorAll('#myChallengesList [data-history-section="${kind}"] ${sel}')]`;
const FINISHED=['won','won','lost','tied','won','lost','lost','abandoned-them'];
const cardVisible=`(()=>{const m=document.getElementById('challengeResultModal');if(m.hidden)return false;const v=m.querySelector('.duel-verdict').getBoundingClientRect(),t=[...m.querySelectorAll('.duel-time')].map(e=>e.getBoundingClientRect());return v.top>=0&&v.bottom<=innerHeight&&t.every(r=>r.top>=0&&r.bottom<=innerHeight)&&document.documentElement.scrollWidth<=innerWidth})()`;
const listText=`document.getElementById('myChallengesList').innerText.replace(/\\s+/g,' ')`;

export async function verifyDuels({send,evaluate},url,{captureDir=process.env.LUMEN_DUEL_CAPTURES||null}={}){
 await send('Network.enable');await send('Network.setBlockedURLs',{urls:['*supabase*']});
 const results=[];
 for(const [width,height] of [[320,568],[360,640],[390,844],[1440,900]]){
  await open({send,evaluate},url,{width,height});
  // « Mes défis » from the Espace social (#1570): to play, results, waiting, archived.
  await evaluate(`document.querySelector('#v2Nav [data-v2-tab="social"]').click();document.getElementById('openMyChallenges').click()`);
  await until(evaluate,`${inSection('finished')}.length===${FINISHED.length}&&!document.querySelector('#myChallengesList [data-duel-state="loading"]')`,'history '+width);
  assert.deepEqual(await evaluate(`[...document.querySelectorAll('#myChallengesList [data-history-section]')].map(s=>s.dataset.historySection)`),['play','finished','waiting','archived']);
  assert.deepEqual(await evaluate(`${inSection('finished')}.map(r=>r.dataset.duelState)`),FINISHED,'newest result first, sent and received together, every state honest');
  assert.deepEqual(await evaluate(`${inSection('waiting')}.map(r=>r.dataset.duelState)`),['playing','playing','pending','pending']);
  const first=await evaluate(`${inSection('finished')}[0].innerText.replace(/\\s+/g,' ')`);
  assert.match(first,/Nouveau1570.*Reçu.*Quête 16.*aujourd’hui, \d\d:\d\d.*Gagné.*Toi 1:24.*Nouveau1570 1:38.*14 s d’avance/,'the 30/12 duel is the first card, readable without opening it: '+first);
  const text=await evaluate(listText);
  assert.match(text,/À jouer 1 Loutre ↙ Reçu.*À toi de jouer.*Relever le défi/);
  assert.match(text,/Résultats 8 .*Loutre ↗ Envoyé .*Gagné.*Toi 1:24.*Loutre 1:38.*Perdu.*Toi 1:38.*Loutre 1:24.*Égalité.*Même temps/);
  assert.match(text,/En attente 4 2 invitations sans réponse Tout archiver.*Loutre relève le défi.*Bo relève le défi.*Adversaire à venir.*Personne n’a encore relevé ce défi\..*Archiver/);
  assert.match(text,/Archivés \(1\)/);
  assert.doesNotMatch(text,/Ton temps de référence|participants?\b|Copier le lien|Envoyer à un ami|0:00|par lien/,'no reference line, count, visible share buttons, fake time or technical label');
  const layout=await evaluate(`(()=>{const cards=${inSection('finished','.history-card')};return {heights:cards.map(e=>Math.round(e.getBoundingClientRect().height)),
   targets:[...document.querySelectorAll('#myChallengesList [data-history-open], #myChallengesList [data-history-play], #myChallengesList [data-history-archive], #myChallengesList [data-history-archive-all], #myChallengesList .challenge-share>summary, #myChallengesList .history-archived>summary')].filter(b=>b.checkVisibility()).every(b=>{const r=b.getBoundingClientRect();return r.height>=44&&r.width>=44}),
   verdicts:[...document.querySelectorAll('#myChallengesList .history-verdict')].every(v=>v.scrollWidth<=v.clientWidth+1),
   overflow:document.documentElement.scrollWidth>innerWidth||[...document.querySelectorAll('#myChallengesList .history-item')].some(e=>e.checkVisibility()&&e.getBoundingClientRect().right>innerWidth)}})()`);
  assert.equal(layout.overflow,false,'no horizontal scroll at '+width);
  assert(layout.heights.every(h=>h<=(width<=360?130:110)),'a finished duel stays a compact card: '+layout.heights);
  assert.equal(layout.targets,true,'touch targets of at least 44 px');
  assert.equal(layout.verdicts,true,'the verdict is never truncated');
  await capture(send,captureDir,'history-'+width);
  assert.equal(await evaluate(`document.querySelectorAll('#myChallengesList [data-history-open]').length`),FINISHED.length,'detail for finished duels only');
  assert.equal(await evaluate(`[...document.querySelectorAll('#myChallengesList [data-copy-link], #myChallengesList [data-send-friend]')].some(b=>b.checkVisibility({contentVisibilityAuto:true,visibilityProperty:true}))`),false,'share actions collapsed');
  if(width===360){
   await evaluate(`document.querySelector('#myChallengesList [data-history-section="waiting"]').scrollIntoView({block:'start'})`);await capture(send,captureDir,'history-waiting-360');
  }
  // Tapping a finished card opens its detail, in the app; no attempt starts.
  for(const [index,state] of [[0,'won'],[2,'lost'],[3,'tied']]){
   await evaluate(`(()=>{const b=${inSection('finished','[data-history-open]')}[${index}];b.focus();b.click()})()`);
   await until(evaluate,cardVisible,'card '+state+' '+width);
   assert.equal(await evaluate(`document.querySelector('#challengeResultBody .duel-card').dataset.duelState`),state);
   assert.equal(await evaluate(`document.querySelectorAll('#challengeResultBody .duel-winner').length`),state==='tied'?0:1);
   assert.equal(await evaluate('new URL(location.href).searchParams.get("challenge")'),null,'viewing a duel never opens an attempt');
   assert.equal(await evaluate(`document.getElementById('challengeResultCopy').hidden`),index===0,'copy only for a challenge I sent');
   if(width===360&&index===0)await capture(send,captureDir,'history-detail-360');
   await key(send,'Escape','Escape',27);
   await until(evaluate,`document.getElementById('challengeResultModal').hidden&&!document.getElementById('myChallengesModal').hidden`,'Escape closes the card');
   assert.equal(await evaluate(`document.activeElement?.dataset?.historyOpen!==undefined`),true,'focus back on the card');
  }
  if(width!==360&&width!==1440){await evaluate(`document.getElementById('myChallengesClose').click()`);results.push({kind:'list',width});continue}
  // Archive one unanswered invitation, then all; put one back. Nothing is sent to the server.
  const before=(await evaluate('window.__duelCalls')).length;
  await evaluate(`document.querySelector('#myChallengesList [data-history-archive="${id(7)}"]').click()`);
  await until(evaluate,`/Archivés \\(2\\)/.test(document.querySelector('#myChallengesList .history-archived>summary').textContent)`,'archived one');
  assert.equal(await evaluate(`${inSection('waiting')}.length`),3);
  assert.equal(await evaluate(`document.activeElement===document.querySelector('#myChallengesList .history-archived>summary')`),true,'focus follows the invitation');
  await evaluate(`document.querySelector('#myChallengesList .history-archived>summary').click()`);
  if(width===360){await evaluate(`document.querySelector('#myChallengesList .history-archived').scrollIntoView({block:'start'})`);await capture(send,captureDir,'history-archived-360')}
  await evaluate(`document.querySelector('#myChallengesList [data-history-restore="${id(8)}"]').click()`);
  await until(evaluate,`${inSection('waiting')}.length===4`,'restored the 45-day invitation');
  assert.equal(await evaluate(`!!document.querySelector('#myChallengesList .history-archived')?.open`),true,'the archive stays open');
  await evaluate(`document.querySelector('#myChallengesList [data-history-archive-all]').click()`);
  await until(evaluate,`/Archivés \\(3\\)/.test(document.querySelector('#myChallengesList .history-archived>summary').textContent)`,'archive all');
  assert.deepEqual(await evaluate(`${inSection('waiting')}.map(r=>r.dataset.duelState)`),['playing','playing'],'only started duels stay waiting');
  assert.deepEqual((await evaluate('window.__duelCalls')).slice(before).filter(n=>/archive|cancel|delete|revoke|mark/.test(n)),[],'archiving stays on this device: no server write');
  // Copy the link from the « Partager » menu of an archived invitation (the link stays valid).
  await evaluate(`Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async v=>{window.__copied=v}}});const s=document.querySelector('#myChallengesList .history-archived .challenge-share>summary');s.click();s.parentElement.querySelector('[data-copy-link]').click()`);
  await until(evaluate,`!!window.__copied`,'copy link');
  assert.match(await evaluate('window.__copied'),/[?&]challenge=00000000-0000-4000-8000-0000000896/);
  // Closing and reopening keeps the archive and shows the same newest result first.
  await evaluate(`document.getElementById('myChallengesClose').click();document.querySelector('#v2Nav [data-v2-tab="social"]').click();document.getElementById('openMyChallenges').click()`);
  await until(evaluate,`${inSection('finished')}.length===${FINISHED.length}&&/Archivés \\(3\\)/.test(document.getElementById('myChallengesList').textContent)`,'reopened');
  assert.match(await evaluate(`${inSection('finished')}[0].innerText`),/Nouveau1570/);
  await evaluate(`document.getElementById('myChallengesClose').click()`);
  // « Amis et défis »: received (take / view) and sent (joined to Mes défis).
  await evaluate(`document.querySelector('#v2Nav [data-v2-tab="social"]').click();document.getElementById('openFriends').click()`);
  await until(evaluate,`!!document.querySelector('#friendChallengesReceived .duel-row[data-duel-state="lost"]')`,'received finished duel');
  const received=await evaluate(`document.getElementById('friendChallengesReceived').textContent`);
  assert.match(received,/À toi de jouer.*Relever le défi/s);
  assert.match(received,/Loutre a gagné.*7 secondes de retard.*Voir le duel/s,'recipient view is symmetric');
  assert.match(await evaluate(`document.getElementById('friendChallengesSent').textContent`),/Défi contre Loutre.*Tu as gagné !.*Voir le duel.*Copier le lien/s);
  assert.equal(await evaluate(`document.getElementById('friendsOpenMyChallenges').textContent`),'⚔ Voir tous mes défis');
  await capture(send,captureDir,'duel-friends-'+width);
  await evaluate(`document.querySelector('#friendChallengesReceived [data-challenge-action="result"]').click()`);
  await until(evaluate,cardVisible,'received duel card');
  assert.equal(await evaluate(`document.getElementById('challengeResultCopy').hidden`),true,'no copy action for a received challenge');
  assert.equal(await evaluate('new URL(location.href).searchParams.get("challenge")'),null,'viewing stays in the app');
  await evaluate(`document.getElementById('challengeResultClose').click();document.getElementById('friendsClose').click()`);
  // Pending friend challenge waits honestly (sent list).
  results.push({kind:'duels',width});
 }
 // Notification « résultat disponible » opens the duel directly.
 await open({send,evaluate},url,{width:390,height:844});
 await evaluate(`document.querySelector('#v2Nav [data-v2-tab="social"]').click();document.getElementById('socialNotifications').click()`);
 await until(evaluate,`!!document.querySelector('#socialNotificationsList [data-kind="challenge-result"]')`,'result notification');
 assert.match(await evaluate(`document.querySelector('#socialNotificationsList [data-kind="challenge-result"]').textContent`),/Loutre a terminé ton défi/,'participant name from the #18 contract');
 await evaluate(`document.querySelector('#socialNotificationsList [data-kind="challenge-result"]').click()`);
 await until(evaluate,cardVisible+`&&document.querySelector('#challengeResultBody .duel-card').dataset.duelState==='won'`,'notification opens the duel');
 results.push({kind:'notification'});
 // #1570: a server without the taken-up reader keeps the previous lists (targeted inbox, get).
 await open({send,evaluate},url,{width:390,height:844,played:false});
 await evaluate(`document.querySelector('#v2Nav [data-v2-tab="social"]').click();document.getElementById('openMyChallenges').click()`);
 await until(evaluate,`${inSection('finished')}.length===${FINISHED.length-1}&&!document.querySelector('#myChallengesList [data-duel-state="loading"]')`,'older server');
 assert.doesNotMatch(await evaluate(listText),/Nouveau1570/,'the link duel needs the new reader');
 assert.match(await evaluate(listText),/À jouer 1 .*Résultats 7 /);
 await evaluate(`document.getElementById('myChallengesClose').click()`);
 results.push({kind:'older-server'});
 // English.
 await open({send,evaluate},url,{width:390,height:844,locale:'en'});
 await evaluate(`document.querySelector('#v2Nav [data-v2-tab="social"]').click();document.getElementById('openMyChallenges').click()`);
 await until(evaluate,`${inSection('finished')}.length===${FINISHED.length}`,'english rows');
 assert.match(await evaluate(listText),/To play 1 Loutre ↙ Received.*Take the challenge.*Results 8 Nouveau1570 ↙ Received.*today, \d\d:\d\d .*Won You 1:24 Nouveau1570 1:38 14 s ahead.*Lost.*Tie.*Waiting 4 2 unanswered invitations Archive all.*Bo is taking the challenge.*No opponent yet.*Archived \(1\)/);
 assert.equal(await evaluate(`document.querySelector('#myChallengesList .challenge-share>summary').textContent`),'Share');
 results.push({kind:'english'});
 return results;
}

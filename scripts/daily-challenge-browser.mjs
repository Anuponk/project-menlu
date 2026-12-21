import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {navigateAndWait,acknowledgeLearningMilestones} from './cdp-client.mjs';
import {canonicalQuestList} from '../src/campaign/canonical-quests.js';
import {verifyDailyRecaps} from './daily-recaps-browser.mjs';

// #882 (EPIC #881 Lot 3, PR B): daily challenge journey through the real page.
// The RPC transport is an in-page model of the server contract proven by
// fixtures/daily-challenge-882.sql (one row feeds both rankings).
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// A frame that is reloading (Studio view change) has no document for a moment: not ready yet.
async function until(evaluate,expression,label=expression){for(let i=0;i<150;i++){if(await evaluate(expression).catch(()=>false))return;await sleep(100)}throw Error('Timed out: '+label)}
const OWNER='00000000-0000-4000-8000-000000088301';
const DAY='2026-11-23';
const quest=canonicalQuestList().find(q=>q.legacyIndex===null&&q.gridRevision===2&&!q.packId.startsWith('base'));
const solved=Object.fromEntries(Array.from({length:10},(_,i)=>[i,1]));
const profile={solved,historyBackup:{...solved},badges:{},stars:{},performances:{},noHint:{},canonicalQuestState:{},
 xp:100,shards:10,skyScore:10,skyHistoryVersion:4,walletRevision:1,daily:{dates:{},rewards:{}},challenges:{}};
const board=(me)=>({day:DAY,final:false,closes_at:'2026-11-23T23:00:00Z',my_run:me,
 general:{participants:12,top:[{nickname:'Ana',score:95,rank:1,mine:false},{nickname:'Bo',score:95,rank:1,mine:false},{nickname:'Cy',score:120,rank:3,mine:false}],me:me?.status==='completed'?{rank:5,score:me.score}:null},
 friends:{participants:1,top:me?.status==='completed'?[{nickname:'Moi',score:me.score,rank:1,mine:true}]:[],me:me?.status==='completed'?{rank:1,score:me.score}:null}});

function fixture({signedIn,enabled=true,done=false,preview=false,run=null,beginResume=false,finishFails=false,beginDay=DAY,locale='fr',handoff=false,seasonalDay=null,guestEligible=false,delayedToday=false,delayedGuestFinish=false,recap=null}){
 return `
  if(location.pathname.startsWith('/d/')) {
    const DateBase=Date;
    window.Date=class extends DateBase{constructor(...args){super(...(args.length?args:['2026-12-01T12:00:00Z']))}};
  }
  localStorage.clear();
  sessionStorage.clear();
  try{window.__afterStorageReset?.()}catch{}
  ${handoff?`sessionStorage.setItem('lumenDailyHandoffV1',String(Date.now()));sessionStorage.setItem('lumenDailyTodayV1',JSON.stringify({receivedAt:Date.now(),today:{enabled:true,day:${JSON.stringify(DAY)},quest_id:${JSON.stringify(quest.id)},grid_revision:${quest.gridRevision},closes_at:new Date(Date.now()+5*3600000).toISOString(),server_now:new Date().toISOString()}}));`:''}
  localStorage.setItem('lumen.locale',${JSON.stringify(locale)});
  localStorage.setItem('lumenProgressV1',${JSON.stringify(JSON.stringify(profile))});
  for(const k of ['lumenTutorialSeen','lumenTutorialCompletedV1','lumenSkyTourSeen'])localStorage.setItem(k,'1');
  localStorage.setItem('lumenPushChoice','off');
  ${signedIn?`localStorage.setItem('lumenCloudOwnerId',${JSON.stringify(OWNER)});`:''}
  ${done?`localStorage.setItem('lumenDailyDoneV1',${JSON.stringify(JSON.stringify({day:DAY,owner:OWNER}))});`:''}
  let storedProfile=${JSON.stringify(profile)};
  window.__dailyCalls=[];let run=${JSON.stringify(run)};let finishFails=${finishFails};
  window.__defaultGameFlashed=false;
  requestAnimationFrame(function watch(){const app=document.querySelector('.game-core');
   const ready=document.body?.classList.contains('daily-mode')&&document.querySelectorAll('#board .cell').length===${quest.size**2};
   if(!ready&&app&&app.getBoundingClientRect().width&&getComputedStyle(app).visibility!=='hidden')window.__defaultGameFlashed=true;
   if(!ready)requestAnimationFrame(watch);
  });
  const now=()=>new Date().toISOString(),closes=new Date(Date.now()+5*3600000).toISOString();
  let serverDay=${JSON.stringify(seasonalDay?{day:seasonalDay}:null)};window.__setDailyServerDay=(day,serverNow,closesAt)=>{serverDay={day,server_now:serverNow,closes_at:closesAt}};
  const DAY=${JSON.stringify(DAY)};const boardOf=${board.toString()};
  window.__setFinishFails=v=>{finishFails=v};
  window.supabase={createClient:()=>({auth:{
   getSession:async()=>(${signedIn}?{data:{session:{user:{id:${JSON.stringify(OWNER)}}}}}:{data:{session:null}}),
   getUser:async()=>(${signedIn}?{data:{user:{id:${JSON.stringify(OWNER)}}}}:{data:{user:null}}),
   onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
   rpc:async(name,args={})=>{
    window.__allRpc=(window.__allRpc||[]).concat(name);
    if(/^lumen_daily_/.test(name))window.__dailyCalls.push({name,args});
    if(name==='lumen_ux_v2_public')return {data:false};
    if(name==='lumen_get_internal_capabilities')return {data:${preview}?['daily_preview']:[]};
    if(name==='lumen_daily_today'){if(${delayedToday})await (window.__dailyTodayGate??=new Promise(resolve=>window.__releaseDailyToday=resolve));return {data:${enabled}?{enabled:true,guest_eligible:${guestEligible},day:${JSON.stringify(DAY)},quest_id:${JSON.stringify(quest.id)},grid_revision:${quest.gridRevision},closes_at:closes,server_now:now(),...serverDay}:{enabled:false,day:${JSON.stringify(DAY)},server_now:DAY+'T12:00:00Z'}};}
    if(name==='lumen_daily_guest_begin')return {data:{day:args.p_day,status:'started',eventNumber:0}};
    if(name==='lumen_daily_guest_event'){if(${delayedGuestFinish}&&args.p_action==='finish')await (window.__guestFinishGate??=new Promise(resolve=>window.__releaseGuestFinish=resolve));if(window.__failGuestFinish){window.__guestFinishRejected=true;return {error:{message:'Failed to fetch'}}}return {data:{day:args.p_day,status:args.p_action==='finish'?'completed':'started',eventNumber:args.p_number,score:87}};}
    if(name==='lumen_daily_week'){const mine=run?.status==='completed';
     return {data:{monday:DAY,days:Array.from({length:7},(_,i)=>i===0?(mine?{day:DAY,state:'completed',final:false,run,general_rank:5,general_total:12,friends_rank:1,friends_total:1}:{day:DAY,state:run?.status||'missed',final:false}):{day:'2026-11-'+(23+i),state:'future'})}}}
    if(name==='lumen_daily_board'){const b=boardOf(run);b.closes_at=closes;return {data:b}}
    if(name==='lumen_daily_week_board')return {data:window.__weeklyBoard||{monday:DAY,final:false}};
    if(name==='lumen_daily_begin'){if(window.__beginGate)await window.__beginGate;if(window.__beginFailures>0){window.__beginFailures--;return {data:null,error:{message:'Failed to fetch'}}}
     if(!run)run={day:${JSON.stringify(beginDay)},status:'started',operation_id:args.p_operation_id,started_at:now()};
     return {data:{...run,server_now:now(),resumed:${beginResume}||run.operation_id!==args.p_operation_id}}}
    if(name==='lumen_daily_finish'){if(finishFails)return {data:null,error:{message:'Failed to fetch'}};
     if(run.status==='started')run={...run,status:args.p_status,seconds:args.p_seconds,score:args.p_seconds+args.p_hint*15+(args.p_verify+args.p_guided)*5};return {data:run}}
    if(name==='lumen_ranking_account')return {data:{nicknameRequired:false,withdrawn:false,participating:true}};
    if(name==='lumen_restore_profile')return {data:structuredClone(storedProfile)};
    if(name==='lumen_profile_digest')return {data:{version:1,sha256:await (await import('/src/persistence/jsonb-digest.js')).jsonbDigest(storedProfile)}};
    if(name==='lumen_cas_profile_digest'){
     const sha=await (await import('/src/persistence/jsonb-digest.js')).jsonbDigest(storedProfile);
     const matched=sha===args.p_expected_sha256;if(matched)storedProfile=structuredClone(args.p_payload);
     return {data:{version:1,matched,applied:matched}};
    }
    if(name==='lumen_get_progress')return {data:Array.from({length:10},(_,i)=>({puzzle_id:i+1}))};
    if(name==='lumen_get_engagement')return {data:[{rewarded_days:{}}]};
    if(name==='lumen_cas_profile'){storedProfile=structuredClone(args.p_payload);return {data:true}};
    if(name==='lumen_canonical_command_version'||name==='lumen_legacy_command_version')return {error:{code:'PGRST202'},status:404};
    // #1151, #1393: one recap per account, read until the page acknowledges it.
    if(name==='lumen_daily_recap_peek')return {data:window.__recapServed?null:${JSON.stringify(recap)}};
    if(name==='lumen_daily_recap_seen'){(window.__recapSeen??=[]).push(args);window.__recapServed=true;return {data:true}}
    if(name==='lumen_play_invitation_event'){(window.__playInviteEvents??=[]).push(args.p_action);return {data:{recorded:true}}}
    if(name==='lumen_play_invitation'){(window.__playInviteCalls??=[]).push(args);return {data:{invite:window.__playInvite===true&&!args.p_native,since:'s1'}}}
    return {data:[]};
   }})};`;
}
async function open({send,evaluate},url,options,{width=390,height=844,daily=true,training=false,sky=false}={}){
 await send('Emulation.setDeviceMetricsOverride',{width,height,mobile:width<700,deviceScaleFactor:1});
 const {identifier}=await send('Page.addScriptToEvaluateOnNewDocument',{source:fixture(options)});
 const target=new URL(url);target.searchParams.delete('qa');target.searchParams.delete('challenge');
 if(daily)target.searchParams.set('daily','1');else target.searchParams.delete('daily');
 if(training)target.searchParams.set('training','1');else target.searchParams.delete('training');
 if(sky)target.searchParams.set('sky','1');else target.searchParams.delete('sky');
 await navigateAndWait({send,evaluate},'Page.navigate',{url:String(target)});
 await send('Page.removeScriptToEvaluateOnNewDocument',{identifier});
}
const solve=`(()=>{const s=lumenDiagnostics.snapshot();lumenDiagnostics.setBoard(s.puz.sol.map(c=>Array.from({length:s.n},(_,i)=>i===c?2:0)))})()`;
const calls=async(evaluate,name)=>(await evaluate('window.__dailyCalls')).filter(c=>c.name===name);
// #1115: the shipped V2 entries. The Défis tab carries today's dot (D29, mirrored from
// #dailyChip); its sheet plays today's challenge; Mon ciel and Social are tabs.
const v2Tab=(evaluate,tab)=>evaluate(`(async()=>{document.querySelector('#v2Nav [data-v2-tab="${tab}"]').click();await new Promise(r=>setTimeout(r,150))})()`,true);
const dailyDot=evaluate=>evaluate(`document.querySelector('#v2Nav [data-v2-tab="rankings"]').classList.contains('has-daily')`);
async function playFromChallenges(evaluate,day=DAY){
 for(let i=0;i<100&&!(await evaluate('!!window.lumenDiagnostics?.uxArrived?.()'));i++)await sleep(50);
 await v2Tab(evaluate,'rankings');
 await until(evaluate,`!!document.querySelector('[data-competition-play],[data-daily-day="${day}"]')`,'Défis sheet');
 if(!(await evaluate(`!!document.querySelector('[data-competition-play]')`))){await evaluate(`document.querySelector('[data-daily-day="${day}"]').click()`);await until(evaluate,`!!document.querySelector('[data-competition-play]')`,'Défis play')}
 await evaluate(`document.querySelector('[data-competition-play]').click()`);
}
export async function verifyGuestAcquisition(cdp,url){
 const {send,evaluate}=cdp;
 await send('Network.enable');await send('Network.setBlockedURLs',{urls:['*supabase*']});
 const target=new URL(url);target.searchParams.set('dailyLink','1');
 const dated=new URL('/d/2026-12-01/?utm_campaign=avent_2026',url);
 await open(cdp,dated,{signedIn:false,seasonalDay:'2026-12-01',guestEligible:true,delayedToday:true,delayedGuestFinish:true});
 assert.deepEqual(await evaluate(`({path:location.pathname,daily:new URL(location).searchParams.get('dailyLink'),
  campaign:new URL(location).searchParams.get('utm_campaign')})`),{path:'/',daily:'1',campaign:'avent_2026'});
 // #1109: the shipped V2 never waits for (or reads) the public switch, even while the daily resolves.
 await until(evaluate,"!!window.__releaseDailyToday");
 assert.equal(await evaluate("document.documentElement.dataset.ux"),'v2','dated Advent link opens in V2');
 assert.equal(await evaluate("window.__allRpc.includes('lumen_ux_v2_public')"),false);
 await sleep(150);
 assert.equal(await evaluate("getComputedStyle(document.querySelector('.game-core')).visibility"),'hidden','default quest stays hidden while daily resolves');
 assert.equal(await evaluate("document.querySelector('.app').inert"),true,'loading game is inactive');
 assert.equal(await evaluate('window.__defaultGameFlashed'),false,'no default quest on any loading frame');
 await evaluate('window.__releaseDailyToday()');
 await until(evaluate,'document.body.classList.contains("daily-mode")&&document.querySelectorAll("#board .cell").length>0','marketing grid');
 assert.equal(await evaluate("document.getElementById('dailyIntro').hidden&&document.getElementById('attemptMask').hidden"),true);
 assert.deepEqual(await evaluate('lumenDiagnostics.snapshot().puz.reg'),quest.reg);
 assert.equal((await calls(evaluate,'lumen_daily_guest_begin')).length,0,'Clock does not start on loading');
 await evaluate("document.querySelector('#board .cell').click()");
 await until(evaluate,"window.__dailyCalls.some(c=>c.name==='lumen_daily_guest_begin')",'first gesture reserves the attempt');
 await evaluate(solve);
 await until(evaluate,"!document.getElementById('dailyResultModal').hidden",'local result is immediate');
 assert.equal(await evaluate("document.getElementById('dailyResultTitle').textContent"),'Bravo, tu as relevé le défi !');
 assert.match(await evaluate("document.getElementById('dailyResultTime').textContent"),/^\d+:\d\d$/);
 assert.equal(await evaluate("document.getElementById('dailyDiscoverySignup').hidden&&document.getElementById('dailyDiscoveryLogin').hidden"),true);
 assert.match(await evaluate("document.getElementById('dailyNext').textContent"),/défi n° 2/);
 assert.equal(await evaluate("document.getElementById('dailyFacebookHelp').hidden"),false,'Facebook help is visible before clicking');
 await evaluate("window.__opened=[];window.open=(...args)=>{window.__opened.push(args);return null};document.getElementById('dailyContinue').click()");
 assert.deepEqual(await evaluate('window.__opened'),[['https://lumen.nopuna.fr/','_blank','noopener,noreferrer']]);
 assert.equal(await evaluate("document.getElementById('dailyResultModal').hidden"),false,'result stays visible if Facebook keeps the page');
 await until(evaluate,'!!window.__releaseGuestFinish');await evaluate('window.__failGuestFinish=true;window.__releaseGuestFinish()');
 await until(evaluate,'window.__guestFinishRejected===true');await sleep(100);
 assert.equal(await evaluate("document.getElementById('dailyResultModal').classList.contains('is-advent-guest')"),true,'failed upload keeps the local Advent result');
 assert.ok(await evaluate("JSON.parse(localStorage.getItem('lumenDailyGuestV1:2026-12-01')).pending"),'pending receipt is retained');
 await evaluate("window.__failGuestFinish=false;document.getElementById('dailyRetrySubmit').click()");
 await until(evaluate,"JSON.parse(localStorage.getItem('lumenDailyGuestV1:2026-12-01')||'null')?.result?.status==='completed'",'verified receipt is preserved');
 const [finish]=await calls(evaluate,'lumen_daily_guest_event');
 assert.equal(finish.args.p_action,'finish');assert.deepEqual(finish.args.p_columns,quest.sol);
 assert.equal((await calls(evaluate,'lumen_daily_begin')).length,0,'Guests never write the account attempt directly');
 await open(cdp,target,{signedIn:false,seasonalDay:'2026-11-29',guestEligible:true});
 await until(evaluate,'document.body.classList.contains("daily-mode")&&document.querySelectorAll("#board .cell").length>0');
 await evaluate("document.querySelector('#board .cell').click()");await evaluate(solve);
 await until(evaluate,"!document.getElementById('dailyDiscoverySignup').hidden",'ordinary guest claim remains available');
 await evaluate("document.getElementById('dailyDiscoverySignup').click()");
 assert.equal(await evaluate("!document.getElementById('accountOptin').hidden"),true);
 assert.equal(await evaluate("JSON.parse(localStorage.getItem('lumenDailyGuestV1:2026-11-29')).claimRequested"),true);
 const capture=async (name,clip)=>{
  if(!process.env.LUMEN_ADVENT_CAPTURE_DIR)return;
  fs.mkdirSync(process.env.LUMEN_ADVENT_CAPTURE_DIR,{recursive:true});
  const {data}=await send('Page.captureScreenshot',{format:'png',...(clip?{clip,captureBeyondViewport:true}:{})});
  fs.writeFileSync(path.join(process.env.LUMEN_ADVENT_CAPTURE_DIR,name+'.png'),Buffer.from(data,'base64'));
 };
 for(const locale of ['fr','en','es'])for(const day of ['2026-12-01','2026-12-24','2026-12-25',...(locale==='fr'?['2026-12-23']:[])]){
  await open(cdp,target,{signedIn:false,seasonalDay:day,locale},{width:360,height:640});
  await until(evaluate,'document.body.classList.contains("daily-mode")&&document.querySelectorAll("#board .cell").length>0');
  assert.equal(await evaluate('window.__defaultGameFlashed'),false);
  await evaluate("document.querySelector('#board .cell').click()");await evaluate(solve);
  await until(evaluate,"!document.getElementById('dailyResultModal').hidden");
  const themed=day<'2026-12-25';
  assert.equal(await evaluate("document.getElementById('dailyResultModal').classList.contains('is-advent-guest')"),themed);
  if(themed){
   const fit=await evaluate(`(()=>{const card=document.querySelector('#dailyResultModal .social-card'),help=document.getElementById('dailyFacebookHelp'),button=document.getElementById('dailyContinue');return {scroll:card.scrollHeight>card.clientHeight+1,help:help.getBoundingClientRect().bottom<=innerHeight,button:button.getBoundingClientRect().bottom<=innerHeight,overflow:document.documentElement.scrollWidth>innerWidth}})()`);
   assert.deepEqual(fit,{scroll:false,help:true,button:true,overflow:false},locale+' '+day+' fits a small phone');
   const next=await evaluate("document.getElementById('dailyNext').textContent");
   assert.equal(/25/.test(next),false,'last Advent day never announces challenge 25');
   if(day==='2026-12-01')assert.match(next,/2/);
   if(day==='2026-12-23')assert.match(next,/24/);
  }
  if(locale==='fr'&&themed)await capture('invite-'+day+'-360x640');
 }
 await open(cdp,target,{signedIn:false,enabled:false},{width:360,height:640});
 await until(evaluate,"document.getElementById('dailyIntroStatus').textContent.includes('pas disponible')");
 assert.equal(await evaluate("getComputedStyle(document.querySelector('.game-core')).visibility"),'hidden','unavailable daily never falls back to quest 1');
 assert.equal(await evaluate("typeof document.getElementById('dailyLeave').onclick"),'function');
 // V2 (#1115): an ordinary account lands on the board; leaving before a gesture costs nothing.
 await open(cdp,target,{signedIn:true},{width:360,height:640});
 await until(evaluate,"!document.documentElement.dataset.dailyBoot&&document.body.classList.contains('daily-mode')&&document.getElementById('dailyIntro').hidden&&!document.getElementById('attemptMask').hidden",'account daily board');
 await v2Tab(evaluate,'sky');
 assert.equal(await evaluate("document.getElementById('mapModal').hidden"),false,'ordinary account can leave before playing');
 assert.equal((await calls(evaluate,'lumen_daily_begin')).length,0,'leaving does not consume an account attempt');
 // The Studio must exercise the same native victory without account or network access.
 await send('Emulation.setDeviceMetricsOverride',{width:412,height:915,mobile:true,deviceScaleFactor:1});
 const studio=new URL('/studio/?date=2026-12-01&lang=fr',url);
 await send('Page.navigate',{url:studio.href});
 await until(evaluate,"!!document.getElementById('seasonal-preview')?.contentWindow?.lumenStudioView",'native Studio ready');
 // #1115 lot 4: the Studio previews the shipped V2 interface (play, Mon ciel, victory).
 const frame="document.getElementById('seasonal-preview').contentDocument";
 const studioView=view=>evaluate("document.getElementById('view').value='"+view+"';document.getElementById('view').dispatchEvent(new Event('change'))");
 await until(evaluate,frame+".documentElement.dataset.ux==='v2'&&"+frame+".body.classList.contains('daily-mode')&&!!"+frame+".querySelector('#board .cell')",'Studio play view in V2');
 await studioView('sky');
 await until(evaluate,"document.getElementById('seasonal-preview').contentWindow.location.search.includes('studioView=sky')&&"+frame+".documentElement.dataset.ux==='v2'&&"+frame+".getElementById('mapModal')?.hidden===false&&!"+frame+".getElementById('v2Sky')?.hidden",'Studio Mon ciel in V2');
 await evaluate("document.getElementById('view').value='victory';document.getElementById('view').dispatchEvent(new Event('change'))");
 await until(evaluate,"document.getElementById('seasonal-preview').contentWindow.location.search.includes('studioView=victory')&&document.getElementById('seasonal-preview').contentDocument.getElementById('dailyResultModal')?.hidden===false");
 assert.equal(await evaluate("document.getElementById('seasonal-preview').contentDocument.getElementById('dailyResultTitle').textContent"),'Bravo, tu as relevé le défi !');
 await capture('studio-victoire',await evaluate("(()=>{const f=document.getElementById('seasonal-preview'),r=f.getBoundingClientRect();return {x:r.left+scrollX+1,y:r.top+scrollY+1,width:f.clientWidth,height:f.clientHeight,scale:1}})()"));
 return {realGrid:true,datedPublicEntry:true,noLoadingFlash:true,inactiveWhileLoading:true,immediateTime:true,verifiedReceipt:true,ordinaryGuestClaim:true,lastDay:true,smallMobile:['fr','en','es'],nativeStudio:true};
}
export async function verifySeasonalVictory({send,evaluate},url){
 await send('Network.enable');await send('Network.setBlockedURLs',{urls:['*supabase*']});
 const results=[];
 for(const locale of ['fr','en','es']){
  for(const seasonalDay of ['2026-12-25','2026-12-24']){
   const themed=seasonalDay==='2026-12-24';
   await open({send,evaluate},url,{signedIn:true,enabled:true,locale,seasonalDay,beginDay:seasonalDay},{width:360,height:640});
   // V2 (#1115): a signed-in player plays on the board and finds the result in Défis, where
   // the Advent dressing applies (#1057, v2-competition-browser-tests).
   await until(evaluate,"document.body.classList.contains('daily-mode')&&document.getElementById('dailyIntro').hidden&&!document.getElementById('attemptMask').hidden",'seasonal board');
   await acknowledgeLearningMilestones(evaluate);
   assert.equal(await evaluate('document.body.dataset.seasonal??""'),themed?'winter-stars':'','seasonal skin on the daily');
   assert.deepEqual(await evaluate('lumenDiagnostics.snapshot().puz.reg'),quest.reg,'same pinned grid under seasonal skin');
   await evaluate("document.getElementById('attemptMask').click()");
   await until(evaluate,"window.__dailyCalls.filter(c=>c.name==='lumen_daily_begin').length===1",'seasonal begin');
   await evaluate(solve);
   await until(evaluate,"!document.body.classList.contains('daily-mode')&&!document.getElementById('v2Competition').hidden",'seasonal result in Défis');
   const result=await evaluate("({advent:document.querySelector('#v2Competition [data-advent]')?.dataset.advent??null,scroll:document.documentElement.scrollWidth>innerWidth})");
   assert.equal(result.scroll,false,'No horizontal scroll with the result');
   const begin=await calls(evaluate,'lumen_daily_begin'),finish=await calls(evaluate,'lumen_daily_finish');
   assert.equal(begin.length,1);assert.equal(finish.length,1);assert.equal(finish[0].args.p_day,seasonalDay);
   results.push({locale,day:seasonalDay,advent:result.advent});
  }
 }
 return results;
}
// #1353 · One official journey of a signed-in player on a given official day (the page
// fixture above stands for the server): what the decor of that day shows, and everything it
// must leave untouched (pinned grid, boxes of the screen, cells, attempt calls).
export async function officialDailyJourney({send,evaluate},url,{day,locale='fr',width=360,height=640,reducedMotion=false,timezone=null}={}){
 await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:reducedMotion?'reduce':'no-preference'}]});
 if(timezone)await send('Emulation.setTimezoneOverride',{timezoneId:timezone});
 try{
  await open({send,evaluate},url,{signedIn:true,enabled:true,locale,seasonalDay:day,beginDay:day},{width,height});
  await until(evaluate,"document.body.classList.contains('daily-mode')&&document.getElementById('dailyIntro').hidden&&!document.getElementById('attemptMask').hidden",'official board '+day);
  await acknowledgeLearningMilestones(evaluate);
  // The boxes are compared between days: read them once the screen stopped moving.
  const layout=`JSON.stringify(['#v2PlayHead','#board','.game-core .actions','#v2Nav'].map(s=>{const r=document.querySelector(s)?.getBoundingClientRect();return r?[r.left,r.top,r.width,r.height].map(Math.round):null}).concat(document.querySelectorAll('#board .cell').length))`;
  for(let last=null,same=0,i=0;i<60&&same<3;i++){const now=await evaluate(layout);same=now===last&&!now.includes('null')?same+1:0;last=now;await sleep(100)}
  const screen=await evaluate(`(()=>{
   const box=node=>{if(!node)return null;const r=node.getBoundingClientRect();return [r.left,r.top,r.width,r.height].map(Math.round)};
   const one=selector=>box(document.querySelector(selector));
   const head=document.getElementById('v2PlayHead'),decor=head.querySelector('.v2-play-skin');
   const apart=(a,b)=>!a||!b||a[0]+a[2]<=b[0]||b[0]+b[2]<=a[0]||a[1]+a[3]<=b[1]||b[1]+b[3]<=a[1];
   const texts=[box(document.getElementById('count')),box(document.getElementById('time')),one('.v2-play-guardians-label')];
   const label=one('.v2-play-skin .daily-skin-label'),motif=one('.v2-play-skin .daily-skin-motif');
   const cells=[...document.querySelectorAll('#board .cell')].map(cell=>{const style=getComputedStyle(cell);return [cell.className,style.backgroundColor,style.backgroundImage,style.borderTopColor,style.borderRightColor,style.borderBottomColor,style.borderLeftColor,style.boxShadow].join('|')});
   return {decor:head.dataset.dailySkin??null,name:decor?.querySelector('.daily-skin-name')?.textContent??null,
    period:decor?.querySelector('.daily-skin-period')?.textContent??null,periodShown:!!decor?.querySelector('.daily-skin-period')?.getClientRects().length,tight:!!decor?.classList.contains('is-tight'),
    whole:!decor||(()=>{const label=decor.querySelector('.daily-skin-label'),name=decor.querySelector('.daily-skin-name');return label.scrollWidth<=label.clientWidth+1&&name.scrollWidth<=name.clientWidth+1})(),
    motif:!!decor?.querySelector('.daily-skin-motif svg')?.getClientRects().length,
    apart:texts.every(text=>apart(text,label)&&apart(text,motif))&&apart(label,motif),
    inside:[label,motif].every(part=>!part||(part[0]>=box(head)[0]&&part[0]+part[2]<=box(head)[0]+box(head)[2]&&part[1]>=box(head)[1]&&part[1]+part[3]<=box(head)[1]+box(head)[3])),
    title:head.querySelector('.v2-play-quest').textContent,seasonal:document.body.dataset.seasonal??'',
    reg:lumenDiagnostics.snapshot().puz.reg,sol:lumenDiagnostics.snapshot().puz.sol,size:lumenDiagnostics.snapshot().n,
    boxes:{head:box(head),guardians:one('.v2-play-guardians'),clock:one('.v2-play-clock'),bar:one('#v2PlayBar'),board:one('#board'),actions:one('.game-core .actions'),nav:one('#v2Nav')},
    cells,boardShadow:getComputedStyle(document.getElementById('board')).boxShadow,
    scroll:document.documentElement.scrollWidth>innerWidth};
  })()`);
  await evaluate("document.getElementById('attemptMask').click()");
  await until(evaluate,"window.__dailyCalls.filter(c=>c.name==='lumen_daily_begin').length===1",'official begin '+day);
  const clock=await evaluate("document.getElementById('time').textContent.trim()");
  await evaluate(solve);
  await until(evaluate,"!document.body.classList.contains('daily-mode')&&!document.getElementById('v2Competition').hidden",'official result in Défis '+day);
  const result=await evaluate(`(()=>{const heading=document.querySelector('#v2Competition .v2-competition-heading'),layer=document.querySelector('#v2Competition .daily-skin-victory');
   return {decor:heading?.dataset.dailySkin??null,chip:heading?.querySelector('.v2-skin-chip .daily-skin-name')?.textContent??null,date:heading?.querySelector('h3')?.textContent??null,
    victory:layer?{kind:layer.dataset.kind,pieces:layer.children.length,shown:getComputedStyle(layer).display!=='none',pointer:getComputedStyle(layer).pointerEvents}:null,
    scroll:document.documentElement.scrollWidth>innerWidth}})()`);
  // The attempt as the server saw it; only the operation identifier is random.
  const attempt=(await evaluate('window.__dailyCalls')).filter(call=>['lumen_daily_begin','lumen_daily_finish'].includes(call.name))
   .map(call=>({name:call.name,args:Object.fromEntries(Object.entries(call.args).map(([key,value])=>[key,key==='p_operation_id'?typeof value:value]))}));
  return {day,screen,clock,result,attempt};
 }finally{
  if(timezone)await send('Emulation.setTimezoneOverride',{timezoneId:''});
  await send('Emulation.setEmulatedMedia',{features:[]});
 }
}
export async function verifySeasonalDaily({send,evaluate},url){
 await send('Network.enable');await send('Network.setBlockedURLs',{urls:['*supabase*']});
 for(const seasonalDay of ['2026-12-01','2026-12-24','2026-12-25']){
  for(const locale of ['fr','en','es'])for(const signedIn of [false,true]){
   await open({send,evaluate},url,{signedIn,enabled:true,locale,seasonalDay},{daily:false,width:360,height:740});
   await until(evaluate,"!!lumenDiagnostics.dailyEntry()",'seasonal public chip');
   const actual=await evaluate(`({skin:document.body.dataset.seasonal,label:lumenDiagnostics.dailyEntry()?.label,scroll:document.documentElement.scrollWidth>innerWidth})`);
   assert.equal(actual.skin,seasonalDay<'2026-12-25'?'winter-stars':'');
   assert.equal(actual.scroll,false,'compact seasonal header');
   if(seasonalDay<'2026-12-25')assert.match(actual.label,locale==='fr'?/Avent/:locale==='en'?/Advent/:/Adviento/);
   else assert.doesNotMatch(actual.label,/Avent|Advent|Adviento/);
   assert.equal((await calls(evaluate,'lumen_daily_begin')).length,0,'presentation never creates an attempt');
  }
 }
 return {seasonal:true,dates:3,locales:3,guestAndAccount:true};
}
const clockSeconds=async evaluate=>(await evaluate(`document.getElementById('time').textContent`)).trim().split(':').map(Number).reduce((t,p)=>t*60+p,0);

export async function verifyDailyChallenge({send,evaluate},url,{captureDir=process.env.LUMEN_DAILY_CAPTURES||null}={}){
 assert(quest,'premium revised quest for the daily grid');
 await send('Network.enable');await send('Network.setBlockedURLs',{urls:['*supabase*']});
 const results=[];

 // #1003: public discovery reads lumen_daily_today at most once per session and
 // day (boot, Mon ciel and Social reuse the memo). Closed: nothing is shown.
 for(const signedIn of [false,true]){
  await open({send,evaluate},url,{signedIn,enabled:false},{daily:false});
  await acknowledgeLearningMilestones(evaluate);
  await v2Tab(evaluate,'sky');await sleep(250);await v2Tab(evaluate,'play');await v2Tab(evaluate,'sky');await v2Tab(evaluate,'social');await sleep(300);
  assert((await calls(evaluate,'lumen_daily_today')).length<=(signedIn?2:1),'one discovery read per session and day (re-read once after sign-in while closed)');
  assert.equal(await evaluate("!lumenDiagnostics.dailyEntry()"),true,'no daily entry while closed');
  assert.equal(await dailyDot(evaluate),false,'no Défis dot while closed');
  await v2Tab(evaluate,'play');
 }
 // Open to everyone: the Défis tab carries today's dot without opening anything, the
 // bar stays within the screen, and one read serves the dot, Mon ciel and Social.
 for(const [width,height] of [[320,640],[360,740],[390,844],[1280,800]]){
  for(const signedIn of [false,true]){
   await open({send,evaluate},url,{signedIn,enabled:true},{daily:false,width,height});
   await acknowledgeLearningMilestones(evaluate);
   await until(evaluate,"!!lumenDiagnostics.dailyEntry()",'daily entry');
   assert.equal(await evaluate("lumenDiagnostics.dailyEntry()?.state"),'open');
   await until(evaluate,`document.querySelector('#v2Nav [data-v2-tab="rankings"]').classList.contains('has-daily')`,'Défis dot');
   const tab=await evaluate(`(()=>{const r=document.querySelector('#v2Nav [data-v2-tab="rankings"]').getBoundingClientRect();return {h:r.height,w:r.width,inside:r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight+0.5,scrollX:document.documentElement.scrollWidth>innerWidth}})()`);
   assert(tab.h>=44&&tab.w>=44&&tab.inside&&!tab.scrollX,'Défis tab: 44 px target inside the screen '+width+' '+JSON.stringify(tab));
   await v2Tab(evaluate,'sky');await v2Tab(evaluate,'social');await v2Tab(evaluate,'play');
   assert.equal((await calls(evaluate,'lumen_daily_today')).length,1,'dot, Mon ciel and Social share one read');
   if(captureDir&&signedIn){await sleep(6000);const shot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(captureDir,`daily-chip-${width}.png`),Buffer.from(shot.data,'base64'))}
  }
 }
 // A finished player is not invited again: the chip shows ✓ and still opens
 // the daily screen (result and ranking), which owns the one-attempt rule.
 await open({send,evaluate},url,{signedIn:true,enabled:true,done:true},{daily:false});
 await until(evaluate,"!!lumenDiagnostics.dailyEntry()",'done chip');
 assert.equal(await evaluate("lumenDiagnostics.dailyEntry()?.state"),'done');
 assert.match(await evaluate("lumenDiagnostics.dailyEntry()?.label"),/déjà joué/);
 assert.equal(await dailyDot(evaluate),false,'no Défis dot once today is played');
 // #898: Social shows the « already played » state.
 await v2Tab(evaluate,'social');
 await until(evaluate,"/déjà joué/.test(document.getElementById('socialDailyState')?.textContent||'')",'Social done state');
 await v2Tab(evaluate,'play');
 // A retained campaign page updates the existing entry on foregrounding.
 await evaluate(`(()=>{
  window.__sameDailyPage=performance.timeOrigin;
  window.__sameDailyBoard=document.getElementById('board');
  window.__setDailyServerDay('2026-11-24','2026-11-24T22:59:58Z','2026-11-24T23:00:00Z');
  const realNow=Date.now.bind(Date);
  Date.now=()=>realNow()+6*3600000;
  Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});
  document.dispatchEvent(new Event('visibilitychange'));
 })()`);
 await until(evaluate,"lumenDiagnostics.dailyEntry()?.state==='open'",'next daily on foreground return');
 await until(evaluate,`document.querySelector('#v2Nav [data-v2-tab="rankings"]').classList.contains('has-daily')`,'the Défis dot is back with the next daily');
 assert.equal(await evaluate("window.__sameDailyPage===performance.timeOrigin&&window.__sameDailyBoard===document.getElementById('board')"),true,'same document and board across midnight');
 assert.equal((await calls(evaluate,'lumen_daily_today')).length,2,'one new daily discovery after expiry');
 assert.equal(await evaluate("document.getElementById('dailyIntro').hidden&&document.getElementById('dailyBanner').hidden"),true);
 await evaluate("window.__setDailyServerDay('2026-11-25','2026-11-24T23:00:01Z','2026-11-25T23:00:00Z')");
 await until(evaluate,"/25 novembre/.test(lumenDiagnostics.dailyEntry()?.label)",'new daily on a continuously visible page');
 assert.equal((await calls(evaluate,'lumen_daily_today')).length,3,'one read when the visible day closes');
 results.push({kind:'foreground-and-visible-rollover'});
 // #1015 (recette 24/11 : 5-6 s par sens) : the daily opens IN the page from Défis, reusing
 // the verified session and profile and the challenge Défis just read: no reload, no second
 // hydration, no second lumen_daily_today; the board is ready at once (V2 has no intro).
 await open({send,evaluate},url,{signedIn:true,enabled:true},{daily:false});
 await until(evaluate,"!!lumenDiagnostics.dailyEntry()",'daily entry before handoff');
 const hydrationCalls=['lumen_register_user','lumen_restore_profile','lumen_get_entitlements','lumen_get_internal_capabilities'];
 for(let i=0;i<100&&!(await evaluate('!!window.lumenDiagnostics?.uxArrived?.()'));i++)await sleep(50);
 await v2Tab(evaluate,'rankings');
 await until(evaluate,`!!document.querySelector('[data-competition-play],[data-daily-day="${DAY}"]')`,'Défis sheet');
 if(!(await evaluate(`!!document.querySelector('[data-competition-play]')`))){await evaluate(`document.querySelector('[data-daily-day="${DAY}"]').click()`);await until(evaluate,`!!document.querySelector('[data-competition-play]')`,'Défis play')}
 const before=(await evaluate('window.__allRpc||[]')).length;
 await evaluate(`window.__samePage=1;document.querySelector('[data-competition-play]').click()`);
 await until(evaluate,`new URL(location.href).searchParams.get('daily')==='1'&&document.body.classList.contains('daily-mode')&&document.getElementById('dailyIntro').hidden&&!document.getElementById('attemptMask').hidden`,'Défis opens the daily');
 assert.equal(await evaluate('window.__samePage'),1,'no page reload');
 const entryRpc=(await evaluate('window.__allRpc||[]')).slice(before);
 assert.deepEqual(entryRpc.filter(name=>hydrationCalls.includes(name)),[],'no cloud re-hydration on entry: '+JSON.stringify(entryRpc));
 assert.deepEqual(entryRpc.filter(name=>/^lumen_daily_/.test(name)),['lumen_daily_board'],'one daily read (the board): '+JSON.stringify(entryRpc));
 // Back leaves the daily in place too: campaign back, daily mode gone, no RPC.
 const beforeExit=(await evaluate('window.__allRpc||[]')).length;
 await evaluate('history.back()');
 await until(evaluate,`!document.body.classList.contains('daily-mode')`,'campaign after leaving the daily');
 assert.deepEqual(await evaluate(`({same:window.__samePage,daily:new URL(location.href).searchParams.has('daily'),cells:document.querySelectorAll('#board .cell').length>0})`),
  {same:1,daily:false,cells:true},'left the daily in place');
 assert.deepEqual((await evaluate('window.__allRpc||[]')).slice(beforeExit).filter(name=>hydrationCalls.includes(name)||/^lumen_daily_(today|board)$/.test(name)),[],'no RPC on the way back');
 results.push({kind:'challenges-entry'});
 // #1015: a tap that just read the open challenge hands it to the daily page:
 // no sequential lumen_daily_today before the board; otherwise exactly one read.
 for(const handoff of [true,false]){
  await open({send,evaluate},url,{signedIn:true,enabled:true,handoff});
  await until(evaluate,`document.body.classList.contains('daily-mode')&&document.getElementById('dailyIntro').hidden&&!document.getElementById('attemptMask').hidden`,'daily board '+handoff);await sleep(400);
  const today=(await calls(evaluate,'lumen_daily_today')).length,boards=(await calls(evaluate,'lumen_daily_board')).length;
  assert.deepEqual({today,boards},{today:handoff?0:1,boards:1},'daily context reads with handoff='+handoff);
  assert.equal(await evaluate(`sessionStorage.getItem('lumenDailyHandoffV1')`),null,'the hand-off is consumed once');
 }
 results.push({kind:'context-reuse'});

 // Disabled: no entry in « Mes quêtes », ?daily=1 falls back to the campaign.
 await open({send,evaluate},url,{signedIn:false,enabled:false});
 await sleep(400);
 assert.equal(await evaluate(`document.body.classList.contains('daily-mode')`),false,'disabled mode never skins the campaign');
 assert.equal(await dailyDot(evaluate),false,'no Défis dot while disabled');
 results.push({kind:'disabled'});

 // Entry from « Mes quêtes » (Mon ciel).
 await open({send,evaluate},url,{signedIn:true,preview:true},{daily:false});
 await acknowledgeLearningMilestones(evaluate);
 await until(evaluate,`!!lumenDiagnostics.dailyEntry()`,'daily entry');
 const campaignCell=await evaluate(`(()=>{const c=document.querySelector('#board .cell');const s=getComputedStyle(c);return {bg:s.backgroundColor,color:s.color,border:s.borderTopColor}})()`);
 await playFromChallenges(evaluate);
 await until(evaluate,`new URL(location.href).searchParams.get('daily')==='1'&&!!window.lumenDiagnostics`,'daily link');
 results.push({kind:'entry'});

 // Guest: intro explains ranking needs an account; training only, no server write.
 await open({send,evaluate},url,{signedIn:false});
 await until(evaluate,`!document.getElementById('dailyIntro').hidden`,'guest intro');
 assert.equal(await evaluate(`document.body.classList.contains('daily-mode')`),true,'distinct daily skin');
 assert.match(await evaluate(`document.getElementById('dailyIntroDate').textContent`),/lundi 23 novembre/);
 // #1076: one line replaces the three rule bullets.
 assert.match(await evaluate(`document.getElementById('dailyIntro').textContent`),/1 seul essai · Même grille pour tous/);
 assert.equal(await evaluate(`document.querySelectorAll('#dailyIntro .daily-rules,#dailyIntro li').length`),0);
 assert.match(await evaluate(`document.getElementById('dailyIntroStatus').textContent`),/Connecte-toi pour être classé/);
 assert.equal(await evaluate(`document.getElementById('dailyStart').hidden`),true,'no official attempt without an account');
 await evaluate(`document.getElementById('dailyTraining').click()`);
 await until(evaluate,`document.getElementById('dailyIntro').hidden`,'guest training');
 await acknowledgeLearningMilestones(evaluate);
 assert.deepEqual(await evaluate('lumenDiagnostics.snapshot().puz.reg'),quest.reg,'free premium grid at its pinned revision');
 assert.match(await evaluate(`document.getElementById('dailyBannerMeta').textContent`),/Entraînement non classé/);
 const saved=await evaluate('JSON.stringify(lumenDiagnostics.snapshot().progress)');
 await evaluate(`document.getElementById('attemptMask')?.click()`);await evaluate(solve);
 // V2: a finished training run goes back to Défis (#1115).
 await until(evaluate,`!document.body.classList.contains('daily-mode')&&!document.getElementById('v2Competition').hidden`,'training result');
 assert.equal((await calls(evaluate,'lumen_daily_begin')).length+(await calls(evaluate,'lumen_daily_finish')).length,0,'training never writes a ranked result');
 assert.equal(await evaluate('JSON.stringify(lumenDiagnostics.snapshot().progress)'),saved,'no campaign progress, reward or Adventure access');
 results.push({kind:'guest-training'});

 // #1034: whenever it appears, the presentation stays readable (about 2.5 s) before the
 // board; a tap on it goes to the board at once. Nothing begins meanwhile.
 await open({send,evaluate},url,{signedIn:true},{width:390,height:844});
 await until(evaluate,`!document.getElementById('dailyIntro').hidden&&document.getElementById('dailyLeave').hidden`,'held presentation');
 assert.equal(await evaluate(`document.getElementById('dailyIntroStatus').textContent`),'');
 assert.match(await evaluate(`document.getElementById('dailyIntroDate').textContent`),/lundi 23 novembre/);
 await sleep(1200);
 assert.equal(await evaluate(`document.getElementById('dailyIntro').hidden`),false,'still shown after more than a second');
 await evaluate(`document.getElementById('dailyIntro').click()`);
 await until(evaluate,`document.getElementById('dailyIntro').hidden&&!document.getElementById('attemptMask').hidden`,'tap goes to the board');
 assert.equal(await evaluate(`document.getElementById('dailyLeave').hidden`),false);
 assert.equal((await calls(evaluate,'lumen_daily_begin')).length,0,'the held presentation begins nothing');

 // Signed in (V2, #1115): the board is the entry; the official attempt begins on the first
 // gesture, on the same pinned grid; one finish, then the result is back in Défis.
 for(const [width,height,locale='fr'] of [[360,640],[390,844],[1440,900],[360,640,'en']]){
  if(captureDir&&width!==360){
   await open({send,evaluate},url,{signedIn:true},{width,height,daily:false});
   await until(evaluate,`!!document.querySelector('#board .cell')`,'campaign board');await acknowledgeLearningMilestones(evaluate);await evaluate(`document.getElementById('attemptMask')?.click()`);await sleep(600);
   fs.writeFileSync(captureDir+'/daily-compare-campaign-'+width+'.png',Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
  }
  await open({send,evaluate},url,{signedIn:true,locale},{width,height});
  await until(evaluate,`document.body.classList.contains('daily-mode')&&document.getElementById('dailyIntro').hidden&&!document.getElementById('attemptMask').hidden`,'official board');
  await acknowledgeLearningMilestones(evaluate);
  assert.equal(await evaluate(`document.getElementById('dailyIntro').hidden`),true,'V2: the board follows the presentation');
  assert.equal((await calls(evaluate,'lumen_daily_begin')).length,0,'opening the grid does not begin');
  assert.deepEqual(await evaluate('lumenDiagnostics.snapshot().puz.reg'),quest.reg,'same pinned grid for everyone');
  const dailyCell=await evaluate(`(()=>{const c=document.querySelector('#board .cell');const s=getComputedStyle(c);return {bg:s.backgroundColor,color:s.color,border:s.borderTopColor}})()`);
  assert.deepEqual(dailyCell,campaignCell,'grid cells keep their campaign look and meaning');
  assert.equal(await evaluate(`getComputedStyle(document.getElementById('masteryLive')).display`),'none','no badge promise in the daily mode');
  assert.equal(await evaluate(`document.documentElement.scrollWidth<=innerWidth`),true,'no horizontal scroll at '+width);
  await evaluate(`document.getElementById('attemptMask').click()`);
  await until(evaluate,`window.__dailyCalls.filter(c=>c.name==='lumen_daily_begin').length===1`,'one begin on the first gesture');
  if(locale==='en'){
   const before=await evaluate('JSON.stringify(lumenDiagnostics.snapshot().state)');
   for(const mode of ['fr','en'])await evaluate("(()=>{const select=document.getElementById('gameLocaleMode');select.value="+JSON.stringify(mode)+";select.dispatchEvent(new Event('change',{bubbles:true}));})()");
   assert.equal(await evaluate('JSON.stringify(lumenDiagnostics.snapshot().state)'),before);
   assert.equal((await calls(evaluate,'lumen_daily_begin')).length,1,'language change keeps the same official run');
  }
  if(captureDir&&width!==360)fs.writeFileSync(captureDir+'/daily-compare-daily-'+width+'.png',Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
  await evaluate(solve);
  await until(evaluate,`!document.body.classList.contains('daily-mode')&&!document.getElementById('v2Competition').hidden`,'result back in Défis');
  const finish=await calls(evaluate,'lumen_daily_finish');
  assert.equal(finish.length,1);assert.equal(finish[0].args.p_status,'completed');assert.equal(finish[0].args.p_day,DAY);
  assert.deepEqual(['p_hint','p_verify','p_guided'].map(k=>typeof finish[0].args[k]),['number','number','number'],'aid counts sent for official penalties');
  assert.equal(await dailyDot(evaluate),false,'a completed daily clears its dot');
  assert.equal(await evaluate(`!!document.querySelector('[data-competition-play]')`),false,'no second official attempt');
  assert.equal(await evaluate(`!!document.querySelector('#dailyShare,#dailyWeekShare')`),false,'#1013: no Défi du jour share action');
  if(captureDir&&width!==360)fs.writeFileSync(captureDir+'/daily-compare-result-'+width+'.png',Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
  assert.equal((await evaluate('window.__allRpc')).includes('lumen_track_event'),false,'daily measurement never enables disabled collection');
  results.push({kind:'official',width,height,locale});
 }

 // Resume on another device: the clock restarts from the server elapsed time.
 await open({send,evaluate},url,{signedIn:true,run:{status:'started',operation_id:'daily-elsewhere',started_at:new Date(Date.now()-300000).toISOString()},beginResume:true});
 await until(evaluate,`document.body.classList.contains('daily-mode')&&document.getElementById('dailyIntro').hidden&&!!document.querySelector('#board .cell')`,'resumed board');
 await acknowledgeLearningMilestones(evaluate);
 await evaluate(`document.getElementById('attemptMask')?.click()`);await sleep(300);
 assert((await clockSeconds(evaluate))>=295,'no blank clock on another device');
 await evaluate(solve);
 await until(evaluate,`(window.__dailyCalls||[]).some(c=>c.name==='lumen_daily_finish')`,'resume finish');
 assert.equal((await calls(evaluate,'lumen_daily_finish'))[0].args.p_operation_id,'daily-elsewhere','finish the same official attempt');
 results.push({kind:'resume'});

 // Board left open across midnight Paris: the server begins the NEW day. The client never
 // plays yesterday's grid against that attempt; it goes back to Défis instead.
 await open({send,evaluate},url,{signedIn:true,beginDay:'2026-11-24'});
 await until(evaluate,`document.body.classList.contains('daily-mode')&&document.getElementById('dailyIntro').hidden&&!document.getElementById('attemptMask').hidden`,'midnight board');
 await acknowledgeLearningMilestones(evaluate);
 await evaluate(`document.getElementById('attemptMask').click()`);
 await until(evaluate,`!document.body.classList.contains('daily-mode')`,'yesterday’s grid is left');
 assert.equal((await calls(evaluate,'lumen_daily_finish')).length,0,'nothing is finished against the new day');
 results.push({kind:'midnight-begin'});

 results.push(await verifyDailyFirstTouch({send,evaluate},url));

 // Already played: the result is shown in Défis; no second official attempt.
 await open({send,evaluate},url,{signedIn:true,run:{status:'completed',operation_id:'done',score:150,seconds:150}});
 await until(evaluate,`!document.getElementById('v2Competition').hidden&&!document.body.classList.contains('daily-mode')`,'frozen result in Défis');
 assert.equal(await evaluate(`document.getElementById('dailyIntro').hidden`),true,'no second official attempt');
 assert.equal(await evaluate(`!!document.querySelector('[data-competition-play]')`),false);
 assert.equal((await calls(evaluate,'lumen_daily_begin')).length,0);
 // #1034: a device that knows today's challenge as played never shows the presentation,
 // not even for a fraction of a second.
 {const {identifier}=await send('Page.addScriptToEvaluateOnNewDocument',{source:`window.__introSeen=false;
   window.__afterStorageReset=()=>localStorage.setItem('lumenDailyDoneV1',JSON.stringify({day:${JSON.stringify(DAY)},owner:${JSON.stringify(OWNER)}}));
   setInterval(()=>{if(document.getElementById('dailyIntro')?.hidden===false)window.__introSeen=true},10);`});
  await open({send,evaluate},url,{signedIn:true,run:{status:'completed',operation_id:'done',score:150,seconds:150}});
  await send('Page.removeScriptToEvaluateOnNewDocument',{identifier});
  await until(evaluate,`!document.getElementById('v2Competition').hidden&&!document.body.classList.contains('daily-mode')`,'known result in Défis');
  assert.equal(await evaluate('window.__introSeen'),false,'a challenge known as played never shows the presentation');
  results.push({kind:'known-played-no-presentation'});}
 // (#1015) The one-shot sky hint opens Mon ciel and is consumed.
 await open({send,evaluate},url,{signedIn:true,enabled:true,done:true},{daily:false,sky:true});
 await until(evaluate,`!document.getElementById('mapModal').hidden`,'Mon ciel is open');
 assert.equal(new URL(await evaluate('location.href')).searchParams.has('sky'),false,'the one-shot sky hint is consumed');
 // Training after the official attempt: unranked, never begins an official attempt.
 await open({send,evaluate},url,{signedIn:true,run:{status:'completed',operation_id:'done',score:150,seconds:150}},{training:true});
 await until(evaluate,`/Entraînement non classé/.test(document.getElementById('dailyBannerMeta').textContent)`,'training banner');
 assert.equal(await evaluate(`document.getElementById('dailyIntro').hidden&&document.getElementById('dailyResultModal').hidden`),true);
 assert.equal((await calls(evaluate,'lumen_daily_begin')).length,0,'training never begins an official attempt');
 results.push({kind:'training-after-official'});

 // Intermittent connection: the result is kept and sent later, never lost or doubled.
 await open({send,evaluate},url,{signedIn:true,finishFails:true});
 await until(evaluate,`document.body.classList.contains('daily-mode')&&document.getElementById('dailyIntro').hidden&&!document.getElementById('attemptMask').hidden`,'offline board');
 await acknowledgeLearningMilestones(evaluate);
 await evaluate(`document.getElementById('attemptMask').click()`);
 await until(evaluate,`window.__dailyCalls.filter(c=>c.name==='lumen_daily_begin').length===1`,'offline begin');
 await evaluate(solve);
 await until(evaluate,`!document.getElementById('dailyResultModal').hidden`,'pending result');
 assert.match(await evaluate(`document.getElementById('dailyResultNote').textContent`),/envoi en attente/);
 assert(await evaluate(`!!localStorage.getItem('lumenDailyPendingV1')`),'pending result kept on the device');
 await evaluate(`window.__setFinishFails(false);document.getElementById('dailyRetrySubmit').click()`);
 await until(evaluate,`!localStorage.getItem('lumenDailyPendingV1')`,'pending sent');
  // #1151: the result, once sent, is consulted in Défis on its own day (Général / Mes amis).
  await until(evaluate,`!document.getElementById('v2Competition').hidden&&document.getElementById('dailyResultModal').hidden`,'Défis after retry');
  assert.equal(await evaluate(`document.querySelector('[data-daily-day="${DAY}"]')?.getAttribute('aria-pressed')`),'true','the sent day is selected');
  assert.equal(await evaluate(`document.querySelectorAll('#v2Competition .v2-ranking-tabs.is-scope button').length`),2,'Général and Mes amis');
 results.push({kind:'offline-retry'});
 results.push({recaps:await verifyDailyRecaps({send,evaluate})});
 return results;
}

// The first touch is acknowledged at once, whatever the server takes: further taps do
// nothing more, and one failed call is retried with the same official attempt.
export async function verifyDailyFirstTouch({send,evaluate},url){
 const ready=async()=>{
  await open({send,evaluate},url,{signedIn:true});
  await until(evaluate,`document.body.classList.contains('daily-mode')&&document.getElementById('dailyIntro').hidden&&!document.getElementById('attemptMask').hidden`,'masked grid');
  await acknowledgeLearningMilestones(evaluate);
 };
 const mask=()=>evaluate(`(()=>{const m=document.getElementById('attemptMask');return {hidden:m.hidden,busy:m.getAttribute('aria-busy'),title:document.getElementById('attemptMaskTitle').textContent}})()`);
 await ready();
 assert.deepEqual(await mask(),{hidden:false,busy:'false',title:'Touchez la grille pour commencer'});
 await evaluate(`window.__beginGate=new Promise(resolve=>window.__releaseBegin=resolve);document.getElementById('attemptMask').click()`);
 assert.deepEqual(await mask(),{hidden:false,busy:'true',title:'Ouverture de la grille…'},'acknowledged in the same frame');
 await evaluate(`for(let i=0;i<4;i++)document.getElementById('attemptMask').click()`);await sleep(300);
 assert.equal((await calls(evaluate,'lumen_daily_begin')).length,1,'further taps start nothing more');
 await evaluate(`window.__beginGate=null;window.__releaseBegin()`);
 await until(evaluate,`document.getElementById('attemptMask').hidden`,'grid open without another tap');
 await ready();
 await evaluate(`window.__beginFailures=1;document.getElementById('attemptMask').click()`);
 await until(evaluate,`document.getElementById('attemptMask').hidden`,'opened after one failed call');
 const begins=await calls(evaluate,'lumen_daily_begin');
 assert.equal(begins.length,2);assert.equal(begins[0].args.p_operation_id,begins[1].args.p_operation_id,'same official attempt');
 await ready();
 await evaluate(`window.__beginFailures=2;document.getElementById('attemptMask').click()`);
 await until(evaluate,`document.getElementById('attemptMask').getAttribute('aria-busy')==='false'`,'given back to the player');
 assert.equal((await mask()).title,'Touchez la grille pour commencer');
 await evaluate(`document.getElementById('attemptMask').click()`);
 await until(evaluate,`document.getElementById('attemptMask').hidden`,'a new tap still works');
 return {kind:'first-touch',immediate:true,singleBegin:true,retried:true};
}

// #1151: Défis is the only V2 interface to consult rankings. During the week no ranking
// pop-up opens over Mon ciel; the week closure (#1124) stays, once, and its « Jouer le
// défi du jour » on an already played day consults that day in Défis without any attempt.
export async function verifyChallengesSingleInterface({send,evaluate},url){
 await send('Network.enable');await send('Network.setBlockedURLs',{urls:['*supabase*']});
 const part={participants:3,top:[{rank:1,nickname:'Ana',score:95,mine:false},{rank:2,nickname:'Moi',score:120,mine:true}],me:{rank:2,score:120}};
 const arrived=async()=>{await until(evaluate,"!!window.lumenDiagnostics?.uxArrived?.()&&document.getElementById('mapModal').hidden===false",'Mon ciel');};
 const recapRead=()=>until(evaluate,"(window.__dailyCalls||[]).some(c=>c.name==='lumen_daily_recap_peek')",'recap read');
 const results=[];
 // 1. A day (or week) board recap during the week: read once, never shown in V2.
 for(const kind of ['day','week']){
  await open({send,evaluate},url,{signedIn:true,enabled:true,recap:{kind,day:'2026-11-17',board:{final:true,general:part,friends:part}}},{daily:false,width:390,height:844});
  await arrived();await recapRead();await sleep(500);
  assert.equal(await evaluate("!!document.querySelector('.daily-recap')"),false,'no '+kind+' ranking pop-up over Mon ciel');
  assert.equal(await evaluate("document.getElementById('dailyWeekModal').hidden"),true,'no former week screen');
  await evaluate(`document.querySelector('#v2Nav [data-v2-tab="play"]').click()`);await sleep(150);
  await evaluate(`document.querySelector('#v2Nav [data-v2-tab="sky"]').click()`);await sleep(400);
  assert.equal(await evaluate("!!document.querySelector('.daily-recap')"),false,'still none when Mon ciel opens again');
  results.push({kind,shown:false});
 }
 // 2. The real week closure, once; « Jouer le défi du jour » on a played day consults it in Défis.
 const closure={kind:'week_closure',day:'2026-11-16',board:{final:true,monday:'2026-11-16',participants:3,top:part.top,me:part.me}};
 await open({send,evaluate},url,{signedIn:true,enabled:true,done:true,recap:closure},{daily:false,width:390,height:844});
 await arrived();
 await until(evaluate,"!!document.getElementById('dailyWeekClosure')",'week closure');
 const card=await evaluate(`(()=>{const r=document.getElementById('dailyWeekClosure');return {buttons:[...r.querySelectorAll('button')].map(b=>b.dataset.action),rank:/2e/.test(r.textContent),podium:r.querySelectorAll('.lumen-podium li').length>0}})()`);
 assert.deepEqual(card,{buttons:['close','play'],rank:true,podium:true},'closure: cross, podium, personal rank, one action');
 const begins=(await calls(evaluate,'lumen_daily_begin')).length;
 await evaluate("document.querySelector('#dailyWeekClosure [data-action=play]').click()");
 await until(evaluate,"!document.getElementById('v2Competition').hidden",'Défis from the closure');
 assert.equal(await evaluate(`document.querySelector('[data-daily-day="${DAY}"]')?.getAttribute('aria-pressed')`),'true','today’s board in Défis');
 assert.equal(await evaluate("document.getElementById('dailyResultModal').hidden&&!document.body.classList.contains('daily-mode')"),true,'no former result screen, no daily started');
 assert.equal((await calls(evaluate,'lumen_daily_begin')).length,begins,'consulting never begins an attempt');
 assert.equal(await evaluate("document.querySelectorAll('#v2Competition .v2-ranking-tabs.is-scope button').length"),2,'Général and Mes amis');
 await evaluate("document.querySelectorAll('#v2Competition .v2-ranking-tabs.is-scope button')[1].click()");
 assert.equal(await evaluate("document.querySelectorAll('#v2Competition .v2-ranking-tabs.is-scope button')[1].getAttribute('aria-pressed')"),'true','Mes amis selectable');
 await evaluate(`document.querySelector('#v2Nav [data-v2-tab="sky"]').click()`);await sleep(400);
 assert.equal(await evaluate("!!document.getElementById('dailyWeekClosure')"),false,'the closure shows only once');
 results.push({closureOnce:true,playConsultsDay:true});
 return results;
}

// #1194: invitation to the Android application. Only an invited account, on Android,
// outside the application, with Mon ciel open; « Continuer sur le Web » always works.
export async function verifyPlayInvitation({send,evaluate},url){
 const android='Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
 const desktop='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
 const laterKey='lumenPlayInvitationLaterV1:'+OWNER;
 // The fixture starts every page from empty storage; « prepare » runs right after.
 // The recap is read once the profile is verified: the invitation is decided by then.
 const arrive=async({invite,userAgent=android,prepare='',width=390,height=844})=>{
  await send('Emulation.setUserAgentOverride',{userAgent});
  // The links are not followed here: only what the screen does with the tap is checked.
  const {identifier}=await send('Page.addScriptToEvaluateOnNewDocument',{source:'window.__playInvite='+invite+';window.__afterStorageReset=()=>{'+prepare+'};'
   +"document.addEventListener('click',e=>{if(e.target.closest?.('#playInvitation a'))e.preventDefault()},true)"});
  await open({send,evaluate},url,{signedIn:true,enabled:true,done:true},{daily:false,width,height});
  await send('Page.removeScriptToEvaluateOnNewDocument',{identifier});
  await until(evaluate,"!!window.lumenDiagnostics?.uxArrived?.()&&document.getElementById('mapModal').hidden===false",'Mon ciel');
  await until(evaluate,"(window.__dailyCalls||[]).some(c=>c.name==='lumen_daily_recap_peek')",'verified profile');
  await sleep(500);
 };
 const invitation=()=>evaluate(`(()=>{const r=document.getElementById('playInvitation');if(!r)return null;
  const q=c=>r.querySelector('.'+c),box=q('play-invitation-stay').getBoundingClientRect();
  return {title:q('play-invitation-title').textContent,copy:q('play-invitation-copy').textContent,
   install:q('play-invitation-install').href,open:q('play-invitation-open').href,stay:q('play-invitation-stay').textContent,
   fits:box.bottom<=innerHeight&&box.top>=0&&document.documentElement.scrollWidth<=innerWidth,
   map:!document.getElementById('mapModal').hidden}})()`);
 const asked=()=>evaluate('(window.__playInviteCalls||[]).map(c=>c.p_native)');
 for(const [width,height] of [[390,844],[320,568]]){
  await arrive({invite:true,width,height});
  const shown=await invitation();
  assert.ok(shown,'an invited account on the Android Web sees the invitation at '+width);
  assert.equal(shown.title,'Ton ciel t’attend dans l’application');
  assert.match(shown.copy,/même compte/);
  assert.equal(shown.install,'https://play.google.com/store/apps/details?id=com.nopuna.lumen');
  assert.ok(shown.open.startsWith('intent://lumen.nopuna.fr/'));
  assert.ok(shown.open.includes(encodeURIComponent(shown.install)));
  assert.equal(shown.stay,'Continuer sur le Web');
  assert.equal(shown.fits&&shown.map,true,'fits the screen, over Mon ciel, at '+width);
  assert.deepEqual(await asked(),[false],'one question to the server');
  if(process.env.LUMEN_PLAY_CAPTURES)fs.writeFileSync(process.env.LUMEN_PLAY_CAPTURES+'/play-invitation-'+width+'.png',Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
  // Each of the three answers: back in Mon ciel, nothing lost, paused, not asked again.
  for(const [button,event] of width===390?[['open','open_app']]:[['install','install'],['stay','later']]){
   if(button==='stay')await arrive({invite:true,width,height});
   const progress=await evaluate('JSON.stringify(lumenDiagnostics.snapshot().progress)');
   await evaluate("document.querySelector('#playInvitation .play-invitation-"+button+"').click()");
   assert.equal(await invitation(),null,button);
   assert.equal(await evaluate("!document.getElementById('mapModal').hidden"),true,'Mon ciel is still there after '+button);
   assert.equal(await evaluate('JSON.stringify(lumenDiagnostics.snapshot().progress)'),progress,'no progress touched by '+button);
   const kept=JSON.parse(await evaluate("localStorage.getItem('"+laterKey+"')"));
   assert.ok(kept.at>0&&kept.since==='s1','the answer « '+button+' » starts the pause of this activation');
   assert.deepEqual(await evaluate('window.__playInviteEvents'),['shown',event],'#1192: the funnel is reported to the server');
   await v2Tab(evaluate,'rankings');await sleep(300);await v2Tab(evaluate,'sky');await sleep(500);
   assert.equal(await invitation(),null);
   assert.deepEqual(await asked(),[false],'once per Web session');
  }
 }
 // A new session during the pause: the server is asked, the screen stays away. This is
 // the device's own memory, for an answer the server never received.
 const keep=(owner,ago,since)=>"localStorage.setItem('lumenPlayInvitationLaterV1:"+owner+"',JSON.stringify({at:Date.now()-"+ago+",since:'"+since+"'}))";
 const day=86400000;
 await arrive({invite:true,prepare:keep(OWNER,3600000,'s1')});
 assert.equal(await invitation(),null,'paused after an answer');
 assert.deepEqual(await asked(),[false]);
 assert.equal(await evaluate('window.__playInviteEvents??null'),null,'a paused invitation is not counted as shown');
 await arrive({invite:true,prepare:keep(OWNER,3*day-60000,'s1')});
 assert.equal(await invitation(),null,'still paused just before the third day');
 // After three days, a still eligible account is invited again.
 await arrive({invite:true,prepare:keep(OWNER,3*day+60000,'s1')});
 assert.ok(await invitation(),'invited again after three days');
 // The administrator invited the account again: the earlier pause no longer counts.
 await arrive({invite:true,prepare:keep(OWNER,3600000,'s0')});
 assert.ok(await invitation(),'a new activation resets the device');
 // The pause of another account on the same device changes nothing.
 await arrive({invite:true,prepare:keep('another-account',3600000,'s1')});
 assert.ok(await invitation(),'the pause belongs to one account');
 // An account that is not invited: one question, no screen.
 await arrive({invite:false});
 assert.equal(await invitation(),null,'account B is not invited');
 assert.equal(await evaluate('window.__playInviteEvents??null'),null,'#1192: nothing is reported for an account that is not invited');
 assert.deepEqual(await asked(),[false]);
 // Desktop: never asked. Inside the application: reported as native, never invited.
 await arrive({invite:true,userAgent:desktop});
 assert.equal(await invitation(),null);
 assert.deepEqual(await asked(),[],'desktop never asks');
 await arrive({invite:true,prepare:"const media=window.matchMedia.bind(window);window.matchMedia=query=>query==='(display-mode: standalone)'?{matches:true}:media(query);"});
 assert.equal(await invitation(),null,'an existing Android PWA is not invited');
 assert.deepEqual(await asked(),[],'an existing Android PWA never asks');
 await arrive({invite:true,prepare:"Object.defineProperty(Document.prototype,'referrer',{get:()=>'android-app://com.nopuna.lumen/'});"});
 assert.equal(await invitation(),null,'no invitation inside the application');
 assert.deepEqual(await asked(),[true],'the native session is reported once');
 await send('Emulation.setUserAgentOverride',{userAgent:''});
 await evaluate("sessionStorage.removeItem('lumenAndroidAppV1')");
 return {playInvitation:['invited','three-answers','paused','expired','reactivated','isolated','not-invited','desktop','android-pwa','native']};
}

// Real application and browser; Auth/RPC fixtures are synthetic, never live data.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {connectBrowser,closeBrowser,navigateAndWait} from './cdp-client.mjs';
import {multiAccountFixture} from './fixtures/multi-account-browser.mjs';
import {canonicalQuestList} from '../src/campaign/canonical-quests.js';
const {send,evaluate,errors}=await connectBrowser();
const base=process.env.LUMEN_TEST_URL||'http://127.0.0.1:8000/';
const profile={solved:{0:1,1:1},historyBackup:{0:1,1:1},badges:{},stars:{},performances:{},noHint:{},canonicalQuestState:{},daily:{dates:{},rewards:{}},challenges:{},xp:30,shards:3,walletRevision:1,skyHistoryVersion:4};
const allQuests=canonicalQuestList(),first=allQuests[0],second=allQuests[1],later=allQuests.find(q=>q.packId!==first.packId);
const questData={friction:[{stable_quest_id:first.id,quest_ordinal:first.ordinal,started:20,completed:4,hints:20,resets:22,abandons:1,verifies:6,median_seconds:48},{stable_quest_id:second.id,quest_ordinal:second.ordinal,started:1,completed:0,hints:1,resets:1},{stable_quest_id:later.id,quest_ordinal:later.ordinal,started:5,completed:8,hints:0,resets:0}],funnel:[{label:'Application lancée',players:23},{label:'Quête 1 commencée',players:20},{label:'Tutoriel terminé',players:0}],current_players:{'u:admin':first.ordinal}};
const source=multiAccountFixture({admin:profile},'admin').replace("if(!uid())return",`window.__adminReads=window.__adminReads||[];
 if(name==='lumen_get_internal_capabilities')return {data:sessionStorage.getItem('adminDenied')?[]:[{capability:'analytics_cockpit'}]};
 if(name.startsWith('lumen_admin_')){
  window.__adminReads.push(name);
  if(name==='lumen_admin_cockpit')return sessionStorage.getItem('productUnavailable')?{error:{message:'Unavailable'}}:{data:{summary:{unique_players:0},collection:{enabled:false},service_activity:{summary:{players:5,quests:13,completions:25,first_completions:6},daily:[{activity_date:'2026-11-14',players:5}],quests:[{stable_quest_id:${JSON.stringify(first.id)},quest_ordinal:${first.ordinal},players:5,completions:25,first_completions:6}],players:[{player_key:'u:admin',completions:25,quests:13,furthest_confirmed_quest:${first.ordinal}}]},daily:[],retention:{j1:0,j3:0,j7:0},funnel:[]}};
  if(name==='lumen_admin_accounts')return {data:[{user_id:'admin',nickname:'Compte de test'},{user_id:'new',nickname:'Compte sans événements'}]};
  if(name==='lumen_admin_quest_metrics')return {data:${JSON.stringify(questData)}};
  if(name==='lumen_admin_sync_health')return sessionStorage.getItem('healthUnavailable')?{error:{message:'Unavailable'}}:{data:{affected_players:2,failures:3,stalled_players:1,blocked:1,by_reason:[{reason:'storage_quota',count:2}],by_version:[{version:'1.11.1+615',count:3}],outbox:{pending_players:1,critical_players:1,alerts:[{state:'pending',pending:2,version:'1.11.1+615',since:new Date(Date.now()-3600000).toISOString()}]},diagnostics:{timeline:[],signatures:[{code:'runtime_exception',stage:'runtime',app_version:'1.11.1+615',platform:'desktop',browser:'chromium',occurrences:5,sessions:2}]}}};
  // #708: one bounded health read (last known state per device, freshness apart).
  if(name==='lumen_admin_player_health')return {data:{players:{'u:admin':{devices:[{state:'pending',pending:2,observed_at:new Date(Date.now()-30000).toISOString()}]},'u:new':{devices:[{state:'critical',observed_at:new Date(Date.now()-30000).toISOString()}]}}}};
  if(name==='lumen_admin_feedback_inbox')return {data:{items:[],counts:{all:0,action:0,new:0,reviewed:0,answered:0,closed:0},next_before:null}};
  if(name==='lumen_admin_engagement')return sessionStorage.getItem('engagementUnavailable')?{error:{message:'Unavailable'}}:{data:{days:args?.p_days??7,traffic:{identifiers:10,human:2,qa:3,automated_test:4,undetermined:1},acquisition:[{channel:'player_share',opened:4,q1_started:2,q1_completed:1}],challenges:{created:13,senders:4,sent_to_friends:5,accepted:5,completed:5,abandoned:0,in_progress:0,guest_participations:0},daily:{flag_enabled:false,players:2,days:1,runs:2,completed:1,abandoned:0,in_progress:1},retention_by_channel:{measurable:false,reason:'no_persistent_campaign_identifier'}}};
  if(name==='lumen_admin_health_snapshot')return {data:{"availability":{"state":"healthy","sampled_at":"2026-11-21T09:25:00Z"},"active":[{"severity":"P0","signature":"purchase","affected":2,"opened_at":"2026-11-21T06:00:00Z"}],"silent":[{"severity":"P1","signature":"outbox","affected":1,"oldest_at":"2026-10-20T20:54:00Z","latest_at":"2026-10-20T20:54:00Z"}],"errors":[{"severity":"P0","kind":"purchase_missing_access","observed_at":"2026-11-21T06:00:00Z"},{"severity":"P1","kind":"performance_regression","metric":"load","version":"1.11.1+719","observed_at":"2026-11-21T02:00:00Z"}],"performance":[{"metric":"load","version":"1.11.1+719","reference":"1.11.1+718","platform":"desktop","browser":"chromium","network":"4g","p90":1800,"reference_p90":900,"samples":23,"reference_samples":25,"regression":true,"confidence":"high"}],"signup_count":5,"signups":[{"effective_at":"2026-11-21T08:00:00Z","method":"google"}],"purchase_count":1,"purchases":[{"event_at":"2026-11-21T06:00:00Z","product_id":"fixture-pack","provider":"stripe","amount":10,"currency":"EUR"}],"currencies":[{"amount":"10","currency":"EUR","count":1}],"delivery":{"accepted":1}}};
  if(name==='lumen_admin_version_health')return {data:{days:args?.p_days??7,totals:{hydrations:200,failures:10},versions:[{version:'1.11.1+719',hydrations:40,failures:8,blocked:1,players:5,devices:6,waiting_devices:1},{version:'1.11.1+718',hydrations:150,failures:2,players:20}]}};
  // #1078: synthetic screen adoption (measurement started two days before « today »).
  if(name==='lumen_admin_screen_adoption'){
   (window.__screenArgs=window.__screenArgs||[]).push(args);
   const n=args.p_days,today=new Date(Date.UTC(2026,10,28)),days=[...Array(n)].map((_,i)=>new Date(today.getTime()-(n-1-i)*864e5).toISOString().slice(0,10));
   const extra=args.p_include_internal?1:0;
   return {data:{days:n,from:days[0],today:days.at(-1),viewsStart:days.at(-2)??days[0],includeInternal:args.p_include_internal,openers:8+extra,players:6+extra,playOnly:2,
    screens:[{screen:'play',visitors:8+extra,views:60,visitorDays:14},{screen:'sky',visitors:6,views:30,visitorDays:10},{screen:'challenges',visitors:4,views:9,visitorDays:5},
     {screen:'constellation',visitors:3,views:12,visitorDays:4},{screen:'social',visitors:2,views:3,visitorDays:2},{screen:'account',visitors:1,views:1,visitorDays:1}],
    transitions:[{from:'sky',to:'constellation',views:12,visitors:3},{from:'sky',to:'play',views:9,visitors:5},{from:'play',to:'challenges',views:4,visitors:3}],
    daily:days.map((day,i)=>({day,covered:i>=n-2,current:i===n-1,openers:i>=n-2?5:null,views:i>=n-2?50:null}))}};
  }
  // #1036: synthetic notification aggregates (J+30 not reached yet, small J+7 sample).
  if(name==='lumen_admin_push_retention'){
   (window.__pushArgs=window.__pushArgs||[]).push(args);
   const extra=args.p_include_internal?1:0;
   return {data:{includeInternal:args.p_include_internal,accounts:{enabled:14+extra,disabled:3,devices:17,withDevice:13},
    dispatch:{keptDays:7,from:'2026-11-22',to:'2026-11-28',sent:40,skipped:2,failed:3,ambiguous:1,pending:0,reminded:36,participated:9},
    retention:[{n:1,eligible:12,returned:6,referenceEligible:40,referenceReturned:10},{n:7,eligible:4,returned:1,referenceEligible:11,referenceReturned:2},{n:30,eligible:0,returned:0,referenceEligible:0,referenceReturned:0}],
    cohorts:[{week:'2026-11-23',accounts:10,steps:[{n:1,eligible:8,returned:5},{n:7,eligible:0,returned:0},{n:30,eligible:0,returned:0}]},{week:'2026-11-16',accounts:4,steps:[{n:1,eligible:4,returned:1},{n:7,eligible:4,returned:1},{n:30,eligible:0,returned:0}]}]}};
  }
  // #1164: synthetic per-player table (30 blocked accounts to page through, 3 shop visitors,
  // coverage on the last two days only). Nicknames and counts only, as the server sends.
  if(name==='lumen_admin_quota_players'){
   (window.__quotaArgs=window.__quotaArgs||[]).push(args);
   const n=args.p_days,today=new Date(Date.UTC(2026,10,28)),days=[...Array(n)].map((_,i)=>new Date(today.getTime()-(n-1-i)*864e5).toISOString().slice(0,10));
   const shop=args.p_view==='shop',count=shop?(args.p_filter==='other'?1:3):30;
   const all=[...Array(count)].map((_,i)=>({position:i+1,nickname:i===2?null:(shop?'Visiteur ':'Joueur au long pseudo ')+(i+1),total:(count-i)*2,counts:days.map((_,d)=>d<n-2?null:count-i)}));
   return {data:{view:args.p_view,filter:args.p_filter,channel:args.p_channel,days:n,from:days[0],today:days.at(-1),eventsStart:days.at(-2),includeInternal:args.p_include_internal,
    columns:days.map((day,d)=>({day,covered:d>=n-2,current:d===n-1,total:d<n-2?null:all.reduce((sum,r)=>sum+r.counts[d],0)})),
    players:count,total:all.reduce((sum,r)=>sum+r.total,0),offset:args.p_offset,limit:args.p_limit,more:count>args.p_offset+args.p_limit,rows:all.slice(args.p_offset,args.p_offset+args.p_limit)}};
  }
  // #1044: synthetic aggregates for Activité & Premium (30 days, today incomplete, coverage from day 14).
  if(name==='lumen_admin_activity'||name==='lumen_admin_conversion'){
   const n=args?.p_days??30,today=new Date(Date.UTC(2026,10,28)),days=[...Array(n)].map((_,i)=>new Date(today.getTime()-(n-1-i)*864e5).toISOString().slice(0,10));
   const w=i=>Math.max(0,Math.round(4+3*Math.sin(i/3)+i/6));
   if(name==='lumen_admin_activity')return {data:{today:days.at(-1),dataStart:days[Math.max(0,n-18)],premiumLaunch:'2026-11-27T14:28:55Z',quotasOn:'2026-11-27T14:28:55Z',internalPlayers:2,priceCents:499,
    settings:{quotas_enabled:true,quota_new_daily:15,quota_replay_daily:5,quota_threshold_constellation:4,premium_enabled:true},
    daily:days.map((day,i)=>({day,players:w(i),finishers:Math.max(0,w(i)-1),started:w(i)*6,questsDistinct:w(i)*5,startedNew:w(i)*4,startedReplay:w(i)*2,completed:w(i)*5,completedNew:w(i)*3,completedReplay:w(i)*2,seconds:w(i)*5*75,timed:w(i)*5,timedPlayers:w(i),
     freePlayers:w(i),premiumPlayers:i>n-3?1:0,subjectPlayers:i>n-3?3:0,reachNew:i>n-3?1:0,reachReplay:i>n-3?1:0,newLimit:i>n-3?15:null,replayLimit:i>n-3?5:null})),
    behaviour:{playerDays:64,players:17,mean:6.2,median:4,p75:8,p90:15,p95:22,meanNew:4.1,meanReplay:2.1,meanCompleted:5.3,distribution:[{bucket:'0',count:3},{bucket:'1-5',count:30},{bucket:'6-10',count:15},{bucket:'11-15',count:9},{bucket:'16-20',count:4},{bucket:'21-30',count:2},{bucket:'31+',count:1}],
     distributionReplay:[{bucket:'0',count:20},{bucket:'1-5',count:30},{bucket:'6-10',count:9},{bucket:'11-15',count:3},{bucket:'16-20',count:1},{bucket:'21-30',count:1},{bucket:'31+',count:0}],
     phases:{free_discovery:{playerDays:40,players:15,mean:5.1,median:4,p75:7,p90:10,p95:12,meanNew:4,meanReplay:1.1},free_after_threshold:{playerDays:18,players:5,mean:9.4,median:8,p75:13,p90:16,p95:17,meanNew:6.2,meanReplay:3.2},premium:{playerDays:6,players:3,mean:14,median:12,p75:18,p90:22,p95:24,meanNew:9,meanReplay:5}}},
    time:{completed:320,timed:320,invalid:0},premium:{freePlayers:15,premiumPlayers:3,freePastThreshold:6,subject:{playerDays:6,players:4},
     observed:{playerDays:6,players:4,daysReachNew:2,daysReachReplay:1,daysReachAny:3,playersReachNew:2,playersReachReplay:1},
     beforeAfter:{before:{playerDays:58,players:16,meanStarted:6.4,meanNew:4.3,meanReplay:2.1,meanCompleted:5.4,meanMinutes:7.9},after:{playerDays:6,players:5,meanStarted:5.1,meanNew:3.2,meanReplay:1.9,meanCompleted:4.6,meanMinutes:6.3}}}}};
   return {data:{today:days.at(-1),eventsStart:days.at(-2),windowDays:args?.p_window_days??7,channel:args?.p_channel??'all',
    daily:days.map((day,i)=>({day,opens:i>n-3?4:0,visitors:i>n-3?3:0,ctas:i>n-3?2:0,checkouts:i>n-3?1:0,cancels:0,errors:0,purchases:i===n-2?1:0,blocksNew:i>n-3?2:0,blocksReplay:i>n-3?1:0,shown:i>n-3?3:0,blockedPlayers:i>n-3?2:0})),
    shop:{opens:8,visitors:5,closes:7,closeMedianSeconds:42,ctas:4,ctaPlayers:3,checkouts:2,checkoutPlayers:2,cancels:1,errors:0,purchases:1,stripeSessions:{created:1,complete:0,expired:1,open:0},
     origins:{quota_new:{opens:3,visitors:2},quota_replay:{opens:1,visitors:1},locked_adventure:{opens:4,visitors:3}},prices:[{channel:'play',priceCents:499,currency:'EUR'}]},
    limits:{blocksNew:4,blocksReplay:2,shown:6,shownNew:4,shownReplay:2,blockedPlayers:3,blockedPlayersNew:2,blockedPlayersReplay:1,blockedPlayerDays:4,shownPlayers:3},
    funnelBlocked:{active:15,blocked:3,shop:3,cta:2,checkout:2,purchase:1},funnelShop:{visitors:5,cta:3,checkout:2,purchase:1,purchasesWithoutVisit:0},
    attribution:[{origin:'quota_new',channel:'play',purchases:1}],
    retention:{blocked:{playerDays:4,players:3,j1:75,j7Eligible:0,j7:null,nextQuests:9,nextMinutes:11,prevQuests:30,sameDayQuests:17,conversion7:33.3,ageDays:12,progression:46},
     reference:{playerDays:9,players:5,j1:44.4,j7Eligible:0,j7:null,nextQuests:6,nextMinutes:8,prevQuests:21,sameDayQuests:8,conversion7:0,ageDays:10,progression:38}}}};
  }
  if(name==='lumen_admin_quota_simulation')return {data:{coverage:{userDays:21,players:6},simulation:[5,10,15,20,25,30,50].map((q,i)=>({newQuota:q,replayQuota:5,userDays:21,players:6,pctDaysReachNew:[81,67,43,43,35,29,19][i],pctDaysReachAny:[81,71,62,62,55,52,43][i],pctAttemptsBeyond:[81,71,65,59,54,49,34][i],playersNeverReaching:[0,1,2,2,3,3,4][i]}))}};
  if(name==='lumen_admin_recent_players')return {data:[{player_key:'u:admin',player_type:'authenticated',display_name:'Compte de test',sessions:1}]};
  return {data:[]};
 }
 if(!uid())return`);
async function until(expression,label){for(let i=0;i<150;i++){if(await evaluate(expression,true))return;await new Promise(r=>setTimeout(r,100))}throw Error('Timed out: '+label)}
const results=[];
try{
 await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
 await send('Network.setBlockedURLs',{urls:['*supabase.co*']});
 await send('Page.addScriptToEvaluateOnNewDocument',{source});
 for(const viewport of [{width:320,height:640,mobile:true},{width:390,height:844,mobile:true},{width:1440,height:900,mobile:false}]){
  await send('Emulation.setDeviceMetricsOverride',{...viewport,deviceScaleFactor:1});
  await navigateAndWait({send,evaluate},'Page.navigate',{url:new URL('/admin/analytics?section=players&days=30',base).href});
  await until("!document.getElementById('adminCockpit').hidden&&document.querySelector('#adminPlayers input')",'authorised direct entry');
  const state=await evaluate(`(()=>{
   const modal=document.getElementById('adminCockpit'),search=document.querySelector('#adminPlayers input');
   search.value='Compte';search.dispatchEvent(new Event('input'));
   const panels=[];
   for(const button of modal.querySelectorAll('[data-analytics-section]')){button.click();panels.push([...modal.querySelectorAll('[data-analytics-panel]')].filter(p=>!p.hidden).map(p=>p.dataset.analyticsPanel))}
   modal.querySelector('[data-analytics-section="players"]').click();
   return {title:document.getElementById('adminCockpitTitle').textContent,panels,searchRetained:search.value==='Compte',days:document.getElementById('adminCockpitDays').value,overflow:document.documentElement.scrollWidth>innerWidth,reads:window.__adminReads.length};
  })()`);
  assert.equal(state.title,'Lumen Analytics');assert.equal(state.searchRetained,true);assert.equal(state.days,'30');assert.equal(state.overflow,false);
  assert.deepEqual(state.panels,[['overview'],['players'],['activity'],['acquisition'],['journeys'],['sync'],['support']]);
  // #708 Lot C: Acquisition & engagement, with contracts and honest « Non mesurable ».
  await evaluate("document.querySelector('[data-analytics-section=acquisition]').click();document.getElementById('adminCockpit').scrollTop=0");
  await until("document.getElementById('analyticsEngagement').textContent.includes('Défis entre joueurs')",'engagement section');
  const engagement=await evaluate(`(()=>{const h=document.getElementById('analyticsEngagement'),txt=h.textContent;return {traffic:/Joueurs humains/.test(txt)&&/Tests automatisés/.test(txt),notMeasurable:txt.includes('Non mesurable.')&&txt.includes('échantillon partiel'),rate:/25 %/.test(txt),challenges:/13/.test(txt)&&/Envoyés à des amis/.test(txt),daily:/Masqué au public/.test(txt),retention:txt.includes('Rétention J+1 / J+7 par canal'),contracts:h.querySelectorAll('.analytics-contract').length,overflow:document.documentElement.scrollWidth>innerWidth,read:window.__adminReads.includes('lumen_admin_engagement')}})()`);
  assert.deepEqual(engagement,{traffic:true,notMeasurable:true,rate:true,challenges:true,daily:true,retention:true,contracts:4,overflow:false,read:true},'engagement at '+viewport.width);
  // #1078: screens opened, read once when the section is shown, aggregates only.
  await until("!!document.querySelector('#analyticsScreens [data-screens-table]')",'screens opened');
  const screensRead=()=>evaluate("window.__adminReads.filter(r=>r==='lumen_admin_screen_adoption').length");
  const screens=await evaluate(`(()=>{const h=document.getElementById('analyticsScreens'),txt=h.textContent;return {title:h.querySelector('h3').textContent,
   kpis:[...h.querySelectorAll('.admin-kpi strong')].map(e=>e.textContent),rows:[...h.querySelectorAll('[data-screens-table] tbody th')].map(e=>e.textContent),
   first:[...h.querySelectorAll('[data-screens-table] tbody tr')][1].textContent,transitions:[...h.querySelectorAll('[data-screens-transitions] tbody th')].map(e=>e.textContent),
   coverage:txt.includes('Mesure commencée le 27/11 : 2 jours couverts'),scope:txt.includes('comptes de test et administrateurs exclus'),shop:txt.includes('La boutique est mesurée à part'),
   overflow:document.documentElement.scrollWidth>innerWidth||h.scrollWidth>h.clientWidth+1}})()`);
  assert.equal(screens.title,'Écrans consultés');
  assert.deepEqual(screens.kpis,['8','6','2'],'#1078: openers, players and grids-only stay apart');
  assert.deepEqual(screens.rows,['Jouer','Mon ciel','Défis','Détail d’une constellation','Social','Mon espace']);
  assert.equal(screens.first,'Mon ciel675 %30510','#1078: visitors, share of openers, openings, per visitor, visitor-days');
  assert.deepEqual(screens.transitions,['Mon ciel → Détail d’une constellation','Mon ciel → Jouer','Jouer → Défis']);
  assert.equal(screens.coverage&&screens.scope&&screens.shop&&!screens.overflow,true,'#1078 at '+viewport.width+': '+JSON.stringify(screens));
  assert.equal(await screensRead(),1,'#1078: one read when the section is shown');
  assert.deepEqual(await evaluate("(({p_days,p_include_internal})=>({p_days,p_include_internal}))(window.__screenArgs.at(-1))"),{p_days:30,p_include_internal:false},'#1078: cockpit period, internal accounts excluded');
  await evaluate("(()=>{const b=document.querySelector('[data-screens-internal]');b.checked=true;b.dispatchEvent(new Event('change',{bubbles:true}))})()");
  await until("document.querySelector('#analyticsScreens .admin-kpi strong')?.textContent==='9'",'internal accounts on request');
  assert.equal(await screensRead(),2);
  await evaluate("(()=>{const b=document.querySelector('[data-screens-internal]');b.checked=false;b.dispatchEvent(new Event('change',{bubbles:true}))})()");
  await until("document.querySelector('#analyticsScreens .admin-kpi strong')?.textContent==='8'",'back to the default scope');
  assert.equal(await screensRead(),2,'#1078: an answer already read is reused');
  // #1036: notifications and retention, one read with the section, denominators shown,
  // « Non mesuré » where nobody is due, counts without a percentage for a small sample.
  await until("!!document.querySelector('#analyticsPush [data-push-retention]')",'notifications and retention');
  const pushRead=()=>evaluate("window.__adminReads.filter(r=>r==='lumen_admin_push_retention').length");
  const push=await evaluate(`(()=>{const h=document.getElementById('analyticsPush'),txt=h.textContent;return {title:h.querySelector('h3').textContent,
   kpis:[...h.querySelectorAll('.admin-kpi strong')].map(e=>e.textContent),sends:[...h.querySelectorAll('[data-push-sends] tbody td')].map(e=>e.textContent),
   retention:[...h.querySelectorAll('[data-push-retention] tbody tr')].map(r=>[...r.children].map(e=>e.textContent)),
   cohorts:[...h.querySelectorAll('[data-push-cohorts] tbody tr')].map(r=>[...r.children].map(e=>e.textContent)),
   participation:h.querySelector('[data-push-participation]').textContent.includes('9 sur 36 comptes-jours'),small:!!h.querySelector('[data-push-small]'),
   contract:txt.includes('ni la réception ni l’ouverture ne sont mesurées')&&txt.includes('Comparaison descriptive, sans lien de cause'),scope:txt.includes('comptes de test et administrateurs exclus'),
   overflow:document.documentElement.scrollWidth>innerWidth||h.scrollWidth>h.clientWidth+1}})()`);
  assert.equal(push.title,'Notifications et rétention');
  assert.deepEqual(push.kpis,['14','3','17','Non mesuré'],'#1036: reminder on, turned off, devices, removed devices unmeasured');
  assert.deepEqual(push.sends,['40','2','3','1','0'],'#1036: sent, not sent, failed, unknown, in progress');
  assert.deepEqual(push.retention,[['J+1','6 / 12 · 50 %','10 / 40 · 25 %'],['J+7','1 / 4','2 / 11 · 18,2 %'],['J+30','Non mesuré','Non mesuré']]);
  assert.deepEqual(push.cohorts,[['23/11','10','5 / 8','Non mesuré','Non mesuré'],['16/11','4','1 / 4','1 / 4','Non mesuré']]);
  assert.equal(push.participation&&push.small&&push.contract&&push.scope&&!push.overflow,true,'#1036 at '+viewport.width+': '+JSON.stringify(push));
  assert.equal(await pushRead(),1,'#1036: one read when the section is shown');
  assert.deepEqual(await evaluate("window.__pushArgs.at(-1)"),{p_include_internal:false},'#1036: internal accounts excluded by default');
  await evaluate("(()=>{const b=document.querySelector('[data-push-internal]');b.checked=true;b.dispatchEvent(new Event('change',{bubbles:true}))})()");
  await until("document.querySelector('#analyticsPush .admin-kpi strong')?.textContent==='15'",'internal accounts on request');
  await evaluate("(()=>{const b=document.querySelector('[data-push-internal]');b.checked=false;b.dispatchEvent(new Event('change',{bubbles:true}))})()");
  await until("document.querySelector('#analyticsPush .admin-kpi strong')?.textContent==='14'",'back to the default scope');
  assert.equal(await pushRead(),2,'#1036: an answer already read is reused');
  if(process.env.LUMEN_ANALYTICS_CAPTURES&&viewport.width!==320){
   await evaluate("document.getElementById('analyticsPush').scrollIntoView({block:'start'})");
   fs.writeFileSync(process.env.LUMEN_ANALYTICS_CAPTURES+'/analytics-notifications-'+viewport.width+'.png',Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
   await evaluate("document.querySelector('#analyticsPush [data-push-cohorts]').scrollIntoView({block:'end'})");
   fs.writeFileSync(process.env.LUMEN_ANALYTICS_CAPTURES+'/analytics-notifications-retention-'+viewport.width+'.png',Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
   await evaluate("document.getElementById('analyticsPush').scrollTop=0;document.getElementById('adminCockpit').scrollTop=0");
  }
  if(process.env.LUMEN_ANALYTICS_CAPTURES&&viewport.width!==320)fs.writeFileSync(process.env.LUMEN_ANALYTICS_CAPTURES+'/analytics-acquisition-'+viewport.width+'.png',Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
  // #1044: Activité & Premium, four sections, one grouped read, filters re-read, no overflow.
  await evaluate("document.querySelector('[data-analytics-section=activity]').click();document.getElementById('adminCockpit').scrollTop=0");
  await until("document.getElementById('analyticsActivity').textContent.includes('Conversion après blocage')",'activity section');
  const activity=await evaluate(`(()=>{const h=document.getElementById('analyticsActivity'),txt=h.textContent;return {sections:[...h.querySelectorAll('.act-section h3')].map(e=>e.textContent),
   charts:h.querySelectorAll('.act-chart').length,funnels:h.querySelectorAll('.act-funnel').length,unmeasured:h.querySelectorAll('.act-unmeasured').length>0,incomplete:txt.includes('incomplet'),
   current:txt.includes('15 (en vigueur)'),overflow:document.documentElement.scrollWidth>innerWidth||[...h.querySelectorAll('.act-section')].some(e=>e.scrollWidth>e.clientWidth+1),
   reads:['lumen_admin_activity','lumen_admin_conversion','lumen_admin_quota_simulation'].map(n=>window.__adminReads.filter(r=>r===n).length)}})()`);
  assert.deepEqual(activity.sections,['Activité','Temps de jeu et comportement','Quotas Gratuit / Premium','Conversion et fidélisation']);
  assert.equal(activity.charts>=10&&activity.funnels===2&&activity.unmeasured&&activity.current&&!activity.overflow,true,'activity at '+viewport.width+': '+JSON.stringify(activity));
  // #1044: touching or clicking a daily bar shows its date and exact value (phones have no hover).
  const readout=await evaluate(`(()=>{const chart=document.getElementById('actPlayers'),bars=[...chart.querySelectorAll('.act-bar')],bar=bars.at(-2),out=chart.querySelector('.act-readout');
   const r=bar.getBoundingClientRect();bar.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:r.left+1,clientY:r.top+1}));
   return {hidden:out.hidden,text:out.textContent,label:bar.getAttribute('aria-label'),selected:bar.classList.contains('is-selected'),others:chart.querySelectorAll('.act-bar.is-selected').length}})()`);
  assert.equal(readout.hidden,false,'#1044: the readout appears on tap');
  assert.equal(readout.text,readout.label,'#1044: date and exact value of the touched bar (same text as its accessible label)');
  assert.match(readout.text,/\d/,'#1044: an exact number is shown');
  assert.equal(readout.selected&&readout.others===1,true,'#1044: one selected bar');
  assert.deepEqual(activity.reads,[1,1,1],'one grouped read, reused when the section is shown again');
  await evaluate("document.querySelector('[data-analytics-section=players]').click();document.querySelector('[data-analytics-section=activity]').click()");
  assert.deepEqual(await evaluate("['lumen_admin_activity'].map(n=>window.__adminReads.filter(r=>r===n).length)"),[1],'cached until a filter changes');
  // #1164: blocks and shop openings per player and per day, inside the Quotas block.
  const quotaReads=()=>evaluate("window.__adminReads.filter(r=>r==='lumen_admin_quota_players').length");
  const quotaTable=()=>evaluate(`(()=>{const h=document.querySelector('#analyticsActivity [data-quota-players]'),wrap=h.querySelector('[data-quota-scroll]'),first=h.querySelector('tbody th.act-sticky'),heads=[...h.querySelectorAll('thead th')];
   if(!wrap)return {shown:h.querySelector('.act-players')?.dataset.quotaViewShown,table:false,text:h.textContent};
   const box=wrap.getBoundingClientRect(),last=heads.at(-2).getBoundingClientRect(),recent=last.right<=box.right+1&&last.left>=box.left-1,before=first.getBoundingClientRect().left;wrap.scrollLeft=-wrap.scrollWidth;const atStart=first.getBoundingClientRect().left,oldest=heads[1].getBoundingClientRect().right<=box.right+1&&heads.at(-1).getBoundingClientRect().right<=box.right+1;wrap.scrollLeft=0;
   return {shown:h.querySelector('.act-players').dataset.quotaViewShown,table:true,inQuotas:!!h.closest('.act-section')?.querySelector('h3')?.textContent.includes('Quotas'),
    rows:h.querySelectorAll('tbody tr').length,caption:h.querySelector('[data-quota-summary]').textContent,total:(()=>{const t=heads.at(-1).getBoundingClientRect();return heads.at(-1).textContent==='Total'&&t.right<=box.right+1&&t.left>=box.left})(),scrolls:wrap.scrollWidth>wrap.clientWidth,recentFirst:recent&&oldest,
    sticky:Math.abs(before-atStart)<=1&&Math.abs(before-wrap.getBoundingClientRect().left)<=1,nickname:first.textContent,anonymous:h.querySelectorAll('tbody th i').length,
    today:heads.at(-2).textContent,todayLabel:heads.at(-2).getAttribute('aria-label'),uncovered:h.querySelectorAll('tbody td.act-uncovered').length,zero:h.querySelector('tbody td.act-uncovered')?.textContent,
    footer:h.querySelector('tfoot th').textContent,pager:h.querySelector('.act-players-pages')?.textContent??null,legend:h.querySelector('.act-players-legend').textContent,
    filter:[...h.querySelectorAll('[data-quota-filter] option')].map(o=>o.textContent),pressed:[...h.querySelectorAll('[data-quota-view]')].map(b=>b.getAttribute('aria-pressed')),
    overflow:document.documentElement.scrollWidth>innerWidth}})()`);
  const blocks=await quotaTable();
  assert.equal(blocks.table&&blocks.inQuotas&&blocks.shown==='blocks',true,'#1164: the table sits in the Quotas block: '+JSON.stringify(blocks));
  assert.equal(await quotaReads(),1,'#1164: read once with the section');
  assert.equal(blocks.rows,25);assert.match(blocks.caption,/blocages · 30 joueurs/);
  assert.equal(blocks.scrolls&&blocks.recentFirst&&blocks.sticky&&blocks.total,true,'#1164: days scroll, nickname and total stay in place at '+viewport.width+': '+JSON.stringify(blocks));
  assert.match(blocks.nickname,/^1 Joueur au long pseudo 1$/);assert.equal(blocks.anonymous,1,'#1164: « Sans pseudo » row');
  assert.equal(blocks.today,'28/11*');assert.match(blocks.todayLabel,/journée en cours, incomplète/);
  assert.equal(blocks.uncovered,25*28,'#1164: days before the measurement are not zeros');assert.equal(blocks.zero,'—');
  assert.equal(blocks.footer,'Total du jour');assert.match(blocks.pager,/Joueurs 1 à 25 sur 30\. Les totaux couvrent tous les joueurs\./);
  assert.match(blocks.legend,/heure de Paris.*non mesuré.*comptes de test et administrateurs exclus/);
  assert.deepEqual(blocks.filter,['Tous','Nouvelles quêtes','Rejeux']);assert.deepEqual(blocks.pressed,['true','false']);
  assert.equal(blocks.overflow,false,'#1164: no page overflow at '+viewport.width);
  if(process.env.LUMEN_ANALYTICS_CAPTURES){
   await evaluate("document.querySelector('#analyticsActivity [data-quota-players]').scrollIntoView({block:'start'})");
   fs.writeFileSync(process.env.LUMEN_ANALYTICS_CAPTURES+'/analytics-1164-blocages-'+viewport.width+'.png',Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
  }
  await evaluate("document.querySelector('[data-quota-page=\"1\"]').click()");
  await until("document.querySelectorAll('#analyticsActivity [data-quota-players] tbody tr').length===5",'second page');
  assert.match((await quotaTable()).pager,/Joueurs 26 à 30 sur 30/);
  assert.equal(await evaluate("window.__quotaArgs.at(-1).p_offset"),25);
  await evaluate("document.querySelector('[data-quota-view=shop]').click()");
  await until("document.querySelector('#analyticsActivity .act-players')?.dataset.quotaViewShown==='shop'&&!!document.querySelector('#analyticsActivity [data-quota-scroll]')",'shop view');
  const shop=await quotaTable();
  assert.equal(shop.rows,3);assert.match(shop.caption,/ouvertures · 3 joueurs/);assert.equal(shop.pager,null,'#1164: a single page has no pager');
  assert.deepEqual(shop.filter,['Toutes les origines','Limite de nouvelles quêtes','Limite de rejeux','Aventure verrouillée','Fonction Premium','Autres / non renseignées']);
  assert.deepEqual(await evaluate("(({p_view,p_filter,p_offset,p_days,p_include_internal})=>({p_view,p_filter,p_offset,p_days,p_include_internal}))(window.__quotaArgs.at(-1))"),
   {p_view:'shop',p_filter:'all',p_offset:0,p_days:30,p_include_internal:false},'#1164: same period and internal filter, own view');
  if(process.env.LUMEN_ANALYTICS_CAPTURES)fs.writeFileSync(process.env.LUMEN_ANALYTICS_CAPTURES+'/analytics-1164-boutique-'+viewport.width+'.png',Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
  await evaluate("(()=>{const s=document.querySelector('[data-quota-filter]');s.value='other';s.dispatchEvent(new Event('change',{bubbles:true}))})()");
  await until("document.querySelectorAll('#analyticsActivity [data-quota-players] tbody tr').length===1",'origin filter');
  assert.equal(await evaluate("window.__quotaArgs.at(-1).p_filter"),'other');
  assert.equal(await quotaReads(),4,'#1164: one read per new view, filter or page');
  await evaluate("document.querySelector('[data-quota-view=blocks]').click()");
  await until("document.querySelector('#analyticsActivity .act-players')?.dataset.quotaViewShown==='blocks'&&document.querySelectorAll('#analyticsActivity [data-quota-players] tbody tr').length===25",'back to blocks');
  assert.equal(await quotaReads(),4,'#1164: an answer already read is reused, nothing is polled');
  assert.deepEqual(await evaluate("['lumen_admin_activity','lumen_admin_conversion'].map(n=>window.__adminReads.filter(r=>r===n).length)"),[1,1],'#1164: the table never re-reads the other aggregates');
  await evaluate("(()=>{const s=document.querySelector('[data-activity-filter=days]');s.value='7';s.dispatchEvent(new Event('change',{bubbles:true}))})()");
  await until("window.__adminReads.filter(r=>r==='lumen_admin_activity').length===2",'filter re-read');
  if(process.env.LUMEN_ANALYTICS_CAPTURES&&viewport.width!==320){
   await evaluate("(()=>{const s=document.querySelector('[data-activity-filter=days]');s.value='30';s.dispatchEvent(new Event('change',{bubbles:true}))})()");
   await until("window.__adminReads.filter(r=>r==='lumen_admin_activity').length===3",'back to 30 days');
   for(const [i,label] of ['activite','temps','quotas','conversion'].entries()){
    await evaluate(`document.querySelectorAll('#analyticsActivity .act-section')[${i}].scrollIntoView({block:'start'})`);
    fs.writeFileSync(process.env.LUMEN_ANALYTICS_CAPTURES+'/analytics-1044-'+label+'-'+viewport.width+'.png',Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
   }
  }
  // #708 Lot D: release comparison with exposure, in Synchronisation & incidents.
  await evaluate("document.querySelector('[data-analytics-section=sync]').click()");
  await until("document.getElementById('analyticsVersions').textContent.includes('Comparaison des versions')",'release comparison');
  assert.equal(await evaluate("(()=>{const h=document.getElementById('analyticsVersions'),txt=h.textContent;return txt.includes('5 % sur 200 hydratations')&&!!h.querySelector('.analytics-row-alert')&&txt.includes('à examiner')&&document.documentElement.scrollWidth<=innerWidth})()"),true,'release comparison at '+viewport.width);
  await evaluate("document.querySelector('[data-analytics-section=players]').click()");

  await until("document.getElementById('analyticsHealthCockpit').textContent.includes('Santé du service')",'health snapshot');
  assert.equal(await evaluate(`(()=>{
   const h=document.getElementById('analyticsHealthCockpit'),[version,severity]=h.querySelectorAll('select');
   const initial=h.textContent;
   // #1516: silent devices sit apart from the active alerts, with their last sign.
   const quiet=h.querySelector('[data-health-silent]'),silentApart=quiet?.textContent.includes('Sauvegarde cloud · Joueurs affectés : 1 · dernier signe le 20/10/2026')
     &&quiet.textContent.includes('Rien ne prouve')&&!quiet.previousElementSibling.textContent.includes('Sauvegarde cloud');
   version.value='1.11.1+718';version.dispatchEvent(new Event('change'));
   const referenceVisible=h.textContent.includes('1800 ms');
   severity.value='P0';severity.dispatchEvent(new Event('change'));
   return initial.includes('Achat sans accès')&&initial.includes('10 EUR')&&initial.includes('5 inscriptions')
     &&initial.includes('Acceptés par Brevo')&&referenceVisible&&!h.textContent.includes('1800 ms')
     &&silentApart&&!h.querySelector('[data-health-silent]')
     &&document.documentElement.scrollWidth<=innerWidth;
  })()`),true,'health controls at '+viewport.width);
  // #947/#948: the probe line states its age (stale fixture date) and rows show the server confidence.
  assert.deepEqual(await evaluate(`(()=>{const h=document.getElementById('analyticsHealthCockpit'),status=h.querySelector('[data-freshness]');
   const v=h.querySelectorAll('select');v[0].value='';v[0].dispatchEvent(new Event('change'));v[1].value='';v[1].dispatchEvent(new Event('change'));
   return {age:/il y a [0-9   ]+ min/.test(status?.textContent||''),freshness:status?.dataset.freshness,confidence:h.textContent.includes('Régression · Confiance élevée'),legacy:h.textContent.includes('Échantillon insuffisant')}})()`),
   {age:true,freshness:'fresh',confidence:true,legacy:false},'freshness and confidence at '+viewport.width);
  const analysis=await evaluate(`(()=>{
   const modal=document.getElementById('adminCockpit'),nav=value=>modal.querySelector('[data-analytics-section="'+value+'"]').click();
   nav('overview');const overview=document.getElementById('analyticsOverview');
   const historical=overview.textContent.includes('actuellement désactivée'),noUndefined=!overview.textContent.includes('undefined'),untrackedAccount=overview.textContent.includes('Compte sans événements');
   const received=[...overview.querySelectorAll('.analytics-metric strong')].slice(0,4).map(n=>n.textContent).join(',')==='5,13,25,6'&&document.getElementById('adminRetention').textContent.includes('collecte interrompue');
   [...overview.querySelectorAll('button')].find(b=>b.textContent.includes('Analyser les parcours')).click();
   const journeys=document.getElementById('analyticsJourneys'),pack=journeys.querySelector('[aria-label="Filtrer par aventure"]'),minimum=journeys.querySelector('[aria-label="Minimum de joueurs ayant commencé"]');
   pack.value=${JSON.stringify(first.packId)};pack.dispatchEvent(new Event('change'));minimum.value='5';minimum.dispatchEvent(new Event('change'));
   const filtered=journeys.querySelectorAll('tbody tr').length;
   journeys.querySelector('[aria-label="Examiner la quête ${first.ordinal}"]').click();
   const detail=journeys.querySelector('.analytics-quest-detail').textContent.includes('22 réinitialisation');
   nav('sync');const technical=document.getElementById('analyticsTechnical');
   const causes=technical.textContent.includes('Stockage saturé'),versions=technical.textContent.includes('1.11.1+615'),queue=technical.textContent.includes('2 opération(s)');
   [...technical.querySelectorAll('button')].find(b=>b.textContent==='Voir les joueurs en attente').click();
   const players=document.getElementById('adminPlayers'),pending=players.querySelector('[data-health-filter="pending"]').getAttribute('aria-pressed')==='true'&&players.querySelectorAll('tbody tr').length===1;
   players.querySelector('tbody button[aria-controls="adminTimeline"]').click();
   return {historical,noUndefined,untrackedAccount,received,filtered,detail,causes,versions,queue,pending,drilldown:document.getElementById('adminTimeline').cockpitPlayer==='u:admin',overflow:document.documentElement.scrollWidth>innerWidth};
  })()`);
  assert.deepEqual(analysis,{historical:true,noUndefined:true,untrackedAccount:true,received:true,filtered:1,detail:true,causes:true,versions:true,queue:true,pending:true,drilldown:true,overflow:false});
  if(process.env.LUMEN_DASHBOARD_SCREENSHOTS&&viewport.width===1440){
   fs.mkdirSync(process.env.LUMEN_DASHBOARD_SCREENSHOTS,{recursive:true});
   for(const section of ['overview','journeys','sync']){
    await evaluate(`document.querySelector('[data-analytics-section="${section}"]').click();document.getElementById('adminCockpit').scrollTop=0`);
    const shot=await send('Page.captureScreenshot',{format:'png'});
    fs.writeFileSync(process.env.LUMEN_DASHBOARD_SCREENSHOTS+'/'+section+'.png',Buffer.from(shot.data,'base64'));
   }
   await evaluate("document.querySelector('[data-analytics-section=players]').click()");
  }
  await evaluate("sessionStorage.setItem('productUnavailable','1');document.getElementById('adminCockpitRefresh').click()");
  await until("document.getElementById('adminCockpitStatus').textContent.includes('Indisponible : activité')",'independent technical source');
  assert.equal(await evaluate("document.getElementById('analyticsTechnical').textContent.includes('Stockage saturé')"),true);
  assert.equal(await evaluate(`document.querySelector('#analyticsJourneys [aria-label="Filtrer par aventure"]').value===${JSON.stringify(first.packId)}&&document.querySelector('#analyticsJourneys [aria-label="Minimum de joueurs ayant commencé"]').value==='5'`),true,'same-owner refresh preserves journey filters');
  await evaluate("sessionStorage.removeItem('productUnavailable');sessionStorage.setItem('healthUnavailable','1');document.getElementById('adminCockpitRefresh').click()");
  await until("document.getElementById('adminCockpitStatus').textContent.includes('santé technique')",'missing health source');
  assert.equal(await evaluate("document.getElementById('analyticsTechnical').textContent.includes('Source technique indisponible')"),true);
  await evaluate("sessionStorage.removeItem('healthUnavailable')");
  await navigateAndWait({send,evaluate},'Page.reload');
  await until("!document.getElementById('adminCockpit').hidden&&document.querySelector('[data-analytics-panel=players]')?.hidden===false",'reload keeps the selected section');
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  assert.equal(await evaluate("document.getElementById('adminCockpit').hidden&&location.pathname==='/'"),true);
  assert.equal(await evaluate("document.getElementById('adminCockpitOpen').textContent"),'📊 Ouvrir Analytics','single administration entry');
  assert.equal(await evaluate("!!document.querySelector('[data-analytics-panel=support] #qaAccountTools')&&!document.querySelector('#adminTools #qaAccountTools')"),true,'test tools moved into Analytics › Support');
  assert.equal(await evaluate("['qaAccountSwitch','qaAccountReset','qaPreviewStreakLoss'].every(id=>!!document.querySelector('[data-analytics-panel=support] #'+id))"),true,'every test tool kept with its id');
  await evaluate("document.getElementById('adminCockpitOpen').click()");
  assert.equal(await evaluate("!document.getElementById('adminCockpit').hidden&&location.pathname==='/admin/analytics'"),true,'legacy menu entry opens the same interface');
  await evaluate("sessionStorage.setItem('adminDenied','1')");
  await navigateAndWait({send,evaluate},'Page.reload');
  await until("!document.getElementById('adminAnalyticsAccess').hidden",'denied route');
  assert.equal(await evaluate("document.getElementById('adminCockpit').hidden&&(window.__adminReads||[]).length===0"),true,'non-admin cannot initiate any admin data read');
  await evaluate("sessionStorage.removeItem('adminDenied')");
  await evaluate("window.__server.session=null;window.__saveServer()");
  await navigateAndWait({send,evaluate},'Page.reload');
  await until("!document.getElementById('adminAnalyticsAccess').hidden",'guest route');
  assert.equal(await evaluate("document.getElementById('adminCockpit').hidden&&(window.__adminReads||[]).length===0"),true,'guest cannot initiate an admin data read');
  await evaluate("window.__server.session={user:{id:'admin'}};window.__saveServer()");
  results.push({viewport,...state,analysis,directEntry:true,reload:true,escape:true,legacyEntry:true,denied:true,guestDenied:true});
 }
 assert.equal(errors.length,0,JSON.stringify(errors));
 const report={results,liveRPC:false,physicalDevice:false,exceptions:errors};
 if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(report,null,2));
 console.log(JSON.stringify(report));
}finally{await closeBrowser(send)}

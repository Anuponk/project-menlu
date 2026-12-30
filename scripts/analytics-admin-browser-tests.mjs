// #1566: real application and browser; Auth/RPC fixtures are synthetic, never live data.
// The former in-game « Analytics » window is gone: an administrator reaches Cockpit
// Central (/admin/) from the game's Administration menu, keeps the test tools and
// previews there, and finds the support actions in Cockpit Central › Support. The
// former route /admin/analytics opens Cockpit Central. Nobody else gains any access.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {connectBrowser,closeBrowser,navigateAndWait} from './cdp-client.mjs';
import {multiAccountFixture} from './fixtures/multi-account-browser.mjs';
const {send,evaluate,errors}=await connectBrowser();
const base=process.env.LUMEN_TEST_URL||'http://127.0.0.1:8000/';
const profile={solved:{0:1,1:1},historyBackup:{0:1,1:1},badges:{},stars:{},performances:{},noHint:{},canonicalQuestState:{},daily:{dates:{},rewards:{}},challenges:{},xp:30,shards:3,walletRevision:1,skyHistoryVersion:4};
const source=multiAccountFixture({admin:profile,new:profile},'admin').replace("if(!uid())return",`window.__adminReads=window.__adminReads||[];
 if(name==='lumen_get_internal_capabilities')return {data:sessionStorage.getItem('adminDenied')?[]:[{capability:'analytics_cockpit'}]};
 if(name.startsWith('lumen_admin_')){
  window.__adminReads.push(name);
  if(!uid())return {data:null,error:{code:'PGRST301',message:'JWT required'},status:401};
  if(sessionStorage.getItem('adminDenied'))return {data:null,error:{code:'42501',message:'forbidden'},status:403};
  if(name==='lumen_admin_feedback_inbox')return {data:{items:[{id:7,kind:'bug',status:'new',needs_action:true,player_label:'Compte sans événements',created_at:'2026-12-29T09:00:00Z',app_version:'1.11.2+100',message:'Bloqué après la quête 2'}],counts:{all:1,action:1,new:1,reviewed:0,answered:0,closed:0},next_before:null}};
  if(name==='lumen_admin_feedback_detail')return {data:{player_key:'u:new',journal:[],capture:null,snapshot:null,messages:[]}};
  if(name==='lumen_admin_player_sessions')return {data:{analytics:[{session_id:'00000000-0000-0000-0000-000000000001',event_name:'attempt_started',quest_ordinal:2,occurred_at:'2026-12-29T08:55:00Z',app_version:'1.11.2+100'}],diagnostics:[]}};
  if(name==='lumen_admin_sync_health')return {data:{diagnostics:{timeline:[],signatures:[]}}};
  return {data:null};
 }
 if(!uid())return`);
const ignorable=/Cannot find context|Execution context was destroyed|Inspected target navigated|Failed to load resource/;
async function until(expression,label){
 for(let i=0;i<150;i++){try{if(await evaluate(expression,true))return}catch{}await new Promise(r=>setTimeout(r,100))}
 throw Error('Timed out: '+label+' at '+await evaluate('location.href').catch(()=>'?'));
}
const results=[];
try{
 await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
 await send('Network.setBlockedURLs',{urls:['*supabase.co*']});
 await send('Page.addScriptToEvaluateOnNewDocument',{source});
 for(const viewport of [{width:320,height:640,mobile:true},{width:390,height:844,mobile:true},{width:1440,height:900,mobile:false}]){
  await send('Emulation.setDeviceMetricsOverride',{...viewport,deviceScaleFactor:1});
  // 1. In the game: no « Ouvrir Analytics », Cockpit Central and the test tools in Administration.
  await navigateAndWait({send,evaluate},'Page.navigate',{url:new URL('/',base).href});
  await until("!document.getElementById('adminDesktopCockpit')?.hidden&&!document.getElementById('administrationEntry')?.hidden",'administrator menu');
  const menu=await evaluate(`(()=>{
   document.getElementById('administrationToggle').click();
   const tools=document.getElementById('adminTools'),link=document.getElementById('adminDesktopCockpit');
   return {oldButton:!!document.getElementById('adminCockpitOpen'),oldWindow:!!document.getElementById('adminCockpit')||!!document.querySelector('[data-analytics-panel],[data-analytics-navigation]'),
    oldLabel:document.body.textContent.includes('Ouvrir Analytics'),cockpit:link.getAttribute('href'),cockpitText:link.textContent.trim(),
    previews:!document.getElementById('adminPreviewTools').hidden&&['adminPreviewMastery','adminPreviewChapter'].every(id=>tools.contains(document.getElementById(id))),
    qaTools:['qaAccountTools','qaAccountSwitch','qaAccountReset','qaPreviewStreakLoss'].every(id=>tools.contains(document.getElementById(id))),
    reads:window.__adminReads.length,overflow:document.documentElement.scrollWidth>innerWidth};
  })()`);
  assert.deepEqual(menu,{oldButton:false,oldWindow:false,oldLabel:false,cockpit:'/admin/',cockpitText:'Cockpit Central',previews:true,qaTools:true,reads:0,overflow:false},'administrator menu at '+viewport.width);
  // A preview without an adventure quest says so and leaves the game as it is.
  await evaluate("document.getElementById('adminPreviewMastery').click()");
  assert.match(await evaluate("document.getElementById('adminPreviewStatus').textContent"),/Aperçu indisponible|^$/);
  // 2. The menu entry opens Cockpit Central; its Support view holds the support actions.
  await evaluate("document.getElementById('adminDesktopCockpit').click()");
  await until("location.pathname==='/admin/'&&!document.getElementById('cockpit')?.hidden",'Cockpit Central from the menu');
  assert.equal(await evaluate("document.querySelector('.rail-bottom').textContent.includes('Administration historique')"),false,'no link back to the former window');
  // 3. The former route opens Cockpit Central on the same section.
  await send('Page.navigate',{url:new URL('/admin/analytics?section=support&days=30',base).href});
  await until("location.pathname==='/admin/'&&document.getElementById('crumb')?.textContent==='Support & outils'&&!!document.querySelector('[data-support-inbox] [data-inbox-status]')",'former route opens Support');
  await until("!!document.querySelector('[data-support-inbox] details[data-feedback-id=\"7\"]')",'reports inbox');
  const support=await evaluate(`(()=>{
   const card=document.querySelector('[data-support-inbox] details[data-feedback-id="7"]');card.open=true;
   return {lookup:!!document.querySelector('[data-support-lookup] form input'),title:card.querySelector('summary strong').textContent,reads:[...window.__adminReads]};
  })()`);
  assert.equal(support.lookup,true,'dossier lookup by reference');
  assert.match(support.title,/Compte sans événements/);
  assert.equal(support.reads.includes('lumen_admin_feedback_inbox'),true);
  await until("[...document.querySelectorAll('[data-support-inbox] .admin-inbox-links button')].length===1",'report detail');
  await evaluate("document.querySelector('[data-support-inbox] .admin-inbox-links button').click()");
  await until("!!document.querySelector('[data-support-player] .admin-timeline details')&&!!document.querySelector('[data-support-player] .play-invitation-admin')",'player support tools');
  const player=await evaluate(`(()=>{const host=document.querySelector('[data-support-player]');
   return {summaries:[...host.querySelectorAll(':scope > details > summary')].map(s=>s.textContent),sessions:host.querySelectorAll('.admin-timeline details[data-session-key]').length,
    reports:[...host.querySelectorAll(':scope > button')].map(b=>b.textContent),reads:window.__adminReads.filter(n=>n==='lumen_admin_player_sessions').length,
    overflow:document.documentElement.scrollWidth>innerWidth}})()`);
  assert.equal(player.sessions,1,'the player sessions are shown');assert.equal(player.reads,1,'one sessions read');
  assert.deepEqual(player.reports,['Signalements de ce joueur']);
  assert.ok(player.summaries.includes('Dossier d’assistance')&&player.summaries.includes('Aventures débloquées'),JSON.stringify(player.summaries));
  if(!viewport.mobile)assert.equal(player.overflow,false,'no page overflow at '+viewport.width);
  // 4. A player without the capability gains nothing: no entry in the game, a refusal in Cockpit Central.
  await evaluate("sessionStorage.setItem('adminDenied','1')");
  await navigateAndWait({send,evaluate},'Page.navigate',{url:new URL('/',base).href});
  await until("document.getElementById('administrationEntry')?.hidden&&document.getElementById('adminDesktopCockpit')?.hidden",'non-admin menu');
  await new Promise(r=>setTimeout(r,400));
  assert.deepEqual(await evaluate("({tools:document.getElementById('adminTools').hidden,previews:document.getElementById('adminPreviewTools').hidden,reads:window.__adminReads?.length??0})"),{tools:true,previews:true,reads:0},'non-admin game');
  await send('Page.navigate',{url:new URL('/admin/analytics?section=support',base).href});
  await until("location.pathname==='/admin/'&&!document.getElementById('gate').hidden&&document.getElementById('gate-status').textContent.includes('ne dispose pas')",'non-admin refused');
  assert.deepEqual(await evaluate("({hidden:document.getElementById('cockpit').hidden,reads:(window.__adminReads||[]).length,inbox:!!document.querySelector('[data-support-inbox]')})"),{hidden:true,reads:0,inbox:false},'non-admin cannot initiate any admin read');
  // 5. A guest gains nothing either.
  await evaluate("sessionStorage.removeItem('adminDenied');window.__server.session=null;window.__saveServer()");
  await send('Page.navigate',{url:new URL('/admin/analytics',base).href});
  await until("location.pathname==='/admin/'&&!document.getElementById('gate').hidden&&document.getElementById('gate-status').textContent.includes('Connectez-vous')",'guest refused');
  assert.deepEqual(await evaluate("({hidden:document.getElementById('cockpit').hidden,reads:(window.__adminReads||[]).length})"),{hidden:true,reads:0},'guest cannot initiate an admin read');
  await evaluate("window.__server.session={user:{id:'admin'}};window.__saveServer()");
  results.push({viewport,menu,support:{lookup:support.lookup},player,denied:true,guestDenied:true});
 }
 const real=errors.filter(e=>!ignorable.test(JSON.stringify(e)));
 assert.equal(real.length,0,JSON.stringify(real));
 const report={results,liveRPC:false,physicalDevice:false,exceptions:real};
 if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(report,null,2));
 console.log(JSON.stringify(report));
}finally{await closeBrowser(send)}

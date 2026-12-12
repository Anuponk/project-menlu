// #749: computers and tablets use the phone layout in a centered column.
// #1165: the V2 Mon ciel overview alone uses the width (three cards a row, four on
// large screens); the constellation detail and the board keep the column.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {connectBrowser,closeBrowser,navigateAndWait,acknowledgeLearningMilestones} from './cdp-client.mjs';
import {canonicalQuestList} from '../src/campaign/canonical-quests.js';
import {skyDriver} from './v2-sky-driver.mjs';

// Static contract: one layout. Desktop-only blocks are gone; phone width conditions apply
// everywhere except landscape phones; only the #749 column block targets wide screens.
const css=fs.readFileSync('src/ui/styles.css','utf8').replace(/\r\n/g,'\n');
const preludes=[...css.matchAll(/@media\s*([^{]+)\{/g)].map(m=>m[1].replace(/\s+/g,''));
assert.deepEqual(preludes.filter(p=>/min-width:(701|1100|1101)px/.test(p)),['(min-width:701px)'],'Only the #749 column block targets wide screens');
assert.deepEqual(preludes.filter(p=>/max-width:(700|900|1100)px/.test(p)&&!p.includes('orientation:landscape')),[],'Phone rules apply at every width');
assert.match(css,/#749: computers and tablets use the phone layout in a centered column/);

const {send,evaluate,errors}=await connectBrowser();
const base=new URL(process.env.LUMEN_TEST_URL||'http://127.0.0.1:8000/');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const nav=skyDriver({evaluate,sleep});
const until=async(expr,label)=>{let last;for(let i=0;i<150;i++){try{if(await evaluate(expr))return}catch(e){last=e}await sleep(100)}throw Error('Timed out: '+label+(last?' ('+last.message+')':''))};
// A player in the first Adventure, past the tutorial, on the regular play screen.
const progress={solved:{},performances:{},canonicalQuestState:{},badges:{},stars:{},xp:120,shards:3};
for(const q of canonicalQuestList().slice(0,14)){if(q.legacyIndex!==null)progress.solved[q.legacyIndex]=1;else progress.canonicalQuestState[q.id]={solved:true,stars:1}}
const results=[];
try{
 await send('Page.enable');await send('Runtime.enable');
 const fixture=await send('Page.addScriptToEvaluateOnNewDocument',{source:`if(!sessionStorage.getItem('fixtureDone')){localStorage.clear();localStorage.setItem('lumenQaProgressV1',${JSON.stringify(JSON.stringify(progress))});for(const k of ['lumenQaTutorialSeen','lumenQaTutorialCompletedV1','lumenTutorialSeen','lumenTutorialCompletedV1'])localStorage.setItem(k,'1');localStorage.setItem('lumenSound','off');localStorage.setItem('lumenPushChoice','later');localStorage.setItem('lumenInstallLater',String(Date.now()));localStorage.setItem('lumenWelcomeDayV1',new Date().toLocaleDateString('en-CA'));sessionStorage.setItem('fixtureDone','1')}`});
 const qa=new URL(base);qa.searchParams.set('qa','new');
 let phoneBoard=0;
 for(const [width,height] of [[390,844],[720,900],[1024,768],[1280,720],[1440,900],[1920,1080]]){
  const mobile=width<=700;
  await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});
  await navigateAndWait({send,evaluate},'Page.navigate',{url:qa.href});
  await until('document.querySelectorAll("#board .cell").length>0','board '+width);
  await acknowledgeLearningMilestones(evaluate).catch(()=>{});
  await evaluate(`(()=>{for(const id of ['questGo','attemptMask'])if(!document.getElementById(id)?.hidden)document.getElementById(id)?.click();const t=document.getElementById('returnToast');if(t)t.hidden=true})()`);
  await sleep(500);
  const m=await evaluate(`(()=>{const r=s=>document.querySelector(s)?.getBoundingClientRect(),app=r('.app'),board=r('#board'),actions=r('.actions'),journey=[...document.querySelectorAll('#v2PlayHead,.journey')].find(e=>e.getClientRects().length),account=document.querySelector('.mobile-account');
   return {app:{left:app.left,right:innerWidth-app.right,width:app.width},board:{width:board.width,left:board.left,right:board.right},actionsBottom:actions.bottom,
    journeyPosition:getComputedStyle(journey).position,journeyInside:journey.getBoundingClientRect().left>=app.left-1&&journey.getBoundingClientRect().right<=app.right+1,
    account:!!account&&getComputedStyle(account).display!=='none',overflowX:document.documentElement.scrollWidth>innerWidth,height:innerHeight}})()`);
  assert.equal(m.overflowX,false,'No horizontal overflow at '+width);
  assert.equal(m.account,true,'Phone header (account button) at '+width);
  assert.notEqual(m.journeyPosition,'fixed','No side panel at '+width);assert.equal(m.journeyInside,true,'Quest banner inside the column at '+width);
  assert(m.board.left>=m.app.left-1&&m.board.right<=m.app.left+m.app.width+1,'Board inside the column at '+width);
  if(mobile)phoneBoard=m.board.width;
  else{
   assert(m.app.width<=520,'Column width at '+width+': '+m.app.width);
   assert(Math.abs(m.app.left-m.app.right)<=2,'Column centered at '+width);
   // Short screens keep the existing compaction so the actions stay visible.
   if(height>=900)assert(m.board.width>phoneBoard,'Board larger than on a phone at '+width+': '+m.board.width+' vs '+phoneBoard);
   // 1280×720 is here for Mon ciel (#1165); the board contract keeps its #749 sizes.
   else if(height>=768)assert(m.board.width>=300,'Board stays playable at '+width+'×'+height);
   assert(m.actionsBottom<=m.height,'Actions visible without scrolling at '+width+'×'+height);
  }
  // Mon ciel (#1255, 8 December 2026 · #1315): one screen on every device. The way back to
  // « Chapitres et aventures », the constellation and its quests share one centred column;
  // no card grid and no separate detail screen.
  await evaluate("document.getElementById('openSky').click()");await until('!document.getElementById("mapModal").hidden','sky '+width);await sleep(400);
  const sheet=await evaluate(`(()=>{const r=document.querySelector('#mapModal .map-sheet').getBoundingClientRect();return {width:r.width,left:r.left,right:innerWidth-r.right}})()`);
  const sky=()=>evaluate(`(()=>{const q=s=>document.querySelector(s),r=s=>q(s).getBoundingClientRect(),sc=q('#v2Sky'),
    summary=r('.v2-compact-carousel'),back=r('.v2-sky-back'),rail=r('.v2-compact-rail'),panel=r('.v2-compact-panel'),filter=r('.v2-sky-filter'),nav=r('#v2Nav');
   return {mode:sc.dataset.mode,slides:sc.querySelectorAll('.v2-compact-slide').length,shown:q('.v2-compact-slides').dataset.slides,
    old:sc.querySelectorAll('.v2-card,.v2-detail-back,.v2-detail-top').length,rows:sc.querySelectorAll('.v2-quest-row').length,
    summary:[summary.left,summary.right],back:[back.left,back.right,back.height],rail:[rail.left,rail.right],panel:[panel.left,panel.right,panel.bottom],filterRight:filter.right,nav:[nav.left,nav.right,nav.top],
    centre:(summary.left+summary.right)/2-innerWidth/2,scrollers:[...document.querySelectorAll('#mapModal *')].filter(e=>e.getClientRects().length&&/auto|scroll/.test(getComputedStyle(e).overflowY)&&e.scrollHeight>e.clientHeight+1).map(e=>e.id),
    overflowX:document.documentElement.scrollWidth>innerWidth,
    title:q('.v2-sky-back-adventure').textContent,pressed:q('.v2-sky-filter').getAttribute('aria-pressed')}})()`);
  const near=(a,b,label,slack=1.5)=>assert(Math.abs(a-b)<=slack,label+' at '+width+': '+a+' vs '+b);
  const o=await sky();
  assert.equal(o.mode,'compact');assert.equal(o.old,0,'No card grid or detail screen at '+width);
  assert.equal(o.overflowX,false,'Mon ciel: no horizontal overflow at '+width);
  assert(o.rows>=1,'The quests of the constellation are on the same screen at '+width);
  assert.equal(o.shown,'1','One constellation at a time at '+width);
  assert(o.back[2]>=44&&o.back[0]>=-1&&o.back[1]<=width+1,'The way back to the chapters is a full touch target on screen at '+width+': '+o.back);
  if(!mobile){
   // A visible scrollbar takes a few pixels on one side.
   near(o.centre,0,'Mon ciel centred',8);
   assert(o.rail[0]>=o.summary[0]-1.5&&o.rail[1]<=o.summary[1]+1.5,'The drawing and its arrows stay inside the column at '+width+': '+o.rail+' in '+o.summary);
   near(o.summary[0],o.panel[0],'Constellation and quests share the left edge');near(o.summary[1],o.panel[1],'Constellation and quests share the right edge');
   assert(o.back[0]>=o.summary[0]-1.5&&o.back[1]<=o.summary[1]+1.5,'The way back sits in the column at '+width+': '+o.back+' in '+o.summary);
   assert(o.filterRight<=o.panel[1]+1.5&&o.filterRight>=o.panel[1]-40,'Filter at the right of the quests at '+width+': '+o.filterRight+' vs '+o.panel[1]);
   assert(o.summary[1]-o.summary[0]<=740,'Readable column at '+width+': '+(o.summary[1]-o.summary[0]));
   // One scroller at most, and the quests end above the bottom bar when nothing scrolls.
   assert(o.scrollers.every(id=>id==='v2Sky'),'Single scroll area at '+width+': '+o.scrollers);
   if(!o.scrollers.length)assert(o.panel[2]<=o.nav[2]+1,'Quests above the bottom bar at '+width+'×'+height);
   // The filter and the adventure cards still work.
   await evaluate("document.querySelector('.v2-sky-filter').click()");await sleep(200);
   assert.notEqual(await evaluate("document.querySelector('.v2-sky-filter').getAttribute('aria-pressed')"),o.pressed,'Filter toggles at '+width);
   await evaluate("document.querySelector('.v2-sky-filter').click()");await sleep(200);
   // This guest fixture has the next adventure locked: its card opens it in place.
   assert.equal(await nav.stepAdventure(1,300),true,'The next adventure has a card at '+width);
   const arrow=await evaluate(`(()=>{const n=document.getElementById('adventureNotice');const out={title:document.querySelector('.v2-sky-back-adventure').textContent,notice:!!n&&!n.hidden};document.getElementById('adventureNoticeClose')?.click();return out})()`);
   // #1240: the locked adventure opens in place with its strip; the previous card returns.
   assert.equal(arrow.notice,false,'No shop dialog while browsing at '+width);
   assert.notEqual(arrow.title,o.title,'The next adventure card answers at '+width);
   assert.equal(await evaluate("document.getElementById('v2Sky').dataset.locked==='true'&&!!document.querySelector('#v2Sky .v2-premium-banner')"),true,'Locked adventure shown with its banner at '+width);
   assert.equal(await nav.stepAdventure(-1,200),true);
   assert.equal((await sky()).title,o.title,'Back from the locked adventure at '+width);
  }
  results.push({width,height,column:Math.round(m.app.width),board:Math.round(m.board.width),sky:Math.round(sheet.width),skySlides:+o.shown,skyColumn:Math.round(o.summary[1]-o.summary[0])});
 }
 await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:fixture.identifier});
 assert.deepEqual(errors,[]);
 const report={results,uncaughtErrors:errors};
 if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(report,null,2));
 console.log(JSON.stringify(report));
}finally{await closeBrowser(send)}

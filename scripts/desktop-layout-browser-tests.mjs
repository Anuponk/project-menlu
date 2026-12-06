// #749: computers and tablets use the phone layout in a centered column.
// #1165: the V2 Mon ciel overview alone uses the width (three cards a row, four on
// large screens); the constellation detail and the board keep the column.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {connectBrowser,closeBrowser,navigateAndWait,acknowledgeLearningMilestones} from './cdp-client.mjs';
import {canonicalQuestList} from '../src/campaign/canonical-quests.js';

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
  // Mon ciel: the overview uses the width (#1165), its detail stays in the column.
  await evaluate("document.getElementById('openSky').click()");await until('!document.getElementById("mapModal").hidden','sky '+width);await sleep(400);
  const sheet=await evaluate(`(()=>{const r=document.querySelector('#mapModal .map-sheet').getBoundingClientRect();return {width:r.width,left:r.left,right:innerWidth-r.right}})()`);
  const sky=()=>evaluate(`(()=>{const q=s=>document.querySelector(s),r=s=>q(s).getBoundingClientRect(),sc=q('#v2Sky'),cards=[...sc.querySelectorAll('.v2-card')],first=cards[0].getBoundingClientRect(),last=cards.at(-1).getBoundingClientRect(),
    summary=r('.v2-sky-summary'),filter=r('.v2-sky-filter'),grid=r('.v2-sky-grid'),nav=r('#v2Nav'),box=sc.getBoundingClientRect();
   return {mode:sc.dataset.mode,perRow:cards.filter(c=>Math.abs(c.getBoundingClientRect().top-first.top)<1).length,card:first.width,
    summary:[summary.left,summary.right],filterRight:filter.right,grid:[grid.left,grid.right],nav:[nav.left,nav.right,nav.top],
    centre:(summary.left+summary.right)/2-innerWidth/2,scrollers:[...document.querySelectorAll('#mapModal *')].filter(e=>e.getClientRects().length&&/auto|scroll/.test(getComputedStyle(e).overflowY)&&e.scrollHeight>e.clientHeight+1).map(e=>e.id),
    scrollTop:sc.scrollTop,end:sc.scrollTop+sc.clientHeight>=sc.scrollHeight-1,last:[last.top,last.bottom],view:[box.top,box.bottom],
    focused:document.activeElement===cards.at(-1),overflowX:document.documentElement.scrollWidth>innerWidth,
    title:q('.v2-sky-adventure').textContent,pressed:q('.v2-sky-filter').getAttribute('aria-pressed')}})()`);
  const near=(a,b,label,slack=1.5)=>assert(Math.abs(a-b)<=slack,label+' at '+width+': '+a+' vs '+b);
  const o=await sky();
  assert.equal(o.mode,'overview');assert.equal(o.overflowX,false,'Mon ciel: no horizontal overflow at '+width);
  if(mobile)assert.equal(o.perRow,2,'Phone overview keeps two cards a row');
  else{
   near(o.centre,0,'Mon ciel centred');
   near(o.summary[0],o.grid[0],'Banner and cards share the left edge');near(o.summary[1],o.grid[1],'Banner and cards share the right edge');
   near(o.filterRight,o.grid[1],'Filter and cards share the right edge');
   // A window too narrow for three cards keeps the 520 px column.
   if(width<750){assert.equal(o.perRow,2,'Narrow window keeps two cards at '+width);near(o.summary[1]-o.summary[0],520,'Narrow window keeps the column')}
   else{
    assert.equal(o.perRow,width>=1800?4:3,'Cards a row at '+width+': '+o.perRow);
    assert(o.card>=230&&o.card<=280,'Readable card width at '+width+': '+o.card);
    // Up to 1440 px the content has the width of the bottom bar.
    if(width>=1280&&width<=1440){near(o.summary[0],o.nav[0],'Aligned with the bottom bar (left)',4);near(o.summary[1],o.nav[1],'Aligned with the bottom bar (right)',4)}
   }
   // One scroller only; the wheel reaches the last card above the bottom bar.
   assert(o.scrollers.every(id=>id==='v2Sky'),'Single scroll area at '+width+': '+o.scrollers);
   await send('Input.dispatchMouseEvent',{type:'mouseWheel',x:60,y:Math.round(height/2),deltaX:0,deltaY:5000});await sleep(350);
   const wheel=await sky();
   assert.equal(wheel.end,true,'The wheel scrolls to the end, even beside the column, at '+width+'×'+height);
   assert(wheel.last[1]<=wheel.view[1]+1&&wheel.last[1]<=wheel.nav[2],'Last card above the bottom bar after the wheel at '+width+'×'+height);
   // Keyboard: focusing the last card brings it fully into view.
   await evaluate("document.getElementById('v2Sky').scrollTop=0");
   await evaluate("[...document.querySelectorAll('#v2Sky .v2-card')].at(-1).focus()");await sleep(250);
   const key=await sky();
   assert.equal(key.focused,true,'Last card takes the focus at '+width);
   assert(key.last[0]>=key.view[0]-1&&key.last[1]<=key.view[1]+1&&key.last[1]<=key.nav[2],'Focused last card fully visible at '+width+'×'+height+': '+key.last+' in '+key.view);
   // Filter and the header's explorer (#1255: no adventure arrows) still work.
   await evaluate("document.querySelector('.v2-sky-filter').click()");await sleep(200);
   assert.notEqual((await sky()).pressed,o.pressed,'Filter toggles at '+width);
   await evaluate("document.querySelector('.v2-sky-filter').click()");await sleep(200);
   assert.equal(await evaluate("document.querySelectorAll('#v2Sky [data-v2-step]').length"),0,'No adventure arrows at '+width);
   await evaluate("document.querySelector('#v2Sky .v2-sky-explore').click()");await sleep(200);
   const explorer=await evaluate(`(()=>{const e=document.getElementById('v2SkyExplorer'),r=e?.getBoundingClientRect();return {open:!!e,inside:!!r&&r.left>=0&&r.right<=innerWidth,overflow:document.documentElement.scrollWidth>innerWidth}})()`);
   assert.deepEqual(explorer,{open:true,inside:true,overflow:false},'Explorer inside the column at '+width);
   // This guest fixture has the next adventure locked: it opens in place, never the shop.
   await evaluate("document.querySelectorAll('#v2Sky .v2-explorer-go')[1].click()");await sleep(300);
   const arrow=await evaluate(`(()=>{const n=document.getElementById('adventureNotice');const out={title:document.querySelector('.v2-sky-adventure').textContent,notice:!!n&&!n.hidden};document.getElementById('adventureNoticeClose')?.click();return out})()`);
   // #1240: the locked adventure opens in place with its strip; the explorer returns.
   assert.equal(arrow.notice,false,'No shop dialog while browsing at '+width);
   assert.notEqual(arrow.title,o.title,'The explorer reaches the next adventure at '+width);
   assert.equal(await evaluate("document.getElementById('v2Sky').dataset.locked==='true'&&!!document.querySelector('#v2Sky .v2-premium-banner')"),true,'Locked adventure shown with its banner at '+width);
   await evaluate("document.querySelector('#v2Sky .v2-sky-explore').click();document.querySelectorAll('#v2Sky .v2-explorer-go')[0].click()");
   await sleep(200);assert.equal((await sky()).title,o.title,'Overview back after the locked adventure at '+width);
   // The constellation detail keeps the #749 column.
   await evaluate("document.querySelector('#v2Sky .v2-card').click()");await until('document.getElementById("v2Sky").dataset.mode==="detail"','detail '+width);await sleep(300);
   const detail=await evaluate(`(()=>{const r=document.querySelector('#mapModal .map-sheet').getBoundingClientRect();return {width:r.width,left:r.left,right:innerWidth-r.right}})()`);
   assert(detail.width<=520,'Constellation detail width at '+width+': '+detail.width);assert(Math.abs(detail.left-detail.right)<=2,'Constellation detail centered at '+width);
  }
  results.push({width,height,column:Math.round(m.app.width),board:Math.round(m.board.width),sky:Math.round(sheet.width),skyRow:o.perRow,skyCard:Math.round(o.card)});
 }
 await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:fixture.identifier});
 assert.deepEqual(errors,[]);
 const report={results,uncaughtErrors:errors};
 if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(report,null,2));
 console.log(JSON.stringify(report));
}finally{await closeBrowser(send)}

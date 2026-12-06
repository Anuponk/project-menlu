import assert from 'node:assert/strict';
import fs from 'node:fs';
import {canonicalQuestList} from '../src/campaign/canonical-quests.js';
import {CONTENT_CONSTELLATIONS,CONTENT_PACKS} from '../src/campaign/content.js';
import {verifiedAstronomicalFigure} from '../src/ui/astronomical-catalogue.js';
import {navigateAndWait,acknowledgeLearningMilestones,openV2Constellation} from './cdp-client.mjs';

// #513/#514 on the shipped V2 Mon ciel (#1115): adventures are browsed with the ‹ ›
// arrows (the V1 adventure rail is gone), and a partly completed constellation lights
// exactly its earned source stars in the detail drawing.
export async function verifySkyIssueRegressions({send,evaluate},url){
 const quests=canonicalQuestList(),results=[];
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 await send('Network.enable');await send('Network.setBlockedURLs',{urls:['*supabase.co/*']});
 async function load(progress){
  await evaluate(`localStorage.setItem('lumenQaProgressV1',${JSON.stringify(JSON.stringify(progress))});localStorage.removeItem('lumenQaActiveAttemptV1');localStorage.removeItem('lumenActiveAttemptV1');localStorage.removeItem('lumenQualifyingStartsV1');for(const k of ['lumenQaTutorialSeen','lumenQaTutorialCompletedV1','lumenSkyTourSeen'])localStorage.setItem(k,'1')`);
  await navigateAndWait({send,evaluate},'Page.navigate',{url:String(url)});
  for(let i=0;i<100&&!(await evaluate('!!window.lumenDiagnostics?.uxArrived?.()'));i++)await sleep(50);
  await acknowledgeLearningMilestones(evaluate);
  await openSky();
 }
 const openSky=()=>evaluate(`(async()=>{const wait=ms=>new Promise(r=>setTimeout(r,ms));document.querySelector('#v2Nav [data-v2-tab="sky"]').click();await wait(80);
  const sky=document.getElementById('v2Sky');if(sky.dataset.mode==='detail'){sky.querySelector('.v2-detail-back').click();await wait(60)}})()`,true);
 const page=()=>evaluate(`document.querySelector('#v2Sky .v2-sky-page')?.textContent`);
 // #1255: no adventure arrows; the header's explorer reaches an adventure directly.
 const goTo=id=>evaluate(`(async()=>{const sky=document.getElementById('v2Sky');
  if(sky.dataset.explorer!=='true')sky.querySelector('.v2-sky-explore').click();
  const go=sky.querySelector('[data-v2-adventure="${id}"]');if(!go)return false;go.click();
  await new Promise(r=>setTimeout(r,60));return true})()`,true);
 // The carousel stops at the end of the sky (portrait): the next arrow ends disabled.
 const runToEnd=()=>evaluate(`(async()=>{const sky=document.getElementById('v2Sky');
  for(let i=0;i<60;i++){const next=sky.querySelector('[data-v2-constellation-step="1"]');if(!next||next.disabled)return !!next;next.click()}
  return false})()`,true);
 // #1175: a profile that finished everything has earned Chapter II, so its map holds both.
 const chapterOf=pack=>pack.skyId==='real-sky'?'Chapitre I':'Chapitre II';
 const completed=()=>({solved:Object.fromEntries(quests.filter(q=>q.legacyIndex!==null).map(q=>[q.legacyIndex,1])),canonicalQuestState:Object.fromEntries(quests.filter(q=>q.legacyIndex===null).map(q=>[q.id,{solved:true,badges:{}}])),xp:123,shards:7,badges:{}});
 for(const width of [320,360,390,430,1440]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:width===320?568:900,deviceScaleFactor:1,mobile:width<700});
  await send('Emulation.setTouchEmulationEnabled',{enabled:width<700,maxTouchPoints:1});
  await load(completed());
  const reopenDestination=await page();
  const before=await evaluate('JSON.stringify(lumenDiagnostics.snapshot().progress)');
  for(const pack of CONTENT_PACKS){
   assert.equal(await goTo(pack.id),true,'the explorer reaches '+pack.id);
   const chapterPacks=CONTENT_PACKS.filter(item=>item.skyId===pack.skyId);
   const view=await evaluate(`(()=>{const head=document.querySelector('#v2Sky .v2-sky-adventure'),r=head.getBoundingClientRect(),range=document.createRange();range.selectNodeContents(head);const text=range.getBoundingClientRect();
    return {page:document.querySelector('#v2Sky .v2-sky-page').textContent,chapter:document.querySelector('#v2Sky .v2-sky-chapter').textContent,inside:text.left>=-1&&text.right<=innerWidth+1,overflow:document.documentElement.scrollWidth-innerWidth,focused:document.activeElement?.matches('.v2-sky-explore'),notice:document.getElementById('adventureNotice').hidden}})()`);
   assert.equal(view.page,'Aventure '+(chapterPacks.indexOf(pack)+1)+' / '+chapterPacks.length);
   assert(view.chapter.startsWith(chapterOf(pack)+' ·'),'the chapter stays at the top: '+view.chapter);
   assert.equal(view.notice,true,pack.id+' is browsable for a completed profile');
   assert(view.inside,'Complete adventure title: '+JSON.stringify({width,...view}));
   assert(view.overflow<=1,'No horizontal page overflow');
   assert.equal(view.focused,true,'Direct access keeps keyboard focus on the header');
   results.push({width,id:pack.id,view});
  }
  if(width<700){
   assert.equal(await runToEnd(),true,'› stops at the end of the sky');
   assert.equal(await page(),'Aventure '+CONTENT_PACKS.filter(item=>item.skyId===CONTENT_PACKS.at(-1).skyId).length+' / '+CONTENT_PACKS.filter(item=>item.skyId===CONTENT_PACKS.at(-1).skyId).length,'no wrap to the first adventure');
  }
  assert.equal(await evaluate('JSON.stringify(lumenDiagnostics.snapshot().progress)'),before,'Adventure browsing never mutates progress');
  // D2/D10/D14: Mon ciel keeps the browsed adventure between tabs; a new start returns
  // to the active quest's adventure.
  await evaluate(`document.querySelector('#v2Nav [data-v2-tab="play"]').click()`);await openSky();
  const lastChapter=CONTENT_PACKS.filter(item=>item.skyId===CONTENT_PACKS.at(-1).skyId).length;
  assert.equal(await page(),'Aventure '+lastChapter+' / '+lastChapter,'Mon ciel keeps the browsed adventure between tabs');
  await navigateAndWait({send,evaluate},'Page.reload',{ignoreCache:true});
  for(let i=0;i<100&&!(await evaluate('!!window.lumenDiagnostics?.uxArrived?.()'));i++)await sleep(50);
  await openSky();
  assert.equal(await page(),reopenDestination,'A new start returns to the active quest destination');
  if(width===390){const shot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync('docs/validation/issue514-tabs-390.png',Buffer.from(shot.data,'base64'));}
 }
 // Partial Antlia was the reported defect. Also cover empty/complete and
 // authentic small/large source figures; never fabricate astronomical points.
 const entries=['Ant','Del','Ori'].map(iau=>CONTENT_CONSTELLATIONS.find(c=>verifiedAstronomicalFigure(c)?.iau===iau));
 for(const width of [320,390,1440])for(const entry of entries){
  const group=quests.filter(q=>q.constellationId===entry.id),figure=verifiedAstronomicalFigure(entry);
  for(const earned of [...new Set([0,Math.min(7,group.length-1),group.length])]){
   const progress=completed();for(const q of group.slice(earned)){if(q.legacyIndex!==null)delete progress.solved[q.legacyIndex];else delete progress.canonicalQuestState[q.id]}
   await send('Emulation.setDeviceMetricsOverride',{width,height:width===320?568:900,deviceScaleFactor:1,mobile:width<700});
   await send('Emulation.setTouchEmulationEnabled',{enabled:width<700,maxTouchPoints:1});
   await load(progress);
   const before=await evaluate('JSON.stringify(lumenDiagnostics.snapshot().progress)');
   assert.equal(await openV2Constellation(evaluate,{constellationId:entry.id}),'detail','Missing card '+entry.id);
   const drawing=await evaluate(`(()=>{const svg=document.querySelector('#v2Sky[data-mode="detail"] svg.v2-card-figure,#v2Sky .v2-compact-panel svg.v2-detail-figure'),r=svg?.getBoundingClientRect();return {size:r&&[r.width,r.height],points:svg?.querySelectorAll('.sky-star').length,lines:svg?.querySelectorAll('.sky-line').length,lit:svg?.querySelectorAll('.sky-star.on').length,secondary:svg?.querySelectorAll('.quest-secondary-star.on').length,visible:!!svg&&!svg.closest('[hidden]')&&getComputedStyle(svg).opacity!=='0'}})()`);
   assert(drawing.visible&&Math.min(...drawing.size)>=24,'Actual drawing visible '+entry.id+' '+width);
   assert.equal(drawing.points,figure.count);assert.equal(drawing.lines,figure.edges.length);
   assert.equal(drawing.lit,figure.count>=group.length?Math.floor(earned*figure.count/group.length):Math.min(earned,figure.count));
   assert.equal(drawing.secondary,Math.max(0,earned-figure.count));
   assert.equal(await evaluate('JSON.stringify(lumenDiagnostics.snapshot().progress)'),before,'Drawing does not alter rewards');
   results.push({width,id:entry.id,earned,total:group.length,drawing});
   if(width===390&&entry.id==='iau-ant'&&earned===7){const shot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync('docs/validation/issue513-antlia-partial-390.png',Buffer.from(shot.data,'base64'));}
  }
 }
 return {providerNetworkBlocked:true,realPlayerData:false,results};
}

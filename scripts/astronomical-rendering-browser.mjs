import assert from 'node:assert/strict';
import fs from 'node:fs';
import {CONTENT_CONSTELLATIONS,CONTENT_PACKS} from '../src/campaign/content.js';
// #1266: chapters I and II carry the astronomical and imaginary figures checked here;
// chapters III to X, once published, are covered by expansion-drawings-tests.mjs.
const HISTORICAL_PACKS=CONTENT_PACKS.filter(p=>!p.id.startsWith('expansion-'));
import {canonicalQuestList} from '../src/campaign/canonical-quests.js';
import {verifiedAstronomicalFigure} from '../src/ui/astronomical-catalogue.js';
import {navigateAndWait,acknowledgeLearningMilestones,openV2Constellation} from './cdp-client.mjs';

// Actual Mon ciel UI, synthetic completed QA profile, no authenticated account.
export async function verifyAstronomicalRendering({send,evaluate},baseUrl){
 // Keep this source/render audit entirely local, including QA analytics.
 await send('Network.enable');
 await send('Network.setBlockedURLs',{urls:['*supabase.co/*']});
 const quests=canonicalQuestList();
 const progress={solved:Object.fromEntries(quests.filter(q=>q.legacyIndex!==null).map(q=>[q.legacyIndex,1])),canonicalQuestState:Object.fromEntries(quests.filter(q=>q.legacyIndex===null).map(q=>[q.id,{solved:true,badges:{}}])),xp:123,shards:7,badges:{}};
 const fixture=await send('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('lumenQaProgressV1',${JSON.stringify(JSON.stringify(progress))});localStorage.removeItem('lumenQaActiveAttemptV1');localStorage.removeItem('lumenActiveAttemptV1');localStorage.removeItem('lumenQualifyingStartsV1');for(const k of ['lumenQaTutorialSeen','lumenQaTutorialCompletedV1','lumenSkyTourSeen'])localStorage.setItem(k,'1');localStorage.setItem('lumenSound','off');`});
 await navigateAndWait({send,evaluate},'Page.navigate',{url:String(baseUrl)});
 await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:fixture.identifier});
 for(let i=0;i<100;i++){if(await evaluate(`!!window.lumenDiagnostics?.uxArrived?.()`))break;await new Promise(resolve=>setTimeout(resolve,100));}
 await acknowledgeLearningMilestones(evaluate);
 const before=await evaluate('JSON.stringify(lumenDiagnostics.snapshot().progress)');
 // #1115: the shipped V2 Mon ciel (overview cards and detail drawing share one generator).
 // Card labels are grid items: their boxes, not glyph ranges, must fit and stay apart.
 await evaluate(`(async()=>{document.querySelector('#v2Nav [data-v2-tab="sky"]').click();await new Promise(r=>setTimeout(r,80))})()`,true);
 async function inspect(selector,entry){
  const figure=verifiedAstronomicalFigure(entry),count=quests.filter(q=>q.constellationId===entry.id).length;
  const geometry=await evaluate(`(()=>{const svg=document.querySelector(${JSON.stringify(selector)});if(!svg)return null;svg.scrollIntoView({block:'center'});const box=svg.getBoundingClientRect(),matrix=svg.getScreenCTM(),clip=svg.closest('.v2-card,.v2-compact-slide,.v2-detail-hero,.constellation-card,.sky-card')||svg;const clips=[clip,svg,svg.closest('.map-sheet')].filter(Boolean).map(e=>e.getBoundingClientRect());const bounds={left:Math.max(0,...clips.map(r=>r.left)),right:Math.min(innerWidth,...clips.map(r=>r.right)),top:Math.max(0,...clips.map(r=>r.top)),bottom:Math.min(innerHeight,...clips.map(r=>r.bottom))};return {card:svg.closest('.v2-card,.v2-compact-slide')?{bounds:svg.closest('.v2-card,.v2-compact-slide').getBoundingClientRect().toJSON(),textRanges:[...svg.closest('.v2-card,.v2-compact-slide').querySelectorAll('strong,small,.v2-compact-slide > span:last-child')].map(e=>({label:e.textContent,...e.getBoundingClientRect().toJSON()})),text:svg.closest('.v2-card,.v2-compact-slide').innerText,rows:getComputedStyle(svg.closest('.v2-card,.v2-compact-slide')).gridTemplateRows,children:[...svg.closest('.v2-card,.v2-compact-slide').children].map(e=>({tag:e.tagName,text:e.textContent,height:e.getBoundingClientRect().height,font:getComputedStyle(e).fontSize,width:e.getBoundingClientRect().width,lineHeight:getComputedStyle(e).lineHeight,justify:getComputedStyle(e).justifySelf,align:getComputedStyle(e).alignSelf,weight:getComputedStyle(e).fontWeight}))}:null,visible:!!box.width&&!!box.height&&!svg.closest('[hidden]'),box:box.toJSON(),bounds,parents:[...document.querySelectorAll('#v2Sky')].map(e=>({id:e.id,box:e.getBoundingClientRect().toJSON(),scroll:e.scrollHeight-e.clientHeight,css:{flex:getComputedStyle(e).flex,minHeight:getComputedStyle(e).minHeight}})),size:[box.width,box.height],scale:[Math.hypot(matrix.a,matrix.b),Math.hypot(matrix.c,matrix.d)],points:[...svg.querySelectorAll('.sky-star')].map(e=>[Number(e.getAttribute('cx')),Number(e.getAttribute('cy'))]),lines:[...svg.querySelectorAll('.sky-line')].map(e=>['x1','y1','x2','y2'].map(a=>Number(e.getAttribute(a)))),clipped:[...svg.querySelectorAll('.sky-star,.quest-secondary-star')].some(e=>{const r=e.getBoundingClientRect();return r.left<bounds.left-1||r.right>bounds.right+1||r.top<bounds.top-1||r.bottom>bounds.bottom+1||r.top<-1||r.bottom>innerHeight+1}),crowns:svg.querySelectorAll('.quest-reward-orbit').length,rewards:svg.querySelectorAll('.quest-secondary-star').length,earned:svg.querySelectorAll('.quest-secondary-star.on').length}})()`);
  assert(geometry?.visible,entry.id+' visible SVG '+selector);
  assert(Math.min(...geometry.size)>=24,entry.id+' drawing has usable space: '+JSON.stringify(geometry));
  if(geometry.card){
   const {bounds,textRanges}=geometry.card;
   for(const r of textRanges)assert(r.left>=bounds.left+1&&r.right<=bounds.right-1&&r.top>=bounds.top+1&&r.bottom<=bounds.bottom-1,entry.id+' complete label: '+JSON.stringify(geometry.card));
   for(let i=0;i<textRanges.length;i++)for(let j=i+1;j<textRanges.length;j++){const a=textRanges[i],b=textRanges[j];assert(Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)<=1||Math.min(a.right,b.right)-Math.max(a.left,b.left)<=1,entry.id+' non-overlapping labels: '+JSON.stringify(geometry.card));}
  }
  assert.deepEqual(geometry.points,figure.pts,entry.id+' every source star in original order');
  assert.deepEqual(geometry.lines,figure.edges.map(([a,b])=>[...figure.pts[a],...figure.pts[b]]),entry.id+' every source segment');
  assert(Math.abs(geometry.scale[0]-geometry.scale[1])<.00001,entry.id+' uniform scaling');
  assert.equal(geometry.clipped,false,entry.id+' all real stars and decorative rewards inside visible bounds: '+JSON.stringify(geometry));
  assert.equal(geometry.crowns,0,entry.id+' no rejected crown');
  assert.equal(geometry.rewards,Math.max(0,count-figure.count),entry.id+' secondary lights only for the shortfall');
  assert.equal(geometry.earned,Math.max(0,count-figure.count),entry.id+' historical completed rewards visible');
  return geometry.size;
 }
 const results=[];
 for(const [width,height,mobile] of [[320,568,true],[390,844,true],[1440,900,false]]){
  await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});
  await send('Emulation.setTouchEmulationEnabled',{enabled:mobile,maxTouchPoints:1});
  await new Promise(resolve=>setTimeout(resolve,150));
  const checked=[];
  // First adventure, then one › step per adventure (all are started, hence accessible).
  await evaluate(`(async()=>{const wait=ms=>new Promise(r=>setTimeout(r,ms)),sky=document.getElementById('v2Sky');if(sky.dataset.mode==='detail'){sky.querySelector('.v2-detail-back').click();await wait(60)}
   for(let i=0;i<20;i++){const b=sky.querySelector('[data-v2-step="-1"]');if(!b||b.disabled)break;b.click();await wait(40)}})()`,true);
  for(const [index,pack] of HISTORICAL_PACKS.entries()){
   if(index)await evaluate(`(async()=>{const next=()=>document.querySelector('#v2Sky [data-v2-step="1"]').click();
    next();if(document.getElementById('v2Sky').dataset.mode==='chapter')next();
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})()`,true);
   assert.equal(await evaluate(`document.getElementById('adventureNotice').hidden`),true,pack.id+' is accessible to the completed profile');
   for(const entry of CONTENT_CONSTELLATIONS.filter(c=>c.packId===pack.id)){
    // #1255: one screen on every device, the carousel slide then the panel under it.
    const card=`#v2Sky .v2-compact-slide[data-constellation-id="${entry.id}"]`;
    assert.equal(await openV2Constellation(evaluate,{constellationId:entry.id,enter:false}),'detail');
    // On a short phone the screen sheds drawings instead of scrolling (tiers under 700 and
    // 600 px high): a drawing that is not shown there is not measured, its label is.
    const shown=selector=>evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});return !!e&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden'})()`);
    const labelled=()=>evaluate(`!!document.querySelector(${JSON.stringify(card+' strong')})?.textContent.trim()`);
    const tile=await shown(card+' svg');
    if(!tile)assert(height<600&&await labelled(),entry.id+' keeps its label where the tile drawing is left out');
    const overview=tile?await inspect(card+' svg',entry):null;
    if(entry.id==='iau-ant'&&width===390){const shot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync('docs/validation/issue508-horizons-390.png',Buffer.from(shot.data,'base64'));}
    const figure=await shown('#v2Sky .v2-compact-panel svg.v2-detail-figure');
    if(!figure)assert(height<700,entry.id+' panel drawing is only left out on a short phone');
    const detail=figure?await inspect('#v2Sky .v2-compact-panel svg.v2-detail-figure',entry):null;
    if(entry.id==='iau-ant'&&width===390){const shot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync('docs/validation/issue508-antlia-390.png',Buffer.from(shot.data,'base64'));}
    checked.push({id:entry.id,iau:verifiedAstronomicalFigure(entry).iau,overview,detail});
   }
  }
  assert.equal(checked.length,CONTENT_CONSTELLATIONS.filter(c=>!c.expansion).length);
  results.push({width,height,checked});
 }
 assert.equal(await evaluate('JSON.stringify(lumenDiagnostics.snapshot().progress)'),before,'Astronomy browsing cannot change achievements or balances');
 return {qa:true,providerNetworkBlocked:true,liveCloudWrites:false,sourcePointsPreserved:true,sourceSegmentsPreserved:true,uniformScale:true,rewardsPreserved:true,noCrowns:true,secondaryOnlyForShortfall:true,results};
}

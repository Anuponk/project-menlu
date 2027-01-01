// #736/#744/#758/#1057: the presentation, the public mini-puzzle and « Comment jouer » pages in a real browser at three viewports. Runs in the full
// quality gate and alone in the landing-only CI scope.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
import {connectBrowser,closeBrowser,navigateAndWait} from './cdp-client.mjs';
import {verifyLanding,verifyHowToPlay,verifyLearnConstellations,verifyConstellationDirectory} from './landing-browser.mjs';
import {verifyMini} from './mini-browser.mjs';
import {canonicalQuestList} from '../src/campaign/canonical-quests.js';

const url=new URL(process.env.LUMEN_TEST_URL||'http://127.0.0.1:8000/');
const {send,evaluate,errors}=await connectBrowser();
async function waitForDiscovery(page,previous=null){
 for(let i=0;i<100;i++){
  try{if(await evaluate(`document.readyState==="complete"&&location.pathname===${JSON.stringify(page)}&&performance.timeOrigin!==${JSON.stringify(previous)}`))return}
  catch(error){if(!/Cannot find context|Execution context was destroyed|Inspected target navigated/.test(error.message))throw error}
  await new Promise(resolve=>setTimeout(resolve,60));
 }
 throw Error('Discovery page did not load: '+page);
}
try{
 await send('Page.enable');await send('Runtime.enable');
 const results=[];
 for(const viewport of [{width:360,height:640,mobile:true},{width:390,height:844,mobile:true},{width:1440,height:900,mobile:false}]){
  await send('Emulation.setDeviceMetricsOverride',{...viewport,deviceScaleFactor:1});
  results.push({viewport,...await verifyLanding({send,evaluate},url),...await verifyLanding({send,evaluate},url,'en'),...await verifyLanding({send,evaluate},url,'es'),...await verifyHowToPlay({send,evaluate},url),...await verifyHowToPlay({send,evaluate},url,'es'),...await verifyHowToPlay({send,evaluate},url,'en'),...await verifyLearnConstellations({send,evaluate},url),...await verifyLearnConstellations({send,evaluate},url,'en'),...await verifyConstellationDirectory({send,evaluate},url,{slowMobile:viewport.width===360})});
  const viewportResult=results.at(-1);
  const screenshotDir=process.env.LUMEN_FACT_SCREENSHOTS;
  if(screenshotDir&&viewport.width!==360){
   fs.mkdirSync(screenshotDir,{recursive:true});
   const {data}=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
   const filename=viewport.mobile?'ci-constellations-public-mobile.png':'ci-constellations-public-desktop.png';
   fs.writeFileSync(path.join(screenshotDir,filename),Buffer.from(data,'base64'));
  }
  Object.assign(viewportResult,await verifyConstellationDirectory({send,evaluate},url,{locale:'en'}),
   await verifyConstellationDirectory({send,evaluate},url,{locale:'es'}),await verifyLearnConstellations({send,evaluate},url,'es'),
   await verifyMini({send,evaluate},url));
 }
 await send('Page.navigate',{url:new URL('/decouvrir.html',url).href});
 await waitForDiscovery('/decouvrir.html');
 await evaluate('document.querySelector(".language-switch a").click()');
 await waitForDiscovery('/discover.html');
 assert.equal(await evaluate('document.documentElement.lang'),'en');
 await evaluate('document.querySelector(".language-switch a").click()');
 await waitForDiscovery('/decouvrir.html');
 assert.equal(await evaluate('document.documentElement.lang'),'fr');
 const channels={};
 for(const page of ['/decouvrir.html','/discover.html']){
  const landing=new URL(page+'?utm_source=player_share&utm_medium=referral',url);
  await send('Page.navigate',{url:landing.href});
  await waitForDiscovery(page);
  await navigateAndWait({send,evaluate},'Runtime.evaluate',{expression:'document.querySelector("a.play").click()'});
  channels[page]=await evaluate(`(async()=>{const {readDiscoveryCampaign}=await import('/src/analytics/acquisition.js');return readDiscoveryCampaign(location,document.referrer)})()`,true);
  assert.equal(channels[page],'player_share','Same-origin CTA preserves the allowlisted campaign from '+page);
 }
 const firstQuest=canonicalQuestList().find(q=>q.id==='base-q001');
 const originalUA=await evaluate('navigator.userAgent');
 for(const [label,userAgent,destination] of [
  ['Android','Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36','android'],
  ['iPhone','Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1','web'],
  ['desktop',originalUA,'web']
 ]){
  await send('Emulation.setUserAgentOverride',{userAgent});
  await send('Emulation.setDeviceMetricsOverride',{width:label==='desktop'?1440:390,height:844,mobile:label!=='desktop',deviceScaleFactor:1});
  const previous=await evaluate('performance.timeOrigin');
  await send('Page.navigate',{url:new URL('/jeu-de-logique/',url).href});
  await waitForDiscovery('/jeu-de-logique/',previous);
  const checks=await evaluate(`(()=>{
    const cell=(r,c)=>document.querySelector('.quest-cell[data-row="'+r+'"][data-col="'+c+'"]');
    const storage=JSON.stringify([Object.keys(localStorage),Object.keys(sessionStorage)]);
    const board=document.querySelector('#quest-board');
    const boxes=()=>JSON.stringify([board,...board.querySelectorAll('.quest-cell')].map(e=>{
     const {x,y,width,height}=e.getBoundingClientRect(),origin=board.getBoundingClientRect();
     return [x-origin.x,y-origin.y,width,height]
    }));
    const emptyBoxes=boxes(),layout=[];
    const c=cell(0,0);c.click();const mark=c.dataset.value==='1';layout.push(boxes()===emptyBoxes);
    c.click();const guardian=c.dataset.value==='2';layout.push(boxes()===emptyBoxes);
    document.querySelector('#quest-undo').click();const undo=c.dataset.value==='1';layout.push(boxes()===emptyBoxes);
    document.querySelector('#quest-reset').click();layout.push(boxes()===emptyBoxes);
    document.querySelector('#quest-hint').click();const hint=!!document.querySelector('.quest-cell[data-hint="true"]');
    for(const [r,x] of ${JSON.stringify(firstQuest.sol.map((c,r)=>[r,c]))}){
     cell(r,x).click();layout.push(boxes()===emptyBoxes);
     cell(r,x).click();layout.push(boxes()===emptyBoxes)
    }
    const cta=[...document.querySelectorAll('[data-lumen-platform]')].filter(e=>!e.hidden&&e.getClientRects().length);
    return {mark,guardian,undo,hint,stableLayout:layout.every(Boolean),solved:document.querySelector('.real-quest').dataset.solved,
     count:document.querySelector('.count').textContent,channels:cta.map(e=>e.dataset.lumenPlatform),
     store:document.querySelector('[data-lumen-desktop]').getClientRects().length>0,
     aboveFold:cta[0].getBoundingClientRect().bottom<=innerHeight,
     unchanged:storage===JSON.stringify([Object.keys(localStorage),Object.keys(sessionStorage)])}
  })()`);
  assert.deepEqual(checks,{mark:true,guardian:true,undo:true,hint:true,stableLayout:true,solved:'true',count:'5 / 5',channels:[destination],store:label==='desktop',aboveFold:true,unchanged:true},label);
 }
 await send('Emulation.setUserAgentOverride',{userAgent:originalUA});
 // #1526: the same board on the English and Spanish pages: hints in their language, keyboard, touch, narrow screens.
 for(const [route,lang,hintWord,solvedWord] of [['/logic-puzzle.html','en',/territory|Guardian/,/solved/i],['/juego-de-logica.html','es',/territorio|Guardi/,/resuelt/i]]){
  for(const width of [320,412]){
   await send('Emulation.setDeviceMetricsOverride',{width,height:740,mobile:true,deviceScaleFactor:1});
   await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
   const previous=await evaluate('performance.timeOrigin');
   await send('Page.navigate',{url:new URL(route,url).href});await waitForDiscovery(route,previous);
   for(let i=0;i<60&&await evaluate(`document.querySelectorAll('.quest-cell').length!==25`);i++)await new Promise(r=>setTimeout(r,50));
   const page=await evaluate(`(()=>{const before=JSON.stringify([Object.entries(localStorage),Object.entries(sessionStorage)]);window.__stored=before;
    document.querySelector('#quest-hint').click();const hint=document.querySelector('#quest-status').textContent;
    document.querySelector('.quest-cell').focus();return {hint,lang:document.documentElement.lang,overflow:document.documentElement.scrollWidth>innerWidth,small:[...document.querySelectorAll('.quest-cell,.quest-actions button,a.primary')].filter(e=>e.getClientRects().length&&Math.min(e.offsetWidth,e.offsetHeight)<40).length}})()`);
   assert.equal(page.lang,lang);assert.match(page.hint,hintWord);assert.doesNotMatch(page.hint,/possible dans ce territoire|Commence/);
   assert.equal(page.overflow,false,route+' overflows at '+width);assert.equal(page.small,0,route+' has targets under 40 px at '+width);
   for(const key of ['ArrowRight','ArrowDown'])for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key,code:key,windowsVirtualKeyCode:key==='ArrowRight'?39:40});
   for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:type==='keyDown'?'\r':undefined});
   assert.deepEqual(await evaluate(`[document.activeElement.dataset.row,document.activeElement.dataset.col,document.activeElement.dataset.value]`),['1','1','1'],'Arrows move, Enter marks');
   await evaluate(`document.querySelector('#quest-reset').click();document.querySelector('#quest-board').scrollIntoView({block:'center',behavior:'instant'})`);
   for(const [r,c] of firstQuest.sol.map((c,r)=>[r,c]))for(let tap=0;tap<2;tap++){
    const p=await evaluate(`(()=>{const b=document.querySelector('.quest-cell[data-row="${r}"][data-col="${c}"]').getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}})()`);
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});await new Promise(r=>setTimeout(r,50));await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await new Promise(r=>setTimeout(r,80));
   }
   const grid=await evaluate(`[...document.querySelectorAll('.quest-cell')].map(e=>e.dataset.value).join('')`);
   const end=await evaluate(`({solved:document.querySelector('.real-quest').dataset.solved,status:document.querySelector('#quest-status').textContent,same:window.__stored===JSON.stringify([Object.entries(localStorage),Object.entries(sessionStorage)]),play:document.querySelector('a.primary').getAttribute('href')})`);
   assert.equal(end.solved,'true',route+' at '+width+' '+grid);assert.match(end.status,solvedWord);assert.equal(end.same,true,'The demo stores nothing');
   assert.equal(end.play,'/#lumen-app-language='+lang);
  }
 }
 await send('Emulation.setTouchEmulationEnabled',{enabled:false});
 // #1526: an isolated new arrival changes only the optional attribution pair.
 await send('Storage.clearDataForOrigin',{origin:url.origin,storageTypes:'local_storage'});
 await send('Page.addScriptToEvaluateOnNewDocument',{source:"Object.defineProperty(navigator,'webdriver',{get:()=>false})"});
 const previous=await evaluate('performance.timeOrigin');
 await send('Page.navigate',{url:new URL('/jeu-de-logique/',url).href});await waitForDiscovery('/jeu-de-logique/',previous);
 const proof=await evaluate(`(()=>{
  const key='lumenAcquisitionV1',record=()=>JSON.parse(localStorage.getItem(key)),other=()=>JSON.stringify([Object.entries(localStorage).filter(([k])=>k!==key),Object.entries(sessionStorage)]);
  const before=record()?.touch,stored=other();
  document.querySelector('.quest-cell').click();
  document.querySelector('#quest-reset').click();
  const link=document.querySelector('a.primary');link.addEventListener('click',e=>e.preventDefault(),{once:true});link.click();
  const after=record()?.touch;
  return {first:before?.logic_demo_started===false&&before?.logic_cta_clicked===false,started:after?.logic_demo_started,clicked:after?.logic_cta_clicked,unchanged:stored===other()};
 })()`);
 assert.deepEqual(proof,{first:true,started:true,clicked:true,unchanged:true});
 assert.deepEqual(errors,[]);
 const report={results,channel:channels['/decouvrir.html'],channels,uncaughtErrors:errors};
 if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(report,null,2));
 console.log(JSON.stringify(report));
}finally{await closeBrowser(send)}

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
     aboveFold:cta[0].getBoundingClientRect().bottom<=innerHeight,
     unchanged:storage===JSON.stringify([Object.keys(localStorage),Object.keys(sessionStorage)])}
  })()`);
  assert.deepEqual(checks,{mark:true,guardian:true,undo:true,hint:true,stableLayout:true,solved:'true',count:'5 / 5',channels:[destination],aboveFold:true,unchanged:true},label);
 }
 await send('Emulation.setUserAgentOverride',{userAgent:originalUA});
 assert.deepEqual(errors,[]);
 const report={results,channel:channels['/decouvrir.html'],channels,uncaughtErrors:errors};
 if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(report,null,2));
 console.log(JSON.stringify(report));
}finally{await closeBrowser(send)}

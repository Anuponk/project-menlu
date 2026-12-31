// Real service-worker and HTTP-cache upgrade, with a synthetic app and no RPC.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import {execFileSync} from 'node:child_process';
import {connectBrowser} from './cdp-client.mjs';
const oldWorker=execFileSync('git',['show','df340a64930254c6697b0f066d35873df0debdcc:sw.js'],{encoding:'utf8'});
const worker=fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8');
const activeCache=worker.match(/const CACHE="([^"]+)"/)?.[1];
assert(activeCache?.startsWith('lumen-assets-'),'Worker cache name missing');
const updates=fs.readFileSync(new URL('../src/ui/app-updates.js',import.meta.url),'utf8');
const {send,evaluate}=await connectBrowser();
let revision=1,upgrade=false,offline=false,refuseShell=false;const requests=[];
const server=http.createServer((req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 requests.push({path,revision});
 if(path==='/sw.js'){
  res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'});res.end(upgrade?worker:oldWorker);return;
 }
 if(path==='/build-info.json'){
  if(offline){req.socket.destroy();return}
  if(!upgrade){res.writeHead(404);res.end();return}
  res.writeHead(200,{'Content-Type':'application/json'});
  res.end(JSON.stringify({version:'1.11.1+'+revision,sha:String(revision).repeat(40)}));return;
 }
 if(path==='/src/ui/app-updates.js'){
  if(offline){req.socket.destroy();return}
  res.writeHead(200,{'Content-Type':'text/javascript'});res.end(updates);return;
 }
 if(path==='/src/main.js'||path==='/src/persistence/cloud-profile.js'){
  if(offline){req.socket.destroy();return}
  res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'public,max-age=3600'});
  res.end(path==='/src/main.js'?`import '/src/persistence/cloud-profile.js';
   import { setupAppUpdates } from '/src/ui/app-updates.js';
   setupAppUpdates({window, document, navigator, location, caches, console,
    appVersion:()=>document.querySelector('meta').content, canReload:()=>!window.busy});
  `:`window.codeRevision=${revision};`);return;
 }
 if(path==='/'){
  if(refuseShell){res.writeHead(503);res.end('Temporary host refusal');return}
  if(offline){req.socket.destroy();return}
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
  res.end(`<meta name="lumen-build" content="1.11.1+${revision} · ${String(revision).repeat(7)}"><script type="module" src="/src/main.js"></script>`);return;
 }
 res.writeHead(200,{'Content-Type':'application/json'});res.end('{}');
});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(expression){
 for(let i=0;i<100;i++){try{if(await evaluate(expression,true))return}catch{}await sleep(100)}
 throw Error('PWA update timed out: '+expression+'; '+JSON.stringify(await evaluate(`({html:document.querySelector('meta')?.content,module:window.codeRevision})`)));
}
const progress=JSON.stringify({solved:{0:1},shards:7}),attempt='synthetic-active-attempt',intent={operationId:'pending-reset-0',userId:'fixture',questId:'q'};
try{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 await send('Page.enable');await send('Runtime.enable');
 await send('Page.navigate',{url:origin+'/?phase=1'});
 await until('window.codeRevision===1&&!!navigator.serviceWorker.controller');
 await evaluate(`(async()=>{
  localStorage.setItem('lumenProgressV1',${JSON.stringify(progress)});
  localStorage.setItem('lumenActiveAttemptV1',${JSON.stringify(attempt)});
  const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('lumen-canonical-outbox',1);r.onupgradeneeded=()=>r.result.createObjectStore('intents');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
  await new Promise((resolve,reject)=>{const tx=db.transaction('intents','readwrite');tx.objectStore('intents').put(${JSON.stringify(intent)},'pending');tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)});db.close();
 })()`,true);
 // The old shipped worker can serve a fresh document with stale module imports.
 revision=2;await send('Page.navigate',{url:origin+'/?phase=2'});
 await until(`document.querySelector('meta')?.content.startsWith('1.11.1+2 ')&&!!window.codeRevision`);
 assert.equal(await evaluate('window.codeRevision'),1,'Reproduce the old worker/HTTP-cache mismatch');
 // Upgrade an already controlled tab, rather than merely testing a fresh install.
 const beforeWorkerUpdate=await evaluate('performance.timeOrigin');
 upgrade=true;
 try{
  await evaluate('(async()=>{const r=await navigator.serviceWorker.ready;await r.update()})()',true);
 }catch(error){
  // Activation can reload the controlled tab before CDP returns the update promise.
  if(!error.message.includes('Inspected target navigated or closed'))throw error;
 }
 await until(`performance.timeOrigin!==${beforeWorkerUpdate}&&window.codeRevision===2`);
 await until(`(async()=>{const c=await caches.open('${activeCache}');return !!(await c.match('/src/persistence/cloud-profile.js'))})()`);
 assert(requests.some(r=>r.path==='/src/persistence/cloud-profile.js'&&r.revision===2));
 assert.equal(await evaluate("document.querySelector('meta').content"),'1.11.1+2 · 2222222','Fixture must decode the exact published build label');
 // A release with an identical worker is discovered on a foreground return.
 // The same tab upgrades as soon as the app allows it, without manual reload.
 await until("performance.getEntriesByName(location.origin+'/build-info.json').length>0");
 const beforeUpdate=await evaluate('performance.timeOrigin');
 await evaluate('window.busy=true');
 revision=3;
 await evaluate("document.dispatchEvent(new Event('visibilitychange'))");
 await until("document.querySelector('meta')?.content.startsWith('1.11.1+2 ')&&window.codeRevision===2");
 for(let i=0;i<100&&!requests.some(r=>r.path==='/build-info.json'&&r.revision===3);i++)await sleep(50);
 assert(requests.some(r=>r.path==='/build-info.json'&&r.revision===3),'version checked in the retained tab');
 assert.equal(await evaluate('performance.timeOrigin'),beforeUpdate,'busy app stays on the existing page');
 await evaluate('window.busy=false');
 await until(`performance.timeOrigin!==${beforeUpdate}&&document.querySelector('meta')?.content.startsWith('1.11.1+3 ')&&window.codeRevision===3`);
 await until(`(async()=>{const c=await caches.open('${activeCache}');const r=await c.match('/src/persistence/cloud-profile.js');return r&&(await r.text()).includes('=3')})()`);
 // Warm the public query-free document too, then remove ALL network access to
 // the document/modules. A retained intent must survive this cold navigation.
 await send('Page.navigate',{url:origin+'/'});await until(`document.querySelector('meta')?.content.startsWith('1.11.1+3 ')&&window.codeRevision===3`);
 await until(`(async()=>{const c=await caches.open('${activeCache}');const r=await c.match('/');return r&&(await r.text()).includes('content="1.11.1+3 ')})()`);
 // #1577: the metadata is reachable while the hosting filter refuses the
 // document. The previous shell can still open, but must not reload in a loop.
 await until(`(async()=>{const c=await caches.open('${activeCache}');return (await c.keys()).some(r=>r.url.includes('__lumen_release_pin_'))})()`);
 const beforeRefusal=await evaluate('performance.timeOrigin');
 revision=4;refuseShell=true;
 await evaluate("document.dispatchEvent(new Event('visibilitychange'))");
 await until(`performance.timeOrigin!==${beforeRefusal}&&window.codeRevision===3`);
 const fallbackEpoch=await evaluate('performance.timeOrigin');
 await until("performance.getEntriesByName(location.origin+'/build-info.json').length>0");
 await evaluate("document.dispatchEvent(new Event('visibilitychange'))");
 await sleep(1000);
 assert.equal(await evaluate('performance.timeOrigin'),fallbackEpoch,'Temporary host refusal cannot cause a reload loop');
 refuseShell=false;
 // Advance the stored retry timestamp instead of waiting five real minutes.
 await evaluate(`(()=>{const key='lumenPublicUpdateAttemptV1';const r=JSON.parse(sessionStorage.getItem(key));r.at-=301000;sessionStorage.setItem(key,JSON.stringify(r));document.dispatchEvent(new Event('visibilitychange'))})()`);
 await until(`performance.timeOrigin!==${fallbackEpoch}&&document.querySelector('meta')?.content.startsWith('1.11.1+4 ')&&window.codeRevision===4`);
 await until(`(async()=>{const c=await caches.open('${activeCache}');const r=await c.match('/');return r&&(await r.text()).includes('content="1.11.1+4 ')})()`);
 const epoch=await evaluate('performance.timeOrigin');
 offline=true;await send('Page.reload');await until(`performance.timeOrigin!==${epoch}&&window.codeRevision===4`);
 const after=await evaluate(`(async()=>{
  const db=await new Promise(resolve=>{const r=indexedDB.open('lumen-canonical-outbox',1);r.onsuccess=()=>resolve(r.result)});
  const intent=await new Promise(resolve=>{const r=db.transaction('intents').objectStore('intents').get('pending');r.onsuccess=()=>resolve(r.result)});db.close();
  return {progress:localStorage.getItem('lumenProgressV1'),attempt:localStorage.getItem('lumenActiveAttemptV1'),intent};
 })()`,true);
 assert.deepEqual(after,{progress,attempt,intent});
 const report={realServiceWorker:true,simulatedApp:true,liveCloudWrites:false,staleImportsReproduced:true,warmUpgrade:true,backgroundRelease:true,nextRelease:true,offlineAssets:true,offlineNavigation:true,hostRefusalNoReloadLoop:true,playerStoragePreserved:true};
 if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report));
}catch(error){console.error(JSON.stringify({requests,controller:await evaluate(`navigator.serviceWorker.controller?.scriptURL`)}));throw error}
finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
process.exit(0);

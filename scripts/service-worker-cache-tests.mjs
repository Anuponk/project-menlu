import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync as importedExistsSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../sw.js',import.meta.url),'utf8');
const currentCache=source.match(/const CACHE="([^"]+)"/)?.[1];
assert(currentCache?.startsWith('lumen-assets-'));
const readyMarker='https://lumen.test'+source.match(/const OFFLINE_READY_MARKER="([^"]+)"/)[1];
function fixture(){
 const handlers={},stores=new Map(),calls=[],messages=[],lifecycle={skipWaiting:0};let network=()=>new Response('fresh',{headers:{'Cache-Control':'max-age=3600'}});
 const caches={keys:async()=>[...stores.keys()],delete:async key=>stores.delete(key),open:async key=>{
  if(!stores.has(key))stores.set(key,new Map());const values=stores.get(key);
  return {put:async(req,res)=>values.set(typeof req==='string'?new URL(req,'https://lumen.test').href:req.url,res),match:async req=>values.get(typeof req==='string'?new URL(req,'https://lumen.test').href:req.url)?.clone(),keys:async()=>[...values.keys()],delete:async req=>values.delete(typeof req==='string'?new URL(req,'https://lumen.test').href:req.url),addAll:async()=>{}};
 }};
 const self={location:{origin:'https://lumen.test'},addEventListener:(name,fn)=>handlers[name]=fn,clients:{claim:async()=>{}},skipWaiting:()=>{lifecycle.skipWaiting++}};
 vm.runInNewContext(source,{self,caches,URL,Response,Headers,fetch:async(...args)=>{calls.push(args);return network(...args)}});
 async function fetchAsset(path,{mode='cors',method='GET'}={}){
  let response;const jobs=[],request={url:new URL(path,'https://lumen.test').href,mode,method};
  handlers.fetch({request,respondWith:value=>response=value,waitUntil:job=>jobs.push(job)});
  if(!response)return null;
  const result=await response;await Promise.all(jobs);return result;
 }
 return {handlers,stores,calls,caches,messages,lifecycle,fetchAsset,setNetwork:fn=>network=fn};
}
test('modules and content bypass both HTTP/resource caches and retain explicit offline copies',async()=>{
 const f=fixture();
 for(const path of ['/src/main.js','/src/persistence/cloud-profile.js','/src/vendor/supabase-2.118.0.js','/src/vendor/qrcode-1.0.0.js','/content/catalogue/access-origins.json']){
  const response=await f.fetchAsset(path);assert.equal(await response.text(),'fresh');
  assert.equal(response.headers.get('Cache-Control'),'no-store');assert.equal(f.calls.at(-1)[1].cache,'no-store');
  assert(f.stores.get(currentCache).has('https://lumen.test'+path));
 }
 f.setNetwork(()=>{throw Error('offline')});
 assert.equal(await (await f.fetchAsset('/src/main.js')).text(),'fresh');
 await assert.rejects(f.fetchAsset('/src/not-cached.js'),/offline/);
});
// #1374 (iPhone, 20/12): the hosting filter (o2switch TigerProtect) answers 503/429/403
// before the site. Such a refusal is not a release: the cached copy starts the game. An
// error is still never cached, nothing cached keeps the refusal visible, and a missing
// file (404) is never replaced by an old copy.
test('HTTP errors never overwrite a good asset; a host refusal is answered by the cached copy',async()=>{
 const f=fixture();await f.fetchAsset('/src/main.js');
 for(const status of [403,429,500,503]){
  f.setNetwork(()=>new Response('refused',{status}));
  const response=await f.fetchAsset('/src/main.js');
  assert.equal(response.status,200,status+': the cached copy answers');assert.equal(await response.text(),'fresh');
  assert.equal(response.headers.get('Cache-Control'),'no-store');
  assert.equal((await f.fetchAsset('/src/never-cached.js')).status,status,status+': nothing cached, the refusal stays visible');
 }
 f.setNetwork(()=>new Response('missing',{status:404}));
 assert.equal((await f.fetchAsset('/src/main.js')).status,404,'a missing file is never replaced by an old copy');
 f.setNetwork(()=>{throw Error('offline')});assert.equal(await (await f.fetchAsset('/src/main.js')).text(),'fresh','no error ever overwrote the good copy');
});
test('provider APIs, private routes and non-GET requests are not intercepted or cached',async()=>{
 const f=fixture();
 for(const path of ['https://project.supabase.co/rest/v1/profile','/api/profile','/lumen-release/'])assert.equal(await f.fetchAsset(path),null);
 assert.equal(await f.fetchAsset('/src/main.js',{method:'POST'}),null);assert.equal(f.calls.length,0);assert.equal(f.stores.size,0);
});
test('an unavailable asset cache cannot hide a successful network response',async()=>{
 const f=fixture();f.caches.open=async()=>{throw Error('quota')};
 assert.equal(await (await f.fetchAsset('/src/main.js')).text(),'fresh');
});
test('public navigation bypasses HTTP cache and activation only retires old Lumen asset caches',async()=>{
 const f=fixture();await f.fetchAsset('/',{mode:'navigate'});assert.equal(f.calls[0][1].cache,'no-store');assert.equal(f.stores.size,1);
 assert(f.stores.get(currentCache).has('https://lumen.test/'));
 for(const key of ['lumen-assets-v9',currentCache,'another-feature'])f.stores.set(key,new Map());
 f.stores.get(currentCache).set('https://lumen.test/',new Response('new'));
 f.stores.get(currentCache).set(readyMarker,new Response(JSON.stringify(['/'])));
 let activation;f.handlers.activate({waitUntil:p=>activation=p});await activation;
 assert.deepEqual([...f.stores.keys()],[currentCache,'another-feature']);
});

// #1015 (recette 24/11, mode avion : ERR_FAILED sur /?daily=1): in-app view flags reuse the shell offline.
test('offline in-app views (Défi du jour, Mon ciel) reuse the cached shell, never sensitive URLs',async()=>{
 const f=fixture();await f.fetchAsset('/',{mode:'navigate'});
 const cachedBefore=f.stores.get(currentCache).size;
 f.setNetwork(()=>{throw Error('offline')});
 for(const path of ['/?daily=1','/?daily=1&training=1','/?sky=1','/index.html?daily=1'])
  assert.equal(await (await f.fetchAsset(path,{mode:'navigate'})).text(),'fresh',path+' served offline');
 for(const path of ['/?daily=1&code=sensitive','/?daily=2','/?challenge=abc','/?daily=1#access_token=x','/?lumen_confirm=1&sky=1'])
  await assert.rejects(f.fetchAsset(path,{mode:'navigate'}),/offline/,path+' must not fall back');
 f.setNetwork(()=>new Response('online-view'));
 assert.equal(await (await f.fetchAsset('/?daily=1',{mode:'navigate'})).text(),'online-view','online: the network answers');
 assert.equal(f.stores.get(currentCache).size,cachedBefore,'app view URLs are never cached themselves');
});

test('a cold offline public navigation restores the shell without caching auth or private URLs',async()=>{
 const f=fixture();await f.fetchAsset('/',{mode:'navigate'});
 f.setNetwork(()=>{throw Error('offline')});
 assert.equal(await (await f.fetchAsset('/',{mode:'navigate'})).text(),'fresh');
 await assert.rejects(f.fetchAsset('/?code=sensitive',{mode:'navigate'}),/offline/);
 await assert.rejects(f.fetchAsset('/private/',{mode:'navigate'}),/offline/);
 f.setNetwork(()=>new Response('refused',{status:503}));
 // #1374: a host refusal of the public document starts the cached shell; it is never
 // cached itself, and a private URL keeps the refusal.
 assert.equal(await (await f.fetchAsset('/',{mode:'navigate'})).text(),'fresh','a host refusal starts the cached shell');
 assert.equal((await f.fetchAsset('/private/',{mode:'navigate'})).status,503,'a private URL keeps the refusal');
 assert.equal(f.stores.get(currentCache).size,1);
});

test('installation fetches transitive quest JSON before activating, including never-opened quests',async()=>{
 const f=fixture();
 f.setNetwork((path)=>{
  const pathname=new URL(path,'https://lumen.test').pathname;
  const files={
   '/src/main.js':"import './ui/game-screen.js';",
   '/src/ui/game-screen.js':"import {puzzles} from '../campaign/quests.js';",
   '/src/campaign/quests.js':"import puzzles from '../../content/quests.json' with {type:'json'}; export {puzzles};",
   '/content/quests.json':'{"lockedQuest":{"reg":[[0]],"sol":[0]}}'
  };
  return new Response(files[pathname]??'asset',{status:200});
 });
 let installation;
 f.handlers.install({waitUntil:p=>installation=p});
 await installation;
 assert(f.stores.get(currentCache).has('https://lumen.test/content/quests.json'));
 assert(f.stores.get(currentCache).has('https://lumen.test/src/campaign/quests.js'));
 f.setNetwork(()=>{throw Error('offline')});
 assert.equal((await f.fetchAsset('/content/quests.json')).status,200);
});
test('incomplete transitive dependency rejects service worker installation',async()=>{
 const f=fixture();
 f.setNetwork(path=>{
  const pathname=new URL(path,'https://lumen.test').pathname;
  if(pathname==='/src/main.js')return new Response("import './campaign/missing.js';");
  if(pathname==='/src/campaign/missing.js')return new Response('missing',{status:404});
  return new Response('asset');
 });
 let installation;
 f.handlers.install({waitUntil:p=>installation=p});
 await assert.rejects(installation,/Offline shell unavailable/);
});
test('cyclic module imports are only fetched once during installation',async()=>{
 const f=fixture();
 f.setNetwork(path=>{
  const pathname=new URL(path,'https://lumen.test').pathname;
  if(pathname==='/src/main.js')return new Response("import './campaign/a.js';");
  if(pathname==='/src/campaign/a.js')return new Response("import './b.js';");
  if(pathname==='/src/campaign/b.js')return new Response("import './a.js';");
  return new Response('asset');
 });
 let installation;
 f.handlers.install({waitUntil:p=>installation=p});
 await installation;
 assert.equal(f.calls.filter(([path])=>new URL(path,'https://lumen.test').pathname==='/src/campaign/a.js').length,1);
});

test('real published game module graph includes catalogue data and translations before offline activation',()=>{
 const {existsSync}=fsForOfflineGraph();
 const root=new URL('../',import.meta.url);
 const visited=new Set(),pending=['/src/main.js','/src/ui/game-screen.js'];
 const dependencies=/(?:import|export)\s+(?:[^'";]*?\s+from\s*)?["']([^"']+)["']/g;
 while(pending.length){
  const path=pending.shift();
  if(visited.has(path))continue;
  visited.add(path);
  const file=new URL('.'+path,root);
  assert(existsSync(file),'Missing module dependency: '+path);
  if(!/\.(?:js|mjs|css)$/.test(path))continue;
  const source=readFileSync(file,'utf8');
  for(const match of source.matchAll(dependencies)){
   const resolved=new URL(match[1],'https://lumen.test'+path);
   if(resolved.origin==='https://lumen.test'&&(/^\/src\//.test(resolved.pathname)||/^\/content\//.test(resolved.pathname)))pending.push(resolved.pathname);
  }
  assert(visited.size<2000,'Unexpectedly large or cyclic dependency graph');
 }
 for(const required of ['/src/campaign/catalogue.js','/content/generated/first-adventure.json','/content/generated/diverse-adventures-3-4.json','/content/catalogue/access-origins.json','/content/catalogue/remaining-adventures.json','/content/generated/remaining-adventures.json','/content/generated/logical-grids-v1.json','/src/ui/i18n.js','/src/ui/locales/fr/daily.js','/src/ui/locales/en/daily.js','/src/ui/locales/fr/results.js','/src/ui/locales/en/results.js','/src/ui/locales/fr/board.js','/src/ui/locales/en/board.js','/src/ui/locales/fr/welcome.js','/src/ui/locales/en/welcome.js','/src/ui/locales/fr/learning.js','/src/ui/locales/en/learning.js','/src/ui/locales/fr/pwa-welcome.js','/src/ui/locales/en/pwa-welcome.js','/src/ui/locales/fr/shell.js','/src/ui/locales/en/shell.js','/src/ui/locales/fr/sky.js','/src/ui/locales/en/sky.js','/src/ui/locales/fr/account-flow.js','/src/ui/locales/en/account-flow.js','/src/ui/locales/fr/status.js','/src/ui/locales/en/status.js','/src/ui/locales/fr/store.js','/src/ui/locales/en/store.js','/src/ui/locales/fr/map.js','/src/ui/locales/en/map.js','/src/ui/guided-conflict-copy.js','/src/ui/locales/fr/hints.js','/src/ui/locales/en/hints.js','/src/ui/locales/fr/constellations.js','/src/ui/locales/en/constellations.js'])
  assert(visited.has(required),'Offline module graph omitted required asset: '+required);
});
function fsForOfflineGraph(){return {existsSync:importedExistsSync};}

test('failed install does not request activation and keeps prior cache',async()=>{
 const f=fixture();
 f.stores.set('lumen-assets-v12',new Map([['https://lumen.test/',new Response('previous')]]));
 f.setNetwork(path=>new URL(path,'https://lumen.test').pathname==='/src/main.js'
  ?new Response('missing',{status:503}):new Response('ok'));
 let install;
 f.handlers.install({waitUntil:p=>install=p});
 await assert.rejects(install,/Offline shell unavailable/);
 assert.equal(f.lifecycle.skipWaiting,0);
 assert(f.stores.has('lumen-assets-v12'));
});
test('successful install requests activation only after the complete shell is cached',async()=>{
 const f=fixture();
 f.setNetwork(()=>new Response('ok'));
 let install;
 f.handlers.install({waitUntil:p=>install=p});
 assert.equal(f.lifecycle.skipWaiting,0);
 await install;
 assert.equal(f.lifecycle.skipWaiting,1);
 assert(f.stores.get(currentCache).has('https://lumen.test/src/main.js'));
});

test('offline readiness is reported only after a complete install',async()=>{
 const f=fixture();
 f.setNetwork(()=>new Response('asset'));
 let install;
 f.handlers.install({waitUntil:p=>install=p});
 await install;
 const replies=[];
 let status;
 f.handlers.message({data:{type:'OFFLINE_CACHE_STATUS'},source:{postMessage:x=>replies.push(x)},waitUntil:p=>status=p});
 await status;
 assert.equal(replies[0].ready,true);
 assert(replies[0].assets>=11);
 assert.equal(replies[0].version,currentCache);
 const cache=f.stores.get(currentCache);
 cache.delete(readyMarker);
 f.handlers.message({data:{type:'OFFLINE_CACHE_STATUS'},source:{postMessage:x=>replies.push(x)},waitUntil:p=>status=p});
 await status;
 assert.equal(replies[1].ready,false);
});

test('activation with an incomplete cache does not delete the previous version',async()=>{
 const f=fixture();
 f.stores.set('lumen-assets-v12',new Map([['https://lumen.test/',new Response('old')]]));
 f.stores.set(currentCache,new Map([['https://lumen.test/src/main.js',new Response('partial')]]));
 let activation;
 f.handlers.activate({waitUntil:p=>activation=p});
 await activation;
 assert(f.stores.has('lumen-assets-v12'));
 assert(f.stores.has(currentCache));
});
test('manual skip waiting cannot activate an incomplete cache',async()=>{
 const f=fixture();
 let task;
 f.handlers.message({data:{type:'SKIP_WAITING'},waitUntil:p=>task=p});
 await task;
 assert.equal(f.lifecycle.skipWaiting,0);
});

test('the actual worker installs the complete repository graph including dynamic imports',async()=>{
 const f=fixture(),root=new URL('../',import.meta.url);
 f.setNetwork(path=>{
  const url=new URL(path,'https://lumen.test');
  const file=new URL(url.pathname==='/'?'index.html':'.'+url.pathname,root);
  return importedExistsSync(file)?new Response(readFileSync(file)):new Response('missing',{status:404});
 });
 let install;f.handlers.install({waitUntil:p=>install=p});await install;
 assert.equal(f.lifecycle.skipWaiting,1);
 assert(f.stores.get(currentCache).has('https://lumen.test/src/persistence/offline-verified-owner.js'));
 assert(f.stores.get(currentCache).has('https://lumen.test/src/campaign/constellation-facts.js'));
 assert(f.stores.get(currentCache).has('https://lumen.test/src/ui/constellation-fact-dialog.js'));
});

test('cache quota refusal cannot activate a partial worker or erase the previous shell',async()=>{
 const f=fixture(),previous=new Map([['https://lumen.test/',new Response('previous')]]);
 f.stores.set('lumen-assets-v12',previous);
 const open=f.caches.open;
 f.caches.open=async key=>{const cache=await open(key);if(key===currentCache)cache.put=async()=>{throw Error('QuotaExceededError')};return cache};
 let install;f.handlers.install({waitUntil:p=>install=p});
 await assert.rejects(install,/QuotaExceededError/);
 assert.equal(f.lifecycle.skipWaiting,0);assert.equal(f.stores.get('lumen-assets-v12'),previous);
 assert.equal(f.stores.get(currentCache).has(readyMarker),false);
});

test('an evicted mandatory asset withdraws readiness and keeps the old shell during activation',async()=>{
 const f=fixture();let task;f.handlers.install({waitUntil:p=>task=p});await task;
 f.stores.get(currentCache).delete('https://lumen.test/src/main.js');
 const replies=[];f.handlers.message({data:{type:'OFFLINE_CACHE_STATUS'},source:{postMessage:x=>replies.push(x)},waitUntil:p=>task=p});await task;
 assert.equal(replies[0].ready,false);
 f.stores.set('lumen-assets-v12',new Map());f.handlers.activate({waitUntil:p=>task=p});await task;
 assert(f.stores.has('lumen-assets-v12'));
});

test('redirected responses never enter the public asset or document cache',async()=>{
 const f=fixture();f.setNetwork(()=>{const r=new Response('private redirect target');Object.defineProperty(r,'redirected',{value:true});return r});
 await f.fetchAsset('/',{mode:'navigate'});await f.fetchAsset('/src/main.js');
 assert.equal(f.stores.size,0);
 let task;f.handlers.install({waitUntil:p=>task=p});await assert.rejects(task,/Offline shell unavailable/);
 assert.equal(f.lifecycle.skipWaiting,0);
});

test('precache fallback cannot seed a stale HTTP module cache during offline play',async()=>{
 const f=fixture();let task;f.handlers.install({waitUntil:p=>task=p});await task;
 f.setNetwork(()=>{throw Error('offline')});
 assert.equal((await f.fetchAsset('/src/main.js')).headers.get('Cache-Control'),'no-store');
});

// #1187: release pin. A start under a pin reads the document and its modules
// from the cache; anything uncertain falls back to the network-first path above.
const PIN_SHA='abcdef1'+'0'.repeat(33),PIN_BUILD='1.2.3+4 · abcdef1';
const NEXT_SHA='1234567'+'0'.repeat(33),NEXT_BUILD='1.2.4+5 · 1234567';
const pinMarker='https://lumen.test'+source.match(/const RELEASE_PIN="([^"]+)"/)[1];
function pinFixture(){
 const f=fixture(),state={sha:PIN_SHA,build:PIN_BUILD,body:'release-1',online:true};
 const pathOf=target=>typeof target==='string'?target:new URL(target.url).pathname+new URL(target.url).search;
 const network=target=>{
  if(!state.online)throw Error('offline');
  const path=pathOf(target);
  if(path==='/build-info.json')return state.sha?new Response(JSON.stringify({version:'1.2.3+4',sha:state.sha})):new Response('missing',{status:404});
  if(path==='/'||path.startsWith('/?'))return new Response('<meta name="lumen-build" content="'+state.build+'">');
  return new Response(state.body);
 };
 f.setNetwork(network);
 async function open(path,{mode='cors',client}={}){
  let response;const jobs=[];
  f.handlers.fetch({request:{url:new URL(path,'https://lumen.test').href,mode,method:'GET'},...(mode==='navigate'?{resultingClientId:client}:{clientId:client}),respondWith:value=>response=value,waitUntil:job=>jobs.push(job)});
  const result=await (response??network({url:new URL(path,'https://lumen.test').href}));await Promise.all(jobs);return result;
 }
 async function pin(build=state.build){let job;f.handlers.message({data:{type:'PIN_RELEASE',build},waitUntil:p=>job=p});await job}
 const pinned=()=>f.stores.get(currentCache)?.has(pinMarker)??false;
 const assetCalls=()=>f.calls.filter(([target])=>pathOf(target)!=='/build-info.json').length;
 return {...f,state,open,pin,pinned,assetCalls};
}
test('a pinned release starts from the cache without fetching the document or its modules',async()=>{
 const f=pinFixture();
 await f.open('/',{mode:'navigate',client:'first'});await f.open('/src/main.js',{client:'first'});
 assert.equal(f.pinned(),false,'A network-first load alone never pins');
 await f.pin();assert.equal(f.pinned(),true);
 const before=f.assetCalls();f.state.body='must-not-be-read';
 assert.match(await (await f.open('/',{mode:'navigate',client:'second'})).text(),/abcdef1/);
 const module=await f.open('/src/main.js',{client:'second'});
 assert.equal(await module.text(),'release-1');assert.equal(module.headers.get('Cache-Control'),'no-store');
 assert.equal(await (await f.open('/src/ui/game-screen.js',{client:'second'})).text(),'release-1');
 assert.equal(await (await f.open('/?sky=1',{mode:'navigate',client:'third'})).text(),await (await f.open('/',{mode:'navigate',client:'fourth'})).text());
 assert.equal(f.assetCalls(),before,'No asset or document request on the pinned start path');
 // A document the worker did not open under the pin keeps the network-first path.
 assert.equal(await (await f.open('/src/main.js',{client:'stranger'})).text(),'must-not-be-read');
 assert.equal(await (await f.open('/src/main.js')).text(),'must-not-be-read');
 // Those network-first reads never replace a file of the pinned release.
 assert.equal(await (await f.open('/src/main.js',{client:'second'})).text(),'release-1');
});
// #1374: a refused document starts the cached shell, and that start reads its whole
// module graph from the cache (one release), like a pinned start. Private URLs never do.
test('a host refusal of the document starts the cached shell and its cached modules',async()=>{
 const f=pinFixture();
 await f.open('/',{mode:'navigate',client:'a'});await f.open('/src/main.js',{client:'a'});
 f.setNetwork(()=>new Response('<html>TigerProtect</html>',{status:503}));
 const document=await f.open('/',{mode:'navigate',client:'b'});
 assert.equal(document.status,200);assert.match(await document.text(),/abcdef1/);
 const before=f.calls.length;
 assert.equal(await (await f.open('/src/main.js',{client:'b'})).text(),'release-1');
 assert.equal(f.calls.length,before,'the cached start reads its modules from the cache');
 assert.equal((await f.open('/?code=sensitive',{mode:'navigate',client:'c'})).status,503,'a private URL never falls back');
});
test('a pinned release still opens offline and survives an unreachable release check',async()=>{
 const f=pinFixture();await f.open('/',{mode:'navigate',client:'a'});await f.pin();
 f.state.online=false;
 assert.match(await (await f.open('/',{mode:'navigate',client:'b'})).text(),/abcdef1/);
 assert.equal(await (await f.open('/src/main.js',{client:'b'})).text(),'release-1');
 assert.equal(f.pinned(),true);
});
test('a newer published release ends the pin for later documents only',async()=>{
 const f=pinFixture();await f.open('/',{mode:'navigate',client:'a'});await f.pin();
 Object.assign(f.state,{sha:NEXT_SHA,build:NEXT_BUILD,body:'release-2'});
 // The start that discovers the release still reads one coherent snapshot.
 assert.match(await (await f.open('/',{mode:'navigate',client:'old'})).text(),/abcdef1/);
 assert.equal(f.pinned(),false);
 assert.equal(await (await f.open('/src/ui/styles.css',{client:'old'})).text(),'release-1');
 // The reload requested by the page is fully fresh, and can be pinned in turn.
 assert.match(await (await f.open('/',{mode:'navigate',client:'new'})).text(),/1234567/);
 assert.equal(await (await f.open('/src/main.js',{client:'new'})).text(),'release-2');
 await f.pin(PIN_BUILD);assert.equal(f.pinned(),false,'A page from the former release cannot pin');
 await f.pin();assert.equal(f.pinned(),true);
 assert.equal(JSON.parse(await f.stores.get(currentCache).get(pinMarker).clone().text()).sha,NEXT_SHA);
});
test('a release is pinned only when the cache, the page and the published build agree',async()=>{
 let f=pinFixture();f.state.sha=null;await f.open('/',{mode:'navigate',client:'a'});await f.pin();
 assert.equal(f.pinned(),false,'No build-info.json (local run): never pinned');
 f=pinFixture();await f.pin();assert.equal(f.pinned(),false,'No cached document');
 f=pinFixture();await f.open('/',{mode:'navigate',client:'a'});await f.pin('dev');assert.equal(f.pinned(),false);
 // The page was loaded from a release that is no longer the published one.
 f=pinFixture();await f.open('/',{mode:'navigate',client:'a'});f.state.sha=NEXT_SHA;await f.pin(PIN_BUILD);
 assert.equal(f.pinned(),false);
 // A deployment landing while the cache is completed leaves it unpinned.
 f=pinFixture();await f.open('/',{mode:'navigate',client:'a'});
 let checks=0;f.setNetwork(target=>target==='/build-info.json'
  ?new Response(JSON.stringify({sha:++checks>1?NEXT_SHA:PIN_SHA})):new Response('release-1'));
 await f.pin();assert.equal(checks,2);assert.equal(f.pinned(),false);
 // A missing module of the graph blocks the pin instead of pinning a partial release.
 f=pinFixture();await f.open('/',{mode:'navigate',client:'a'});
 f.setNetwork(target=>target==='/build-info.json'?new Response(JSON.stringify({sha:PIN_SHA})):new Response('gone',{status:404}));
 await f.pin();assert.equal(f.pinned(),false);
});
test('an auth return is fetched fresh and reads pinned modules only for the unchanged release',async()=>{
 const f=pinFixture();await f.open('/',{mode:'navigate',client:'a'});await f.pin();
 const before=f.assetCalls();
 await f.open('/?code=secret',{mode:'navigate',client:'auth'});
 assert.equal(f.assetCalls(),before+1,'The private document always comes from the network');
 assert(![...f.stores.get(currentCache).keys()].some(key=>key.includes('code=')));
 f.state.body='release-2';
 assert.equal(await (await f.open('/src/main.js',{client:'auth'})).text(),'release-1');
 f.state.sha=NEXT_SHA;
 await f.open('/?code=secret',{mode:'navigate',client:'auth-2'});
 assert.equal(f.pinned(),false);
 assert.equal(await (await f.open('/src/main.js',{client:'auth-2'})).text(),'release-2');
});
test('reinstalling the worker ends the pin before the cache is refilled',async()=>{
 const f=pinFixture();await f.open('/',{mode:'navigate',client:'a'});await f.pin();assert.equal(f.pinned(),true);
 let task;f.handlers.install({waitUntil:p=>task=p});await task;
 assert.equal(f.pinned(),false);
 let reply;f.handlers.message({data:{type:'OFFLINE_CACHE_STATUS'},source:{postMessage:value=>reply=value},waitUntil:()=>{}});
 await new Promise(resolve=>setTimeout(resolve,20));
 assert.equal(reply.ready,true);
});
// #1459 (recette du 30/12): the cockpit, opened after the game had pinned a newer release,
// ran an older copy of its own module: under a pin, any cached file answered, even one that
// is not part of the pinned release. Only the pinned release's files come from the cache.
test('a page under the pin reads a file outside the pinned release from the network',async()=>{
 const f=pinFixture();
 // An earlier visit to the cockpit, without a pin, kept its module of release 1.
 await f.open('/admin/',{mode:'navigate',client:'cockpit-1'});
 assert.equal(await (await f.open('/src/admin/operations.js',{client:'cockpit-1'})).text(),'release-1');
 // Release 2 is published; the game loads it fresh and pins it.
 Object.assign(f.state,{sha:NEXT_SHA,build:NEXT_BUILD,body:'release-2'});
 await f.open('/',{mode:'navigate',client:'game'});await f.pin();assert.equal(f.pinned(),true);
 // The cockpit opened next is attached to the pin, its own module is not in it.
 await f.open('/admin/',{mode:'navigate',client:'cockpit-2'});
 assert.equal(await (await f.open('/src/admin/operations.js',{client:'cockpit-2'})).text(),'release-2');
 // The files of the pinned release still come from the cache.
 f.state.body='release-3-unpublished';
 assert.equal(await (await f.open('/src/main.js',{client:'cockpit-2'})).text(),'release-2');
 // Offline, a file outside the pin still has its copy.
 f.state.online=false;
 assert.equal(await (await f.open('/src/admin/operations.js',{client:'cockpit-2'})).text(),'release-2');
});
test('a pin never takes a file cached by an earlier release',async()=>{
 const f=pinFixture();
 await f.open('/',{mode:'navigate',client:'a'});await f.pin();
 Object.assign(f.state,{sha:NEXT_SHA,build:NEXT_BUILD,body:'release-2'});
 await f.open('/',{mode:'navigate',client:'old'});assert.equal(f.pinned(),false);
 // The new page loads only part of its modules before asking for the pin.
 await f.open('/',{mode:'navigate',client:'new'});await f.open('/src/main.js',{client:'new'});
 await f.pin();assert.equal(f.pinned(),true);
 f.state.body='must-not-be-read';
 await f.open('/',{mode:'navigate',client:'next'});
 for(const path of ['/src/main.js','/src/ui/styles.css','/src/ui/game-screen.js'])
  assert.equal(await (await f.open(path,{client:'next'})).text(),'release-2',path);
});

// #1577: the foreground metadata response is the reload trigger. It must not
// become visible to the page while an older release pin can still serve it.
test('foreground metadata invalidates a stale pin before allowing reload, without caching metadata',async()=>{
 const f=pinFixture();await f.open('/',{mode:'navigate',client:'a'});await f.pin();
 Object.assign(f.state,{sha:NEXT_SHA,build:NEXT_BUILD,body:'release-2'});
 const metadata=await f.open('/build-info.json',{client:'a'});
 assert.equal((await metadata.json()).sha,NEXT_SHA);
 assert.equal(f.pinned(),false,'the page may reload immediately after this response');
 assert.equal(f.stores.get(currentCache).has('https://lumen.test/build-info.json'),false);
 assert.match(await (await f.open('/',{mode:'navigate',client:'b'})).text(),/1234567/);
 assert.equal(await (await f.open('/src/main.js',{client:'b'})).text(),'release-2');
});
test('failed or malformed foreground metadata retains the offline pin and is not cached',async()=>{
 const f=pinFixture();await f.open('/',{mode:'navigate',client:'a'});await f.pin();
 f.state.sha=null;assert.equal((await f.open('/build-info.json',{client:'a'})).status,404);
 assert.equal(f.pinned(),true);
 f.state.online=false;await assert.rejects(f.open('/build-info.json',{client:'a'}),/offline/);
 assert.equal(f.pinned(),true);
 assert.equal(f.stores.get(currentCache).has('https://lumen.test/build-info.json'),false);
});

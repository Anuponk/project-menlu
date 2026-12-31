const CACHE="lumen-assets-v24";
const OFFLINE_READY_MARKER="/__lumen_offline_ready_v24__";
// #1187: a release pin states that this cache holds the complete assets of one
// published release (build-info.json SHA). Documents opened under a pin read
// their whole module graph from the cache instead of fetching about 270 files
// again at every start. Without a pin (local runs, first visit, a release being
// replaced) every request stays network-first exactly as before.
const RELEASE_PIN="/__lumen_release_pin_v24__";
const pinnedClients=new Set();
let pinRead=null,pinning=null,assetsRead=null;
// #1459: when each file was last stored from the network by this worker. A pin trusts a
// cached file only if it was stored after the document it pins; anything older is fetched.
const storedAt=new Map();
function stored(path){storedAt.set(path,Date.now())}
// #1459: the files of the pinned release (the completion marker). A pinned page reads only
// those from the cache; any other file (the cockpit's modules) stays network-first.
function releaseAssets(){
 return assetsRead??=(async()=>{
  try{const marker=await (await caches.open(CACHE)).match(OFFLINE_READY_MARKER);const list=marker&&await marker.json();return Array.isArray(list)?new Set(list):null}
  catch{return null}
 })();
}
const SHELL=["/manifest.webmanifest","/manifest-en.webmanifest","/manifest-es.webmanifest","/icon.svg","/icon-maskable.svg","/","/src/main.js","/src/ui/game-screen.js","/src/ui/styles.css","/src/campaign/winter-stars.css","/src/ui/first-welcome.css","/src/ui/build-version.js","/src/ui/account-switch-boot.js","/src/vendor/supabase-2.118.0.js","/src/vendor/qrcode-1.0.0.js"];
// Crawl the static ES-module graph before activation, including JSON imports.
// Only same-origin public application resources are eligible for this cache.
function staticDependencies(source,base){
 const found=new Set();
 const patterns=[/(?:import|export)\s+(?:[^'";]*?\s+from\s*)?["']([^"']+)["']/g,/\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,/@import\s+(?:url\()?["']([^"']+)["']/g];
 for(const pattern of patterns){for(const match of source.matchAll(pattern)){
  // Native public modules use URL specifiers. Bare package names embedded in
  // vendored bundles are not paths relative to that bundle (e.g. optional SDK tracing).
  if(!match[1].startsWith('.')&&!match[1].startsWith('/'))continue;
  try{const url=new URL(match[1],base);if(url.origin===self.location.origin&&(/^\/src\//.test(url.pathname)||/^\/content\//.test(url.pathname))&&!url.search)found.add(url.pathname)}catch{}
 }}
 return [...found];
}
async function precacheCompleteShell(cache){
 const pending=[...SHELL],visited=new Set();
 while(pending.length){
  const path=pending.shift();
  if(visited.has(path))continue;
  visited.add(path);
  const response=await fetch(path,{cache:"no-store"});
  if(!response.ok||response.redirected)throw new Error("Offline shell unavailable: "+path+" ("+response.status+")");
  if(visited.size>2000)throw new Error("Offline asset graph exceeds safety limit");
  if(/\.(?:js|mjs|css)$/.test(path)){
   const source=await response.clone().text();
   pending.push(...staticDependencies(source,new URL(path,self.location.origin)));
  }
  await cache.put(path,response);stored(path);
 }
 return [...visited];
}
async function completeCachedShell(cache){
 const marker=await cache.match(OFFLINE_READY_MARKER);if(!marker)return false;
 try{
  const assets=await marker.json();
  if(!Array.isArray(assets)||!assets.length)return false;
  for(const path of assets)if(typeof path!=='string'||!path.startsWith('/')||!(await cache.match(path)))return false;
  return true;
 }catch{return false}
}
async function publishedRelease(){
 try{
  const response=await fetch('/build-info.json',{cache:'no-store',signal:self.AbortSignal?.timeout?.(8000)});
  if(!response.ok)return null;
  const {sha}=await response.json();
  return typeof sha==='string'&&/^[a-f0-9]{40}$/.test(sha)?sha:null;
 }catch{return null}
}
function readPin(){
 return pinRead??=(async()=>{
  try{
   if(!(await caches.keys()).includes(CACHE))return null;
   const cache=await caches.open(CACHE),entry=await cache.match(RELEASE_PIN);
   if(!entry)return null;
   const {sha}=await entry.json();
   return typeof sha==='string'&&await cache.match('/')?{sha}:null;
  }catch{return null}
 })();
}
async function dropPin(){
 pinRead=null;
 try{if((await caches.keys()).includes(CACHE))await (await caches.open(CACHE)).delete(RELEASE_PIN)}catch{}
 pinRead=null;
}
// A newer published release ends the pin for later documents. A document
// already opened keeps reading the snapshot it started with.
async function invalidateObsoletePin(sha){
 if(typeof sha!=='string'||!/^[a-f0-9]{40}$/.test(sha))return;
 // A pin being completed must not be written back after the reload decision.
 await pinning;
 const current=await readPin();
 if(current&&current.sha!==sha)await dropPin();
}
async function revalidatePin(){
 await invalidateObsoletePin(await publishedRelease());
}
// Completes the cache for the release the page was loaded from, reusing what the
// network-first load just stored, then pins it. Any doubt leaves the cache unpinned.
async function pinRelease(build){
 if(await readPin())return;
 const short=/ · ([a-f0-9]{7})$/.exec(String(build??''))?.[1],sha=short&&await publishedRelease();
 if(!sha||!sha.startsWith(short))return;
 const cache=await caches.open(CACHE),documentCopy=await cache.match('/');
 if(!documentCopy||!(await documentCopy.text()).includes(' · '+short+'"'))return;
 const pending=[...SHELL],visited=new Set();
 while(pending.length){
  const path=pending.shift();
  if(visited.has(path))continue;
  visited.add(path);
  if(visited.size>2000)return;
  // #1459: only a copy stored after that document belongs to its release.
  let response=storedAt.get(path)>=storedAt.get('/')?await cache.match(path):undefined;
  if(!response){
   response=await fetch(path,{cache:"no-store"});
   if(!response.ok||response.redirected)return;
   await cache.put(path,response.clone());stored(path);
  }
  if(/\.(?:js|mjs|css)$/.test(path))pending.push(...staticDependencies(await response.text(),new URL(path,self.location.origin)));
 }
 if(await publishedRelease()!==sha)return;
 await cache.put(OFFLINE_READY_MARKER,new Response(JSON.stringify([...visited])));
 await cache.put(RELEASE_PIN,new Response(JSON.stringify({sha})));
 pinRead=null;assetsRead=null;
}
// #1374: the hosting filter (o2switch TigerProtect) can refuse a device with 503, 429 or
// 403 before the site answers. A refusal is not a release: a cached copy answers instead
// of the error. A missing file (404) is never replaced by an old copy.
function hostRefusal(response){return response.status===403||response.status===429||response.status>=500}
function withoutHttpCache(response){
 const headers=new Headers(response.headers);headers.set('Cache-Control','no-store');
 return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}

self.addEventListener("install",e=>{
 e.waitUntil((async()=>{
  // The worker must not activate with an incomplete mandatory shell.
  // Keep the previous cache available if a required asset cannot be fetched.
  const cache=await caches.open(CACHE);
  // Refilling the cache from the network ends any pin on its former content.
  await dropPin();
  const assets=await precacheCompleteShell(cache);
  // A completion marker is written last. A partially populated cache cannot
  // claim offline readiness even if the install was interrupted.
  await cache.put(OFFLINE_READY_MARKER,new Response(JSON.stringify(assets)));assetsRead=null;
  await self.skipWaiting();
 })());
});

self.addEventListener("message",e=>{
 if(e.data?.type==="SKIP_WAITING"){
  e.waitUntil((async()=>{
   const cache=await caches.open(CACHE);
   if(await completeCachedShell(cache))await self.skipWaiting();
  })());
 }
 if(e.data?.type==="PIN_RELEASE"){
  e.waitUntil((pinning??=pinRelease(e.data.build).catch(()=>{}).finally(()=>{pinning=null})));
 }
 if(e.data?.type==="OFFLINE_CACHE_STATUS"&&e.source?.postMessage){
  e.waitUntil((async()=>{
   let ready=false,assets=0;
   try{
    const cache=await caches.open(CACHE);
    ready=await completeCachedShell(cache);
    if(ready)assets=(await cache.keys()).length-1-(await cache.match(RELEASE_PIN)?1:0);
   }catch{}
   e.source.postMessage({type:"OFFLINE_CACHE_STATUS",ready,assets,version:CACHE});
  })());
 }
});

self.addEventListener("activate",e=>{
 e.waitUntil((async()=>{
  const current=await caches.open(CACHE);
  if(!(await completeCachedShell(current)))return;
  const keys=await caches.keys();
  await Promise.all(keys.filter(k=>k.startsWith("lumen-assets-")&&k!==CACHE).map(k=>caches.delete(k)));
  await self.clients.claim();
 })());
});

self.addEventListener("fetch",e=>{
 if(e.request.method!=="GET")return;
 const url=new URL(e.request.url);
 if(url.origin!==self.location.origin)return;
 // #1577: the page reloads as soon as it receives published metadata. Make
 // that same response the synchronization barrier for the old release pin.
 // Metadata is always network-only; no stale metadata or player data is cached.
 if(url.pathname==='/build-info.json'&&url.search===''){
  e.respondWith((async()=>{
   const response=await fetch(e.request,{cache:'no-store'});
   if(response.ok){
    let sha;
    try{({sha}=await response.clone().json())}catch{}
    await invalidateObsoletePin(sha);
   }
   return withoutHttpCache(response);
  })());
  return;
 }
 const isNavigation=e.request.mode==="navigate"||url.pathname==="/"||url.pathname.endsWith("/index.html");

 if(isNavigation){
  // Only a public, query-free document is eligible. Auth return URLs and
  // private routes must never enter the shell cache or fall back to it.
  const publicShell=['/','/index.html'].includes(url.pathname)&&url.search==='';
  // #1015: in-app views (Défi du jour, Mon ciel) only add these public flags.
  // Offline they reuse the cached query-free shell; they are never cached
  // themselves, and any other parameter (auth return, invitation…) never is.
  const APP_VIEW_FLAGS=new Set(['daily','dailyLink','training','sky']);
  const appView=['/','/index.html'].includes(url.pathname)&&url.search!==''&&!url.hash
   &&(!url.searchParams.has('dailyLink')||url.searchParams.get('daily')==='1')
   &&[...url.searchParams.keys()].every(key=>APP_VIEW_FLAGS.has(key))&&[...url.searchParams.values()].every(value=>value==='1');
  e.respondWith((async()=>{
   const pin=await readPin();
   if(pin&&(publicShell||appView)){
    // The pinned document and its modules belong to the same release: no
    // network on the start path. The release check runs beside it.
    const cached=await caches.open(CACHE).then(cache=>cache.match(new URL('/',self.location.origin).href)).catch(()=>undefined);
    if(cached){
     if(e.resultingClientId)pinnedClients.add(e.resultingClientId);
     e.waitUntil(revalidatePin());
     return withoutHttpCache(cached);
    }
   }
   try{
    // Any other document (auth return, invitation) is fetched fresh; its modules
    // may come from the pin only once the published release is confirmed unchanged.
    const [response]=await Promise.all([fetch(e.request,{cache:'no-store'}),pin?revalidatePin():null]);
    if(pin&&e.resultingClientId&&response.ok&&await readPin())pinnedClients.add(e.resultingClientId);
    if(publicShell&&response.ok&&!response.redirected){
     const copy=response.clone();
     e.waitUntil(caches.open(CACHE).then(cache=>cache.put(e.request,copy)).then(()=>stored('/')).catch(()=>{}));
    }
    if((publicShell||appView)&&hostRefusal(response)){
     const cached=await caches.open(CACHE).then(cache=>cache.match(new URL('/',self.location.origin).href)).catch(()=>undefined);
     // The cached document runs with its cached modules: one release, as under a pin.
     if(cached){if(e.resultingClientId)pinnedClients.add(e.resultingClientId);return withoutHttpCache(cached)}
    }
    return response;
   }catch(error){
    if(publicShell){const cached=await caches.open(CACHE).then(cache=>cache.match(e.request)).catch(()=>undefined);if(cached)return withoutHttpCache(cached)}
    if(appView){const cached=await caches.open(CACHE).then(cache=>cache.match(new URL('/',self.location.origin).href)).catch(()=>undefined);if(cached)return withoutHttpCache(cached)}
    throw error;
   }
  })());
  return;
 }

 // Only public application assets belong in this cache. Other same-origin
 // requests and provider APIs keep their own transport/storage policies.
 if(!url.pathname.startsWith('/src/')&&!url.pathname.startsWith('/content/')&&!SHELL.includes(url.pathname))return;
 e.respondWith((async()=>{
  if(e.clientId&&pinnedClients.has(e.clientId)){
   const listed=await releaseAssets();
   if(!listed||listed.has(url.pathname)){
    const pinned=await caches.open(CACHE).then(cache=>cache.match(e.request)).catch(()=>undefined);
    if(pinned)return withoutHttpCache(pinned);
   }
  }
  try{
   // Network-first must bypass the HTTP cache too: a fresh document alone
   // does not invalidate cached native-module imports from an earlier release.
   const response=await fetch(e.request,{cache:"no-store"});
   if(response.ok&&!response.redirected){
    // Prevent the page's resource cache from retaining the worker's response
    // for the next release. The Cache API still holds an explicit offline copy.
    const headers=new Headers(response.headers);headers.set('Cache-Control','no-store');
    const fresh=new Response(response.body,{status:response.status,statusText:response.statusText,headers});
    const copy=fresh.clone();
    // A pinned cache is one release: a document outside the pin may add a
    // missing file to it, never replace one with a copy from another release.
    // #1459: a file outside the pinned release is refreshed like any other.
    e.waitUntil(caches.open(CACHE).then(async cache=>{if(!(await readPin()&&(await releaseAssets())?.has(url.pathname)!==false&&await cache.match(e.request))){await cache.put(e.request,copy);stored(url.pathname)}}).catch(()=>{}));
    return fresh;
   }
   if(hostRefusal(response)){
    const cached=await caches.open(CACHE).then(cache=>cache.match(e.request)).catch(()=>undefined);
    if(cached)return withoutHttpCache(cached);
   }
   return response;
  }catch(error){
   const cached=await caches.open(CACHE).then(cache=>cache.match(e.request)).catch(()=>undefined);
   if(cached)return withoutHttpCache(cached);
   throw error;
  }
 })());
});

self.addEventListener("push",function(e){
 var d={};
 try{d=e.data?e.data.json():{}}catch(x){}
 e.waitUntil(self.registration.showNotification(d.title||"LUMEN",{
  body:d.body||"Une étoile t’attend.",
  icon:"/icon.svg",
  badge:"/src/ui/notification-badge.png",
  tag:d.tag||"lumen-return",
  data:{url:d.url||"/"}
 }));
});

self.addEventListener("notificationclick",function(e){
 e.notification.close();
 e.waitUntil(clients.openWindow(e.notification.data&&e.notification.data.url?e.notification.data.url:"/"));
});

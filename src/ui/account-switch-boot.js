// #1343: the opening never stays without a way out. This plain script is the only code
// sure to run: when the game shell (ES modules) cannot load, stops on an error or is too
// slow, it says so on the hold and offers « Réessayer » and « Réparer l’application ».
// It works without any module or network answer (the page carries the French copy; the
// catalogue translates it when it can still be loaded) and touches nothing of the player:
// « Réparer » only empties the asset caches, never storage nor the session. When the host
// itself refused the shell (#1374: 403, 429, 5xx from the hosting filter), the cached copy
// is what can still start the game: « Réparer » then reloads without emptying it.
(()=>{
 const SETTLE_MS=1500,LOCALIZE_MS=1500;
 let waitMs=30000;
 try{waitMs=Number(sessionStorage.getItem('lumenBootWatchMs'))||waitMs}catch{}
 let started=false,failure=null,shown=null,pending=false,slowTimer=null,hostRefused=false;
 const pathOf=url=>{try{return new URL(url,location.href).pathname}catch{return ''}};
 const copyNodes=()=>[...document.querySelectorAll('#accountSwitchHoldBootCopy [data-game-text]')];
 const words=()=>Object.fromEntries(copyNodes().map(node=>[node.dataset.gameText,node.textContent]));
 // Same preference as the game shell, when its catalogue can still be loaded.
 async function localize(){
  try{
   const {browserLocalePreference}=await import('./i18n.js');
   const {t}=browserLocalePreference({storage:localStorage,navigator,location,sessionStorage}).translator();
   for(const node of [...copyNodes(),document.getElementById('accountSwitchHoldRetry')])node.textContent=t(node.dataset.gameText);
  }catch{}
 }
 async function describe(node,label){
  const parts=[document.querySelector('meta[name="lumen-build"]')?.content,failure?.message,failure?.file&&failure.file+(failure.line?':'+failure.line:'')].filter(Boolean);
  const write=()=>{node.textContent=label+' : '+parts.join(' · ');node.hidden=false};
  write();
  // What the host answers for the shell, read again without any cache.
  for(const file of new Set(['/src/main.js','/src/ui/game-screen.js',failure?.file].filter(Boolean))){
   let status=0;
   try{status=(await fetch(file,{cache:'no-store',signal:globalThis.AbortSignal?.timeout?.(8000)})).status}catch{}
   if(status===403||status===429||status>=500)hostRefused=true;
   if(shown&&status!==200){parts.push('HTTP '+status+' '+file);write()}
  }
 }
 async function show(){
  if(started||shown||pending)return;
  pending=true;
  await Promise.race([localize(),new Promise(resolve=>setTimeout(resolve,LOCALIZE_MS))]);
  pending=false;
  const hold=document.getElementById('accountSwitchHold'),title=document.getElementById('accountSwitchHoldTitle'),text=document.getElementById('accountSwitchHoldText'),
   retry=document.getElementById('accountSwitchHoldRetry'),repair=document.getElementById('accountSwitchHoldRepair'),detail=document.getElementById('accountSwitchHoldBootDetail');
  if(started||!hold||!title||!text||!retry||!repair||!detail||!document.body)return;
  const copy=words();
  const heading=failure?copy['boot.failedTitle']:copy['boot.slowTitle'],body=failure?copy['boot.failedText']:copy['boot.slowText'];
  shown={hold:hold.hidden,body:document.body.classList.contains('account-switch-hold'),title:title.textContent,text:text.textContent,retry:retry.hidden};
  title.textContent=heading;
  text.textContent=body;
  repair.textContent=copy['boot.repair'];
  retry.hidden=false;repair.hidden=false;
  hold.classList.remove('localizing');hold.hidden=false;document.body.classList.add('account-switch-hold');
  void describe(detail,copy['boot.detail']);
 }
 // The shell is running after all: give the hold back as it was found.
 function withdraw(){
  if(!shown)return;
  const before=shown;shown=null;
  document.getElementById('accountSwitchHoldRepair').hidden=true;document.getElementById('accountSwitchHoldBootDetail').hidden=true;
  document.getElementById('accountSwitchHoldTitle').textContent=before.title;document.getElementById('accountSwitchHoldText').textContent=before.text;
  document.getElementById('accountSwitchHoldRetry').hidden=before.retry;
  document.getElementById('accountSwitchHold').hidden=before.hold;document.body.classList.toggle('account-switch-hold',before.body);
 }
 function fail(detail,delay){
  if(started||failure)return;
  failure=detail;setTimeout(()=>{withdraw();void show()},delay);
 }
 addEventListener('error',event=>{
  const target=event.target;
  if(target&&target!==window){
   // Only the entry point of the shell is fatal: a missing picture or style is not.
   if(target.tagName==='SCRIPT'&&target.type==='module')fail({file:pathOf(target.src)},0);
   return;
  }
  // An error thrown by the shell while it starts, never one from a vendor script.
  const file=pathOf(event.filename||'');
  if(file.startsWith('/src/')&&!file.startsWith('/src/vendor/'))fail({message:String(event.message||'').slice(0,160),file,line:event.lineno||0},SETTLE_MS);
 },true);
 slowTimer=setTimeout(()=>void show(),waitMs);
 document.addEventListener('click',event=>{
  if(!shown)return;
  if(event.target?.id==='accountSwitchHoldRetry')location.reload();
  if(event.target?.id==='accountSwitchHoldRepair'){
   event.target.disabled=true;
   if(hostRefused){location.reload();return}
   (async()=>{
    try{const names=await caches.keys();await Promise.all(names.filter(name=>name.startsWith('lumen-assets-')).map(name=>caches.delete(name)))}catch{}
    location.reload();
   })();
  }
 });
 window.lumenBoot={
  // The modules are loaded and the shell begins: a slow-start card has no reason to stay.
  begin(){clearTimeout(slowTimer);if(!failure)withdraw()},
  started(){started=true;clearTimeout(slowTimer)},
 };
})();
// Paint the hold before the game shell when a stored session or auth return
// needs restoring. Storage and URL hints only affect presentation.
try{
 const query=new URLSearchParams(location.search),fragment=new URLSearchParams(location.hash.slice(1));
 const previewDay=query.get('studioPreview');
 if(query.get('daily')==='1'&&query.get('dailyLink')==='1'||/^\d{4}-\d{2}-\d{2}$/.test(previewDay??'')&&window.frameElement?.id==='seasonal-preview'){
  document.documentElement.dataset.dailyBoot='pending';
  document.addEventListener('DOMContentLoaded',()=>{if(document.documentElement.dataset.dailyBoot)document.querySelector('.app').inert=true},{once:true});
 }
 if(/^\d{4}-\d{2}-\d{2}$/.test(previewDay??'')&&window.frameElement?.id==='seasonal-preview'){
  const policy=document.createElement('meta');
  policy.httpEquiv='Content-Security-Policy';
  const directives = [['connect-src',"'self'"],['form-action',"'none'"],['worker-src',"'none'"]];
  policy.content=directives.map(words=>words.join(' ')).join('; ');
  document.head.append(policy);
  const memoryStorage=()=>{
   const values=new Map();
   return {
    get length(){return values.size}, key:index=>[...values.keys()][index]??null,
    getItem:key=>values.get(String(key))??null, setItem:(key,value)=>values.set(String(key),String(value)),
    removeItem:key=>values.delete(String(key)), clear:()=>values.clear(),
   };
  };
  Object.defineProperties(window,{
   localStorage:{value:memoryStorage()},sessionStorage:{value:memoryStorage()},
   indexedDB:{value:undefined},lumenSeasonalPreview:{value:previewDay},
  });
  // #1115 lot 4: the Video Studio previews the shipped V2 interface.
  document.documentElement.dataset.ux='v2';
  document.addEventListener('click',event=>{if(event.target.closest?.('a[href]'))event.preventDefault()},true);
  document.addEventListener('submit',event=>event.preventDefault(),true);
 }else{
 // #1109: paint the shipped V2 interface and its « Ton ciel s’éveille… » opening
 // from the first frame, before any storage or network answer (#1115 lot 4: the
 // local V1 test harness is gone).
 {
  document.documentElement.dataset.ux='v2';
  document.getElementById('accountSwitchHold').classList.add('opening-v2');
  // #1115: a plain cold start arrives in Mon ciel (D6). Keep the board and the map
  // unpainted until that arrival, so a guest never glimpses the grid first.
  if(!location.search&&!location.hash)document.documentElement.dataset.v2Boot='pending';
 }
 const authReturn=query.has('lumen_confirm')||query.has('code')||query.has('token_hash')||fragment.has('access_token');
 const storedSession=localStorage.getItem('sb-tjdjlavmusmncuszhsuw-auth-token');
 if(query.get('qa')!=='new'&&(authReturn||storedSession||sessionStorage.getItem('lumenAccountSwitchHoldV1')==='1')){
  const hold=document.getElementById('accountSwitchHold');
  // Cover the previous account immediately. Reveal the copy only once it
  // uses the same saved preference as the game shell.
  hold.classList.add('localizing');
  hold.hidden=false;
  import('./i18n.js').then(({browserLocalePreference})=>{
   if(!hold.classList.contains('localizing'))return;
   const preference=browserLocalePreference({storage:localStorage,navigator,location,sessionStorage});
   const {t}=preference.translator();
   document.documentElement.lang=preference.locale;
   for(const node of hold.querySelectorAll('[data-game-text]'))node.textContent=t(node.dataset.gameText);
  }).catch(()=>{}).finally(()=>hold.classList.remove('localizing'));
  document.body.classList.add('account-switch-hold');
  // A pending identity change cannot use the prior owner's offline cache.
  const storedOwner=storedSession?JSON.parse(storedSession)?.user?.id:null;
  if(authReturn||storedOwner&&storedOwner!==localStorage.getItem('lumenCloudOwnerId'))hold.dataset.unverifiedOwner='true';
 }
 }
}catch{}

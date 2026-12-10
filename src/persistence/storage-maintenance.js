// Measurements contain only fixed categories/counts. Never expose storage keys,
// profile contents, account identities or token values through diagnostics.
const backupPatterns=[
 /^lumenBefore(CloudRestore|CloudReconcile|CloudAuthority|CloudReconcileLocal|CloudReconcileRemote|AccountSwitch|AccountSwitchAttempt|CanonicalStartMetadataLocal|CanonicalStartMetadataRemote)_(\d+)$/,
 /^(lumenUnsyncedCloudBackupV2:[^:]+:)(\d+):[a-z0-9]+$/
];
function backupIdentity(key){
 const match=backupPatterns[0].exec(key);
 if(match)return {family:match[1],time:Number(match[2])};
 const checkpoint=backupPatterns[1].exec(key);
 return checkpoint?{family:checkpoint[1],time:Number(checkpoint[2])}:null;
}
function category(key){
 // #1279: a packed copy counts in the family of the key it holds.
 key=key.replace(/^lumenPackedV1:/,'');
 if(backupIdentity(key)||/^lumen(?:Before|GuestBeforeAccount_|UnsyncedCloudBackup|LocalQuarantineV1:|(?:Canonical|Legacy)RecreatedCaptureArchiveV1:)/.test(key))return 'backups';
 if(/^lumenCloud(?:Diagnostics|Health)V1$/.test(key))return 'logs';
 if(/^(?:lumen|regalia).*Outbox/.test(key))return 'pending';
 if(key==='lumenProgressV1'||/^lumen.*Attempt/.test(key))return 'progress';
 if(/^sb-|^lumenAuth/.test(key))return 'auth';
 if(/^lumen|^regalia/.test(key))return 'settings';
 return 'other';
}
export function measureLocalStorage(storage){
 // #1279: the space actually used, packed copies included as they are stored.
 storage=storage?.physicalStorage?.()??storage;
 const categories=Object.fromEntries(['progress','backups','pending','logs','auth','settings','other'].map(name=>[name,{entries:0,bytes:0}]));
 let entries=0,bytes=0;
 try{
  for(let i=0;i<storage.length;i++){
   const key=storage.key(i);if(key===null)continue;
   const value=storage.getItem(key);if(value===null)continue;
   const size=2*(key.length+value.length),group=categories[category(key)];
   group.entries++;group.bytes+=size;entries++;bytes+=size;
  }
  return {available:true,entries,bytes,encoding:'utf16-estimate',categories};
 }catch{return {available:false}}
}
async function measureIndexedStores(indexedDB){
 try{
  if(typeof indexedDB?.databases!=='function')return {available:false};
  const databases=await indexedDB.databases(),categories={};
  for(const [name,storeName,label] of [['lumenCloudRecoveryV1','snapshots','archives'],['lumen-unsynced-checkpoints','snapshots','checkpoints'],['lumen-canonical-outbox','intents','pending']]){
   if(!databases.some(db=>db.name===name)){categories[label]={entries:0,bytes:0};continue}
   categories[label]=await new Promise((resolve,reject)=>{
    let db,done=false;const result={entries:0,bytes:0};
    const finish=error=>{if(done)return;done=true;clearTimeout(timer);db?.close();error?reject(error):resolve(result)};
    const timer=setTimeout(()=>finish(Error('Storage measurement timeout')),5000);
    const request=indexedDB.open(name);
    request.onupgradeneeded=()=>{request.transaction.abort();finish(Error('Storage changed'))};
    request.onerror=request.onblocked=()=>finish(Error('Storage unavailable'));
    request.onsuccess=()=>{
     db=request.result;if(done){db.close();return}
     try{
      const tx=db.transaction(storeName,'readonly');
      tx.oncomplete=()=>finish();tx.onerror=tx.onabort=()=>finish(Error('Storage read failed'));
      const cursor=tx.objectStore(storeName).openCursor();
      cursor.onerror=()=>finish(Error('Storage read failed'));
      cursor.onsuccess=()=>{
       try{
        const entry=cursor.result;if(!entry)return;
        const raw=typeof entry.value==='string'?entry.value:JSON.stringify(entry.value)??'';
        result.entries++;result.bytes+=2*(String(entry.key).length+raw.length);entry.continue();
       }catch{finish(Error('Storage read failed'))}
      };
     }catch{finish(Error('Storage unavailable'))}
    };
   });
  }
  return {available:true,categories,encoding:'utf16-estimate'};
 }catch{return {available:false}}
}
export async function storageReport(storage,navigatorObject=globalThis.navigator,indexedDB=globalThis.indexedDB){
 const local=measureLocalStorage(storage);let browser={available:false};
 try{
  const estimate=await navigatorObject?.storage?.estimate();
  if(Number.isFinite(estimate?.usage)&&Number.isFinite(estimate?.quota))browser={available:true,usage:estimate.usage,quota:estimate.quota};
 }catch{/* The local measurement remains useful without the broader estimate. */}
 const indexed=await measureIndexedStores(indexedDB);
 return {local,browser,indexed,deviceFreeSpaceKnown:false};
}
// Keep the two most recent distinct copies of each family in localStorage. Older
// immutable snapshots move to the existing exportable recovery store; no unique
// original expires with age. #723: an identical copy (same content, another
// timestamp) is archived once, under the key of its most recent twin, so every
// removed copy stays readable in IndexedDB exactly as it was.
function archiveCandidates(storage,families=null){
 const groups=new Map();
 for(let i=0;i<storage.length;i++){
  const key=storage.key(i),identity=key&&backupIdentity(key);if(!identity)continue;
  if(families&&!families.includes(identity.family))continue;
  const value=storage.getItem(key);if(value===null)continue;
  const group=groups.get(identity.family)||[];
  group.push({key,value,time:identity.time});groups.set(identity.family,group);
 }
 return [...groups.values()].flatMap(group=>{
  group.sort((a,b)=>b.time-a.time||a.key.localeCompare(b.key));
  const twins=new Map(),out=[];
  for(const item of group){
   const twin=twins.get(item.value);
   if(twin){out.push({...item,archiveKey:twin.key});continue}
   twins.set(item.value,item);
   if(twins.size>2)out.push({...item,archiveKey:item.key});
  }
  return out;
 }).slice(0,50);
}
// Resolves only after both read-back and transaction completion. Reusing a key
// with different evidence aborts; a full/blocked database leaves local intact.
function archiveOriginal(indexedDB,key,value){
 return new Promise((resolve,reject)=>{
  let db,tx,done=false,verified=false;
  const finish=error=>{
   if(done)return;done=true;clearTimeout(timer);db?.close();error?reject(error):resolve();
  };
  const timer=setTimeout(()=>{try{tx?.abort()}catch{}finish(Error('Archive timeout'))},5000);
  try{
   if(!indexedDB)throw Error('Archive unavailable');
   const request=indexedDB.open('lumenCloudRecoveryV1',1);
   request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains('snapshots'))request.result.createObjectStore('snapshots')};
   request.onblocked=()=>finish(Error('Archive blocked'));
   request.onerror=()=>finish(Error('Archive unavailable'));
   request.onsuccess=()=>{
    db=request.result;if(done){db.close();return}
    try{
     tx=db.transaction('snapshots','readwrite');const store=tx.objectStore('snapshots'),archiveKey='localStorage:'+key;
     const fail=()=>{try{tx.abort()}catch{}finish(Error('Archive unverified'))};
     tx.onerror=()=>finish(Error('Archive write failed'));
     tx.onabort=()=>finish(Error('Archive aborted'));
     tx.oncomplete=()=>finish(verified?null:Error('Archive unverified'));
     const previous=store.get(archiveKey);previous.onerror=fail;
     previous.onsuccess=()=>{
      try{
       if(previous.result!==undefined){if(previous.result===value)verified=true;else fail();return}
       const write=store.put(value,archiveKey);write.onerror=fail;
       write.onsuccess=()=>{
        try{
         const read=store.get(archiveKey);read.onerror=fail;
         read.onsuccess=()=>{if(read.result===value)verified=true;else fail()};
        }catch{fail()}
       };
      }catch{fail()}
     };
    }catch{finish(Error('Archive unavailable'))}
   };
  }catch{finish(Error('Archive unavailable'))}
 });
}
// families: optional list of backup families (e.g. ['AccountSwitch','AccountSwitchAttempt'])
// for the silent launch maintenance of #723; the account panel archives every family.
export async function archiveRecoveryBackups(storage,{indexedDB=globalThis.indexedDB,sessionValid=()=>true,families=null}={}){
 const result={archived:0,deduplicated:0,bytes:0,failed:false,interrupted:false};
 try{
  const owner=storage.getItem('lumenCloudOwnerId'),profile=storage.getItem('lumenProgressV1');
  const valid=()=>sessionValid()&&storage.getItem('lumenCloudOwnerId')===owner&&storage.getItem('lumenProgressV1')===profile;
  if(!valid())return {...result,interrupted:true};
  const candidates=archiveCandidates(storage,families);
  for(const {key,value,archiveKey} of candidates){
   if(!valid()){result.interrupted=true;break}
   if(storage.getItem(key)!==value)continue;
   await archiveOriginal(indexedDB,archiveKey,value);
   if(!valid()){result.interrupted=true;break}
   if(storage.getItem(key)!==value){result.interrupted=true;break}
   storage.removeItem(key);
   if(storage.getItem(key)!==null)throw Error('Local removal refused');
   result.archived++;if(archiveKey!==key)result.deduplicated++;result.bytes+=2*(key.length+value.length);
  }
 }catch{result.failed=true}
 return result;
}

// #962: production account with 172 recovery copies (8.4 MB of a ~10 MB origin limit):
// only account-switch copies were archived automatically, the rest waited for the
// manual « Libérer l'espace » button. Saves then failed (LOCAL_WRITE_FAILED). Above the
// threshold, every family is archived with the same verified policy (IndexedDB copy
// read back before removal, two newest copies per family kept), in bounded batches.
export const AUTO_ARCHIVE_THRESHOLD_BYTES=1024*1024;
export async function maintainRecoveryBackups(storage,{indexedDB=globalThis.indexedDB,sessionValid=()=>true,thresholdBytes=AUTO_ARCHIVE_THRESHOLD_BYTES,maxBatches=8}={}){
 const before=measureLocalStorage(storage);
 const result={ran:false,archived:0,bytes:0,batches:0,failed:false,interrupted:false,before:before.available?before.categories.backups.bytes:null};
 if(!before.available||before.categories.backups.bytes<thresholdBytes)return result;
 result.ran=true;
 while(result.batches<maxBatches){
  const batch=await archiveRecoveryBackups(storage,{indexedDB,sessionValid});
  result.batches++;result.archived+=batch.archived;result.bytes+=batch.bytes;
  if(batch.interrupted){result.interrupted=true;break}
  if(batch.failed){result.failed=true;break}
  if(!batch.archived)break;
 }
 return result;
}

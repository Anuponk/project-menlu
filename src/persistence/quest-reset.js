// @ts-check
// A reset epoch is supplied only by an authenticated, verified server profile.
// It revokes obsolete achievements, never changes balances or other quests.
export function canonicalIntentVersionKey(entry){
 const marker=/^(?:qr[0-9]+\.)?gv([1-9][0-9]*)\./.exec(entry.operationId??'');
 const version=marker&&marker[1]!=='1'?marker[1]:'0';
 return JSON.stringify([entry.questId,version]);
}
/** @param {import('../../types/lumen.d.ts').QuestState | null | undefined} entry @returns {number} */
export function questResetRevision(entry){
 const revision=entry?.resetRevision??0;
 if(!Number.isSafeInteger(revision)||revision<0||(revision>0&&!Number.isFinite(Date.parse(entry.resetAt))))throw Error('Invalid quest reset revision');
 return revision;
}
/** @param {import('../../types/lumen.d.ts').Profile} local
 * @param {import('../../types/lumen.d.ts').Profile} remote
 * @returns {{profile: import('../../types/lumen.d.ts').Profile, changed: boolean}} */
export function alignQuestResets(local,remote){
 const aligned=structuredClone(local);let changed=false;
 for(const id of new Set([...Object.keys(local.canonicalQuestState||{}),...Object.keys(remote.canonicalQuestState||{})])){
  const current=questResetRevision(local.canonicalQuestState?.[id]),incoming=questResetRevision(remote.canonicalQuestState?.[id]);
  if(current>incoming)throw Error('Cloud quest reset revision is stale');
  if(incoming>current){aligned.canonicalQuestState??={};aligned.canonicalQuestState[id]=structuredClone(remote.canonicalQuestState[id]);changed=true}
 }
 return {profile:aligned,changed};
}
/** @param {Storage} storage @param {import('../../types/lumen.d.ts').Profile} remote @param {import('../../types/lumen.d.ts').SessionOptions} [options] */
export function installVerifiedQuestResets(storage,remote,{userId,sessionValid=()=>true}={}){
 if(!userId||!sessionValid())throw Error('Quest reset session changed');
 const key='lumenProgressV1',raw=storage.getItem(key);if(raw===null)return false;
 const result=alignQuestResets(JSON.parse(raw),remote);if(!result.changed)return false;
 const archive='lumenQuestResetArchiveV1:'+userId+':'+Date.now();
 const prior=storage.getItem(archive);if(prior!==null&&prior!==raw)throw Error('Quest reset archive conflict');
 storage.setItem(archive,raw);if(storage.getItem(archive)!==raw)throw Error('Quest reset archive unverified');
 if(!sessionValid()||storage.getItem(key)!==raw)throw Error('Quest reset cache changed');
 const next=JSON.stringify(result.profile);storage.setItem(key,next);
 if(storage.getItem(key)!==next)throw Error('Quest reset cache unverified');
 return true;
}
export function obsoleteQuestIntent(entry,profile,liveGridRevision){
 const state=profile.canonicalQuestState?.[entry.questId],revision=questResetRevision(state);
 if(revision===0)return false;
 const epoch='qr'+revision+'.';
 // Until the first current-grid win is confirmed, the snapshot may describe
 // the old board. Allow the same verified epoch on the current catalogue grid
 // without newly retiring the stored version (which may still have a receipt).
 if(Number.isSafeInteger(liveGridRevision)&&liveGridRevision>1&&liveGridRevision>(state?.gridRevision??0)&&
    entry.operationId?.startsWith(epoch+'gv'+liveGridRevision+'.'))return false;
 const prefix=epoch+(state?.gridRevision>1?'gv'+state.gridRevision+'.':'');
 return !entry.operationId?.startsWith(prefix);
}

import {rankedTime} from '../campaign/ranking.js';
import {attemptOperationId} from '../game/attempt-engine.js';
import {isNetworkFailure,isServerOutage} from './cloud-profile.js';
// Separate, per-owner durable staging. Never writes the progression or wallet.
// #851: only causes the client can prove. lumen_ranking_begin refuses solely on
// the 15-minute window; finish also refuses a run not qualifying for badges.
export function rankingReason(result,begin,staged){
 if(result?.status==='ineligible'){
  if(begin?.eligible===false)return 'cooldown';
  if(staged?.qualifying===false)return 'not_qualifying';
  return 'unknown';
 }
 if(result?.status==='confirmed')return result.improved?'improved':'not_better';
 return null;
}
// #962: server refusals that describe the stored capture itself (#977 reason codes).
// Resending the same immutable receipt can never succeed: the capture is archived,
// never deleted, and stops being replayed at every sync. Time and missing-run
// refusals can change later and stay pending, like network errors.
export const PERMANENT_RANKING_REFUSALS=Object.freeze(['ranking_finish_invalid_counts','ranking_finish_retry_counts_mismatch',
 'ranking_finish_quest_mismatch','ranking_finish_facts_missing','ranking_finish_started_at_mismatch','ranking_finish_hint_flag_mismatch',
 'ranking_finish_assistance_flag_mismatch','ranking_finish_invalid_official_timing','ranking_finish_official_counts_mismatch']);
export function createRankingClient({storage,getContext,now=()=>Date.now(),guestPending=()=>false,currentGridRevision=null}={}){
 const prefix='lumenRankingPendingV1:',obsoletePrefix='lumenRankingObsoleteV1:',flights=new Map(),recent=new Map();
 // #962: production device on the fixed build still replayed one refused capture; the
 // archive write most likely failed (e.g. storage full). A terminal answer is remembered for
 // the page lifetime, so it is never resent even if archiving fails; the capture stays.
 const settled=new Map();
 // #1410: an overloaded server is not asked again every 30 s, capture after capture.
 // Background sends wait longer after each outage (1 min up to 15 min).
 let outages=0,resumeAt=0;
 function retire(c,entry,result){settled.set(key(c.owner,entry.operationId),result);try{archive(c,entry)}catch{}return result}
 // A run captured on a replaced board can never be accepted by the server.
 // Archive it (never silently delete) so it cannot block later entries.
 function obsolete(entry){
  if(typeof currentGridRevision!=='function')return false;
  const current=currentGridRevision(entry.questId);
  return Number.isInteger(current)&&(entry.gridRevision??0)!==current;
 }
 function archive(c,entry){
  const id=key(c.owner,entry.operationId),raw=storage.getItem(id);if(raw===null)return;
  const target=obsoletePrefix+c.owner+':'+entry.operationId;storage.setItem(target,raw);
  if(storage.getItem(target)!==raw)throw Error('Ranking archive unverified');storage.removeItem(id);
 }
 const context=()=>getContext()||{};
 const key=(owner,operation)=>prefix+owner+':'+operation;
 function save(value){const k=key(value.owner,value.operationId),raw=JSON.stringify(value);storage.setItem(k,raw);if(storage.getItem(k)!==raw)throw Error('Ranking capture unverified');return value}
 function read(k){const raw=storage.getItem(k);return raw?JSON.parse(raw):null}
 function valid(c){const live=context();return c.owner&&live.owner===c.owner&&live.client===c.client&&!live.qa}
 async function rpc(c,name,args){if(!valid(c))throw Error('Ranking account changed');const r=await c.client.rpc(name,args);if(!valid(c))throw Error('Ranking account changed');if(r.error)throw Object.assign(Error('Ranking unavailable'),{reason:String(r.error.message||''),outage:isServerOutage(r.error,r.status)||isNetworkFailure(r.error,r.status)});return r.data}
 function entries(owner){const out=[];for(let i=0;i<storage.length;i++){const k=storage.key(i);if(k?.startsWith(prefix+owner+':')){const v=read(k);if(v?.owner!==owner||key(owner,v.operationId)!==k)throw Error('Ranking identity mismatch');out.push(v)}}return out.sort((a,b)=>a.createdAt-b.createdAt)}
 async function send(c,entry){
  const id=key(c.owner,entry.operationId);if(settled.has(id))return settled.get(id);if(flights.has(id)){await flights.get(id);if(!read(id))return {status:'confirmed'};return send(c,entry)}
  if(obsolete(entry)){archive(c,entry);return {status:'obsolete'}}
  if(c.guest&&entry.result&&(guestPending(c.owner,entry.operationId)||entry.nextAt>now()||entry.waits>=6))return {status:'pending'};
  const promise=(async()=>{
   const begin=await rpc(c,'lumen_ranking_begin',{p_operation_id:entry.operationId,p_quest_id:entry.questId,p_grid_revision:entry.gridRevision,p_started_at:entry.startedAt});
   if(!entry.result){if(JSON.stringify(read(id))===JSON.stringify(entry))storage.removeItem(id);return begin}
   let finished;
   try{finished=await rpc(c,'lumen_ranking_finish',{p_operation_id:entry.operationId,p_hint_uses:entry.result.hint,p_verify_uses:entry.result.verify})}
   catch(error){
    if(!PERMANENT_RANKING_REFUSALS.includes(error?.reason))throw error;
    return retire(c,entry,{status:'refused',reason:error.reason});
   }
   // #962: outside the leaderboard this capture is never published (withdrawal already
   // retires captures). Archive it instead of resending it every 30 s: production saw
   // one non-participating account replay 133 captures, ~4.4 finish calls per second.
   if(finished?.status==='membership_required')return retire(c,entry,{...finished,reason:'membership_required'});
   const result=finished&&typeof finished==='object'?{...finished,reason:rankingReason(finished,begin,entry.result)}:finished;
   // Terminal receipt only; pending/missing victory receipts stay durable.
   if(result?.status==='confirmed'||result?.status==='ineligible'){
    recent.set(id,result);if(recent.size>32)recent.delete(recent.keys().next().value);
    const current=read(id);if(current&&JSON.stringify(current)===JSON.stringify(entry))storage.removeItem(id);
   }
   // Older builds could leave a ranking capture with no victory command.
   if(c.guest&&result?.status==='pending'&&JSON.stringify(read(id))===JSON.stringify(entry)){
    const waits=(entry.waits||0)+1;
    save({...entry,waits,nextAt:now()+Math.min(1800000,60000*2**Math.min(5,waits-1))});
   }
   return result;
  })().finally(()=>flights.delete(id));flights.set(id,promise);return promise;
 }
 function capture(quest,attempt){
  const c=context();if(!c.owner||!c.client||c.qa||attempt?.rankingVersion!==1||attempt.mode==='challenge'||!attempt.startedAt)return null;
  const operationId=attemptOperationId(attempt),k=key(c.owner,operationId),existing=read(k);
  if(existing)return existing;
  return save({owner:c.owner,operationId,questId:quest.id,gridRevision:quest.gridRevision??0,startedAt:new Date(attempt.startedAt).toISOString(),createdAt:now()});
 }
 return {
  capture,
  async begin(quest,attempt){const e=capture(quest,attempt);return e?send(context(),e):null},
  stage(quest,attempt){const e=capture(quest,attempt);if(!e)return null;const result={hint:attempt.helpUses?.hint??0,verify:(attempt.helpUses?.verify??0)+(attempt.helpUses?.guided??0),qualifying:attempt.qualifying!==false};rankedTime(0,result);return e.result?e:save({...e,result})},
  async flush({background=false}={}){
   const c=context();if(!valid(c)||background&&now()<resumeAt)return [];const out=[];let failure=null;
   // Each capture has its own immutable receipt. A refused older capture must
   // remain durable without blocking unrelated wins behind it (#775).
   for(const e of entries(c.owner)){
    if(!valid(c))break;
    try{out.push({...await send(c,e),operationId:e.operationId});outages=0;resumeAt=0}
    catch(error){
     failure??=error instanceof Error?error:Error('Ranking queue incomplete');
     // The next captures would meet the same outage; they all stay durable.
     if(error?.outage){resumeAt=now()+Math.min(900000,60000*2**Math.min(outages++,4));break}
    }
   }
   if(failure)throw Object.assign(failure,{results:out});
   return out;
  },
  async board(quest){const c=context();return rpc(c,'lumen_ranking_board',{p_quest_id:quest.id,p_grid_revision:quest.gridRevision??0})},
  async membership(enabled,nickname){const c=context();const result=await rpc(c,'lumen_ranking_membership',{p_enabled:enabled,p_nickname:nickname||null});if(!enabled)for(const e of entries(c.owner))storage.removeItem(key(c.owner,e.operationId));return result},
  entries,
  takeResult(operationId){const id=key(context().owner,operationId),r=recent.get(id);recent.delete(id);return r}
 };
}

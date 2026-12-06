import {isAcquisitionQuestEvent,readDiscoveryCampaign} from './acquisition.js';
import {AUDIENCE_EVENTS,audienceProperties} from './audience.js';

export function attemptAnalyticsProperties({
 attempt=null,questIndex=0,gridSize=null,constellationIndex=null,constellationName=null,
 solvedCount=0,questAttemptNumber=1,guidedEnabled=false,autoMarkingEnabled=false
}={},extra={}){
 const activeMs=Number(attempt?.activeDuration);
 return {
  attempt_id:attempt?.attemptId||null,
  attempt_mode:attempt?.mode||"campaign",
  run_index:Math.max(1,(Number(attempt?.resetCount)||0)+1),
  active_seconds:Number.isFinite(activeMs)?Math.round(activeMs/100)/10:null,
  reset_count:Number(attempt?.resetCount)||0,
  assistance_used:!!attempt?.assistanceUsed,
  mistake_committed:!!attempt?.mistakeCommitted,
  qualifying:!!attempt?.qualifying,
  quest_index:questIndex===null?null:Number(questIndex)||0,
  grid_size:Number.isFinite(Number(gridSize))?Number(gridSize):null,
  constellation_index:Number.isFinite(Number(constellationIndex))?Number(constellationIndex):null,
  constellation_name:constellationName||null,
  progress_solved:Number(solvedCount)||0,
  quest_attempt_number:questAttemptNumber===null?null:Math.max(1,Number(questAttemptNumber)||1),
  guided_enabled:!!guidedEnabled,
  auto_marking_enabled:!!autoMarkingEnabled,
  ...extra
 };
}

export function createAnalytics(getClient,environment){
const {localStorage,crypto,location,console}=environment;
const localTestHost=['localhost','127.0.0.1','::1'].includes(location?.hostname);
const trafficType=environment.trafficType||(environment.qaMode?'qa':(localTestHost?'automated_test':'human'));
const testRunId=environment.testRunId||null;
// Optional product analytics requires a separately verified permission. The
// family launch intentionally supplies none; login/QA mode is not permission.
function analyticsAllowed(){try{return environment.analyticsAllowed?.()===true}catch{return false}}
// #1251: audience measurement exempt from consent, limited to AUDIENCE_EVENTS for a
// signed-in account that did not object (the caller decides). One event per attempt
// and name (bounded memory), reduced properties, never an acquisition channel.
function audienceAllowed(){try{return environment.audienceAllowed?.()===true}catch{return false}}
const audienceSent=new Set();
function audienceOnce(name,properties){
 const key=name+'|'+(properties?.attempt_id||'');
 if(!properties?.attempt_id||audienceSent.has(key))return false;
 if(audienceSent.size>=200)audienceSent.clear();
 audienceSent.add(key);return true;
}
function lumenId(key){
 try{let v=localStorage.getItem(key);if(!v){v=(crypto.randomUUID?crypto.randomUUID():Date.now()+"-"+Math.random().toString(36).slice(2));localStorage.setItem(key,v)}return v}catch(e){return Date.now()+"-"+Math.random().toString(36).slice(2)}
}
const lumenAnonymousId=lumenId("lumenAnonymousIdV1");
const sessionKey="lumenAnalyticsSessionV2",timeoutMs=30*60*1000;
let lumenSessionId,lastSessionSeen=0;
function ensureSession(){
 const now=Date.now();
 if(lumenSessionId&&now-lastSessionSeen>=0&&now-lastSessionSeen<timeoutMs){lastSessionSeen=now;return}
 lastSessionSeen=now;
try{
 const previous=JSON.parse(localStorage.getItem(sessionKey)||"null");
 const age=now-Number(previous?.lastSeen||0);
 lumenSessionId=previous&&previous.id&&age>=0&&age<timeoutMs?previous.id:null;
 if(!lumenSessionId)lumenSessionId=(crypto.randomUUID?crypto.randomUUID():now+"-"+Math.random().toString(36).slice(2));
 localStorage.setItem(sessionKey,JSON.stringify({id:lumenSessionId,lastSeen:now}));
}catch(e){lumenSessionId=(crypto.randomUUID?crypto.randomUUID():now+"-"+Math.random().toString(36).slice(2))}
}
function touchSession(){try{localStorage.setItem(sessionKey,JSON.stringify({id:lumenSessionId,lastSeen:Date.now()}))}catch(e){}}
const sessionStartMarker="lumenAnalyticsSessionStartV1";
function shouldTrackSessionStart(){
 try{
  if(localStorage.getItem(sessionStartMarker)===lumenSessionId)return false;
  localStorage.setItem(sessionStartMarker,lumenSessionId);
 }catch(e){}
 return true;
}
async function trackLumenEvent(name,puzzleId=null,properties={}){
 const full=analyticsAllowed();
 const audience=!full&&AUDIENCE_EVENTS.includes(name)&&audienceAllowed();
 if(!full&&!audience)return;
 const lumenSupabase=getClient();
 if(!lumenSupabase||trafficType==="automated_test")return;
 if(audience){
  if(!audienceOnce(name,properties))return;
  let version=null;try{version=environment.version?.()??null}catch{}
  properties={...audienceProperties({app_version:version,...properties},environment.platform?.()),traffic_type:trafficType};
  if(environment.qaMode)properties.qa_mode=environment.qaMode;
  ensureSession();touchSession();
  try{await lumenSupabase.rpc("lumen_track_event",{p_anonymous_id:lumenAnonymousId,p_event_name:name,p_session_id:lumenSessionId,p_puzzle_id:puzzleId,p_properties:properties})}catch(e){console.warn("LUMEN analytics",e)}
  return;
 }
 ensureSession();touchSession();
 if(name==="session_start"&&!shouldTrackSessionStart())return;
 properties={...properties,traffic_type:trafficType};
 if(isAcquisitionQuestEvent(name,properties)){
  const channel=readDiscoveryCampaign(location,environment.referrer);
  if(channel)properties.acquisition_channel=channel;
 }
 if(testRunId)properties.test_run_id=testRunId;
 if(environment.qaMode)properties={...properties,qa_mode:environment.qaMode};
 try{await lumenSupabase.rpc("lumen_track_event",{p_anonymous_id:lumenAnonymousId,p_event_name:name,p_session_id:lumenSessionId,p_puzzle_id:puzzleId,p_properties:properties})}catch(e){console.warn("LUMEN analytics",e)}
}
function captureReferral(){if(!analyticsAllowed())return;const ref=new URLSearchParams(location.search).get("ref");if(!ref)return;const clean=ref.replace(/[^a-zA-Z0-9_-]/g,"").slice(0,64);if(!clean)return;try{localStorage.setItem("lumenReferral",clean)}catch(e){}trackLumenEvent("referral_visit",null,{ref:clean})}
function trackDiscoveryOpen(properties={}){
 if(!analyticsAllowed())return;
 const channel=readDiscoveryCampaign(location,environment.referrer);
 if(channel)return trackLumenEvent('app_opened',null,{...properties,acquisition_channel:channel});
}
// Use the existing share envelope and retention. This subtype records intent.
function trackInviteClick(){return trackLumenEvent('share_result',null,{share_action:'invite_clicked'})}
return {lumenAnonymousId,get lumenSessionId(){return lumenSessionId||null},trackLumenEvent,captureReferral,trackDiscoveryOpen,trackInviteClick};
}

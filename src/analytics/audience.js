// #1251 audience measurement exempt from consent (docs/ANALYTICS_1251.md). Owner
// decision of 6/12/2026, on top of the #1209 audit. Strictly statistical, first party,
// aggregated reporting only; signed-in accounts only (guests are never measured);
// bounded and deduplicated; a per-device opposition in Mon espace stops it.
//
// * P1: the existing attempt_started / attempt_abandoned events, reduced to the
//   properties listed below and marked basis=audience.
// * P2: one attempt_closed item per non-won attempt (closures sent with the screen
//   counters of #1078, idempotent on the attempt).
// * P3: the platform attached to the screen counters of #1078.
export const AUDIENCE_OPT_OUT_KEY='lumenAudienceOptOutV1';
export const AUDIENCE_EVENTS=Object.freeze(['attempt_started','attempt_abandoned']);
export const AUDIENCE_PLATFORMS=Object.freeze(['web','android_app','ios_pwa']);
export const CLOSURE_OUTCOMES=Object.freeze(['abandoned','replaced']);
// The only properties an audience event carries (catalogue identifiers, counters,
// version and platform). Everything else of the historical envelope is dropped.
const AUDIENCE_KEYS=Object.freeze(['attempt_id','attempt_mode','entry_point','reason','stable_quest_id','quest_ordinal',
 'grid_revision','active_seconds','reset_count','assistance_used','mistake_committed','app_version']);
const ID=/^[A-Za-z0-9._:-]{1,80}$/;
const MAX_ACTIVE_SECONDS=6*3600;

// Opposition is per device (no account read, no call). The Global Privacy Control
// signal of the browser counts as an opposition too.
export function audienceOptedOut({storage=globalThis.localStorage,navigator:nav=globalThis.navigator}={}){
 try{if(nav?.globalPrivacyControl===true)return true}catch{}
 try{return storage?.getItem(AUDIENCE_OPT_OUT_KEY)==='1'}catch{return false}
}
export function setAudienceOptOut(optOut,{storage=globalThis.localStorage}={}){
 try{if(optOut)storage?.setItem(AUDIENCE_OPT_OUT_KEY,'1');else storage?.removeItem(AUDIENCE_OPT_OUT_KEY)}catch{}
}

// web: any browser, installed PWA included, except the two cases below.
// android_app: the Android application (TWA, native version or android-app:// launch).
// ios_pwa: Lumen added to the iOS home screen (navigator.standalone).
export function audiencePlatform(win=globalThis,{native=false}={}){
 try{
  if(native||win.LUMEN_NATIVE_APP===true||String(win.document?.referrer||'').startsWith('android-app://'))return 'android_app';
  try{if(win.sessionStorage?.getItem('lumenPlayAppLaunch')==='1')return 'android_app'}catch{}
  const nav=win.navigator||{};
  const ios=/iPhone|iPad|iPod/i.test(nav.userAgent||'')||(nav.platform==='MacIntel'&&nav.maxTouchPoints>1);
  if(ios&&(nav.standalone===true||win.matchMedia?.('(display-mode: standalone)')?.matches))return 'ios_pwa';
 }catch{}
 return 'web';
}

export function audienceProperties(properties={},platform='web'){
 const out={basis:'audience',platform:AUDIENCE_PLATFORMS.includes(platform)?platform:'web'};
 for(const key of AUDIENCE_KEYS){
  const v=properties?.[key];
  if(v===undefined||v===null)continue;
  if(typeof v==='string')out[key]=v.slice(0,80);
  else if(typeof v==='number'&&Number.isFinite(v))out[key]=v;
  else if(typeof v==='boolean')out[key]=v;
 }
 return out;
}

const count=v=>Number.isSafeInteger(v)&&v>=0?Math.min(v,999):0;
// One closure for an attempt that ends without a victory: explicitly abandoned, or
// replaced by another attempt (another quest, a new run). Social challenges and the
// Défi du jour are measured elsewhere (daily_runs) and are not closed here.
export function attemptClosure(attempt,outcome,{now=Date.now(),platform='web',version=null}={}){
 if(!attempt||!CLOSURE_OUTCOMES.includes(outcome)||!ID.test(String(attempt.attemptId||'')))return null;
 if(!['campaign','replay'].includes(attempt.mode||'campaign')||!attempt.startedAt)return null;
 if(['COMPLETED'].includes(attempt.state))return null;
 const ms=Number(attempt.activeDuration);
 const quest=String(attempt.questId??'');
 return {
  attempt_id:attempt.attemptId,
  quest_id:ID.test(quest)?quest:null,
  kind:attempt.mode==='replay'?'replay':'new',
  outcome,
  active_seconds:Number.isFinite(ms)&&ms>=0?Math.min(MAX_ACTIVE_SECONDS,Math.round(ms/1000)):null,
  hints:count(attempt.helpUses?.hint),
  verifies:count(attempt.helpUses?.verify),
  guided:count(attempt.helpUses?.guided),
  mistake:!!attempt.mistakeCommitted,
  closed_at:new Date(now).toISOString(),
  platform:AUDIENCE_PLATFORMS.includes(platform)?platform:'web',
  ...(typeof version==='string'&&version?{version:version.slice(0,40)}:{})
 };
}

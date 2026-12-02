// Shared local/CI inventory. Order retains the existing longest-first schedule.
export const browserSuites=[
  {
    "script": "sky-navigation-browser-tests.mjs",
    "output": "ci-sky-navigation.json",
    "port": 9226
  },
  {
    "script": "learning-browser-tests.mjs",
    "output": "ci-learning.json",
    "port": 9224
  },
  {
    "script": "account-session-browser-tests.mjs",
    "output": "ci-account-session.json",
    "port": 9230
  },
  {
    "script": "browser-tests.mjs",
    "output": "ci-browser.json",
    "port": 9222
  },
  {
    "script": "iau-completion-browser-tests.mjs",
    "output": "ci-iau-completion.json",
    "port": 9240
  },
  {
    "script": "first-welcome-browser-tests.mjs",
    "output": "ci-first-welcome.json",
    "port": 9237
  },
  {
    "script": "canonical-replay-browser-tests.mjs",
    "output": "ci-canonical-replay.json",
    "port": 9227
  },
  {
    "script": "campaign-resume-browser-tests.mjs",
    "output": "ci-campaign-resume.json",
    "port": 9231
  },
  {
    "script": "ux-lot-browser-tests.mjs",
    "output": "ci-ux-lot.json",
    "port": 9236
  },
  {
    "script": "late-game-browser-tests.mjs",
    "output": "ci-late-game.json",
    "port": 9225
  },
  {
    "script": "ranking-browser-tests.mjs",
    "output": "ci-ranking.json",
    "port": 9252
  },
  {
    "script": "official-time-browser-tests.mjs",
    "output": "ci-official-time.json",
    "port": 9253
  },
  {
    "script": "victory-layout-browser-tests.mjs",
    "output": "ci-victory-layout.json",
    "port": 9254
  },
  {
    "script": "victory-pending-browser-tests.mjs",
    "output": "ci-victory-pending.json",
    "port": 9257
  },
  {
    "script": "landscape-layout-browser-tests.mjs",
    "output": "ci-landscape-layout.json",
    "port": 9267
  },
  {
    "script": "offline-network-browser-tests.mjs",
    "output": "ci-offline-network.json",
    "port": 9266
  },
  {
    "script": "account-switch-browser-tests.mjs",
    "output": "ci-account-switch.json",
    "port": 9258
  },
  {
    "script": "analytics-admin-browser-tests.mjs",
    "output": "ci-analytics-admin.json",
    "port": 9259
  },
  {
    "script": "admin-preview-browser-tests.mjs",
    "output": "ci-admin-preview.json",
    "port": 9260
  },
  {
    "script": "learning-coach-placement-browser-tests.mjs",
    "output": "ci-learning-coach.json",
    "port": 9255
  },
  {
    "script": "quest-review-browser-tests.mjs",
    "output": "ci-quest-review.json",
    "port": 9256
  },
  {
    "script": "adventure-mastery-browser-tests.mjs",
    "output": "ci-adventure-mastery.json",
    "port": 9245
  },
  {
    "script": "adventure-05-browser-tests.mjs",
    "output": "ci-adventure-05.json",
    "port": 9239
  },
  {
    "script": "sky-return-browser-tests.mjs",
    "output": "ci-sky-return.json",
    "port": 9251
  },
  {
    "script": "offline-hint-network-browser-tests.mjs",
    "output": "ci-offline-hint-network.json",
    "port": 9243
  },
  {
    "script": "offline-hint-purchase-browser-tests.mjs",
    "output": "ci-offline-hint.json",
    "port": 9242
  },
  {
    "script": "ux-cleanup-tests.mjs",
    "output": "ci-ux.json",
    "port": 9223
  },
  {
    "script": "drag-cascade-browser-tests.mjs",
    "output": "ci-drag-cascade.json",
    "port": 9244
  },
  {
    "script": "cloud-reset-browser-tests.mjs",
    "output": "ci-cloud-reset.json",
    "port": 9250
  },
  {
    "script": "service-worker-update-browser-tests.mjs",
    "output": "ci-pwa-update.json",
    "port": 9232
  },
  {
    "script": "iau-completion-cloud-browser-tests.mjs",
    "output": "ci-iau-completion-cloud.json",
    "port": 9241
  },
  {
    "script": "incident-investigation-browser-tests.mjs",
    "output": "ci-incident-investigation.json",
    "port": 9235
  },
  {
    "script": "personal-records-browser-tests.mjs",
    "output": "ci-personal-records.json",
    "port": 9238
  },
  {
    "script": "landing-browser-tests.mjs",
    "output": "ci-landing.json",
    "port": 9261
  },
  {
    "script": "install-request-browser-tests.mjs",
    "output": "ci-install-request.json",
    "port": 9262
  },
  {
    "script": "desktop-layout-browser-tests.mjs",
    "output": "ci-desktop-layout.json",
    "port": 9263
  },
  {
    "script": "credits-browser-tests.mjs",
    "output": "ci-credits.json",
    "port": 9264
  },
  {
    "script": "owned-adventure-browser-tests.mjs",
    "output": "ci-owned-adventure.json",
    "port": 9265
  },
  {
    "script": "play-review-navigation-browser-tests.mjs",
    "output": "ci-play-review-navigation.json",
    "port": 9268
  },
  {
    "script": "abandon-attempt-browser-tests.mjs",
    "output": "ci-abandon-attempt.json",
    "port": 9269
  },
  {
    "script": "lumen-dialog-browser-tests.mjs",
    "output": "ci-lumen-dialog.json",
    "port": 9270
  },
  {
    "script": "menu-pause-browser-tests.mjs",
    "output": "ci-menu-pause.json",
    "port": 9271
  },
  {
    "script": "circles-browser-tests.mjs",
    "output": "ci-circles.json",
    "port": 9272
  },
  {
    "script": "es-journeys-browser-tests.mjs",
    "output": "ci-es-journeys.json",
    "port": 9273
  },
  {
    "script": "my-space-browser-tests.mjs",
    "output": "ci-my-space.json",
    "port": 9274
  },
  {
    "script": "beta-feedback-browser-tests.mjs",
    "output": "ci-beta-feedback.json",
    "port": 9275
  },
  {
    "script": "tap-jitter-browser-tests.mjs",
    "output": "ci-tap-jitter.json",
    "port": 9276
  },
  {
    "script": "v2-sky-browser-tests.mjs",
    "output": "ci-v2-sky.json",
    "port": 9277
  },
  {"script":"v2-competition-browser-tests.mjs","output":"ci-v2-competition.json","port":9278},
  {"script":"v2-notifications-browser-tests.mjs","output":"ci-v2-notifications.json","port":9279},
  {"script":"v2-week-chrono-browser-tests.mjs","output":"ci-v2-week-chrono.json","port":9280},
  {"script":"quest-parity-browser-tests.mjs","output":"ci-quest-parity.json","port":9281}
];

// #1039: measured duration of each suite in the CI browser jobs, in seconds (mean of
// the complete runs 46684585262 and 46821690196). It only orders the queue inside a
// job: the longest suite starts first, so the two browsers of a job finish closer
// together. It never selects, skips or moves a suite to another job.
export const browserSuiteSeconds={
 "sky-navigation-browser-tests.mjs":200,
 "learning-browser-tests.mjs":205,
 "account-session-browser-tests.mjs":148,
 "browser-tests.mjs":76,
 "iau-completion-browser-tests.mjs":72,
 "first-welcome-browser-tests.mjs":57,
 "canonical-replay-browser-tests.mjs":164,
 "campaign-resume-browser-tests.mjs":46,
 "ux-lot-browser-tests.mjs":60,
 "late-game-browser-tests.mjs":34,
 "ranking-browser-tests.mjs":42,
 "official-time-browser-tests.mjs":20,
 "victory-layout-browser-tests.mjs":32,
 "victory-pending-browser-tests.mjs":8,
 "landscape-layout-browser-tests.mjs":16,
 "offline-network-browser-tests.mjs":32,
 "account-switch-browser-tests.mjs":31,
 "analytics-admin-browser-tests.mjs":19,
 "admin-preview-browser-tests.mjs":4,
 "learning-coach-placement-browser-tests.mjs":22,
 "quest-review-browser-tests.mjs":33,
 "adventure-mastery-browser-tests.mjs":36,
 "adventure-05-browser-tests.mjs":27,
 "sky-return-browser-tests.mjs":11,
 "offline-hint-network-browser-tests.mjs":6,
 "offline-hint-purchase-browser-tests.mjs":7,
 "ux-cleanup-tests.mjs":15,
 "drag-cascade-browser-tests.mjs":8,
 "cloud-reset-browser-tests.mjs":15,
 "service-worker-update-browser-tests.mjs":10,
 "iau-completion-cloud-browser-tests.mjs":7,
 "incident-investigation-browser-tests.mjs":11,
 "personal-records-browser-tests.mjs":8,
 "landing-browser-tests.mjs":16,
 "install-request-browser-tests.mjs":24,
 "desktop-layout-browser-tests.mjs":25,
 "credits-browser-tests.mjs":2,
 "owned-adventure-browser-tests.mjs":10,
 "play-review-navigation-browser-tests.mjs":8,
 "abandon-attempt-browser-tests.mjs":15,
 "lumen-dialog-browser-tests.mjs":10,
 "menu-pause-browser-tests.mjs":18,
 "circles-browser-tests.mjs":9,
 "es-journeys-browser-tests.mjs":90,
 "my-space-browser-tests.mjs":45,
 "beta-feedback-browser-tests.mjs":10,
 "tap-jitter-browser-tests.mjs":11,
 "v2-sky-browser-tests.mjs":104,
 "v2-competition-browser-tests.mjs":52,
 "v2-notifications-browser-tests.mjs":14,
 "v2-week-chrono-browser-tests.mjs":35,
 "quest-parity-browser-tests.mjs":51
};
// A suite without a measure runs first: an unknown duration must not end a job alone.
export function longestFirst(suites,seconds=browserSuiteSeconds){
 const cost=suite=>seconds[suite.script]??Infinity;
 return suites.map((suite,index)=>({suite,index})).sort((a,b)=>cost(b.suite)-cost(a.suite)||a.index-b.index).map(entry=>entry.suite);
}
// #1039: three jobs of equal measured work instead of a split by rank in the list.
// Deterministic for a given inventory and table: the longest remaining suite goes to
// the least loaded job. Every suite lands in exactly one job; an unmeasured suite
// counts as an average one.
export function balancedLots(suites,count,seconds=browserSuiteSeconds){
 const known=suites.map(suite=>seconds[suite.script]).filter(Number.isFinite);
 const average=known.length?known.reduce((sum,value)=>sum+value,0)/known.length:1;
 const lots=Array.from({length:count},()=>[]),load=Array(count).fill(0);
 for(const suite of longestFirst(suites,seconds)){
  const target=load.indexOf(Math.min(...load));
  lots[target].push(suite);load[target]+=seconds[suite.script]??average;
 }
 return lots;
}

// #744: a presentation-page-only pull request (scripts/ci-scope.mjs) runs only the page
// suite, on the first shard; any other value is rejected rather than reducing coverage.
const LANDING_SUITE='landing-browser-tests.mjs';
function qualityScope(env){
 const scope=env.LUMEN_QUALITY_SCOPE||'full';
 if(!['full','docs','landing'].includes(scope))throw Error('Unknown LUMEN_QUALITY_SCOPE: '+scope);
 return scope;
}

export function selectQualityPlan(args=[],env=process.env) {
 const landing=qualityScope(env)==='landing';
 if(args.length===0)return {phase:'full',shard:null,scope:landing?'landing':'full',suites:landing?browserSuites.filter(s=>s.script===LANDING_SUITE):browserSuites.filter(s=>env.LUMEN_RUN_LEARNING_BROWSER!=='false'||s.script!=='learning-browser-tests.mjs')};
 if(args.length===1&&args[0]==='--node-only')return {phase:'node',shard:null,scope:landing?'landing':'full',suites:[]};
 const match=args.length===1&&/^--browser-shard=([1-3])\/3$/.exec(args[0]);
 if(!match)throw Error('Usage: quality-gate.mjs [--node-only | --browser-shard=1/3|2/3|3/3]');
 const index=Number(match[1])-1;
 if(landing)return {phase:'browser',shard:match[1]+'/3',scope:'landing',suites:index===0?browserSuites.filter(s=>s.script===LANDING_SUITE):[]};
 // Assign before optional learning selection so the other shards stay stable.
 return {phase:'browser',shard:match[1]+'/3',suites:balancedLots(browserSuites,3)[index].filter(s=>env.LUMEN_RUN_LEARNING_BROWSER!=='false'||s.script!=='learning-browser-tests.mjs')};
}

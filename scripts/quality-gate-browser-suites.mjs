// `shard` places a suite where there is time left; otherwise its position decides.
// Shared local/CI inventory. Order retains the existing longest-first schedule.
export const browserSuites=[
  {
    "script": "sky-navigation-browser-tests.mjs",
    "output": "ci-sky-navigation.json",
    "port": 9226,
    "env": {"LUMEN_SKY_PART": "360"}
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
    "port": 9274,
    "shard": 1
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
  {"script":"player-duels-browser-tests.mjs","output":"ci-player-duels.json","port":9301},
  {"script":"v2-notifications-browser-tests.mjs","output":"ci-v2-notifications.json","port":9279},
  {"script":"v2-week-chrono-browser-tests.mjs","output":"ci-v2-week-chrono.json","port":9280,"shard":2},
  {"script":"v2-morning-recap-browser-tests.mjs","output":"ci-v2-morning-recap.json","port":9284},
  {"script":"v2-recap-resume-browser-tests.mjs","output":"ci-v2-recap-resume.json","port":9295},
  {"script":"v2-sky-guide-browser-tests.mjs","output":"ci-v2-sky-guide.json","port":9285},
  {"script":"voyager-browser-tests.mjs","output":"ci-voyager.json","port":9286,"shard":2},
  {"script":"nav-preview-browser-tests.mjs","output":"ci-nav-preview.json","port":9305,"shard":3},
  {"script":"right-click-erase-browser-tests.mjs","output":"ci-right-click-erase.json","port":9306,"shard":3},
  {"script":"packed-storage-browser.mjs","output":"ci-packed-storage.json","port":9293},
  {"script":"quest-parity-browser-tests.mjs","output":"ci-quest-parity.json","port":9281},
  {"script":"qa-scenarios-browser-tests.mjs","output":"ci-qa-scenarios.json","port":9282},
  {"script":"cockpit-central-browser-tests.mjs","output":"ci-cockpit-central.json","port":9283},
  {"script":"cockpit-operations-browser-tests.mjs","output":"ci-cockpit-operations.json","port":9291},
  {"script":"expansion-sky-browser-tests.mjs","output":"ci-expansion-sky.json","port":9292},
  {"script":"guest-ranking-browser.mjs","output":"ci-guest-ranking.json","port":9294},
  {"script":"no-error-badge-browser-tests.mjs","output":"ci-no-error-badge.json","port":9296},
  {"script":"opening-recovery-browser-tests.mjs","output":"ci-opening-recovery.json","port":9297},
  {"script":"v2-notification-settings-browser-tests.mjs","output":"ci-v2-notification-settings.json","port":9298},
  {"script":"daily-skins-browser-tests.mjs","output":"ci-daily-skins.json","port":9299},
  {
    "script": "smart-link-browser-tests.mjs",
    "output": "ci-smart-link.json",
    "port": 9300
  },
  {"script":"sky-navigation-390-browser-tests.mjs","output":"ci-sky-navigation-390.json","port":9302,"shard":2},
  {"script":"sky-navigation-1440-browser-tests.mjs","output":"ci-sky-navigation-1440.json","port":9303,"shard":3},
  {"script":"prepared-languages-browser-tests.mjs","output":"ci-prepared-languages.json","port":9304}
];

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
 return {phase:'browser',shard:match[1]+'/3',suites:browserSuites.filter((s,i)=>(s.shard??i%3+1)===index+1).filter(s=>env.LUMEN_RUN_LEARNING_BROWSER!=='false'||s.script!=='learning-browser-tests.mjs')};
}

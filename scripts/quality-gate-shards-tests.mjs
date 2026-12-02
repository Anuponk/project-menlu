import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {browserSuites, selectQualityPlan,browserSuiteSeconds,longestFirst,balancedLots} from './quality-gate-browser-suites.mjs';
import {assertQualityResults} from './quality-gate-result.mjs';

import {nodeSuites,selectNodeSuites} from './quality-gate-suites.mjs';

test('PR quality delegates only exact duplicate Node suites to required cloud checks', () => {
 const readWorkflow=name=>readFileSync(new URL('../.github/workflows/'+name+'.yml',import.meta.url),'utf8');
 const cloudChecks=['cloud-persistence-contract','cloud-reconciliation-matrix'].map(readWorkflow);
 const requiredSuites=cloudChecks.flatMap(workflow=>[...workflow.matchAll(/^\s*(?:run:\s*)?node scripts\/([^\s]+\.mjs)\s*$/gm)].map(match=>match[1]));
 const local=nodeSuites;
 const pr=selectNodeSuites('full',{LUMEN_PR_CLOUD_CHECKS:'true'});
 const duplicates=local.filter(suite=>requiredSuites.includes(suite));
 assert.equal(duplicates.length,10);
 assert.deepEqual(pr,local.filter(suite=>!duplicates.includes(suite)));
 assert.deepEqual(selectNodeSuites('full',{}),local);
 assert.deepEqual(selectNodeSuites('landing',{LUMEN_PR_CLOUD_CHECKS:'true'}),['landing-seo-tests.mjs']);
 assert.match(readWorkflow('quality'),/^\s+LUMEN_PR_CLOUD_CHECKS: 'true'$/m);
});

test('presentation-only CI schedules one browser runner and full CI schedules three', () => {
 const workflow=readFileSync(new URL('../.github/workflows/quality.yml',import.meta.url),'utf8');
 assert.ok(workflow.includes("${{ fromJSON(needs.prepare.outputs.scope == 'landing' && '[1]' || '[1,2,3]') }}"));
});

test('three CI shards cover the local browser inventory exactly once', () => {
 const local=selectQualityPlan([],{});
 assert.equal(local.phase,'full');
 assert.equal(local.suites.length,52);
 const shards=[1,2,3].map(i=>selectQualityPlan([`--browser-shard=${i}/3`],{}));
 const selected=shards.flatMap(plan=>plan.suites.map(s=>s.script));
 assert.equal(new Set(selected).size,52);
 assert.deepEqual(selected.sort(),local.suites.map(s=>s.script).sort());
 for(const field of ['script','output','port'])assert.equal(new Set(browserSuites.map(s=>s[field])).size,browserSuites.length);
 for(const shard of shards)assert.equal(shard.phase,'browser');
 assert.deepEqual(selectQualityPlan(['--node-only'],{}).suites,[]);
});

test('#1039: longest-first only reorders a job, it never drops, adds or moves a suite', () => {
 for(const i of [1,2,3]){
  const plan=selectQualityPlan([`--browser-shard=${i}/3`],{}).suites,ordered=longestFirst(plan);
  assert.deepEqual(ordered.map(s=>s.script).sort(),plan.map(s=>s.script).sort());
  assert.equal(ordered.length,plan.length);
  const costs=ordered.map(s=>browserSuiteSeconds[s.script]);
  assert.deepEqual(costs,[...costs].sort((a,b)=>b-a),'descending measured duration in shard '+i);
 }
 // Every listed suite is measured, and the table names no suite outside the inventory.
 assert.deepEqual(Object.keys(browserSuiteSeconds).sort(),browserSuites.map(s=>s.script).sort());
 for(const value of Object.values(browserSuiteSeconds))assert.ok(Number.isFinite(value)&&value>0);
 // A suite that was never measured runs first; equal durations keep the listed order.
 const sample=[{script:'a'},{script:'new'},{script:'b'},{script:'c'}];
 assert.deepEqual(longestFirst(sample,{a:5,b:9,c:5}).map(s=>s.script),['new','b','a','c']);
 assert.deepEqual(sample.map(s=>s.script),['a','new','b','c'],'the plan itself is not mutated');
});

test('#1039: the three jobs carry equal measured work and each suite exactly once', () => {
 const lots=balancedLots(browserSuites,3);
 assert.deepEqual(lots.flat().map(s=>s.script).sort(),browserSuites.map(s=>s.script).sort());
 assert.equal(new Set(lots.flat().map(s=>s.script)).size,browserSuites.length);
 const load=lots.map(lot=>lot.reduce((sum,s)=>sum+browserSuiteSeconds[s.script],0));
 assert.ok(Math.max(...load)-Math.min(...load)<=10,'balanced within ten seconds: '+load.join(' / '));
 // The split by rank it replaces was uneven; the gain must stay measurable.
 const byRank=[0,1,2].map(i=>browserSuites.filter((s,rank)=>rank%3===i).reduce((sum,s)=>sum+browserSuiteSeconds[s.script],0));
 assert.ok(Math.max(...load)<Math.max(...byRank));
 assert.deepEqual(balancedLots(browserSuites,3),lots,'deterministic');
 for(const i of [1,2,3])assert.deepEqual(selectQualityPlan([`--browser-shard=${i}/3`],{}).suites,lots[i-1]);
 // An unmeasured suite is still assigned once and does not break the balance.
 const sample=balancedLots([{script:'a'},{script:'b'},{script:'new'},{script:'c'}],2,{a:10,b:8,c:2});
 assert.deepEqual(sample.flat().map(s=>s.script).sort(),['a','b','c','new']);
});

test('learning selection preserves exactly the same omission in local and CI modes', () => {
 const env={LUMEN_RUN_LEARNING_BROWSER:'false'};
 const local=selectQualityPlan([],env).suites.map(s=>s.script);
 const ci=[1,2,3].flatMap(i=>selectQualityPlan([`--browser-shard=${i}/3`],env).suites.map(s=>s.script));
 assert.equal(local.length,51);
 assert(!ci.includes('learning-browser-tests.mjs'));
 assert.deepEqual(ci.sort(),local.sort());
});

test('#744: a presentation-page-only PR runs only the page suite, on shard 1', () => {
 const env={LUMEN_QUALITY_SCOPE:'landing'};
 assert.deepEqual(selectQualityPlan([],env).suites.map(s=>s.script),['landing-browser-tests.mjs']);
 assert.deepEqual([1,2,3].map(i=>selectQualityPlan([`--browser-shard=${i}/3`],env).suites.map(s=>s.script)),[['landing-browser-tests.mjs'],[],[]]);
 assert.equal(selectQualityPlan(['--node-only'],env).scope,'landing');
 for(const scope of [undefined,'full','docs'])assert.equal(selectQualityPlan([],{LUMEN_QUALITY_SCOPE:scope}).suites.length,52,'Full inventory for '+scope);
 assert.throws(()=>selectQualityPlan([],{LUMEN_QUALITY_SCOPE:'everything-skipped'}),/Unknown LUMEN_QUALITY_SCOPE/);
});

test('invalid or mixed invocations fail instead of silently reducing coverage', () => {
 for(const args of [['--node-onyl'],['--browser-shard=0/3'],['--browser-shard=4/3'],['--browser-shard=1/2'],['--browser-shard=1.5/3'],['--node-only','--browser-shard=1/3']])assert.throws(()=>selectQualityPlan(args,{}));
});

test('required quality rejects failure, cancellation, skipped or missing execution', () => {
 const good={prepare:'success',runFull:'true',node:'success',browser:'success'};
 assert.doesNotThrow(()=>assertQualityResults(good));
 for(const key of ['prepare','node','browser'])for(const result of ['failure','cancelled','skipped',undefined])assert.throws(()=>assertQualityResults({...good,[key]:result}));
 for(const runFull of ['',undefined,'unexpected'])assert.throws(()=>assertQualityResults({...good,runFull}));
});

test('only a successful explicit docs classification permits skipped runtime jobs', () => {
 const docs={prepare:'success',runFull:'false',node:'skipped',browser:'skipped'};
 assert.doesNotThrow(()=>assertQualityResults(docs));
 for(const key of ['node','browser'])for(const result of ['failure','cancelled',undefined])assert.throws(()=>assertQualityResults({...docs,[key]:result}));
 assert.throws(()=>assertQualityResults({...docs,prepare:'failure'}));
});

test('invalid CLI invocation fails and replaces stale reports in the isolated output directory',()=>{
 const directory=mkdtempSync(path.join(tmpdir(),'lumen-quality-shard-test-'));
 try{
  const stale=path.join(directory,browserSuites[0].output);
  writeFileSync(stale,'{"ok":true}');
  const result=spawnSync(process.execPath,[fileURLToPath(new URL('./quality-gate.mjs',import.meta.url)),'--browser-shard=4/3'],{
   env:{...process.env,LUMEN_VALIDATION_DIR:directory},encoding:'utf8'});
  if(result.error)throw result.error;
  assert.equal(result.status,1,result.stderr);
  const report=JSON.parse(readFileSync(path.join(directory,'ci-quality-summary.json'),'utf8'));
  assert.equal(report.ok,false);
  assert.match(report.error,/Usage/);
  assert.deepEqual(report.suites,[]);
  assert.equal(existsSync(stale),false);
 }finally{rmSync(directory,{recursive:true,force:true})}
});

test('the checked CI browser inventory retains all prior suites and Play review',()=>{
 assert.deepEqual(browserSuites.map(s=>s.script).sort(),[
  "abandon-attempt-browser-tests.mjs",
  "account-session-browser-tests.mjs",
  "account-switch-browser-tests.mjs",
  "admin-preview-browser-tests.mjs",
  "adventure-05-browser-tests.mjs",
  "adventure-mastery-browser-tests.mjs",
  "analytics-admin-browser-tests.mjs",
  "beta-feedback-browser-tests.mjs",
  "browser-tests.mjs",
  "campaign-resume-browser-tests.mjs",
  "canonical-replay-browser-tests.mjs",
  "circles-browser-tests.mjs",
  "cloud-reset-browser-tests.mjs",
  "credits-browser-tests.mjs",
  "desktop-layout-browser-tests.mjs",
  "drag-cascade-browser-tests.mjs",
  "es-journeys-browser-tests.mjs",
  "first-welcome-browser-tests.mjs",
  "iau-completion-browser-tests.mjs",
  "iau-completion-cloud-browser-tests.mjs",
  "incident-investigation-browser-tests.mjs",
  "install-request-browser-tests.mjs",
  "landing-browser-tests.mjs",
  "landscape-layout-browser-tests.mjs",
  "late-game-browser-tests.mjs",
  "learning-browser-tests.mjs",
  "learning-coach-placement-browser-tests.mjs",
  "lumen-dialog-browser-tests.mjs",
  "menu-pause-browser-tests.mjs",
  "my-space-browser-tests.mjs",
  "official-time-browser-tests.mjs",
  "offline-hint-network-browser-tests.mjs",
  "offline-hint-purchase-browser-tests.mjs",
  "offline-network-browser-tests.mjs",
  "owned-adventure-browser-tests.mjs",
  "personal-records-browser-tests.mjs",
  "play-review-navigation-browser-tests.mjs",
  "quest-parity-browser-tests.mjs",
  "quest-review-browser-tests.mjs",
  "ranking-browser-tests.mjs",
  "service-worker-update-browser-tests.mjs",
  "sky-navigation-browser-tests.mjs",
  "sky-return-browser-tests.mjs",
  "tap-jitter-browser-tests.mjs",
  "ux-cleanup-tests.mjs",
  "ux-lot-browser-tests.mjs",
  "v2-competition-browser-tests.mjs",
  "v2-notifications-browser-tests.mjs",
  "v2-sky-browser-tests.mjs",
  "v2-week-chrono-browser-tests.mjs",
  "victory-layout-browser-tests.mjs",
  "victory-pending-browser-tests.mjs"
]);
});

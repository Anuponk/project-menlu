// #522 residual audit (20/11/2026): parity matrix between a historical quest
// (legacyIndex), a recent canonical quest and an artificial quest appended in a
// fixture. Pure projections only: no server receipt, no player data.
// Business rules must match; storage keys are a documented compatibility adapter.
import test from 'node:test';
import assert from 'node:assert/strict';
import {canonicalQuestList} from '../src/campaign/canonical-quests.js';
import {applyQuestVictory} from '../src/campaign/quest-victory.js';
import {questRewardDefinition} from '../src/campaign/quest-rewards.js';
import {questLearningRules,questPerformanceRecord,QUEST_MILESTONES} from '../src/campaign/quest-rules.js';
import {speedTargetSeconds,badgeCooldownRemaining,BADGE_COOLDOWN_MS} from '../src/campaign/performance.js';
import {recordQualifyingStart,qualifyingStartedAt} from '../src/campaign/qualification-window.js';
import {sameCloudProfile} from '../src/persistence/cloud-profile.js';
import {catalogueQuestDecision,questCompleted} from '../src/campaign/catalogue-access.js';

const all=canonicalQuestList();
const historical=all.find(q=>q.legacyIndex!==null&&q.ordinal>QUEST_MILESTONES.discovery&&!q.rewards.bonus);
// A stable quest whose grid was replaced: its record carries the grid revision. (The
// Chapter II quests, published at their first revision, write none.)
const recent=all.filter(q=>q.legacyIndex===null&&!q.rewards.bonus&&q.gridRevision>1).at(-1);
// A future quest needs only data: same shape as the recent quest, new identity.
// It continues the last published constellation, so no pack opens on it.
const last=all.at(-1);
const artificial=Object.freeze({...recent,packId:last.packId,constellationId:last.constellationId,id:'fixture-future-q001',ordinal:all.length+1,position:last.position+1,
 rewards:Object.freeze({...recent.rewards})});
const withArtificial=[...all,artificial];
const blank=()=>({solved:{},performances:{},stars:{},challenges:{},xp:0,shards:0,canonicalQuestState:{},noHint:{}});
const facts=(over={})=>({seconds:40,hintUsed:false,assistanceUsed:false,mistakeCommitted:false,challengeFailed:false,qualifying:true,
 qualifiedDay:'2026-11-20',qualifiedAt:'2026-11-20T10:00:00.000Z',...over});
// Rule-level view of a victory, independent of the storage representation.
function businessOutcome(quest,over){
 const progress=blank(),result=applyQuestVictory(progress,quest,facts(over));
 return {firstCompletion:result.firstCompletion,stars:result.stars,xp:progress.xp,shards:progress.shards,
  badges:result.savedPerformance.badges,dailyQualified:result.dailyQualified,completed:questCompleted(quest,progress)};
}

test('fixtures cover three quest origins',()=>{
 assert.ok(historical&&recent&&artificial);
 assert.notEqual(historical.legacyIndex,null);assert.equal(recent.legacyIndex,null);assert.equal(artificial.legacyIndex,null);
 assert.equal(withArtificial.filter(q=>q.id===artificial.id).length,1);
});

test('rewards come from quest data for every published quest, whatever its origin',()=>{
 for(const quest of all){
  const progress=blank(),result=applyQuestVictory(progress,quest,facts({seconds:1}));
  assert.equal(result.stars,quest.rewards.stars,quest.id+' stars');
  const bonus=quest.rewards.bonus;
  assert.deepEqual(Object.keys(progress.stars),bonus?[bonus.id]:[],quest.id+' bonus');
  assert.equal(progress.xp,15+(bonus?25:0),quest.id+' xp');
  assert.equal(questRewardDefinition(quest),quest.rewards,quest.id+' definition');
 }
});

test('same facts give the same badges, XP, stars rule and completion for historical, recent and artificial quests',()=>{
 for(const over of [{},{hintUsed:true,assistanceUsed:true},{mistakeCommitted:true},{seconds:200},{qualifying:false}]){
  const label=JSON.stringify(over);
  const [h,r,a]=[historical,recent,artificial].map(q=>businessOutcome(q,over));
  for(const outcome of [h,r,a]){assert.equal(outcome.firstCompletion,true,label);assert.equal(outcome.completed,true,label)}
  assert.deepEqual(h.badges,r.badges,label+' badges historical/recent');
  assert.deepEqual(a.badges,r.badges,label+' badges artificial/recent');
  assert.equal(h.xp,r.xp,label+' xp');assert.equal(a.xp,r.xp,label+' xp');
  assert.equal(h.shards,r.shards,label);assert.equal(h.dailyQualified,r.dailyQualified,label);
  assert.equal(a.stars,artificial.rewards.stars,label);assert.equal(h.stars,historical.rewards.stars,label);
 }
});

test('replay never grants a second first-completion reward, for any origin',()=>{
 for(const quest of [historical,recent,artificial]){
  const progress=blank();applyQuestVictory(progress,quest,facts());
  const xp=progress.xp,shards=progress.shards;
  const again=applyQuestVictory(progress,quest,facts({seconds:20}));
  assert.equal(again.firstCompletion,false,quest.id);assert.equal(again.stars,0,quest.id);
  assert.equal(progress.xp,xp,quest.id);assert.equal(progress.shards,shards,quest.id);
 }
});

test('learning rules depend on the visible ordinal only',()=>{
 assert.deepEqual(questLearningRules(artificial.ordinal),questLearningRules(recent.ordinal));
 assert.deepEqual(questLearningRules(historical.ordinal),questLearningRules(Math.max(historical.ordinal,QUEST_MILESTONES.discovery+1)));
});

test('an appended quest is reached by the same access rules without engine changes',()=>{
 const context={signedIn:true,cloudReady:true,packAllowed:true};
 const progress=blank();
 // Complete every quest of the pack except the last published one.
 for(const quest of all.filter(q=>q.packId===last.packId&&q.id!==last.id))applyQuestVictory(progress,quest,facts());
 assert.equal(catalogueQuestDecision(last,progress,withArtificial,context).status,'ready');
 assert.equal(catalogueQuestDecision(artificial,progress,withArtificial,context).status,'prerequisite','follows its predecessor');
 applyQuestVictory(progress,last,facts());
 const next=catalogueQuestDecision(artificial,progress,withArtificial,context);
 assert.deepEqual(next,{status:'ready',reason:'sequential'});
 applyQuestVictory(progress,artificial,facts());
 assert.deepEqual(catalogueQuestDecision(artificial,progress,withArtificial,context),{status:'ready',reason:'replay'});
 // #1365: no account rule beyond discovery, whatever the origin; the order still holds.
 assert.equal(catalogueQuestDecision(artificial,blank(),withArtificial,{...context,signedIn:false}).status,'prerequisite');
});

// Documented compatibility adapter (#522 category 1): historical completions
// keep their legacy keys so old saves, receipts and server rows stay readable.
test('storage keys differ only through the documented compatibility adapter',()=>{
 const h=blank();applyQuestVictory(h,historical,facts());
 assert.equal(h.solved[historical.legacyIndex],1);assert.equal(h.noHint[historical.legacyIndex],1);
 assert.deepEqual(h.canonicalQuestState,{},'historical quests never write the canonical zone');
 for(const quest of [recent,artificial]){
  const c=blank();applyQuestVictory(c,quest,facts());
  assert.deepEqual(c.solved,{});assert.deepEqual(c.noHint,{});
  assert.equal(c.canonicalQuestState[quest.id].solved,true);
 }
});

// ---- #522, matrix of 01/12/2026 on the current catalogue: navigation, assistance,
// chronometer, qualification window, resume and synchronisation, for a historical
// quest, a stable-identifier quest and a simulated insertion. Pure projections only.
const context={signedIn:true,cloudReady:true,packAllowed:true};
const origins=[['historical',historical],['stable',recent],['inserted',artificial]];
const won=(quest,over)=>{const progress=blank();const result=applyQuestVictory(progress,quest,facts(over));return {progress,result,record:questPerformanceRecord(quest,progress)}};

test('navigation: a won predecessor opens the next quest the same way over the whole catalogue',()=>{
 const progress=blank(),early={};
 for(let i=0;i<withArtificial.length-1;i++){
  const previous=withArtificial[i],next=withArtificial[i+1];
  const before=catalogueQuestDecision(next,progress,withArtificial,context);
  applyQuestVictory(progress,previous,facts());
  assert.deepEqual(catalogueQuestDecision(next,progress,withArtificial,context),{status:'ready',reason:'sequential'},previous.id+' → '+next.id);
  if(before.status==='prerequisite')assert.equal(before.questId,previous.id,next.id+' waits for its direct predecessor');
  else{
   assert.equal(before.status,'ready',next.id);
   (early[before.reason]??=[]).push({previous,next});
  }
 }
 // Reaching a quest before its predecessor is never an effect of the engine chosen:
 // a new pack opens on its first quest (business rule), and two named compatibility
 // reasons keep what earlier publications had already opened to players.
 assert.deepEqual(Object.keys(early).sort(),['historical-access','preserved-frontier','sequential']);
 for(const {previous,next} of early.sequential)assert.notEqual(previous.packId,next.packId,next.id+' opens its pack');
 for(const {previous,next} of early['preserved-frontier']){
  assert.notEqual(next.legacyIndex,null,next.id+' was already published');assert.equal(previous.legacyIndex,null,previous.id+' was inserted before it');
 }
 // The simulated insertion gets no compatibility shortcut.
 assert.ok(!Object.values(early).flat().some(pair=>pair.next.id===artificial.id));
});

test('assistance and chronometer: same thresholds and same badges for the three origins',()=>{
 assert.equal(new Set([historical,recent,artificial].map(q=>speedTargetSeconds(q.legacyIndex??q.ordinal-1))).size,1);
 for(const over of [{seconds:59},{seconds:60},{seconds:59,assistanceUsed:true},{seconds:59,hintUsed:true,assistanceUsed:true},{seconds:59,mistakeCommitted:true}]){
  const [h,s,a]=origins.map(([,quest])=>won(quest,over).result.savedPerformance);
  assert.deepEqual(s.badges,h.badges,JSON.stringify(over));assert.deepEqual(a.badges,h.badges,JSON.stringify(over));
  assert.deepEqual(s.run,h.run,JSON.stringify(over));assert.deepEqual(a.run,h.run,JSON.stringify(over));
 }
 assert.equal(won(historical,{seconds:59}).result.savedPerformance.badges.speed,true,'under the minute');
 assert.equal(won(recent,{seconds:60}).result.savedPerformance.badges.speed,false,'the minute itself is too late');
 for(const [,quest] of origins)assert.deepEqual(questLearningRules(quest.ordinal),questLearningRules(recent.ordinal),quest.id+' follows its visible ordinal');
});

test('qualification: one 15-minute window from the qualifying start, for the three origins',()=>{
 const at=Date.parse(facts().qualifiedAt),remaining=[];
 for(const [label,quest] of origins){
  const {progress,record}=won(quest);
  assert.equal(record.lastQualifiedAt,facts().qualifiedAt,label);
  assert.equal(badgeCooldownRemaining(record,at+60000),BADGE_COOLDOWN_MS-60000,label);
  assert.equal(badgeCooldownRemaining(record,at+BADGE_COOLDOWN_MS),0,label+' window closed');
  // A replay inside the window is not a qualifying run and does not move the window.
  applyQuestVictory(progress,quest,facts({seconds:20,qualifying:false,qualifiedAt:new Date(at+5*60000).toISOString()}));
  const after=questPerformanceRecord(quest,progress);
  assert.equal(after.lastQualifiedAt,facts().qualifiedAt,label);
  remaining.push(JSON.stringify([after.badges,after.bestTime,after.attempts,after.lastQualifiedDay]));
 }
 assert.equal(new Set(remaining).size,1,'same record after a replay inside the window: '+remaining.join(' | '));
 // The start journal is keyed by quest identifier only.
 const store=new Map(),storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>void store.set(k,v)};
 for(const [label,quest] of origins){
  assert.equal(recordQualifyingStart(storage,'owner',quest.id,at,at),true,label);
  assert.equal(qualifyingStartedAt(storage,'owner',quest.id),new Date(at).toISOString(),label);
  assert.equal(qualifyingStartedAt(storage,'other',quest.id),null,label+' per account');
 }
});

test('resume and synchronisation: a saved profile reloads and compares the same way',()=>{
 for(const [label,quest] of origins){
  const {progress,record}=won(quest);
  const reloaded=JSON.parse(JSON.stringify(progress));
  assert.equal(questCompleted(quest,reloaded),true,label+' still completed after a reload');
  assert.deepEqual(questPerformanceRecord(quest,reloaded),record,label+' same record');
  const again=applyQuestVictory(reloaded,quest,facts({seconds:30}));
  assert.equal(again.firstCompletion,false,label+' no second first completion after a resume');
  assert.equal(reloaded.xp,progress.xp,label);
  // A cloud copy without the victory is not the same profile; an identical one is.
  const cloud={...blank(),badges:{}},local={...JSON.parse(JSON.stringify(progress)),badges:{}};
  assert.equal(sameCloudProfile(local,JSON.parse(JSON.stringify(local))),true,label);
  assert.equal(sameCloudProfile(cloud,local),false,label+' a stale copy is told apart');
 }
});

// Save formats are a contract with existing players: these field lists may grow,
// never lose a field, and a historical quest never moves to the stable zone.
test('save formats are preserved for existing profiles',()=>{
 const h=won(historical),s=won(recent);
 for(const key of ['version','questIndex','badges','bestTime','time','stars','attempts','lastQualifiedDay','lastQualifiedAt'])
  assert.ok(key in h.progress.performances[historical.legacyIndex],'historical record keeps '+key);
 assert.equal(h.progress.solved[historical.legacyIndex],1);
 assert.equal(h.progress.performances[historical.legacyIndex].questIndex,historical.legacyIndex);
 const stable=s.progress.canonicalQuestState[recent.id];
 for(const key of ['gridRevision','solved','badges','stars','performance','runPerformance'])assert.ok(key in stable,'stable record keeps '+key);
 for(const key of ['version','badges','bestTime','time','stars','attempts','lastQualifiedDay','lastQualifiedAt'])
  assert.ok(key in stable.runPerformance,'stable run record keeps '+key);
 // The run record is the same structure in both zones, apart from the numeric index.
 const {questIndex,quest,milestone,...numeric}=h.progress.performances[historical.legacyIndex];
 assert.deepEqual(Object.keys(numeric).sort(),Object.keys(stable.runPerformance).sort());
 assert.deepEqual([quest,milestone],[false,null]);
 assert.deepEqual(Object.keys(s.progress.performances),[],'a stable quest writes no numeric record');
 assert.equal(recent.id in h.progress.canonicalQuestState,false);
});

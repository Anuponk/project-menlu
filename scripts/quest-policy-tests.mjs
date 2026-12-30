import {gameScreenSource} from './game-screen-source.mjs';
import {createTranslator} from '../src/ui/i18n.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {catalogueQuestDecision} from '../src/campaign/catalogue-access.js';
import {functionSource} from './source-tools.mjs';
import {QUEST_MILESTONES,questLearningRules} from '../src/campaign/quest-rules.js';
import {createDiagnostics} from '../src/testing/diagnostics.js';

test('explicit numeric diagnostic entry clears a preceding stable quest before initialization',()=>{
 const progress={solved:{0:1}},model={levelIndex:70,canonicalActiveQuest:{id:'previous-stable',legacyIndex:null},lumenProgress:progress};
 let selected;
 const diagnostics=createDiagnostics(model,{init(){selected={index:model.levelIndex,canonical:model.canonicalActiveQuest}},closeTutorial(){}});
 diagnostics.setupQuest(6);
 assert.equal(selected.index,6);assert.equal(selected.canonical,null);
 assert.equal(model.lumenProgress,progress);
});

test('beyond the six discovery quests a guest plays on and an account waits for its cloud profile, for either persistence identity (#1365)',()=>{
 for(const legacyIndex of [null,20]){
  const quest={id:'target',ordinal:7,legacyIndex,packId:'a',constellationId:'c'};
  assert.deepEqual(catalogueQuestDecision(quest,{},[quest],{signedIn:false}),{status:'ready',reason:'sequential'});
  assert.equal(catalogueQuestDecision(quest,{},[quest],{signedIn:false,cloudReady:false}).status,'ready','a guest has no cloud profile to wait for');
  assert.equal(catalogueQuestDecision(quest,{},[quest],{signedIn:false,packAllowed:false}).status,'pack-locked','a guest keeps the pack rules');
  assert.equal(catalogueQuestDecision(quest,{},[{...quest,id:'before',ordinal:6},quest],{signedIn:false}).status,'prerequisite','a guest keeps the order');
  // Until Auth answers, a device whose cache belongs to an account waits, as before #1365;
  // a started attempt there stays resumable.
  assert.equal(catalogueQuestDecision(quest,{},[quest],{signedIn:false,accountPending:true}).status,'sync-required');
  assert.equal(catalogueQuestDecision({...quest,ordinal:6},{},[{...quest,ordinal:6}],{signedIn:false,accountPending:true}).status,'ready','the discovery quests never wait');
  assert.equal(catalogueQuestDecision(quest,{},[quest],{signedIn:false,accountPending:true,attempt:{questId:legacyIndex===null?'target':legacyIndex+1,mode:'campaign',startedAt:1}}).reason,'preserved-attempt');
  assert.equal(catalogueQuestDecision(quest,{},[quest],{signedIn:true,cloudReady:false}).status,'sync-required');
  assert.equal(catalogueQuestDecision(quest,{},[quest],{signedIn:true,cloudReady:true}).status,'ready');
  const early={...quest,ordinal:6};
  assert.equal(catalogueQuestDecision(early,{},[early],{signedIn:false}).status,'ready');
 }
});

test('actual assistance controls and onboarding follow visible milestones at different dormant frontiers',()=>{
 const source=gameScreenSource();
 for(const ordinal of [1,3,5,6,7,10,11,30])for(const levelIndex of [0,70]){
  const nodes=new Map();const node=id=>{if(!nodes.has(id))nodes.set(id,{hidden:true,style:{},dataset:{},classList:{add(){},remove(){}}});return nodes.get(id)};
  const ctx={QUEST_MILESTONES,questLearningRules,activeQuestOrdinal:()=>ordinal,levelIndex,replayMode:false,socialChallenge:null,lumenUser:null,qaActive:false,authSessionPending:false,cloudProfileReady:false,
   lumenProgress:{},onboardingPreferences:{auto:()=>true},scriptedLearningActive:()=>ordinal===1,localStorage:{getItem:()=>null},document:{getElementById:node},pauseGameClock(){}};
  vm.createContext(ctx);for(const fn of ['configureLearningMode','maybeShowBadgeMilestone','maybeShowAutonomy'])vm.runInContext(functionSource(source,fn),ctx);
  ctx.configureLearningMode();assert.equal(node('autoCross').disabled,true);assert.equal(node('autoCross').checked,false);assert.equal(node('autoCrossWrap').hidden,true);
  assert.equal(node('guidedErrors').disabled,ordinal<6);assert.equal(node('guidedErrors').checked,ordinal<11);
  ctx.maybeShowBadgeMilestone();assert.equal(node('badgeUnlockOverlay').hidden,true);
  // #1365: while the session is unknown, or an account restores its profile, the lesson waits.
  for(const pending of [{authSessionPending:true},{lumenUser:{id:'account'},cloudProfileReady:false}]){
   node('autonomyOverlay').hidden=true;Object.assign(ctx,pending);ctx.maybeShowAutonomy();
   assert.equal(node('autonomyOverlay').hidden,true,'the lesson waits '+JSON.stringify(pending));
   Object.assign(ctx,{authSessionPending:false,lumenUser:null,cloudProfileReady:false});
  }
  ctx.maybeShowAutonomy();assert.equal(node('autonomyOverlay').hidden,ordinal!==11);
 }
});

test('guest access retains completed quests and real started campaign attempts, never a READY boundary or social attempt',()=>{
 for(const legacyIndex of [null,20]){
  const quest={id:'saved',ordinal:30,legacyIndex,packId:'a',constellationId:'c'};
  const p=legacyIndex===null?{canonicalQuestState:{saved:{solved:true}}}:{solved:{20:1}};
  const before=JSON.stringify(p);
  assert.equal(catalogueQuestDecision(quest,p,[quest],{signedIn:false}).status,'ready');
  for(const mode of ['campaign','replay'])assert.equal(catalogueQuestDecision(quest,{},[quest],{signedIn:false,attempt:{questId:'saved',mode,startedAt:1}}).status,'ready');
  for(const attempt of [{questId:'saved',mode:'campaign'},{questId:'saved',mode:'challenge',startedAt:1}])assert.equal(catalogueQuestDecision(quest,{},[quest],{signedIn:false,attempt}).reason,'sequential','an unqualified attempt is not a preserved one');
  assert.equal(JSON.stringify(p),before);
 }
});

test('authenticated replay and started access beyond discovery cannot bypass an unverified restore',()=>{
 for(const legacyIndex of [null,20]){
  const quest={id:'saved',ordinal:30,legacyIndex,packId:'a',constellationId:'c'};
  const progress=legacyIndex===null?{canonicalQuestState:{saved:{solved:true}}}:{solved:{20:1}};
  const before=JSON.stringify(progress);
  assert.equal(catalogueQuestDecision(quest,progress,[quest],{signedIn:true,cloudReady:false}).status,'sync-required');
  assert.equal(catalogueQuestDecision(quest,{},[quest],{signedIn:true,cloudReady:false,attempt:{questId:'saved',mode:'replay',startedAt:1}}).status,'sync-required');
  assert.equal(catalogueQuestDecision(quest,progress,[quest],{signedIn:true,cloudReady:true}).status,'ready');
  assert.equal(JSON.stringify(progress),before);
 }
});

test('the same official-time hint penalty applies at each quest milestone',()=>{
 const source=gameScreenSource();
 for(const ordinal of [6,7,10,11,80]){
   const button={};
   const ctx={t:createTranslator().t,canonicalActiveQuest:{id:'active',ordinal},levelIndex:0,document:{getElementById:()=>button}};
   ctx.document.createElement=()=>({append(){},setAttribute(){},className:'',textContent:''});button.replaceChildren=(...parts)=>{button.parts=parts};button.setAttribute=(k,v)=>{button[k]=v};
   vm.createContext(ctx);vm.runInContext(functionSource(source,'renderActionButton'),ctx);vm.runInContext(functionSource(source,'updateHintButton'),ctx);
   ctx.updateHintButton();assert.equal(button['aria-label'],'Indice · +15 s');
   ctx.levelIndex=70;ctx.updateHintButton();assert.equal(button['aria-label'],'Indice · +15 s');
 }
});
test('a reloaded paid/free hint remains a hint in victory facts after the volatile flag resets',()=>{
 const source=gameScreenSource();
 for(const count of [0,1,3]){
  const ctx={usedHintThisGame:false,attemptEngine:{snapshot:()=>({helpUses:{hint:count}})}};
  vm.createContext(ctx);vm.runInContext(functionSource(source,'hintUsedInAttempt'),ctx);
  assert.equal(ctx.hintUsedInAttempt(),count>0);
  ctx.usedHintThisGame=true;assert.equal(ctx.hintUsedInAttempt(),true);
 }
});

test('cold startup reads an already started attempt before access can replace its board',()=>{
 const source=gameScreenSource();
 const saved={attemptId:'continued',questId:21,mode:'campaign',state:'RUNNING',startedAt:1};
 const ctx={attemptEngine:{snapshot:()=>null,storageKey:'attempt'},lumenUser:null,localStorage:{getItem:key=>key==='attempt'?JSON.stringify(saved):'owner'}};
 vm.createContext(ctx);vm.runInContext(functionSource(source,'campaignAccessAttempt'),ctx);
 assert.deepEqual(JSON.parse(JSON.stringify(ctx.campaignAccessAttempt())),saved);
 const quest={id:'base-q021',legacyIndex:20,ordinal:28};
 assert.equal(catalogueQuestDecision(quest,{},[quest],{signedIn:false,attempt:ctx.campaignAccessAttempt()}).status,'ready');
 saved.startedAt=null;assert.equal(ctx.campaignAccessAttempt(),null,'READY does not acquire access');
 saved.startedAt=1;ctx.lumenUser={id:'other'};assert.equal(ctx.campaignAccessAttempt(),null,'Another owner cannot reuse the cached attempt');
});

test('launching a replay clears a terminal attempt for either saved quest format',()=>{
 const source=gameScreenSource();
 for(const state of ['COMPLETED','ABANDONED'])for(const canonical of [false,true]){
  let cleared=0;const ctx={leavePendingVictoryForNavigation:()=>{},questIsAccessible:()=>true,questIsCompleted:()=>true,canonicalQuestAvailable:()=>true,
   lumenProgress:{},badgeCooldownRemaining:()=>0,questCooldownRemaining:()=>0,questPauseRemaining:()=>0,questPerformanceRecord:()=>({}),lumenUser:null,currentQuestPosition:()=>0,currentQuestLimit:()=>100,
   attemptEngine:{snapshot:()=>({state}),clear:()=>cleared++},document:{getElementById:()=>({})},loadPuzzle(){},refreshJourney(){}};
  vm.createContext(ctx);vm.runInContext(functionSource(source,canonical?'startCanonicalQuest':'launchReplay'),ctx);
  if(canonical)ctx.startCanonicalQuest({id:'q'});else ctx.launchReplay(20);
  assert.equal(cleared,1,state+' '+canonical);
 }
});

test('cold numeric replay restores its quest and mode before strict engine restoration',()=>{
 const source=gameScreenSource();
 const saved={attemptId:'replay',questId:21,mode:'replay',state:'PAUSED',startedAt:1};
 const ctx={socialChallenge:null,qaActive:false,lumenUser:null,levelIndex:19,replayMode:false,attemptEngine:{storageKey:'attempt'},localStorage:{getItem:key=>key==='attempt'?JSON.stringify(saved):'owner'},canonicalQuestForLegacy:i=>({legacyIndex:i}),questIsAccessible:()=>true,canonicalQuestList:()=>[],canonicalAttemptToResume:()=>null};
 vm.createContext(ctx);vm.runInContext(functionSource(source,'restoreCanonicalCampaignAttempt'),ctx);ctx.restoreCanonicalCampaignAttempt();
 assert.equal(ctx.levelIndex,20);assert.equal(ctx.replayMode,true);
});

test('contextual learning tips follow the visible lesson, never a dormant numeric frontier',()=>{
 const source=gameScreenSource();
 for(const ordinal of [2,7])for(const levelIndex of [1,70]){
  const viewed=new Set();
  const ctx={onboardingPreferences:{seen:id=>viewed.has(id),markSeen:id=>viewed.add(id)},activeQuestOrdinal:()=>ordinal,learningQuestActive:()=>ordinal<=2,socialChallenge:null,replayMode:false,levelIndex,learningTipSeen:new Set(),updates:0,updateScriptedLearning(){ctx.updates++}};
  ctx.t=()=>'';ctx.lessonText=()=>({title:'Fixture',copy:'Fixture'});
  vm.createContext(ctx);vm.runInContext(functionSource(source,'showLearningTip'),ctx);ctx.showLearningTip('tools','tipTools');
  assert.equal(ctx.updates,ordinal===2?1:0,ordinal+' at '+levelIndex);
  ctx.learningTipSeen.clear();ctx.showLearningTip('tools','tipTools');
  assert.equal(ctx.updates,ordinal===2?1:0,'A remembered optional explanation is not repeated');
 }
});

test('erase-gesture texts describe the marks without naming a colour (#1567)',()=>{
 // The marks are amber rings, and ticks during the guided lesson: a colour word misleads players.
 const files=['src/ui/locales/fr/learning.js','src/ui/locales/en/learning.js','src/ui/locales/es/learning.js','src/ui/locales/fr/board.js','src/ui/locales/en/board.js','src/ui/locales/es/board.js','recette/langues/de.js','recette/langues/it.js','recette/langues/pt.js','index.html'];
 const colour=/\b(rouges?|red|rojos?|roten?|ross[oi]|vermelhos?)\b/i;
 for(const file of files){
  const text=fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
  for(const line of text.split('\n'))if(/tipTools\.copy|rules\.touch|rulesModal/.test(line))assert.doesNotMatch(line,colour,file);
 }
});

test('beyond discovery a guest victory is confirmed on the device, never held for an account (#1365)',async()=>{
 const source=gameScreenSource();
 const progress={solved:{0:1},xp:15,shards:3},before=JSON.stringify(progress);
 let held=0,commits=0;
 const ctx={QUEST_MILESTONES,celebrated:false,pendingVictoryView:null,authSessionPending:false,qaActive:false,lumenUser:null,socialChallenge:null,
  canonicalActiveQuest:{id:'stable'},activeQuestOrdinal:()=>20,lumenProgress:progress,haptic(){},learningReplayActive:()=>false,
  pauseGameClock(){held++},persistAttemptBoard(){held++},msg:{textContent:''},celebrateCanonicalSuccess(){commits++}};
 vm.createContext(ctx);vm.runInContext(functionSource(source,'celebrateSuccess'),ctx);await ctx.celebrateSuccess();
 assert.equal(commits,1,'the canonical victory is committed');assert.equal(held,0,'nothing is held');assert.equal(ctx.msg.textContent,'');
 assert.equal(JSON.stringify(progress),before,'the commit itself owns the progress change');
 const legacy=functionSource(source,'celebrateSuccess'),canonical=functionSource(source,'celebrateCanonicalSuccess');
 assert.doesNotMatch(legacy,/QUEST_MILESTONES\.discovery|maybeOfferAccount|accountRequired/,'no account gate in the legacy victory');
 assert.ok(legacy.includes('applyLegacyVictory(lumenProgress,levelIndex,facts'),'a guest legacy victory is applied locally');
 assert.ok(canonical.includes('guestVictory=!qaActive&&!lumenUser')&&canonical.includes('if(qaActive||guestVictory)'),'a guest canonical victory is applied locally');
 assert.doesNotMatch(canonical,/maybeOfferAccount|accountRequired/,'no account gate in the canonical victory');
});

test('preparing an ordinary restored board never resumes its paused clock implicitly',()=>{
 const source=gameScreenSource();let resumed=0;
 const ctx={activeBonusChallenge:()=>null,questFailed:true,questStarted:false,document:{getElementById:()=>({})},resumeGameClock(){resumed++}};
 vm.createContext(ctx);vm.runInContext(functionSource(source,'prepareQuestStart'),ctx);ctx.prepareQuestStart();
 assert.equal(resumed,0,'The attempt mask owns the explicit resume gesture');assert.equal(ctx.questStarted,true);
});

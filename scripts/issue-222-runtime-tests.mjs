import {gameScreenSource} from './game-screen-source.mjs';
import fs from "node:fs";
import assert from "node:assert/strict";
import {canonicalQuestCount,canonicalQuestByOrdinal,canonicalQuestById,canonicalQuestForLegacy,canonicalQuestList,canonicalNextUnsolved,canonicalDisplayForLegacy,canonicalAdventureSummary} from "../src/campaign/canonical-quests.js";
import {playableQuest} from "../src/campaign/playable-quests.js";
import {adminCanonicalCatalogueTree} from "../src/campaign/admin-catalogue.js";
import {resolveCanonicalQuest,nextCanonicalQuest} from "../src/campaign/playable-navigation.js";
import {resultShareData} from "../src/ui/lumen-share.js";
// A PR verification must not rewrite the registry behind the immutable
// catalogue contract. Generation remains an audited, downloadable artifact.
const generationWorkflow=fs.readFileSync(new URL('../.github/workflows/issue-222-generate.yml',import.meta.url),'utf8');
assert.match(generationWorkflow,/permissions:\s+contents: read/);
assert.doesNotMatch(generationWorkflow,/git (?:commit|push)\b/);
assert.match(generationWorkflow,/uses: actions\/upload-artifact@v4/);
const quests=canonicalQuestList();
// #1266: once published, chapters III to X add 80 adventures of 100 quests after Chapter II.
const EXP=quests.filter(q=>q.packId.startsWith("expansion-")).length/100;
assert.equal(canonicalQuestCount(),1880+EXP*100);
assert.equal(new Set(quests.map(q=>q.id)).size,1880+EXP*100);
for(let i=1;i<=quests.length;i++)assert.equal(canonicalQuestByOrdinal(i)?.ordinal,i);
for(const q of quests){
 assert.equal(canonicalQuestById(q.id),q);
 assert.equal(q.sol.length,q.reg.length);
 if(q.legacyIndex!==null){
  assert.equal(canonicalQuestForLegacy(q.legacyIndex),q);
  assert.equal(playableQuest(q.legacyIndex).id,q.id);
 }else assert.equal(q.audit?.solutions,1);
}
assert.equal(quests.filter(q=>q.legacyIndex===null).length,1584+EXP*100);
for(let i=0;i<5;i++)assert.equal(quests.slice(i*100,(i+1)*100).filter(q=>q.packId===quests[i*100].packId).length,100);
assert.equal(canonicalNextUnsolved({},{}).ordinal,1);
assert.equal(canonicalNextUnsolved(Object.fromEntries(quests.filter(q=>q.legacyIndex!==null).map(q=>[q.legacyIndex,true])),Object.fromEntries(quests.filter(q=>q.legacyIndex===null).map(q=>[q.id,true]))),null);
assert.equal(canonicalNextUnsolved({"0":true},{}).ordinal,2);
assert.equal(resolveCanonicalQuest(1).status,"ready");
assert.equal(resolveCanonicalQuest(101).status,"locked");
assert.equal(resolveCanonicalQuest(101,["real-adventure-02"]).status,"ready","Ownership opens the first quest without previous-Adventure progress (#783)");
assert.equal(resolveCanonicalQuest(102,["real-adventure-02"]).status,"prerequisite","Ownership cannot skip the same Adventure's quest sequence");
assert.equal(resolveCanonicalQuest(100,[],{legacyAdventureAccess:["base-real-sky"]}).status,"prerequisite");
const completedFirst={catalogueOrigin:2,solved:Object.fromEntries(quests.slice(0,100).filter(q=>q.legacyIndex!==null).map(q=>[q.legacyIndex,1])),canonicalQuestState:Object.fromEntries(quests.slice(0,100).filter(q=>q.legacyIndex===null).map(q=>[q.id,{solved:true}]))};
assert.equal(resolveCanonicalQuest(101,["real-adventure-02"],completedFirst).status,"ready");
assert.equal(nextCanonicalQuest({},{}).ordinal,1);
const sums=canonicalAdventureSummary({solved:{"0":true,"195":true,"295":true}});
assert.equal(sums.length,19+EXP);
assert.deepEqual(sums.map(x=>x.quests),[100,100,100,100,100,100,100,100,80,...Array(10+EXP).fill(100)]);
assert.deepEqual(sums.map(x=>x.constellations),[10,10,10,10,10,10,10,10,8,...Array(10+EXP).fill(10)]);
assert.deepEqual(sums.map(x=>x.completed),[1,0,1,1,0,0,0,0,0,...Array(10+EXP).fill(0)]);
assert.deepEqual(sums.map(x=>[x.firstQuest,x.lastQuest]),[[1,100],[101,200],[201,300],[301,400],[401,500],[501,600],[601,700],[701,800],[801,880],...Array.from({length:10+EXP},(_,i)=>[881+i*100,980+i*100])]);
assert.equal(canonicalDisplayForLegacy(0).number,1);
assert.equal(canonicalDisplayForLegacy(295).number,400);
assert.equal(canonicalDisplayForLegacy(9999),null);
const gameScreen=gameScreenSource();
assert.match(gameScreen,/const canonicalQuest=activeQuest\(\)/);
assert.match(gameScreen,/const name=.*constellationDisplayName\(view\.constellationId,t,view\.constellationName\):view\.constellationName/);
assert.match(gameScreen,/const canonicalNumber=view\.ordinal,ch=\{name\},range=\{count:view\.total\},pos=view\.position/);
assert.match(gameScreen,/const canonicalQuest=activeQuest\(\),view=readQuestView\(canonicalQuest,lumenProgress,\(canonicalQuest\?canonicalConstellationQuests\(canonicalQuest\.constellationId\):\[\]\),CONTENT_CONSTELLATIONS\)/);
assert.match(gameScreen,/for\(const adventure of adminCanonicalCatalogueTree\(\)\)/);
assert.match(gameScreen,/ordinal:playedQuest\.ordinal,catalogueTotal:canonicalQuestList\(\)\.length/);
for(const quest of [canonicalQuestForLegacy(295),quests.find(q=>q.legacyIndex===null)]){
 const shared=resultShareData({ordinal:quest.ordinal,constellation:quest.constellationId,time:'0:20',badges:[]});
 assert.match(shared.text,new RegExp('Quête '+quest.ordinal+' réussie'),'The public card uses the played quest’s displayed ordinal');
}
assert.match(gameScreen,/return \{kicker,main,detail,ch,pos,total:range\.count,solved,run,secs,canonicalNumber,canonicalTotal:canonicalQuestList\(\)\.length\}/);
const admin=adminCanonicalCatalogueTree();
// Nine Real Sky adventures, then the ten adventures of Chapter II (#1175).
assert.equal(admin.length,19+EXP);
assert.deepEqual(admin.map(x=>x.questCount),[100,100,100,100,100,100,100,100,80,...Array(10+EXP).fill(100)]);
assert.deepEqual(admin.map(x=>x.constellations.length),[10,10,10,10,10,10,10,10,8,...Array(10+EXP).fill(10)]);
assert.equal(admin.flatMap(p=>p.constellations.flatMap(c=>c.quests)).length,1880+EXP*100);
assert.equal(admin.flatMap(p=>p.constellations.flatMap(c=>c.quests)).filter(q=>q.source==="generated").length,1584+EXP*100);
assert.deepEqual(admin.map(x=>[x.startNumber,x.endNumber]),[[1,100],[101,200],[201,300],[301,400],[401,500],[501,600],[601,700],[701,800],[801,880],...Array.from({length:10+EXP},(_,i)=>[881+i*100,980+i*100])]);
assert.match(gameScreen,/button\.disabled=!available/);
assert.match(gameScreen,/button\.dataset\.questId=quest\.id/);
assert.match(gameScreen,/function canonicalPerformanceBadges\(questId\)/);
assert.match(gameScreen,/solved\?canonicalPerformanceBadges\(quest\.id\)/);
assert.match(gameScreen,/const earnedLabels=\['speed','autonomy','noError','mastery'\]\s+\.filter\(key=>confirmedBadges\[key\]&&!priorBadges\[key\]&&committed\.profile\.canonicalQuestState\[q\.id\]\.badges\?\.\[key\]\)\s+\.map\(key=>t\('results\.'\+key\)\)/);
assert.match(gameScreen,/const canonicalCards=canonicalConstellationQuests\(mappedConstellation\.id\)/);
assert.match(gameScreen,/puzzleGrid\.replaceChildren\(\)/);
assert.match(gameScreen,/button\.disabled=!available/);
// #695 owner decision: a completed tile opens its review; the review's Rejouer
// keeps the same replay entry (legacy startReplay, canonical startCanonicalQuest).
assert.match(gameScreen,/if\(solved\)\{openQuestReview\(quest\);return\}/);
// #784: completed legacy quests keep the replay/cooldown entry; an unfinished
// reviewed quest uses the normal campaign entry, never a fabricated replay.
assert.match(gameScreen,/if\(quest\.legacyIndex===null\)startCanonicalQuest\(quest,\{filtered\}\);else if\(completed\)startReplay\(quest\.legacyIndex,filtered\);else startCelestialQuest\(quest,filtered\)/);
assert.match(gameScreen,/if\(canonicalActiveQuest\)\{await celebrateCanonicalSuccess\(\);return\}/);
assert.match(gameScreen,/canonicalQuestAvailable\(quest\)/);
assert.match(gameScreen,/startCanonicalQuest\(quest\)/);
assert.match(gameScreen,/const ownerClient=lumenSupabase/);
assert.match(gameScreen,/await commitCanonicalVictory\(ownerClient,q\.id,pending\.reward,\{operationId:pending\.operationId,userId:ownerId,sessionValid:sameVictoryContext,base:cloudProfileBaseline\}\)/);
assert.match(gameScreen,/const sameVictoryContext=\(\)=>cloudHydrationGeneration===victoryGeneration&&lumenUser\?\.id===victoryOwner&&lumenSupabase===victoryClient/);
assert.match(gameScreen,/if\(!sameVictoryContext\(\)\)return/);
assert.match(gameScreen,/canonicalVictoryOutbox\.enqueue\(ownerId,q\.id,queuedReward,\{operationId\}\)/);
assert.match(gameScreen,/const canonicalFollowing=canonicalPrevious&&canonicalQuestByOrdinal/);
assert.match(gameScreen,/if\(!current\)return;canonicalActiveQuest=null;levelIndex=i/);
assert.match(gameScreen,/confirmedBadges\.autonomy\?15:10/);
// A legacy quest cannot jump into a newly inserted quest before being solved.
assert.match(gameScreen,/locallyNavigable\.solved\[levelIndex\]&&canonicalFollowing\?\.legacyIndex===null/);
assert.match(gameScreen,/hideSuccess\(\);openJourneyMap\(\);return;/);
assert.match(gameScreen,/canonicalFollowing\.legacyIndex!==levelIndex\+1/);
// Every inserted quest retains the authoritative engine proof and its stable ID.
for(const q of quests.filter(q=>q.legacyIndex===null)){
 assert.equal(q.audit.ok,true);
 assert.equal(q.audit.solutions,1);
 assert(q.reg.length>=6);
}
assert.match(gameScreen,/canonicalCampaignQuestDecision\(canonicalQuestForLegacy\(index\),navigationProgress\(\),/);
assert.match(gameScreen,/const legacy=quest\.legacyIndex,solved=legacy!==null\?!!lumenProgress\.solved/);
assert.match(gameScreen,/function historicalContinuationAllowed\(index\)/);
assert.match(gameScreen,/function activeQuest\(\)\{return canonicalActiveQuest\?\?canonicalQuestForLegacy\(levelIndex\)\}/);
assert.match(gameScreen,/const played=activeQuest\(\),targetConstellationId=played\.constellationId/);
assert.match(gameScreen,/openJourneyMap\(true,\{detail:true,advanceOnClose:!inBadgeJourney\(\),questIndex:targetLegacyIndex,constellationId:targetConstellationId\}\)/);
const skyNavigationSource=fs.readFileSync(new URL("../src/ui/sky-navigation.js",import.meta.url),"utf8");
assert.match(skyNavigationSource,/open\(\{detail:showDetail=false,questIndex=null,constellationId=null\}/);
assert.match(skyNavigationSource,/Number\.isInteger\(questIndex\)\?questIndex:getQuest\(\)/);
assert.match(gameScreen,/quest\.ordinal>first\.ordinal&&questIsAccessible\(index\)/);
assert.match(gameScreen,/canonicalFollowing\?\.legacyIndex===null&&!historicalContinuationAllowed\(levelIndex\+1\)/);
console.log("Canonical 1,880-quest registry: stable identity, legacy save keys and pagination verified");

// #322: the last (often stable-ID) quest of a constellation must remain
// playable after completion; locked states must explain the prerequisite.
assert.match(gameScreen,/function canonicalQuestAvailable\(quest\)\{return canonicalQuestAccess\(quest\).status==='ready'\}/);
assert.match(gameScreen,/terminée, rejouable/);
assert.match(gameScreen,/termine d’abord les quêtes précédentes/);
const constellationEnds=quests.filter((q,i)=>i===quests.length-1||quests[i+1].constellationId!==q.constellationId);
// 88 Real Sky constellations and the 100 of Chapter II.
assert.equal(constellationEnds.length,188+EXP*10);
assert.equal(new Set(constellationEnds.map(q=>q.id)).size,188+EXP*10);

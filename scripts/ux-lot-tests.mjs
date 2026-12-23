import {gameScreenSource} from './game-screen-source.mjs';
import {createTranslator} from '../src/ui/i18n.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {functionSource} from './source-tools.mjs';
import {questRecordLabel} from '../src/ui/personal-records.js';
import {questPerformanceRecord} from '../src/campaign/quest-rules.js';
const source=gameScreenSource();
function context({completed=true,available=true,legacy=null}={}){
 const quests=[{id:'old-91',ordinal:1,legacyIndex:70},{id:'inserted-a',ordinal:2,legacyIndex:legacy},{id:'tail',ordinal:3,legacyIndex:92}];
 const progress={solved:{70:1},shards:7,badges:{kept:true}},calls=[];
 const c={questRecordLabel,questPerformanceRecord,formatDuration:seconds=>String(seconds),activeQuest:()=>quests[0],canonicalQuestList:()=>quests,questIsCompleted:(_p,id)=>id==='old-91'&&completed,
  lumenProgress:progress,canonicalQuestAvailable:()=>available,questIsAccessible:()=>available,
  inBadgeJourney:()=>false,socialChallenge:null,learningReplayActive:()=>false,startCanonicalQuest:q=>calls.push(q.id),startReplay:i=>calls.push(i),launchUnsolvedQuest:(_q,launch)=>launch(),
  canonicalActiveQuest:null,levelIndex:70,replayMode:true,loadPuzzle:()=>calls.push('load'),refreshJourney:()=>calls.push('refresh')};
 vm.createContext(c);for(const name of ['completedQuestSuccessor','advanceCompletedQuest'])vm.runInContext(functionSource(source,name),c);
 return {c,quests,progress,calls};
}
test('completed quest uses catalogue order including inserted stable quests without granting progress',()=>{
 const {c,progress,calls}=context(),before=JSON.stringify(progress);
 assert.equal(c.completedQuestSuccessor().id,'inserted-a');c.advanceCompletedQuest();assert.deepEqual(calls,['inserted-a']);assert.equal(JSON.stringify(progress),before);
});
test('historical successor can have a nonconsecutive persistence ID',()=>{
 const {c,calls}=context({legacy:88});c.advanceCompletedQuest();assert.equal(c.levelIndex,88);assert.deepEqual(calls,['load','refresh']);assert.equal(c.replayMode,false);
});
test('completed historical successor uses existing replay entry point',()=>{
 const {c,calls}=context({legacy:88});c.questIsCompleted=()=>true;c.advanceCompletedQuest();assert.deepEqual(calls,[88]);
});
for(const reason of ['incomplete','locked','end','unknown','challenge','lesson'])test('no completed navigation for '+reason,()=>{
 const {c,quests,calls,progress}=context(),before=JSON.stringify(progress);
 if(reason==='incomplete')c.questIsCompleted=()=>false;
 if(reason==='locked')c.canonicalQuestAvailable=()=>false;
 if(reason==='end')quests.splice(1);
 if(reason==='unknown')c.activeQuest=()=>({id:'unknown'});
 if(reason==='challenge')c.socialChallenge={};
 if(reason==='lesson')c.learningReplayActive=()=>true;
 c.advanceCompletedQuest();assert.deepEqual(calls,[]);assert.equal(JSON.stringify(progress),before);
});
test('click rechecks live access rather than a rendered stale decision',()=>{
 const {c,calls}=context();assert(c.completedQuestSuccessor());c.canonicalQuestAvailable=()=>false;c.advanceCompletedQuest();assert.deepEqual(calls,[]);
});
test('completed shortcut disappears once replay starts, pauses or celebrates',()=>{
 const {c}=context(),elements=new Map();let attempt={state:'READY'};
 Object.assign(c,{t:createTranslator().t,attemptEngine:{snapshot:()=>attempt},ATTEMPT_STATES:{READY:'READY',RUNNING:'RUNNING',PAUSED:'PAUSED'},celebrated:false,
  learningQuestActive:()=>false,attemptMode:()=> 'replay',queueUxVariant(){},document:{getElementById(id){if(!elements.has(id))elements.set(id,{});return elements.get(id)}}});
 vm.runInContext(functionSource(source,'updateAttemptUI'),c);
 c.updateAttemptUI();assert.equal(elements.get('completedQuestNext').hidden,false);
 for(const state of ['RUNNING','PAUSED','COMPLETED']){attempt={state};c.updateAttemptUI();assert.equal(elements.get('completedQuestNext').hidden,true)}
 attempt={state:'PAUSED'};
 for(const [locale,title,action] of [['fr','Tentative en pause','Reprendre'],['en','Attempt paused','Resume']]){
  c.t=createTranslator({locale}).t;c.updateAttemptUI();
  assert.equal(elements.get('attemptMaskTitle').textContent,title);
  assert.equal(elements.get('attemptPause').textContent,action);
  assert.equal(attempt.state,'PAUSED');
 }
 attempt={state:'READY'};c.celebrated=true;c.updateAttemptUI();assert.equal(elements.get('completedQuestNext').hidden,true);
});
// Recette +851 (PR #1111): the Défis dot follows the official completion that the Défis
// screen reads, even when the run was played elsewhere; training never switches it off.
function dailyDotContext(){
 const store=new Map(),chips=[];
 const c={localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v))},JSON,
  DAILY_DONE_KEY:'lumenDailyDoneV1',readPendingDaily:()=>null,lumenUser:{id:'owner-1'},dailyQuestToday:{day:'2026-12-01'},
  renderDailyChip:(today,owner)=>chips.push([today.day,owner,c.dailyChipState(today.day,owner)])};
 vm.createContext(c);for(const name of ['dailyChipState','rememberDailyDone','noteOfficialDaily'])vm.runInContext(functionSource(source,name),c);
 return {c,chips};
}
test('an official result read in Défis switches the dot off at once and for the day',()=>{
 const {c,chips}=dailyDotContext();
 assert.equal(c.dailyChipState('2026-12-01','owner-1'),'open');
 c.noteOfficialDaily({day:'2026-12-01',my_run:{status:'completed'}},'owner-1');
 assert.equal(c.dailyChipState('2026-12-01','owner-1'),'done','same state as the Défis screen');
 assert.deepEqual(chips,[['2026-12-01','owner-1','done']],'the chip (and V2 dot) re-render immediately');
 assert.equal(c.dailyChipState('2026-12-02','owner-1'),'open','the next unplayed day has its dot again');
});
test('no official run, another account or another day never switches the dot off',()=>{
 for(const [board,owner] of [[{day:'2026-12-01',my_run:null},'owner-1'],[{day:'2026-12-01',my_run:{status:'started'}},'owner-1'],
  [{day:'2026-12-01',my_run:{status:'completed'}},'other'],[{day:'2026-11-30',my_run:{status:'completed'}},'owner-1']]){
  const {c,chips}=dailyDotContext();c.noteOfficialDaily(board,owner);
  assert.equal(c.dailyChipState('2026-12-01','owner-1'),'open',JSON.stringify(board)+' '+owner);assert.deepEqual(chips,[]);
 }
});

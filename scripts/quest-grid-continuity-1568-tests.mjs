// #1568 acceptance gate: quest 5 of Adventure 1 (base-q005) gets an easier owner-approved
// board under grid revision 5, without any reset. Recounts every claim of the manifest
// with the audit solver (#1524) and the in-game hint engine, then checks that saves,
// historical links, attempts, ranking captures and the leaderboard mark stay compatible.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import manifest from '../content/generated/quest-grid-continuity-1568.json' with {type:'json'};
import onboarding from '../content/generated/onboarding-grids-650.json' with {type:'json'};
import {canonicalQuestList,canonicalQuestById,canonicalQuestByOrdinal,canonicalQuestForLegacy,canonicalQuestListForRevision,canonicalQuestAtGridRevision} from '../src/campaign/canonical-quests.js';
import {resolveChallengeQuest} from '../src/campaign/canonical-challenges.js';
import {rateLogicalDifficulty} from '../src/game/logical-difficulty.js';
import {createAttemptEngine} from '../src/game/attempt-engine.js';
import {createRankingClient} from '../src/persistence/ranking.js';
import {inheritsQuestRecord,questRecordTime,renderRecordResult} from '../src/ui/personal-records.js';
import {createPodium,createRankRow,createMyPosition,htmlDocument} from '../src/ui/podium.js';
import {locales} from '../src/ui/i18n.js';
import {CAT} from '../src/campaign/catalogue.js';
import {countSolutions as auditSolutions,ruleProblems,fairDifficulty} from './catalogue-audit-1524.mjs';
import {countSolutions,replay,signature} from './generate-diverse-grids.mjs';

const hash=q=>createHash('sha256').update(JSON.stringify({reg:q.reg,sol:q.sol})).digest('hex');
const [entry]=manifest.quests;
const before=new Map(canonicalQuestListForRevision(4).map(q=>[q.id,q]));
const old=before.get('base-q005'),now=canonicalQuestById('base-q005');

// 1. Exact scope: one legacy quest, soft revision 1 -> revision 5, same identity.
assert.equal(manifest.schema,'lumen-quest-grid-continuity-v1');
assert.equal(manifest.quests.length,1);
assert.equal(entry.id,'base-q005');
assert.equal(now,canonicalQuestByOrdinal(5));assert.equal(now,canonicalQuestForLegacy(4));
assert.equal(old.gridRevision,1);assert.equal(now.gridRevision,5);assert.equal(now.previousGridRevision,1);
assert.equal(entry.previousGridHash,hash(old),'previous hash is the board served before #1568');
assert.equal(entry.previousGridHash,onboarding.quests.find(q=>q.id==='base-q005').gridHash);
assert.equal(entry.gridHash,hash(entry));assert.notEqual(entry.gridHash,entry.previousGridHash);
assert.deepEqual(now.reg,entry.reg);assert.deepEqual(now.sol,entry.sol);
for(const key of ['id','ordinal','legacyIndex','packId','constellationId','position','rewards','size','audit','difficulty','family'])
 assert.deepEqual(now[key],old[key],'base-q005 keeps its '+key);
const after=canonicalQuestListForRevision(5);
assert.equal(after.length,before.size);
assert.deepEqual(after.filter(q=>q!==before.get(q.id)).map(q=>q.id),['base-q005'],'no other quest changes');
assert.deepEqual(canonicalQuestList(),after,'revision 5 is the live catalogue');
for(const id of ['base-q004','base-q006'])assert.equal(canonicalQuestById(id),before.get(id),id+' unchanged');

// 2. Valid, unique and explainable without advanced deductions.
const territories=new Map();entry.reg.flat().forEach((g,i)=>territories.set(g,[...(territories.get(g)??[]),i]));
assert.equal(territories.size,6);
for(const cells of territories.values()){ // connected (a one-cell territory is allowed, as in quests 1 and 2)
 const left=new Set(cells),todo=[cells[0]];left.delete(cells[0]);
 while(todo.length){const c=todo.pop();for(const n of [c-6,c+6,...(c%6?[c-1]:[]),...(c%6<5?[c+1]:[])])if(left.delete(n))todo.push(n)}
 assert.equal(left.size,0,'connected territory');
}
assert.deepEqual(ruleProblems(entry),[]);
const audit=auditSolutions(entry.reg);
assert(audit.complete);assert.deepEqual(audit.solutions,[entry.sol],'exactly one solution, the recorded one');
assert.equal(countSolutions(entry),1,'generator solver agrees');
const proof=replay(entry);assert(proof,'explainable by the in-game hint engine');
assert.deepEqual({solutions:1,proofSteps:proof.proofSteps,rules:proof.rules,hardestRule:proof.hardestRule},entry.proof);
const logic=rateLogicalDifficulty(entry.reg);assert(logic.solved);assert.deepEqual(logic.solution,entry.sol);
for(const key of ['score','deductionsBeforeFirst','firstPlacementDepth','dependencyDepth','advancedDeductions'])assert.equal(logic[key],entry.logical[key],key);
assert.equal(entry.logical.advancedDeductions,0);
assert(rateLogicalDifficulty(entry.reg,{basicOnly:true}).solved,'basic rules alone solve it');
assert(logic.trace.every(step=>['single','guardian'].includes(step.rule)),'only forced placements, no elimination chain');
assert.equal(rateLogicalDifficulty(old.reg,{trace:false}).score,entry.logical.previousScore);
assert(entry.logical.score<entry.logical.previousScore,'easier than the board it replaces');
assert(fairDifficulty(entry.reg).fair<fairDifficulty(old.reg).fair,'easier in every orientation (#1524 median)');

// 3. No copy, rotation, mirror or recolouring of any grid ever served.
const seen=new Map();
for(const r of [0,1,2,3,4])for(const q of canonicalQuestListForRevision(r))seen.set(q.id+'@'+(q.gridRevision??0)+'@'+JSON.stringify(q.reg),q.reg);
for(const p of Object.values(CAT).flat())seen.set('CAT@'+JSON.stringify(p.reg),p.reg);
const twin=[...seen].find(([,reg])=>reg.length===6&&signature(reg)===signature(entry.reg));
assert.equal(twin,undefined,'D4 twin of '+twin?.[0]);
assert(seen.size>10000,'every published and historical grid compared');

// 4. Historical boards stay readable for links, dailies and audits.
assert.deepEqual(canonicalQuestAtGridRevision('base-q005',1).reg,old.reg);
assert.equal(canonicalQuestAtGridRevision('base-q005',5),now);
assert.deepEqual(resolveChallengeQuest({stable_quest_id:'base-q005',grid_revision:1}).reg,old.reg);
assert.deepEqual(resolveChallengeQuest({stable_quest_id:'base-q005',grid_revision:0}).reg,canonicalQuestListForRevision(0).find(q=>q.id==='base-q005').reg);
assert.equal(resolveChallengeQuest({stable_quest_id:'base-q005',grid_revision:5}),now);
assert.deepEqual(resolveChallengeQuest({puzzle_id:5,grid_revision:1}).reg,old.reg,'a numeric link that names revision 1 keeps it');
assert.equal(resolveChallengeQuest({puzzle_id:5}),now,'an unversioned numeric link follows the live board, as before');
assert.throws(()=>resolveChallengeQuest({stable_quest_id:'base-q005',grid_revision:3}));

// 5. Attempts: the new board is marked gv5; a game in progress on the old board is archived byte for byte.
function memory(){const m=new Map();return {m,get length(){return m.size},key:i=>[...m.keys()][i],getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}}
const fresh=createAttemptEngine({storage:memory()});fresh.create({questId:5,mode:'campaign',gridRevision:5});
assert.match(fresh.snapshot().attemptId,/^gv5\./);
const store=memory(),oldBoard=[[2,1,1,1,1,1],[1,1,0,0,0,0],[0,0,0,0,0,0],[0,0,0,0,0,0],[0,0,0,0,0,0],[0,0,0,0,0,0]];
createAttemptEngine({storage:store}).create({questId:5,mode:'campaign',gridRevision:1,board:oldBoard});
const raw=store.getItem('lumenActiveAttemptV1');assert(raw&&!JSON.parse(raw).attemptId.includes('gv'),'revision 1 has no gv marker');
assert.equal(createAttemptEngine({storage:store}).restore({questId:5,mode:'campaign',gridRevision:5,questResetRevision:0}),null,'never replayed on the new board');
assert([...store.m].some(([k,v])=>k.endsWith(':1')&&k.includes(':grid-archive:')&&v===raw),'exact old attempt archived');

// 6. Ranking captures: an old-board capture is archived, never resent in a loop; the new one is sent as revision 5.
const rstore=memory(),calls=[],client={async rpc(name,args){calls.push({name,args});return {data:name==='lumen_ranking_finish'?{status:'confirmed'}:{eligible:true}}}};
const ctx={owner:'owner-1568',client},attempt=id=>({rankingVersion:1,attemptId:id,resetCount:0,mode:'campaign',startedAt:1,helpUses:{}});
const ranking=createRankingClient({storage:rstore,getContext:()=>ctx,currentGridRevision:id=>canonicalQuestById(id)?.gridRevision??0});
ranking.stage({id:'base-q005',gridRevision:1},attempt('old'));ranking.stage(now,attempt('gv5.new'));
const results=await ranking.flush();
assert(results.some(r=>r.status==='obsolete'));
assert(!calls.some(c=>c.args.p_operation_id==='old-reset-0'));
assert(calls.some(c=>c.name==='lumen_ranking_begin'&&c.args.p_grid_revision===5&&c.args.p_operation_id==='gv5.new-reset-0'));
assert([...rstore.m.keys()].includes('lumenRankingObsoleteV1:owner-1568:old-reset-0'),'archived, not deleted');

// 7. Personal record: the best of both boards, and a slower new run is never a « new record ».
assert(inheritsQuestRecord(now));assert(!inheritsQuestRecord(old));
assert.equal(questRecordTime({officialTimes:{1:40}},now),40,'the revision-1 record is kept');
assert.equal(questRecordTime({officialTimes:{1:40,5:25}},now),25,'a faster new time replaces it');
assert.equal(questRecordTime({officialTimes:{0:12,1:40}},now),40,'revision 0 stays out, as on revision 1');
const element={hidden:false,textContent:'',classList:{toggle(name,on){this[name]=on}}};
renderRecordResult(element,{officialTimes:{1:40}},{officialTimes:{1:40,5:50}},{seconds:50,timing:{version:1,gridRevision:5,helpUses:{hint:0,verify:0,guided:0}}},s=>s+' s',{quest:now,t:k=>k});
assert.equal(element.classList['personal-record-new'],false,'50 s on the new board does not beat 40 s');
renderRecordResult(element,{officialTimes:{1:40}},{officialTimes:{1:40,5:30}},{seconds:30,timing:{version:1,gridRevision:5,helpUses:{hint:0,verify:0,guided:0}}},s=>s+' s',{quest:now,t:k=>k});
assert.equal(element.classList['personal-record-new'],true,'30 s does');

// 8. The discreet « ancienne grille » mark follows the server flag, in every shared row.
const doc=htmlDocument(),fr=locales.fr.messages,t=k=>fr[k]??k;
const kept={nickname:'Ancien',score:40,place:1,position:1,previousGrid:true},plain={nickname:'Nouveau',score:45,place:2,position:2};
const podium=createPodium(doc,[kept,plain],{value:r=>r.score+' s',t}).outerHTML;
assert.equal((podium.match(/lumen-previous-grid/g)||[]).length,1);assert.match(podium,/ancienne grille/);
assert.match(createRankRow(doc,{...kept,place:4,position:4},{t}).outerHTML,/class="lumen-previous-grid">ancienne grille</);
assert.doesNotMatch(createRankRow(doc,{...plain,place:5,position:5},{t}).outerHTML,/previous-grid/);
assert.match(createMyPosition(doc,{...kept,mine:true},{t}).outerHTML,/ancienne grille/);
assert.doesNotMatch(createRankRow(doc,{...plain,previousGrid:false},{t}).outerHTML,/previous-grid/);
for(const code of ['fr','en','es'])assert.equal(typeof locales[code].messages['ranking.previousGrid'],'string',code);
assert.equal(fr['ranking.previousGrid'],'ancienne grille');
for(const code of ['de','it','pt'])assert.match(fs.readFileSync(`recette/langues/${code}.js`,'utf8'),/"ranking\.previousGrid": "[^"]+"/,code);

// 9. Server switch: one additive, guarded migration; it names only this quest and never deletes.
const file='supabase/migrations/20261230120000_quest5_grid_continuity_1568.sql',sql=fs.readFileSync(file,'utf8');
assert.doesNotMatch(sql.replace(/--.*$/gm,''),/\b(delete|truncate|drop)\b/i);
assert.deepEqual([...new Set(sql.match(/base-q\d{3}/g))].sort(),
 ['base-q005','base-q022','base-q023','base-q024','base-q027','base-q055','base-q056','base-q058','base-q059','base-q060'],'base-q005 plus the #1229 map, repeated verbatim');
assert.match(sql,/update lumen_commands\.quest_rules set grid_revision=5 where quest_id='base-q005' and grid_revision=1;/);
assert.equal((sql.match(/update lumen_commands\./g)||[]).length,1,'a single data write: the active revision');
for(const marker of ['1568-previous-grid','1568-previous-begin','1568-one-cohort','1568-legacy-identity','1568-mirror'])assert(sql.includes(marker),marker);
const compat=JSON.parse(fs.readFileSync('scripts/release-compatibility.json','utf8'));
assert.equal(compat.migrations['20261230120000_quest5_grid_continuity_1568.sql']?.older_client,'works');
const workflow=fs.readFileSync('.github/workflows/canonical-ledger.yml','utf8');
assert(workflow.includes('scripts/fixtures/quest-grid-continuity-1568.sql'),'the SQL fixture runs in the ledger job');

console.log('quest grid continuity #1568: base-q005 revision 1 -> 5, score',entry.logical.previousScore,'->',entry.logical.score,', unique, no twin among',seen.size,'grids');

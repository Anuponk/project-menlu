import { gameScreenSource } from './game-screen-source.mjs';
import {createTranslator} from '../src/ui/i18n.js';
// #695: read-only review of a completed quest (model + ranking review mode).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { questReviewModel, NO_OFFICIAL_TIME } from '../src/ui/quest-review.js';
import { createRankingView, RANKING_QUICK_RETRY_MS } from '../src/ui/ranking.js';
import { createRankingClient } from '../src/persistence/ranking.js';
import {reviewNeighbour,bindReviewNavigation} from '../src/ui/quest-review-navigation.js';
import {canonicalQuestList} from '../src/campaign/canonical-quests.js';
import {resolveCanonicalQuest} from '../src/campaign/playable-navigation.js';

const format = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
const quest = { id: 'base-q004', ordinal: 4, constellationId: 'real-01', gridRevision: 1 };

test('#775: a refused older capture cannot hide a confirmed current victory', async () => {
  const data=new Map(),storage={get length(){return data.size},key:i=>[...data.keys()][i],getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  const connection={async rpc(name,args){
    if(name==='lumen_ranking_finish')return args.p_operation_id==='old-reset-0'?{error:{code:'22023'}}:{data:{status:'confirmed',questId:quest.id,improved:true}};
    if(name==='lumen_ranking_board')return {data:{top:[],personal:{position:1,score:16},participating:true}};
    return {data:{eligible:true}};
  }};
  const context=()=>({owner:'owner',client:connection}),client=createRankingClient({storage,getContext:context});
  const attempt={rankingVersion:1,startedAt:1,mode:'campaign'};
  client.stage({id:'old'},{...attempt,attemptId:'old'});client.stage(quest,{...attempt,attemptId:'current'});
  const view=createRankingView({client,getContext:context,format,document:fakeDocument()});
  view.show(quest,'current-reset-0');await new Promise(r=>setTimeout(r,0));
  assert.equal(view.root.dataset.state,'ready');
  assert.deepEqual(client.entries('owner').map(e=>e.questId),['old']);
});

test('#775: reconnect refresh waits for the current capture and then shows its receipt', async () => {
  const data=new Map(),storage={get length(){return data.size},key:i=>[...data.keys()][i],getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  let connected=false,boardReads=0;
  const connection={async rpc(name,args){
    if(name==='lumen_ranking_finish')return args.p_operation_id==='old-reset-0'||!connected?{error:{code:'22023'}}:{data:{status:'ineligible',questId:quest.id,improved:false}};
    if(name==='lumen_ranking_board'){boardReads++;return {data:{top:[],participating:true}}}
    return {data:{eligible:true}};
  }};
  const context=()=>({owner:'owner',client:connection}),client=createRankingClient({storage,getContext:context});
  const attempt={rankingVersion:1,startedAt:1,mode:'campaign'};
  client.stage({id:'old'},{...attempt,attemptId:'old'});client.stage(quest,{...attempt,attemptId:'current'});
  const view=createRankingView({client,getContext:context,format,document:fakeDocument()});
  view.show(quest,'current-reset-0');await new Promise(r=>setTimeout(r,0));
  assert.equal(view.root.dataset.state,'pending');
  await view.refresh([]);assert.equal(boardReads,0,'An online/timer wake never reads an old board while this capture remains');
  connected=true;await client.flush().catch(error=>view.refresh(error.results));
  assert.equal(view.root.dataset.state,'ready');
  await view.refresh();
  const text=e=>[e.textContent,...(e.children||[]).map(text)].join(' ');
  assert.match(text(view.root),/pas retenu au classement/,'A later timer refresh retains the non-qualification notice');
  assert.deepEqual(client.entries('owner').map(e=>e.questId),['old']);
});

test('review shows saved badges as owned, the star, and never a new reward', () => {
  const model = questReviewModel({ quest, badges: { autonomy: true, mastery: true }, record: {}, lit: 4, count: 6, constellationName: 'Grande Ourse', format });
  assert.deepEqual(
    model.slots.map((s) => [s.key, s.state]),
    [['star', 'owned'], ['autonomy', 'owned'], ['speed', 'missing'], ['noError', 'missing'], ['mastery', 'owned']],
  );
  assert(!model.slots.some((s) => s.state === 'new'));
  assert.equal(model.kicker, 'TON BILAN · QUÊTE 4');
  assert.equal(model.title, 'Grande Ourse');
  assert.deepEqual([model.lit, model.count], [4, 6]);
});

test('time is the official record of the current grid revision only', () => {
  const record = { officialTimes: { 0: 200, 1: 83 } };
  assert.equal(questReviewModel({ quest, record, format }).time, 'Record : 1:23');
  // A time earned on the former board (revision 0) is not shown for revision 1.
  assert.equal(questReviewModel({ quest, record: { officialTimes: { 0: 200 } }, format }).time, NO_OFFICIAL_TIME);
  assert.equal(questReviewModel({ quest: { ...quest, gridRevision: undefined }, record, format }).time, 'Record : 3:20');
});

function fakeDocument() {
  const make = (tag) => {
    const e = { tag, children: [], dataset: {}, hidden: false, className: '', textContent: '', attributes: {} };
    e.classList = { add() {} };
    e.setAttribute = (k, v) => (e.attributes[k] = v);
    e.append = (...c) => e.children.push(...c);
    e.replaceChildren = (...c) => (e.children = [...c]);
    e.querySelector = () => null;
    Object.defineProperty(e, 'childNodes', { get: () => e.children });
    e.animate = () => { e.animated = true; };
    return e;
  };
  return { createElement: make };
}

test('ranking review mode reads the board only: no flush, neutral copy, no animation', async () => {
  const calls = [];
  const client = {
    flush: async () => (calls.push('flush'), []),
    board: async () => (calls.push('board'), { top: [{ position: 1, place: 1, nickname: 'A', score: 60, mine: true }], personal: { position: 1, place: 1, score: 60 }, participating: true }),
  };
  const updates = [];
  const view = createRankingView({ client, getContext: () => ({ owner: 'o', client }), format, document: fakeDocument(), onUpdate: (u) => updates.push(u.state) });
  view.show(quest, null, { review: true });
  assert.equal(view.root.children.at(-1).textContent, 'Chargement du classement…');
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(calls, ['board'], 'A review never flushes the ranking outbox');
  assert.deepEqual(updates, ['pending', 'ready']);
  const animated = (e) => !!e.animated || (e.children || []).some(animated);
  assert.equal(animated(view.root), false, 'No podium entrance animation in a review');
  // Errors stay neutral: no "victory saved" claim outside a victory.
  const failing = { flush: async () => [], board: async () => { throw Error('down'); } };
  const errorView = createRankingView({ client: failing, getContext: () => ({ owner: 'o', client: failing }), format, document: fakeDocument() });
  errorView.show(quest, null, { review: true });
  await new Promise((r) => setTimeout(r, 0));
  const text = errorView.root.children.at(-1).textContent;
  assert.doesNotMatch(text, /victoire/i);
  assert.equal(errorView.root.dataset.state, 'error');
});

test('wiring: completed tiles open the review; replay keeps the cooldown entry', () => {
  const source = gameScreenSource();
  assert.equal((source.match(/if\(solved\)\{openQuestReview\(quest(?:,\{filtered\})?\);return\}/g)||[]).length, 2, 'Both Mon ciel tile paths open the review');
  assert.doesNotMatch(source, /if\(solved\)\{startReplay\(legacy\);return\}/);
  const handler = source.match(/retry\.onclick=(\(\)=>\{[^\n]+\});/)[1];
  for (const competition of [false, true]) for (const kind of ['canonical','replay','new','blocked']) {
    const calls=[], q={legacyIndex:kind==='canonical'?null:3}, filtered=true;
    const run=new Function('quest','reviewQuestAvailable','competitionReturn','v2Rankings','closeQuestReview','startCanonicalQuest','startReplay','startCelestialQuest','filtered','completed','return '+handler)(
      q,()=>kind!=='blocked',competition?()=>{}:null,{close:()=>calls.push('competition')},()=>calls.push('close'),
      (quest,options)=>{assert.equal(quest,q);assert.deepEqual(options,{filtered});calls.push('canonical')},
      (index,filter)=>{assert.equal(index,3);assert.equal(filter,filtered);calls.push('replay')},
      (quest,filter)=>{assert.equal(quest,q);assert.equal(filter,filtered);calls.push('new')},filtered,kind==='replay');
    run();
    assert.deepEqual(calls,kind==='blocked'?[]:[...(competition?['competition']:[]),'close',kind],`${kind}, Competition=${competition}: access guard and original entry stay authoritative`);
  }
  assert.match(source, /if\(summary\.rank&&!victoryFacts\.review\)victoryCelebration\.amplify/);
  const review = source.slice(source.indexOf('function openQuestReview('), source.indexOf('function closeQuestReview('));
  assert.doesNotMatch(review, /victoryCelebration\.start|celestialCelebration\.start|showCelestialVictory|saveProgress|recordVictory|rankingClient\.stage/, 'A review starts no effect and writes nothing');
});

// #761: a victory podium never presents an old board as the current result.
test('victory podium: failed or pending sync shows a pending state, ineligible is explicit', async () => {
  const board = { top: [{ position: 1, place: 1, nickname: 'L', score: 55 }, { position: 2, place: 2, nickname: 'A', score: 65, mine: true }], personal: { position: 2, place: 2, score: 65 }, participating: true };
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const calls = [];
  const failing = { flush: async () => { throw Error('Ranking unavailable'); }, board: async () => (calls.push('board'), board), entries: () => [] };
  const v1 = createRankingView({ client: failing, getContext: () => ({ owner: 'o', client: failing }), format, document: fakeDocument() });
  v1.show(quest, 'op-1');
  await tick();
  assert.equal(v1.root.dataset.state, 'pending');
  assert.equal(v1.root.dataset.sync, 'retrying', '#984: a first failure is still syncing');
  assert.match(v1.root.children.at(-1).textContent, /Synchronisation en cours… Ton résultat est conservé/);
  assert.doesNotMatch(v1.root.children.at(-1).textContent, /échou|aboutit/);
  assert.deepEqual(calls, [], 'The stale board is not read as this victory result');
  const pending = { flush: async () => [{ status: 'pending' }], board: async () => (calls.push('board'), board), entries: () => [{ operationId: 'op-2' }] };
  const v2 = createRankingView({ client: pending, getContext: () => ({ owner: 'o', client: pending }), format, document: fakeDocument() });
  v2.show(quest, 'op-2');
  await tick();
  assert.equal(v2.root.dataset.state, 'pending');
  assert.equal(v2.root.dataset.sync, 'syncing');
  assert.match(v2.root.children.at(-1).textContent, /Synchronisation en cours/);
  assert.deepEqual(calls, []);
  const refused = { flush: async () => [], board: async () => board, entries: () => [], takeResult: () => ({ status: 'ineligible', questId: quest.id, improved: false }) };
  const v3 = createRankingView({ client: refused, getContext: () => ({ owner: 'o', client: refused }), format, document: fakeDocument() });
  v3.show(quest, 'op-3');
  await tick();
  assert.equal(v3.root.dataset.state, 'ready');
  const text = (e) => [e.textContent, ...(e.children || []).map(text)].join(' ');
  assert.match(text(v3.root), /pas retenu au classement/);
  assert.match(text(v3.root), /record personnel est bien enregistré/);
});

test('wiring #761/#851: qualification is decided at run start; a reset keeps the run', () => {
  const source = gameScreenSource();
  const start = source.slice(source.indexOf('function ensureAttemptStarted('), source.indexOf('attemptEngine.start();', source.indexOf('function ensureAttemptStarted(')));
  assert.match(start, /!a\.qualifying&&!socialChallenge&&currentBadgeQualification\(\)\)\{a=attemptEngine\.requalify\(true\)/);
  assert.match(source, /attemptEngine\.reset\(state\);/);
  // #921: the reset is still always confirmed, now by the in-game Lumen dialog.
  assert.match(source, /lumenConfirm\(\)\.open\(\{title:t\("board\.resetTitle"\),copy:t\("board\.resetCopy"\)/);
  assert.doesNotMatch(source, /[^.\w]confirm\(t\(/);
  assert.match(createTranslator().t("board.resetCopy"), /Tes marques seront effacées, mais le chrono continuera et les aides ou erreurs déjà comptées resteront prises en compte\./);
  assert.doesNotMatch(source, /hintUsesThisGame=0;mistakesThisGame=0;verifyUsesThisGame=0;verifyPending=null;questFailed=false;updateHintButton/);
});

test('#784: immediate canonical neighbours cross constellations and owned adventures without writes',()=>{
 const quests=canonicalQuestList(),progress={solved:{},canonicalQuestState:{}};
 const complete=q=>{if(q.legacyIndex!==null)progress.solved[q.legacyIndex]=1;else progress.canonicalQuestState[q.id]={solved:true}};
 const boundary=quests.findIndex((q,i)=>i>0&&q.packId!==quests[i-1].packId);
 quests.slice(0,boundary).forEach(complete);
 const prior=quests[boundary-1],next=quests[boundary],before=structuredClone(progress);
 const available=owned=>q=>resolveCanonicalQuest(q.ordinal,owned,progress).status==='ready';
 assert.equal(reviewNeighbour(quests,prior.id,1,available([])),null,'Unowned adventure blocks the immediate neighbour');
 assert.equal(reviewNeighbour(quests,prior.id,1,available([next.packId])),next,'First quest of owned adventure, still unfinished');
 assert.equal(reviewNeighbour(quests,next.id,-1,available([next.packId])),prior);
 assert.equal(reviewNeighbour(quests,next.id,1,available([next.packId])),null,'Purchase never unlocks the second quest prematurely');
 const constellation=quests.findIndex((q,i)=>i>0&&q.constellationId!==quests[i-1].constellationId);
 assert.equal(reviewNeighbour(quests,quests[constellation-1].id,1,available([])),quests[constellation]);
 assert.equal(reviewNeighbour(quests,quests[0].id,-1,available([])),null);
 assert.equal(reviewNeighbour(quests,quests.at(-1).id,1,()=>true),null);
 const later=quests.find(q=>q.packId!==next.packId&&q.ordinal>next.ordinal);
 assert.equal(resolveCanonicalQuest(later.ordinal,[later.packId],{}).status,'ready','Independently purchased entry #783');
 assert.equal(reviewNeighbour(quests,prior.id,1,available([later.packId])),null,'Never jump across a locked adventure');
 assert.deepEqual(progress,before,'Browsing preserves the full progress object');
});

test('#784: unfinished view owns no badge, time or victory',()=>{
 const model=questReviewModel({quest,completed:false,badges:{mastery:true},record:{officialTimes:{1:9}},format});
 assert.equal(model.time,'À jouer');assert.match(model.subtitle,/À jouer/);
 assert(model.slots.every(s=>s.state==='missing'));
});

function reviewGestureFixture() {
 const events={},moves=[],captures=[];
 const host={addEventListener:(name,fn)=>events[name]=fn,setPointerCapture:id=>captures.push(id),contains:()=>true};
 const target={closest:()=>null},button={closest:()=>({})};
 let active=true;
 bindReviewNavigation(host,{active:()=>active,navigate:d=>(moves.push(d),true),viewport:()=>390});
 const pointer=(name,x,y,overrides={})=>events[name]({target,clientX:x,clientY:y,pointerType:'touch',pointerId:1,isPrimary:true,...overrides});
 return {events,host,target,button,moves,captures,pointer,setActive:value=>{active=value}};
}

test('#784: intentional swipe and keyboard preserve edges, native gestures and controls',()=>{
 const {events,moves,captures,pointer,target,button}=reviewGestureFixture();
 const swipe=(from,to,overrides)=>{pointer('pointerdown',...from,overrides);pointer('pointermove',...to,overrides);pointer('pointerup',...to,overrides)};
 swipe([220,100],[100,120]);swipe([100,100],[230,110]);assert.deepEqual(moves,[1,-1]);assert.deepEqual(captures,[1,1]);
 swipe([5,100],[160,100]);swipe([385,100],[200,100]);swipe([220,100],[210,220]);swipe([220,100],[180,105]);swipe([220,100],[100,100],{target:button});swipe([220,100],[100,100],{pointerType:'mouse'});
 assert.deepEqual(moves,[1,-1],'Edges, vertical, short, button and mouse gestures are ignored');
 let prevented=0;const key=(key,target)=>events.keydown({key,target,preventDefault:()=>prevented++});
 key('ArrowRight',target);key('ArrowLeft',target);key('ArrowRight',button);
 assert.deepEqual(moves,[1,-1,1,-1]);assert.equal(prevented,2);
});

test('#817: capture starts after horizontal intent and cancelled or inactive gestures stay cancelled',()=>{
 const {captures,moves,pointer,setActive}=reviewGestureFixture();
 pointer('pointerdown',240,100);
 pointer('pointermove',236,102);
 assert.deepEqual(captures,[],'An ordinary tap stays on its original element');
 pointer('pointermove',210,105);
 assert.deepEqual(captures,[1],'Horizontal intent captures on the stable review');
 pointer('pointercancel',210,105);
 pointer('pointerup',90,110);
 assert.deepEqual(moves,[]);
 pointer('pointerdown',240,100);
 pointer('pointerdown',235,110,{pointerId:2,isPrimary:false});
 pointer('pointerup',90,110);
 assert.deepEqual(moves,[],'A second touch cancels single-finger navigation');
 pointer('pointerdown',240,100);
 setActive(false);
 pointer('pointerup',90,110);
 assert.deepEqual(moves,[],'A layout leaving the results phase cannot navigate');
});

test('#784: late podium requests cannot overwrite a rapidly browsed target',async()=>{
 const pending=[],connection={},context=()=>({owner:'o',client:connection});
 const client={board:q=>new Promise(resolve=>pending.push({q,resolve})),flush:()=>{throw Error('No write during browsing')}};
 const view=createRankingView({client,getContext:context,format,document:fakeDocument()});
 const q2={...quest,id:'second'},q3={...quest,id:'third'};
 view.show(quest,null,{review:true});view.show(q2,null,{review:true});view.show(q3,null,{review:true});
 assert.equal(view.root.dataset.state,'pending');
 const board=name=>({top:[{position:1,place:1,nickname:name,score:9}],participating:true});
 pending[2].resolve(board('target'));await new Promise(r=>setTimeout(r,0));
 pending[0].resolve(board('stale'));pending[1].resolve(board('stale'));await new Promise(r=>setTimeout(r,0));
 const text=e=>[e.textContent,...(e.children||[]).map(text)].join(' ');
 assert.match(text(view.root),/target/);assert.doesNotMatch(text(view.root),/stale/);
});

test('#784: returning to the same quest still rejects an earlier official-record response',async()=>{
 const source=gameScreenSource();
 const fn=source.slice(source.indexOf('async function refreshReviewOfficialTime('),source.indexOf('function closeQuestReview('));
 const pending=[],shown=[],client={rpc:()=>new Promise(resolve=>pending.push(resolve))};
 const context=vm.createContext({lumenUser:{id:'owner'},lumenSupabase:client,qaActive:false,officialTimingSupported:()=>true,questRecordLabel:data=>data.label,t:createTranslator().t,formatDuration:format,setVictoryTime:text=>shown.push(text),questReview:{quest}});
 vm.runInContext(fn,context);
 const old=context.refreshReviewOfficialTime(quest);
 context.questReview={quest:{...quest,id:'other'}};
 context.questReview={quest};
 const current=context.refreshReviewOfficialTime(quest);
 pending[1]({data:{label:'Record : 0:50'}});await current;
 pending[0]({data:{label:'Record : 9:00'}});await old;
 assert.deepEqual(shown,['Record : 0:50']);
});

test('#784: a swipe consumes only its compatibility click, never the next tap',()=>{
 const {events,host,pointer}=reviewGestureFixture();
 pointer('pointerdown',240,100);
 pointer('pointermove',190,100);
 pointer('pointerup',100,100);
 let consumed=0;const click={detail:1,target:host,preventDefault:()=>consumed++,stopImmediatePropagation:()=>consumed++};
 events.click(click);assert.equal(consumed,2,'The swipe cannot activate the backdrop or a CTA');
 pointer('pointerdown',100,100);events.click(click);assert.equal(consumed,2,'The next intentional tap is preserved');
 pointer('pointerdown',240,100);
 pointer('pointermove',220,100);
 pointer('pointerup',215,100);
 events.click(click);assert.equal(consumed,4,'A captured drag under the navigation threshold cannot click the backdrop');
});

// #851: record personnel 0:54, podium 1:11. The current run's refusal is
// explained by its proven cause, and the two times are shown side by side.
async function rankedOutcome({begin,finish,qualifying=true}){
  const data=new Map(),storage={get length(){return data.size},key:i=>[...data.keys()][i],getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  const connection={async rpc(name){
    if(name==='lumen_ranking_begin')return {data:begin};
    if(name==='lumen_ranking_finish')return {data:{questId:quest.id,...finish}};
    if(name==='lumen_ranking_board')return {data:{top:[{position:1,place:1,nickname:'Anupon',score:58},{position:2,place:2,nickname:'Loutre',score:71,mine:true}],personal:{position:2,place:2,score:71,mine:true},participating:true}};
    return {data:null};
  }};
  const context=()=>({owner:'owner',client:connection}),client=createRankingClient({storage,getContext:context});
  client.stage(quest,{rankingVersion:1,startedAt:1,mode:'campaign',attemptId:'run',runSegment:0,resetCount:3,qualifying});
  const view=createRankingView({client,getContext:context,format,document:fakeDocument()});
  view.show(quest,'run-reset-0',{personalBest:54});await new Promise(r=>setTimeout(r,0));
  const text=e=>[e.textContent,...(e.children||[]).map(text)].join(' ');
  return text(view.root);
}
test('#851: a run begun inside the 15-minute window is explained, never shown as the podium result', async () => {
  const shown=await rankedOutcome({begin:{eligible:false},finish:{status:'ineligible',improved:false}});
  assert.match(shown,/Record personnel : 0:54/);
  assert.match(shown,/Meilleur temps classé : 1:11/);
  assert.match(shown,/15 min minimum entre deux essais classés/);
});
test('#851: a non-qualifying run names that cause, not the ranking window', async () => {
  const shown=await rankedOutcome({begin:{eligible:true},finish:{status:'ineligible',improved:false},qualifying:false});
  assert.match(shown,/n’était pas qualifiant/);
  assert.doesNotMatch(shown,/15 min minimum entre deux essais classés/);
});
test('#851: a confirmed run that does not beat the ranked best says so', async () => {
  const shown=await rankedOutcome({begin:{eligible:true},finish:{status:'confirmed',improved:false}});
  assert.match(shown,/ne bat pas ton meilleur temps classé/);
});
test('#851: the client never invents a cause the server did not prove', async () => {
  const {rankingReason}=await import('../src/persistence/ranking.js');
  assert.equal(rankingReason({status:'ineligible'},{eligible:true},{qualifying:true}),'unknown');
  assert.equal(rankingReason({status:'ineligible'},{eligible:false},{qualifying:false}),'cooldown');
  assert.equal(rankingReason({status:'confirmed',improved:true},{eligible:true},{}),'improved');
  assert.equal(rankingReason({status:'pending'},{eligible:true},{}),null);
});

test('#754 ranking and official records use English without changing player nicknames or results', async () => {
  const t = createTranslator({ locale: 'en' }).t;
  const nickname = 'Étoile du matin';
  const personal = { position: 4, place: 4, score: 83, nickname, mine: true };
  const client = { board: async () => ({ top: [{ position: 1, place: 1, score: 60, nickname, virtual: true }], personal, participating: true }) };
  const view = createRankingView({ client, getContext: () => ({owner: 'o', client}), format, document: fakeDocument(), t });
  view.show(quest, null, { review: true, personalBest: 78 });
  assert.equal(view.root.children.at(-1).textContent, 'Loading leaderboard…');
  await new Promise(resolve => setTimeout(resolve, 0));
  const readText = element => [element.textContent, ...element.children.map(readText)].join(' ');
  assert.equal(view.root.attributes['aria-label'], 'Puzzle leaderboard');
  assert.match(readText(view.root), /Étoile du matin/);
  assert.match(readText(view.root), /You: 4th/);
  assert.match(readText(view.root), /Personal record: 1:18/);
  const model = questReviewModel({ quest, record: { officialTimes: { 0: 200, 1: 83 } }, format, t });
  assert.equal(model.time, 'Record: 1:23');
  assert.equal(model.kicker, 'YOUR RESULTS · QUEST 4');
  assert.deepEqual(model.slots.map(s => s.label), ['Star', 'Independence', 'Speed', 'Flawless', 'Mastery']);
});

test('#995: the 30 s background wake never re-reads a ready podium without a new receipt', async () => {
  let boardReads = 0;
  let board = async () => (boardReads++, { top: [{ position: 1, place: 1, nickname: 'A', score: 60, mine: true }], personal: { position: 1, place: 1, score: 60 }, participating: true });
  const client = { flush: async () => [], entries: () => [], board: (...a) => board(...a) };
  const view = createRankingView({ client, getContext: () => ({ owner: 'o', client }), format, document: fakeDocument() });
  view.show(quest, 'op-1');
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(view.root.dataset.state, 'ready');
  assert.equal(boardReads, 1);
  // Victory screen left open: every 30 s tick used to read the board again.
  for (let i = 0; i < 4; i++) await view.refresh([], { background: true });
  assert.equal(boardReads, 1, 'No board read while nothing changed');
  // A settled capture in the same tick still refreshes the podium.
  await view.refresh([{ operationId: 'op-2', status: 'confirmed', questId: quest.id, improved: true }], { background: true });
  assert.equal(boardReads, 2);
  // Reconnect or explicit refresh keeps reading the board.
  await view.refresh([]);
  assert.equal(boardReads, 3);
  // A board that failed to load is retried by the background wake.
  board = async () => { boardReads++; throw Error('down'); };
  await view.refresh([]);
  assert.notEqual(view.root.dataset.state, 'ready');
  board = async () => (boardReads++, { top: [], participating: true });
  await view.refresh([], { background: true });
  assert.equal(view.root.dataset.state, 'ready', 'A non-ready podium is retried in the background');
  assert.equal(boardReads, 5);
});

// #984: transient failures are « syncing », the podium appears by itself once the
// server confirms, failed only after repeated failures, offline is distinct.
test('victory podium #984: retrying, automatic refresh, persistent failure, offline', async () => {
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const board = { top: [{ position: 1, place: 1, nickname: 'Moi', score: 18, mine: true }], personal: { position: 1, place: 1, score: 18 }, participating: true };
  const make = (plan) => {
    const timers = [], reads = [];
    let outbox = [{ operationId: 'op' }];
    const client = {
      flush: async () => { const next = plan.shift(); if (next === 'fail') throw Error('Ranking unavailable'); outbox = []; return [{ operationId: 'op', status: 'confirmed', questId: quest.id }]; },
      board: async () => (reads.push('board'), board),
      entries: () => outbox,
      takeResult: () => ({ status: 'confirmed', improved: true }),
    };
    const view = createRankingView({ client, getContext: () => ({ owner: 'o', client }), format, document: fakeDocument(), setTimer: (fn, ms) => timers.push({ fn, ms }) });
    return { view, timers, reads };
  };
  const line = (v) => v.root.children.at(-1).textContent;
  // Slow then confirmed: one early retry, then the podium replaces the waiting state.
  const a = make(['fail', 'ok']);
  a.view.show(quest, 'op');
  await tick();
  assert.equal(a.view.root.dataset.sync, 'retrying');
  assert.deepEqual(a.reads, [], 'no board (no rank claim) before confirmation');
  assert.deepEqual(a.timers.map((x) => x.ms), [RANKING_QUICK_RETRY_MS], 'exactly one quick retry, no polling');
  a.timers[0].fn();
  await tick(); await tick();
  assert.equal(a.view.root.dataset.state, 'ready', 'confirmed later: podium refreshed automatically');
  assert.equal(a.view.root.dataset.sync, undefined);
  // Still failing: failed only after RANKING_FAILED_AFTER tries (quick retry + 30 s wake).
  const b = make(['fail', 'fail']);
  b.view.show(quest, 'op');
  await tick();
  b.timers[0].fn();
  await tick(); await tick();
  assert.equal(b.view.root.dataset.sync, 'retrying', 'second failure: still syncing');
  b.view.noteFailure();
  assert.equal(b.view.root.dataset.sync, 'failed');
  assert.match(line(b.view), /aboutit pas encore.*conservé.*automatiquement/);
  assert.equal(b.timers.length, 1, 'never more than one quick retry per victory');
  // Offline: explicit waiting for the network, not a failure.
  const online = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true });
  try {
    const c = make(['fail']);
    c.view.show(quest, 'op');
    await tick();
    assert.equal(c.view.root.dataset.state, 'offline');
    assert.equal(c.view.root.dataset.sync, 'offline');
    assert.match(line(c.view), /Hors ligne.*sauvegardée/);
  } finally {
    if (online) Object.defineProperty(globalThis, 'navigator', online); else delete globalThis.navigator;
  }
});

test('#1389: reviewed later, a result without a place says why when the server knows it', async () => {
  const readText = element => [element.textContent, ...element.children.map(readText)].join(' ');
  const top = [{ position: 1, place: 1, score: 151, nickname: 'Ana', mine: false }];
  const review = async (board, personalBest, locale = 'fr') => {
    const t = createTranslator({ locale }).t;
    const client = { board: async () => ({ top, participating: true, ...board }) };
    const view = createRankingView({ client, getContext: () => ({ owner: 'o', client }), format, document: fakeDocument(), t });
    view.show(quest, null, { review: true, personalBest });
    await new Promise(resolve => setTimeout(resolve, 0));
    return readText(view.root);
  };
  // Le Vitrail, 21/12: a personal record of 2:49, refused for the 15-minute window.
  let text = await review({ personalReason: 'cooldown' }, 169);
  assert.match(text, /dernier essai terminé a commencé moins de 15 min après un essai classé/);
  assert.match(text, /record personnel reste enregistré/);
  assert.doesNotMatch(text, /Aucun temps compétitif/, 'the generic line no longer hides a known reason');
  assert.match(await review({ personalReason: 'cooldown' }, 169, 'en'), /started less than 15 minutes after a ranked attempt/);
  assert.match(await review({ personalReason: 'cooldown' }, 169, 'es'), /menos de 15 min después de un intento clasificado/);
  assert.match(await review({ personalReason: 'not_qualifying' }, 169), /dernier essai terminé n’était pas qualifiant/);
  // Unknown reason: the record is not ranked; nothing is invented.
  text = await review({ personalReason: null }, 169);
  assert.match(text, /Ton record personnel n’est pas au classement de cette révision/);
  assert.doesNotMatch(text, /15 min/);
  // No record and no reason: unchanged.
  assert.match(await review({}, null), /Aucun temps compétitif pour cette révision/);
  // A withdrawn player: the existing note speaks, no reason is shown.
  text = await review({ participating: false, withdrawn: true, personalReason: 'cooldown' }, 169);
  assert.doesNotMatch(text, /15 min après/);
  // A ranked player: the place is shown, never a reason (an old server sends none either).
  text = await review({ personal: { position: 2, place: 2, score: 169, nickname: 'Moi', mine: true }, personalReason: null }, 169);
  assert.doesNotMatch(text, /pas au classement|Aucun temps compétitif/);
});

test('#1371: a guest merged into an account elsewhere is told so, never « Participation désactivée »', async () => {
  const readText = element => [element.textContent, ...element.children.map(readText)].join(' ');
  const show = async ({ board, merged, locale = 'fr', operation = null }) => {
    const t = createTranslator({ locale }).t, asked = [];
    const client = { board: async () => ({ top: [], ...board }), flush: async () => [] };
    const mergedElsewhere = merged === undefined ? undefined : async owner => { asked.push(owner); if (merged instanceof Error) throw merged; return merged; };
    const view = createRankingView({ client, getContext: () => ({ owner: 'guest-old', client, guest: true }), format, document: fakeDocument(), t, mergedElsewhere });
    view.show(quest, operation, operation ? {} : { review: true });
    await new Promise(resolve => setTimeout(resolve, 0));
    return { text: readText(view.root), asked, state: view.root.dataset.state };
  };
  const withdrawn = { participating: false, withdrawn: true };
  // Owner's test of 30/12: the quest 7 result of a guest merged in another browser.
  let seen = await show({ board: withdrawn, merged: true, operation: 'op-q7' });
  assert.equal(seen.state, 'ready');
  assert.doesNotMatch(seen.text, /Participation désactivée|Réinscription/, 'no opt-out line for a merged guest');
  assert.match(seen.text, /rejoint ton compte/);
  assert.match(seen.text, /Connecte-toi/, 'the player is offered to sign in');
  assert.deepEqual(seen.asked, ['guest-old'], 'asked about this guest, once');
  assert.match((await show({ board: withdrawn, merged: true, locale: 'en' })).text, /joined your account/);
  assert.match((await show({ board: withdrawn, merged: true, locale: 'es' })).text, /se unieron a tu cuenta/);
  // A withdrawal by choice, an unreachable answer or no question at all: unchanged.
  assert.match((await show({ board: withdrawn, merged: false })).text, /Participation désactivée/);
  assert.match((await show({ board: withdrawn, merged: new Error('offline') })).text, /Participation désactivée/);
  assert.match((await show({ board: withdrawn })).text, /Participation désactivée/);
  // A participating player is never asked.
  seen = await show({ board: { participating: true }, merged: true });
  assert.deepEqual(seen.asked, [], 'no question when the player takes part');
  assert.doesNotMatch(seen.text, /rejoint ton compte/);
});

// #1570 « Mes défis » : les deux historiques (envoyés, relevés), le tri par date de résultat
// et l'archivage des invitations sans réponse.
import test from 'node:test';
import assert from 'node:assert/strict';
import {ARCHIVE_LIMIT,archiveState,buildChallengeHistory,createChallengeArchive,historyWhen} from '../src/campaign/challenge-history.js';
import {renderChallengeHistory} from '../src/campaign/duel-view.js';
import {createTranslator} from '../src/ui/i18n.js';
import {createChallengeClient} from '../src/campaign/social-challenge.js';

const {t}=createTranslator({locale:'fr'});
const fmt=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
const NOW=Date.parse('2026-12-30T12:00:00Z'),DAY=86400e3,iso=ms=>new Date(ms).toISOString();
const ctx={t,formatDuration:fmt,questLabel:r=>r?'Quête '+(r.puzzle_id??'?'):'',when:at=>historyWhen(at,{t,locale:'fr',now:NOW})};
const sentRow=(id,{created=NOW-DAY,participants=[],source=90}={})=>({challenge_id:id,puzzle_id:12,created_at:iso(created),source_duration_seconds:source,source_autonomy:true,
 source_mastery:false,source_first_play:true,participant_count:participants.length,unread_count:0,participants});
const part=(name,status,duration,completed)=>({name,status,duration_seconds:duration,autonomy:true,mastery:false,previously_played:false,completed_at:completed?iso(completed):null});
const playedRow=(id,{sender='Nouveau',status='completed',mine=84,theirs=98,completed=NOW-30*60e3,started=NOW-40*60e3}={})=>({challenge_id:id,puzzle_id:16,sender_display_name:sender,
 created_at:iso(started-60e3),participant_status:status,participant_display_name:'Habituel',participant_started_at:iso(started),participant_completed_at:status==='started'?null:iso(completed),
 participant_duration_seconds:status==='started'?null:mine,participant_autonomy:status==='started'?null:true,participant_mastery:false,participant_assistance_used:false,
 source_duration_seconds:status==='started'?null:theirs,source_autonomy:status==='started'?null:true,source_first_play:false,invited:false});
const names=html=>[...html.matchAll(/class="history-name">([^<]+)</g)].map(m=>m[1]);

test('30/12 regression: the duel won on a shared link is the first result for the player who took it up', () => {
 // His own 19 old invitations, never answered, filled the list; the duel he won was nowhere.
 const sent=Array.from({length:19},(_,i)=>sentRow('old'+i,{created:NOW-(40+i)*DAY}));
 const history=buildChallengeHistory({sent,inbox:{received:[],sent:[]},played:[playedRow('duel3012')],now:NOW});
 assert.equal(history.finished.length,1);
 const [duel]=history.finished;
 assert.deepEqual([duel.challengeId,duel.direction,duel.name,duel.state,duel.openable],['duel3012','received','Nouveau','won',true]);
 assert.equal(history.waiting.length,0,'old unanswered invitations no longer bury the result');
 assert.equal(history.archived.length,19,'they stay reachable under « Archivés »');
 const html=renderChallengeHistory(history,ctx);
 assert.match(html,/^<section class="history-section history-finished"/,'results come first when there is nothing to play');
 assert.match(html,/Nouveau.*Reçu.*Quête 16.*aujourd’hui, \d\d:\d\d.*Gagné.*Toi.*1:24.*Nouveau.*1:38.*14 s d’avance/s);
 assert.match(html,/Archivés \(19\)/);
});

test('the sender sees the same duel once, with the opposite verdict and the result date', () => {
 const row=sentRow('duel3012',{source:98,participants:[part('Habituel','completed',84,NOW-30*60e3)]});
 const inbox={received:[],sent:[{challenge_id:'duel3012',recipient:'Habituel',status:'completed',duration_seconds:84,created_at:iso(NOW-DAY)}]};
 const history=buildChallengeHistory({sent:[row],inbox,played:[],now:NOW});
 assert.equal(history.entries.size,1,'the invitation and the participation are one duel');
 assert.deepEqual([history.finished[0].direction,history.finished[0].state,history.finished[0].at],['sent','lost',NOW-30*60e3]);
 assert.match(renderChallengeHistory(history,ctx),/Habituel.*Envoyé.*Perdu.*Toi.*1:38.*Habituel.*1:24/s);
});

test('a received duel listed by the inbox and by the new reader appears once', () => {
 const inbox={received:[{challenge_id:'r1',sender:'Ana',puzzle_id:3,status:'completed',created_at:iso(NOW-2*DAY)}],sent:[]};
 const history=buildChallengeHistory({sent:[],inbox,played:[playedRow('r1',{sender:'Ana'})],now:NOW});
 assert.equal(history.entries.size,1);
 assert.deepEqual(history.missing,[],'no extra read when the reader already has both times');
 assert.equal(buildChallengeHistory({sent:[sentRow('mine')],played:[playedRow('mine')],now:NOW}).entries.size,1,'my own challenge is never a received one');
});

test('finished duels are sorted by result date, sent and received together', () => {
 const sent=[sentRow('s-old',{created:NOW-50*DAY,participants:[part('A','completed',95,NOW-60e3)]}),sentRow('s-new',{created:NOW-DAY,participants:[part('B','completed',95,NOW-5*DAY)]})];
 const played=[playedRow('r-mid',{sender:'C',completed:NOW-2*60*60e3})];
 const history=buildChallengeHistory({sent,played,now:NOW});
 assert.deepEqual(history.finished.map(e=>e.name),['A','C','B'],'an old challenge that just got a result comes first');
 const many=buildChallengeHistory({played:Array.from({length:25},(_,i)=>playedRow('p'+i,{sender:'P'+i,completed:NOW-i*60e3})),now:NOW});
 const html=renderChallengeHistory(many,{...ctx,finishedLimit:10});
 assert.equal(names(html).length,10,'ten results, then « Afficher plus »');
 assert.equal(names(html)[0],'P0');
 assert.match(html,/data-history-more="1">Afficher plus \(15\)/);
 assert.equal(names(renderChallengeHistory(many,{...ctx,finishedLimit:30})).length,25,'nothing is hidden for good');
});

test('to play: a received challenge offers to take it up; tapping a card never starts an attempt', () => {
 const inbox={received:[{challenge_id:'p1',sender:'Ana',puzzle_id:3,status:'pending',created_at:iso(NOW-DAY)}],sent:[]};
 const history=buildChallengeHistory({sent:[],inbox,played:[playedRow('p2',{sender:'Bo',status:'started'})],now:NOW});
 assert.deepEqual(history.play.map(e=>[e.challengeId,e.state,e.playStatus]),[['p2','playing-me','started'],['p1','pending-me','pending']]);
 const html=renderChallengeHistory(history,ctx);
 assert.match(html,/Bo.*Reçu.*Ta tentative est en cours.*data-history-play="p2" class="history-primary">Reprendre/s);
 assert.match(html,/Ana.*À toi de jouer.*data-history-play="p1" class="history-primary">Relever le défi/s);
 assert.doesNotMatch(html,/data-history-open/,'an unfinished duel has no detail to open, and its card is not a button');
 assert.doesNotMatch(html,/0:00|Gagné|Perdu/,'no invented score');
});

test('unanswered invitations: manual archive, automatic after 30 days, back on a late participation', () => {
 const fresh=sentRow('fresh',{created:NOW-3*DAY}),old=sentRow('old',{created:NOW-31*DAY});
 assert.equal(archiveState(fresh,{},NOW),null);
 assert.equal(archiveState(old,{},NOW),'auto');
 assert.equal(archiveState(sentRow('edge',{created:NOW-29*DAY}),{},NOW),null,'29 days: still in the list');
 assert.equal(archiveState(fresh,{fresh:'a'},NOW),'manual');
 assert.equal(archiveState(old,{old:'k'},NOW),null,'put back by the player: stays');
 // A participation, even only started, is never an unanswered invitation.
 const late={...old,participants:[part('Late','started',null,null)]};
 assert.equal(archiveState(late,{old:'a'},NOW),null);
 const history=buildChallengeHistory({sent:[fresh,old,late,sentRow('done',{created:NOW-90*DAY,participants:[part('Z','completed',80,NOW-89*DAY)]})],marks:{old:'a'},now:NOW});
 assert.deepEqual(history.waiting.map(e=>e.challengeId).sort(),['fresh','old'],'the late participant brings it back (and the archive mark no longer hides it)');
 assert.deepEqual(history.finished.map(e=>e.challengeId),['done'],'an old finished duel is never archived');
 assert.deepEqual(history.unanswered,['fresh']);
 const invited=buildChallengeHistory({sent:[sentRow('inv',{created:NOW-2*DAY})],inbox:{received:[],sent:[{challenge_id:'inv',recipient:'Loutre',status:'pending',created_at:iso(NOW-2*DAY)}]},now:NOW});
 assert.match(renderChallengeHistory(invited,ctx),/Loutre.*Envoyé.*En attente de Loutre.*data-history-archive="inv">Archiver/s);
 const several=buildChallengeHistory({sent:[sentRow('a'),sentRow('b'),sentRow('c',{created:NOW-40*DAY})],now:NOW});
 const html=renderChallengeHistory(several,ctx);
 assert.match(html,/2 invitations sans réponse.*data-history-archive-all="1">Tout archiver/s);
 assert.match(html,/<details class="history-archived"[^>]*><summary>Archivés \(1\)<\/summary>.*30 jours.*le lien reste valable.*data-history-restore="c">Remettre dans la liste/s);
});

test('older server: the targeted inbox still shows, a finished duel waits for its detail', () => {
 const inbox={received:[{challenge_id:'r1',sender:'Ana',puzzle_id:3,status:'completed',created_at:iso(NOW-DAY)}],sent:[]};
 const loading=buildChallengeHistory({inbox,played:null,now:NOW});
 assert.deepEqual(loading.missing,['r1']);
 assert.equal(loading.finished[0].state,'loading');
 assert.match(renderChallengeHistory(loading,ctx),/Chargement du duel…/);
 const detail={challenge_id:'r1',puzzle_id:3,sender_display_name:'Ana',source_duration_seconds:70,source_autonomy:true,participant_status:'completed',participant_duration_seconds:65,participant_autonomy:true,participant_started_at:iso(NOW-2*60e3)};
 const ready=buildChallengeHistory({inbox,played:null,details:new Map([['r1',detail]]),now:NOW});
 assert.deepEqual([ready.finished[0].state,ready.finished[0].openable,ready.missing.length],['won',true,0]);
 assert.equal(buildChallengeHistory({inbox,played:null,details:new Map([['r1','error']]),now:NOW}).finished[0].state,'error');
});

test('the challenge client reads the taken-up challenges and falls back on an older server', async () => {
 const calls=[];
 const client=createChallengeClient({rpc:async(name,args)=>{calls.push([name,args]);return {data:[{challenge_id:'x'}],error:null}}},{getAnonymousId:()=>'anon',getDisplayName:()=>'Moi'});
 assert.deepEqual(await client.played(),[{challenge_id:'x'}]);
 assert.equal(calls[0][0],'lumen_list_played_challenges_v1');
 assert.equal(calls[0][1].p_anonymous_id,'anon');
 const old=createChallengeClient({rpc:async()=>({data:null,error:{code:'PGRST202'},status:404})});
 assert.equal(await old.played(),null,'absent reader: null, not an error');
 const broken=createChallengeClient({rpc:async()=>({data:null,error:{code:'42501'},status:403})});
 await assert.rejects(()=>broken.played());
});

test('the archive store: per account, bounded, tolerant, no server call', () => {
 const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 let owner='u1',clock=1;
 const store=createChallengeArchive({storage,owner:()=>owner,now:()=>clock++});
 store.archive('a');store.archive(['b','c']);
 assert.deepEqual(store.marks(),{a:'a',b:'a',c:'a'});
 store.restore('b');
 assert.equal(store.marks().b,'k','put back, kept visible even past 30 days');
 owner='u2';assert.deepEqual(store.marks(),{},'another account on this device has its own list');
 owner='u1';map.set('lumenChallengeArchiveV1:u1','{broken');assert.deepEqual(store.marks(),{});
 store.archive(Array.from({length:ARCHIVE_LIMIT+20},(_,i)=>'id'+i));
 assert.equal(Object.keys(store.marks()).length,ARCHIVE_LIMIT,'bounded size');
 const failing=createChallengeArchive({storage:{getItem:()=>{throw Error('blocked')},setItem:()=>{throw Error('blocked')}}});
 assert.doesNotThrow(()=>failing.archive('a'));assert.deepEqual(failing.marks(),{});
});

test('dates: the hour for recent duels, the date otherwise', () => {
 const at=new Date(2026,5,10,7,12).getTime(),now=new Date(2026,5,10,18,0).getTime();
 assert.equal(historyWhen(at,{t,locale:'fr',now}),'aujourd’hui, 07:12');
 assert.equal(historyWhen(at,{t,locale:'fr',now:now+DAY}),'hier, 07:12');
 assert.equal(historyWhen(at,{t,locale:'fr',now:now+3*DAY}),'10 juin, 07:12');
 assert.equal(historyWhen(at,{t,locale:'fr',now:now+20*DAY}),'10 juin','older: the date alone');
 assert.equal(historyWhen(at,{t,locale:'fr',now:new Date(2027,1,1).getTime()}),'10 juin 2026','another year: the year');
 assert.equal(historyWhen(0,{t}),'');
 assert.match(historyWhen(at,{t:createTranslator({locale:'en'}).t,locale:'en',now}),/^today, 07:12$/);
});

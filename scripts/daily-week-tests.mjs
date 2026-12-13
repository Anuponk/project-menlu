import {createTranslator} from '../src/ui/i18n.js';
import assert from 'node:assert/strict';
import {summarizeWeek,weekMonday,weekNavigation,FIRST_DAILY_WEEK} from '../src/campaign/daily-week.js';
import {renderDailyWeek,formatWeekRange} from '../src/ui/daily-view.js';

// #882 Lot 3 PR C: « Ta semaine dans les étoiles » (own days only).
assert.equal(weekMonday('2026-11-23'),'2026-11-23');
assert.equal(weekMonday('2026-11-29'),'2026-11-23','Sunday belongs to the ISO week started on Monday');
assert.equal(weekMonday('2026-12-02'),'2026-11-30');
assert.equal(weekMonday('2027-03-28'),'2027-03-22','DST change (Paris) does not shift the week');
assert.equal(FIRST_DAILY_WEEK,'2026-11-23');

const run=score=>({status:'completed',score,seconds:score});
const week={monday:'2026-11-30',days:[
 {day:'2026-11-30',state:'completed',final:true,run:run(140),general_rank:2,general_total:40,friends_rank:1,friends_total:3},
 {day:'2026-12-01',state:'missed',final:true},
 {day:'2026-12-02',state:'completed',final:true,run:run(95),general_rank:7,general_total:38,friends_rank:1,friends_total:1},
 {day:'2026-12-03',state:'abandoned',final:true,run:{status:'abandoned'}},
 {day:'2026-12-04',state:'completed',final:false,run:run(120),general_rank:null,general_total:41,friends_rank:2,friends_total:4},
 {day:'2026-12-05',state:'started',final:false,run:{status:'started'}},
 {day:'2026-12-06',state:'future'}]};
const s=summarizeWeek(week);
assert.deepEqual(s.days.map(d=>d.letter),['L','M','M','J','V','S','D']);
assert.equal(s.participations,5,'completed, abandoned and in-progress days count as participations');
assert.equal(s.completed,3);
assert.equal(s.openDays,6);
assert.equal(s.podiums,1,'general rank ≤ 3 only');
assert.equal(s.friendsWins,1,'a first place alone among friends is not a win');
assert.deepEqual(s.bestGeneral,{rank:2,total:40,day:'2026-11-30'});
assert.deepEqual(s.bestFriends,{rank:1,total:3,day:'2026-11-30'});
assert.deepEqual(s.bestTime,{score:95,day:'2026-12-02'});
assert.equal(s.days[4].generalRank,null,'opted-out day keeps no general rank');
assert.equal(s.provisional,true);assert.equal(s.frozen,false);

const past=summarizeWeek({monday:'2026-11-23',days:Array.from({length:7},(_,i)=>({day:'2026-11-'+(23+i),state:i===0?'completed':'missed',final:true,run:i===0?run(80):undefined,general_rank:i===0?1:null,general_total:i===0?3:null}))});
assert.equal(past.frozen,true);assert.equal(past.provisional,false);
const empty=summarizeWeek({monday:'2026-11-30',days:[{day:'2026-11-30',state:'missed',final:false}]});
assert.equal(empty.participations,0);assert.equal(empty.days[6].state,'future','missing days are never invented as played');
assert.equal(summarizeWeek({monday:'2026-11-30',days:[{day:'2026-11-30',state:'weird',run:run(1),general_rank:1}]}).days[0].state,'missed','unknown states are not shown as played');

assert.deepEqual(weekNavigation('2026-11-23','2026-11-25'),{previous:null,next:null,current:true},'no week before the first schedule week');
assert.deepEqual(weekNavigation('2026-11-30','2026-12-09'),{previous:'2026-11-23',next:'2026-12-07',current:false});
assert.deepEqual(weekNavigation('2026-12-07','2026-12-09'),{previous:'2026-11-30',next:null,current:true},'never after the current week');


const fmt=x=>Math.floor(x/60)+':'+String(x%60).padStart(2,'0');
const html=renderDailyWeek(s,{formatDuration:fmt});
assert.equal((html.match(/class="daily-week-day /g)||[]).length,7);
assert.match(html,/daily-week-day completed podium/);
assert.match(html,/daily-week-day completed provisional/);
assert.match(html,/<strong>5\/7<\/strong>/);
assert.match(html,/<strong>2e<\/strong> sur 40/);
assert.match(html,/<strong>1:35<\/strong>/);
assert.match(html,/podium général \(2e\) et 1er parmi tes amis/);
assert.match(html,/Classements provisoires/);
assert.match(renderDailyWeek(past),/Semaine terminée : classements figés/);
assert.match(renderDailyWeek(empty),/Aucun défi du jour joué cette semaine/);
assert.equal(formatWeekRange('2026-11-30','2026-12-06'),'Semaine du 30 novembre au 6 décembre');
// #1015 history: each opened day is a button carrying only its date; future days are not.
const days=(html.match(/data-daily-day="[^"]+"/g)||[]).length,futures=s.days.filter(d=>d.state==='future').length;
assert.equal(days,7-futures,'one board button per opened day');
assert.match(html,/<button type="button" class="daily-week-open" data-daily-day="\d{4}-\d{2}-\d{2}" aria-pressed="false" aria-label="[^"]*Voir le classement du/);
console.log('daily week summary: ok');

const english = {t:createTranslator({locale:'en'}).t,locale:'en'};
assert.match(renderDailyWeek(s,{...english,formatDuration:fmt}),/Best overall rank.*<strong>2nd<\/strong> of 40.*Rankings are provisional/s);
assert.match(formatWeekRange('2026-11-30','2026-12-06',english),/Week of November 30 to December 6/);

// #1101 Ma semaine V2: marks, catch-up offers and weekly chrono progress.
{
 const {weekBoardState}=await import('../src/campaign/daily-week.js');
 const run=(catchup=false)=>({score:60,catchup});
 const week={monday:'2026-11-30',scoring:'chrono',closed:false,premium:true,required:4,completed:3,days:[
  {day:'2026-11-30',state:'completed',run:run()},{day:'2026-12-01',state:'completed',run:run(true)},
  {day:'2026-12-02',state:'missed',catchup_open:true},{day:'2026-12-03',state:'completed',run:run()},
  {day:'2026-12-04',state:'future'},{day:'2026-12-05',state:'future'},{day:'2026-12-06',state:'future'}]};
 const v=weekBoardState(week,'2026-12-03');
 assert.deepEqual(v.days.map(d=>d.mark),['done','done','missed',null,null,null,null].map((m,i)=>i===3?'done':m));
 assert.equal(v.days[2].catchup,'premium','Premium sees « Rattraper le défi »');
 assert.deepEqual(v.missing,['2026-12-02']);assert.equal(v.ranked,false);assert.equal(v.scoring,'chrono');
 assert.equal(weekBoardState({...week,premium:false},'2026-12-03').days[2].catchup,'offer','free accounts get the Premium offer');
 assert.equal(weekBoardState({...week,closed:true},'2026-12-07').days[2].catchup,null,'no catch-up after the closure');
 const today=weekBoardState({...week,days:week.days.map(d=>d.day==='2026-12-03'?{day:d.day,state:'missed'}:d)},'2026-12-03');
 assert.equal(today.days[3].mark,null,'today stays open: no cross');
 const abandoned=weekBoardState({...week,days:week.days.map(d=>d.day==='2026-12-02'?{day:d.day,state:'abandoned',catchup_open:false}:d)},'2026-12-03');
 assert.equal(abandoned.days[2].mark,'missed');assert.equal(abandoned.days[2].catchup,null,'an abandon is never caught up');
 assert.equal(weekBoardState({...week,completed:4},'2026-12-03').ranked,true);
 assert.equal(weekBoardState({monday:'2026-11-23',scoring:'points',days:[]},'2026-12-03').scoring,'points');
 console.log('daily week V2 marks and catch-up: ok');
 // #1324: from the week the server marks « count », one finished official challenge ranks.
 assert.equal(v.rule,'all','a week without the server mark keeps the every-challenge rule');
 const counted=weekBoardState({...week,ranking_rule:'count'},'2026-12-03');
 assert.equal(counted.rule,'count');assert.equal(counted.ranked,true,'3/4 is ranked');
 assert.deepEqual(counted.missing,['2026-12-02'],'the missed day is still marked and can be caught up');
 assert.equal(weekBoardState({...week,ranking_rule:'count',completed:1},'2026-12-03').ranked,true,'one result is enough');
 assert.equal(weekBoardState({...week,ranking_rule:'count',completed:0},'2026-12-03').ranked,false,'no result, no rank');
 assert.equal(weekBoardState({...week,ranking_rule:'count',completed:0,closed:true},'2026-12-07').ranked,false);
 assert.equal(weekBoardState({...week,ranking_rule:'all',completed:3},'2026-12-03').ranked,false,'an earlier week keeps its rule');
 assert.equal(weekBoardState({...week,ranking_rule:'anything'},'2026-12-03').rule,'all','unknown marks never relax the rule');
 console.log('daily week ranked from the first challenge (#1324): ok');
}

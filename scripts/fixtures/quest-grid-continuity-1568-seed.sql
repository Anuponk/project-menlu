-- #1568 fixture, part 1, BEFORE the migration (disposable database only): quest 5 on its
-- soft revision 1 with a real leaderboard, saved records and a ranked start in flight.
-- Committed so the migration can switch it; part 2 checks then removes every row.
begin;
do $$
declare
 a constant uuid:='00000000-0000-4000-8000-000015680001'; -- best old time
 b constant uuid:='00000000-0000-4000-8000-000015680002'; -- old time with a hint penalty
 c constant uuid:='00000000-0000-4000-8000-000015680003'; -- old offline-style save (bestTime only)
 d constant uuid:='00000000-0000-4000-8000-000015680004'; -- revision-0 time too, run in flight
 e constant uuid:='00000000-0000-4000-8000-000015680005'; -- new player, revision 5 only
 f constant uuid:='00000000-0000-4000-8000-000015680006'; -- new player, revision 5 only
 x constant uuid:='00000000-0000-4000-8000-000015680007'; -- withdrawn from rankings
 started timestamptz:=clock_timestamp()-interval '10 minutes';
begin
 assert (select grid_revision from lumen_commands.quest_rules where quest_id='base-q005' and legacy_index=4)=1,
  'quest 5 is on the #650/#692 soft revision 1 before #1568';
 -- An earlier step of the job may have (re)activated rankings minutes ago: a start older
 -- than the activation is refused, so open them before these starts (as ranking.sql does).
 update lumen_commands.ranking_control set activated_at=started-interval '1 hour' where activated_at>started-interval '1 minute';
 insert into auth.users(id) values(a),(b),(c),(d),(e),(f),(x);
 insert into lumen.profiles(user_id,nickname,nickname_ready,ranking_opted_out) values
  (a,'Q5_Alcor',true,false),(b,'Q5_Bellatrix',true,false),(c,'Q5_Capella',true,false),(d,'Q5_Deneb',true,false),
  (e,'Q5_Enif',true,false),(f,'Q5_Fomalhaut',true,false),(x,'Q5_Retrait',true,true);
 insert into lumen_commands.ranking_members(user_id,nickname,participating) values
  (a,'Q5_Alcor',true),(b,'Q5_Bellatrix',true),(c,'Q5_Capella',true),(d,'Q5_Deneb',true),
  (e,'Q5_Enif',true),(f,'Q5_Fomalhaut',true),(x,'Q5_Retrait',true)
 on conflict(user_id) do update set participating=true;
 insert into lumen_commands.ranking_scores(user_id,quest_id,grid_revision,seconds,penalty) values
  (a,'base-q005',1,30,0),(b,'base-q005',1,25,15),(c,'base-q005',1,50,0),(d,'base-q005',1,60,0),(x,'base-q005',1,20,0),
  (d,'base-q005',0,15,0); -- the pre-#650 board never joins this leaderboard
 -- A ranked start authorised on revision 1 before the switch, its victory receipt already stored.
 insert into lumen_commands.ranking_runs(user_id,operation_id,quest_id,grid_revision,started_at,eligible)
  values(d,'q5-inflight','base-q005',1,started,true);
 insert into lumen_commands.legacy_receipts(user_id,operation_id,request,outcome) values
  (d,'q5-inflight',jsonb_build_object('version',1,'operationId','q5-inflight','questId','base-q005','facts',
    jsonb_build_object('seconds',55,'assistanceUsed',false,'mistakeCommitted',false,'qualifying',true,'hintUsed',false,
     'challengeFailed',false,'qualifiedDay',to_char(started,'YYYY-MM-DD'),'qualifiedAt',started,
     'timing',jsonb_build_object('version',1,'gridRevision',1,'helpUses',jsonb_build_object('hint',0,'verify',0,'guided',0)))),
   '{"firstCompletion":false}'),
  (a,'q5-old-win',jsonb_build_object('version',1,'operationId','q5-old-win','questId','base-q005','facts',
    jsonb_build_object('seconds',30,'assistanceUsed',false,'mistakeCommitted',false,'qualifying',true,'hintUsed',false,
     'challengeFailed',false,'qualifiedDay','2026-12-01','qualifiedAt','2026-12-01T10:00:00Z',
     'timing',jsonb_build_object('version',1,'gridRevision',1,'helpUses',jsonb_build_object('hint',0,'verify',0,'guided',0)))),
   '{"firstCompletion":true,"stars":1}');
 -- Saved records: a current profile, and an old one that never had officialTimes.
 insert into lumen.profile_snapshots(user_id,payload) values
  (a,'{"solved":{"4":1},"stars":{},"challenges":{},"noHint":{"4":1},"badges":{},"xp":40,"shards":0,"autonomousWins":1,"skyScore":5,
       "performances":{"4":{"version":3,"questIndex":4,"bestTime":30,"time":30,"stars":1,"attempts":1,"officialTimes":{"1":30},
       "badges":{"autonomy":true,"speed":true,"noError":true,"mastery":true}}}}'),
  (c,'{"solved":{"4":1},"performances":{"4":{"version":2,"bestTime":50,"badges":{"autonomy":true}}}}');
end $$;

-- The leaderboard, points and totals exactly as players see them before the switch.
create table public.fixture_1568_before(kind text primary key,value jsonb not null);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000015680003',false);
insert into public.fixture_1568_before
 select 'board',public.lumen_competition_ranking('quest','base-q005',1,null,'general',0,50)
 union all select 'podium',public.lumen_ranking_board('base-q005',1)
 union all select 'places',public.lumen_my_quest_places('real-01')
 union all select 'points',coalesce((select jsonb_agg(jsonb_build_array(p.user_id,p.place,p.points) order by p.user_id)
   from lumen_commands.ranking_quest_points p where p.quest_id='base-q005'),'[]')
 union all select 'totals',coalesce((select jsonb_agg(jsonb_build_array(t.adventure_id,t.user_id,t.points,t.quests) order by t.adventure_id,t.user_id)
   from lumen_commands.ranking_adventure_totals t where t.user_id::text like '00000000-0000-4000-8000-00001568%'),'[]')
 union all select 'scores',(select jsonb_agg(to_jsonb(s) order by s.user_id,s.grid_revision)
   from lumen_commands.ranking_scores s where s.quest_id='base-q005')
 union all select 'receipts',(select jsonb_agg(to_jsonb(r) order by r.user_id,r.operation_id)
   from lumen_commands.legacy_receipts r where r.user_id::text like '00000000-0000-4000-8000-00001568%');
select set_config('request.jwt.claim.sub','',false);
do $$
declare board jsonb:=(select value from public.fixture_1568_before where kind='board');
begin
 assert (board->>'participants')::integer=4,'four visible players, the withdrawn one excluded';
 assert (select string_agg((r->>'nickname')||'='||(r->>'score')||'#'||(r->>'place'),' ' order by (r->>'position')::integer)
   from jsonb_array_elements(board->'rows') r)='Q5_Alcor=30#1 Q5_Bellatrix=40#2 Q5_Capella=50#3 Q5_Deneb=60#4',
  'revision-1 leaderboard before the switch: '||(board->'rows')::text;
 assert not (board::text like '%previousGrid%'),'no provenance mark before the switch';
end $$;
\echo '#1568 before:'
select r->>'position' as position,r->>'place' as place,r->>'nickname' as player,r->>'score' as seconds
 from public.fixture_1568_before b,jsonb_array_elements(b.value->'rows') r where b.kind='board' order by 1;
commit;

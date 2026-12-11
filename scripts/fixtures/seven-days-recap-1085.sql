-- Disposable PostgreSQL only; synthetic accounts, rolled back. #1085: the recap of the
-- last seven Paris days counts existing victory receipts and Daily Challenge attempts
-- of the caller only, writes nothing, and is closed to anon and to other accounts.
begin;
do $$
declare
 a constant uuid:='00000000-0000-4000-8000-000001085001';
 b constant uuid:='00000000-0000-4000-8000-000001085002';
 fn constant text:='public.lumen_my_seven_days(uuid)';
 today date:=(clock_timestamp() at time zone 'Europe/Paris')::date;
 noon timestamptz;
 r jsonb; n integer; extra integer; before_ bigint;
begin
 noon:=(today::timestamp+interval '12 hours') at time zone 'Europe/Paris';
 insert into auth.users(id,created_at) values(a,now()-interval '30 days'),(b,now()-interval '30 days');

 -- Rights: signed-in accounts only, and the function cannot write.
 assert not has_function_privilege('anon',fn,'EXECUTE') and has_function_privilege('authenticated',fn,'EXECUTE');
 assert (select provolatile from pg_proc where oid=fn::regprocedure)='s','read-only by declaration';
 assert not has_table_privilege('authenticated','lumen_commands.canonical_receipts','SELECT');
 perform set_config('request.jwt.claim.sub','',true);
 begin perform public.lumen_my_seven_days(a);raise exception 'anonymous read';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',b::text,true);
 begin perform public.lumen_my_seven_days(a);raise exception 'another account read';exception when insufficient_privilege then null;end;

 -- Nothing played: six zeros and the window, today included.
 perform set_config('request.jwt.claim.sub',a::text,true);
 r:=public.lumen_my_seven_days(a);
 assert r=jsonb_build_object('from',today-6,'to',today,'quests',0,'new_quests',0,'badges',0,'records',0,'dailies',0,'days',0),r::text;

 -- Today: a new quest with two badges.
 insert into lumen_commands.canonical_receipts(user_id,operation_id,request,outcome,recorded_at) values
  (a,'r1085-c1','{"questId":"q1","facts":{"seconds":50}}',
   '{"firstCompletion":true,"priorBadges":{},"savedPerformance":{"badges":{"speed":true,"mastery":true,"noError":false}}}',noon),
 -- Yesterday: a replay that adds one badge and beats the earlier best time.
  (a,'r1085-c2','{"questId":"q1","facts":{"seconds":60}}',
   '{"firstCompletion":false,"priorBadges":{"speed":true},"priorPerformance":{"bestTime":80},"savedPerformance":{"badges":{"speed":true,"autonomy":true}}}',noon-interval '1 day'),
 -- Three days ago: a replay whose time is unreadable is a quest, never a record.
  (a,'r1085-c4','{"questId":"q2","facts":{"seconds":"abc"}}',
   '{"firstCompletion":false,"priorBadges":{},"priorPerformance":{"bestTime":100},"savedPerformance":{"badges":{}}}',noon-interval '3 days'),
 -- Another account, today.
  (b,'r1085-c3','{"questId":"q1","facts":{"seconds":10}}',
   '{"firstCompletion":true,"priorBadges":{},"savedPerformance":{"badges":{"speed":true}}}',noon);
 insert into lumen_commands.legacy_receipts(user_id,operation_id,request,outcome,recorded_at) values
 -- Yesterday: a slower replay of an early quest, no record, no new badge.
  (a,'r1085-l1','{"questId":"legacy-3","facts":{"seconds":45}}',
   '{"firstCompletion":false,"priorBadges":{"speed":true},"priorPerformance":{"bestTime":40},"savedPerformance":{"badges":{"speed":true}}}',noon-interval '1 day'),
 -- The first minutes of the seventh day back (Paris): counted; no badge object at all.
  (a,'r1085-l2','{"questId":"legacy-4","facts":{"seconds":70}}','{"firstCompletion":true}',
   ((today-6)::timestamp+interval '30 minutes') at time zone 'Europe/Paris'),
 -- The last minutes of the day before: outside the seven days.
  (a,'r1085-l3','{"questId":"legacy-5","facts":{"seconds":70}}','{"firstCompletion":true,"savedPerformance":{"badges":{"speed":true}}}',
   ((today-7)::timestamp+interval '23 hours 30 minutes') at time zone 'Europe/Paris');

 -- Daily Challenge attempts of the two days before today, when the calendar has them.
 insert into lumen_commands.daily_runs(user_id,day,operation_id,quest_id,grid_revision,started_at,status)
  select a,p.day,'r1085-d'||p.day,p.quest_id,p.grid_revision,(p.day::timestamp+interval '10 hours') at time zone 'Europe/Paris','started'
  from lumen_commands.daily_puzzles p where p.day in (today-2,today-1);
 get diagnostics n=row_count;
 extra:=(select count(*) from lumen_commands.daily_puzzles p where p.day=today-2);

 select count(*) into before_ from lumen_commands.canonical_receipts;
 r:=public.lumen_my_seven_days(a);
 assert r->>'quests'='5' and r->>'new_quests'='2' and r->>'badges'='3' and r->>'records'='1',r::text;
 assert (r->>'dailies')::int=n,r::text;
 -- Days played: today, yesterday, three days ago, six days ago, plus a Daily-only day.
 assert (r->>'days')::int=4+extra,r::text;
 assert r::text !~ '00000000-0000-4000-8000' and r::text !~ 'r1085','counts only: no identifier, no operation';
 assert (select count(*) from lumen_commands.canonical_receipts)=before_,'nothing written';

 -- The other account reads its own week only.
 perform set_config('request.jwt.claim.sub',b::text,true);
 r:=public.lumen_my_seven_days(b);
 assert r->>'quests'='1' and r->>'new_quests'='1' and r->>'badges'='1' and r->>'records'='0' and r->>'dailies'='0' and r->>'days'='1',r::text;
end $$;
rollback;

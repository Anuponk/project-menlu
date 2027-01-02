-- #1598 : classement de carrière et du mois, d'après les reçus du serveur. Identités fictives ; tout est annulé.
begin;
create or replace function pg_temp.p(n integer) returns uuid language sql immutable as $$
 select ('00000000-0000-4000-8000-0000001598'||lpad(n::text,2,'0'))::uuid $$;
create or replace function pg_temp.act(n integer) returns void language sql as $$
 select set_config('request.jwt.claim.sub',pg_temp.p(n)::text,true),
  set_config('request.jwt.claims',json_build_object('sub',pg_temp.p(n),'role','authenticated')::text,true) $$;
-- One server receipt: first win or not, hint or not, bonus or not.
create or replace function pg_temp.win(n integer,p_quest text,p_at timestamptz,p_first boolean default true,p_hint boolean default false,p_bonus boolean default false,p_legacy boolean default false)
returns void language plpgsql as $$
declare op text:='r1598-'||n||'-'||p_quest||'-'||extract(epoch from p_at)::bigint||'-'||p_first;
 rq jsonb:=jsonb_build_object('questId',p_quest,'facts',jsonb_build_object('hintUsed',p_hint)); ou jsonb:=jsonb_build_object('firstCompletion',p_first,'questPassed',p_bonus);
begin
 if p_legacy then insert into lumen_commands.legacy_receipts(user_id,operation_id,request,outcome,recorded_at) values(pg_temp.p(n),op,rq,ou,p_at);
 else insert into lumen_commands.canonical_receipts(user_id,operation_id,request,outcome,recorded_at) values(pg_temp.p(n),op,rq,ou,p_at); end if;
end $$;
create or replace function pg_temp.board(p_scope text,p_offset integer default 0,p_limit integer default 13) returns jsonb language sql as $$
 select public.lumen_voyager_career(auth.uid(),p_scope,p_offset,p_limit) $$;
create or replace function pg_temp.xp(b jsonb,p_name text) returns text language sql as $$
 select (r->>'place')||':'||(r->>'xp') from jsonb_array_elements(b->'rows') r where r->>'nickname'=p_name $$;
delete from lumen_commands.canonical_receipts; delete from lumen_commands.legacy_receipts; delete from lumen_commands.career_merged_xp;
insert into auth.users(id,is_anonymous) select pg_temp.p(n),n=9 from generate_series(1,9) n;
insert into lumen.profiles(user_id,nickname,nickname_ready) select pg_temp.p(n),'Carriere'||n,true from generate_series(1,9) n
 on conflict(user_id) do update set nickname=excluded.nickname,nickname_ready=true,ranking_opted_out=false;
insert into lumen_commands.ranking_members(user_id,nickname,participating) select pg_temp.p(n),'Carriere'||n,n<>7 from generate_series(1,9) n
 on conflict(user_id) do update set participating=excluded.participating;
update lumen.profiles set ranking_opted_out=true where user_id=pg_temp.p(7);
update auth.users set raw_app_meta_data='{"lumen_qa":"true"}' where id=pg_temp.p(6);
insert into lumen.internal_capabilities(user_id,capability) values(pg_temp.p(1),'analytics_cockpit'),(pg_temp.p(8),'analytics_test_account');
insert into lumen.profile_snapshots(user_id,payload) values(pg_temp.p(4),'{"xp":999999}') on conflict(user_id) do update set payload=excluded.payload;
update lumen_commands.voyager_control set mode='pilot',pilot_user=pg_temp.p(1),career=false;

do $$
declare
 v_month timestamptz:=date_trunc('month',now() at time zone 'Europe/Paris') at time zone 'Europe/Paris';
 v_before timestamptz:=v_month-interval '1 second'; b jsonb; m jsonb; c jsonb;
begin
 -- The four official credits: 10, 15, 35, 40. Player 2 has them all, before this month but one.
 perform pg_temp.win(2,'q-a',v_before,true,true),pg_temp.win(2,'q-b',v_before),pg_temp.win(2,'q-c',v_before,true,true,true),pg_temp.win(2,'q-d',v_month,true,false,true,true);
 -- Replays, a replaced grid won again, and a late bonus: 15 once, then 25.
 perform pg_temp.win(3,'q-a',v_before),pg_temp.win(3,'q-a',v_month,false),pg_temp.win(3,'q-a',v_month+interval '2 seconds',true),pg_temp.win(3,'q-a',v_month+interval '3 seconds',false,false,true);
 -- A raised balance counts for nothing: one win, 15 XP. Same total as player 5.
 perform pg_temp.win(4,'q-a',v_month),pg_temp.win(5,'q-b',v_month);
 -- QA mark, withdrawal, test capability and guest: never listed.
 perform pg_temp.win(6,'q-a',v_month),pg_temp.win(7,'q-a',v_month),pg_temp.win(8,'q-a',v_month),pg_temp.win(9,'q-a',v_before),pg_temp.win(9,'q-z',v_month);

 perform pg_temp.act(1);
 b:=pg_temp.board('career'); m:=pg_temp.board('month');
 assert pg_temp.xp(b,'Carriere2')='1:100' and pg_temp.xp(b,'Carriere3')='2:40',b::text;
 assert pg_temp.xp(b,'Carriere4')='3:15' and pg_temp.xp(b,'Carriere5')='3:15','equal XP, equal rank: '||b::text;
 assert (b->>'participants')::integer=4 and b->'personal'='null' and b->>'more'='false',b::text;
 assert pg_temp.xp(m,'Carriere2')='1:40' and pg_temp.xp(m,'Carriere3')='2:25' and pg_temp.xp(m,'Carriere4')='3:15',m::text;
 assert (m->>'from')::timestamptz=v_month and (b->>'since')::timestamptz=v_before and b->'from'='null';
 assert b::text !~ '00000000-0000-4000','no identifier leaves the server';

 -- Pages follow one order; my position comes with each of them.
 perform pg_temp.win(1,'q-h',v_month,true,true);
 c:=pg_temp.board('career',0,2); b:=pg_temp.board('career',2,2);
 assert jsonb_array_length(c->'rows')=2 and c->>'more'='true' and (b->'rows'->0->>'position')::integer=3 and b->>'more'='true',b::text;
 assert b->'personal'->>'place'='5' and b->'personal'->>'mine'='true' and jsonb_array_length(b->'top')=3;

 -- A guest's wins follow the account once: q-a was already won there later, q-z is new. Dates are kept.
 insert into lumen_commands.guest_merges(guest,account) values(pg_temp.p(9),pg_temp.p(4));
 b:=pg_temp.board('career'); m:=pg_temp.board('month');
 assert pg_temp.xp(b,'Carriere4')='3:30' and pg_temp.xp(m,'Carriere4')='3:15','q-a belongs to last month now: '||b::text||m::text;
 assert (select xp from lumen_commands.career_credits(pg_temp.p(4)) where quest_id='q-a' and earned_at=v_before)=15,'the first proof wins';
 delete from lumen_commands.canonical_receipts where user_id=pg_temp.p(9);
 assert pg_temp.xp(pg_temp.board('career'),'Carriere4')='3:30','kept after the guest is erased';

 -- Who may read.
 begin perform public.lumen_voyager_career(pg_temp.p(2)); assert false,'someone else'; exception when insufficient_privilege then null; end;
 begin perform pg_temp.board('week'); assert false,'unknown scope'; exception when invalid_parameter_value then null; end;
 assert public.lumen_voyager(pg_temp.p(1))->>'career'='true','told to the pilot';
 perform pg_temp.act(2);
 begin perform pg_temp.board('career'); assert false,'not the pilot'; exception when insufficient_privilege then null; end;
 -- « Ouvert à tous » does not open this ranking by itself.
 update lumen_commands.voyager_control set mode='all';
 assert public.lumen_voyager(pg_temp.p(2))->>'career'='false';
 begin perform pg_temp.board('career'); assert false,'needs its own switch'; exception when insufficient_privilege then null; end;
 update lumen_commands.voyager_control set career=true;
 assert pg_temp.board('career')->'personal'->>'place'='1';
 perform pg_temp.act(6);
 begin perform pg_temp.board('career'); assert false,'QA account'; exception when insufficient_privilege then null; end;
 assert not has_function_privilege('anon','public.lumen_voyager_career(uuid,text,integer,integer)','EXECUTE')
  and not has_function_privilege('authenticated','lumen_commands.career_credits(uuid)','EXECUTE')
  and not has_table_privilege('authenticated','lumen_commands.career_merged_xp','SELECT');
 assert (select payload->>'xp' from lumen.profile_snapshots where user_id=pg_temp.p(4))='999999','balances are never rewritten';
end $$;
rollback;
\echo 'voyager career 1598: ok'

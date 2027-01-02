-- #1612 : un mois passé reste figé. Identités fictives ; tout est annulé.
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
create or replace function pg_temp.board(p_month date default null,p_limit integer default 13,p_offset integer default 0) returns jsonb language sql as $$
 select public.lumen_voyager_career(auth.uid(),'month',p_offset,p_limit,p_month) $$;
create or replace function pg_temp.xp(b jsonb,p_name text) returns text language sql as $$
 select (r->>'place')||':'||(r->>'xp') from jsonb_array_elements(b->'rows') r where r->>'nickname'=p_name $$;
delete from lumen_commands.career_closures; delete from lumen_commands.canonical_receipts; delete from lumen_commands.legacy_receipts; delete from lumen_commands.career_merged_xp;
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
 v_now date:=date_trunc('month',now() at time zone 'Europe/Paris')::date; v_one date:=(v_now-interval '1 month')::date; v_three date:=(v_now-interval '3 months')::date;
 a timestamptz:=v_now::timestamp at time zone 'Europe/Paris'; z timestamptz:=v_one::timestamp at time zone 'Europe/Paris'; y timestamptz:=v_three::timestamp at time zone 'Europe/Paris'; live jsonb; b jsonb;
begin
 -- Last month: player 2 has 45, player 3 has 30, players 4 and 5 have 15. Three months ago: player 2 only.
 perform pg_temp.win(2,'q-a',z),pg_temp.win(2,'q-b',z),pg_temp.win(2,'q-c',a-interval '1 second'),pg_temp.win(3,'q-a',z),pg_temp.win(3,'q-b',z),
  pg_temp.win(4,'q-a',z),pg_temp.win(5,'q-a',z),pg_temp.win(2,'q-old',y),pg_temp.win(7,'q-a',z),pg_temp.win(9,'q-z',z),pg_temp.win(3,'q-now',a);
 update lumen_commands.voyager_control set mode='all',career=true;
 perform pg_temp.act(3);
 live:=pg_temp.board(v_one);
 assert lumen_commands.close_career_months()=2 and lumen_commands.close_career_months()=0,'every finished month, once';
 assert not exists(select 1 from lumen_commands.career_closures where month>=v_now),'never the current month';
 b:=pg_temp.board(v_one);
 assert b=live,'closing changes nothing: '||b::text||live::text;
 assert pg_temp.xp(b,'Carriere2')='1:45' and pg_temp.xp(b,'Carriere4')='3:15' and pg_temp.xp(b,'Carriere5')='3:15' and b->'personal'->>'place'='2',b::text;
 -- A late win, a guest merged afterwards and receipts erased move nothing.
 perform pg_temp.win(4,'q-late',z+interval '1 hour');
 insert into lumen_commands.guest_merges(guest,account) values(pg_temp.p(9),pg_temp.p(4));
 delete from lumen_commands.canonical_receipts where user_id=pg_temp.p(2);
 assert pg_temp.board(v_one)->'rows'=live->'rows','kept as closed';
 assert pg_temp.xp(pg_temp.board(),'Carriere3')='1:15','the current month is still computed';
 assert (pg_temp.board()->>'firstMonth')::date=v_three,'the first month stays reachable without its receipts';
 -- A withdrawn player is hidden, then found again; nobody moves up.
 update lumen.profiles set ranking_opted_out=true where user_id=pg_temp.p(2);
 b:=pg_temp.board(v_one);
 assert pg_temp.xp(b,'Carriere2') is null and pg_temp.xp(b,'Carriere3')='2:30' and (b->>'participants')::integer=3 and b->'rows'->0->>'position'='1',b::text;
 update lumen.profiles set ranking_opted_out=false where user_id=pg_temp.p(2);
 assert pg_temp.xp(pg_temp.board(v_one),'Carriere2')='1:45';
 -- An erased account leaves for good.
 delete from auth.users where id=pg_temp.p(2);
 b:=pg_temp.board(v_one);
 assert (b->>'participants')::integer=3 and pg_temp.xp(b,'Carriere3')='2:30',b::text;
 -- A missed night is caught up.
 delete from lumen_commands.career_closures where month=v_one;
 assert lumen_commands.close_career_months()=1,'a missed night is caught up';
 assert exists(select 1 from lumen_commands.career_months where month=v_one),'with its players';
 assert exists(select 1 from lumen_privacy.policy() where rel='career_months' and action='delete');
 assert not has_table_privilege('authenticated','lumen_commands.career_months','SELECT') and not has_function_privilege('authenticated','lumen_commands.close_career_months()','EXECUTE')
  and has_function_privilege('authenticated','public.lumen_voyager_career(uuid,text,integer,integer,date)','EXECUTE');
end $$;
rollback;
\echo 'career month closure 1612: ok'

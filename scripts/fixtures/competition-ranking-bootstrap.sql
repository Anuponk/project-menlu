-- Disposable database only. Minimal current authorities, no production data.
do $$begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon;end if;if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated;end if;end $$;
create schema auth; create schema lumen; create schema lumen_commands;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.owner',true),'')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
create table lumen_commands.feature_flags(name text primary key constraint feature_flags_name_check check(name ~ '^[a-z_]{1,64}$'),enabled boolean not null);
create table lumen.internal_capabilities(user_id uuid,capability text,expires_at timestamptz);
-- Same private authority as the existing Premium/Lab migration, not a client flag.
create function lumen_commands.has_capability(p_user uuid,p_capability text)
returns boolean language sql stable security definer set search_path='' as $$
 select p_user is not null and exists(select 1 from lumen.internal_capabilities c where c.user_id=p_user
  and c.capability=p_capability and (c.expires_at is null or c.expires_at>clock_timestamp()))
$$;
revoke all on function lumen_commands.has_capability(uuid,text) from public,anon,authenticated;
insert into lumen.internal_capabilities values(md5('1')::uuid,'ux_v2_preview',null),(md5('118')::uuid,'ux_v2_preview',null),(md5('116')::uuid,'ux_v2_preview',now()-interval '1 day');

create table lumen.profiles(user_id uuid primary key,nickname text unique,nickname_ready boolean default true,ranking_opted_out boolean default false);
create table lumen.social_friend_edges(user_id uuid,friend_user_id uuid,state text,primary key(user_id,friend_user_id));
create table lumen_commands.ranking_members(user_id uuid primary key,participating boolean default true);
create table lumen_commands.ranking_groups(adventure_id text,quest_id text);
create table lumen_commands.ranking_adventure_totals(user_id uuid,adventure_id text,points integer,quests integer,primary key(adventure_id,user_id));
create table lumen_commands.quest_rules(quest_id text,grid_revision integer,ranking_reference_seconds integer,primary key(quest_id,grid_revision));
create table lumen_commands.ranking_scores(user_id uuid,quest_id text,grid_revision integer,score integer,primary key(quest_id,grid_revision,user_id));
create table lumen_commands.daily_runs(user_id uuid,day date,score integer,status text,primary key(day,user_id));
create function lumen_commands.daily_today() returns date language sql stable as $$ select date '2026-11-29' $$;
create function lumen_commands.daily_caller() returns uuid language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null then raise insufficient_privilege;end if;
 if current_setting('test.daily_enabled',true)='false' then raise insufficient_privilege;end if;
 if not exists(select 1 from lumen.profiles where user_id=auth.uid() and nickname_ready) then raise insufficient_privilege;end if;
 return auth.uid();end $$;
grant usage on schema auth,lumen_commands to authenticated;
insert into lumen.profiles(user_id,nickname) select md5(i::text)::uuid,'QA '||lpad(i::text,3,'0') from generate_series(1,120) i;
insert into lumen_commands.ranking_members select user_id,true from lumen.profiles;
insert into lumen_commands.ranking_groups values('test-adventure','test-quest');
insert into lumen_commands.quest_rules values('test-quest',2,100);
insert into lumen_commands.ranking_adventure_totals select md5(i::text)::uuid,'test-adventure',1000-i/2,1 from generate_series(1,120) i;
insert into lumen_commands.ranking_scores select md5(i::text)::uuid,'test-quest',2,100+i/2 from generate_series(1,120) i;
insert into lumen_commands.daily_runs select md5(i::text)::uuid,date '2026-11-29',100+i/2,'completed' from generate_series(1,120) i;
insert into lumen.social_friend_edges select md5('1')::uuid,md5(i::text)::uuid,'friends' from generate_series(2,106) i;
insert into lumen.social_friend_edges values(md5('1')::uuid,md5('107')::uuid,'incoming');
update lumen_commands.ranking_members set participating=false where user_id in(md5('119')::uuid,md5('120')::uuid);
update lumen.profiles set ranking_opted_out=true where user_id=md5('120')::uuid;

create table lumen_commands.daily_week_finalized(monday date primary key);
create table lumen_commands.daily_week_standings(user_id uuid,monday date,points integer,seconds bigint,general_rank integer);
create table lumen_commands.daily_week_friends(user_id uuid,member_id uuid,monday date,place integer);
insert into lumen_commands.daily_week_finalized values(date '2026-11-23');
insert into lumen_commands.daily_week_standings select user_id,date '2026-11-23',points,100::bigint,(rank() over(order by points desc))::integer from lumen_commands.ranking_adventure_totals;
insert into lumen_commands.daily_week_friends select md5('1')::uuid,user_id,date '2026-11-23',general_rank from lumen_commands.daily_week_standings where user_id in (select md5(i::text)::uuid from generate_series(1,106) i);
-- A past day has an independent complete list; a different quest revision has no score.
insert into lumen_commands.daily_runs select user_id,date '2026-11-28',score+20,status from lumen_commands.daily_runs;
insert into lumen_commands.quest_rules values('test-quest',1,100);

create table lumen_commands.daily_finalized(day date primary key);
create table lumen_commands.daily_standings(user_id uuid,day date,general_rank integer,friends_rank integer);
insert into lumen_commands.daily_finalized values(date '2026-11-28');
-- Frozen ranks can differ from today's visible population after withdrawals.
insert into lumen_commands.daily_standings select user_id,day,(rank() over(order by score))::integer+7,(rank() over(order by score))::integer+5 from lumen_commands.daily_runs where day=date '2026-11-28';

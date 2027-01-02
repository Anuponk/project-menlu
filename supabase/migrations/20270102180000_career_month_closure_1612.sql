-- #1612 · A finished month of the XP ranking no longer moves.
--
-- Once a month is over (Europe/Paris), the XP and the place of each ranked player are kept. Before that, and for the
-- current month, the ranking is still computed from the receipts. The places kept are final: when a player leaves,
-- nobody moves up. An erased account leaves its months too; a withdrawn player is hidden while withdrawn.
-- The daily pass closes every finished month not closed yet: a missed night is caught up by the next one. It does
-- nothing the rest of the time. Same answer and same rights for lumen_voyager_career; older clients see no difference.
-- October, November and December 2026 are closed here as they are today.
-- Rollback: unschedule the job, run lumen_voyager_career of 20270102150000 again; the tables may stay.
begin;
set local lock_timeout='5s';
create table if not exists lumen_commands.career_closures(month date primary key check(month=date_trunc('month',month::timestamp)::date),closed_at timestamptz not null default now());
create table if not exists lumen_commands.career_months(
 month date not null references lumen_commands.career_closures(month) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 xp integer not null check(xp>0),
 place integer not null check(place>0),
 primary key(month,user_id));
create index if not exists career_months_user on lumen_commands.career_months(user_id);
alter table lumen_commands.career_closures enable row level security;
alter table lumen_commands.career_months enable row level security;
revoke all on lumen_commands.career_closures,lumen_commands.career_months from public,anon,authenticated,service_role;

create or replace function lumen_commands.close_career_months() returns integer
language plpgsql security definer set search_path='' as $$
declare v_now date:=date_trunc('month',now() at time zone 'Europe/Paris')::date; v_month date; v_count integer:=0;
begin
 -- The usual day: the previous month is already closed, and so are the ones before it.
 if exists(select 1 from lumen_commands.career_closures c where c.month=(v_now-interval '1 month')::date) then return 0; end if;
 perform pg_advisory_xact_lock(hashtext('lumen-career-closure'));
 for v_month in
  select distinct date_trunc('month',c.earned_at at time zone 'Europe/Paris')::date from lumen_commands.career_credits() c
  where c.earned_at<(v_now::timestamp at time zone 'Europe/Paris') order by 1
 loop
  insert into lumen_commands.career_closures(month) values(v_month) on conflict do nothing;
  continue when not found;
  insert into lumen_commands.career_months(month,user_id,xp,place)
   select v_month,t.user_id,t.xp,rank() over(order by t.xp desc) from (
    select c.user_id,sum(c.xp)::integer xp from lumen_commands.career_credits() c
    where c.earned_at>=(v_month::timestamp at time zone 'Europe/Paris') and c.earned_at<((v_month+interval '1 month') at time zone 'Europe/Paris') group by 1) t
   join lumen.profiles p on p.user_id=t.user_id and p.nickname_ready and not p.ranking_opted_out
   join lumen_commands.ranking_members m on m.user_id=t.user_id and m.participating
   where lumen_commands.voyager_human(t.user_id);
  v_count:=v_count+1;
 end loop;
 -- A month without any win is closed empty: the daily pass has nothing left to look for.
 insert into lumen_commands.career_closures(month) values((v_now-interval '1 month')::date) on conflict do nothing;
 return v_count;
end $$;
revoke all on function lumen_commands.close_career_months() from public,anon,authenticated,service_role;

create or replace function public.lumen_voyager_career(p_expected_user_id uuid,p_scope text default 'career',p_offset integer default 0,p_limit integer default 13,p_month date default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 me uuid:=auth.uid(); v_off integer:=greatest(0,least(coalesce(p_offset,0),100000)); v_lim integer:=greatest(1,least(coalesce(p_limit,13),50));
 v_since timestamptz:=(select min(x.at) from (select min(r.recorded_at) at from lumen_commands.canonical_receipts r union all select min(r.recorded_at) from lumen_commands.legacy_receipts r) x);
 v_now date:=date_trunc('month',now() at time zone 'Europe/Paris')::date;
 v_first date:=least(v_now,coalesce(date_trunc('month',v_since at time zone 'Europe/Paris')::date,v_now),coalesce((select min(c.month) from lumen_commands.career_closures c),v_now));
 v_closed boolean:=false; v_month date; v_from timestamptz; v_to timestamptz;
begin
 if me is null or me is distinct from p_expected_user_id then raise exception using errcode='42501',message='account mismatch'; end if;
 if not lumen_commands.career_open(me) then raise exception using errcode='42501',message='career_unavailable'; end if;
 if p_scope is null or p_scope not in ('career','month') then raise exception using errcode='22023',message='invalid scope'; end if;
 if p_scope='month' then
  v_month:=coalesce(date_trunc('month',p_month::timestamp)::date,v_now);
  if v_month not between v_first and v_now then raise exception using errcode='22023',message='invalid month'; end if;
  v_from:=v_month::timestamp at time zone 'Europe/Paris';
  v_to:=(v_month+interval '1 month') at time zone 'Europe/Paris';
  v_closed:=exists(select 1 from lumen_commands.career_closures c where c.month=v_month);
 elsif p_month is not null then raise exception using errcode='22023',message='invalid month'; end if;
 return (with totals as (
   select c.user_id,sum(c.xp)::bigint xp,null::integer kept from lumen_commands.career_credits() c
    where not v_closed and (v_from is null or c.earned_at>=v_from and c.earned_at<v_to) group by 1
   union all select k.user_id,k.xp::bigint,k.place from lumen_commands.career_months k where v_closed and k.month=v_month
  ), ranked as materialized (
   select t.user_id,t.xp,btrim(p.nickname) nickname,coalesce(t.kept,rank() over(order by t.xp desc)) place,row_number() over(order by t.xp desc,t.user_id) pos
   from totals t join lumen.profiles p on p.user_id=t.user_id and p.nickname_ready and not p.ranking_opted_out
    join lumen_commands.ranking_members m on m.user_id=t.user_id and m.participating
   where lumen_commands.voyager_human(t.user_id)
  ), line as (
   select r.pos,jsonb_build_object('position',r.pos,'place',r.place,'nickname',r.nickname,'xp',r.xp,'mine',r.user_id=me) body,r.user_id=me mine from ranked r)
  select jsonb_build_object('scoringVersion',2,'scope',p_scope,'since',v_since,'from',v_from,'month',v_month,'firstMonth',case when v_month is not null then v_first end,
   'participants',(select count(*) from line),
   'top',coalesce((select jsonb_agg(l.body order by l.pos) from line l where l.pos<=3),'[]'),
   'rows',coalesce((select jsonb_agg(l.body order by l.pos) from line l where l.pos>v_off and l.pos<=v_off+v_lim),'[]'),
   'personal',(select l.body from line l where l.mine),
   'more',(select count(*) from line)>v_off+v_lim));
end $$;
revoke all on function public.lumen_voyager_career(uuid,text,integer,integer,date) from public,anon,service_role;
grant execute on function public.lumen_voyager_career(uuid,text,integer,integer,date) to authenticated;

-- Erasure: the kept months leave with the account.
do $$
begin
 if to_regprocedure('lumen_privacy.policy_before_closure_1612()') is null then
  alter function lumen_privacy.policy() rename to policy_before_closure_1612;
 end if;
end $$;
create or replace function lumen_privacy.policy()
returns table(ns text,rel text,uid_col text,actor_col text,key_col text,action text)
language sql stable security definer set search_path='' as $$
 select * from lumen_privacy.policy_before_closure_1612()
 union all values('lumen_commands','career_months','user_id',null::text,null::text,'delete'),
  ('lumen_commands','career_closures',null::text,null::text,null::text,'retain-rule')
$$;
revoke all on function lumen_privacy.policy(),lumen_privacy.policy_before_closure_1612() from public,anon,authenticated,service_role;
select lumen_privacy.install_guards();

select lumen_commands.close_career_months();
do $$
begin
 if exists(select 1 from pg_extension where extname='pg_cron') then
  perform cron.schedule('lumen-career-closure','7 1 * * *',$job$select lumen_commands.close_career_months()$job$);
 end if;
end $$;
notify pgrst,'reload schema';
commit;

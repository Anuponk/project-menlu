-- #1467: open a risky function step by step: off → team → pilot → all.
-- * Nothing uses it yet: no existing switch changes, a new function asks feature_active().
-- * The pilot group is stable: it comes from the account and the function's name, stored
--   nowhere; raising the share only adds accounts, and each function has another group.
-- * Going back to off is always allowed, at once, and touches nothing the players own.
-- * Forward is one step at a time. "all" needs a pilot judged ok on enough accounts, or, when
--   the traffic is too low, the reference of a written human test. A pilot judged bad cannot
--   go forward.
-- * A step never gives a right, a purchase or a ranking advantage: feature_active() only says
--   whether the function is shown. Never gate a score, a price or an entitlement with it.
-- Rollback: set every function to off, then drop the functions. Idempotent.
begin;

create table if not exists lumen_commands.progressive_features(
 name text primary key check(name ~ '^[a-z][a-z_]{2,40}$'),
 stage text not null default 'off' check(stage in ('off','team','pilot','all')),
 share smallint not null default 10 check(share between 1 and 50),
 since timestamptz not null default now()
);
create table if not exists lumen_commands.progressive_feature_audit(
 id bigint generated always as identity primary key,
 name text not null,
 stage text not null,
 share smallint not null,
 reason text not null check(char_length(reason) between 3 and 200),
 verdict text,
 occurred_at timestamptz not null default now()
);
alter table lumen_commands.progressive_features enable row level security;
alter table lumen_commands.progressive_feature_audit enable row level security;
revoke all on table lumen_commands.progressive_features,lumen_commands.progressive_feature_audit from public,anon,authenticated;

create or replace function lumen_commands.pilot_member(p_name text,p_user uuid,p_share integer)
returns boolean language sql immutable set search_path='' as $$
 select p_user is not null and ('x'||substr(md5(p_name||':'||p_user::text),1,7))::bit(28)::integer%100<p_share
$$;
create or replace function lumen_commands.feature_team(p_name text,p_user uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select p_user is not null and exists(select 1 from lumen.internal_capabilities c
  where c.user_id=p_user and c.capability in (p_name||'_preview','analytics_cockpit') and (c.expires_at is null or c.expires_at>statement_timestamp()))
$$;
-- The only question a function asks. Unknown name: closed.
create or replace function lumen_commands.feature_active(p_name text,p_user uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select case f.stage when 'all' then true when 'off' then false
   else lumen_commands.feature_team(p_name,p_user) or (f.stage='pilot' and lumen_commands.pilot_member(p_name,p_user,f.share)) end
  from lumen_commands.progressive_features f where f.name=p_name),false)
$$;

-- Counts only, bounded to seven days: do the pilots meet more blocked saves than the others?
create or replace function lumen_commands.feature_report(p_name text,p_now timestamptz default now())
returns jsonb language sql stable set search_path='' as $$
 with f as (select * from lumen_commands.progressive_features where name=p_name),
 -- Below twenty players on a side, a difference proves nothing.
 minimum as (select 20 as n),
 players as (
  select h.user_id,lumen_commands.feature_active(f.name,h.user_id) as pilot,
   bool_or(coalesce(h.reason,'unknown') not in ('network','offline')
    and (h.event='hydration_failed' or (h.event='hydration_reconciliation' and h.outcome='blocked'))) as affected
  from f join public.lumen_sync_health h on h.recorded_at>=greatest(f.since,p_now-interval '7 days') and h.recorded_at<=p_now
  group by 1,2),
 c as (select count(*) filter(where pilot)::integer as pilots,count(*) filter(where pilot and affected)::integer as pilots_affected,
   count(*) filter(where not pilot)::integer as others,count(*) filter(where not pilot and affected)::integer as others_affected from players)
 select jsonb_build_object('name',f.name,'stage',f.stage,'share',f.share,'since',f.since,'needed',m.n)||to_jsonb(c)||jsonb_build_object('verdict',
  case when f.stage<>'pilot' then 'not_in_pilot'
   -- Three players in trouble, clearly more often than the others: enough to stop, even early.
   when c.pilots_affected>=3 and c.pilots_affected::numeric/c.pilots>=0.10+2*c.others_affected::numeric/greatest(c.others,1) then 'stop'
   when c.pilots<m.n or c.others<m.n then 'insufficient'
   when p_now<f.since+interval '3 days' then 'wait'
   else 'ok' end)
 from f,c,minimum m
$$;

create or replace function lumen_commands.set_feature_stage(p_name text,p_stage text,p_reason text,p_share integer default null,p_test_reference text default null,p_now timestamptz default now())
returns jsonb language plpgsql set search_path='' as $$
declare f lumen_commands.progressive_features%rowtype;steps constant text[]:=array['off','team','pilot','all'];verdict text;target_share integer;
begin
 if coalesce(char_length(btrim(p_reason)),0) not between 3 and 200 then raise exception using errcode='22023',message='a reason is required';end if;
 if p_stage is null or not p_stage=any(steps) then raise exception using errcode='22023',message='unknown stage';end if;
 insert into lumen_commands.progressive_features(name,since) values(p_name,p_now) on conflict(name) do nothing;
 select * into f from lumen_commands.progressive_features where name=p_name for update;
 target_share:=coalesce(p_share,f.share);
 if array_position(steps,p_stage)>array_position(steps,f.stage)+1 then
  raise exception using errcode='22023',message='one step at a time: off, team, pilot, all';end if;
 if f.stage='pilot' and (p_stage='all' or (p_stage='pilot' and target_share>f.share)) then
  verdict:=lumen_commands.feature_report(p_name,p_now)->>'verdict';
  if verdict='stop' then raise exception using errcode='22023',message='pilot in trouble: go back to off';end if;
  if verdict='wait' then raise exception using errcode='22023',message='pilot too recent: three days at least';end if;
  if verdict='insufficient' and coalesce(char_length(btrim(p_test_reference)),0)<3 then
   raise exception using errcode='22023',message='not enough players to judge: a written test reference is required';end if;
 end if;
 update lumen_commands.progressive_features set stage=p_stage,share=target_share,since=p_now
  where name=p_name and (stage,share) is distinct from (p_stage,target_share::smallint);
 if found then insert into lumen_commands.progressive_feature_audit(name,stage,share,reason,verdict,occurred_at)
  values(p_name,p_stage,target_share,left(btrim(p_reason)||coalesce(' · '||btrim(p_test_reference),''),200),verdict,p_now);end if;
 return lumen_commands.feature_report(p_name,p_now);
end $$;
-- Operator only (SQL editor). A function's own server code calls feature_active().
revoke all on function lumen_commands.pilot_member(text,uuid,integer),lumen_commands.feature_team(text,uuid),lumen_commands.feature_active(text,uuid),
 lumen_commands.feature_report(text,timestamptz),lumen_commands.set_feature_stage(text,text,text,integer,text,timestamptz) from public,anon,authenticated,service_role;

-- Privacy inventory (#1030 chain pattern): settings and their history hold no player data.
do $$begin
 if to_regprocedure('lumen_privacy.policy_before_progressive_1467()') is null then
  alter function lumen_privacy.policy() rename to policy_before_progressive_1467;
 end if;
end $$;
create or replace function lumen_privacy.policy()
returns table(ns text,rel text,uid_col text,actor_col text,key_col text,action text)
language sql stable security definer set search_path='' as $$
 select * from lumen_privacy.policy_before_progressive_1467()
 union all values
  ('lumen_commands','progressive_features',null::text,null::text,null::text,'retain-rule'),
  ('lumen_commands','progressive_feature_audit',null,null,null,'retain-rule')
$$;
revoke all on function lumen_privacy.policy(),lumen_privacy.policy_before_progressive_1467() from public,anon,authenticated,service_role;
select lumen_privacy.install_guards();
commit;

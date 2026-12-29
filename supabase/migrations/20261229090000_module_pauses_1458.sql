-- #1458: emergency pauses, one per module, for the cockpit administrators only.
-- * A pause is not a launch switch: lumen_commands.feature_flags keeps its values, so resuming
--   gives back exactly the state the module had.
-- * It stops new entries: reads and new starts on the client (src/persistence/module-pauses.js),
--   new web payments and new notifications here, even for a client still in cache.
-- * It never touches what is owned or pending: results, victories, purchases already paid,
--   restorations and entitlements keep their own functions, unchanged.
-- * A client without this function (or that cannot read it) plays as before.
-- Rollback: resume every module, then drop the two public functions. Idempotent.
begin;

create table if not exists lumen_commands.module_pauses(
 module text primary key check(module in ('rankings','daily','notifications','purchases','social','animations')),
 paused boolean not null default false,
 reason text check(char_length(reason) between 3 and 200),
 updated_at timestamptz not null default now()
);
create table if not exists lumen_commands.module_pause_audit(
 id bigint generated always as identity primary key,
 actor uuid references auth.users(id) on delete set null,
 module text not null,
 action text not null check(action in ('pause','resume')),
 reason text,
 occurred_at timestamptz not null default now()
);
create index if not exists module_pause_audit_actor_idx on lumen_commands.module_pause_audit(actor);
alter table lumen_commands.module_pauses enable row level security;
alter table lumen_commands.module_pause_audit enable row level security;
revoke all on table lumen_commands.module_pauses,lumen_commands.module_pause_audit from public,anon,authenticated;
insert into lumen_commands.module_pauses(module)
 values('rankings'),('daily'),('notifications'),('purchases'),('social'),('animations') on conflict(module) do nothing;

create or replace function lumen_commands.module_paused(p_module text) returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce((select m.paused from lumen_commands.module_pauses m where m.module=p_module),false)
$$;
revoke all on function lumen_commands.module_paused(text) from public,anon,authenticated,service_role;

-- Public read-only configuration: names of paused modules, nothing else.
create or replace function public.lumen_paused_modules() returns text[]
language sql stable security definer set search_path='' as $$
 select coalesce(array_agg(m.module order by m.module) filter(where m.paused),'{}') from lumen_commands.module_pauses m
$$;
revoke all on function public.lumen_paused_modules() from public;
grant execute on function public.lumen_paused_modules() to anon,authenticated;

create or replace function public.lumen_admin_module_pause(
 p_expected_user_id uuid,p_action text default 'list',p_module text default null,p_reason text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); why text:=nullif(btrim(p_reason),''); done boolean:=false;
begin
 if me is null or me is distinct from p_expected_user_id then
  raise exception using errcode='42501',message='admin account mismatch';end if;
 if not lumen_commands.has_capability(me,'analytics_cockpit') then
  raise exception using errcode='42501',message='analytics_cockpit capability required';end if;
 if p_action is null or p_action not in ('list','pause','resume') then
  raise exception using errcode='22023',message='invalid module action';end if;
 if p_action<>'list' then
  if not exists(select 1 from lumen_commands.module_pauses m where m.module=p_module) then
   raise exception using errcode='22023',message='unknown module';end if;
  if p_action='pause' and coalesce(char_length(why),0) not between 3 and 200 then
   raise exception using errcode='22023',message='a reason is required';end if;
  -- The row lock makes two administrators or a double tap one single action.
  update lumen_commands.module_pauses m set paused=(p_action='pause'),
    reason=case when p_action='pause' then why end,updated_at=clock_timestamp()
   where m.module=p_module and m.paused is distinct from (p_action='pause');
  done:=found;
  if done then
   insert into lumen_commands.module_pause_audit(actor,module,action,reason) values(me,p_module,p_action,left(why,200));
  end if;
 end if;
 return jsonb_build_object('v',1,'changed',done,'readAt',clock_timestamp(),
  'modules',(select jsonb_agg(jsonb_build_object('module',m.module,'paused',m.paused,'reason',m.reason,'updatedAt',m.updated_at) order by m.module)
   from lumen_commands.module_pauses m),
  'history',coalesce((select jsonb_agg(jsonb_build_object('module',h.module,'action',h.action,'reason',h.reason,
     'at',h.occurred_at,'mine',h.actor is not distinct from me) order by h.id desc)
   from (select * from lumen_commands.module_pause_audit a order by a.id desc limit 20) h),'[]'::jsonb));
end $$;
revoke all on function public.lumen_admin_module_pause(uuid,text,text,text) from public,anon;
grant execute on function public.lumen_admin_module_pause(uuid,text,text,text) to authenticated;

-- New web payments. A session already open can still be paid, and its receipt is recorded:
-- the webhook and the read-back do not go through this function.
create or replace function public.lumen_stripe_checkout_begin(p_user uuid,p_product text,p_waiver_at timestamptz,p_livemode boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if lumen_commands.module_paused('purchases') then return jsonb_build_object('result','not_eligible');end if;
 -- Unchanged from #1030: an account already Premium never pays a second time.
 if p_product='lumen-premium' and exists(select 1 from lumen_commands.store_products s where s.product_id=p_product and s.active)
  and lumen_commands.is_premium(p_user) then
  return jsonb_build_object('result','already_owned');end if;
 return lumen_commands.stripe_checkout_begin(p_user,p_product,p_waiver_at,p_livemode);
end $$;
revoke all on function public.lumen_stripe_checkout_begin(uuid,text,timestamptz,boolean) from public,anon,authenticated;
grant execute on function public.lumen_stripe_checkout_begin(uuid,text,timestamptz,boolean) to service_role;

-- New notifications. Nothing is reserved during a pause, so nothing is half sent, and the
-- existing one-message rules still decide what may leave after it.
create or replace function public.lumen_reserve_daily_push_v1(p_limit integer default 20)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
begin
 if lumen_commands.module_paused('notifications') then return '[]'::jsonb;end if;
 return lumen_commands.reserve_daily_push(statement_timestamp(),p_limit);
end $$;
create or replace function public.lumen_reserve_friend_challenge_push_v1(p_limit integer default 20)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
begin
 if lumen_commands.module_paused('notifications') then return '[]'::jsonb;end if;
 return lumen_commands.reserve_friend_challenge_push(statement_timestamp(),p_limit);
end $$;
create or replace function public.lumen_reserve_social_result_push_v1(p_limit integer default 20)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
begin
 if lumen_commands.module_paused('notifications') then return '[]'::jsonb;end if;
 perform lumen_commands.prepare_social_result_push();
 return lumen_commands.reserve_social_result_push(statement_timestamp(),p_limit);
end $$;
revoke all on function public.lumen_reserve_daily_push_v1(integer),public.lumen_reserve_friend_challenge_push_v1(integer),
 public.lumen_reserve_social_result_push_v1(integer) from public,anon,authenticated,service_role;
grant execute on function public.lumen_reserve_daily_push_v1(integer),public.lumen_reserve_friend_challenge_push_v1(integer),
 public.lumen_reserve_social_result_push_v1(integer) to service_role;
-- The social job would otherwise call its senders for nothing every few minutes.
do $patch$
declare def text; needle constant text:=' perform lumen_commands.prepare_social_result_push();';
begin
 def:=replace(pg_get_functiondef('lumen_commands.run_social_push_job(timestamptz)'::regprocedure),chr(13),'');
 if position('module_paused' in def)=0 then
  if position(needle in def)=0 then raise exception 'run_social_push_job has changed: review #1458';end if;
  execute replace(def,needle,' if lumen_commands.module_paused(''notifications'') then return 0; end if;'||chr(10)||needle);
 end if;
end $patch$;

-- Privacy inventory (#1030 chain pattern): settings kept; the foreign key forgets an erased administrator.
do $$begin
 if to_regprocedure('lumen_privacy.policy_before_module_pauses_1458()') is null then
  alter function lumen_privacy.policy() rename to policy_before_module_pauses_1458;
 end if;
end $$;
create or replace function lumen_privacy.policy()
returns table(ns text,rel text,uid_col text,actor_col text,key_col text,action text)
language sql stable security definer set search_path='' as $$
 select * from lumen_privacy.policy_before_module_pauses_1458()
 union all values
  ('lumen_commands','module_pauses',null::text,null::text,null::text,'retain-rule'),
  ('lumen_commands','module_pause_audit',null,null,null,'retain-rule')
$$;
revoke all on function lumen_privacy.policy(),lumen_privacy.policy_before_module_pauses_1458()
 from public,anon,authenticated,service_role;
select lumen_privacy.install_guards();

notify pgrst,'reload schema';
commit;

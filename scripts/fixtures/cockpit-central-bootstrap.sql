-- Minimal source contracts for the isolated Cockpit Central SQL fixture.
do $$begin
 if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
 if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role; end if;
end $$;
create schema auth;
create schema lumen;
create schema lumen_commands;
create schema lumen_ops;
create schema lumen_privacy;
grant usage on schema auth to public;
create table auth.users(
  id uuid primary key,email text,created_at timestamptz not null default now(),email_confirmed_at timestamptz,
  raw_app_meta_data jsonb not null default '{"provider":"google"}'
);
create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
create table lumen.users(user_id uuid primary key, first_seen_at timestamptz,last_seen_at timestamptz);
create table lumen.profiles(user_id uuid primary key,nickname text);
create table lumen.progress(user_id uuid,puzzle_id integer);
create table lumen.internal_capabilities(user_id uuid,capability text,expires_at timestamptz);
create function lumen_commands.has_capability(u uuid,c text) returns boolean language sql stable as $$
 select exists(select 1 from lumen.internal_capabilities x where x.user_id=u and x.capability=c
   and (x.expires_at is null or x.expires_at>now()))
$$;
create table lumen_commands.premium_grants(user_id uuid primary key, source text, evidence jsonb,
 granted_at timestamptz not null default now(),revoked_at timestamptz);
create table lumen_commands.premium_grant_events(id bigint generated always as identity,user_id uuid,
 action text,source text,recorded_at timestamptz not null default now());
create table lumen_commands.purchases(id bigint primary key,user_id uuid,status text,product_id text,
 purchased_at timestamptz,provider text,provider_ref text,amount_cents integer,currency text,settled_amount numeric,settled_currency text);
create table lumen_commands.purchase_events(purchase_id bigint,status text);
create table lumen_commands.store_products(product_id text,kind text);
create table lumen_commands.stripe_checkout_sessions(session_id text,user_id uuid,product_id text,amount_cents integer,currency text,
 livemode boolean,status text);
create function lumen_commands.premium_since(u uuid) returns timestamptz language sql stable as $$
 select min(x) from (select purchased_at x from lumen_commands.purchases where user_id=u and status='paid'
 union all select granted_at from lumen_commands.premium_grants where user_id=u and revoked_at is null) a
$$;
create function lumen_commands.premium_status(u uuid) returns jsonb language sql stable as $$
 select jsonb_build_object('active',lumen_commands.premium_since(u) is not null,
 'source',case when exists(select 1 from lumen_commands.purchases where user_id=u and status='paid') then 'premium_purchase'
   when exists(select 1 from lumen_commands.premium_grants where user_id=u and revoked_at is null) then 'admin' end)
$$;
create table lumen_commands.ranking_runs(user_id uuid,operation_id text,quest_id text,issued_at timestamptz,primary key(user_id,operation_id));
create table lumen_commands.ranking_groups(quest_id text primary key,constellation_id text,adventure_id text);
create table lumen_commands.quest_rules(quest_id text primary key,legacy_index integer);
create table lumen_commands.canonical_receipts(user_id uuid,operation_id text,request jsonb,outcome jsonb,primary key(user_id,operation_id));
create table lumen_commands.legacy_receipts(like lumen_commands.canonical_receipts including all);
create table lumen_commands.quest_run_authority(user_id uuid,quest_id text,projection jsonb);
create table lumen_commands.daily_runs(user_id uuid,day date,status text);
create table lumen_commands.commerce_events(user_id uuid,type text,occurred_at timestamptz,channel text);
create table public.lumen_sync_health(id integer,user_id uuid,event text,reason text,outcome text,recorded_at timestamptz);
create table lumen_commands.acquisition_sources(identity uuid primary key,platform text,arrived_at timestamptz);
create table lumen_commands.outbox_health(user_id uuid,oldest_pending_at timestamptz,state text,pending int,failures int,
 client_id uuid,observed_device text,device_observed_at timestamptz,computer_seen_at timestamptz,mobile_seen_at timestamptz);
create table lumen_commands.activity_mail(owner_id uuid,kind text,source_id text,payload jsonb,observed_at timestamptz);
create table lumen_ops.critical_incidents(signature text primary key,severity text,episode integer,sample bigint,affected integer,
 opened_at timestamptz,resolved_at timestamptz,acknowledged_at timestamptz,sampled_at timestamptz);
insert into lumen_ops.critical_incidents(signature,severity,sample) values ('availability','P0',0),('hydration','P1',0),('outbox','P1',0),('backlog','P2',0);
create function public.lumen_observe_critical_incidents(bigint,boolean,integer,integer,integer,integer)
returns boolean language sql security definer as $$
 update lumen_ops.critical_incidents set sample=$1,affected=case when $2 then 0 else 1 end,sampled_at=now()
 where signature='availability' and sample<$1 returning true
$$;
revoke all on function public.lumen_observe_critical_incidents(bigint,boolean,integer,integer,integer,integer) from public;
grant execute on function public.lumen_observe_critical_incidents(bigint,boolean,integer,integer,integer,integer) to service_role;
create function lumen_ops.activity_player(u auth.users) returns boolean language sql stable as $$
 select not exists(select 1 from lumen.internal_capabilities c where c.user_id=u.id)
$$;
create function lumen_privacy.policy() returns table(ns text,rel text,uid_col text,actor_col text,key_col text,action text)
language sql as $$ values('lumen_commands','premium_grant_events','user_id',null::text,null::text,'delete') $$;
create function lumen_privacy.install_guards() returns void language sql as $$ select $$;
create function public.lumen_admin_health_snapshot(integer) returns jsonb language sql as $$ select '{}'::jsonb $$;
create function public.lumen_admin_critical_incidents()
returns table(signature text,severity text,episode integer,affected integer,sampled_at timestamptz,
 opened_at timestamptz,resolved_at timestamptz,acknowledged_at timestamptz)
language sql as $$ select signature,severity,episode,affected,sampled_at,
 opened_at,resolved_at,acknowledged_at from lumen_ops.critical_incidents where false $$;

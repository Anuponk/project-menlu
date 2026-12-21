-- #999: synthetic stand-in for the production shape exported by
-- scripts/lumen-backup.sh (no real data). Covers RLS, an auth.uid() default,
-- a trigger whose function lives outside the dump and analytics exclusion.
create schema auth;
create schema extensions;
create extension pgcrypto with schema extensions;
create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
create table auth.users(id uuid primary key, email text unique, created_at timestamptz default now());
create table auth.identities(id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade, provider text not null);
create function public.lumen_touch() returns trigger language plpgsql as $$ begin return new; end $$;

create schema lumen;
create schema lumen_commands;
create schema lumen_privacy;
create table lumen.profile_snapshots(user_id uuid primary key references auth.users(id) on delete cascade default auth.uid(), payload jsonb not null);
alter table lumen.profile_snapshots enable row level security;
create table lumen.analytics_events(id bigserial primary key, user_id uuid, event_name text);
create table lumen_commands.purchases(id bigserial primary key, user_id uuid references auth.users(id), product_id text, status text);
create trigger purchases_touch before update on lumen_commands.purchases for each row execute function public.lumen_touch();
create table lumen_privacy.erasure_ledger(id bigserial primary key, subject_digest text not null);

insert into auth.users(id,email) select gen_random_uuid(), 'synthetic-backup-' || g || '@example.invalid' from generate_series(1,5) g;
insert into auth.identities(id,user_id,provider) select gen_random_uuid(), id, 'email' from auth.users;
insert into lumen.profile_snapshots(user_id,payload) select id, jsonb_build_object('solved', jsonb_build_object('1', true)) from auth.users;
insert into lumen.analytics_events(user_id,event_name) select id, 'puzzle_start' from auth.users;
insert into lumen_commands.purchases(user_id,product_id,status) select id, 'real-adventure-02', 'paid' from auth.users limit 2;
insert into lumen_privacy.erasure_ledger(subject_digest) values ('synthetic');

-- Production shape: a lumen_commands trigger calls a lumen_ops function, and
-- lumen_private holds data; both schemas must be part of the dump.
create schema lumen_ops;
create schema lumen_private;
create table lumen_ops.critical_incidents(id bigserial primary key, kind text not null);
create function lumen_ops.clear_after_opt_out() returns trigger language plpgsql as $$ begin return new; end $$;
create table lumen_commands.diagnostic_preferences(user_id uuid primary key references auth.users(id), enabled boolean not null default true);
create trigger diagnostic_clear after update on lumen_commands.diagnostic_preferences for each row execute function lumen_ops.clear_after_opt_out();
create table lumen_private.auth_mail_limits(bucket text primary key, hits int not null);
insert into lumen_commands.diagnostic_preferences(user_id) select id from auth.users limit 3;
insert into lumen_private.auth_mail_limits values ('synthetic', 1);

-- #1370 production shape: triggers on lumen.users and lumen_ops.critical_incidents
-- call lumen_cockpit functions. The cockpit schema is exported as structure only:
-- its tables come back empty, its functions and these triggers come back.
create table lumen.users(user_id uuid primary key references auth.users(id) on delete cascade);
insert into lumen.users(user_id) select id from auth.users;
create schema lumen_cockpit;
create table lumen_cockpit.probe_history(id bigserial primary key, sample int not null);
insert into lumen_cockpit.probe_history(sample) values (1), (2);
create function lumen_cockpit.erase_operator_reference() returns trigger language plpgsql as $$ begin return old; end $$;
create function lumen_cockpit.capture_probe() returns trigger language plpgsql as $$ begin return new; end $$;
alter table lumen_ops.critical_incidents add column signature text, add column sample int;
create trigger cockpit_erase_operator_reference before delete on lumen.users for each row execute function lumen_cockpit.erase_operator_reference();
create trigger cockpit_capture_probe after update of sample on lumen_ops.critical_incidents for each row when (new.signature = 'availability') execute function lumen_cockpit.capture_probe();

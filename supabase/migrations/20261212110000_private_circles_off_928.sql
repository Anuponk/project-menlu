-- #928 (owner's decision, 11 December 2026): private circles are switched off.
-- Additive, idempotent and reversible. Nothing is deleted: circles, members,
-- invitations and links stay as they are, and so does the erasure of a player's
-- own rows (triggers and lumen_privacy.policy are untouched).
--
-- * lumen_commands.feature_flags 'private_circles' (false). The flag planned by
--   #929 was never shipped: until now every account could call the circle RPCs.
-- * While it is off, every public.lumen_circle_* RPC refuses with
--   `circles_disabled` before reading anything: same answer for a member, an
--   outsider or an account without nickname. A missing flag row reads as off.
-- * Friends, direct challenges, the daily challenge and the public rankings do
--   not go through these functions and are unchanged.
--
-- Reactivation (no data to restore), then publish a client with
-- PRIVATE_CIRCLES_ENABLED = true (src/ui/circles.js):
--   update lumen_commands.feature_flags set enabled=true,updated_at=now() where name='private_circles';
begin;

insert into lumen_commands.feature_flags(name,enabled) values('private_circles',false) on conflict(name) do nothing;

create or replace function lumen.circles_open() returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce((select f.enabled from lumen_commands.feature_flags f where f.name='private_circles'),false);
$$;

-- The caller of a circle RPC: the switch first, then the usual account rule.
create or replace function lumen.circle_caller() returns uuid
language plpgsql stable security definer set search_path='' as $$
begin
 if not lumen.circles_open() then raise exception using errcode='P0001',message='circles_disabled';end if;
 return lumen.social_caller();
end $$;
revoke all on function lumen.circles_open(),lumen.circle_caller() from public,anon,authenticated,service_role;

-- Every player RPC of #929 (and its #1030 revision of the creation) identifies its
-- caller with lumen.social_caller(): that single call becomes lumen.circle_caller().
-- The definitions are otherwise kept as they are, with their owner and grants.
do $do$
declare f record;def text;
begin
 for f in select p.oid,p.oid::regprocedure::text as sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname like 'lumen\_circle\_%' escape '\' order by p.proname loop
  def:=pg_get_functiondef(f.oid);
  if position('lumen.circle_caller()' in def)>0 and position('lumen.social_caller()' in def)=0 then continue;end if;
  if position('lumen.social_caller()' in def)=0 then
   raise exception 'Unexpected definition of %: no caller check to guard',f.sig;
  end if;
  execute replace(def,'lumen.social_caller()','lumen.circle_caller()');
 end loop;
 if (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname='public' and p.proname like 'lumen\_circle\_%' escape '\')<14 then
  raise exception 'Circle RPCs are missing: the switch would not cover them';
 end if;
end $do$;

notify pgrst,'reload schema';
commit;

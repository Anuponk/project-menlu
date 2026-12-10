-- #876 follow-up: the guest progress handed to a new account is player data. It is
-- erased and exported with its account (lumen_privacy.policy()), and the erasure guard
-- refuses a handoff to an erased account. Without this, review_erasure finds a Lumen
-- table outside the policy and stops every erasure and export
-- (LUMEN_ERASURE_SCHEMA_REVIEW_REQUIRED): apply it with 20261210090000, in this order.
--
-- Additive and idempotent: the policy gains one row (same pattern as #1252), one guard
-- trigger is installed. No player row is read or written.
-- Rollback: restore lumen_privacy.policy() from policy_before_guest_handoff_876() and
-- drop the trigger lumen_erasure_guard on lumen_commands.guest_signup_handoffs.
begin;

do $$begin
  if to_regprocedure('lumen_privacy.policy_before_guest_handoff_876()') is null then
    alter function lumen_privacy.policy() rename to policy_before_guest_handoff_876;
  end if;
end $$;
create or replace function lumen_privacy.policy()
returns table(ns text,rel text,uid_col text,actor_col text,key_col text,action text)
language sql stable security definer set search_path='' as $$
  select p.ns,p.rel,p.uid_col,p.actor_col,p.key_col,p.action
  from lumen_privacy.policy_before_guest_handoff_876() p
  union all values ('lumen_commands','guest_signup_handoffs','owner',null::text,null::text,'delete');
$$;
revoke all on function lumen_privacy.policy(),lumen_privacy.policy_before_guest_handoff_876()
  from public,anon,authenticated,service_role;
-- Installs the guard and checks that every Lumen table is covered (aborts otherwise).
select lumen_privacy.install_guards();

commit;

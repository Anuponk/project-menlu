-- #1361: a guest's ranked results show under the account as soon as it picks its nickname.
--
-- At signup the merge (#1294) gives the guest's best scores to the account. When the
-- account has no nickname yet, which is the usual order (the merge runs at the first
-- profile, the nickname is chosen right after), its scores wait for one. Choosing the
-- nickname only renamed an existing ranking row, so the account stayed out of the
-- rankings until its next ranked victory joined it automatically (#638). The recette of
-- 20/12 saw exactly that: the quest 1 result appeared only after quest 2 was played.
--
-- set_nickname now completes what the merge started: an account holding a merge receipt
-- and ranked scores joins the rankings under its new nickname, with the same automatic
-- membership a ranked victory gives. A withdrawal (ranking_opted_out) and any existing
-- membership row are left as they are. Nothing else changes for an account without a
-- merge receipt.
--
-- Additive and idempotent: set_nickname patched in place (marker `1361-merged`, applied
-- once). No player row is read, rewritten or backfilled: the read-only audit of 20/12
-- found no merged account waiting for its nickname. Rollback: restore set_nickname from
-- the definition without the marker (20261111060216, patched by 20261211090000).
begin;

do $mig$
declare
  d text;
  needle text;
  replacement text;
begin
  select pg_get_functiondef('lumen_commands.set_nickname(text)'::regprocedure) into d;
  if strpos(d, '1361-merged') = 0 then
    d := replace(d, E'\r\n', E'\n');
    needle := $f$ update lumen_commands.ranking_members set nickname=v where user_id=u;
$f$;
    replacement := $r$ update lumen_commands.ranking_members set nickname=v where user_id=u;
 -- 1361-merged: results received from a guest before the nickname show under it now.
 if exists(select 1 from lumen_commands.guest_merges m where m.account=u)
  and exists(select 1 from lumen_commands.ranking_scores s where s.user_id=u)
  and exists(select 1 from lumen_commands.ranking_control c where clock_timestamp()>=c.automatic_after)
  and not coalesce((select p.ranking_opted_out from lumen.profiles p where p.user_id=u),false) then
  insert into lumen_commands.ranking_members values(u,v,true) on conflict(user_id) do nothing;
 end if;
$r$;
    if (length(d) - length(replace(d, needle, ''))) / length(needle) <> 1 then
      raise exception 'Unexpected set_nickname definition';
    end if;
    execute replace(d, needle, replacement);
  end if;
end $mig$;

notify pgrst, 'reload schema';
commit;

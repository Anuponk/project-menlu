-- #1294 lot 3: guests do not stay forever. An anonymous Auth identity made for the
-- rankings is erased (Lumen data through the erasure policy, then the Auth user)
-- when it has been inactive for 90 days, or 30 days after an account claimed it
-- (the lost-reply window of the merge receipt and of its tickets).
--
-- The 90-day retention is a proposal to be validated with the privacy and minors
-- review before the switch opens. Until then the purge does nothing: it only runs
-- while guest_rankings is open, so no identity is ever erased by this migration.
--
-- The Supabase project is shared with other applications, and an anonymous Auth
-- identity carries no mark of the application that made it. The purge therefore only
-- considers identities Lumen knows: a cloud profile, a pseudonym, a ranked run or
-- score, a ticket or a merge receipt. An anonymous identity without any of them is
-- not Lumen's to erase and is left alone, whatever its age.
--
-- Additive and idempotent: two functions and one daily pg_cron job (when pg_cron is
-- installed, as for the daily-guest retention of #1003). No row is touched here.
-- Rollback: unschedule 'lumen-guest-purge' and drop the two functions.
begin;

-- Whether Lumen holds anything for this identity: what makes it a Lumen guest.
create or replace function lumen_commands.guest_identity_known(p_user uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return exists(select 1 from lumen.profile_snapshots s where s.user_id = p_user)
      or exists(select 1 from lumen.profiles p where p.user_id = p_user)
      or exists(select 1 from lumen_commands.ranking_runs x where x.user_id = p_user)
      or exists(select 1 from lumen_commands.ranking_scores x where x.user_id = p_user)
      or exists(select 1 from lumen_commands.guest_merge_tickets t where t.guest = p_user)
      or exists(select 1 from lumen_commands.guest_merges m where m.guest = p_user);
end $$;
revoke all on function lumen_commands.guest_identity_known(uuid) from public, anon, authenticated, service_role;

create or replace function lumen_commands.purge_inactive_guests(p_limit integer default 25) returns integer
language plpgsql security definer set search_path = '' as $$
declare r record; v_row record; v_found text[]; v_actors text[]; n integer := 0;
begin
  if not lumen_commands.guest_rankings_open() then return 0; end if;
  for r in
    select u.id from auth.users u
    where coalesce(u.is_anonymous, false)
      and lumen_commands.guest_identity_known(u.id)
      and (exists(select 1 from lumen_commands.guest_merges m
                  where m.guest = u.id and m.merged_at < clock_timestamp() - interval '30 days')
        or coalesce(greatest(u.created_at, u.last_sign_in_at,
             (select max(x.issued_at) from lumen_commands.ranking_runs x where x.user_id = u.id)), '-infinity')
           < clock_timestamp() - interval '90 days')
    order by u.created_at nulls first
    limit greatest(1, least(coalesce(p_limit, 25), 200))
  loop
    begin
      -- Same actor inference as lumen_self_erase: only direct user/actor pairings.
      v_actors := array[]::text[];
      for v_row in select ns, rel, uid_col, actor_col from lumen_privacy.policy()
                   where uid_col is not null and actor_col is not null loop
        execute format('select array_agg(distinct %1$I::text) from %2$I.%3$I where %4$I=$1 and %1$I is not null',
          v_row.actor_col, v_row.ns, v_row.rel, v_row.uid_col) into v_found using r.id;
        v_actors := v_actors || coalesce(v_found, array[]::text[]);
      end loop;
      select coalesce(array_agg(distinct a), array[]::text[]) into v_actors from unnest(v_actors) a;
      -- The erasure review refuses unsafe scopes; a refused guest stays for a person to look at.
      perform lumen_privacy.erase_account(r.id, v_actors, 'ERASE LUMEN ' || r.id::text);
      delete from auth.users where id = r.id and coalesce(is_anonymous, false);
      n := n + 1;
    exception when others then
      raise warning 'LUMEN guest purge skipped one identity: %', sqlstate;
    end;
  end loop;
  return n;
end $$;
revoke all on function lumen_commands.purge_inactive_guests(integer) from public, anon, authenticated, service_role;

-- A quiet daily pass, without requests or exports.
do $$
begin
  if exists(select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('lumen-guest-purge', '23 4 * * *',
      $job$select lumen_commands.purge_inactive_guests(25)$job$);
  end if;
end $$;
commit;

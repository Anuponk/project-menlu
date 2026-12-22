-- #1412 · The report email says who reported what, and whether a person or the game sent it.
-- Owner decision (22/12/2026): the alert may carry the nickname, account or guest, the
-- category, an excerpt of the message (200 characters), the quest, the app version and
-- manual or automatic, with the link to the admin support inbox. Never the player's email,
-- account id, session, diagnostic or capture.
-- The queue row keeps these fields at most 14 days (existing #950 retention) and loses them
-- as soon as the report itself is erased (account erasure, technical retention).
-- Additive and idempotent: same trigger, richer payload; one erasure trigger. No backfill.
begin;

create or replace function lumen_ops.queue_feedback_mail()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  report jsonb := to_jsonb(new);
  context jsonb := case when jsonb_typeof(to_jsonb(new)->'context')='object' then to_jsonb(new)->'context' else '{}'::jsonb end;
  surface text := context->>'surface';
  nickname text;
  version text := nullif(coalesce(report->>'app_version', context->>'app_version'), 'unknown');
begin
  begin
    if new.user_id is not null then
      select p.nickname into nickname from lumen.profiles p where p.user_id = new.user_id;
    end if;
  exception when others then nickname := null;
  end;
  begin
    insert into lumen_commands.activity_mail(owner_id,kind,source_id,payload)
    values (null,'feedback',new.id::text,jsonb_strip_nulls(jsonb_build_object(
      'category',new.kind,'received_at',coalesce(new.created_at,now()),'reference',new.id,
      -- 'auto': sent by the game's own diagnostic; 'boot': the start-up failure card,
      -- sent by the player; otherwise a report written by the player.
      'origin',case when surface='auto' or coalesce(new.message,'') like '[auto]%' then 'auto'
                    when surface='boot' then 'boot' else 'manual' end,
      'account',new.user_id is not null,
      'nickname',left(nickname,40),
      'excerpt',nullif(left(btrim(regexp_replace(coalesce(new.message,''),'[[:cntrl:][:space:]]+',' ','g')),200),''),
      'quest_ordinal',case when context->>'quest_ordinal' ~ '^[0-9]{1,6}$' then (context->>'quest_ordinal')::integer end,
      'quest_id',case when context->>'quest_id' ~ '^[A-Za-z0-9._-]{1,80}$' then context->>'quest_id' end,
      'adventure',case when context->>'adventure' ~ '^[A-Za-z0-9._-]{1,80}$' then context->>'adventure' end,
      'app_version',case when version ~ '^[A-Za-z0-9.+_-]{1,40}$' then version end)))
    on conflict on constraint activity_mail_source_unique do nothing;
  exception when others then
    -- The report is kept; the missing alert shows as a gap, never as a refused report.
    raise warning 'lumen feedback alert not queued (%)', sqlstate;
  end;
  return null;
end $$;
revoke all on function lumen_ops.queue_feedback_mail() from public, anon, authenticated, service_role;

-- An erased report leaves no player detail in the queue, sent or not.
create or replace function lumen_ops.forget_feedback_mail()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  update lumen_commands.activity_mail
     set payload = payload - array['nickname','excerpt','quest_ordinal','quest_id','adventure','account','app_version']
   where kind='feedback' and source_id=old.id::text;
  return null;
end $$;
revoke all on function lumen_ops.forget_feedback_mail() from public, anon, authenticated, service_role;

drop trigger if exists lumen_feedback_admin_mail_forget on lumen.feedback;
create trigger lumen_feedback_admin_mail_forget after delete on lumen.feedback
  for each row execute function lumen_ops.forget_feedback_mail();

notify pgrst, 'reload schema';
commit;

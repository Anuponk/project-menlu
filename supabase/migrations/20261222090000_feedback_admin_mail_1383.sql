-- #1383 · Alert the administrator by email as soon as a player report arrives.
-- Reuses the #950 activity queue and its o2switch worker (Brevo): one row per new report
-- in lumen_commands.activity_mail (kind 'feedback', unique on the report id), so a player
-- retry, a replayed batch or a second run of the worker never sends a second email.
-- The row carries only the category, the time and the report number: no player text,
-- diagnostic, email, nickname, account or session. It has no owner (like the operational
-- notices), so nothing in it identifies the player. Queueing never blocks the report:
-- a failure only leaves a warning, the report itself is always recorded.
-- Additive and idempotent: two constraints widened, one trigger function, one trigger.
-- No backfill: reports received before this migration send nothing.
begin;

-- Already nullable in production since #949 (operational notices); kept explicit.
alter table lumen_commands.activity_mail alter column owner_id drop not null;
alter table lumen_commands.activity_mail drop constraint if exists activity_mail_kind_check;
alter table lumen_commands.activity_mail add constraint activity_mail_kind_check check (
 kind in ('signup','purchase','purchase_missing_access','refund','revocation','purchase_access_restored',
  'incident_open','incident_resolved','performance_regression','daily_summary','feedback'));
alter table lumen_commands.activity_mail drop constraint if exists activity_mail_owner_scope;
alter table lumen_commands.activity_mail add constraint activity_mail_owner_scope check (
 (owner_id is null)=(kind in ('incident_open','incident_resolved','performance_regression','daily_summary','feedback')));

create or replace function lumen_ops.queue_feedback_mail()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  begin
    insert into lumen_commands.activity_mail(owner_id,kind,source_id,payload)
    values (null,'feedback',new.id::text,jsonb_build_object(
      'category',new.kind,'received_at',coalesce(new.created_at,now()),'reference',new.id))
    on conflict on constraint activity_mail_source_unique do nothing;
  exception when others then
    -- The report is kept; the missing alert shows as a gap, never as a refused report.
    raise warning 'lumen feedback alert not queued (%)', sqlstate;
  end;
  return null;
end $$;
revoke all on function lumen_ops.queue_feedback_mail() from public, anon, authenticated, service_role;

drop trigger if exists lumen_feedback_admin_mail on lumen.feedback;
create trigger lumen_feedback_admin_mail after insert on lumen.feedback
  for each row execute function lumen_ops.queue_feedback_mail();

notify pgrst, 'reload schema';
commit;

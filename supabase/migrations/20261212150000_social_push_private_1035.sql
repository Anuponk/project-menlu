-- #1035: private commissioning of the four social pushes.
--
-- The public switch `social_push` stays closed and is not touched. Like the private
-- rehearsal of the daily reminder (#1034), the service also answers for an account that
-- holds the private capability `social_push_preview`, valid and not expired. This
-- migration grants that capability to nobody: operations grant named test accounts.
--
-- It also installs what the senders need, all of it idle while no account is served:
--   * the Bearer token of the jobs, generated here inside the vault; it never leaves the
--     database except in the call of the job to the two Edge functions, which ask the
--     database whether the token they received matches (`lumen_social_push_job_v1`);
--   * one scheduled job that calls a sender only when a message is due, and one daily
--     cleanup that runs in SQL.
--
-- Additive, functions only (no table, no column), idempotent. The daily reminder
-- (#1032/#1034) is neither read nor changed.
-- Rollback: select cron.unschedule('lumen-social-push-dispatch');
--           select cron.unschedule('lumen-social-push-cleanup');
--           delete from lumen.internal_capabilities where capability='social_push_preview';
begin;

create or replace function lumen_commands.social_push_available(p_user uuid)
returns boolean language sql stable set search_path='' as $body$
 select p_user is not null and (
  exists(select 1 from lumen_commands.feature_flags as f where f.name='social_push' and f.enabled)
  or exists(select 1 from lumen.internal_capabilities as c
   where c.user_id=p_user and c.capability='social_push_preview'
     and (c.expires_at is null or c.expires_at>statement_timestamp())))
$body$;
revoke all on function lumen_commands.social_push_available(uuid) from public,anon,authenticated,service_role;

-- The three readers of the public switch now ask for the account they serve. Their
-- bodies are patched in place (single-line needles), so the rules of lots 1 and 2 are
-- carried over unchanged. Re-running finds the patch and does nothing.
do $patch$
declare
 r record;
 v_def text;
begin
 for r in select * from (values
  ('lumen_commands.social_push_v1(uuid,text,text,uuid,boolean,jsonb,text,text)',
   'join lumen_commands.feature_flags as f on f.name=''social_push'' and f.enabled',
   'join lateral (select lumen_commands.social_push_available(v_user) as served) as f on f.served'),
  ('lumen_commands.eligible_friend_challenge_push(timestamptz,uuid,uuid)',
   'and exists(select 1 from lumen_commands.feature_flags as f where f.name=''social_push'' and f.enabled)',
   'and lumen_commands.social_push_available(d.user_id)'),
  ('lumen_commands.social_push_ready_devices(timestamptz,text,uuid,uuid)',
   'and exists(select 1 from lumen_commands.feature_flags as f where f.name=''social_push'' and f.enabled)',
   'and lumen_commands.social_push_available(d.user_id)')
 ) as t(fn,needle,patch) loop
  v_def:=pg_get_functiondef(r.fn::regprocedure);
  if position(r.patch in v_def)>0 then continue; end if;
  if position(r.needle in v_def)=0 then
   raise exception 'social push: % does not read the switch as expected',r.fn;
  end if;
  execute replace(v_def,r.needle,r.patch);
 end loop;
end
$patch$;

-- Rankings are frozen by their first reader (#882, #1101). The sender is that reader
-- only for an accord given by an account that is served (switch open, or private
-- capability). Otherwise this does nothing at all.
create or replace function lumen_commands.prepare_social_result_push() returns void
language plpgsql volatile set search_path='' as $body$
declare v_today date:=lumen_commands.daily_today();
begin
 if not exists(select 1 from lumen_commands.feature_flags as f where f.name='daily_challenge' and f.enabled) then
  return;
 end if;
 if exists(select 1 from lumen_commands.push_social_consents as c
           where c.category='daily_result' and lumen_commands.social_push_available(c.user_id))
    and exists(select 1 from lumen_commands.daily_puzzles as p where p.day=v_today-1) then
  perform lumen_commands.daily_finalize(v_today-1);
 end if;
 if exists(select 1 from lumen_commands.push_social_consents as c
           where c.category='weekly_recap' and lumen_commands.social_push_available(c.user_id)) then
  perform lumen_commands.daily_week_chrono_finalize(lumen_commands.daily_monday(v_today)-7);
 end if;
end
$body$;

-- Which senders have a message to reserve now: the same exclusions as the two
-- reservation functions (already announced, same subscription, one message per hour).
create or replace function lumen_commands.social_push_due(p_now timestamptz)
returns text[] language sql stable set search_path='' as $body$
 select array_remove(array[
  case when exists(
   select 1 from lumen_commands.eligible_friend_challenge_push(p_now) as e
   where not exists(select 1 from lumen_commands.push_friend_challenge_dispatches as x
          where x.invite_id=e.invite_id and x.device_id=e.device_id)
     and not exists(select 1 from lumen_commands.push_friend_challenge_dispatches as x
          where x.invite_id=e.invite_id and x.endpoint_fingerprint=e.endpoint_fingerprint)
     and not exists(select 1 from lumen_commands.push_friend_challenge_dispatches as x
          join lumen.social_challenge_invites as xi on xi.id=x.invite_id
          join lumen.social_challenges as xc on xc.id=xi.challenge_id
          where x.device_id=e.device_id and xc.sender_user_id=e.sender_user_id
            and x.state in ('reserved','dispatching','sent','ambiguous')
            and x.reserved_at>p_now-interval '1 hour')
  ) then 'lumen-friend-challenge-push' end,
  case when exists(
   select 1 from lumen_commands.eligible_social_result_push(p_now) as e
   where not exists(select 1 from lumen_commands.push_social_result_dispatches as x
          where x.category=e.category and x.event_key=e.event_key and x.user_id=e.user_id
            and (x.device_id=e.device_id or x.endpoint_fingerprint=e.endpoint_fingerprint))
     and not exists(select 1 from lumen_commands.push_social_result_dispatches as x
          where x.category=e.category and x.user_id=e.user_id and x.device_id=e.device_id
            and x.state in ('reserved','dispatching','sent','ambiguous')
            and x.reserved_at>p_now-interval '1 hour')
  ) then 'lumen-social-result-push' end
 ],null)
$body$;

-- The job. Nothing due: no token read, no HTTP call. The calls are queued (pg_net) and
-- leave after this transaction commits, so the sender reads the rankings this job has
-- just frozen. No endpoint, token or response is returned to anyone.
create or replace function lumen_commands.run_social_push_job(p_now timestamptz) returns integer
language plpgsql volatile set search_path='' as $body$
declare
 v_due text[];
 v_slug text;
 v_token text;
begin
 perform lumen_commands.prepare_social_result_push();
 v_due:=lumen_commands.social_push_due(p_now);
 if cardinality(v_due)=0 then return 0; end if;
 select s.decrypted_secret into v_token from vault.decrypted_secrets as s
 where s.name='lumen_social_push_job_token';
 if coalesce(length(v_token),0)<32 then
  raise exception using errcode='55000',message='social push job token is missing';
 end if;
 foreach v_slug in array v_due loop
  -- Fixed same-project destinations.
  perform net.http_post(
   url:='https://tjdjlavmusmncuszhsuw.supabase.co/functions/v1/'||v_slug,
   body:='{}'::jsonb,
   headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||v_token),
   timeout_milliseconds:=60000);
 end loop;
 return cardinality(v_due);
end
$body$;

-- The senders hold no copy of the token: they ask whether the one they received is the
-- one of the vault. Digests are compared, never the values.
create or replace function lumen_commands.social_push_job_authorized(p_token text)
returns boolean language plpgsql stable set search_path='' as $body$
declare v_secret text;
begin
 if p_token is null or p_token !~ '^[A-Za-z0-9_-]{32,128}$'
    or to_regclass('vault.decrypted_secrets') is null then
  return false;
 end if;
 select s.decrypted_secret into v_secret from vault.decrypted_secrets as s
 where s.name='lumen_social_push_job_token';
 return coalesce(length(v_secret),0)>=32
  and sha256(convert_to(v_secret,'UTF8'))=sha256(convert_to(p_token,'UTF8'));
end
$body$;
create or replace function public.lumen_social_push_job_v1(p_token text)
returns boolean language sql stable security definer set search_path='' as $body$
 select lumen_commands.social_push_job_authorized(p_token)
$body$;

revoke all on function lumen_commands.prepare_social_result_push(),
 lumen_commands.social_push_due(timestamptz),lumen_commands.run_social_push_job(timestamptz),
 lumen_commands.social_push_job_authorized(text),public.lumen_social_push_job_v1(text)
 from public,anon,authenticated,service_role;
grant execute on function public.lumen_social_push_job_v1(text) to service_role;

-- The token: 64 hexadecimal characters drawn in the database, stored only in the vault.
-- Kept when it already exists. Skipped where there is no vault (test databases).
do $token$
begin
 if to_regprocedure('vault.create_secret(text,text,text,uuid)') is not null then
  execute $sql$
   select vault.create_secret(
    replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''),
    'lumen_social_push_job_token',
    '#1035: Bearer token of the social push job (scheduled job to Edge functions)')
   where not exists(select 1 from vault.secrets where name='lumen_social_push_job_token')
  $sql$;
 end if;
end
$token$;

-- cron.schedule upserts by name: re-running the migration keeps one job of each.
do $cron$
begin
 if to_regclass('cron.job') is not null then
  perform cron.schedule('lumen-social-push-dispatch','2-59/5 * * * *',
   'select lumen_commands.run_social_push_job(statement_timestamp());');
  perform cron.schedule('lumen-social-push-cleanup','43 4 * * *',
   'select lumen_commands.cleanup_friend_challenge_push(statement_timestamp()),'
   ||'lumen_commands.cleanup_social_result_push(statement_timestamp());');
 end if;
end
$cron$;

notify pgrst,'reload schema';
commit;

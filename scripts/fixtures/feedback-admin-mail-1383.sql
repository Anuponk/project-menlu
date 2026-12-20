-- #1383 · One email per new player report, through the #950 queue and worker.
-- Runs after feedback-admin-mail-1383-bootstrap.sql and the migration (applied twice).
\set ON_ERROR_STOP on
do $$
declare
  n integer;
  r record;
  claimed record;
  report bigint;
  lease uuid;
begin
  -- A report received before the migration is never mailed (no backfill).
  if exists(select 1 from lumen_commands.activity_mail m join lumen.feedback f on f.id::text=m.source_id
            where m.kind='feedback' and f.client_ref='before-1383') then
    raise exception '#1383: a report received before the migration was queued';
  end if;
  -- The migration applied twice leaves one trigger.
  select count(*) into n from pg_trigger where tgrelid='lumen.feedback'::regclass and tgname='lumen_feedback_admin_mail';
  if n<>1 then raise exception '#1383: % alert triggers instead of one', n; end if;

  -- A guest report from the start-up failure card: one queued alert, no owner, three fields.
  insert into lumen.feedback(anonymous_id,kind,message,context,client_ref)
    values ('anon-guest-1383','bug','private player text','{"surface":"boot","error_code":"boot_failed"}','boot-1383')
    returning id into report;
  select count(*) into n from lumen_commands.activity_mail where kind='feedback' and source_id=report::text;
  if n<>1 then raise exception '#1383: % alerts for one report', n; end if;
  select * into r from lumen_commands.activity_mail where kind='feedback' and source_id=report::text;
  if r.owner_id is not null or r.state<>'queued' then raise exception '#1383: unexpected alert row %', row_to_json(r); end if;
  if (select array_agg(k order by k) from jsonb_object_keys(r.payload) k)<>array['category','received_at','reference'] then
    raise exception '#1383: the alert carries more than category, time and reference: %', r.payload;
  end if;
  if r.payload->>'category'<>'bug' or (r.payload->>'reference')::bigint<>report then
    raise exception '#1383: wrong category or reference: %', r.payload;
  end if;
  if r.payload::text ~ '(private player text|anon-guest-1383|boot_failed|surface)' then
    raise exception '#1383: player text, identifier or diagnostic in the alert: %', r.payload;
  end if;

  -- Every category of an account or a guest is alerted.
  insert into lumen.feedback(user_id,kind,message,client_ref)
    select '00000000-0000-0000-0000-000000000001',k,'text '||k,'kind-'||k
    from unnest(array['rule','difficulty','other','question','idea']) k;
  select count(*) into n from lumen_commands.activity_mail m join lumen.feedback f on f.id::text=m.source_id
    where m.kind='feedback' and f.client_ref like 'kind-%';
  if n<>5 then raise exception '#1383: % alerts for five categories', n; end if;

  -- A status change or an answer never sends another email.
  update lumen.feedback set status='answered' where id=report;
  select count(*) into n from lumen_commands.activity_mail where kind='feedback' and source_id=report::text;
  if n<>1 then raise exception '#1383: a status change queued another alert'; end if;

  -- A queued alert that is queued again (worker or trigger replayed) stays one row.
  insert into lumen_commands.activity_mail(owner_id,kind,source_id,payload)
    values (null,'feedback',report::text,'{}') on conflict on constraint activity_mail_source_unique do nothing;
  select count(*) into n from lumen_commands.activity_mail where kind='feedback' and source_id=report::text;
  if n<>1 then raise exception '#1383: a replayed alert was duplicated'; end if;

  -- An alert always has no owner: nothing in it points to the player.
  begin
    insert into lumen_commands.activity_mail(owner_id,kind,source_id,payload)
      values ('00000000-0000-0000-0000-000000000001','feedback','owned-1383','{}');
    raise exception '#1383: an alert with an owner was accepted';
  exception when check_violation then null;
  end;

  -- The queue failing never refuses the report: it is recorded, only the alert is missing.
  alter table lumen_commands.activity_mail add constraint fixture_1383_down check (kind<>'feedback') not valid;
  insert into lumen.feedback(anonymous_id,kind,message,client_ref) values ('anon-down','question','kept','down-1383')
    returning id into report;
  if not exists(select 1 from lumen.feedback where id=report) then raise exception '#1383: the report was lost'; end if;
  if exists(select 1 from lumen_commands.activity_mail where kind='feedback' and source_id=report::text) then
    raise exception '#1383: an alert was queued while the queue refused it';
  end if;
  alter table lumen_commands.activity_mail drop constraint fixture_1383_down;

  -- The worker only takes them when it asks for this category.
  if exists(select 1 from public.lumen_claim_activity_mail(now()-interval '1 hour',array['purchase'],20,100) c where c.kind='feedback') then
    raise exception '#1383: an alert was claimed without its category';
  end if;
  -- One claim, one email: accepted alerts are never claimed again.
  n:=0;
  for claimed in select * from public.lumen_claim_activity_mail(now()-interval '1 hour',array['feedback'],20,200) loop
    if claimed.kind<>'feedback' then raise exception '#1383: unexpected claim %', claimed.kind; end if;
    if not public.lumen_finish_activity_mail(claimed.id,claimed.lease,'accepted') then
      raise exception '#1383: the outcome could not be saved';
    end if;
    n:=n+1;
  end loop;
  if n<>6 then raise exception '#1383: % alerts claimed instead of 6', n; end if;
  if exists(select 1 from public.lumen_claim_activity_mail(now()-interval '1 hour',array['feedback'],20,200)) then
    raise exception '#1383: an accepted alert was claimed again';
  end if;
  -- A refused send is kept as failed, visible in the health cockpit delivery counts.
  insert into lumen.feedback(anonymous_id,kind,message,client_ref) values ('anon-fail','other','x','fail-1383')
    returning id into report;
  select c.id,c.lease into claimed from public.lumen_claim_activity_mail(now()-interval '1 hour',array['feedback'],20,200) c;
  perform public.lumen_finish_activity_mail(claimed.id,claimed.lease,'rejected');
  if (select state from lumen_commands.activity_mail where kind='feedback' and source_id=report::text)<>'failed' then
    raise exception '#1383: a refused alert is not visible as failed';
  end if;

  -- Players cannot call the queueing function.
  if has_function_privilege('anon','lumen_ops.queue_feedback_mail()','execute')
     or has_function_privilege('authenticated','lumen_ops.queue_feedback_mail()','execute') then
    raise exception '#1383: the queueing function is callable by players';
  end if;
  raise notice '#1383 feedback admin mail: ok';
end $$;

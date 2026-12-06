-- #1215 · Disponibilité 24 h. Rejoué après cockpit-central.sql dans la même base isolée
-- (bootstrap + migrations #1213 + migration #1215 appliquée deux fois).
-- Vérifie : répétition, retard, créneaux vides, concurrence d'un même créneau, rétention,
-- coût borné, fenêtre glissante, appoint GitHub séparé, preuve du dernier état et droits.
insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-000000001215','availability-admin@example.test'),
 ('00000000-0000-0000-0000-000000001216','availability-player@example.test');
insert into lumen.users(user_id,first_seen_at,last_seen_at)
 select id,now(),now() from auth.users where id::text like '%121_';
insert into lumen.internal_capabilities values
 ('00000000-0000-0000-0000-000000001215','analytics_cockpit',null);

do $$begin
  assert not has_function_privilege('authenticated','lumen_cockpit.availability_at(timestamptz)','EXECUTE');
  assert not has_function_privilege('anon','lumen_cockpit.availability(uuid)','EXECUTE');
  assert not has_function_privilege('service_role','lumen_cockpit.availability(uuid)','EXECUTE');
  assert has_function_privilege('authenticated','public.lumen_admin_cockpit_overview(uuid,date,date)','EXECUTE');
  assert not has_function_privilege('anon','public.lumen_admin_cockpit_overview(uuid,date,date)','EXECUTE');
end $$;

-- Capture through the existing monitor entry: repetition, same slot, delay, unknown source.
delete from lumen_cockpit.probe_history;
update lumen_ops.critical_incidents set sample=0 where signature='availability';
set role service_role;
do $$
declare
  base bigint := (extract(epoch from date_bin(interval '5 minutes', now(), '2000-01-01 00:00:00+00'::timestamptz)) * 1000)::bigint;
begin
  -- A sample six minutes late still lands in its own, earlier slot.
  perform public.lumen_observe_critical_incidents_v2(base - 360000 + 1000, true, 15, 3, 2, 20, 'o2switch');
  -- Replaying the exact same sample is ignored by the monitor (no second row, no change).
  perform public.lumen_observe_critical_incidents_v2(base - 360000 + 1000, false, 15, 3, 2, 20, 'o2switch');
  -- Two newer samples of the same slot keep a single row, the latest one wins.
  perform public.lumen_observe_critical_incidents_v2(base + 1000, true, 15, 3, 2, 20, 'o2switch');
  perform public.lumen_observe_critical_incidents_v2(base + 2000, false, 15, 3, 2, 20, 'o2switch');
  -- GitHub keeps its own row in the same slot.
  perform public.lumen_observe_critical_incidents_v2(base + 3000, true, 15, 3, 2, 20, 'github');
  begin
    perform public.lumen_observe_critical_incidents_v2(base + 4000, true, 15, 3, 2, 20, 'cron');
    raise exception 'unknown source accepted';
  exception when invalid_parameter_value then null;
  end;
end $$;
reset role;
do $$
declare slot timestamptz := date_bin(interval '5 minutes', now(), '2000-01-01 00:00:00+00'::timestamptz);
begin
  assert (select count(*) from lumen_cockpit.probe_history) = 3;
  assert (select ok from lumen_cockpit.probe_history where source='o2switch' and bucket=slot-interval '10 minutes');
  assert (select not ok from lumen_cockpit.probe_history where source='o2switch' and bucket=slot);
  assert (select sampled_at from lumen_cockpit.probe_history where source='o2switch' and bucket=slot)
    = slot + interval '2 seconds';
  assert (select ok from lumen_cockpit.probe_history where source='github' and bucket=slot);
end $$;
-- Older than twenty minutes: the incident row advances but no history row is recorded.
update lumen_ops.critical_incidents set sample=0 where signature='availability';
set role service_role;
select public.lumen_observe_critical_incidents_v2(((extract(epoch from now())-1500)*1000)::bigint,true,15,3,2,20,'o2switch');
reset role;
do $$begin
  assert (select count(*) from lumen_cockpit.probe_history) = 3, 'a sample older than 20 minutes was recorded';
end $$;

-- Concurrency in one slot: the primary key and the conditional upsert keep one row, newest wins
-- whatever the arrival order.
do $$
declare slot timestamptz := date_bin(interval '5 minutes', now(), '2000-01-01 00:00:00+00'::timestamptz);
begin
  insert into lumen_cockpit.probe_history as t(bucket,source,sampled_at,ok)
  values (slot,'o2switch',slot+interval '1 second',true)
  on conflict (bucket,source) do update set sampled_at=excluded.sampled_at, ok=excluded.ok
  where t.sampled_at < excluded.sampled_at;
  assert (select count(*) from lumen_cockpit.probe_history where bucket=slot and source='o2switch') = 1;
  assert (select not ok from lumen_cockpit.probe_history where bucket=slot and source='o2switch'),
    'an older concurrent sample overwrote a newer one';
end $$;

-- Sliding window, empty slots, thresholds and the GitHub supplement (fixed reference instant).
do $$
declare
  at timestamptz := date_bin(interval '5 minutes', now(), '2000-01-01 00:00:00+00'::timestamptz) + interval '2 minutes';
  slot timestamptz := date_bin(interval '5 minutes', at, '2000-01-01 00:00:00+00'::timestamptz);
  a jsonb;
begin
  delete from lumen_cockpit.probe_history;
  -- Full coverage: 288 o2switch slots, all OK, plus the edges that must stay outside.
  insert into lumen_cockpit.probe_history(bucket,source,sampled_at,ok)
  select slot - i * interval '5 minutes', 'o2switch', slot - i * interval '5 minutes' + interval '7 seconds', true
  from generate_series(1,288) i;
  insert into lumen_cockpit.probe_history values
    (slot, 'o2switch', slot + interval '1 minute', false),                            -- current slot: excluded
    (slot - interval '24 hours 5 minutes', 'o2switch', slot - interval '24 hours 4 minutes', false); -- too old
  a := lumen_cockpit.availability_at(at);
  assert (a->>'expected')::int = 288 and (a->>'samples')::int = 288 and (a->>'successful')::int = 288;
  assert (a->>'windowEnd')::timestamptz = slot and (a->>'windowStart')::timestamptz = slot - interval '24 hours';
  assert (a->>'lastWorkerAt')::timestamptz = slot + interval '1 minute';
  assert a#>>'{lastRecorded,source}' = 'o2switch' and a#>>'{lastRecorded,ok}' = 'false';
  assert (a#>>'{appoint,samples}')::int = 0;

  -- One failure: 287/288 = 99.65 % (below 99.9 %); three failures: 98.96 % (below 99 %).
  update lumen_cockpit.probe_history set ok = false where source='o2switch' and bucket = slot - interval '1 hour';
  a := lumen_cockpit.availability_at(at);
  assert (a->>'successful')::int = 287;
  update lumen_cockpit.probe_history set ok = false where source='o2switch'
    and bucket in (slot - interval '2 hours', slot - interval '3 hours');
  a := lumen_cockpit.availability_at(at);
  assert (a->>'successful')::int = 285;

  -- Empty slots: 15 missing o2switch slots leave 273 samples (under the 274 needed for 95 %).
  delete from lumen_cockpit.probe_history where source='o2switch'
    and bucket between slot - interval '10 hours' and slot - interval '10 hours' + interval '70 minutes';
  -- GitHub fills two of those gaps (one failure) and one covered slot: never mixed in the ratio.
  insert into lumen_cockpit.probe_history values
    (slot - interval '10 hours', 'github', slot - interval '10 hours' + interval '3 seconds', false),
    (slot - interval '10 hours' + interval '5 minutes', 'github', slot - interval '10 hours' + interval '5 minutes 3 seconds', true),
    (slot - interval '1 hour', 'github', slot - interval '1 hour' + interval '9 seconds', true);
  a := lumen_cockpit.availability_at(at);
  assert (a->>'samples')::int = 273 and (a->>'successful')::int = 270, a::text;
  assert (a#>>'{appoint,samples}')::int = 3 and (a#>>'{appoint,successful}')::int = 2;
  assert (a#>>'{appoint,gapSamples}')::int = 2 and (a#>>'{appoint,gapFailures}')::int = 1;
  assert (a#>>'{appoint,lastSampledAt}')::timestamptz = slot - interval '1 hour' + interval '9 seconds';

  -- Sliding: five minutes later the oldest slot leaves the window and the current one enters.
  a := lumen_cockpit.availability_at(at + interval '5 minutes');
  assert (a->>'samples')::int = 273, a::text;  -- -1 oldest slot, +1 previously current slot
  assert (a->>'successful')::int = 269;        -- the entering slot failed

  -- Silence: no o2switch sample for 30 minutes; freshness is judged on lastWorkerAt.
  a := lumen_cockpit.availability_at(at + interval '30 minutes');
  assert (a->>'lastWorkerAt')::timestamptz = slot + interval '1 minute';
  assert (a->>'samples')::int < 273;
end $$;

-- Retention and cost: seven days of both sources stay bounded; capture prunes older slots.
do $$
declare
  slot timestamptz := date_bin(interval '5 minutes', now(), '2000-01-01 00:00:00+00'::timestamptz);
  plan text;
  line text;
begin
  delete from lumen_cockpit.probe_history;
  insert into lumen_cockpit.probe_history(bucket,source,sampled_at,ok)
  select slot - i * interval '5 minutes', s, slot - i * interval '5 minutes' + interval '5 seconds', true
  from generate_series(1, 2100) i, (values ('o2switch'),('github')) v(s);
  analyze lumen_cockpit.probe_history;
  update lumen_ops.critical_incidents set sample=0 where signature='availability';
  set local role service_role;
  perform public.lumen_observe_critical_incidents_v2((extract(epoch from now())*1000)::bigint, true, 15, 3, 2, 20, 'o2switch');
  reset role;
  assert not exists(select 1 from lumen_cockpit.probe_history where bucket < slot - interval '7 days'),
    'retention kept slots older than seven days';
  assert exists(select 1 from lumen_cockpit.probe_history where bucket = slot - interval '7 days');
  assert (select count(*) from lumen_cockpit.probe_history) <= 2 * (7 * 288 + 1);
  set local enable_seqscan = off;
  plan := '';
  for line in execute 'explain (format text) select count(*) from lumen_cockpit.probe_history p
    where p.bucket >= $1 - interval ''24 hours'' and p.bucket < $1' using slot loop
    plan := plan || line || chr(10);
  end loop;
  assert plan ~ 'Index Cond: \(\(bucket >=', plan;
  assert (lumen_cockpit.availability_at(now())->>'samples')::int = 288;
end $$;

-- Rights and wrapper: the public overview carries the #1215 block; non-admin and anon refused.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000001216',false);
do $$
begin
  begin
    perform public.lumen_admin_cockpit_overview(auth.uid(),current_date-2,current_date-1);
    raise exception 'non-admin read the overview';
  exception when insufficient_privilege then null;
  end;
  begin
    perform lumen_cockpit.availability(auth.uid());
    raise exception 'non-admin read the availability';
  exception when insufficient_privilege then null;
  end;
  begin
    perform lumen_cockpit.availability('00000000-0000-0000-0000-000000001215');
    raise exception 'availability accepted another actor';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000001215',false);
do $$
declare
  today date := (now() at time zone 'Europe/Paris')::date;
  o jsonb;
begin
  o := public.lumen_admin_cockpit_overview(auth.uid(), today-1, today);
  assert (o#>>'{availability,samples}')::int = 288, o->>'availability';
  assert o#>'{availability,appoint}' ? 'gapFailures';
  assert o#>'{availability,last}' ? 'ok';
  assert o ? 'activity' and o ? 'incidents';
end $$;
reset role;
select set_config('request.jwt.claim.sub','',false);
delete from lumen_cockpit.probe_history;

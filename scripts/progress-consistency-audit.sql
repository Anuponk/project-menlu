-- #1464: do the progress, the victories, the purchases and the rankings tell the same story?
-- Read-only and rolled back; run by an operator in the SQL editor. Bounded: the accounts most
-- recently active (settings below), 15 s at most. Counts only: never an id, a nickname or an
-- e-mail. It repairs nothing; see docs/PROGRESS_CONSISTENCY_1464.md for what to do next.
--   severity 'anomaly' = should be 0; 'information' = normal situations, listed so that they
--   are not mistaken for corruption (score still on its way, unclassified run, imported time).
begin transaction read only;
set local statement_timeout='15s';
with settings as (select 30 as days, 100 as max_accounts),
active as materialized (select r.user_id from (
   select user_id,max(recorded_at) at from (
     select user_id,recorded_at from lumen_commands.canonical_receipts where recorded_at>now()-make_interval(days=>(select days from settings))
     union all select user_id,recorded_at from lumen_commands.legacy_receipts where recorded_at>now()-make_interval(days=>(select days from settings))) x
   group by user_id) r
  -- A merged guest is empty on purpose: its scores moved to the account.
  where not exists(select 1 from lumen_commands.guest_merges m where m.guest=r.user_id)
  order by r.at desc limit (select max_accounts from settings)),
saved as materialized (select s.user_id,s.payload->'canonicalQuestState' as quests,s.payload->'solved' as solved,s.payload->'shards' as shards,s.payload->'walletRevision' as revision
  from active a join lumen.profile_snapshots s using(user_id)),
receipts as materialized (
  select c.user_id,c.operation_id,c.request->>'questId' as quest,c.outcome,c.recorded_at from active a join lumen_commands.canonical_receipts c using(user_id)
  union all select l.user_id,l.operation_id,l.request->>'questId',l.outcome,l.recorded_at from active a join lumen_commands.legacy_receipts l using(user_id)),
-- A quest reset on purpose starts again: its former receipts prove nothing about today.
won as materialized (select r.user_id,r.quest,q.legacy_index,q.grid_revision,max((r.outcome->>'attempts')::bigint) as attempts,
   count(*) filter(where coalesce(r.outcome->>'firstCompletion',r.outcome->>'newlyCompleted')='true') as firsts
  from receipts r join lumen_commands.quest_rules q on q.quest_id=r.quest
  where not exists(select 1 from lumen_commands.quest_run_authority a where a.user_id=r.user_id and a.quest_id=r.quest and a.reset_info<>'{}')
  group by 1,2,3,4),
runs as materialized (select r.user_id,r.operation_id,r.quest_id,r.grid_revision,r.issued_at,r.eligible,r.result->>'status' as status,
   (c.request->'facts'->>'seconds')::integer+coalesce((r.counts->>'hint')::integer,0)*15+coalesce((r.counts->>'verify')::integer,0)*5 as score
  from active a join lumen_commands.ranking_runs r using(user_id)
  join lumen_commands.quest_rules q on q.quest_id=r.quest_id and q.grid_revision=r.grid_revision
  left join (select user_id,operation_id,request from lumen_commands.canonical_receipts union all select user_id,operation_id,request from lumen_commands.legacy_receipts) c
    on c.user_id=r.user_id and c.operation_id=r.operation_id),
-- Only the players shown in the rankings owe a published score.
members as (select a.user_id from active a join lumen_commands.ranking_members m using(user_id) join lumen.profiles p using(user_id)
  where m.participating and not p.ranking_opted_out),
best as (select r.user_id,r.quest_id,r.grid_revision,min(r.score) as score from runs r join members using(user_id) where r.status='confirmed' group by 1,2,3),
rights as (select a.user_id,e.entitlement,e.source from active a join lumen.entitlements e using(user_id) where e.expires_at is null or e.expires_at>now()),
bought as (select distinct p.user_id,s.pack_id from active a join lumen_commands.purchases p using(user_id) join lumen_commands.store_products s using(product_id)
  where p.status='paid' and s.kind='adventure'),
findings(severity,finding,user_id) as (
  select 'anomaly','loss: victory received, no saved progress at all',w.user_id from won w where not exists(select 1 from saved s where s.user_id=w.user_id)
  union all select 'anomaly','loss: victory received, quest not completed in the saved progress',w.user_id from won w join saved s using(user_id)
    where coalesce(s.quests->w.quest->>'solved','false') in ('false','0') and (w.legacy_index is null or coalesce(s.solved->>w.legacy_index::text,'0') in ('false','0'))
  union all select 'anomaly','loss: fewer attempts saved than received',w.user_id from won w join saved s using(user_id)
    where w.legacy_index is null and coalesce((s.quests->w.quest->'runPerformance'->>'attempts')::bigint,0)<w.attempts
  union all select 'anomaly','duplicate: first completion rewarded twice',w.user_id from won w where w.firsts>1
  union all select 'anomaly','divergence: stardust shown and stardust held differ',s.user_id from saved s join lumen_commands.wallet_authority w using(user_id)
    where s.shards is distinct from to_jsonb(w.balance) or s.revision is distinct from to_jsonb(w.revision)
  union all select 'anomaly','loss: adventure paid, right missing',b.user_id from bought b where not exists(select 1 from rights r where r.user_id=b.user_id and r.entitlement=b.pack_id)
  union all select 'anomaly','loss: accepted time absent from the rankings',b.user_id from best b
    where not exists(select 1 from lumen_commands.ranking_scores s where s.user_id=b.user_id and s.quest_id=b.quest_id and s.grid_revision=b.grid_revision)
  union all select 'anomaly','divergence: published time worse than an accepted one',b.user_id from best b join lumen_commands.ranking_scores s
    on s.user_id=b.user_id and s.quest_id=b.quest_id and s.grid_revision=b.grid_revision where s.score>b.score
  union all select 'anomaly','divergence: score answered, victory missing',r.user_id from runs r where r.status in ('confirmed','ineligible') and r.score is null
  union all select 'information','score on its way (victory received, ranking not answered yet)',r.user_id from runs r join members using(user_id) where r.status is null and r.score is not null and r.issued_at>now()-interval '7 days'
  -- Older than a week, nothing will come: the usual cause is a player out of the rankings at
  -- that time, whose device archived the capture (#962). The progress itself is complete.
  union all select 'information','time never published for more than 7 days (played out of the rankings)',r.user_id from runs r join members using(user_id)
    where r.status is null and r.score is not null and r.eligible and r.issued_at<=now()-interval '7 days'
  union all select 'information','run started, not finished',r.user_id from runs r where r.status is null and r.score is null
  union all select 'information','run not classified (replayed within 15 minutes, or not qualifying)',r.user_id from runs r where r.status='ineligible'
  union all select 'information','published time without a run (imported on joining, or merged from a guest)',s.user_id from members m join lumen_commands.ranking_scores s using(user_id)
    where not exists(select 1 from runs r where r.user_id=s.user_id and r.quest_id=s.quest_id and r.grid_revision=s.grid_revision and r.status='confirmed')
  union all select 'information','right without a purchase (offered, earned or whole sky)',r.user_id from rights r where not exists(select 1 from bought b where b.user_id=r.user_id and b.pack_id=r.entitlement)
  union all select 'information','victory waiting on a device (reported by the device)',o.user_id from active a join lumen_commands.outbox_health o using(user_id) where o.pending>0)
select severity,finding,count(*) as cases,count(distinct user_id) as accounts from findings group by 1,2
union all select 'scope','accounts examined',(select count(*) from active),(select count(*) from active)
order by 1,2;
rollback;

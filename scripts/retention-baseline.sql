-- #1525 · Du premier lancement au retour à J+7. LECTURE SEULE, agrégats seuls, aucune identité.
-- Contrat et limites : docs/RETENTION_1525.md. Sources : lumen_commands.guest_journey_rows et
-- guest_attempt_rows (#1504), qui suivent déjà un invité après la création de son compte et
-- marquent les comptes internes et les automates probables.
-- Coller dans l'éditeur SQL, ou : psql -X -f scripts/retention-baseline.sql
with bounds as (
 select (clock_timestamp() at time zone 'Europe/Paris')::date as today,
  (((clock_timestamp() at time zone 'Europe/Paris')::date-29)::timestamp at time zone 'Europe/Paris') as since
), everyone as materialized (select r.* from bounds b,lateral lumen_commands.guest_journey_rows(b.since) r),
kept as (select * from everyone where not internal and not suspect),
a as materialized (select r.* from bounds b,lateral lumen_commands.guest_attempt_rows(b.since) r join kept k on k.guest=r.guest),
q6_wins as (
 select guest,min(coalesce(won_at,case when cause='won_unconfirmed' and observed then last_at end)) as first_won_at
 from a where quest_id='base-q006' and cause in ('won','won_unconfirmed') group by guest
), person as (
 select k.guest,k.day0,k.active_days,k.quiet,k.last_quest,k.last_cause,b.today,
  coalesce(k.body->>'platform','inconnue') as platform,coalesce(k.body->>'entry','inconnue') as entry,
  coalesce(k.body->>'version','inconnue') as version,(k.body->>'measured')::boolean as measured,
  k.body->>'firstActionAt' is not null or exists(select 1 from a where a.guest=k.guest) as acted,
  exists(select 1 from a where a.guest=k.guest and a.quest_id='base-q001') as q1_started,
  exists(select 1 from a where a.guest=k.guest and a.quest_id='base-q001' and a.cause in ('won','won_unconfirmed')) as q1,
  exists(select 1 from a where a.guest=k.guest and a.quest_id='base-q002' and a.cause in ('won','won_unconfirmed')) as q2,
  exists(select 1 from a where a.guest=k.guest and a.quest_id='base-q006' and a.cause in ('won','won_unconfirmed')) as q6,
  q6w.first_won_at is not null as q6_dated,
  exists(select 1 from a where a.guest=k.guest and a.quest_id='base-q007'
   and (a.observed or a.registered_at is not null) and a.started_at>q6w.first_won_at) as q6_then_q7,
  coalesce(k.body->>'merged'='new',false) as account,
  coalesce(k.body->>'merged'='existing',false) as existing,
  exists(select 1 from a where a.guest=k.guest and a.kind='challenge') as challenge,
  k.day0+1<b.today as d1_due,k.day0+1=any(k.active_days) as d1,
  k.day0+7<b.today as d7_due,k.day0+7=any(k.active_days) as d7,
  exists(select 1 from unnest(k.active_days) d where d>k.day0) as later
 from kept k cross join bounds b left join q6_wins q6w on q6w.guest=k.guest
), newcomers as (
 -- Un joueur déjà avancé sur son appareil, ou qui retrouve un compte, ne débute pas.
 select * from person where not existing and (q1_started or not acted)
), groups as (
 select 'tous' as segment,'tous' as value,n.* from newcomers n
 union all select 'plateforme',platform,n.* from newcomers n
 union all select 'source',entry,n.* from newcomers n
 union all select 'semaine',to_char(date_trunc('week',day0),'YYYY-MM-DD'),n.* from newcomers n
 union all select 'version',version,n.* from newcomers n
), totals as (
 select segment,value,count(*) as profils,count(*) filter(where measured) as mesures,
  count(*) filter(where q1_started) as q1_commencee,count(*) filter(where q1) as q1_gagnee,count(*) filter(where q2) as q2_gagnee,
  count(*) filter(where q6) as q6_gagnee,count(*) filter(where q6_dated) as q6_victoire_datee,
  count(*) filter(where q6_then_q7) as q6_puis_q7,
  count(*) filter(where account) as compte,count(*) filter(where challenge) as defi,
  count(*) filter(where d1_due) as j1_echu,count(*) filter(where d1_due and d1) as j1_revenu,
  count(*) filter(where d7_due) as j7_echu,count(*) filter(where d7_due and d7) as j7_revenu,
  count(*) filter(where d7_due and later) as revenu_un_jour
 from groups group by 1,2
)
select jsonb_pretty(jsonb_build_object(
 'lu_le',clock_timestamp(),'depuis',(select since from bounds),
 'ecartes',(select jsonb_build_object('internes',count(*) filter(where internal),'automates_probables',count(*) filter(where suspect and not internal)) from everyone),
 'pas_debutants',(select count(*) from person where existing or (acted and not q1_started)),
 'mesure_depuis',(select min(received_at) from lumen_commands.guest_journeys),
 -- Sous dix profils, un segment n'est pas montré : ni conclusion, ni personne reconnaissable.
 'segments',(select jsonb_agg(to_jsonb(t) order by t.segment='tous' desc,t.segment,t.profils desc) from totals t where t.segment='tous' or t.profils>=10),
 'segments_trop_petits',(select count(*) from totals where segment<>'tous' and profils<10),
 -- Dernier point connu des profils silencieux depuis 24 h : une cause observée, ou « unknown ».
 'arrets',(select jsonb_agg(to_jsonb(s) order by s.profils desc) from (
   select case when last_quest in ('base-q001','base-q002','base-q003','base-q004','base-q005','base-q006','base-q007') then last_quest
     when last_quest is null then 'aucune tentative' else 'plus loin' end as quete,last_cause as cause,count(*) as profils
   from newcomers where quiet group by 1,2) s)
)) as bilan;

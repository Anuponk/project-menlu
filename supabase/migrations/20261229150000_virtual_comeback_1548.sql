-- #1548 · Un compagnon virtuel propose un duel à un joueur inactif, s'il l'a accepté.
--
-- Livré FERMÉ. Deux interrupteurs doivent être ouverts pour qu'un message parte :
--   · `social_push` (#1035), ou l'accès privé `social_push_preview` d'un compte nommé ;
--   · `virtual_comeback` (ici), ou l'accès privé `virtual_comeback_preview`.
-- Cette migration n'accorde ces accès à personne.
--
-- Le service réutilise l'accord par catégorie, les appareils, la réservation et l'envoi
-- de #1035 (lot 2), et le duel d'entraînement de #1547. Rien n'est écrit chez les autres
-- joueurs, ni dans les classements.
-- Arrêt : update lumen_commands.feature_flags set enabled=false where name='virtual_comeback';
begin;
set local lock_timeout='5s';

insert into lumen_commands.feature_flags(name,enabled) values('virtual_comeback',false) on conflict(name) do nothing;

create or replace function lumen_commands.virtual_comeback_available(p_user uuid)
returns boolean language sql stable set search_path='' as $$
 select p_user is not null and lumen_commands.social_push_available(p_user) and (
  exists(select 1 from lumen_commands.feature_flags f where f.name='virtual_comeback' and f.enabled)
  or exists(select 1 from lumen.internal_capabilities c where c.user_id=p_user and c.capability='virtual_comeback_preview'
   and (c.expires_at is null or c.expires_at>statement_timestamp())))
$$;

-- Le joueur est revenu dans Lumen, vu par la page visible elle-même (jamais par la
-- réception d'un message). Écrit seulement pour un compte qui a donné l'accord.
create table if not exists lumen_commands.virtual_comeback_seen(
 user_id uuid primary key references auth.users(id) on delete cascade,
 seen_at timestamptz not null
);
-- Une ligne par invitation. `duel_id` est le duel #1547 préparé ; volontairement sans clé
-- étrangère : le contrôle d'effacement refuse toute clé vers une table de joueur.
create table if not exists lumen_commands.virtual_comeback_invitations(
 duel_id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 step smallint not null check(step in (2,5,10,20)),
 inactive_since timestamptz not null,
 created_at timestamptz not null,
 expires_at timestamptz not null,
 quest_id text not null,
 sent_at timestamptz,
 opened_at timestamptz,
 returned_at timestamptz,
 cancelled boolean not null default false,
 unique(user_id,inactive_since,step)
);
create index if not exists virtual_comeback_recent on lumen_commands.virtual_comeback_invitations(user_id,created_at desc);
-- Seulement un nombre de désactivations par jour : aucun compte.
create table if not exists lumen_commands.virtual_comeback_disabled(day date primary key,accounts integer not null);
alter table lumen_commands.virtual_comeback_seen enable row level security;
alter table lumen_commands.virtual_comeback_invitations enable row level security;
alter table lumen_commands.virtual_comeback_disabled enable row level security;
revoke all on lumen_commands.virtual_comeback_seen,lumen_commands.virtual_comeback_invitations,lumen_commands.virtual_comeback_disabled
 from public,anon,authenticated,service_role;

-- La nouvelle catégorie, dans les deux listes fermées de #1035.
alter table lumen_commands.push_social_consents drop constraint if exists push_social_consents_category_check;
alter table lumen_commands.push_social_consents add constraint push_social_consents_category_check
 check (category in ('friend_challenge','duel_result','daily_result','weekly_recap','virtual_challenge'));
alter table lumen_commands.push_social_result_dispatches drop constraint if exists push_social_result_dispatches_category_check;
alter table lumen_commands.push_social_result_dispatches add constraint push_social_result_dispatches_category_check
 check (category in ('duel_result','daily_result','weekly_recap','virtual_challenge'));

-- L'accord : deux listes d'une ligne sont retouchées en place, le reste du corps ne bouge pas.
do $patch$
declare
 f constant regprocedure:='lumen_commands.social_push_v1(uuid,text,text,uuid,boolean,jsonb,text,text)'::regprocedure;
 d text:=pg_get_functiondef(f);
 a constant text:='array[''friend_challenge'',''duel_result'',''daily_result'',''weekly_recap''];';
 b constant text:='p_category not in (''friend_challenge'',''duel_result'',''daily_result'',''weekly_recap'')';
begin
 if position('virtual_challenge' in d)=0 then
  if (length(d)-length(replace(d,a,'')))/length(a)<>1 or (length(d)-length(replace(d,b,'')))/length(b)<>1 then
   raise exception 'virtual comeback: unexpected social_push_v1 definition';
  end if;
  d:=replace(d,a,'array[''friend_challenge'',''duel_result'',''daily_result'',''weekly_recap'']||case when lumen_commands.virtual_comeback_available(auth.uid()) then array[''virtual_challenge''] else array[]::text[] end;');
  execute replace(d,b,'p_category not in (''friend_challenge'',''duel_result'',''daily_result'',''weekly_recap'',''virtual_challenge'')');
 end if;
end $patch$;

-- Dernière activité réelle, tous appareils confondus : parties, défis, duels, retour
-- visible dans Lumen, et l'accord lui-même. Ni tâche de fond, ni message reçu.
create or replace function lumen_commands.virtual_comeback_activity(p_user uuid)
returns timestamptz language sql stable set search_path='' as $$
 select greatest(
  (select c.consented_at from lumen_commands.push_social_consents c where c.user_id=p_user and c.category='virtual_challenge'),
  (select s.seen_at from lumen_commands.virtual_comeback_seen s where s.user_id=p_user),
  (select max(r.issued_at) from lumen_commands.ranking_runs r where r.user_id=p_user),
  (select max(greatest(d.started_at,d.finished_at)) from lumen_commands.daily_runs d where d.user_id=p_user),
  (select max(greatest(x.started_at,x.completed_at)) from lumen.social_challenge_participations x where x.participant_key='u:'||p_user::text),
  (select max(greatest(v.started_at,v.finished_at)) from lumen.virtual_duels v where v.user_id=p_user))
$$;

-- Un défi humain attend déjà ce joueur : il passe avant.
create or replace function lumen_commands.virtual_comeback_human_waiting(p_user uuid,p_now timestamptz)
returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from lumen.social_challenge_invites i where i.recipient_user_id=p_user and i.created_at>p_now-interval '7 days'
  and not exists(select 1 from lumen.social_challenge_participations x where x.challenge_id=i.challenge_id and x.participant_key='u:'||p_user::text))
$$;

-- La grille et le compagnon. Toujours une quête déjà réussie et classée par ce joueur :
-- elle est accessible, et son propre temps dit quel compagnon est à sa portée.
--   J+2 une grille facile · J+5 sa dernière constellation · J+10 la quête où il a le plus
--   à gagner · J+20 celle où il est le meilleur. Le temps du compagnon n'est pas modifié.
create or replace function lumen_commands.virtual_comeback_target(p_user uuid,p_step integer,p_since timestamptz)
returns table(quest_id text,grid_revision integer,companion smallint,seconds integer)
language sql stable set search_path='' as $$
 with last_place as (
  select g.constellation_id from lumen_commands.ranking_runs r join lumen_commands.ranking_groups g on g.quest_id=r.quest_id
  where r.user_id=p_user order by r.issued_at desc limit 1
 ), mine as (
  select s.quest_id,s.grid_revision,s.score,q.ranking_reference_seconds as reference,s.score::numeric/q.ranking_reference_seconds as pace,
   coalesce(g.constellation_id=(select l.constellation_id from last_place l),false) as here
  from lumen_commands.ranking_scores s
  join lumen_commands.quest_rules q on q.quest_id=s.quest_id and q.grid_revision=s.grid_revision
  left join lumen_commands.ranking_groups g on g.quest_id=s.quest_id
  where s.user_id=p_user and s.score>0
   -- Jamais deux fois la même grille pendant une absence.
   and not exists(select 1 from lumen_commands.virtual_comeback_invitations i where i.user_id=p_user and i.inactive_since=p_since and i.quest_id=s.quest_id)
 ), ordered as (
  select m.*,row_number() over(order by
    case when p_step=5 and m.here then 0 else 1 end,
    case p_step when 2 then m.reference when 10 then -m.pace else m.pace end,m.quest_id) as n
  from mine m
 )
 select o.quest_id,o.grid_revision,t.level,t.score
 from ordered o
 left join lumen_commands.companion_calibration c on c.quest_id=o.quest_id and c.grid_revision=o.grid_revision
 cross join lateral lumen_commands.companion_quest_times(o.quest_id,coalesce(c.reference_seconds,o.reference)) t
 -- À sa portée : de 1,1 à 2 fois son meilleur score.
 where o.n<=40 and t.score between ceil(o.score*1.1) and o.score*2
 order by o.n,t.score,t.level limit 1
$$;

-- Prépare les invitations dues à cet instant. Une par compte, quel que soit le nombre
-- d'appareils ; rien de rattrapé : un créneau manqué est perdu.
create or replace function lumen_commands.prepare_virtual_comeback(p_now timestamptz)
returns integer language plpgsql set search_path='' as $$
declare r record; since timestamptz; due integer; target record; duel uuid; n integer:=0;
begin
 for r in
  select c.user_id from lumen_commands.push_social_consents c
  where c.category='virtual_challenge' and c.consented_at<=p_now-interval '2 days'
   and lumen_commands.virtual_comeback_available(c.user_id)
   and exists(select 1 from lumen_commands.social_push_ready_devices(p_now,'virtual_challenge',c.user_id) d)
  order by c.user_id
 loop
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('lumen_social_push:'||r.user_id::text,0));
  since:=lumen_commands.virtual_comeback_activity(r.user_id);
  -- Un créneau reste ouvert deux jours : assez pour laisser passer une nuit.
  select max(s) into due from unnest(array[2,5,10,20]) s
   where p_now>=since+s*interval '24 hours' and p_now<since+(s+2)*interval '24 hours';
  if due is null then continue; end if;
  if exists(select 1 from lumen_commands.virtual_comeback_invitations i where i.user_id=r.user_id
     and (i.created_at>p_now-interval '72 hours' or (i.inactive_since=since and i.step>=due)))
   or lumen_commands.virtual_comeback_human_waiting(r.user_id,p_now)
   or lumen_commands.virtual_comeback_busy(r.user_id,p_now) then continue; end if;
  select * into target from lumen_commands.virtual_comeback_target(r.user_id,due,since);
  if target.quest_id is null then continue; end if;
  insert into lumen.virtual_duels(user_id,companion,quest_id,grid_revision,target_seconds,created_at)
   values(r.user_id,target.companion,target.quest_id,target.grid_revision,target.seconds,p_now) returning id into duel;
  insert into lumen_commands.virtual_comeback_invitations(duel_id,user_id,step,inactive_since,created_at,expires_at,quest_id)
   values(duel,r.user_id,due,since,p_now,p_now+interval '3 hours',target.quest_id);
  n:=n+1;
 end loop;
 -- Un duel d'invitation jamais ouvert disparaît après 30 jours ; la mesure, après 120.
 delete from lumen.virtual_duels v using lumen_commands.virtual_comeback_invitations i
  where v.id=i.duel_id and v.status='ready' and i.created_at<p_now-interval '30 days';
 delete from lumen_commands.virtual_comeback_invitations i where i.created_at<p_now-interval '120 days';
 return n;
end $$;

-- Pas deux messages le même moment : un autre message social dans les 3 heures, ou le
-- rappel du Défi du jour (18 h) encore à venir ou juste passé.
create or replace function lumen_commands.virtual_comeback_busy(p_user uuid,p_now timestamptz)
returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from lumen_commands.push_social_result_dispatches x where x.user_id=p_user and x.category<>'virtual_challenge'
   and x.state in ('reserved','dispatching','sent','ambiguous') and x.reserved_at>p_now-interval '3 hours')
  or exists(select 1 from lumen_commands.push_friend_challenge_dispatches x where x.user_id=p_user
   and x.state in ('reserved','dispatching','sent','ambiguous') and x.reserved_at>p_now-interval '3 hours')
  or exists(select 1 from lumen_commands.push_preferences p join lumen_commands.push_devices d on d.user_id=p.user_id
   where p.user_id=p_user and p.daily_consented_at is not null and (p_now at time zone d.timezone)::time>=time '15:00')
$$;

-- Ce qui peut partir, relu à la réservation PUIS juste avant l'envoi : retour du joueur,
-- accord, heure, défi humain. Un seul appareil, le dernier utilisé.
create or replace function lumen_commands.eligible_virtual_comeback(p_now timestamptz,p_user_id uuid default null,p_device_id uuid default null)
returns table(category text,event_key text,event_at timestamptz,detail jsonb,user_id uuid,device_id uuid,device_updated_at timestamptz,
 consented_at timestamptz,end_at timestamptz,endpoint_fingerprint text,subscription_fingerprint text,
 endpoint text,p256dh text,auth_secret text,locale text,vapid_public_key text)
language sql stable set search_path='' as $$
 select 'virtual_challenge',i.duel_id::text,i.created_at,
  jsonb_build_object('duelId',i.duel_id,'companion',lumen_commands.companion_name(c.nickname),'seconds',v.target_seconds),
  r.user_id,r.device_id,r.device_updated_at,r.consented_at,least(i.expires_at,r.evening_at),
  r.endpoint_fingerprint,r.subscription_fingerprint,r.endpoint,r.p256dh,r.auth_secret,r.locale,r.vapid_public_key
 from lumen_commands.social_push_ready_devices(p_now,'virtual_challenge',p_user_id,p_device_id) r
 join lumen_commands.virtual_comeback_invitations i on i.user_id=r.user_id and not i.cancelled and i.opened_at is null
  and i.created_at<=p_now and i.expires_at>p_now
 join lumen.virtual_duels v on v.id=i.duel_id and v.status='ready'
 join lumen_commands.companions c on c.level=v.companion
 where lumen_commands.virtual_comeback_available(r.user_id)
  and r.consented_at<=i.inactive_since
  and lumen_commands.virtual_comeback_activity(r.user_id)=i.inactive_since
  and not lumen_commands.virtual_comeback_human_waiting(r.user_id,p_now)
  and not lumen_commands.virtual_comeback_busy(r.user_id,p_now)
  and r.device_id=(select d.device_id from lumen_commands.push_social_devices d where d.user_id=r.user_id order by d.updated_at desc,d.device_id limit 1)
  and not exists(select 1 from lumen_commands.push_social_result_dispatches x where x.category='virtual_challenge'
   and x.event_key=i.duel_id::text and x.user_id=r.user_id and x.device_id<>r.device_id)
$$;

-- Le moteur de #1035 garde ses fonctions : elles sont renommées telles quelles, et une
-- nouvelle du même nom y ajoute les compagnons.
do $wrap$ begin
 if to_regprocedure('lumen_commands.eligible_social_result_push_1035(timestamptz,uuid,uuid)') is null then
  alter function lumen_commands.eligible_social_result_push(timestamptz,uuid,uuid) rename to eligible_social_result_push_1035;
 end if;
 if to_regprocedure('lumen_commands.prepare_social_result_push_1035()') is null then
  alter function lumen_commands.prepare_social_result_push() rename to prepare_social_result_push_1035;
 end if;
end $wrap$;
create or replace function lumen_commands.eligible_social_result_push(p_now timestamptz,p_user_id uuid default null,p_device_id uuid default null)
returns table(category text,event_key text,event_at timestamptz,detail jsonb,user_id uuid,device_id uuid,device_updated_at timestamptz,
 consented_at timestamptz,end_at timestamptz,endpoint_fingerprint text,subscription_fingerprint text,
 endpoint text,p256dh text,auth_secret text,locale text,vapid_public_key text)
language sql stable set search_path='' as $$
 select * from lumen_commands.eligible_social_result_push_1035(p_now,p_user_id,p_device_id)
 union all
 select * from lumen_commands.eligible_virtual_comeback(p_now,p_user_id,p_device_id)
$$;
create or replace function lumen_commands.prepare_social_result_push()
returns void language plpgsql set search_path='' as $$
begin
 perform lumen_commands.prepare_social_result_push_1035();
 -- Aucun accord : une lecture d'index, rien d'autre.
 if exists(select 1 from lumen_commands.push_social_consents c where c.category='virtual_challenge') then
  perform lumen_commands.prepare_virtual_comeback(statement_timestamp());
 end if;
end $$;

-- Appelée par la page visible, au plus toutes les 30 minutes, et seulement si cet appareil
-- a l'accord. `p_duel` : le duel ouvert depuis le message.
create or replace function public.lumen_virtual_comeback_seen(p_duel uuid default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid:=lumen.social_caller();
begin
 if not exists(select 1 from lumen_commands.push_social_consents c where c.user_id=me and c.category='virtual_challenge')
  and not exists(select 1 from lumen_commands.virtual_comeback_invitations i where i.user_id=me and i.duel_id=p_duel) then return false; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('lumen_social_push:'||me::text,0));
 insert into lumen_commands.virtual_comeback_seen(user_id,seen_at) values(me,clock_timestamp())
  on conflict(user_id) do update set seen_at=excluded.seen_at;
 update lumen_commands.virtual_comeback_invitations i set opened_at=clock_timestamp() where i.user_id=me and i.duel_id=p_duel and i.opened_at is null;
 update lumen_commands.virtual_comeback_invitations i set returned_at=clock_timestamp()
  where i.user_id=me and i.sent_at is not null and i.returned_at is null and i.sent_at>clock_timestamp()-interval '48 hours';
 -- Encore à envoyer : annulée, avec son duel. Déjà partie : le duel reste jouable.
 with stale as (
  update lumen_commands.virtual_comeback_invitations i set cancelled=true
  where i.user_id=me and not i.cancelled and i.duel_id is distinct from p_duel and not exists(
   select 1 from lumen_commands.push_social_result_dispatches x where x.category='virtual_challenge' and x.event_key=i.duel_id::text
    and x.user_id=me and x.state in ('dispatching','sent','ambiguous'))
   and i.expires_at>clock_timestamp()
  returning i.duel_id)
 delete from lumen.virtual_duels v using stale s where v.id=s.duel_id and v.status='ready';
 return true;
end $$;

create or replace function lumen_commands.virtual_comeback_count_disabled() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if old.category='virtual_challenge' then
  insert into lumen_commands.virtual_comeback_disabled values(lumen_commands.daily_today(),1)
   on conflict(day) do update set accounts=lumen_commands.virtual_comeback_disabled.accounts+1;
 end if;
 return old;
end $$;
drop trigger if exists virtual_comeback_count_disabled on lumen_commands.push_social_consents;
create trigger virtual_comeback_count_disabled after delete on lumen_commands.push_social_consents
 for each row execute function lumen_commands.virtual_comeback_count_disabled();

-- Le fournisseur a accepté le message. Accepté ne veut pas dire reçu.
create or replace function lumen_commands.virtual_comeback_mark_sent() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 update lumen_commands.virtual_comeback_invitations i set sent_at=coalesce(i.sent_at,new.reserved_at) where i.duel_id::text=new.event_key and i.user_id=new.user_id;
 return new;
end $$;
drop trigger if exists virtual_comeback_mark_sent on lumen_commands.push_social_result_dispatches;
create trigger virtual_comeback_mark_sent after update of state on lumen_commands.push_social_result_dispatches
 for each row when (new.category='virtual_challenge' and new.state='sent') execute function lumen_commands.virtual_comeback_mark_sent();

-- Mesure agrégée (exploitant). « returned » : un retour visible dans les 48 h, sans dire que le
-- message en est la cause.
create or replace function lumen_commands.virtual_comeback_report(p_days integer default 30)
returns table(step smallint,prepared bigint,sent bigint,opened bigint,started bigint,completed bigint,returned bigint,disabled bigint)
language sql stable set search_path='' as $$
 select i.step,count(*),
  count(i.sent_at),
  count(i.opened_at),count(v.started_at),count(*) filter(where v.status='completed'),
  count(i.returned_at),
  (select coalesce(sum(d.accounts),0) from lumen_commands.virtual_comeback_disabled d where d.day>lumen_commands.daily_today()-p_days)
 from lumen_commands.virtual_comeback_invitations i left join lumen.virtual_duels v on v.id=i.duel_id
 where i.created_at>now()-p_days*interval '1 day' group by i.step order by i.step
$$;

revoke all on function lumen_commands.virtual_comeback_available(uuid),lumen_commands.virtual_comeback_activity(uuid),
 lumen_commands.virtual_comeback_human_waiting(uuid,timestamptz),lumen_commands.virtual_comeback_target(uuid,integer,timestamptz),
 lumen_commands.prepare_virtual_comeback(timestamptz),lumen_commands.virtual_comeback_busy(uuid,timestamptz),
 lumen_commands.eligible_virtual_comeback(timestamptz,uuid,uuid),lumen_commands.eligible_social_result_push(timestamptz,uuid,uuid),
 lumen_commands.eligible_social_result_push_1035(timestamptz,uuid,uuid),lumen_commands.prepare_social_result_push(),
 lumen_commands.prepare_social_result_push_1035(),lumen_commands.virtual_comeback_count_disabled(),lumen_commands.virtual_comeback_mark_sent(),
 lumen_commands.virtual_comeback_report(integer),public.lumen_virtual_comeback_seen(uuid) from public,anon,authenticated,service_role;
grant execute on function public.lumen_virtual_comeback_seen(uuid) to authenticated;

-- Effacement et export : les deux tables d'un joueur le suivent.
do $$ begin
 if to_regprocedure('lumen_privacy.policy_before_comeback_1548()') is null then
  alter function lumen_privacy.policy() rename to policy_before_comeback_1548;
 end if;
end $$;
create or replace function lumen_privacy.policy()
returns table(ns text,rel text,uid_col text,actor_col text,key_col text,action text)
language sql stable security definer set search_path='' as $$
 select * from lumen_privacy.policy_before_comeback_1548()
 union all values
  ('lumen_commands','virtual_comeback_seen','user_id',null::text,null::text,'delete'),
  ('lumen_commands','virtual_comeback_invitations','user_id',null,null,'delete'),
  ('lumen_commands','virtual_comeback_disabled',null,null,null,'retain-rule')
$$;
revoke all on function lumen_privacy.policy(),lumen_privacy.policy_before_comeback_1548() from public,anon,authenticated,service_role;
select lumen_privacy.install_guards();

notify pgrst,'reload schema';
commit;

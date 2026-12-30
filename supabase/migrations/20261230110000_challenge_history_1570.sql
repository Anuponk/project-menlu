-- #1570 · « Mes défis » : l'historique du joueur qui relève un défi, et les 50 défis
-- envoyés choisis par dernière activité.
--
-- Constat (production, lecture seule, 30/12/2026) : le duel du 30/12 est enregistré
-- (participation terminée d'un compte, sur un défi partagé par lien, sans invitation
-- ciblée). Aucune lecture ne le rendait au joueur qui l'a relevé : la liste des défis ne
-- lit que ceux que l'on a créés, et la boîte de réception (#35) que les invitations
-- ciblées. Six participations de comptes sur quinze étaient dans ce cas.
--
-- Ajout seul, sans table ni écriture : une lecture de mes propres participations (50
-- dernières, par date de résultat), avec la visibilité de lumen_get_social_challenge
-- (référence de l'émetteur seulement une fois ma tentative terminée). La liste des
-- défis envoyés garde ses colonnes et sa limite ; seul l'ordre de sélection change : un
-- ancien défi qui reçoit un nouveau résultat reste parmi les 50 rendus.
-- Un client sans cette migration garde l'affichage précédent (repli PGRST202).
begin;

create index if not exists social_participation_key_idx
 on lumen.social_challenge_participations(participant_key,started_at desc);

create or replace function public.lumen_list_played_challenges_v1(p_anonymous_id text default null,p_display_name text default null)
returns jsonb language sql stable security definer set search_path='' as $$
 with me as (
  select case when auth.uid() is not null then 'u:'||auth.uid()::text
   when nullif(btrim(coalesce(p_anonymous_id,'')),'') is not null then 'a:'||p_anonymous_id end k
 ), mine as (
  select c.*,p.status pstatus,p.participant_user_id,p.participant_display_name,p.previously_played,p.started_at,p.completed_at,
   p.duration_seconds,p.autonomy,p.speed,p.mastery,p.assistance_used,p.board_mismatch,
   p.status in ('completed','abandoned') closed
  from me join lumen.social_challenge_participations p on p.participant_key=me.k
  join lumen.social_challenges c on c.id=p.challenge_id
  where not ((auth.uid() is not null and c.sender_user_id is not distinct from auth.uid())
   or (c.sender_anonymous_id is not null and c.sender_anonymous_id=p_anonymous_id))
  order by coalesce(p.completed_at,p.started_at) desc limit 50
 )
 select coalesce(jsonb_agg(jsonb_build_object('challenge_id',m.id,'puzzle_id',m.puzzle_id,
   'stable_quest_id',coalesce(m.stable_quest_id,q.quest_id),'grid_revision',m.grid_revision,'source_first_play',m.source_first_play,
   'sender_display_name',lumen.public_nickname(m.sender_user_id,m.sender_display_name),'created_at',m.created_at,
   'participant_status',m.pstatus,'participant_display_name',lumen.public_nickname(m.participant_user_id,m.participant_display_name),
   'previously_played',m.previously_played,'participant_started_at',m.started_at,'participant_completed_at',m.completed_at,
   'participant_duration_seconds',m.duration_seconds,'participant_autonomy',m.autonomy,'participant_speed',m.speed,
   'participant_mastery',m.mastery,'participant_assistance_used',m.assistance_used,'participant_board_mismatch',coalesce(m.board_mismatch,false),
   'source_duration_seconds',case when m.closed then m.source_duration_seconds end,
   'source_autonomy',case when m.closed then m.source_autonomy end,
   'source_speed',case when m.closed then m.source_speed end,
   'source_mastery',case when m.closed then m.source_mastery end,
   'source_assistance_used',case when m.closed then m.source_assistance_used end,
   'invited',exists(select 1 from lumen.social_challenge_invites i where auth.uid() is not null and i.challenge_id=m.id and i.recipient_user_id=auth.uid()))
  order by coalesce(m.completed_at,m.started_at) desc),'[]'::jsonb)
 from mine m left join lumen_commands.quest_rules q on q.legacy_index=m.puzzle_id-1;
$$;

-- Same columns, same limit, same visibility as #927; the 50 kept are the most recently active.
create or replace function public.lumen_list_social_challenges(p_anonymous_id text default null,p_display_name text default null)
returns table(challenge_id uuid,puzzle_id integer,created_at timestamptz,source_duration_seconds integer,source_autonomy boolean,source_speed boolean,
 source_mastery boolean,participant_count bigint,unread_count bigint,participants jsonb)
language sql security definer set search_path=public,lumen,auth as $$
 select c.id,c.puzzle_id,c.created_at,c.source_duration_seconds,c.source_autonomy,c.source_speed,c.source_mastery,
   count(p.id),count(p.id) filter(where p.completed_at is not null and p.sender_read_at is null),
   coalesce(jsonb_agg(jsonb_build_object('name',lumen.public_nickname(p.participant_user_id,p.participant_display_name),'status',p.status,
     'duration_seconds',p.duration_seconds,'autonomy',p.autonomy,'speed',p.speed,'mastery',p.mastery,'previously_played',p.previously_played,
     'completed_at',p.completed_at) order by p.completed_at desc) filter(where p.id is not null),'[]'::jsonb)
 from lumen.social_challenges c
 left join lumen.social_challenge_participations p on p.challenge_id=c.id
 where (auth.uid() is not null and c.sender_user_id=auth.uid()) or c.sender_anonymous_id=coalesce(p_anonymous_id,'')
 group by c.id order by greatest(c.created_at,max(p.started_at),max(p.completed_at)) desc limit 50
$$;

revoke all on function public.lumen_list_played_challenges_v1(text,text),public.lumen_list_social_challenges(text,text) from public;
grant execute on function public.lumen_list_played_challenges_v1(text,text),public.lumen_list_social_challenges(text,text) to anon,authenticated;

notify pgrst,'reload schema';
commit;

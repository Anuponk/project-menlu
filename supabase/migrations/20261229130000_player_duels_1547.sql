-- #1547 · Défier depuis un bilan ou un classement, et affronter un compagnon virtuel.
--
-- Rien n'est remplacé : défis, amis et notifications gardent leurs fonctions. Ajouts :
--   · une fiche de joueur, avec une référence opaque pour agir sans se fier au pseudo ;
--   · un défi créé à partir du meilleur temps CLASSÉ, relu par le serveur ;
--   · un réglage « défis hors de mes amis » et un blocage ;
--   · des duels d'entraînement contre un compagnon (#1545), à part de tout le reste.
begin;
set local lock_timeout='5s';

-- Référence opaque d'un joueur : elle suit la personne si le pseudo change de main.
create table if not exists lumen.player_refs(
 user_id uuid primary key references auth.users(id) on delete cascade,
 ref uuid not null unique default gen_random_uuid()
);
-- Absence de ligne : les défis de joueurs hors de la liste d'amis sont acceptés.
create table if not exists lumen.challenge_preferences(
 user_id uuid primary key references auth.users(id) on delete cascade,
 open_to_all boolean not null,
 updated_at timestamptz not null default now()
);
create table if not exists lumen.player_blocks(
 user_id uuid not null references auth.users(id) on delete cascade,
 blocked_user_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 primary key(user_id,blocked_user_id),
 check(user_id<>blocked_user_id)
);
create index if not exists player_blocks_target on lumen.player_blocks(blocked_user_id);
create table if not exists lumen.virtual_duels(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 companion smallint not null references lumen_commands.companions(level),
 quest_id text not null,
 grid_revision integer not null,
 target_seconds integer not null check(target_seconds>0),
 status text not null default 'ready' check(status in ('ready','started','completed','abandoned')),
 created_at timestamptz not null default now(),
 started_at timestamptz,
 finished_at timestamptz,
 duration_seconds integer check(duration_seconds between 0 and 86400),
 autonomy boolean,speed boolean,mastery boolean,assistance_used boolean,
 check((status in ('completed','abandoned'))=(finished_at is not null))
);
create index if not exists virtual_duels_history on lumen.virtual_duels(user_id,created_at desc);
alter table lumen.player_refs enable row level security;
alter table lumen.challenge_preferences enable row level security;
alter table lumen.player_blocks enable row level security;
alter table lumen.virtual_duels enable row level security;
revoke all on lumen.player_refs,lumen.challenge_preferences,lumen.player_blocks,lumen.virtual_duels from public,anon,authenticated;

create or replace function lumen.player_blocked(p_a uuid,p_b uuid) returns boolean
language sql stable set search_path='' as $$
 select exists(select 1 from lumen.player_blocks b where (b.user_id=p_a and b.blocked_user_id=p_b) or (b.user_id=p_b and b.blocked_user_id=p_a))
$$;

-- Le meilleur essai classé de l'appelant sur cette grille et cette révision exactes :
-- écrit par le serveur après une victoire qualifiante, jamais un record local.
create or replace function lumen.challenge_best(p_user uuid,p_quest_id text,p_grid_revision integer)
returns lumen_commands.ranking_scores language sql stable set search_path='' as $$
 select s from lumen_commands.ranking_scores s join lumen_commands.quest_rules q on q.quest_id=s.quest_id and q.grid_revision=s.grid_revision
 where s.user_id=p_user and s.quest_id=p_quest_id and s.grid_revision=coalesce(p_grid_revision,0)
$$;

-- Le défi figé sur ce temps. Le même temps sur la même grille redonne le même défi.
create or replace function lumen.challenge_from_best(p_user uuid,p_quest_id text,p_grid_revision integer)
returns uuid language plpgsql set search_path='' as $$
declare best lumen_commands.ranking_scores; found uuid; legacy integer;
begin
 best:=lumen.challenge_best(p_user,p_quest_id,p_grid_revision);
 if best.user_id is null then raise exception 'no_ranked_time'; end if;
 perform pg_advisory_xact_lock(hashtextextended('lumen-duel:'||p_user::text,0));
 select q.legacy_index into legacy from lumen_commands.quest_rules q where q.quest_id=p_quest_id;
 select c.id into found from lumen.social_challenges c where c.sender_user_id=p_user and c.stable_quest_id=p_quest_id
  and c.grid_revision=best.grid_revision and c.source_duration_seconds=best.seconds and c.source_assistance_used=(best.penalty>0)
  order by c.created_at desc limit 1;
 if found is not null then return found; end if;
 if (select count(*) from lumen.social_challenges c where c.sender_user_id=p_user and c.created_at>now()-interval '1 day')>=60 then raise exception 'rate_limited'; end if;
 insert into lumen.social_challenges(puzzle_id,stable_quest_id,grid_revision,sender_user_id,sender_display_name,
  source_duration_seconds,source_autonomy,source_speed,source_mastery,source_assistance_used,source_first_play)
 select legacy+1,p_quest_id,best.grid_revision,p_user,btrim(p.nickname),best.seconds,best.penalty=0,false,false,best.penalty>0,false
 from lumen.profiles p where p.user_id=p_user returning id into found;
 return found;
end $$;

-- Pourquoi un défi direct est possible ou non, vu de l'appelant. Le blocage ne se
-- distingue pas d'un joueur qui n'accepte pas de défis.
create or replace function lumen.duel_state(p_me uuid,p_target uuid) returns text
language sql stable set search_path='' as $$
 select case when p_target is null then 'unavailable' when p_target=p_me then 'self'
  when lumen.player_blocked(p_me,p_target) then 'closed'
  when exists(select 1 from lumen.social_friend_edges e where e.user_id=p_me and e.friend_user_id=p_target and e.state='friends') then 'open'
  when coalesce((select c.open_to_all from lumen.challenge_preferences c where c.user_id=p_target),true) then 'open'
  else 'friends_only' end
$$;

create or replace function lumen.duel_player_card(p_me uuid,p_target uuid,p_quest_id text,p_grid_revision integer)
returns jsonb language plpgsql set search_path='' as $$
declare r uuid; best lumen_commands.ranking_scores;
begin
 insert into lumen.player_refs(user_id) values(p_target) on conflict do nothing;
 select x.ref into r from lumen.player_refs x where x.user_id=p_target;
 if p_quest_id is not null then best:=lumen.challenge_best(p_me,p_quest_id,p_grid_revision); end if;
 return jsonb_build_object('ref',r,
  'nickname',(select btrim(p.nickname) from lumen.profiles p where p.user_id=p_target),
  'friend',coalesce((select case when e.state='declined' then 'none' else e.state end from lumen.social_friend_edges e where e.user_id=p_me and e.friend_user_id=p_target),'none'),
  'duel',lumen.duel_state(p_me,p_target),
  'blocked',exists(select 1 from lumen.player_blocks b where b.user_id=p_me and b.blocked_user_id=p_target),
  'seconds',best.seconds,'assisted',coalesce(best.penalty>0,false));
end $$;

create or replace function lumen.account_player(p_user uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from auth.users a join lumen.profiles p on p.user_id=a.id where a.id=p_user and p.nickname_ready and not coalesce(a.is_anonymous,false))
$$;

-- Fiche d'un pseudo lu dans un classement. Seule cette lecture part du pseudo ; toute
-- action part ensuite de la référence qu'elle rend.
create or replace function public.lumen_player_card(p_nickname text,p_quest_id text default null,p_grid_revision integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=lumen.social_caller(); target uuid:=lumen.social_player(p_nickname);
begin
 if lumen_commands.session_is_anonymous() then raise exception using errcode='42501',message='account_required'; end if;
 if target is null or not lumen.account_player(target) then return jsonb_build_object('nickname',btrim(coalesce(p_nickname,'')),'duel','unavailable'); end if;
 if target=me then return jsonb_build_object('nickname',btrim(p_nickname),'duel','self'); end if;
 return lumen.duel_player_card(me,target,p_quest_id,p_grid_revision);
end $$;

create or replace function public.lumen_player_act(p_ref uuid,p_action text,p_quest_id text default null,p_grid_revision integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=lumen.social_caller(); target uuid; state text; duel uuid; friends boolean;
begin
 if lumen_commands.session_is_anonymous() then raise exception using errcode='42501',message='account_required'; end if;
 select r.user_id into target from lumen.player_refs r where r.ref=p_ref;
 if target is null or not lumen.account_player(target) then raise exception 'player_not_found'; end if;
 if target=me then raise exception 'cannot_add_self'; end if;
 if p_action='friend' then
  perform public.lumen_friend_request((select btrim(p.nickname) from lumen.profiles p where p.user_id=target));
 elsif p_action='block' then
  insert into lumen.player_blocks(user_id,blocked_user_id) values(me,target) on conflict do nothing;
  delete from lumen.social_friend_edges e where (e.user_id=me and e.friend_user_id=target) or (e.user_id=target and e.friend_user_id=me);
  -- Ses défis encore jamais ouverts quittent la boîte de réception ; les autres restent.
  delete from lumen.social_challenge_invites i using lumen.social_challenges c
   where c.id=i.challenge_id and c.sender_user_id=target and i.recipient_user_id=me
    and not exists(select 1 from lumen.social_challenge_participations pp where pp.challenge_id=c.id and pp.participant_key='u:'||me::text);
 elsif p_action='unblock' then
  delete from lumen.player_blocks b where b.user_id=me and b.blocked_user_id=target;
 elsif p_action='challenge' then
  state:=lumen.duel_state(me,target);
  if state='friends_only' then raise exception 'not_friends'; end if;
  if state<>'open' then raise exception 'player_unavailable'; end if;
  duel:=lumen.challenge_from_best(me,p_quest_id,p_grid_revision);
  friends:=exists(select 1 from lumen.social_friend_edges e where e.user_id=me and e.friend_user_id=target and e.state='friends');
  if exists(select 1 from lumen.social_challenge_invites i where i.challenge_id=duel and i.recipient_user_id=target)
     -- Une même grille n'attend qu'une réponse à la fois de la même personne.
     or exists(select 1 from lumen.social_challenge_invites i join lumen.social_challenges c on c.id=i.challenge_id
      where c.sender_user_id=me and i.recipient_user_id=target and c.stable_quest_id=p_quest_id and i.created_at>now()-interval '7 days'
       and not exists(select 1 from lumen.social_challenge_participations pp where pp.challenge_id=c.id and pp.participant_key='u:'||target::text)) then
   return lumen.duel_player_card(me,target,p_quest_id,p_grid_revision)||jsonb_build_object('result','already_sent');
  end if;
  if (select count(*) from lumen.social_challenge_invites i join lumen.social_challenges c on c.id=i.challenge_id
      where c.sender_user_id=me and i.created_at>now()-interval '1 day')>=30 then raise exception 'rate_limited'; end if;
  if not friends and (
     (select count(*) from lumen.social_challenge_invites i join lumen.social_challenges c on c.id=i.challenge_id
       where c.sender_user_id=me and i.created_at>now()-interval '1 day'
        and not exists(select 1 from lumen.social_friend_edges e where e.user_id=me and e.friend_user_id=i.recipient_user_id and e.state='friends'))>=5
     or (select count(*) from lumen.social_challenge_invites i join lumen.social_challenges c on c.id=i.challenge_id
       where c.sender_user_id=me and i.recipient_user_id=target and i.created_at>now()-interval '7 days')>=3
     or (select count(*) from lumen.social_challenge_invites i join lumen.social_challenges c on c.id=i.challenge_id
       where i.recipient_user_id=target and i.created_at>now()-interval '1 day'
        and not exists(select 1 from lumen.social_friend_edges e where e.user_id=target and e.friend_user_id=c.sender_user_id and e.state='friends'))>=10
    ) then raise exception 'rate_limited'; end if;
  insert into lumen.social_challenge_invites(challenge_id,recipient_user_id) values(duel,target) on conflict do nothing;
  return lumen.duel_player_card(me,target,p_quest_id,p_grid_revision)||jsonb_build_object('result','sent');
 else raise invalid_parameter_value;
 end if;
 return lumen.duel_player_card(me,target,p_quest_id,p_grid_revision)||jsonb_build_object('result',p_action);
end $$;

-- Une demande d'ami vers quelqu'un qui t'a bloqué répond comme une demande déjà refusée.
create or replace function lumen.friend_edge_block_guard() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.state in ('outgoing','friends') and exists(select 1 from lumen.player_blocks b where b.user_id=new.friend_user_id and b.blocked_user_id=new.user_id) then
  raise exception 'request_cooldown';
 end if;
 return new;
end $$;
drop trigger if exists friend_edge_block_guard on lumen.social_friend_edges;
create trigger friend_edge_block_guard before insert or update of state on lumen.social_friend_edges
 for each row execute function lumen.friend_edge_block_guard();

-- « Défier » depuis un bilan : le temps retenu, ou pourquoi il n'y en a pas ; puis le
-- défi lui-même, à partager par le parcours existant.
create or replace function public.lumen_challenge_best(p_quest_id text,p_grid_revision integer default 0,p_create boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=lumen.social_caller(); best lumen_commands.ranking_scores;
begin
 best:=lumen.challenge_best(me,p_quest_id,p_grid_revision);
 if best.user_id is null then return jsonb_build_object('available',false,'reason','no_ranked_time'); end if;
 return jsonb_build_object('available',true,'seconds',best.seconds,'assisted',best.penalty>0,
  'challenge_id',case when p_create then lumen.challenge_from_best(me,p_quest_id,p_grid_revision) end);
end $$;

-- Pour un classement sans quête : mes dernières grilles défiables.
create or replace function public.lumen_challenge_quests()
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('quest_id',x.quest_id,'grid_revision',x.grid_revision,'seconds',x.seconds,'assisted',x.penalty>0) order by x.at desc nulls last),'[]'::jsonb)
 from (select s.quest_id,s.grid_revision,s.seconds,s.penalty,
   (select max(r.issued_at) from lumen_commands.ranking_runs r where r.user_id=s.user_id and r.quest_id=s.quest_id and r.grid_revision=s.grid_revision) as at
  from lumen_commands.ranking_scores s join lumen_commands.quest_rules q on q.quest_id=s.quest_id and q.grid_revision=s.grid_revision
  where s.user_id=lumen.social_caller() order by at desc nulls last limit 12) x
$$;

create or replace function public.lumen_challenge_preference(p_open_to_all boolean default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=lumen.social_caller();
begin
 if p_open_to_all is not null then
  insert into lumen.challenge_preferences(user_id,open_to_all) values(me,p_open_to_all)
   on conflict(user_id) do update set open_to_all=excluded.open_to_all,updated_at=now();
 end if;
 return jsonb_build_object('open_to_all',coalesce((select c.open_to_all from lumen.challenge_preferences c where c.user_id=me),true));
end $$;

-- Un duel virtuel a la forme d'un défi, pour réutiliser le même parcours de jeu.
create or replace function lumen.virtual_duel_json(p lumen.virtual_duels) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('virtual',true,'challenge_id',p.id,'companion',p.companion,
  'sender_display_name',lumen_commands.companion_name(c.nickname),
  'puzzle_id',q.legacy_index+1,'stable_quest_id',p.quest_id,'grid_revision',p.grid_revision,
  'source_duration_seconds',p.target_seconds,'source_autonomy',true,'source_speed',false,'source_mastery',false,
  'source_assistance_used',false,'source_first_play',null,'created_at',p.created_at,'server_now',now(),
  'participant_status',case when p.status='ready' then null else p.status end,'participant_started_at',p.started_at,
  'participant_duration_seconds',p.duration_seconds,'participant_autonomy',p.autonomy,'participant_speed',p.speed,
  'participant_mastery',p.mastery,'participant_assistance_used',p.assistance_used,'previously_played',null)
 from lumen_commands.companions c left join lumen_commands.quest_rules q on q.quest_id=p.quest_id where c.level=p.companion
$$;

create or replace function public.lumen_virtual_duel(p_action text,p_id uuid default null,p_companion integer default null,
 p_quest_id text default null,p_grid_revision integer default null,p_result jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=lumen.social_caller(); d lumen.virtual_duels; target integer; seconds numeric;
begin
 if p_action='list' then
  return coalesce((select jsonb_agg(lumen.virtual_duel_json(x) order by x.created_at desc) from
   (select v.* from lumen.virtual_duels v where v.user_id=me and v.status<>'ready' order by v.created_at desc limit 30) x),'[]'::jsonb);
 end if;
 perform pg_advisory_xact_lock(hashtextextended('lumen-virtual-duel:'||me::text,0));
 if p_action='create' then
  -- Le temps vient du serveur : celui que ce compagnon affiche sur cette grille (#1545).
  select (x->>'score')::integer into target from jsonb_array_elements(
   lumen_commands.companions_read('quest',p_quest_id,coalesce(p_grid_revision,0),null)->'companions') x where (x->>'id')::integer=p_companion;
  if target is null then raise exception 'companion_unavailable'; end if;
  -- Un duel prêt mais jamais commencé est repris : un double appui n'en crée qu'un.
  select * into d from lumen.virtual_duels v where v.user_id=me and v.companion=p_companion and v.quest_id=p_quest_id
   and v.grid_revision=coalesce(p_grid_revision,0) and v.target_seconds=target and v.status in ('ready','started') order by v.created_at desc limit 1;
  if d.id is null then
   if (select count(*) from lumen.virtual_duels v where v.user_id=me and v.created_at>now()-interval '1 day')>=100 then raise exception 'rate_limited'; end if;
   -- L'historique garde les 200 derniers.
   delete from lumen.virtual_duels v where v.id in (select o.id from lumen.virtual_duels o where o.user_id=me order by o.created_at desc offset 199);
   insert into lumen.virtual_duels(user_id,companion,quest_id,grid_revision,target_seconds)
    values(me,p_companion,p_quest_id,coalesce(p_grid_revision,0),target) returning * into d;
  end if;
  return lumen.virtual_duel_json(d);
 end if;
 select * into d from lumen.virtual_duels v where v.id=p_id and v.user_id=me;
 if d.id is null then raise exception 'duel_not_found'; end if;
 if p_action='start' then
  if d.status='ready' then update lumen.virtual_duels set status='started',started_at=now() where id=d.id returning * into d; end if;
 elsif p_action='finish' then
  -- Un résultat ne se réécrit pas : renvoyer deux fois la même fin rend la première.
  if d.status='started' then
   if coalesce(p_result->>'status','') not in ('completed','abandoned') then raise invalid_parameter_value; end if;
   seconds:=(p_result->>'duration_seconds')::numeric;
   if p_result->>'status'='completed' and (seconds is null or seconds not between 0 and 86400) then raise exception 'invalid_duration'; end if;
   update lumen.virtual_duels set status=p_result->>'status',finished_at=now(),duration_seconds=round(least(greatest(coalesce(seconds,0),0),86400))::integer,
    autonomy=coalesce((p_result->>'autonomy')::boolean,false),speed=coalesce((p_result->>'speed')::boolean,false),
    mastery=coalesce((p_result->>'mastery')::boolean,false),assistance_used=coalesce((p_result->>'assistance_used')::boolean,false)
    where id=d.id returning * into d;
  elsif d.status='ready' then raise exception 'duel_not_started';
  end if;
 elsif p_action<>'get' then raise invalid_parameter_value;
 end if;
 return lumen.virtual_duel_json(d);
end $$;

revoke all on function lumen.player_blocked(uuid,uuid),lumen.challenge_best(uuid,text,integer),lumen.challenge_from_best(uuid,text,integer),
 lumen.duel_state(uuid,uuid),lumen.duel_player_card(uuid,uuid,text,integer),lumen.account_player(uuid),lumen.friend_edge_block_guard(),
 lumen.virtual_duel_json(lumen.virtual_duels),
 public.lumen_player_card(text,text,integer),public.lumen_player_act(uuid,text,text,integer),public.lumen_challenge_best(text,integer,boolean),
 public.lumen_challenge_quests(),public.lumen_challenge_preference(boolean),public.lumen_virtual_duel(text,uuid,integer,text,integer,jsonb)
 from public,anon,authenticated;
grant execute on function public.lumen_player_card(text,text,integer),public.lumen_player_act(uuid,text,text,integer),
 public.lumen_challenge_best(text,integer,boolean),public.lumen_challenge_quests(),public.lumen_challenge_preference(boolean),
 public.lumen_virtual_duel(text,uuid,integer,text,integer,jsonb) to authenticated;

notify pgrst,'reload schema';
commit;

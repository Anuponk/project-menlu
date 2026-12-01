-- #1115 lot 5 : les classements de l'onglet Défis ne dépendent plus de l'interrupteur
-- ux_v2_public (ni du Lab). La V2 est la seule interface : éteindre cet interrupteur ne
-- doit plus couper les classements de tout le monde. Seule la garde change ; le reste de
-- la fonction est celui de 20261130120000_daily_week_chrono_catchup_1101 (identique à la
-- production, vérifié par empreinte). Compte connecté non anonyme requis, comme avant ;
-- aucune donnée, aucun calcul ni droit modifié. Rejouable.
create or replace function lumen_commands.competition_ranking(
 p_kind text,p_id text,p_grid_revision integer,p_day date,p_scope text,p_offset integer,p_limit integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid(); reference integer; d date; result jsonb;
begin
 if u is null then raise insufficient_privilege; end if;
 -- #1115 lot 5: V2 is the only interface. Any signed-in, non-anonymous account reads
 -- the rankings; the former ux_v2_public / Lab switch no longer gates them. Same error
 -- code and message as before for an anonymous Auth session.
 if coalesce(auth.jwt()->>'is_anonymous','false')<>'false' then
  raise exception using errcode='42501',message='ux_v2_access_required';
 end if;
 if p_kind not in ('adventure','quest','daily','week') or p_kind is null or
    p_scope not in ('general','friends') or p_scope is null or
    p_offset is null or p_offset<0 or p_limit is null or p_limit not between 1 and 50 then
  raise invalid_parameter_value;
 end if;
 if p_kind='adventure' then
  if not exists(select 1 from lumen_commands.ranking_groups where adventure_id=p_id) then raise invalid_parameter_value;end if;
  with totals as (
   select t.user_id,t.points,t.quests,p.nickname
   from lumen_commands.ranking_adventure_totals t join lumen.profiles p using(user_id) join lumen_commands.ranking_members m using(user_id)
   where t.adventure_id=p_id and m.participating and p.nickname_ready and not p.ranking_opted_out
    and (p_scope='general' or t.user_id=u or exists(select 1 from lumen.social_friend_edges e where e.user_id=u and e.friend_user_id=t.user_id and e.state='friends'))
  ), ranked as (
   select nickname,points,quests,null::integer as score,user_id=u as mine,false as virtual,
    rank() over(order by points desc) as place,row_number() over(order by points desc,user_id) as position
   from totals
  )
  select jsonb_build_object('kind',p_kind,'scope',p_scope,'scoringVersion',2,
    'participants',(select count(*) from ranked),
    'realParticipants',(select count(*) from ranked where not virtual),
    'participating',exists(select 1 from lumen_commands.ranking_members where user_id=u and participating),
    'withdrawn',coalesce((select ranking_opted_out from lumen.profiles where user_id=u),false),
    'top',coalesce((select jsonb_agg(to_jsonb(r) order by position) from ranked r where position<=3),'[]'::jsonb),
    'personal',(select to_jsonb(r) from ranked r where mine limit 1),
    'rows',coalesce((select jsonb_agg(to_jsonb(r) order by position) from ranked r where position>p_offset and position<=p_offset+p_limit),'[]'::jsonb),
    'offset',p_offset,'more',(select count(*) from ranked)>p_offset+p_limit)
  into result;
 elsif p_kind='quest' then
  if p_scope<>'general' then raise invalid_parameter_value;end if;
  select ranking_reference_seconds into reference from lumen_commands.quest_rules where quest_id=p_id and grid_revision=p_grid_revision;
  if not found then raise invalid_parameter_value;end if;
  with humans as (
   select s.user_id::text as key,p.nickname,s.score,s.user_id=u as mine,false as virtual
   from lumen_commands.ranking_scores s join lumen_commands.ranking_members m using(user_id) join lumen.profiles p using(user_id)
   where s.quest_id=p_id and s.grid_revision=p_grid_revision and m.participating and p.nickname_ready and not p.ranking_opted_out
  ), ranked as (
   select nickname,score,null::integer as points,null::integer as quests,mine,virtual,
    rank() over(order by score) as place,row_number() over(order by score,key collate "C") as position
   from humans
  )
  select jsonb_build_object('kind',p_kind,'scope',p_scope,'scoringVersion',2,
    'participants',(select count(*) from ranked),
    'realParticipants',(select count(*) from ranked where not virtual),
    'participating',exists(select 1 from lumen_commands.ranking_members where user_id=u and participating),
    'withdrawn',coalesce((select ranking_opted_out from lumen.profiles where user_id=u),false),
    'top',coalesce((select jsonb_agg(to_jsonb(r) order by position) from ranked r where position<=3),'[]'::jsonb),
    'personal',(select to_jsonb(r) from ranked r where mine limit 1),
    'rows',coalesce((select jsonb_agg(to_jsonb(r) order by position) from ranked r where position>p_offset and position<=p_offset+p_limit),'[]'::jsonb),
    'offset',p_offset,'more',(select count(*) from ranked)>p_offset+p_limit)
  into result;
 elsif p_kind='week' then
  perform lumen_commands.daily_caller();
  d:=coalesce(p_day,lumen_commands.daily_today());
  if d>lumen_commands.daily_today() then raise invalid_parameter_value;end if;
  d:=d-(extract(isodow from d)::integer-1);
  if d>=lumen_commands.daily_week_chrono_start() then
   return lumen_commands.daily_week_chrono_page(u,d,p_scope,p_offset,p_limit);
  end if;
  -- Semaines historiques (#1015) : classement à points figé, lecture inchangée.
  if not exists(select 1 from lumen_commands.daily_week_finalized where monday=d) then
   raise exception using errcode='22023',message='ranking_not_final';end if;
  with visible as (
   select s.user_id,p.nickname,s.points,s.seconds as score,
    case when p_scope='general' then s.general_rank else c.place end as place
   from lumen_commands.daily_week_standings s join lumen.profiles p on p.user_id=s.user_id and p.nickname_ready
   left join lumen_commands.ranking_members m on m.user_id=s.user_id
   left join lumen_commands.daily_week_friends c on c.monday=s.monday and c.member_id=s.user_id and c.user_id=u
   where s.monday=d and ((p_scope='general' and s.general_rank is not null and m.participating)
    or (p_scope='friends' and c.place is not null and (s.user_id=u or m.participating)))
  ), ranked as (
   select nickname,points,score,null::integer as quests,user_id=u as mine,false as virtual,place,
    row_number() over(order by place,nickname collate "C") as position from visible
  )
  select jsonb_build_object('kind',p_kind,'scope',p_scope,'scoringVersion',2,'scoring','points','monday',d,'final',true,'provisional',false,
    'participants',(select count(*) from ranked),
    'realParticipants',(select count(*) from ranked where not virtual),
    'participating',exists(select 1 from lumen_commands.ranking_members where user_id=u and participating),
    'withdrawn',coalesce((select ranking_opted_out from lumen.profiles where user_id=u),false),
    'top',coalesce((select jsonb_agg(to_jsonb(r) order by position) from ranked r where position<=3),'[]'::jsonb),
    'personal',(select to_jsonb(r) from ranked r where mine limit 1),
    'rows',coalesce((select jsonb_agg(to_jsonb(r) order by position) from ranked r where position>p_offset and position<=p_offset+p_limit),'[]'::jsonb),
    'offset',p_offset,'more',(select count(*) from ranked)>p_offset+p_limit)
  into result;
 else
  perform lumen_commands.daily_caller();
  d:=coalesce(p_day,lumen_commands.daily_today());
  if d>lumen_commands.daily_today() then raise exception using errcode='22023',message='daily_not_open';end if;
  with done as (
   select r.user_id,r.score,btrim(p.nickname) as nickname,coalesce(m.participating,false) as participating,r.user_id=u as is_me,st.general_rank as frozen_general,st.friends_rank as frozen_friends
   from lumen_commands.daily_runs r join lumen.profiles p on p.user_id=r.user_id and p.nickname_ready
   left join lumen_commands.ranking_members m on m.user_id=r.user_id
   left join lumen_commands.daily_standings st on st.user_id=r.user_id and st.day=r.day
    and exists(select 1 from lumen_commands.daily_finalized f where f.day=r.day)
   where r.day=d and r.status='completed' and not r.catchup
  ), visible as (
   select * from done r where (p_scope='general' and participating) or
    (p_scope='friends' and (is_me or (participating and exists(select 1 from lumen.social_friend_edges e where e.user_id=u and e.friend_user_id=r.user_id and e.state='friends'))))
  ), ranked as (
   select nickname,score,null::integer as points,null::integer as quests,is_me as mine,false as virtual,
    case when p_scope='general' and frozen_general is not null then frozen_general
     when p_scope='friends' and is_me and frozen_friends is not null then frozen_friends
     else rank() over(order by score) end as place,row_number() over(order by score,nickname collate "C") as position
   from visible
  )
  select jsonb_build_object('kind',p_kind,'scope',p_scope,'scoringVersion',2,
    'participants',(select count(*) from ranked),
    'realParticipants',(select count(*) from ranked where not virtual),
    'participating',exists(select 1 from lumen_commands.ranking_members where user_id=u and participating),
    'withdrawn',coalesce((select ranking_opted_out from lumen.profiles where user_id=u),false),
    'top',coalesce((select jsonb_agg(to_jsonb(r) order by position) from ranked r where position<=3),'[]'::jsonb),
    'personal',(select to_jsonb(r) from ranked r where mine limit 1),
    'rows',coalesce((select jsonb_agg(to_jsonb(r) order by position) from ranked r where position>p_offset and position<=p_offset+p_limit),'[]'::jsonb),
    'offset',p_offset,'more',(select count(*) from ranked)>p_offset+p_limit)
  into result;
 end if;
 return result;
end $$;

revoke all on function lumen_commands.competition_ranking(text,text,integer,date,text,integer,integer) from public,anon,authenticated;
grant execute on function lumen_commands.competition_ranking(text,text,integer,date,text,integer,integer) to authenticated;

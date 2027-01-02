-- #1580 · Les temps simulés se rangent selon leur chrono, podium compris.
--
-- Décision du propriétaire (02/01/2027), qui remplace celle du 31/12/2026 : plus aucune place
-- réservée. Un temps simulé n'est plus repoussé derrière le 3e joueur, ni sur une quête, ni au Défi
-- du jour. Le niveau vient du seul étalonnage de #1545, qui ne change pas ici :
--   quête : les 30 coefficients de 120 à 500 % de la référence de la grille ;
--   Défi du jour : 150 à 480 % de la médiane des joueurs déjà classés à l'arrivée du compagnon.
-- Un temps ne dépend donc plus de la place d'un joueur : ni arrivée, ni ex æquo, ni retrait ne le
-- déplace. Seul le nombre de compagnons suit le nombre de joueurs (#1564).
-- Inchangé : les interrupteurs, `fill_to`, et tout résultat officiel. Aucun compte, score, rang,
-- récompense ni statistique n'est créé ou modifié. Un duel déjà créé garde son temps.
-- Retour arrière : rejouer 20270101111000, puis companion_daily_times de 20261230100000.
begin;
set local lock_timeout='5s';

-- Les compagnons d'une quête pour `p_humans` joueurs classés : les repères de #1564.
create or replace function lumen_commands.companion_quest_fill(p_quest_id text,p_reference numeric,p_humans integer,p_target integer)
returns table(level smallint,score integer) language sql stable set search_path='' as $$
 with placed as (
  select t.level,t.score,row_number() over(order by t.score,t.level)::integer as place
  from lumen_commands.companion_quest_times(p_quest_id,p_reference) t
 ), marks as (
  select p.level,p.score,
   row_number() over(order by lumen_commands.companion_draw(p_quest_id||':fill:'||p.level),p.level)::integer as keep
  from placed p
  where p_target>0 and p.place in (select ceil((j-0.5)*30/p_target)::integer from generate_series(1,p_target) j)
 )
 select m.level,m.score from marks m where m.keep<=p_target-greatest(p_humans,0)
$$;
revoke all on function lumen_commands.companion_quest_fill(text,numeric,integer,integer) from public,anon,authenticated;

-- Défi du jour. Rien avant le 3e humain classé ; ensuite une arrivée après l'autre
-- jusqu'à minuit (Paris), sans jamais dépasser `fill_to` lignes avec les humains : quand
-- un humain de plus se classe, le dernier arrivé s'efface. Un temps est fixé à son
-- arrivée, d'après les seuls humains déjà classés à cet instant. Sa place suit son chrono.
create or replace function lumen_commands.companion_daily_times(p_day date,p_now timestamptz)
returns table(level smallint,score integer) language sql stable set search_path='' as $$
 with humans as (
  select r.score,r.finished_at,row_number() over(order by r.finished_at,r.user_id) as arrival
  from lumen_commands.daily_runs r join lumen.profiles p on p.user_id=r.user_id and p.nickname_ready
  join lumen_commands.ranking_members m on m.user_id=r.user_id and m.participating
  where r.day=p_day and r.status='completed' and not r.catchup and r.finished_at is not null and r.finished_at<=p_now
 ), opening as (
  select h.finished_at as t3,(select count(*) from humans) as n,(select c.fill_to::integer from lumen_commands.companion_control c) as target
  from humans h where h.arrival=3
 ), slots as (
  select c.level,row_number() over(order by lumen_commands.companion_draw(p_day::text||':'||c.level),c.level)::integer as slot
  from lumen_commands.companions c
 ), arrivals as (
  -- Au plus `target − 3` compagnons dans une journée : leurs arrivées la couvrent.
  select s.level,s.slot,o.t3+greatest(lumen_commands.daily_closes_at(p_day)-o.t3,interval '0')*((s.slot-0.5)/greatest(o.target-3,1)) as at
  from slots s,opening o
  where s.slot<=o.target-o.n
 )
 select a.level,ceil(k.median*(array[230,310,180,270,420,250,360,150,220,480,290,340,200,390,260])[a.slot]/100)::integer
 from arrivals a cross join lateral (
  select avg(b.score) filter(where b.rn in ((b.total+1)/2,(b.total+2)/2)) as median
  from (select h.score::numeric as score,row_number() over(order by h.score) as rn,count(*) over() as total
   from humans h where h.finished_at<=a.at) b
 ) k where a.at<=p_now and k.median>0
$$;

-- Lecture séparée des classements : une liste de repères, jamais des participants.
-- Les joueurs comptés sont ceux de la liste affichée (inscrits, pseudo prêt, non retirés).
create or replace function lumen_commands.companions_read(p_kind text,p_id text,p_grid_revision integer,p_day date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare control lumen_commands.companion_control%rowtype; reference numeric; d date; result jsonb; humans integer;
begin
 if auth.uid() is null then raise insufficient_privilege; end if;
 select * into control from lumen_commands.companion_control;
 if p_kind='quest' then
  perform lumen_commands.guest_reader();
  select coalesce(c.reference_seconds,q.ranking_reference_seconds) into reference
  from lumen_commands.quest_rules q left join lumen_commands.companion_calibration c using(quest_id,grid_revision)
  where q.quest_id=p_id and q.grid_revision=p_grid_revision;
  if not found then raise invalid_parameter_value; end if;
  if control.quests and control.fill_to>0 then
   select count(distinct s.user_id) into humans
   from lumen_commands.quest_standing_scores(p_id,p_grid_revision) s
   join lumen_commands.ranking_members m using(user_id) join lumen.profiles p using(user_id)
   where m.participating and p.nickname_ready and not p.ranking_opted_out;
   if humans<control.fill_to then
    select jsonb_agg(jsonb_build_object('id',x.level,'nickname',lumen_commands.companion_name(c.nickname),'score',x.score) order by x.score,x.level)
    into result from lumen_commands.companion_quest_fill(p_id,reference,humans,control.fill_to) x join lumen_commands.companions c using(level);
   end if;
  end if;
 elsif p_kind='daily' then
  perform lumen_commands.daily_caller();
  d:=coalesce(p_day,lumen_commands.daily_today());
  if d>lumen_commands.daily_today() then raise invalid_parameter_value; end if;
  if control.daily then
   select jsonb_agg(jsonb_build_object('id',x.level,'nickname',lumen_commands.companion_name(c.nickname),'score',x.score) order by x.score,x.level)
   into result from lumen_commands.companion_daily_times(d,clock_timestamp()) x join lumen_commands.companions c using(level);
  end if;
 else raise invalid_parameter_value;
 end if;
 return jsonb_build_object('version',1,'virtual',true,'companions',coalesce(result,'[]'::jsonb));
end $$;

drop function if exists lumen_commands.companion_quest_fill(text,numeric,integer,integer,integer);
-- Les droits des fonctions remplacées restent ceux de #1545 (lecture par un joueur connecté).
commit;

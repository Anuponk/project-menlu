-- #1545 · Trente compagnons virtuels : repères de temps sur chaque quête, et dans la
-- liste du Défi du jour. Ils remplacent les « Échos » (#638), qui occupaient le podium.
--
-- Aucun compte, aucune tentative, aucun score, aucune ligne de classement n'est créé :
-- les temps sont calculés à la lecture par `lumen_companions`, à part des classements.
-- Podiums, rangs, effectifs, points, badges et notifications ne les voient jamais.
--
-- Arrêt immédiat, sans publication :
--   update lumen_commands.companion_control set quests=false, daily=false;
-- Les Échos ne reviennent pas pour autant : le podium reste humain.
begin;
set local lock_timeout='5s';

create table if not exists lumen_commands.companion_control(
 singleton boolean primary key default true check(singleton),
 quests boolean not null default true,
 daily boolean not null default true
);
insert into lumen_commands.companion_control(singleton) values(true) on conflict do nothing;

-- `level` : du plus rapide (0) au plus lent (29), propre à chaque compagnon.
create table if not exists lumen_commands.companions(
 level smallint primary key check(level between 0 and 29),
 nickname text not null
);
create unique index if not exists companions_nickname on lumen_commands.companions(lower(nickname));
insert into lumen_commands.companions(level,nickname)
 select n-1,name from unnest(array['Vega77','Capella','AstroMax','Sirius13','NeoStar','Orion75','Cosmos42',
  'MilkyWay','Foxy31','LunaBleue','BlueMoon','Dreamer','Cassiopee','LuneRousse','PandaZen','Pixelou','LiliRose',
  'KiwiCool','ReveurBleu','Titi06','PoussiereDor','PetitePlume','MokaChoco','PetitNuage','Zouzou','Noisette',
  'Biscotte','Choupette','Gribouille','Nounours']) with ordinality as x(name,n)
 on conflict(level) do nothing;

-- Étalonnage figé par grille et révision. Sans ligne : la référence du catalogue.
create table if not exists lumen_commands.companion_calibration(
 quest_id text not null,
 grid_revision integer not null,
 theory_seconds integer not null,
 players integer not null check(players>=10),
 median_seconds numeric not null,
 source text not null check(source in ('theory','players')),
 reference_seconds numeric not null check(reference_seconds>0),
 calibrated_at timestamptz not null default clock_timestamp(),
 primary key(quest_id,grid_revision)
);
alter table lumen_commands.companion_control enable row level security;
alter table lumen_commands.companions enable row level security;
alter table lumen_commands.companion_calibration enable row level security;
revoke all on lumen_commands.companion_control,lumen_commands.companions,lumen_commands.companion_calibration from public,anon,authenticated;

-- Règle validée le 29/12/2026. Moins de 10 joueurs : la théorie. Sinon le minimum
-- simulé ceil(1,2 R) doit tomber entre 1,2 M et 2 M, bornes incluses ; à défaut, M.
create or replace function lumen_commands.companion_reference(p_theory integer,p_players integer,p_median numeric)
returns numeric language sql immutable set search_path='' as $$
 select case when p_players<10 or p_median is null or p_median<=0
   or ceil(p_theory*12/10::numeric) between p_median*1.2 and p_median*2 then p_theory::numeric else p_median end
$$;

-- Recalcul explicite (exploitant) : lit les meilleurs scores humains, n'écrit que
-- l'étalonnage. Sans argument, toutes les quêtes jouées.
create or replace function lumen_commands.companion_calibrate(p_quest_id text default null)
returns integer language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 delete from lumen_commands.companion_calibration c where p_quest_id is null or c.quest_id=p_quest_id;
 insert into lumen_commands.companion_calibration(quest_id,grid_revision,theory_seconds,players,median_seconds,source,reference_seconds)
 select x.quest_id,x.grid_revision,x.theory,x.players,x.median,
  case when x.kept=x.theory then 'theory' else 'players' end,x.kept
 from (
  select q.quest_id,q.grid_revision,q.ranking_reference_seconds as theory,h.players,h.median,
   lumen_commands.companion_reference(q.ranking_reference_seconds,h.players,h.median) as kept
  from (select distinct s.quest_id from lumen_commands.ranking_scores s where p_quest_id is null or s.quest_id=p_quest_id) played
  join lumen_commands.quest_rules q using(quest_id)
  cross join lateral (
   -- Moyenne des deux valeurs centrales : percentile_cont en numeric, sans flottant.
   select count(*)::integer as players,
    avg(b.score) filter(where b.rn in ((b.total+1)/2,(b.total+2)/2)) as median
   from (select r.score::numeric as score,row_number() over(order by r.score) as rn,count(*) over() as total
     from (select s.user_id,min(s.score) as score
      from lumen_commands.quest_standing_scores(q.quest_id,q.grid_revision) s
      join lumen_commands.ranking_members m using(user_id) join lumen.profiles p using(user_id)
      where m.participating and p.nickname_ready and not p.ranking_opted_out and s.score>0
       and not exists(select 1 from lumen.internal_capabilities i where i.user_id=s.user_id)
      group by s.user_id) r) b
  ) h where h.players>=10
 ) x;
 get diagnostics n=row_count;
 return n;
end $$;

-- Un nombre stable de 0 à 9999 pour une clé : identique sur tous les appareils.
create or replace function lumen_commands.companion_draw(p_key text)
returns integer language sql immutable strict set search_path='' as $$
 select (('x'||substr(md5(p_key),1,8))::bit(32)::bigint%10000)::integer
$$;

-- Les 30 temps d'une grille. Chaque compagnon garde son niveau, à quelques places près
-- d'une grille à l'autre ; les 30 coefficients sont toujours tous distribués.
create or replace function lumen_commands.companion_quest_times(p_quest_id text,p_reference numeric)
returns table(level smallint,score integer) language sql stable set search_path='' as $$
 select r.level,ceil(p_reference*(array[120,130,140,150,160,170,180,190,200,210,220,230,240,245,250,250,260,270,280,290,300,310,320,340,360,380,410,440,470,500])[r.slot]/100)::integer
 from (select c.level,row_number() over(order by c.level*1000+lumen_commands.companion_draw(p_quest_id||':'||c.level)*8/10,c.level)::integer as slot
  from lumen_commands.companions c) r
$$;

-- Défi du jour. Rien avant le 3e humain classé ; ensuite une arrivée après l'autre
-- jusqu'à minuit (Paris). Un temps est fixé à son arrivée, d'après les seuls humains
-- déjà classés à cet instant : il ne bouge plus, et reste après le 3e d'entre eux.
create or replace function lumen_commands.companion_daily_times(p_day date,p_now timestamptz)
returns table(level smallint,score integer) language sql stable set search_path='' as $$
 with humans as (
  select r.score,r.finished_at,row_number() over(order by r.finished_at,r.user_id) as arrival
  from lumen_commands.daily_runs r join lumen.profiles p on p.user_id=r.user_id and p.nickname_ready
  join lumen_commands.ranking_members m on m.user_id=r.user_id and m.participating
  where r.day=p_day and r.status='completed' and not r.catchup and r.finished_at is not null and r.finished_at<=p_now
 ), opening as (
  select h.finished_at as t3,(select count(*) from humans) as n from humans h where h.arrival=3
 ), slots as (
  select c.level,row_number() over(order by lumen_commands.companion_draw(p_day::text||':'||c.level),c.level)::integer as slot
  from lumen_commands.companions c
 ), arrivals as (
  select s.level,s.slot,o.t3+greatest(lumen_commands.daily_closes_at(p_day)-o.t3,interval '0')*((s.slot-0.5)/15) as at
  from slots s,opening o
  where s.slot<=case when o.n<=5 then 15 when o.n<=10 then 12 when o.n<=20 then 8 when o.n<=30 then 4 else 0 end
 )
 select a.level,greatest(ceil(k.median*(array[230,310,180,270,420,250,360,150,220,480,290,340,200,390,260])[a.slot]/100)::integer,k.third::integer+1)
 from arrivals a cross join lateral (
  select avg(b.score) filter(where b.rn in ((b.total+1)/2,(b.total+2)/2)) as median,max(b.score) filter(where b.rn=3) as third
  from (select h.score::numeric as score,row_number() over(order by h.score) as rn,count(*) over() as total
   from humans h where h.finished_at<=a.at) b
 ) k where a.at<=p_now and k.median>0
$$;

-- Lecture séparée des classements : une liste de repères, jamais des participants.
create or replace function lumen_commands.companions_read(p_kind text,p_id text,p_grid_revision integer,p_day date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare control lumen_commands.companion_control%rowtype; reference numeric; d date; result jsonb;
begin
 if auth.uid() is null then raise insufficient_privilege; end if;
 select * into control from lumen_commands.companion_control;
 if p_kind='quest' then
  perform lumen_commands.guest_reader();
  select coalesce(c.reference_seconds,q.ranking_reference_seconds) into reference
  from lumen_commands.quest_rules q left join lumen_commands.companion_calibration c using(quest_id,grid_revision)
  where q.quest_id=p_id and q.grid_revision=p_grid_revision;
  if not found then raise invalid_parameter_value; end if;
  if control.quests then
   select jsonb_agg(jsonb_build_object('id',x.level,'nickname',lumen_commands.companion_name(c.nickname),'score',x.score) order by x.score,x.level)
   into result from lumen_commands.companion_quest_times(p_id,reference) x join lumen_commands.companions c using(level);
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

-- Un joueur qui porterait déjà ce pseudo le garde : c'est le compagnon qui change.
create or replace function lumen_commands.companion_name(p_name text)
returns text language sql stable set search_path='' as $$
 select case when exists(select 1 from lumen.profiles p where p.nickname_ready and lower(btrim(p.nickname))=lower(p_name))
  then p_name||' ✦' else p_name end
$$;

-- Et plus personne ne prend un de ces 30 pseudos : même réponse que pour un pseudo pris.
create or replace function lumen_commands.companion_nickname_guard()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if (TG_OP='INSERT' or new.nickname is distinct from old.nickname)
    and exists(select 1 from lumen_commands.companions c where lower(c.nickname)=lower(btrim(new.nickname))) then
  raise unique_violation using message='nickname_unavailable';
 end if;
 return new;
end $$;
drop trigger if exists companion_nickname_guard on lumen.profiles;
create trigger companion_nickname_guard before insert or update of nickname on lumen.profiles
 for each row execute function lumen_commands.companion_nickname_guard();

-- Export par grille (exploitant, lecture seule) : agrégats seulement.
create or replace function lumen_commands.companion_export()
returns table(quest_id text,grid_revision integer,companions integer,theory_seconds integer,players integer,
 median_players numeric,source text,reference_seconds numeric,min_seconds integer,median_seconds numeric,max_seconds integer)
language sql stable security definer set search_path='' as $$
 select q.quest_id,q.grid_revision,30,q.ranking_reference_seconds,c.players,c.median_seconds,coalesce(c.source,'theory'),r.ref,
  ceil(r.ref*120/100)::integer,ceil(r.ref*250/100),ceil(r.ref*500/100)::integer
 from lumen_commands.quest_rules q left join lumen_commands.companion_calibration c using(quest_id,grid_revision)
 cross join lateral (select coalesce(c.reference_seconds,q.ranking_reference_seconds) as ref) r
$$;

create or replace function public.lumen_companions(p_kind text,p_id text default null,p_grid_revision integer default null,p_day date default null)
returns jsonb language sql stable security invoker set search_path='' as $$
 select lumen_commands.companions_read(p_kind,p_id,p_grid_revision,p_day)
$$;

revoke all on function lumen_commands.companion_reference(integer,integer,numeric),lumen_commands.companion_calibrate(text),
 lumen_commands.companion_draw(text),lumen_commands.companion_quest_times(text,numeric),lumen_commands.companion_daily_times(date,timestamptz),
 lumen_commands.companion_name(text),lumen_commands.companion_nickname_guard(),lumen_commands.companion_export(),
 lumen_commands.companions_read(text,text,integer,date),public.lumen_companions(text,text,integer,date) from public,anon,authenticated;
grant execute on function lumen_commands.companions_read(text,text,integer,date),public.lumen_companions(text,text,integer,date) to authenticated;

-- Le podium de victoire ne lit plus d'Échos : seul leur nombre passe à zéro, le reste
-- du corps en place n'est pas réécrit (#1226, #1294, #1389 restent tels quels).
do $patch$
declare d text; needle text:='else greatest(0,10-(select count(*)::integer from humans)) end) i';
begin
 select replace(pg_get_functiondef('lumen_commands.ranking_board(text,integer)'::regprocedure),E'\r\n',E'\n') into d;
 if strpos(d,'1545-human-podium')=0 then
  if (length(d)-length(replace(d,needle,'')))/length(needle)<>1 then raise exception 'Unexpected ranking_board definition'; end if;
  execute replace(d,needle,E'else 0 /* 1545-human-podium */ end) i');
 end if;
end $patch$;

notify pgrst,'reload schema';
commit;

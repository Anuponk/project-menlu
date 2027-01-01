-- #1580 · Les temps simulés d'une quête restent derrière les premiers joueurs.
--
-- Décision du propriétaire (31/12/2026) : la liste de comparaison d'une quête est complétée jusqu'à
-- 10 lignes, podium compris quand il manque des joueurs. Dès 3 joueurs, aucun temps simulé n'égale
-- ni ne dépasse le 3e ; avec 1 ou 2 joueurs, ils viennent après eux.
--
-- Un temps de #1545 qui respecte déjà ce seuil ne change pas. Sinon il est placé au-delà du seuil,
-- d'un écart propre à la grille et au compagnon : même valeur à chaque lecture, ordre gardé, jamais
-- deux temps égaux. Le seuil suit les joueurs affichés : nouveau score, retrait, révision.
-- Inchangé : le Défi du jour (#1564), les interrupteurs, et tout résultat officiel. Aucun compte,
-- score, rang, récompense ni statistique n'est créé ou modifié.
-- Un duel d'entraînement (#1547) relit le même temps ; un duel déjà créé garde le sien.
-- Cette migration ne rouvre pas les compagnons (`companion_control.quests` et `daily`).
begin;
set local lock_timeout='5s';

create or replace function lumen_commands.companion_quest_fill(p_quest_id text,p_reference numeric,p_humans integer,p_target integer,p_threshold integer)
returns table(level smallint,score integer) language sql stable set search_path='' as $$
 with placed as (
  select t.level,t.score,row_number() over(order by t.score,t.level)::integer as place
  from lumen_commands.companion_quest_times(p_quest_id,p_reference) t
 ), marks as (
  select p.level,p.score,
   row_number() over(order by p.place)::integer as mark,
   row_number() over(order by lumen_commands.companion_draw(p_quest_id||':fill:'||p.level),p.level)::integer as keep
  from placed p
  where p_target>0 and p.place in (select ceil((j-0.5)*30/p_target)::integer from generate_series(1,p_target) j)
 )
 -- Le rang parmi les repères, et non parmi les restants : un départ ne déplace personne.
 select m.level,greatest(m.score,coalesce(p_threshold,0)
   +greatest(m.mark,ceil(p_reference*(m.mark*6+lumen_commands.companion_draw(p_quest_id||':gap:'||m.level)%5)/100)::integer))
 from marks m where m.keep<=p_target-greatest(p_humans,0)
$$;
revoke all on function lumen_commands.companion_quest_fill(text,numeric,integer,integer,integer) from public,anon,authenticated;

create or replace function lumen_commands.companions_read(p_kind text,p_id text,p_grid_revision integer,p_day date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare control lumen_commands.companion_control%rowtype; reference numeric; d date; result jsonb; humans integer; threshold integer;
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
   -- Le 3e temps affiché, pénalités comprises ; avec un ou deux joueurs, le dernier.
   select count(*),max(h.score) filter(where h.rn<=3) into humans,threshold
   from (select b.score,row_number() over(order by b.score) as rn
    from (select s.user_id,min(s.score) as score
     from lumen_commands.quest_standing_scores(p_id,p_grid_revision) s
     join lumen_commands.ranking_members m using(user_id) join lumen.profiles p using(user_id)
     where m.participating and p.nickname_ready and not p.ranking_opted_out group by s.user_id) b) h;
   if humans<control.fill_to then
    select jsonb_agg(jsonb_build_object('id',x.level,'nickname',lumen_commands.companion_name(c.nickname),'score',x.score) order by x.score,x.level)
    into result from lumen_commands.companion_quest_fill(p_id,reference,humans,control.fill_to,threshold) x join lumen_commands.companions c using(level);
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
drop function if exists lumen_commands.companion_quest_fill(text,numeric,integer,integer);
commit;

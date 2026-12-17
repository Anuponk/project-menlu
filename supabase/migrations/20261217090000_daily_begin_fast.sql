-- Défi du jour : la grille s'ouvre dès le premier toucher.
-- lumen_daily_begin durait 1,9 s en moyenne (7,6 s au plus, 144 appels en production,
-- environ 80 000 blocs lus par appel). Cause : ranking_auto réécrit
-- ranking_members.participating à chaque début, même sans changement. Le déclencheur
-- ranking_points_on_membership réimporte alors tout l'historique de campagne du joueur
-- et recalcule ses points, avant de répondre.
--
-- Un joueur déjà inscrit, sous le même pseudo, n'est plus réécrit par le début d'un
-- défi ou d'un rattrapage. Tout autre cas (première inscription, pseudo changé,
-- désinscription) garde ranking_auto. Les quêtes de campagne gardent ranking_auto :
-- l'import de l'historique y a toujours lieu. Aucune donnée, aucune règle de
-- classement et aucun temps officiel ne change. Fonctions seulement, rejouable.
create or replace function lumen_commands.ranking_ensure_member(p_started_at timestamptz) returns void
language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from lumen_commands.ranking_members m join lumen.profiles p on p.user_id=m.user_id
  where m.user_id=auth.uid() and m.participating and m.nickname=btrim(p.nickname)
   and p.nickname_ready and not p.ranking_opted_out) then return;end if;
 perform lumen_commands.ranking_auto(p_started_at);
end $$;
revoke all on function lumen_commands.ranking_ensure_member(timestamptz) from public,anon,authenticated,service_role;

create or replace function public.lumen_daily_begin(p_operation_id text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid:=lumen_commands.daily_caller();d date:=lumen_commands.daily_today();p lumen_commands.daily_puzzles%rowtype;r lumen_commands.daily_runs%rowtype;
begin
 if p_operation_id is null or p_operation_id !~ '^[A-Za-z0-9._-]{1,120}$' then raise exception using errcode='22023',message='invalid_operation';end if;
 select * into p from lumen_commands.daily_puzzles where day=d;
 if not found then raise exception using errcode='22023',message='daily_unavailable';end if;
 -- Same automatic ranking membership policy as #638 (opt-out respected).
 perform lumen_commands.ranking_ensure_member(clock_timestamp());
 perform pg_advisory_xact_lock(hashtextextended('lumen-daily:'||me::text,0));
 insert into lumen_commands.daily_runs(user_id,day,operation_id,quest_id,grid_revision) values(me,d,p_operation_id,p.quest_id,p.grid_revision)
  on conflict(user_id,day) do nothing;
 select * into r from lumen_commands.daily_runs where user_id=me and day=d;
 return lumen_commands.daily_run_json(r)||jsonb_build_object('server_now',clock_timestamp(),'closes_at',lumen_commands.daily_closes_at(d),'resumed',r.operation_id<>p_operation_id or r.started_at<clock_timestamp()-interval '2 seconds');
end $$;

create or replace function public.lumen_daily_catchup_begin(p_day date,p_operation_id text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid:=lumen_commands.daily_caller();today date:=lumen_commands.daily_today();p lumen_commands.daily_puzzles%rowtype;r lumen_commands.daily_runs%rowtype;closes timestamptz;
begin
 if p_operation_id is null or p_operation_id !~ '^[A-Za-z0-9._-]{1,120}$' then raise exception using errcode='22023',message='invalid_operation';end if;
 if not lumen_commands.daily_catchup_allowed(me) then raise exception using errcode='42501',message='premium_required';end if;
 if p_day is null or p_day>=today or lumen_commands.daily_monday(p_day)<>lumen_commands.daily_monday(today)
  or p_day<lumen_commands.daily_week_chrono_start() then raise exception using errcode='22023',message='catchup_unavailable';end if;
 closes:=lumen_commands.daily_week_closes_at(lumen_commands.daily_monday(p_day));
 if clock_timestamp()>=closes then raise exception using errcode='22023',message='catchup_unavailable';end if;
 select * into p from lumen_commands.daily_puzzles where day=p_day;
 if not found then raise exception using errcode='22023',message='catchup_unavailable';end if;
 perform lumen_commands.ranking_ensure_member(clock_timestamp());
 perform pg_advisory_xact_lock(hashtextextended('lumen-daily:'||me::text,0));
 insert into lumen_commands.daily_runs(user_id,day,operation_id,quest_id,grid_revision,catchup)
  values(me,p_day,p_operation_id,p.quest_id,p.grid_revision,true)
  on conflict(user_id,day) do nothing;
 select * into r from lumen_commands.daily_runs where user_id=me and day=p_day;
 return lumen_commands.daily_run_json(r)||jsonb_build_object('server_now',clock_timestamp(),'closes_at',closes,
  'resumed',r.operation_id<>p_operation_id or r.started_at<clock_timestamp()-interval '2 seconds');
end $$;

-- Droits inchangés, écrits explicitement : un compte connecté seulement.
revoke all on function public.lumen_daily_begin(text),public.lumen_daily_catchup_begin(date,text) from public,anon;
grant execute on function public.lumen_daily_begin(text),public.lumen_daily_catchup_begin(date,text) to authenticated;

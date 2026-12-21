-- #1393 · Le bilan de la semaine n'est plus marqué « vu » avant d'être affiché.
--
-- public.lumen_daily_recap() (#1015, #1101) choisit le bilan dû et le marque vu dans
-- la même requête. Le 21 décembre 2026, un compte a été marqué « semaine du 14 vue »
-- sans que le pop-up s'ouvre : une réponse perdue (page rechargée, délai dépassé,
-- changement de session) consommait le bilan pour de bon.
--
-- Désormais le client lit sans consommer (lumen_daily_recap_peek), puis accuse
-- réception une fois le bilan affiché, ou refusé par l'écran (lumen_daily_recap_seen).
-- L'accusé ne marque que le bilan encore dû, du même type et du même jour : il ne
-- peut ni sauter un bilan ni en effacer un autre. Le choix du bilan, les plateaux et
-- le filigrane restent ceux de #1101 ; lumen_daily_recap() garde son contrat pour les
-- applications déjà installées. Aucune table nouvelle, aucune donnée modifiée.
begin;

create or replace function lumen_commands.daily_recap_next(p_user uuid,p_claim boolean,p_kind text default null,p_day date default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare today date:=lumen_commands.daily_today();ack boolean:=p_kind is not null;
 last_day date;last_week date;closure_week date;seen lumen_commands.daily_recap_seen%rowtype;board jsonb;
begin
 if p_user is null then raise exception using errcode='42501',message='account_required';end if;
 if p_claim then
  insert into lumen_commands.daily_recap_seen(user_id) values(p_user) on conflict do nothing;
  select * into seen from lumen_commands.daily_recap_seen where user_id=p_user for update;
 else
  select * into seen from lumen_commands.daily_recap_seen where user_id=p_user;
 end if;
 select max(lumen_commands.daily_monday(r.day)) into closure_week from lumen_commands.daily_runs r
  where r.user_id=p_user and r.status='completed' and r.day>=lumen_commands.daily_week_chrono_start()
  and lumen_commands.daily_monday(r.day)<lumen_commands.daily_monday(today);
 if closure_week is not null and (seen.closure_monday is null or seen.closure_monday<closure_week)
  and clock_timestamp()>=lumen_commands.daily_week_closes_at(closure_week)
  and lumen_commands.daily_week_chrono_finalize(closure_week) then
  if ack and (p_kind<>'week_closure' or p_day is distinct from closure_week) then return null;end if;
  if p_claim then
   update lumen_commands.daily_recap_seen set closure_monday=closure_week,
    monday=greatest(coalesce(monday,closure_week),closure_week),day=greatest(coalesce(day,closure_week+6),closure_week+6) where user_id=p_user;
  end if;
  if ack then return jsonb_build_object('kind','week_closure','day',closure_week);end if;
  return jsonb_build_object('kind','week_closure','day',closure_week,'board',lumen_commands.daily_week_closure_board(p_user,closure_week));
 end if;
 select max(r.day) into last_day from lumen_commands.daily_runs r where r.user_id=p_user and r.status='completed'
  and r.day<today and lumen_commands.daily_closes_at(r.day)+interval '6 hours'<=clock_timestamp();
 if last_day is null then return null;end if;
 select max(r.day-(extract(isodow from r.day)::integer-1)) into last_week
  from lumen_commands.daily_runs r where r.user_id=p_user and r.status='completed' and r.day<=last_day
  and lumen_commands.daily_closes_at(r.day+(7-extract(isodow from r.day)::integer))+interval '6 hours'<=clock_timestamp();
 if last_week is not null and last_week<lumen_commands.daily_week_chrono_start() and (seen.monday is null or seen.monday<last_week) then
  board:=public.lumen_daily_week_board(last_week);
  if (board->>'final')::boolean then
   if ack and (p_kind<>'week' or p_day is distinct from last_week) then return null;end if;
   if p_claim then update lumen_commands.daily_recap_seen set monday=last_week,day=greatest(day,last_week+6) where user_id=p_user;end if;
   if ack then return jsonb_build_object('kind','week','day',last_week);end if;
   return jsonb_build_object('kind','week','day',last_week,'board',board);
  end if;
 end if;
 if seen.day is null or seen.day<last_day then
  if ack and (p_kind<>'day' or p_day is distinct from last_day) then return null;end if;
  if p_claim then update lumen_commands.daily_recap_seen set day=last_day where user_id=p_user;end if;
  if ack then return jsonb_build_object('kind','day','day',last_day);end if;
  return jsonb_build_object('kind','day','day',last_day,'board',public.lumen_daily_board(last_day));
 end if;
 return null;
end $$;

-- Contrat historique : choisir et marquer vu d'un seul geste (applications installées).
create or replace function public.lumen_daily_recap() returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 return lumen_commands.daily_recap_next(lumen_commands.daily_caller(),true);
end $$;

-- Lire le bilan dû sans le consommer : une réponse perdue ne coûte qu'une nouvelle lecture.
create or replace function public.lumen_daily_recap_peek() returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 return lumen_commands.daily_recap_next(lumen_commands.daily_caller(),false);
end $$;

-- Accusé de réception, après affichage : vrai si ce bilan était encore dû et l'est plus.
create or replace function public.lumen_daily_recap_seen(p_kind text,p_day date) returns boolean
language plpgsql security definer set search_path='' as $$
declare me uuid:=lumen_commands.daily_caller();
begin
 if p_kind is null or p_kind not in ('day','week','week_closure') or p_day is null then
  raise exception using errcode='22023',message='invalid_recap';
 end if;
 return lumen_commands.daily_recap_next(me,true,p_kind,p_day) is not null;
end $$;

revoke all on function lumen_commands.daily_recap_next(uuid,boolean,text,date) from public,anon,authenticated;
revoke all on function public.lumen_daily_recap(),public.lumen_daily_recap_peek(),public.lumen_daily_recap_seen(text,date) from public,anon;
grant execute on function public.lumen_daily_recap(),public.lumen_daily_recap_peek(),public.lumen_daily_recap_seen(text,date) to authenticated;

notify pgrst,'reload schema';
commit;

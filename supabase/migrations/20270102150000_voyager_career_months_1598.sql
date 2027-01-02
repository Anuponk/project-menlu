-- #1598 · XP du mois : lire aussi un mois passé.
--
-- Un paramètre facultatif de plus, `p_month` : sans lui, la réponse reste celle du mois en cours. Un mois va de son
-- premier jour à minuit, heure de Paris, au premier du mois suivant. Limites : du mois du premier reçu au mois en cours.
-- La réponse dit le mois lu (`month`) et le premier mois disponible (`firstMonth`) : l'écran en tire ses flèches.
-- Mêmes reçus, mêmes joueurs, mêmes droits. Un mois passé est recalculé, pas figé : un retrait ou un compte effacé
-- n'y figure plus. Aucune donnée n'est écrite.
-- Client plus ancien : ses quatre arguments nommés conviennent. Retour arrière : supprimer cette version, puis rejouer
-- `lumen_voyager_career` de 20270102140000.
begin;
set local lock_timeout='5s';
-- Une seule signature : deux versions rendraient l'appel ambigu.
drop function if exists public.lumen_voyager_career(uuid,text,integer,integer);
create or replace function public.lumen_voyager_career(p_expected_user_id uuid,p_scope text default 'career',p_offset integer default 0,p_limit integer default 13,p_month date default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 me uuid:=auth.uid(); v_off integer:=greatest(0,least(coalesce(p_offset,0),100000)); v_lim integer:=greatest(1,least(coalesce(p_limit,13),50));
 v_since timestamptz:=(select min(x.at) from (select min(r.recorded_at) at from lumen_commands.canonical_receipts r union all select min(r.recorded_at) from lumen_commands.legacy_receipts r) x);
 v_now date:=date_trunc('month',now() at time zone 'Europe/Paris')::date;
 v_first date:=least(v_now,coalesce(date_trunc('month',v_since at time zone 'Europe/Paris')::date,v_now));
 v_month date; v_from timestamptz; v_to timestamptz;
begin
 if me is null or me is distinct from p_expected_user_id then raise exception using errcode='42501',message='account mismatch'; end if;
 if not lumen_commands.career_open(me) then raise exception using errcode='42501',message='career_unavailable'; end if;
 if p_scope is null or p_scope not in ('career','month') then raise exception using errcode='22023',message='invalid scope'; end if;
 if p_scope='month' then
  v_month:=coalesce(date_trunc('month',p_month::timestamp)::date,v_now);
  if v_month not between v_first and v_now then raise exception using errcode='22023',message='invalid month'; end if;
  v_from:=v_month::timestamp at time zone 'Europe/Paris';
  v_to:=(v_month+interval '1 month') at time zone 'Europe/Paris';
 elsif p_month is not null then raise exception using errcode='22023',message='invalid month'; end if;
 return (with totals as (
   select c.user_id,sum(c.xp)::bigint xp from lumen_commands.career_credits() c where v_from is null or c.earned_at>=v_from and c.earned_at<v_to group by 1
  ), ranked as materialized (
   select t.user_id,t.xp,btrim(p.nickname) nickname,rank() over(order by t.xp desc) place,row_number() over(order by t.xp desc,t.user_id) pos
   from totals t join lumen.profiles p on p.user_id=t.user_id and p.nickname_ready and not p.ranking_opted_out
    join lumen_commands.ranking_members m on m.user_id=t.user_id and m.participating
   where lumen_commands.voyager_human(t.user_id)
  ), line as (
   select r.pos,jsonb_build_object('position',r.pos,'place',r.place,'nickname',r.nickname,'xp',r.xp,'mine',r.user_id=me) body,r.user_id=me mine from ranked r)
  select jsonb_build_object('scoringVersion',2,'scope',p_scope,'since',v_since,'from',v_from,'month',v_month,'firstMonth',case when v_month is not null then v_first end,
   'participants',(select count(*) from line),
   'top',coalesce((select jsonb_agg(l.body order by l.pos) from line l where l.pos<=3),'[]'),
   'rows',coalesce((select jsonb_agg(l.body order by l.pos) from line l where l.pos>v_off and l.pos<=v_off+v_lim),'[]'),
   'personal',(select l.body from line l where l.mine),
   'more',(select count(*) from line)>v_off+v_lim));
end $$;
revoke all on function public.lumen_voyager_career(uuid,text,integer,integer,date) from public,anon,service_role;
grant execute on function public.lumen_voyager_career(uuid,text,integer,integer,date) to authenticated;
notify pgrst,'reload schema';
commit;

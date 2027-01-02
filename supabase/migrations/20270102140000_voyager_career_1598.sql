-- #1598 · Classement de carrière : XP cumulés et XP du mois, joueurs humains seulement.
--
-- Autorité : les reçus de victoire (`canonical_receipts`, `legacy_receipts`), écrits par le serveur, datés par
-- lui et uniques par opération. Le solde d'XP de la sauvegarde n'est pas utilisé : un appareil peut le relever
-- (`reconcile_acquisitions` garde le plus grand). Le plancher « 10 par quête » des grades non plus.
-- Par compte et par quête : la première réussite (15, ou 10 avec indice) et le bonus (25) comptent une fois,
-- à leur première confirmation. Un rejeu, une grille remplacée ou une fusion ne crédite donc rien deux fois.
-- Mois : date de confirmation par le serveur, calendrier de Paris.
--
-- Un invité fusionné est effacé 30 jours plus tard avec ses reçus : ses XP prouvés sont copiés sur le compte,
-- avec leur date d'origine. Aucun solde, score, grade ni droit n'est modifié.
-- Ouverture : en pilote, le pilote seul. En mode « Ouvert à tous », `voyager_control.career` doit aussi être vrai.
-- Retour arrière : mettre le mode sur « Désactivé » ou supprimer `lumen_voyager_career`.
begin;
set local lock_timeout='5s';

alter table lumen_commands.voyager_control add column if not exists career boolean not null default false;

-- Comptes QA : la marque `lumen_qa` était oubliée, seule la capacité de test était lue.
create or replace function lumen_commands.voyager_human(p_user uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.users u where u.id=p_user and not coalesce(u.is_anonymous,false)
   and u.raw_app_meta_data->>'lumen_qa' is distinct from 'true')
  and not exists(select 1 from lumen.internal_capabilities c where c.user_id=p_user and c.capability='analytics_test_account')
$$;

create or replace function lumen_commands.career_open(p_user uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select lumen_commands.voyager_active(p_user) and exists(select 1 from lumen_commands.voyager_control c where c.mode='pilot' or c.career)
$$;

create table if not exists lumen_commands.career_merged_xp(
 user_id uuid not null references auth.users(id) on delete cascade,
 quest_id text not null,
 kind text not null check(kind in ('win','bonus')),
 xp integer not null check(xp in (10,15,25)),
 earned_at timestamptz not null,
 primary key(user_id,quest_id,kind));
alter table lumen_commands.career_merged_xp enable row level security;
revoke all on lumen_commands.career_merged_xp from public,anon,authenticated,service_role;

-- Crédits prouvés, un par compte, quête et nature. Sans argument : tous les comptes.
create or replace function lumen_commands.career_credits(p_user uuid default null)
returns table(user_id uuid,quest_id text,kind text,xp integer,earned_at timestamptz)
language sql stable security definer set search_path='' as $$
 with receipts as materialized (
  select r.user_id,r.request->>'questId' quest_id,r.recorded_at,r.request->'facts'->>'hintUsed'='true' hint,
   r.outcome->>'firstCompletion'='true' won,r.outcome->>'questPassed'='true' bonus
  from (select * from lumen_commands.canonical_receipts union all select * from lumen_commands.legacy_receipts) r
  where p_user is null or r.user_id=p_user
 ), credits as (
  select r.user_id,r.quest_id,'win' kind,case when r.hint then 10 else 15 end xp,r.recorded_at earned_at from receipts r where r.won
  union all select r.user_id,r.quest_id,'bonus',25,r.recorded_at from receipts r where r.bonus
  union all select m.* from lumen_commands.career_merged_xp m where p_user is null or m.user_id=p_user)
 select distinct on (c.user_id,c.quest_id,c.kind) c.* from credits c where c.quest_id is not null
 order by c.user_id,c.quest_id,c.kind,c.earned_at
$$;

create or replace function lumen_commands.career_follow_merge() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into lumen_commands.career_merged_xp as m(user_id,quest_id,kind,xp,earned_at)
  select new.account,c.quest_id,c.kind,c.xp,c.earned_at from lumen_commands.career_credits(new.guest) c
  on conflict(user_id,quest_id,kind) do update set xp=excluded.xp,earned_at=excluded.earned_at where excluded.earned_at<m.earned_at;
 return new;
 -- A guest's progress is never held back by this copy.
exception when others then raise warning 'career_follow_merge: %',sqlstate; return new;
end $$;
drop trigger if exists career_follow_merge on lumen_commands.guest_merges;
create trigger career_follow_merge after insert on lumen_commands.guest_merges
 for each row execute function lumen_commands.career_follow_merge();
-- Fusions déjà faites, tant que les reçus de l'invité existent encore.
insert into lumen_commands.career_merged_xp(user_id,quest_id,kind,xp,earned_at)
 select distinct on (g.account,c.quest_id,c.kind) g.account,c.quest_id,c.kind,c.xp,c.earned_at
 from lumen_commands.guest_merges g cross join lateral lumen_commands.career_credits(g.guest) c
 order by g.account,c.quest_id,c.kind,c.earned_at
 on conflict do nothing;

-- Une page du classement. Mêmes XP, même rang ; l'ordre d'affichage est stable sans départager.
create or replace function public.lumen_voyager_career(p_expected_user_id uuid,p_scope text default 'career',p_offset integer default 0,p_limit integer default 13)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 me uuid:=auth.uid(); v_off integer:=greatest(0,least(coalesce(p_offset,0),100000)); v_lim integer:=greatest(1,least(coalesce(p_limit,13),50));
 v_since timestamptz:=(select min(x.at) from (select min(r.recorded_at) at from lumen_commands.canonical_receipts r union all select min(r.recorded_at) from lumen_commands.legacy_receipts r) x);
 v_from timestamptz;
begin
 if me is null or me is distinct from p_expected_user_id then raise exception using errcode='42501',message='account mismatch'; end if;
 if not lumen_commands.career_open(me) then raise exception using errcode='42501',message='career_unavailable'; end if;
 if p_scope is null or p_scope not in ('career','month') then raise exception using errcode='22023',message='invalid scope'; end if;
 v_from:=case when p_scope='month' then date_trunc('month',now() at time zone 'Europe/Paris') at time zone 'Europe/Paris' end;
 return (with totals as (
   select c.user_id,sum(c.xp)::bigint xp from lumen_commands.career_credits() c where v_from is null or c.earned_at>=v_from group by 1
  ), ranked as materialized (
   select t.user_id,t.xp,btrim(p.nickname) nickname,rank() over(order by t.xp desc) place,row_number() over(order by t.xp desc,t.user_id) pos
   from totals t join lumen.profiles p on p.user_id=t.user_id and p.nickname_ready and not p.ranking_opted_out
    join lumen_commands.ranking_members m on m.user_id=t.user_id and m.participating
   where lumen_commands.voyager_human(t.user_id)
  ), line as (
   select r.pos,jsonb_build_object('position',r.pos,'place',r.place,'nickname',r.nickname,'xp',r.xp,'mine',r.user_id=me) body,r.user_id=me mine from ranked r)
  select jsonb_build_object('scoringVersion',2,'scope',p_scope,'since',v_since,'from',v_from,
   'participants',(select count(*) from line),
   'top',coalesce((select jsonb_agg(l.body order by l.pos) from line l where l.pos<=3),'[]'),
   'rows',coalesce((select jsonb_agg(l.body order by l.pos) from line l where l.pos>v_off and l.pos<=v_off+v_lim),'[]'),
   'personal',(select l.body from line l where l.mine),
   'more',(select count(*) from line)>v_off+v_lim));
end $$;

revoke all on function lumen_commands.voyager_human(uuid),lumen_commands.career_open(uuid),lumen_commands.career_credits(uuid),
 lumen_commands.career_follow_merge() from public,anon,authenticated,service_role;
revoke all on function public.lumen_voyager_career(uuid,text,integer,integer) from public,anon,service_role;
grant execute on function public.lumen_voyager_career(uuid,text,integer,integer) to authenticated;

-- Le client apprend dans sa lecture habituelle si le classement lui est ouvert.
do $patch$
declare src text:=replace(pg_get_functiondef('public.lumen_voyager(uuid)'::regprocedure),E'\r','');
 old constant text:='''invites'',lumen_commands.voyager_invites_open(),';
begin
 if strpos(src,'lumen_commands.career_open(me)')>0 then return; end if;
 if (length(src)-length(replace(src,old,'')))/length(old)<>1 then raise exception '#1598: lumen_voyager changed; review it'; end if;
 execute replace(src,old,old||'''career'',lumen_commands.career_open(me),');
end $patch$;

do $$
begin
 if to_regprocedure('lumen_privacy.policy_before_career_1598()') is null then
  alter function lumen_privacy.policy() rename to policy_before_career_1598;
 end if;
end $$;
create or replace function lumen_privacy.policy()
returns table(ns text,rel text,uid_col text,actor_col text,key_col text,action text)
language sql stable security definer set search_path='' as $$
 select * from lumen_privacy.policy_before_career_1598()
 union all values('lumen_commands','career_merged_xp','user_id',null::text,null::text,'delete')
$$;
revoke all on function lumen_privacy.policy(),lumen_privacy.policy_before_career_1598() from public,anon,authenticated,service_role;
select lumen_privacy.install_guards();
notify pgrst,'reload schema';
commit;

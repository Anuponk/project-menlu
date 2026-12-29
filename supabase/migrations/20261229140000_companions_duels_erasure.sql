-- #1545, #1547 · Les tables ajoutées le 29/12 entrent dans l'effacement et l'export.
--
-- Constat : `review_erasure` refuse tout effacement tant qu'une table de Lumen n'est pas
-- déclarée. Les migrations des compagnons et des duels en avaient créé sept sans le
-- faire : la suppression de compte échouait, sans rien effacer.
--   · quatre tables appartiennent à un joueur : effacées et exportées avec lui ;
--   · trois ne contiennent aucun joueur (noms, étalonnage agrégé, interrupteur).
begin;
set local lock_timeout='5s';

do $$ begin
 if to_regprocedure('lumen_privacy.policy_before_companions_1545()') is null then
  alter function lumen_privacy.policy() rename to policy_before_companions_1545;
 end if;
end $$;
create or replace function lumen_privacy.policy()
returns table(ns text,rel text,uid_col text,actor_col text,key_col text,action text)
language sql stable security definer set search_path='' as $$
 select * from lumen_privacy.policy_before_companions_1545()
 union all values
  ('lumen_commands','companions',null::text,null::text,null::text,'retain-rule'),
  ('lumen_commands','companion_control',null,null,null,'retain-rule'),
  ('lumen_commands','companion_calibration',null,null,null,'retain-rule'),
  ('lumen','player_refs','user_id',null,null,'delete'),
  ('lumen','challenge_preferences','user_id',null,null,'delete'),
  ('lumen','player_blocks','user_id',null,null,'delete'),
  ('lumen','virtual_duels','user_id',null,null,'delete')
$$;
revoke all on function lumen_privacy.policy(),lumen_privacy.policy_before_companions_1545() from public,anon,authenticated,service_role;

-- Un profil effacé quitte aussi les listes de blocage des autres, comme pour les amis (#35).
create or replace function lumen.player_blocks_forget_profile() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 delete from lumen.player_blocks where blocked_user_id=old.user_id;
 return old;
end $$;
revoke all on function lumen.player_blocks_forget_profile() from public,anon,authenticated,service_role;
drop trigger if exists player_blocks_forget_profile on lumen.profiles;
create trigger player_blocks_forget_profile after delete on lumen.profiles
 for each row execute function lumen.player_blocks_forget_profile();

-- Pose les gardes, puis rejoue tout le contrôle : un oubli annule cette migration.
select lumen_privacy.install_guards();
commit;

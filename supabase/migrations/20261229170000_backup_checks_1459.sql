-- #1459 · Le cockpit connaît la date de la dernière sauvegarde et de la dernière
-- restauration vérifiée.
--
-- Le workflow `cockpit-readings.yml` lit le résultat des passages de `lumen-backup.yml`
-- par l'API GitHub et l'envoie ici (même identité prouvée que les autres relevés, aucun
-- secret). Le workflow de sauvegarde lui-même ne change pas et n'écrit rien en base.
-- Additif et idempotent. Aucune donnée de joueur : un numéro de passage, une date, deux
-- résultats.
begin;
set local lock_timeout='5s';

create table if not exists lumen_cockpit.backup_checks(
 run_id bigint primary key check(run_id>0),
 finished_at timestamptz not null,
 -- L'archive chiffrée a été créée et déposée.
 archive boolean not null,
 -- Cette archive a été restaurée et contrôlée dans une base jetable.
 restore boolean not null,
 read_at timestamptz not null,
 check(archive or not restore)
);
alter table lumen_cockpit.backup_checks enable row level security;
revoke all on lumen_cockpit.backup_checks from public,anon,authenticated,service_role;

-- Un passage terminé. Relu plus tard, il garde le même résultat : faux si rien n'a changé.
create or replace function lumen_cockpit.store_backup_check(
 p_run_id bigint,p_finished_at timestamptz,p_archive boolean,p_restore boolean
) returns boolean language plpgsql security definer set search_path='' as $$
declare written integer;
begin
 if p_run_id is null or p_run_id<=0 or p_finished_at is null or p_archive is null or p_restore is null
    or (p_restore and not p_archive)
    or p_finished_at>clock_timestamp()+interval '5 minutes' or p_finished_at<clock_timestamp()-interval '120 days' then
  raise exception using errcode='22023',message='cockpit_invalid_reading';
 end if;
 insert into lumen_cockpit.backup_checks as b(run_id,finished_at,archive,restore,read_at)
 values(p_run_id,p_finished_at,p_archive,p_restore,clock_timestamp())
 on conflict(run_id) do update set finished_at=excluded.finished_at,archive=excluded.archive,
  restore=excluded.restore,read_at=excluded.read_at
 where (b.finished_at,b.archive,b.restore) is distinct from (excluded.finished_at,excluded.archive,excluded.restore);
 get diagnostics written=row_count;
 -- Les archives vivent 90 jours ; au-delà, la ligne ne prouve plus rien d'utilisable.
 delete from lumen_cockpit.backup_checks where finished_at<clock_timestamp()-interval '120 days';
 return written=1;
end $$;
create or replace function public.lumen_cockpit_store_backup_check_v1(
 p_run_id bigint,p_finished_at timestamptz,p_archive boolean,p_restore boolean
) returns boolean language sql security definer set search_path='' as $$
 select lumen_cockpit.store_backup_check(p_run_id,p_finished_at,p_archive,p_restore)
$$;
revoke all on function lumen_cockpit.store_backup_check(bigint,timestamptz,boolean,boolean),
 public.lumen_cockpit_store_backup_check_v1(bigint,timestamptz,boolean,boolean)
 from public,anon,authenticated,service_role;
grant execute on function public.lumen_cockpit_store_backup_check_v1(bigint,timestamptz,boolean,boolean) to service_role;

-- Lecture du cockpit. `runs`=0 : aucun relevé reçu, ce qui n'est pas « jamais sauvegardé ».
create or replace function public.lumen_admin_backup_checks()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform lumen_ops.require_incident_admin();
 return jsonb_build_object(
  'runs',(select count(*) from lumen_cockpit.backup_checks),
  'last_archive',(select max(finished_at) from lumen_cockpit.backup_checks where archive),
  'last_restore',(select max(finished_at) from lumen_cockpit.backup_checks where restore),
  'latest',(select jsonb_build_object('run_id',b.run_id,'finished_at',b.finished_at,'archive',b.archive,'restore',b.restore)
    from lumen_cockpit.backup_checks b order by b.finished_at desc,b.run_id desc limit 1),
  'read_at',(select max(read_at) from lumen_cockpit.backup_checks));
end $$;
revoke all on function public.lumen_admin_backup_checks() from public,anon;
grant execute on function public.lumen_admin_backup_checks() to authenticated;

notify pgrst,'reload schema';
commit;

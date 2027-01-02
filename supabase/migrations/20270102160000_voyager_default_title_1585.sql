-- « Voyageur céleste »: the most prestigious title shown by default (owner, 02/01/2027).
-- * Prestige: the highest level; at the same level, champion, podium, star master, duelist, star watcher,
--   explorer, challenger, ambassador, first light.
-- * `title_chosen`: the player showed another title or took it off. That choice stays for good; saving an
--   avatar is not one. A title already worn today was a choice and is kept.
-- * lumen_voyager is completed in place (#1598 already did so); lumen_voyager_equip is the one of 20270102120000
--   with this change only. Same answers, rights and levels.
-- An older client sends the title it received: nothing changes for it. Idempotent.
-- Rollback: set title_chosen=true everywhere, then run lumen_voyager_equip of 20270102120000 again.
begin;
set local lock_timeout='5s';
do $$begin
 if not exists(select 1 from pg_attribute where attrelid='lumen_commands.voyager_looks'::regclass and attname='title_chosen' and not attisdropped) then
  alter table lumen_commands.voyager_looks add column title_chosen boolean not null default false;
  update lumen_commands.voyager_looks set title_chosen=true where title is not null;
 end if;
end $$;

create or replace function lumen_commands.voyager_best_title(p_user uuid) returns text
language sql stable security definer set search_path='' as $$
 select s.track from lumen_commands.voyager_grants g join lumen_commands.voyager_steps s using(step_id)
 where g.user_id=p_user and s.kind='title'
 order by s.level desc,array_position(array['champion','podium','star_master','duelist','daily_watch','explorer','challenger','ambassador','first_light'],s.track) limit 1
$$;
revoke all on function lumen_commands.voyager_best_title(uuid) from public,anon,authenticated,service_role;

-- Only these lines are added to the function in place, whatever earlier migrations put in it.
do $patch$
declare src text:=replace(pg_get_functiondef('public.lumen_voyager(uuid)'::regprocedure),E'\r','');
 at_end constant text:=' return jsonb_build_object(''v'',1,''active'',true,';
 added constant text:=$add$ -- The most prestigious title is shown until the player decides.
 update lumen_commands.voyager_looks l set title=b.track from (select lumen_commands.voyager_best_title(me) track) b
  where l.user_id=me and not l.title_chosen and l.title is distinct from b.track;
$add$;
begin
 if position('voyager_best_title' in src)>0 then return; end if;
 if array_length(string_to_array(src,at_end),1)<>2 then raise exception 'lumen_voyager: unexpected source'; end if;
 execute replace(src,at_end,added||at_end);
end $patch$;

create or replace function public.lumen_voyager_equip(p_expected_user_id uuid,p_guardian text,p_frame text,p_halo text,p_title text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if me is null or me is distinct from p_expected_user_id then raise exception using errcode='42501',message='account mismatch';end if;
 if not lumen_commands.voyager_active(me) then raise exception using errcode='42501',message='voyager_unavailable';end if;
 if (select count(*) from (values('guardian',p_guardian),('frame',p_frame),('halo',p_halo)) w(slot,item)
   join lumen_commands.voyager_items i on i.slot=w.slot and i.item_id=w.item
   where i.step_id is null or exists(select 1 from lumen_commands.voyager_grants g where g.user_id=me and g.step_id=i.step_id))<>3
  or p_title is not null and not exists(select 1 from lumen_commands.voyager_grants g join lumen_commands.voyager_steps s using(step_id)
   where g.user_id=me and s.kind='title' and s.track=p_title) then
  raise exception using errcode='22023',message='voyager_locked';end if;
 insert into lumen_commands.voyager_looks as l(user_id,guardian,frame,halo,title,caught_up,chosen,title_chosen) values(me,p_guardian,p_frame,p_halo,p_title,true,true,p_title is not null)
  on conflict(user_id) do update set guardian=excluded.guardian,frame=excluded.frame,halo=excluded.halo,title=excluded.title,caught_up=true,chosen=true,title_chosen=l.title_chosen or l.title is distinct from excluded.title,updated_at=clock_timestamp();
 return jsonb_build_object('guardian',p_guardian,'frame',p_frame,'halo',p_halo,'title',p_title);
end $$;

-- Players who already opened it: shown at once, without waiting for their next visit.
update lumen_commands.voyager_looks l set title=lumen_commands.voyager_best_title(l.user_id)
 where not l.title_chosen and l.title is distinct from lumen_commands.voyager_best_title(l.user_id);
commit;

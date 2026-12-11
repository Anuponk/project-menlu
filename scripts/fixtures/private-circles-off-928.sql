-- #928: private circles switched off on the real migrated schema. While the switch is
-- off every circle RPC refuses before reading anything and no row is touched; switched
-- on again, the same circle, members, invitation and link are back. Friends are not
-- concerned. Disposable fixture (invented identities), rolled back.
begin;
do $$
declare
 ana constant uuid:='00000000-0000-4000-8000-000000928001';   -- owner
 ben constant uuid:='00000000-0000-4000-8000-000000928002';   -- friend of Ana, member
 cleo constant uuid:='00000000-0000-4000-8000-000000928003';  -- friend of Ana, invited
 dan constant uuid:='00000000-0000-4000-8000-000000928004';   -- outsider
 nonick constant uuid:='00000000-0000-4000-8000-000000928005';-- account without nickname
 circle uuid;x jsonb;inv uuid;tok text;link uuid;q text;rev integer;f record;u uuid;call text;
 before jsonb;after jsonb;friends_before jsonb;
begin
 -- Shipped state: the switch exists and is off; a missing row also reads as off.
 assert (select enabled from lumen_commands.feature_flags where name='private_circles') is false,'the switch ships off';
 assert not lumen.circles_open(),'circles are closed';
 assert not has_function_privilege('anon','lumen.circle_caller()','execute')
  and not has_function_privilege('authenticated','lumen.circle_caller()','execute')
  and not has_function_privilege('authenticated','lumen.circles_open()','execute'),'the guard is not callable by players';
 assert not has_function_privilege('anon','public.lumen_circle_list()','execute'),'anon still cannot call circle RPCs';
 -- Every circle RPC goes through the guard, none keeps the unguarded caller check.
 for f in select p.oid::regprocedure::text as sig,pg_get_functiondef(p.oid) as def from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname like 'lumen\_circle\_%' escape '\' loop
  assert position('lumen.circle_caller()' in f.def)>0 and position('lumen.social_caller()' in f.def)=0,'unguarded circle RPC: '||f.sig;
 end loop;
 assert (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname like 'lumen\_circle\_%' escape '\')=14,'the fourteen circle RPCs are covered';

 insert into auth.users(id) values(ana),(ben),(cleo),(dan),(nonick);
 insert into lumen.profiles(user_id,nickname) values(ana,'Ana928'),(ben,'Ben928'),(cleo,'Cleo928'),(dan,'Dan928');
 insert into lumen.social_friend_edges(user_id,friend_user_id,state) values
  (ana,ben,'friends'),(ben,ana,'friends'),(ana,cleo,'friends'),(cleo,ana,'friends');

 -- Circles as they were used before the decision: opened for the setup only.
 update lumen_commands.feature_flags set enabled=true where name='private_circles';
 perform set_config('request.jwt.claim.sub',ana::text,true);
 circle:=(public.lumen_circle_create('Famille 928')->>'id')::uuid;
 perform public.lumen_circle_invite_friend(circle,'Ben928');
 perform public.lumen_circle_invite_friend(circle,'Cleo928');
 x:=public.lumen_circle_link_create(circle);
 tok:=x->>'token';
 select id into link from lumen.circle_links where circle_id=circle;
 assert tok ~ '^[0-9a-f]{64}$','a private link exists';
 perform set_config('request.jwt.claim.sub',ben::text,true);
 inv:=(public.lumen_circle_list()->'invitations'->0->>'id')::uuid;
 assert public.lumen_circle_respond(inv,true)->>'state'='joined','Ben joined';
 perform set_config('request.jwt.claim.sub',cleo::text,true);
 inv:=(public.lumen_circle_list()->'invitations'->0->>'id')::uuid;
 select quest_id,grid_revision into q,rev from lumen_commands.quest_rules order by quest_id limit 1;
 perform set_config('request.jwt.claim.sub',ana::text,true);
 friends_before:=public.lumen_friend_list();
 select jsonb_build_object(
  'circles',(select jsonb_agg(to_jsonb(c) order by c.id) from lumen.circles c),
  'members',(select jsonb_agg(to_jsonb(m) order by m.user_id) from lumen.circle_members m where m.circle_id=circle),
  'invites',(select jsonb_agg(to_jsonb(i) order by i.id) from lumen.circle_invites i where i.circle_id=circle),
  'links',(select jsonb_agg(to_jsonb(l) order by l.id) from lumen.circle_links l where l.circle_id=circle)) into before;
 assert jsonb_array_length(before->'members')=2 and jsonb_array_length(before->'invites')=1 and jsonb_array_length(before->'links')=1,'setup: two members, one invitation, one link';

 -- Switched off: every operation is refused the same way for the owner, a member, an
 -- invited friend, an outsider and an account without nickname.
 update lumen_commands.feature_flags set enabled=false where name='private_circles';
 foreach u in array array[ana,ben,cleo,dan,nonick] loop
  perform set_config('request.jwt.claim.sub',u::text,true);
  foreach call in array array[
   'select public.lumen_circle_list()',
   'select public.lumen_circle_create(''Autre 928'')',
   format('select public.lumen_circle_rename(%L,''Renomme'')',circle),
   format('select public.lumen_circle_delete(%L)',circle),
   format('select public.lumen_circle_leave(%L)',circle),
   format('select public.lumen_circle_remove_member(%L,''Ben928'')',circle),
   format('select public.lumen_circle_detail(%L)',circle),
   format('select public.lumen_circle_invite_friend(%L,''Cleo928'')',circle),
   format('select public.lumen_circle_respond(%L,true)',inv),
   format('select public.lumen_circle_respond(%L,false)',inv),
   format('select public.lumen_circle_link_create(%L)',circle),
   format('select public.lumen_circle_link_revoke(%L,%L)',circle,link),
   format('select public.lumen_circle_link_preview(%L)',tok),
   format('select public.lumen_circle_link_join(%L)',tok),
   format('select public.lumen_circle_board(%L,%L,%s)',circle,q,rev)] loop
   begin
    execute call;
    raise exception 'allowed while circles are off: % as %',call,u;
   exception when raise_exception then
    if sqlerrm<>'circles_disabled' then raise;end if;
   end;
  end loop;
 end loop;
 -- A signed-out caller learns nothing more.
 perform set_config('request.jwt.claim.sub','',true);
 begin perform public.lumen_circle_link_preview(tok);raise exception 'guest previewed a link';
 exception when raise_exception then if sqlerrm<>'circles_disabled' then raise;end if;end;

 -- Nothing was written, deleted or expired by the refusals.
 select jsonb_build_object(
  'circles',(select jsonb_agg(to_jsonb(c) order by c.id) from lumen.circles c),
  'members',(select jsonb_agg(to_jsonb(m) order by m.user_id) from lumen.circle_members m where m.circle_id=circle),
  'invites',(select jsonb_agg(to_jsonb(i) order by i.id) from lumen.circle_invites i where i.circle_id=circle),
  'links',(select jsonb_agg(to_jsonb(l) order by l.id) from lumen.circle_links l where l.circle_id=circle)) into after;
 assert after=before,'circles, members, invitations and links are kept exactly';

 -- Friends are not concerned by the switch.
 perform set_config('request.jwt.claim.sub',ana::text,true);
 assert public.lumen_friend_list()=friends_before,'the friend list is unchanged while circles are off';

 -- A player's own rows are still erased with the account while circles are off.
 delete from lumen.circle_invites where recipient_user_id=cleo;
 assert not exists(select 1 from lumen.circle_invites where recipient_user_id=cleo),'an invited player can still be erased';
 assert (select count(*) from lumen_privacy.policy() where ns='lumen' and rel like 'circle%')=4,'the four circle tables stay under the erasure policy';

 -- Switched on again: the same circle, members and link are back, nothing to restore.
 update lumen_commands.feature_flags set enabled=true where name='private_circles';
 x:=public.lumen_circle_detail(circle);
 assert x->>'name'='Famille 928' and x->>'role'='owner' and jsonb_array_length(x->'members')=2
  and jsonb_array_length(x->'links')=1,'reactivation finds the circle as it was';
 perform set_config('request.jwt.claim.sub',dan::text,true);
 assert public.lumen_circle_link_preview(tok)->>'name'='Famille 928','the kept link works again';
 begin perform public.lumen_circle_detail(circle);raise exception 'outsider read detail after reactivation';
 exception when no_data_found then if sqlerrm<>'circle_not_found' then raise;end if;end;
 perform set_config('request.jwt.claim.sub',nonick::text,true);
 begin perform public.lumen_circle_list();raise exception 'no-nickname listed after reactivation';
 exception when insufficient_privilege then if sqlerrm<>'nickname_required' then raise;end if;end;

 -- A lost flag row is the safe state.
 delete from lumen_commands.feature_flags where name='private_circles';
 perform set_config('request.jwt.claim.sub',ana::text,true);
 begin perform public.lumen_circle_list();raise exception 'missing flag opened circles';
 exception when raise_exception then if sqlerrm<>'circles_disabled' then raise;end if;end;
end $$;
rollback;

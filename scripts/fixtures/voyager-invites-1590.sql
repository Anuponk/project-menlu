-- #1590: no invitation outside the « all » mode, even with a code that exists. Rolled back.
begin;
create or replace function pg_temp.act(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p_user::text, true), set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true)
$$;
do $$
declare
  boss constant uuid := '00000000-0000-4000-8000-000000159001';
  guest constant uuid := '00000000-0000-4000-8000-000000159002';
  fresh constant uuid := '00000000-0000-4000-8000-000000159003';
  kept constant uuid := '00000000-0000-4000-8000-000000159004';
  later constant uuid := '00000000-0000-4000-8000-000000159005';
  m text; r jsonb; refused boolean;
begin
  insert into auth.users(id, created_at, is_anonymous) values (boss, now() - interval '90 days', false), (guest, now(), true), (fresh, now(), false), (kept, now(), true), (later, now(), false);
  insert into lumen.profiles(user_id, nickname, nickname_ready) values (boss, 'Invite Boss', true), (fresh, 'Invite Neuf', true), (later, 'Invite Tard', true) on conflict (user_id) do update set nickname = excluded.nickname;
  -- A code and an arrival from before the correction.
  insert into lumen_commands.voyager_invites(user_id, code) values (boss, 'abcdef159001');
  insert into lumen_commands.voyager_referrals(invitee, sponsor) values (kept, boss);
  insert into lumen_commands.legacy_authority values (kept, 1, '{"solved":{"0":1}}'), (guest, 1, '{"solved":{"0":1}}') on conflict (user_id) do update set projection = excluded.projection;
  foreach m in array array['off', 'pilot'] loop
    update lumen_commands.voyager_control set mode = m, pilot_user = boss;
    perform pg_temp.act(boss);
    refused := false;
    begin perform public.lumen_voyager_invite(boss); exception when insufficient_privilege then refused := true; end;
    assert refused, m || ': no code, even one already made';
    r := public.lumen_voyager(boss);
    assert (r->>'active')::boolean = (m = 'pilot') and not coalesce((r->>'invites')::boolean, false), r::text;
    perform pg_temp.act(guest);
    perform public.lumen_voyager_referral('abcdef159001');
    perform pg_temp.act(fresh);
    perform public.lumen_voyager_referral('abcdef159001');
    assert (select count(*) = 1 and bool_and(invitee = kept and qualified_at is null) from lumen_commands.voyager_referrals where sponsor = boss), m || ': nothing recorded, nothing qualified';
  end loop;
  -- The guest signs up during the pilot: nothing is credited to anybody.
  insert into lumen_commands.guest_merges(guest, account) values (guest, fresh), (kept, later);
  assert (select count(*) = 1 and bool_and(invitee = kept) from lumen_commands.voyager_referrals where sponsor = boss), 'no row follows a sign-up';
  perform pg_temp.act(boss);
  assert not exists (select 1 from jsonb_array_elements(public.lumen_voyager(boss)->'steps') s where s->>'id' like 'ambassador%'), 'no title';
  -- Open to all: everything works again.
  update lumen_commands.voyager_control set mode = 'all';
  assert public.lumen_voyager_invite(boss) = 'abcdef159001' and (public.lumen_voyager(boss)->>'invites')::boolean, 'open';
  perform pg_temp.act(fresh);
  perform public.lumen_voyager_referral('abcdef159001');
  assert exists (select 1 from lumen_commands.voyager_referrals where invitee = fresh and sponsor = boss), 'recorded once open';
end $$;
rollback;
\echo voyager invites 1590: ok

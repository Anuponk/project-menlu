-- Disposable PostgreSQL only; synthetic account. #876 follow-up: the guest progress
-- handed to a new account is erased and exported with it.
begin;
do $$
declare
  a constant uuid := '00000000-0000-4000-8000-000000008764';
  report jsonb;
begin
  insert into auth.users(id, email_confirmed_at) values (a, null);
  assert public.lumen_guest_handoff_bind(a, '{"solved":{"0":1},"badges":{}}');
  assert exists(select 1 from lumen_privacy.policy() where ns = 'lumen_commands' and rel = 'guest_signup_handoffs'
    and uid_col = 'owner' and action = 'delete'), 'the handoff follows its account';
  assert not exists(
    select 1 from pg_class c join pg_namespace s on s.oid = c.relnamespace
    where (s.nspname in ('lumen','lumen_commands') or (s.nspname = 'public' and c.relname like 'lumen\_%' escape '\'))
      and c.relkind in ('r','p','v','m','f')
      and not exists(select 1 from lumen_privacy.policy() p where p.ns = s.nspname and p.rel = c.relname)
  ), 'every Lumen table is in the erasure policy';
  report := lumen_privacy.review_erasure(a, array[]::text[]);
  assert (report->'tables'->'lumen_commands.guest_signup_handoffs'->>'rows')::integer = 1, 'erasure counts the handoff';
  assert exists(select 1 from pg_trigger where tgrelid = 'lumen_commands.guest_signup_handoffs'::regclass
    and tgname = 'lumen_erasure_guard'), 'an erased account cannot receive a handoff';
  assert not has_function_privilege('anon', 'lumen_privacy.policy()', 'execute');
  assert not has_function_privilege('authenticated', 'lumen_privacy.policy()', 'execute');
  raise notice 'guest handoff privacy (#876): in the erasure policy, counted, guarded';
end $$;
rollback;

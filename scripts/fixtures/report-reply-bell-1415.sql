-- Disposable PostgreSQL only; invented identities, rolled back. #1415: the summary read
-- of « Mes signalements » also gives the date of the latest unread answer (the id of the
-- bell notification), still without any item, and nothing once the answers are read.
begin;
do $$
declare
 player constant uuid := '00000000-0000-4000-8000-000000014151';
 other constant uuid := '00000000-0000-4000-8000-000000014152';
 mine jsonb; t1 timestamptz := now() - interval '2 hours'; t2 timestamptz := now() - interval '1 hour';
begin
 insert into auth.users(id) values (player), (other) on conflict do nothing;
 insert into lumen.feedback(id, user_id, kind, message, status, created_at, answered_at, player_read_at) values
  (9141501, player, 'bug', 'a', 'answered', now() - interval '3 hours', t1, null),
  (9141502, player, 'bug', 'b', 'answered', now() - interval '3 hours', t2, null),
  (9141503, player, 'idea', 'c', 'new', now() - interval '3 hours', null, null),
  (9141504, other, 'bug', 'd', 'answered', now() - interval '3 hours', now(), null);
 perform set_config('request.jwt.claim.sub', player::text, true);
 mine := public.lumen_my_feedback(null, null, true);
 assert (mine ->> 'unread')::int = 2 and jsonb_array_length(mine -> 'items') = 0, 'summary: count only ' || mine::text;
 assert (mine ->> 'latest_answer_at')::timestamptz = t2, 'latest unread answer of this player only ' || mine::text;
 -- Opening the list marks the answers read: the summary names no answer any more.
 perform public.lumen_my_feedback(null, null, false, true);
 mine := public.lumen_my_feedback(null, null, true);
 assert (mine ->> 'unread')::int = 0 and mine -> 'latest_answer_at' = 'null'::jsonb, mine::text;
 -- A new answer later gives a new date, so a new notification.
 update lumen.feedback set answered_at = now() + interval '1 second' where id = 9141501;
 mine := public.lumen_my_feedback(null, null, true);
 assert (mine ->> 'unread')::int = 1 and (mine ->> 'latest_answer_at')::timestamptz > t2, mine::text;
 -- The full read keeps its shape.
 mine := public.lumen_my_feedback(null, null, false, false);
 assert jsonb_array_length(mine -> 'items') = 3 and mine ? 'latest_answer_at', mine::text;
end $$;
do $$begin
 assert has_function_privilege('anon', 'public.lumen_my_feedback(text,text[],boolean,boolean)', 'execute');
 assert has_function_privilege('authenticated', 'public.lumen_my_feedback(text,text[],boolean,boolean)', 'execute');
end $$;
rollback;

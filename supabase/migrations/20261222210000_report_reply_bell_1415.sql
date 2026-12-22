-- #1415: an answer to one's report is announced in the bell. The existing summary read
-- (p_summary, at most once every 10 minutes) also returns the date of the latest unread
-- answer, so the notification has a stable id and date without any other call.
-- Same body as 20261126200000_assistance_loop_chantier_e.sql otherwise; grants unchanged.
begin;
create or replace function public.lumen_my_feedback(
  p_anonymous_id text default null, p_refs text[] default null,
  p_summary boolean default false, p_mark_read boolean default false)
returns jsonb
language plpgsql security definer set search_path=''
as $$
declare v_refs text[] := (select array_agg(r) from (select r from unnest(coalesce(p_refs, '{}'::text[])) r
                            where r ~ '^[A-Za-z0-9_-]{16,64}$' limit 20) s);
        v_items jsonb; v_unread integer; v_latest timestamptz;
begin
  if auth.uid() is null and coalesce(cardinality(v_refs), 0) = 0 then
    return jsonb_build_object('unread', 0, 'items', '[]'::jsonb);
  end if;
  with mine as (
    select f.* from lumen.feedback f
     where f.created_at > now() - interval '365 days'
       and lumen_commands.feedback_owned(f, p_anonymous_id, v_refs)
     order by f.created_at desc limit 20)
  select count(*) filter (where answered_at is not null and answered_at > coalesce(player_read_at, '-infinity')),
         -- #1415: the date of the latest unread answer names the bell notification.
         max(answered_at) filter (where answered_at is not null and answered_at > coalesce(player_read_at, '-infinity')),
         case when p_summary then '[]'::jsonb else coalesce(jsonb_agg(jsonb_build_object(
           'id', id, 'kind', kind, 'status', status, 'created_at', created_at, 'message', message,
           'answered_at', answered_at,
           'unread', answered_at is not null and answered_at > coalesce(player_read_at, '-infinity'),
           'thread', (select coalesce(jsonb_agg(jsonb_build_object('by', m ->> 'by', 'body', m ->> 'body', 'at', m ->> 'at')), '[]'::jsonb)
                        from jsonb_array_elements(thread) m))
           order by created_at desc), '[]'::jsonb) end
    into v_unread, v_latest, v_items from mine;
  if p_mark_read and not p_summary then
    update lumen.feedback f set player_read_at = now()
     where f.answered_at is not null and f.answered_at > coalesce(f.player_read_at, '-infinity')
       and f.created_at > now() - interval '365 days'
       and lumen_commands.feedback_owned(f, p_anonymous_id, v_refs);
  end if;
  return jsonb_build_object('unread', v_unread, 'latest_answer_at', v_latest, 'items', v_items);
end $$;
revoke all on function public.lumen_my_feedback(text, text[], boolean, boolean) from public;
grant execute on function public.lumen_my_feedback(text, text[], boolean, boolean) to anon, authenticated, service_role;
notify pgrst, 'reload schema';
commit;

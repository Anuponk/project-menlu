-- #1412 · The report alert names the player, the problem and who sent it, within the owner's
-- limits, and forgets the player's details once the report is erased. Runs after the #1383
-- fixture on the same chain, then the migration applied twice.
\set ON_ERROR_STOP on
create table if not exists lumen.profiles(user_id uuid primary key, nickname text);
alter table lumen.feedback add column if not exists app_version text;
do $$
declare
  player constant uuid := '00000000-0000-4000-8000-000000014121';
  r jsonb; report bigint; n integer; long text := repeat('é', 150) || E'\n\t' || repeat('x', 150);
begin
  select count(*) into n from pg_trigger where tgrelid='lumen.feedback'::regclass and tgname in ('lumen_feedback_admin_mail','lumen_feedback_admin_mail_forget');
  if n<>2 then raise exception '#1412: % triggers instead of two', n; end if;
  insert into lumen.profiles values (player, 'Loutre') on conflict do nothing;

  -- A signed-in player writes a report during a quest.
  insert into lumen.feedback(user_id,kind,message,context,client_ref,app_version)
   values (player,'bug',long,'{"surface":"menu","quest_ordinal":12,"quest_id":"planned-real-04-q09","adventure":"real-adventure-04","session_id":"s-secret","app_version":"9.9.9"}','m-1412',
           '1.42.0+142') returning id into report;
  select payload into r from lumen_commands.activity_mail where kind='feedback' and source_id=report::text;
  if r->>'origin'<>'manual' or r->>'nickname'<>'Loutre' or (r->>'account')::boolean is not true
     or (r->>'quest_ordinal')::int<>12 or r->>'quest_id'<>'planned-real-04-q09' or r->>'adventure'<>'real-adventure-04'
     or r->>'app_version'<>'1.42.0+142' then
    raise exception '#1412: wrong details %', r;
  end if;
  if char_length(r->>'excerpt')<>200 or r->>'excerpt' ~ '[[:cntrl:]]' or left(r->>'excerpt',150)<>repeat('é',150) then
    raise exception '#1412: excerpt not bounded to one clean line of 200 characters: %', r->>'excerpt';
  end if;
  if r::text ~ '(s-secret|00000000-0000-4000-8000-000000014121|m-1412)' or r ? 'user_id' or r ? 'session_id' then
    raise exception '#1412: account id, session or reference in the alert: %', r;
  end if;

  -- The game's own diagnostic: automatic; a guest: no nickname, version from the context.
  insert into lumen.feedback(anonymous_id,kind,message,context,client_ref)
   values ('anon-1412','bug','[auto] sync_timeout x3','{"surface":"auto","app_version":"1.41.0+141"}','a-1412') returning id into report;
  select payload into r from lumen_commands.activity_mail where kind='feedback' and source_id=report::text;
  if r->>'origin'<>'auto' or (r->>'account')::boolean or r ? 'nickname' or r->>'app_version'<>'1.41.0+141' or r->>'excerpt'<>'[auto] sync_timeout x3' then
    raise exception '#1412: automatic guest report %', r;
  end if;
  if r::text ~ 'anon-1412' then raise exception '#1412: guest identifier in the alert'; end if;

  -- The start-up failure card; a malformed quest or version is dropped, never mailed.
  insert into lumen.feedback(anonymous_id,kind,message,context,client_ref)
   values ('anon-1412b','bug',null,'{"surface":"boot","quest_id":"<b>x</b>","app_version":"unknown"}','b-1412') returning id into report;
  select payload into r from lumen_commands.activity_mail where kind='feedback' and source_id=report::text;
  if r->>'origin'<>'boot' or r ? 'quest_id' or r ? 'app_version' or r ? 'excerpt' then
    raise exception '#1412: start-up card report %', r;
  end if;

  -- Erasing the report removes the player's details from the queue, sent or not.
  update lumen_commands.activity_mail set state='accepted' where kind='feedback' and source_id=(select id::text from lumen.feedback where client_ref='m-1412');
  delete from lumen.feedback where client_ref='m-1412';
  if exists(select 1 from lumen_commands.activity_mail where kind='feedback' and payload::text ~ '(Loutre|planned-real-04-q09|éééé)') then
    raise exception '#1412: erased report still detailed in the queue';
  end if;
  if not exists(select 1 from lumen_commands.activity_mail where kind='feedback' and payload ? 'reference' and payload ? 'category' and payload->>'origin'='manual' and not payload ? 'nickname') then
    raise exception '#1412: the erased alert lost its non-personal fields';
  end if;
  if has_function_privilege('authenticated','lumen_ops.forget_feedback_mail()','execute') or has_function_privilege('anon','lumen_ops.queue_feedback_mail()','execute') then
    raise exception '#1412: players can execute the queue functions';
  end if;
end $$;

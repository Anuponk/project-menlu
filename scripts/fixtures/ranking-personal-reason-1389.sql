-- #1389 : revu plus tard, le classement d'une grille dit pourquoi le dernier essai
-- terminé du joueur n'y a pas de place. Identités jetables ; tout est annulé.
\ir ../../supabase/migrations/20261222150000_ranking_personal_reason_1389.sql
\ir ../../supabase/migrations/20261222150000_ranking_personal_reason_1389.sql
begin;
create or replace function pg_temp.act(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p_user::text, true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'is_anonymous', false)::text, true)
$$;

do $$
declare
  a constant uuid := '00000000-0000-4000-8000-000000138901'; -- relancé une minute après un essai classé
  b constant uuid := '00000000-0000-4000-8000-000000138902'; -- victoire hors conditions officielles
  c constant uuid := '00000000-0000-4000-8000-000000138903'; -- résultat éligible confirmé
  d constant uuid := '00000000-0000-4000-8000-000000138904'; -- aucun essai terminé
  q text; rev integer; board jsonb; first timestamptz := clock_timestamp() - interval '10 minutes';
begin
  assert strpos(pg_get_functiondef('lumen_commands.ranking_board(text,integer)'::regprocedure), '1389-personal-reason') > 0;
  assert (select count(*) from regexp_matches(pg_get_functiondef('lumen_commands.ranking_board(text,integer)'::regprocedure), '1389-personal-reason', 'g')) = 1,
    'the patch is applied once';
  assert (select count(*) from regexp_matches(pg_get_functiondef('lumen_commands.competition_ranking(text,text,integer,date,text,integer,integer)'::regprocedure), '1389-personal-reason', 'g')) = 1,
    'the review read is patched once';
  insert into auth.users(id) values (a), (b), (c), (d);
  insert into lumen.profiles(user_id, nickname) values (a, 'Ana1389'), (b, 'Bo1389'), (c, 'Cy1389'), (d, 'Dee1389');
  insert into lumen_commands.ranking_members(user_id, nickname, participating)
    select user_id, nickname, true from lumen.profiles where nickname like '%1389';
  insert into lumen_commands.ranking_control(singleton, activated_at, automatic_after)
  values (true, now() - interval '1 day', now() - interval '1 day')
  on conflict (singleton) do update set activated_at = excluded.activated_at, automatic_after = excluded.automatic_after;
  select quest_id, grid_revision into q, rev from lumen_commands.quest_rules order by quest_id limit 1;

  -- 1. A : un essai classé commencé puis abandonné ; le suivant, une minute plus tard,
  --    est hors classement (15 minutes entre deux essais classés, #851) et gagné.
  perform pg_temp.act(a);
  assert lumen_commands.ranking_begin('r1389-a1', q, rev, first) ->> 'eligible' = 'true';
  assert lumen_commands.ranking_begin('r1389-a2', q, rev, first + interval '1 minute') ->> 'eligible' = 'false';
  -- Horloge jetable : la réponse de lumen_ranking_finish à cette victoire (#962).
  update lumen_commands.ranking_runs set counts = '{"hint":0,"verify":2}',
    result = jsonb_build_object('status', 'ineligible', 'questId', q, 'improved', false)
   where user_id = a and operation_id = 'r1389-a2';
  board := lumen_commands.ranking_board(q, rev);
  assert board -> 'personal' = 'null'::jsonb and board ->> 'personalReason' = 'cooldown', board::text;
  board := lumen_commands.competition_ranking('quest', q, rev, null, 'general', 0, 13);
  assert board -> 'personal' = 'null'::jsonb and board ->> 'personalReason' = 'cooldown', 'the review read gives the same reason: ' || board::text;
  assert not exists(select 1 from jsonb_array_elements(board -> 'rows') x where x ->> 'nickname' = 'Ana1389'), 'no place is invented';

  -- 2. B : essai classé, mais la victoire ne remplissait pas les conditions officielles.
  perform pg_temp.act(b);
  assert lumen_commands.ranking_begin('r1389-b1', q, rev, first) ->> 'eligible' = 'true';
  update lumen_commands.ranking_runs set counts = '{"hint":0,"verify":0}',
    result = jsonb_build_object('status', 'ineligible', 'questId', q, 'improved', false)
   where user_id = b and operation_id = 'r1389-b1';
  assert lumen_commands.ranking_board(q, rev) ->> 'personalReason' = 'not_qualifying';
  assert lumen_commands.competition_ranking('quest', q, rev, null, 'general', 0, 13) ->> 'personalReason' = 'not_qualifying';

  -- 3. C : un résultat éligible confirmé a sa place sans nouvelle partie, sans motif.
  perform pg_temp.act(c);
  assert lumen_commands.ranking_begin('r1389-c1', q, rev, first) ->> 'eligible' = 'true';
  insert into lumen_commands.ranking_scores(user_id, quest_id, grid_revision, seconds, penalty) values (c, q, rev, 151, 0);
  update lumen_commands.ranking_runs set counts = '{"hint":0,"verify":0}',
    result = jsonb_build_object('status', 'confirmed', 'questId', q, 'improved', true)
   where user_id = c and operation_id = 'r1389-c1';
  board := lumen_commands.ranking_board(q, rev);
  assert board #>> '{personal,nickname}' = 'Cy1389' and board #>> '{personal,score}' = '151', board::text;
  assert board -> 'personalReason' = 'null'::jsonb, 'a ranked player has no exclusion reason';
  -- Même avec un essai refusé plus récent : sa place reste, aucun motif n'est montré.
  assert lumen_commands.ranking_begin('r1389-c2', q, rev, first + interval '2 minutes') ->> 'eligible' = 'false';
  update lumen_commands.ranking_runs set result = jsonb_build_object('status', 'ineligible', 'questId', q, 'improved', false)
   where user_id = c and operation_id = 'r1389-c2';
  board := lumen_commands.ranking_board(q, rev);
  assert board #>> '{personal,score}' = '151' and board -> 'personalReason' = 'null'::jsonb;
  board := lumen_commands.competition_ranking('quest', q, rev, null, 'general', 0, 13);
  assert board #>> '{personal,score}' = '151' and board -> 'personalReason' = 'null'::jsonb, board::text;

  -- 4. D : aucun essai terminé (un essai commencé ne compte pas) : aucun motif.
  perform pg_temp.act(d);
  assert lumen_commands.ranking_begin('r1389-d1', q, rev, first) ->> 'eligible' = 'true';
  assert lumen_commands.ranking_board(q, rev) -> 'personalReason' = 'null'::jsonb;

  -- 5. Le motif est celui du dernier essai terminé de ce joueur, sur cette grille seulement.
  perform pg_temp.act(b);
  assert lumen_commands.ranking_begin('r1389-b2', q, rev, first + interval '1 minute') ->> 'eligible' = 'false';
  update lumen_commands.ranking_runs set result = jsonb_build_object('status', 'ineligible', 'questId', q, 'improved', false)
   where user_id = b and operation_id = 'r1389-b2';
  assert lumen_commands.ranking_board(q, rev) ->> 'personalReason' = 'cooldown', 'the latest finished run decides';
  perform pg_temp.act(a);
  assert lumen_commands.ranking_board((select quest_id from lumen_commands.quest_rules where quest_id <> q order by quest_id limit 1),
    (select grid_revision from lumen_commands.quest_rules where quest_id <> q order by quest_id limit 1)) -> 'personalReason' = 'null'::jsonb,
    'another grid has its own reason';

  -- 6. Les autres champs ne changent pas.
  board := lumen_commands.ranking_board(q, rev);
  assert board ? 'participating' and board ? 'withdrawn' and board ? 'realParticipants' and board ? 'top' and board ? 'rows';
  assert jsonb_array_length(board -> 'top') = 3, 'echoes still complete the podium';
  -- The other kinds of competition_ranking carry no such field.
  assert not (lumen_commands.competition_ranking('adventure', (select adventure_id from lumen_commands.ranking_groups limit 1), null, null, 'general', 0, 13) ? 'personalReason');
  raise notice '#1389 personal ranking reason: ok';
end $$;
rollback;

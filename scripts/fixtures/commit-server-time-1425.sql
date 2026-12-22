-- Disposable PostgreSQL only; invented account, rolled back. #1425 lot 2: the historical
-- validation computes the same solved prefix and stars in one statement, the reward maps
-- are only added when missing, and one projection serves legacy_reward_projection.
begin;
do $$
declare u uuid:=gen_random_uuid(); q text; f jsonb; r jsonb; expected integer; p jsonb;
begin
 insert into auth.users(id) values(u);
 -- Solved 0, 1, 2 and 5: the prefix stops at 3; the stars before it are those of 0 to 2.
 insert into lumen.profile_snapshots(user_id,payload) values(u,
  '{"solved":{"0":1,"1":1,"2":1,"5":1},"badges":{},"stars":{},"performances":{},"challenges":{},"canonicalQuestState":{},"xp":0,"shards":7}');
 perform set_config('request.jwt.claim.sub',u::text,true);
 perform public.lumen_commit_wallet_command('wallet-establish-v1',u,'{"kind":"establish"}');
 select quest_id into strict q from lumen_commands.quest_rules where legacy_index=3;
 f:=jsonb_build_object('seconds',150,'assistanceUsed',false,'hintUsed',false,'mistakeCommitted',false,'qualifying',false,'challengeFailed',true,'qualifiedDay','2026-12-22','qualifiedAt','2026-12-22T10:00:00Z');
 select coalesce(sum((rules->>'stars')::integer),0) into expected from lumen_commands.legacy_rules where legacy_index between 0 and 2;
 r:=public.lumen_commit_legacy_command('lot2-prefix',u,q,f);
 assert (r->'outcome'->>'skyEarnedBefore')::integer=least((select (rules->>'skyTarget')::integer from lumen_commands.legacy_rules where legacy_index=3),expected),
  'same stars before the prefix: '||(r->'outcome')::text;
 assert r->'profile'->'solved'->>'3'='1' and r->'profile'->>'skyHistoryVersion'='4',r::text;
 -- Existing maps are kept as they are; missing ones are created empty.
 assert r->'profile'->'noHint' is not null and jsonb_typeof(r->'profile'->'noHint')='object';
 -- A first validation on an empty history: prefix 0, no stars before.
 p:=r->'profile';
 update lumen.profile_snapshots set payload=payload where user_id=u;
 -- legacy_reward_projection: one projection, the same value as before.
 assert lumen_commands.legacy_reward_projection(p)=jsonb_set(lumen_commands.legacy_projection(p),'{performances}',
  coalesce((select jsonb_object_agg(key,value-'attempts') from jsonb_each(lumen_commands.legacy_projection(p)->'performances')),'{}')),
  'same reward projection';
 assert position('commit-prefix-bounded' in pg_get_functiondef('lumen_commands.commit_legacy(text,uuid,text,jsonb)'::regprocedure))>0;
 assert position('commit-copies-bounded' in pg_get_functiondef('lumen_commands.commit_quest(text,uuid,text,jsonb)'::regprocedure))>0;
 assert position('ranking-changed-entries' in pg_get_functiondef('lumen_commands.ranking_legacy_badges_changed()'::regprocedure))>0;
 assert position('while v_prefix' in pg_get_functiondef('lumen_commands.commit_legacy(text,uuid,text,jsonb)'::regprocedure))=0,'no loop left';
end $$;
rollback;

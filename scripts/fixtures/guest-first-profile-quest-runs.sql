-- Premier profil d'un invité avancé : ses quêtes réussies ne bloquent plus la création du
-- compte. Identités jetables ; tout est annulé à la fin.
begin;
do $$
declare
 a constant uuid:='00000000-0000-4000-8000-00000000f0a1';b constant uuid:='00000000-0000-4000-8000-00000000f0b1';
 c constant uuid:='00000000-0000-4000-8000-00000000f0c1';d constant uuid:='00000000-0000-4000-8000-00000000f0d1';
 plain text;revised text;revision integer;stars integer;guest jsonb;stored jsonb;entry jsonb;bad jsonb;next jsonb;
begin
 insert into auth.users(id,email_confirmed_at) values(a,now()),(b,null),(c,now()),(d,now());
 select quest_id,(rules->>'stars')::integer into strict plain,stars from lumen_commands.quest_rules
  where legacy_index is null and grid_revision<=1 order by quest_id limit 1;
 select quest_id,grid_revision into strict revised,revision from lumen_commands.quest_rules
  where legacy_index is null and grid_revision>1 order by quest_id limit 1;
 entry:=jsonb_build_object('solved',true,'stars',stars,
  'badges','{"autonomy":true,"speed":false,"noError":false,"mastery":false}'::jsonb,
  'performance','{"bestTime":95,"seconds":95,"assisted":false}'::jsonb,
  'runPerformance','{"version":3,"badges":{"autonomy":true,"speed":false,"noError":false,"mastery":false},"bestTime":95,"time":95,"stars":1,"attempts":2,"lastQualifiedDay":null,"lastQualifiedAt":null,"bestUnassistedTime":95}'::jsonb);
 guest:=jsonb_build_object('solved','{"0":1}'::jsonb,'badges','{}'::jsonb,'xp',45,'shards',4,'canonicalQuestState',
  jsonb_build_object(plain,entry,revised,entry||jsonb_build_object('gridRevision',revision)));

 -- Connexion Google ou même navigateur : le profil est créé tel que l'invité l'a laissé.
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform set_config('request.jwt.claims',json_build_object('sub',a,'is_anonymous',false)::text,true);
 stored:=public.lumen_initialize_profile(guest,a);
 assert stored=guest,'the first profile is exactly the guest progress: '||stored::text;
 assert (select count(*) from lumen_commands.quest_run_authority where user_id=a)=2;
 assert not exists(select 1 from lumen_commands.canonical_receipts where user_id=a)
  and not exists(select 1 from lumen.canonical_reward_events where user_id=a)
  and not exists(select 1 from lumen_commands.ranking_scores where user_id=a),'no receipt, reward or ranking is invented';
 -- Un second appel (autre onglet, réponse perdue) relit le profil, même avec une autre copie.
 assert public.lumen_initialize_profile(jsonb_set(guest,'{xp}','999'),a)=guest,'an existing profile always wins';
 -- Le garde continue de protéger ensuite ces quêtes, et une sauvegarde normale passe.
 next:=jsonb_set(guest,'{notes}','1');
 update lumen.profile_snapshots set payload=next where user_id=a;
 begin
  update lumen.profile_snapshots set payload=jsonb_set(next,array['canonicalQuestState',plain,'runPerformance','bestTime'],'1') where user_id=a;
  raise exception 'a client changed a protected run';
 exception when check_violation then assert sqlerrm='quest command required; preserve pending data',sqlerrm;end;

 -- Inscription par email : la progression transmise au serveur suit la même règle.
 assert public.lumen_guest_handoff_bind(b,guest);
 update auth.users set email_confirmed_at=now() where id=b;
 perform set_config('request.jwt.claim.sub',b::text,true);
 perform set_config('request.jwt.claims',json_build_object('sub',b,'is_anonymous',false)::text,true);
 assert public.lumen_initialize_profile_from_handoff(b)=guest,'the email signup keeps the same progress';
 assert not exists(select 1 from lumen_commands.guest_signup_handoffs where owner=b);

 -- Toujours refusés : quête inconnue, réinitialisée, ou grille d'une autre révision.
 perform set_config('request.jwt.claim.sub',c::text,true);
 for bad in select * from (values
   (jsonb_build_object('unknown-quest',entry)),
   (jsonb_build_object(plain,entry||'{"resetRevision":2}')),
   (jsonb_build_object(revised,entry||jsonb_build_object('gridRevision',revision-1))),
   (jsonb_build_object(revised,entry))) v(states) loop
  begin
   perform public.lumen_initialize_profile(jsonb_set(guest,'{canonicalQuestState}',bad),c);
   raise exception 'accepted: %',bad;
  exception when check_violation then assert sqlerrm='quest run authority missing',sqlerrm;end;
  assert not exists(select 1 from lumen_commands.quest_run_authority where user_id=c),'a refusal leaves nothing behind';
 end loop;

 -- Champs non interprétés, valeurs hors bornes : jamais promus en preuve.
 perform set_config('request.jwt.claim.sub',d::text,true);
 stored:=public.lumen_initialize_profile(jsonb_set(guest,'{canonicalQuestState}',jsonb_build_object(plain,
  entry||'{"forged":true,"stars":999,"badges":{"autonomy":true,"legendary":true}}')),d)->'canonicalQuestState'->plain;
 assert not stored ? 'forged' and not stored ? 'stars' and stored->'badges'='{"autonomy":true}'::jsonb,stored::text;

 assert not has_function_privilege('authenticated','lumen_commands.first_profile_quest_runs(uuid,jsonb)','execute')
  and not has_function_privilege('anon','lumen_commands.first_profile_quest_runs(uuid,jsonb)','execute');
 assert has_function_privilege('authenticated','public.lumen_initialize_profile(jsonb,uuid)','execute')
  and not has_function_privilege('anon','public.lumen_initialize_profile(jsonb,uuid)','execute');
 raise notice 'guest first profile: canonical quests adopted, refusals and guard verified';
end $$;
rollback;

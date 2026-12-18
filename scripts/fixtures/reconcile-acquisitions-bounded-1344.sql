-- #1344, disposable database only. Synthetic identities, real guards and commands.
-- The reconciliation written by the migration is compared with the former one, kept by
-- reconcile-acquisitions-reference-1344.sql: same answer, same error, same snapshot,
-- same authorities and same archives on varied profiles; then the cost on a large
-- profile with a catalogue of the size of production. Everything is rolled back.
begin;

-- Everything the reconciliation writes for one player, without clock columns.
create function pg_temp.acquisition_state(p_user uuid) returns jsonb language sql as $$
 select jsonb_build_object(
  'snapshot',(select payload from lumen.profile_snapshots where user_id=p_user),
  'legacy',(select jsonb_build_object('revision',revision,'projection',projection) from lumen_commands.legacy_authority where user_id=p_user),
  'runs',(select jsonb_object_agg(quest_id,jsonb_build_object('projection',projection,'reset',reset_info)) from lumen_commands.quest_run_authority where user_id=p_user),
  'archives',(select jsonb_agg(encode(digest,'hex') order by digest) from lumen_commands.acquisition_recovery_sources where user_id=p_user),
  'scores',(select jsonb_agg(to_jsonb(s) order by s.quest_id,s.grid_revision) from lumen_commands.ranking_scores s where s.user_id=p_user),
  'points',(select jsonb_agg(to_jsonb(q) order by q.quest_id) from lumen_commands.ranking_quest_points q where q.user_id=p_user));
$$;

-- Runs both functions from the same state. Returns what each answered and left, and
-- how long each took; the effects of the new one stay when p_keep is true.
create function pg_temp.reconcile_both(p_user uuid,p_expected jsonb,p_local jsonb,p_keep boolean,
 out former jsonb,out bounded jsonb,out former_ms numeric,out bounded_ms numeric) language plpgsql as $$
declare started timestamptz;answer jsonb;
begin
 begin
  started:=clock_timestamp();
  begin
   answer:=lumen_commands.reconcile_acquisitions_reference_1344(p_user,p_expected,p_local);
   former:=jsonb_build_object('answer',answer,'state',pg_temp.acquisition_state(p_user));
  exception when others then former:=jsonb_build_object('error',sqlstate,'message',sqlerrm);
  end;
  former_ms:=extract(epoch from clock_timestamp()-started)*1000;
  raise exception using errcode='LU344',message='former effects withdrawn';
 exception when sqlstate 'LU344' then null;
 end;
 begin
  started:=clock_timestamp();
  begin
   answer:=lumen_commands.reconcile_acquisitions(p_user,p_expected,p_local);
   bounded:=jsonb_build_object('answer',answer,'state',pg_temp.acquisition_state(p_user));
  exception when others then bounded:=jsonb_build_object('error',sqlstate,'message',sqlerrm);
  end;
  bounded_ms:=extract(epoch from clock_timestamp()-started)*1000;
  if not p_keep then raise exception using errcode='LU344',message='bounded effects withdrawn';end if;
 exception when sqlstate 'LU344' then null;
 end;
end $$;

-- A local copy drawn from a seed: recognised and unknown quests, legacy and canonical
-- identities, revised grids, valid and malformed values in every interpreted field.
create function pg_temp.local_copy(p_seed integer,p_quests text[],p_legacy integer[]) returns jsonb language plpgsql as $$
declare pick integer;n integer;states jsonb:='{}';solved jsonb:='{}';performances jsonb:='{}';entry jsonb;q text;k text;copy jsonb;
 function_seed integer:=p_seed;
begin
 for n in 1..18 loop
  pick:=abs(hashtext('quest'||function_seed||'-'||n));
  q:=case when pick%11=0 then 'unknown-1344-'||n else p_quests[1+pick%cardinality(p_quests)] end;
  entry:=jsonb_build_object('solved',(array['true','true','true','1','false','0','"yes"','null'])[1+(pick/7)%8]::jsonb);
  if (pick/3)%5<>0 then entry:=entry||jsonb_build_object('stars',(array['1','0','2','3','-1','1.5','99','"2"'])[1+(pick/13)%8]::jsonb);end if;
  if (pick/5)%4<>0 then entry:=entry||jsonb_build_object('badges',(array['{"speed":true}','{"noError":true,"autonomy":true}',
   '{"speed":true,"mastery":true,"noError":true,"autonomy":true}','{"speed":false,"future":1}','[]','"x"'])[1+(pick/17)%6]::jsonb);end if;
  if (pick/19)%3<>0 then entry:=entry||jsonb_build_object('performance',(array['{"seconds":30,"assisted":false,"bestTime":30}',
   '{"time":45,"bestTime":40,"attempts":3,"autoUsed":true}','{"time":20,"bestTime":20,"attempts":1,"lastQualifiedAt":"2026-11-03T10:00:00.000Z","lastQualifiedDay":"2026-11-03"}',
   '[]','7'])[1+(pick/23)%5]::jsonb);end if;
  if (pick/29)%3=0 then entry:=entry||jsonb_build_object('runPerformance',(array['{"time":25,"bestTime":22,"attempts":2,"version":3,"stars":1}',
   '{"time":60,"bestTime":60,"attempts":5,"badges":{"speed":true},"lastQualifiedAt":"2026-12-01T08:30:00.000Z","lastQualifiedDay":"2026-12-01"}','"x"'])[1+(pick/31)%3]::jsonb);end if;
  if (pick/37)%6=0 then entry:=entry||'{"futureLocal":{"keep":"archive only"}}';end if;
  states:=states||jsonb_build_object(q,case when (pick/41)%13=0 then '"not an object"'::jsonb else entry end);
 end loop;
 for n in 1..10 loop
  pick:=abs(hashtext('legacy'||function_seed||'-'||n));
  k:=case when pick%9=0 then (100000+n)::text else p_legacy[1+pick%cardinality(p_legacy)]::text end;
  if (pick/3)%3<>0 then solved:=solved||jsonb_build_object(k,(array['1','true','0','false','2'])[1+(pick/7)%5]::jsonb);end if;
  if (pick/5)%3<>0 then performances:=performances||jsonb_build_object(k,(array['{"time":37,"bestTime":37,"version":3,"attempts":2,"badges":{"noError":true}}',
   '{"time":90,"bestTime":15,"attempts":9,"autoUsed":true}','{"future":true}','[]','3'])[1+(pick/11)%5]::jsonb);end if;
 end loop;
 pick:=abs(hashtext('top'||function_seed));
 copy:=jsonb_build_object('solved',solved,'badges',(array['{}','{"recovered":1}','{"first":true,"second":0}'])[1+pick%3]::jsonb,
  'shards',999,'walletRevision',999,'futureLocal','{"uninterpreted":"preserve"}'::jsonb);
 if (pick/3)%5<>0 then copy:=copy||jsonb_build_object('canonicalQuestState',case when (pick/7)%17=0 then '[]'::jsonb else states end);end if;
 if (pick/5)%5<>0 then copy:=copy||jsonb_build_object('performances',case when (pick/11)%17=0 then '["x"]'::jsonb else performances end);end if;
 if (pick/13)%2=0 then copy:=copy||'{"stars":{"a":1,"b":0},"noHint":{"c":true},"historyBackup":{"d":1},"challenges":{"e":1}}';end if;
 if (pick/17)%2=0 then copy:=copy||'{"autonomySeen":true,"fullBadgeIntroSeen":1,"autoCrossUnlockSeen":0,"speedBadgeIntroSeen":"x"}';end if;
 copy:=copy||jsonb_build_object('xp',(array['0','120','5000','-4','1.5','"9"'])[1+(pick/19)%6]::jsonb,
  'skyScore',(array['0','7','298','1e3'])[1+(pick/23)%4]::jsonb,'autonomousWins',(array['0','3','12','-1','"2"'])[1+(pick/29)%5]::jsonb);
 if (pick/31)%3=0 then copy:=copy||jsonb_build_object('legacyAdventureAccess',(array['["real-adventure-02"]','["real-adventure-03","real-adventure-02",5]','{}'])[1+(pick/37)%3]::jsonb);end if;
 return copy;
end $$;

do $$
declare uid uuid;other uuid:=gen_random_uuid();seed integer;step integer;p jsonb;l jsonb;x record;f jsonb;
 quests text[];legacy integer[];commanded text[];held text;
 compared integer:=0;answered integer:=0;changed integer:=0;refused integer:=0;stale integer:=0;skipped_reset integer:=0;
begin
 -- Legacy and canonical identities, revised grids included: the reconciliation must
 -- leave those to the current quest command, in both functions.
 select array_agg(quest_id order by quest_id) into quests from (
  (select quest_id from lumen_commands.quest_rules where legacy_index is not null and grid_revision<=1 order by quest_id limit 14)
  union all (select quest_id from lumen_commands.quest_rules where legacy_index is null and grid_revision<=1 order by quest_id limit 14)
  union all (select quest_id from lumen_commands.quest_rules where grid_revision>1 order by quest_id limit 4)) pool;
 select array_agg(legacy_index order by legacy_index) into legacy from (
  select legacy_index from lumen_commands.quest_rules where legacy_index is not null order by legacy_index limit 16) pool;
 assert cardinality(quests)>=28 and cardinality(legacy)=16,'catalogue too small for the comparison';
 select array_agg(quest_id order by quest_id) into commanded from (
  select quest_id from lumen_commands.quest_rules where legacy_index is null and grid_revision<=1 order by quest_id limit 2) first_two;
 insert into auth.users values(other);
 f:='{"seconds":45,"assistanceUsed":false,"mistakeCommitted":true,"qualifying":true,"hintUsed":false,"challengeFailed":false,"qualifiedDay":"2026-10-24","qualifiedAt":"2026-10-24T10:00:00.000Z"}';
 for seed in 1..12 loop
  uid:=gen_random_uuid();
  insert into auth.users values(uid);
  perform set_config('request.jwt.claim.sub',uid::text,true);
  insert into lumen.profile_snapshots(user_id,payload) values(uid,'{"solved":{},"badges":{},"shards":10,"xp":0,"futureServer":{"keep":"exact"}}'::jsonb
   ||case when seed%3=0 then '{}'::jsonb else jsonb_build_object('canonicalQuestState',jsonb_build_object(quests[20],'{"solved":false,"futureStart":"keep"}'::jsonb)) end);
  perform public.lumen_commit_wallet_command('wallet-establish-v1',uid,'{"kind":"establish"}');
  -- Real quest commands give some players run authorities the reconciliation must keep.
  if seed%2=0 then
   perform public.lumen_commit_quest_command('before-1344-a-'||seed,uid,commanded[1],f);
   if seed%4=0 then perform public.lumen_commit_quest_command('before-1344-b-'||seed,uid,commanded[2],f);end if;
  end if;
  for step in 1..6 loop
   select payload into p from lumen.profile_snapshots where user_id=uid;
   l:=pg_temp.local_copy(seed*100+step,quests,legacy);
   -- The same copy again: a lost answer replayed changes nothing in either function.
   if step=4 then l:=pg_temp.local_copy(seed*100+3,quests,legacy);end if;
   -- A reset quest is held out of the reconciliation, in both functions.
   if step=5 then
    select quest_id into held from lumen_commands.quest_run_authority where user_id=uid and reset_info='{}' order by quest_id limit 1;
    if held is not null then
     update lumen_commands.quest_run_authority set reset_info='{"fixture":1344}' where user_id=uid and quest_id=held;
     l:=jsonb_set(l,array['canonicalQuestState'],coalesce(case when jsonb_typeof(l->'canonicalQuestState')='object' then l->'canonicalQuestState' end,'{}')
      ||jsonb_build_object(held,'{"solved":true,"stars":1,"badges":{"speed":true,"noError":true,"autonomy":true,"mastery":true},"runPerformance":{"time":1,"bestTime":1,"attempts":1}}'::jsonb));
     skipped_reset:=skipped_reset+1;
    end if;
   end if;
   x:=pg_temp.reconcile_both(uid,p,l,true);
   assert x.former is not distinct from x.bounded,format('seed %s step %s: former %s, bounded %s',seed,step,left(x.former::text,600),left(x.bounded::text,600));
   compared:=compared+1;
   if x.bounded ? 'error' then refused:=refused+1;
   else
    answered:=answered+1;
    if x.bounded->'state'->'snapshot' is distinct from p then changed:=changed+1;end if;
    if held is not null then
     assert x.bounded->'state'->'runs'->held->'projection' is not distinct from (select projection from lumen_commands.quest_run_authority where user_id=uid and quest_id=held),'reset quest untouched';
    end if;
   end if;
  end loop;
  held:=null;
  -- Refusals and the stale retry answer alike too.
  select payload into p from lumen.profile_snapshots where user_id=uid;
  l:=pg_temp.local_copy(seed*100+7,quests,legacy);
  x:=pg_temp.reconcile_both(uid,p||'{"stale":true}',l,false);
  assert x.former=x.bounded and x.bounded->'answer'='null'::jsonb,'stale expected profile';
  stale:=stale+1;
  x:=pg_temp.reconcile_both(other,p,l,false);
  assert x.former=x.bounded and x.bounded->>'error'='42501','foreign owner';
  x:=pg_temp.reconcile_both(uid,p,'{"solved":[],"badges":{}}',false);
  assert x.former=x.bounded and x.bounded->>'error'='22023','corrupt source';
 end loop;
 raise notice 'reconciliation compared % times: % answered (% changed the profile), % refused alike, % stale, % with a reset quest',
  compared,answered,changed,refused,stale,skipped_reset;
 assert compared=72 and changed>=30,'the comparison must mostly cover accepted recoveries';
 assert skipped_reset>=6,'the reset exclusion must be exercised';
end $$;

-- Cost on a large profile, with a catalogue of the size of production (9 880 rules).
insert into lumen_commands.quest_rules(quest_id,legacy_index,rules,grid_revision)
select 'bench-1344-q'||lpad(i::text,5,'0'),null,jsonb_build_object('bonus',null,'stars',1,'ordinal',100000+i,
 'questId','bench-1344-q'||lpad(i::text,5,'0'),'legacyIndex',null),0
from generate_series(1,9880-(select count(*)::integer from lumen_commands.quest_rules)) i;
do $$
declare uid uuid:=gen_random_uuid();p jsonb;l jsonb;later jsonb;x record;states jsonb;
begin
 assert (select count(*)=9880 from lumen_commands.quest_rules),'catalogue of the size of production';
 insert into auth.users values(uid);
 perform set_config('request.jwt.claim.sub',uid::text,true);
 insert into lumen.profile_snapshots(user_id,payload) values(uid,'{"solved":{},"badges":{},"shards":10,"xp":0}');
 perform public.lumen_commit_wallet_command('wallet-establish-v1',uid,'{"kind":"establish"}');
 select payload into p from lumen.profile_snapshots where user_id=uid;
 -- 1 235 solved canonical quests and the 296 legacy ones, as on the blocked account.
 select jsonb_object_agg(quest_id,jsonb_build_object('solved',true,'stars',1,
   'badges','{"speed":true,"mastery":false,"noError":true,"autonomy":true}'::jsonb,
   'performance',jsonb_build_object('time',40+i%50,'bestTime',30+i%40,'attempts',1+i%4,'autoUsed',false,
    'lastQualifiedAt','2026-11-0'||(1+i%9)||'T10:00:00.000Z','lastQualifiedDay','2026-11-0'||(1+i%9)),
   'runPerformance',jsonb_build_object('time',40+i%50,'bestTime',30+i%40,'attempts',1+i%4,'stars',1,'version',3,
    'badges','{"speed":true,"mastery":false,"noError":true,"autonomy":true}'::jsonb,
    'lastQualifiedAt','2026-11-0'||(1+i%9)||'T10:00:00.000Z','lastQualifiedDay','2026-11-0'||(1+i%9)),
   'history',repeat('x',120)))
  into states from (select quest_id,row_number() over(order by quest_id) i from lumen_commands.quest_rules
   where legacy_index is null and grid_revision<=1) numbered where i<=1235;
 l:=jsonb_build_object('solved',(select jsonb_object_agg(legacy_index::text,1) from lumen_commands.quest_rules where legacy_index is not null),
  'badges','{}'::jsonb,'performances',(select jsonb_object_agg(legacy_index::text,'{"time":50,"bestTime":40,"attempts":2}'::jsonb)
   from lumen_commands.quest_rules where legacy_index is not null),
  'canonicalQuestState',states,'xp',5000,'skyScore',300);
 assert octet_length(l::text)>750000,'large local copy';
 -- First synchronisation of the large copy: kept, it becomes the saved profile.
 x:=pg_temp.reconcile_both(uid,p,l,true);
 assert x.former is not distinct from x.bounded and not x.bounded ? 'error','large first recovery: '||left(x.bounded::text,300);
 raise notice 'large first recovery: former % ms, bounded % ms',round(x.former_ms),round(x.bounded_ms);
 assert x.bounded_ms<4000,'large first recovery far under the 8 s statement timeout: '||round(x.bounded_ms)||' ms';
 select payload into p from lumen.profile_snapshots where user_id=uid;
 assert octet_length(p::text)>600000 and (select count(*)>=1235 from lumen_commands.quest_run_authority where user_id=uid),'large saved profile';
 -- The blocked account: large saved profile, large local copy, five quests ahead.
 select l||jsonb_build_object('canonicalQuestState',(l->'canonicalQuestState')||jsonb_object_agg(quest_id,
   '{"solved":true,"stars":1,"badges":{"speed":true},"performance":{"time":33,"bestTime":33,"attempts":1}}'::jsonb))
  into later from (select quest_id from lumen_commands.quest_rules where legacy_index is null and grid_revision<=1
   and not (l->'canonicalQuestState') ? quest_id order by quest_id limit 5) more;
 x:=pg_temp.reconcile_both(uid,p,later,true);
 assert x.former is not distinct from x.bounded and not x.bounded ? 'error','large later recovery: '||left(x.bounded::text,300);
 raise notice 'large later recovery (5 quests ahead): former % ms, bounded % ms',round(x.former_ms),round(x.bounded_ms);
 assert x.bounded_ms<4000,'large later recovery far under the 8 s statement timeout: '||round(x.bounded_ms)||' ms';
 assert x.bounded_ms*4<x.former_ms,format('the catalogue no longer drives the cost: former %s ms, bounded %s ms',round(x.former_ms),round(x.bounded_ms));
 assert (select count(*) from jsonb_object_keys(x.bounded->'answer'->'profile'->'canonicalQuestState'))=1240,'the five quests ahead are saved';
 -- Nothing ahead any more: same answer, no write, still far under the timeout.
 select payload into p from lumen.profile_snapshots where user_id=uid;
 x:=pg_temp.reconcile_both(uid,p,later,false);
 assert x.former is not distinct from x.bounded and x.bounded->'answer'->'profile'=p,'large replay changes nothing';
 raise notice 'large replay with nothing ahead: former % ms, bounded % ms',round(x.former_ms),round(x.bounded_ms);
 assert x.bounded_ms<4000 and x.bounded_ms*4<x.former_ms,format('replay: former %s ms, bounded %s ms',round(x.former_ms),round(x.bounded_ms));
end $$;
rollback;

-- The rights of the function are those of the former one; the reference leaves.
do $$begin
 assert has_function_privilege('authenticated','lumen_commands.reconcile_acquisitions(uuid,jsonb,jsonb)','execute');
 assert not has_function_privilege('anon','lumen_commands.reconcile_acquisitions(uuid,jsonb,jsonb)','execute');
 assert not has_function_privilege('anon','public.lumen_reconcile_acquisitions(uuid,jsonb,jsonb)','execute');
 assert (select prosecdef and proconfig=array['search_path=""'] from pg_proc where oid='lumen_commands.reconcile_acquisitions(uuid,jsonb,jsonb)'::regprocedure);
end $$;
drop function lumen_commands.reconcile_acquisitions_reference_1344(uuid,jsonb,jsonb);

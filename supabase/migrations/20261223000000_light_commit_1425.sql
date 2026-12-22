-- #1425: a quest validation no longer sends the whole profile back to the phone.
-- The v1 commands answer with the full profile (up to ~860 KB for the largest accounts),
-- which the client ignores, and the client then downloads it a second time to verify it.
-- The light commands run exactly the same command (same podium wrapper, guards, receipts,
-- idempotence) and answer with the receipt, the SHA-256 of the stored profile and, when
-- the client proves which profile it holds (p_base_sha256 = digest of the stored profile
-- before the command), the changed entries only (lumen_commands.profile_delta, #1000).
-- The client installs the result only if its rebuilt profile has exactly that digest;
-- any doubt keeps today's verified full read. Additive; the v1 commands are unchanged.
begin;

create or replace function lumen_commands.light_commit(p_kind text,p_operation_id text,p_expected_user_id uuid,
 p_quest_id text,p_facts jsonb,p_base_sha256 text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare before jsonb; after jsonb; response jsonb; before_sha text; after_sha text;
begin
 if auth.uid() is null or p_expected_user_id is distinct from auth.uid()
 then raise exception using errcode='42501',message='profile account changed';end if;
 if p_base_sha256 is not null and p_base_sha256 !~ '^[0-9a-f]{64}$'
 then raise exception using errcode='22023',message='invalid profile digest';end if;
 select s.payload into before from lumen.profile_snapshots s where s.user_id=auth.uid();
 -- Same entry points as the v1 public commands: podium capture, guards and receipts.
 response:=case p_kind
  when 'quest' then lumen_commands.podium_commit_quest(p_operation_id,p_expected_user_id,p_quest_id,p_facts)
  when 'legacy' then lumen_commands.podium_commit_legacy(p_operation_id,p_expected_user_id,p_quest_id,p_facts)
 end;
 if response is null then raise exception using errcode='22023',message='invalid command kind';end if;
 select s.payload into after from lumen.profile_snapshots s where s.user_id=auth.uid();
 after_sha:=case when after is null then null else encode(sha256(convert_to(after::text,'UTF8')),'hex') end;
 if before is not null and p_base_sha256 is not null then
  before_sha:=encode(sha256(convert_to(before::text,'UTF8')),'hex');
 end if;
 return jsonb_build_object('version',2,
  'request',response->'request','outcome',response->'outcome','recordedAt',response->'recordedAt',
  'sha256',after_sha,
  -- Only against the exact profile the client holds; otherwise no patch and the client reads.
  'patch',case when after is not null and before_sha is not null and before_sha=p_base_sha256
               then lumen_commands.profile_delta(after,before) end);
end $$;
revoke all on function lumen_commands.light_commit(text,text,uuid,text,jsonb,text) from public,anon,authenticated,service_role;
grant execute on function lumen_commands.light_commit(text,text,uuid,text,jsonb,text) to authenticated;

-- Same RPC names, one more argument: PostgREST selects these overloads only when the
-- client sends p_base_sha256 (an older client keeps the four-argument commands).
create or replace function public.lumen_commit_quest_command(p_operation_id text,p_expected_user_id uuid,
 p_quest_id text,p_facts jsonb,p_base_sha256 text)
returns jsonb language sql security invoker set search_path='' as $$
 select lumen_commands.light_commit('quest',p_operation_id,p_expected_user_id,p_quest_id,p_facts,p_base_sha256);
$$;
create or replace function public.lumen_commit_legacy_command(p_operation_id text,p_expected_user_id uuid,
 p_quest_id text,p_facts jsonb,p_base_sha256 text)
returns jsonb language sql security invoker set search_path='' as $$
 select lumen_commands.light_commit('legacy',p_operation_id,p_expected_user_id,p_quest_id,p_facts,p_base_sha256);
$$;
revoke all on function public.lumen_commit_quest_command(text,uuid,text,jsonb,text),
 public.lumen_commit_legacy_command(text,uuid,text,jsonb,text) from public,anon;
grant execute on function public.lumen_commit_quest_command(text,uuid,text,jsonb,text),
 public.lumen_commit_legacy_command(text,uuid,text,jsonb,text) to authenticated;

notify pgrst,'reload schema';
commit;

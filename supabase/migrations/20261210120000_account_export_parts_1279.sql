-- #1279: the account-rights export of a very large account, in parts, never truncated.
--
-- lumen_privacy.export_account stops at 10,000 rows or 8 MiB and asks for a review
-- (LUMEN_EXPORT_BOUND_EXCEEDED_REVIEW_REQUIRED). An account that played thousands of
-- expansion quests, with its receipts and ledger, will reach it. This function returns
-- the same export in parts: the tables in the policy order, each table's rows in the
-- same order as the single export, cut every p_rows_per_part rows. The operator calls
-- parts 0 to parts - 1 in one REPEATABLE READ READ ONLY transaction; every part names
-- the snapshot it was read from and the row count of every table, so a part that does
-- not belong to the set is visible. A part over 8 MiB stops with the same review error
-- (call again with fewer rows per part): nothing is ever cut.
--
-- Additive and idempotent: one new function, operator session only (no API role). The
-- single export is unchanged. No player row is read outside an export, none is written.
-- Rollback: drop function lumen_privacy.export_account_part(uuid,text[],integer,integer).
begin;

create or replace function lumen_privacy.export_account_part(
 p_user_id uuid,p_verified_actors text[],p_part integer,p_rows_per_part integer default 10000
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 r record; predicate text; expression text; n bigint; total bigint:=0; parts bigint;
 first_row bigint; last_row bigint; low bigint; high bigint; report jsonb;
 tables jsonb:='{}'; counts jsonb:='{}'; rows_json jsonb; barrier jsonb;
 actors text[]:=coalesce(p_verified_actors,array[]::text[]); keys text[];
begin
 if auth.uid() is not null then
  raise exception using errcode='42501',message='Operator database session required';
 end if;
 if current_setting('transaction_read_only')<>'on'
  or current_setting('transaction_isolation') not in ('repeatable read','serializable') then
  raise exception using errcode='25000',message='LUMEN_EXPORT_REQUIRES_STABLE_READ_ONLY_TRANSACTION';
 end if;
 if p_rows_per_part is null or p_rows_per_part not between 1 and 10000 or p_part is null or p_part<0 then
  raise exception using errcode='22023',message='Invalid export bound';
 end if;
 report:=lumen_privacy.review_erasure(p_user_id,actors);
 keys:=array['u:'||p_user_id::text]||array(select 'a:'||a from unnest(actors) a);
 select coalesce(jsonb_agg(to_jsonb(e) order by e.kind,e.digest),'[]') into barrier
 from lumen_privacy.erased_identifiers e where e.owner_digest=lumen_privacy.fingerprint(p_user_id::text) or
  (e.kind='user' and e.digest=lumen_privacy.fingerprint(p_user_id::text))
  or (e.kind='actor' and e.digest in (select lumen_privacy.fingerprint(a) from unnest(actors) a))
  or (e.kind='key' and e.digest in (select lumen_privacy.fingerprint(k) from unnest(keys) k));
 first_row:=p_part::bigint*p_rows_per_part;
 last_row:=first_row+p_rows_per_part;
 for r in select * from lumen_privacy.policy() where action in ('delete','anonymize') order by ns,rel loop
  predicate:=lumen_privacy.scope_predicate(r.ns,r.rel,r.uid_col,r.actor_col,r.key_col);
  execute format('select count(*) from %I.%I t where %s',r.ns,r.rel,predicate) into n using p_user_id,actors,keys;
  if n<>(report->'tables'->(r.ns||'.'||r.rel)->>'rows')::bigint then
   raise exception 'LUMEN_EXPORT_VISIBILITY_REVIEW_REQUIRED';
  end if;
  counts:=counts||jsonb_build_object(r.ns||'.'||r.rel,n);
  -- The rows of this table that fall in this part, in the single export's order.
  low:=greatest(first_row-total,0);
  high:=least(last_row-total,n);
  if high>low then
   -- Same redactions as lumen_privacy.export_account.
   expression:='to_jsonb(t)';
   if r.ns='lumen_commands' and r.rel='support_access' then expression:='to_jsonb(t)-''actor''-''case_id''-''privacy_owner_id''';end if;
   if r.ns='lumen_commands' and r.rel='push_devices' then
    expression:='to_jsonb(t)-''endpoint''-''p256dh''-''auth_secret''';
   end if;
   if r.ns='public' and r.rel='lumen_push_subscriptions' then
    expression:='case when jsonb_typeof(to_jsonb(t)->''subscription'')=''object'' then jsonb_set(to_jsonb(t),''{subscription}'',(to_jsonb(t)->''subscription'')-''keys'') else to_jsonb(t) end';
   end if;
   execute format('select coalesce(jsonb_agg(x order by o),''[]'') from (select %s as x,row_number() over (order by to_jsonb(t)::text) as o from %I.%I t where %s) s where o>%s and o<=%s',
    expression,r.ns,r.rel,predicate,low,high) into rows_json using p_user_id,actors,keys;
   tables:=tables||jsonb_build_object(r.ns||'.'||r.rel,rows_json);
  end if;
  total:=total+n;
 end loop;
 parts:=greatest(1,(total+p_rows_per_part-1)/p_rows_per_part);
 if p_part>=parts then
  raise exception using errcode='22023',message='Invalid export part';
 end if;
 if octet_length(tables::text)+octet_length(barrier::text)>8388608 then
  raise exception using errcode='54000',message='LUMEN_EXPORT_BOUND_EXCEEDED_REVIEW_REQUIRED';
 end if;
 return jsonb_build_object('scope','Lumen only','formatVersion',2,'userId',p_user_id,
  'capturedAt',transaction_timestamp(),'snapshot',pg_current_snapshot()::text,
  'part',p_part,'parts',parts,'rowsPerPart',p_rows_per_part,'rows',total,'counts',counts,
  'tables',tables,'erasureBarrier',barrier,
  'thirdPartyReviewRequired',true,'omittedTechnicalFields',jsonb_build_array('push subscription.keys','push_devices.endpoint','push_devices.p256dh','push_devices.auth_secret','support_access.actor','support_access.case_id','support_access.privacy_owner_id'),
  'authIncluded',false,'restoreSupported',false);
end $$;
revoke all on function lumen_privacy.export_account_part(uuid,text[],integer,integer) from public,anon,authenticated,service_role;

commit;

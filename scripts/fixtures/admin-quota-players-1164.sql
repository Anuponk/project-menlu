-- Disposable PostgreSQL only; synthetic accounts, rolled back. #1164: limit blocks and
-- shop openings per player and per Paris day (repeats in a day and over days, both
-- kinds, origins, duplicates, midnight in Paris, measured zero versus day not covered,
-- internal accounts, paging, admin-only access, no identifier, same totals as #1044).
begin;
do $$
declare
 owner_ constant uuid:='00000000-0000-4000-8000-000001164001'; -- analytics_cockpit
 a constant uuid:='00000000-0000-4000-8000-000001164002';      -- « Vega »
 b constant uuid:='00000000-0000-4000-8000-000001164003';      -- « Orion »
 c constant uuid:='00000000-0000-4000-8000-000001164004';      -- no nickname
 d constant uuid:='00000000-0000-4000-8000-000001164005';      -- « Lyra », never blocked
 qa constant uuid:='00000000-0000-4000-8000-000001164006';     -- internal account
 today date:=(clock_timestamp() at time zone 'Europe/Paris')::date;
 d1 date; d2 date; r jsonb; s jsonb; conv jsonb; col jsonb; x jsonb; sent jsonb; i integer;
 at_ timestamptz;
begin
 d1:=today-1;d2:=today-2;
 delete from lumen_commands.commerce_events;
 insert into auth.users(id,created_at) values(owner_,now()-interval '60 days'),(a,now()-interval '30 days'),(b,now()-interval '30 days'),
  (c,now()-interval '30 days'),(d,now()-interval '30 days'),(qa,now()-interval '90 days');
 insert into lumen.internal_capabilities(user_id,capability) values(owner_,'analytics_cockpit'),(qa,'premium_preview');
 insert into lumen.profiles(user_id,nickname) values(a,'Vega'),(b,'Orion'),(d,'Lyra'),(qa,'Interne') on conflict (user_id) do update set nickname=excluded.nickname;

 -- Access: never anonymous, never a player, bounded parameters.
 assert not has_function_privilege('anon','public.lumen_admin_quota_players(integer,boolean,text,text,text,integer,integer)','EXECUTE');
 perform set_config('request.jwt.claim.sub',a::text,true);
 begin perform public.lumen_admin_quota_players();raise exception 'a player read the table';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub','',true);
 begin perform public.lumen_admin_quota_players();raise exception 'an anonymous caller read the table';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',owner_::text,true);
 begin perform public.lumen_admin_quota_players(365);raise exception 'unbounded period';exception when invalid_parameter_value then null;end;
 begin perform public.lumen_admin_quota_players(30,false,'raw');raise exception 'unknown view';exception when invalid_parameter_value then null;end;
 begin perform public.lumen_admin_quota_players(30,false,'blocks','quota_new');raise exception 'shop filter on blocks';exception when invalid_parameter_value then null;end;
 begin perform public.lumen_admin_quota_players(30,false,'shop','new');raise exception 'block filter on shop';exception when invalid_parameter_value then null;end;
 begin perform public.lumen_admin_quota_players(30,false,'blocks','all','all',0,1000);raise exception 'unbounded page';exception when invalid_parameter_value then null;end;

 -- Nothing recorded yet: no day is covered, and nothing is a zero.
 r:=public.lumen_admin_quota_players(7);
 assert r->>'eventsStart' is null and (r->>'players')::int=0 and jsonb_array_length(r->'rows')=0,r::text;
 assert not exists(select 1 from jsonb_array_elements(r->'columns') k where (k->>'covered')::boolean or k->>'total' is not null),'not covered is never 0: '||r::text;

 -- Blocks. Vega: three tries on d2, one new and one replay on d1, one today.
 insert into lumen_commands.commerce_events(user_id,event_id,type,kind,occurred_at) values
  (a,'a-block-0001','limit_block','new',(d2+time '10:00') at time zone 'Europe/Paris'),
  (a,'a-block-0002','limit_block','new',(d2+time '10:01') at time zone 'Europe/Paris'),
  (a,'a-block-0003','limit_block','new',(d2+time '18:30') at time zone 'Europe/Paris'),
  (a,'a-block-0004','limit_block','new',(d1+time '09:00') at time zone 'Europe/Paris'),
  (a,'a-block-0005','limit_block','replay',(d1+time '09:30') at time zone 'Europe/Paris'),
  (a,'a-block-0006','limit_block','new',(today+time '00:00:01') at time zone 'Europe/Paris'),
  -- The dialog shown is not a block.
  (a,'a-shown-0001','limit_shown','new',(d1+time '09:00:02') at time zone 'Europe/Paris'),
  -- Orion: either side of midnight in Paris.
  (b,'b-block-0001','limit_block','replay',(d2+time '23:59:30') at time zone 'Europe/Paris'),
  (b,'b-block-0002','limit_block','replay',(d1+time '00:00:30') at time zone 'Europe/Paris'),
  -- An account without nickname, and an internal account.
  (c,'c-block-0001','limit_block','new',(d1+time '12:00') at time zone 'Europe/Paris'),
  (qa,'q-block-0001','limit_block','new',(d1+time '12:00') at time zone 'Europe/Paris'),
  (qa,'q-block-0002','limit_block','new',(d1+time '12:01') at time zone 'Europe/Paris');
 -- Shop. Vega opens after a block, closes, then really reopens: two openings.
 insert into lumen_commands.commerce_events(user_id,event_id,type,origin,channel,visit_id,occurred_at) values
  (a,'a-open-00001','shop_open','quota_new','play','a-visit-0001',(d1+time '09:01') at time zone 'Europe/Paris'),
  (a,'a-close-0001','shop_close',null,'play','a-visit-0001',(d1+time '09:02') at time zone 'Europe/Paris'),
  (a,'a-open-00002','shop_open','quota_replay','play','a-visit-0002',(d1+time '09:31') at time zone 'Europe/Paris'),
  -- Lyra was never blocked: a locked adventure, then an origin that was not reported.
  (d,'d-open-00001','shop_open','locked_adventure','web','d-visit-0001',(d1+time '20:00') at time zone 'Europe/Paris'),
  (d,'d-open-00002','shop_open',null,'web','d-visit-0002',(today+time '00:00:02') at time zone 'Europe/Paris'),
  (c,'c-open-00001','shop_open','premium_feature','play','c-visit-0001',(d2+time '08:00') at time zone 'Europe/Paris'),
  (qa,'q-open-00001','shop_open','other','web','q-visit-0001',(d1+time '08:00') at time zone 'Europe/Paris');
 -- A batch sent twice by the client is one opening (existing deduplication).
 perform set_config('request.jwt.claim.sub',b::text,true);
 at_:=(d1+time '21:00') at time zone 'Europe/Paris';
 x:=jsonb_build_array(jsonb_build_object('id','b-open-00001','type','shop_open','origin','quota_replay','channel','web','visit','b-visit-0001','at',at_));
 sent:=public.lumen_track_commerce(x);assert (sent->>'accepted')::int=1,sent::text;
 sent:=public.lumen_track_commerce(x);assert (sent->>'accepted')::int=0,'double report: '||sent::text;
 perform set_config('request.jwt.claim.sub',owner_::text,true);

 -- Blocks, every kind: sorted by total, zeros only on covered days.
 r:=public.lumen_admin_quota_players(7);
 assert r->>'view'='blocks' and (r->>'eventsStart')::date=d2 and (r->>'today')::date=today and r->>'timeZone'='Europe/Paris',r::text;
 assert jsonb_array_length(r->'columns')=7 and (r->'columns'->0->>'day')::date=today-6,r::text;
 assert (r->>'players')::int=3 and (r->>'total')::int=9 and (r->>'more')::boolean=false,'Vega 6, Orion 2, no nickname 1: '||r::text;
 assert r->'rows'->0->>'nickname'='Vega' and (r->'rows'->0->>'total')::int=6 and r->'rows'->0->'counts'='[null,null,null,null,3,2,1]'::jsonb,(r->'rows'->0)::text;
 assert r->'rows'->1->>'nickname'='Orion' and r->'rows'->1->'counts'='[null,null,null,null,1,1,0]'::jsonb,'midnight in Paris, measured zero today: '||(r->'rows'->1)::text;
 assert r->'rows'->2->>'nickname' is null and r->'rows'->2->'counts'='[null,null,null,null,0,1,0]'::jsonb,'« Sans pseudo » is still one account: '||(r->'rows'->2)::text;
 assert (select jsonb_agg(k->'total' order by k->>'day') from jsonb_array_elements(r->'columns') k)='[null,null,null,null,4,4,1]'::jsonb,(r->'columns')::text;
 assert (select count(*) from jsonb_array_elements(r->'columns') k where (k->>'current')::boolean)=1 and (r->'columns'->6->>'current')::boolean,'the current day is flagged';
 assert (r->'columns'->3->>'covered')::boolean=false and (r->'columns'->4->>'covered')::boolean,'coverage starts with the journal';
 -- Kinds are counted apart and add up.
 s:=public.lumen_admin_quota_players(7,false,'blocks','new');
 assert (s->>'total')::int=6 and (s->>'players')::int=2 and s->'rows'->0->'counts'='[null,null,null,null,3,1,1]'::jsonb,s::text;
 s:=public.lumen_admin_quota_players(7,false,'blocks','replay');
 assert (s->>'total')::int=3 and s->'rows'->0->>'nickname'='Orion' and s->'rows'->1->>'nickname'='Vega',s::text;
 -- Internal accounts only on request.
 s:=public.lumen_admin_quota_players(7,true);
 assert (s->>'players')::int=4 and (s->>'total')::int=11 and exists(select 1 from jsonb_array_elements(s->'rows') k where k->>'nickname'='Interne'),s::text;
 -- Paging never truncates the totals.
 s:=public.lumen_admin_quota_players(7,false,'blocks','all','all',1,1);
 assert jsonb_array_length(s->'rows')=1 and s->'rows'->0->>'nickname'='Orion' and (s->'rows'->0->>'position')::int=2 and (s->>'more')::boolean,s::text;
 assert (s->>'total')::int=9 and (s->>'players')::int=3 and s->'columns'=r->'columns','totals cover every player';
 -- A shorter period changes the perimeter, not the rule.
 s:=public.lumen_admin_quota_players(2);
 assert (s->>'total')::int=5 and jsonb_array_length(s->'columns')=2 and s->'rows'->0->'counts'='[2,1]'::jsonb,s::text;

 -- Shop openings: an opening is not a block, a block is not an opening.
 r:=public.lumen_admin_quota_players(7,false,'shop');
 assert r->>'view'='shop' and (r->>'players')::int=4 and (r->>'total')::int=6,'Vega 2, Lyra 2, Orion 1, no nickname 1: '||r::text;
 assert r->'rows'->0->>'nickname'='Lyra' and r->'rows'->0->'counts'='[null,null,null,null,0,1,1]'::jsonb,'opened without ever being blocked: '||(r->'rows'->0)::text;
 assert r->'rows'->1->>'nickname'='Vega' and r->'rows'->1->'counts'='[null,null,null,null,0,2,0]'::jsonb,'a real reopening counts, the close does not: '||(r->'rows'->1)::text;
 assert r->'rows'->2->>'nickname'='Orion' and (r->'rows'->2->>'total')::int=1,'a double report is one opening: '||(r->'rows'->2)::text;
 for i in 0..4 loop
  s:=public.lumen_admin_quota_players(7,false,'shop',(array['quota_new','quota_replay','locked_adventure','premium_feature','other'])[i+1]);
  assert (s->>'total')::int=(array[1,2,1,1,1])[i+1],'origin '||i||': '||s::text;
 end loop;
 s:=public.lumen_admin_quota_players(7,false,'shop','other');
 assert s->'rows'->0->>'nickname'='Lyra' and s->'rows'->0->'counts'='[null,null,null,null,0,0,1]'::jsonb,'an origin not reported is « other »: '||s::text;
 s:=public.lumen_admin_quota_players(7,true,'shop','other');
 assert (s->>'total')::int=2,'internal « other » on request: '||s::text;
 s:=public.lumen_admin_quota_players(7,false,'shop','all','play');
 assert (s->>'total')::int=3 and (s->>'players')::int=2,'channel filter of the cockpit: '||s::text;

 -- Same totals as the existing aggregate (#1044) on the same perimeter.
 for i in 0..3 loop
  conv:=public.lumen_admin_conversion(7,i%2=1,case when i<2 then 'all' else 'play' end,7);
  r:=public.lumen_admin_quota_players(7,i%2=1,'blocks','all',case when i<2 then 'all' else 'play' end);
  s:=public.lumen_admin_quota_players(7,i%2=1,'shop','all',case when i<2 then 'all' else 'play' end);
  for col in select value from jsonb_array_elements(r->'columns') loop
   select k into x from jsonb_array_elements(conv->'daily') k where k->>'day'=col->>'day';
   assert coalesce((col->>'total')::int,0)=(x->>'blocksNew')::int+(x->>'blocksReplay')::int,'blocks '||i||' '||col::text||' / '||x::text;
  end loop;
  for col in select value from jsonb_array_elements(s->'columns') loop
   select k into x from jsonb_array_elements(conv->'daily') k where k->>'day'=col->>'day';
   assert coalesce((col->>'total')::int,0)=(x->>'opens')::int,'opens '||i||' '||col::text||' / '||x::text;
  end loop;
  assert (r->>'total')::int=(conv->'limits'->>'blocksNew')::int+(conv->'limits'->>'blocksReplay')::int,'period blocks '||i;
  assert (r->>'players')::int=(conv->'limits'->>'blockedPlayers')::int,'blocked players '||i;
  assert (s->>'total')::int=(conv->'shop'->>'opens')::int and (s->>'players')::int=(conv->'shop'->>'visitors')::int,'period shop '||i;
 end loop;

 -- Minimisation: nicknames and counts only.
 r:=public.lumen_admin_quota_players(7,true)||jsonb_build_object('shop',public.lumen_admin_quota_players(7,true,'shop'));
 assert position('-4000-8000-' in r::text)=0 and position('user' in lower(r::text))=0 and position('event_id' in lower(r::text))=0
  and position('@' in r::text)=0 and position('visit' in r::text)=0 and position('-open-' in r::text)=0,'no identifier, e-mail or raw event: '||r::text;
 assert (select array_agg(k order by k) from jsonb_object_keys(r->'rows'->0) k)=array['counts','nickname','position','total'],'row shape';
end $$;
rollback;

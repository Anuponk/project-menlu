-- #1550 : épisodes de restauration sur comptes fictifs. Tout est annulé, rien n'est envoyé.
begin;
delete from public.lumen_sync_health; delete from lumen_commands.activity_mail;
update lumen_ops.critical_incidents set sample=0,streak=0,episode=0,affected=0,sampled_at=null,opened_at=null,resolved_at=null;
insert into auth.users(id) select ('00000000-0000-4000-8000-0000001550'||lpad(n::text,2,'0'))::uuid from generate_series(10,59) n on conflict do nothing;
create or replace function pg_temp.sync(n integer,p_event text,p_build integer,p_at timestamptz,p_reason text default null) returns void language sql as $$
 insert into public.lumen_sync_health(user_id,recorded_at,event,reason,outcome,app_version)
 values(('00000000-0000-4000-8000-0000001550'||lpad(n::text,2,'0'))::uuid,p_at,p_event,p_reason,null,'Version 1.11.1+'||p_build||' · aaaaaaa') $$;
create or replace function pg_temp.mails(p_like text) returns integer language sql as $$ select count(*)::integer from lumen_commands.activity_mail where source_id like p_like $$;
do $$
declare t constant timestamptz:=now(); h jsonb; r jsonb; i lumen_ops.critical_incidents; n integer; mail jsonb;
begin
 -- 0. Aucune observation : ni avis, ni division par zéro.
 perform lumen_ops.observe_restoration(t-interval '9 hours');
 assert lumen_ops.hydration_error_comparison() is null and pg_temp.mails('%')=0;

 -- 1. Les faits du 29/12 : référence 32 réussites sur 13 comptes ; récent, 6 comptes et 12
 --    relevés, dont six échecs du même compte sur +1079, récupéré le lendemain sur +1080.
 for n in 0..31 loop perform pg_temp.sync(10+n%13,'hydration_ready',1070+n%7,t-interval '10 days'+n*interval '1 hour'); end loop;
 for n in 1..6 loop perform pg_temp.sync(30,'hydration_failed',1079,t-interval '60 hours'+n*interval '10 minutes','server'); end loop;
 perform pg_temp.sync(30,'hydration_ready',1080,t-interval '34 hours');
 for n in 31..34 loop perform pg_temp.sync(n,'hydration_ready',1081,t-interval '30 hours'); end loop;
 perform pg_temp.sync(35,'hydration_ready',1082,t-interval '3 hours');
 h:=lumen_ops.restoration_trend(t);
 assert h->'recent' @> '{"events":12,"failures":6,"accounts":6,"affected":1,"recovered":1,"active":0,"version":"1.11.1+1082","failing_versions":["1.11.1+1079"]}',h::text;
 assert h->'reference' @> '{"events":32,"failures":0,"accounts":13,"affected":0}',h::text;
 assert (h#>>'{fresh,affected}')::integer=0 and h#>>'{recent,last_failure}' is not null;
 for n in 0..3 loop perform lumen_ops.observe_restoration(t+n*interval '1 second'); end loop;
 perform public.lumen_observe_performance();
 assert pg_temp.mails('%')=0,'un incident récupéré ne renvoie aucun avis P1';
 r:=lumen_ops.hydration_error_comparison();
 assert (r->>'rate')::integer=5000 and not (r->>'regression')::boolean and r#>>'{trend,recent,recovered}'='1','l''historique reste lisible : '||coalesce(r::text,'null');

 -- 2. Une version saine plus récente arrive : toujours rien, donc aucun doublon possible.
 perform pg_temp.sync(36,'hydration_ready',1090,t-interval '1 hour');
 perform lumen_ops.observe_restoration(t+interval '5 seconds');
 assert pg_temp.mails('%')=0;

 -- 3. Un seul compte encore bloqué : visible par « hydration », pas de tendance générale.
 perform pg_temp.sync(37,'hydration_failed',1090,t-interval '40 minutes','server');
 perform lumen_ops.observe_restoration(t+interval '6 seconds');
 assert pg_temp.mails('restoration:%')=0;
 perform public.lumen_observe_critical_incidents(1,true);
 assert pg_temp.mails('hydration:%')=1 and (select affected=1 from lumen_ops.critical_incidents where signature='hydration');
 -- Une réussite sur une version PLUS ANCIENNE vient d'un autre appareil : toujours bloqué.
 perform pg_temp.sync(37,'hydration_ready',1080,t-interval '30 minutes');
 perform public.lumen_observe_critical_incidents(2,true); perform public.lumen_observe_critical_incidents(3,true);
 assert (select resolved_at is null from lumen_ops.critical_incidents where signature='hydration'),'autre appareil accepté comme preuve';
 perform pg_temp.sync(37,'hydration_ready',1090,t-interval '20 minutes');
 perform public.lumen_observe_critical_incidents(4,true); perform public.lumen_observe_critical_incidents(5,true);
 assert (select resolved_at is not null from lumen_ops.critical_incidents where signature='hydration');

 -- 4. Des échecs réseau, même nombreux, ne sont pas une hausse.
 for n in 40..45 loop perform pg_temp.sync(n,'hydration_failed',1090,t-interval '50 minutes','offline'); end loop;
 perform lumen_ops.observe_restoration(t+interval '7 seconds');
 assert pg_temp.mails('restoration:%')=0;

 -- 5. Quatre comptes fraîchement touchés : un épisode, un avis, quel que soit le nombre de
 --    passages, de nouveaux essais ou de versions saines qui suivent.
 for n in 50..53 loop perform pg_temp.sync(n,'hydration_failed',1090,t-interval '10 minutes','server'); end loop;
 for n in 10..14 loop perform lumen_ops.observe_restoration(t+n*interval '1 second'); end loop;
 assert pg_temp.mails('restoration:%')=1;
 select payload into mail from lumen_commands.activity_mail where source_id='restoration:1';
 assert (mail->>'affected')::integer>=4 and mail->'trend'->'recent'->'failing_versions' ? '1.11.1+1090' and mail::text !~ '00000000-0000-4000',mail::text;
 for n in 50..53 loop perform pg_temp.sync(n,'hydration_failed',1090,t-interval '5 minutes','server'); end loop;
 perform pg_temp.sync(38,'hydration_ready',1091,t-interval '2 minutes');
 perform lumen_ops.observe_restoration(t+interval '20 seconds');
 assert pg_temp.mails('restoration:%')=1,'nouveaux essais et version saine : même épisode';

 -- 6. Le silence et la sortie de la fenêtre fraîche ne ferment rien ; des preuves, oui.
 perform lumen_ops.observe_restoration(t+interval '30 hours'); perform lumen_ops.observe_restoration(t+interval '31 hours');
 select * into i from lumen_ops.critical_incidents where signature='restoration';
 assert i.resolved_at is null and i.sample<(extract(epoch from t+interval '30 hours')*1000)::bigint,'aucun relevé récent : aucune conclusion';
 perform pg_temp.sync(39,'hydration_ready',1091,t+interval '31 hours');
 perform lumen_ops.observe_restoration(t+interval '32 hours'); perform lumen_ops.observe_restoration(t+interval '33 hours');
 assert (select resolved_at is null from lumen_ops.critical_incidents where signature='restoration'),'des comptes touchés sont encore sans réussite';
 for n in 50..53 loop perform pg_temp.sync(n,'hydration_ready',1091,t+interval '34 hours'); end loop;
 perform lumen_ops.observe_restoration(t+interval '35 hours');
 assert (select resolved_at is null from lumen_ops.critical_incidents where signature='restoration'),'deux observations pour fermer';
 perform lumen_ops.observe_restoration(t+interval '36 hours');
 assert (select resolved_at is not null and episode=1 from lumen_ops.critical_incidents where signature='restoration') and pg_temp.mails('restoration:1')=2;

 assert (select payload->>'silent' is null or payload->>'silent'='0' from lumen_commands.activity_mail where source_id='restoration:1' and kind='incident_resolved');

 -- 7. De vrais nouveaux échecs : un nouvel épisode.
 for n in 54..59 loop perform pg_temp.sync(n,'hydration_failed',1091,t+interval '37 hours','server'); end loop;
 perform lumen_ops.observe_restoration(t+interval '38 hours');
 assert pg_temp.mails('restoration:2')=1;

 -- 8. Ils vieillissent sans jamais réussir pendant que d'autres jouent : l'avis de clôture
 --    dit qu'ils sont sans nouvelles, il ne les déclare pas réparés.
 perform pg_temp.sync(39,'hydration_ready',1092,t+interval '130 hours');
 perform lumen_ops.observe_restoration(t+interval '131 hours'); perform lumen_ops.observe_restoration(t+interval '132 hours');
 select payload into mail from lumen_commands.activity_mail where source_id='restoration:2' and kind='incident_resolved';
 assert (mail->>'silent')::integer=6,coalesce(mail::text,'aucun avis');
end $$;
do $$ begin
 assert not has_function_privilege('anon','public.lumen_admin_restoration_trend()','execute')
  and not has_function_privilege('authenticated','lumen_ops.restoration_trend(timestamptz)','execute');
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000155010',true);
 begin perform public.lumen_admin_restoration_trend(); raise exception 'un joueur a lu la supervision';
 exception when insufficient_privilege then null; end;
end $$;
rollback;
\echo 'restoration episodes #1550: ok'

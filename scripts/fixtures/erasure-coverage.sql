-- La dernière étape des migrations : chaque table de Lumen est déclarée à l'effacement.
-- Une table oubliée bloque la suppression de TOUS les comptes (29/12/2026, #1545 et #1547).
begin;
do $$
declare a constant uuid:='00000000-0000-4000-8000-000000154501'; b constant uuid:='00000000-0000-4000-8000-000000154502'; q text; rev integer; missing text;
begin
 select string_agg(n.nspname||'.'||c.relname,', ') into missing from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where (n.nspname in ('lumen','lumen_commands') or (n.nspname='public' and c.relname like 'lumen\_%')) and c.relkind in ('r','p','v','m','f')
   and not exists(select 1 from lumen_privacy.policy() p where p.ns=n.nspname and p.rel=c.relname);
 assert missing is null,'tables absentes de lumen_privacy.policy() : '||missing;
 perform lumen_privacy.review_erasure('00000000-0000-0000-0000-000000000000',array[]::text[]);

 -- Un compte qui a tout utilisé s'efface en entier, y compris des blocages des autres.
 insert into auth.users(id) values(a),(b);
 insert into lumen.profiles(user_id,nickname) values(a,'Efface1547'),(b,'Reste1547');
 select quest_id,grid_revision into q,rev from lumen_commands.quest_rules order by quest_id limit 1;
 insert into lumen.player_refs(user_id) values(a),(b);
 insert into lumen.challenge_preferences(user_id,open_to_all) values(a,false);
 insert into lumen.player_blocks(user_id,blocked_user_id) values(a,b),(b,a);
 insert into lumen.virtual_duels(user_id,companion,quest_id,grid_revision,target_seconds) values(a,1,q,rev,60);
 perform lumen_privacy.erase_account(a,array[]::text[],'ERASE LUMEN '||a::text);
 assert not exists(select 1 from lumen.player_refs where user_id=a) and not exists(select 1 from lumen.challenge_preferences where user_id=a)
  and not exists(select 1 from lumen.virtual_duels where user_id=a) and not exists(select 1 from lumen.player_blocks where a in (user_id,blocked_user_id));
 assert exists(select 1 from lumen.player_refs where user_id=b),'l''autre joueur garde tout';
 begin insert into lumen.virtual_duels(user_id,companion,quest_id,grid_revision,target_seconds) values(a,1,q,rev,60);
  raise exception 'écriture après effacement'; exception when insufficient_privilege then null; end;
end $$;
rollback;
\echo 'erasure coverage: ok'

-- Validation de quête : trois contrôles du profil ne relisent plus ce qui n'a pas changé.
-- Mesure locale (profil de 1 Mo, 1 454 quêtes récentes et 296 historiques), validation
-- d'une quête récente : 213 ms, dont protect_legacy_authority 60 ms,
-- ranking_legacy_badges_changed 40 ms, protect_canonical_snapshot 22 ms.
--
-- 1. ranking_legacy_badges_changed : la comparaison ne lit que solved[] et performances.
--    Une mise à jour qui laisse les deux identiques (cas d'une quête récente) ne peut changer
--    aucun badge ni aucune résolution ; elle est écartée avant de comparer les 296 quêtes.
-- 2. protect_legacy_authority : les performances du profil précédent et de l'autorité sont
--    lues une fois, au lieu de relire le profil entier pour chaque quête historique. La
--    projection du nouveau profil est calculée une fois ; legacy_projection étant
--    idempotente, la comparaison des récompenses porte sur cette projection.
-- 3. protect_canonical_snapshot : une quête strictement identique à sa version précédente
--    satisfait toutes les vérifications ; elle est passée directement.
--
-- Mêmes acceptations, refus et messages. Fonctions seulement, rejouable. Les définitions
-- sont lues sans retours chariot, sans autre changement.
do $migration$
declare
 patch record;definition text;
begin
 for patch in select * from (values
  ('lumen_commands.ranking_legacy_badges_changed()','commit-guards-bounded',
   array[' else
  for r in select distinct q.quest_id,g.adventure_id from new_badges n join old_badges o using(user_id)
'],
   array[' else
  -- commit-guards-bounded: the comparison below reads only solved[] and performances;
  -- when both are identical, no badge and no resolution can have changed.
  for r in select distinct q.quest_id,g.adventure_id from new_badges n join old_badges o
   on o.user_id=n.user_id and (o.projection->''solved'',o.projection->''performances'') is distinct from (n.projection->''solved'',n.projection->''performances'')
']),
  ('lumen_commands.protect_legacy_authority()','commit-guards-bounded',
   array['declare v lumen_commands.legacy_authority%rowtype;v_entry record;
 v_next integer;v_floor integer;
',
' if (new.payload->''legacyVictoryRevision'') is distinct from to_jsonb(v.revision)
  or lumen_commands.legacy_reward_projection(new.payload) is distinct from lumen_commands.legacy_reward_projection(v.projection)
 then raise exception',
'  v_floor:=lumen_commands.legacy_attempt_count(v.projection#>array[''performances'',v_entry.key,''attempts'']);',
'   v_floor:=greatest(v_floor,lumen_commands.legacy_attempt_count(old.payload#>array[''performances'',v_entry.key,''attempts'']));',
' update lumen_commands.legacy_authority set projection=lumen_commands.legacy_projection(new.payload)
 where user_id=new.user_id and projection is distinct from lumen_commands.legacy_projection(new.payload);'],
   array['declare v lumen_commands.legacy_authority%rowtype;v_entry record;
 v_next integer;v_floor integer;
 -- commit-guards-bounded: each large value is read once.
 v_projection jsonb;v_authority jsonb;v_previous jsonb;
',
' if (new.payload->''legacyVictoryRevision'') is distinct from to_jsonb(v.revision)
 then raise exception using errcode=''22023'',message=''legacy victory command required; preserve pending data and update client'';end if;
 v_projection:=lumen_commands.legacy_projection(new.payload);
 v_authority:=v.projection->''performances'';
 if tg_op=''UPDATE'' then v_previous:=old.payload->''performances'';end if;
 if lumen_commands.legacy_reward_projection(v_projection) is distinct from lumen_commands.legacy_reward_projection(v.projection)
 then raise exception',
'  v_floor:=lumen_commands.legacy_attempt_count(v_authority#>array[v_entry.key,''attempts'']);',
'   v_floor:=greatest(v_floor,lumen_commands.legacy_attempt_count(v_previous#>array[v_entry.key,''attempts'']));',
' update lumen_commands.legacy_authority set projection=v_projection
 where user_id=new.user_id and projection is distinct from v_projection;']),
  ('lumen.protect_canonical_snapshot()','commit-guards-bounded',
   array['   incoming := new_state->quest.key;
'],
   array['   incoming := new_state->quest.key;
   -- commit-guards-bounded: an identical entry satisfies every check below.
   if incoming is not distinct from quest.value then continue;end if;
'])
 ) x(signature,marker,needles,replacements) loop
  definition:=replace(pg_get_functiondef(patch.signature::regprocedure),E'\r','');
  if position(patch.marker in definition)>0 then continue;end if;
  for i in 1..array_length(patch.needles,1) loop
   if (length(definition)-length(replace(definition,patch.needles[i],'')))/length(patch.needles[i])<>1 then
    raise exception 'Unexpected definition of % (part %)',patch.signature,i;
   end if;
   definition:=replace(definition,patch.needles[i],patch.replacements[i]);
  end loop;
  execute definition;
 end loop;
end $migration$;

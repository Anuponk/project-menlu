-- #1547 : fiche de joueur, défi sur le meilleur temps classé, duels virtuels.
-- Identités jetables ; tout est annulé.
begin;
create or replace function pg_temp.act(p_user uuid,p_anonymous boolean default false) returns void language sql as $$
 select set_config('request.jwt.claim.sub',p_user::text,true),
  set_config('request.jwt.claims',json_build_object('sub',p_user,'role','authenticated','is_anonymous',p_anonymous)::text,true)
$$;
create or replace function pg_temp.p(n integer) returns uuid language sql immutable as $$ select ('00000000-0000-4000-8000-0000154700'||lpad(n::text,2,'0'))::uuid $$;
-- Le message d'erreur d'un appel, ou null s'il passe.
create or replace function pg_temp.err(p_sql text) returns text language plpgsql as $$
begin execute p_sql; return null; exception when others then return sqlerrm; end $$;

do $$
declare q text; rev integer; other text; orev integer; card jsonb; r jsonb; ref uuid; duel uuid; d jsonb; before jsonb; n integer; i integer; times jsonb;
begin
 insert into auth.users(id,is_anonymous) select pg_temp.p(x),x=9 from generate_series(1,20) x;
 insert into lumen.profiles(user_id,nickname) select pg_temp.p(x),'D1547-'||x from generate_series(1,20) x;
 insert into lumen_commands.ranking_members(user_id,nickname,participating) select pg_temp.p(x),'D1547-'||x,true from generate_series(1,20) x
  on conflict(user_id) do update set participating=true;
 select quest_id,grid_revision into q,rev from lumen_commands.quest_rules where legacy_index is not null order by legacy_index offset 3 limit 1;
 select quest_id,grid_revision into other,orev from lumen_commands.quest_rules where legacy_index is null order by quest_id limit 1;
 insert into lumen_commands.ranking_scores(user_id,quest_id,grid_revision,seconds,penalty) values(pg_temp.p(1),q,rev,44,0),(pg_temp.p(1),other,orev,70,15);
 select jsonb_agg(to_jsonb(s) order by s.quest_id,s.grid_revision) into before from lumen_commands.ranking_scores s where s.user_id=pg_temp.p(1);

 -- 1. Depuis un bilan : le temps relu par le serveur, ou la raison.
 perform pg_temp.act(pg_temp.p(1));
 r:=public.lumen_challenge_best(q,rev);
 assert r->>'seconds'='44' and (r->>'available')::boolean and r->'challenge_id'='null'::jsonb,'la lecture ne crée rien : '||r;
 assert not exists(select 1 from lumen.social_challenges where sender_user_id=pg_temp.p(1));
 r:=public.lumen_challenge_best(q,rev,true); duel:=(r->>'challenge_id')::uuid;
 assert public.lumen_challenge_best(q,rev,true)->>'challenge_id'=duel::text,'un double appui donne le même défi';
 assert (select source_duration_seconds=44 and stable_quest_id=q and grid_revision=rev and not source_assistance_used and puzzle_id is not null from lumen.social_challenges where id=duel);
 assert (public.lumen_challenge_best(other,orev)->>'assisted')::boolean,'une aide reste dite';
 assert public.lumen_challenge_best(q,rev+1)->>'reason'='no_ranked_time','une autre révision ne compte pas';
 perform pg_temp.act(pg_temp.p(2));
 assert public.lumen_challenge_best(q,rev)->>'reason'='no_ranked_time';
 assert pg_temp.err(format('select public.lumen_challenge_best(%L,%s,true)',q,rev)) is null;

 -- 2. La fiche : un non-ami, moi-même, un invité, un inconnu.
 perform pg_temp.act(pg_temp.p(1));
 card:=public.lumen_player_card('d1547-2',q,rev); ref:=(card->>'ref')::uuid;
 assert card->>'nickname'='D1547-2' and card->>'friend'='none' and card->>'duel'='open' and card->>'seconds'='44',card::text;
 assert not card::text like '%'||pg_temp.p(2)::text||'%','aucun identifiant de compte';
 assert not exists(select 1 from lumen.social_challenge_invites where recipient_user_id=pg_temp.p(2)),'ouvrir une fiche n''envoie rien';
 assert public.lumen_player_card('D1547-1')->>'duel'='self';
 assert public.lumen_player_card('D1547-9')->>'duel'='unavailable','un invité n''est pas défiable';
 assert public.lumen_player_card('personne-1547')->>'duel'='unavailable';

 -- 3. Le pseudo change de main après l'affichage : l'action suit la personne.
 update lumen.profiles set nickname='D1547-2b' where user_id=pg_temp.p(2);
 update lumen.profiles set nickname='D1547-2' where user_id=pg_temp.p(20);
 r:=public.lumen_player_act(ref,'challenge',q,rev);
 assert r->>'result'='sent' and r->>'nickname'='D1547-2b';
 assert (select count(*)=1 and bool_and(recipient_user_id=pg_temp.p(2)) from lumen.social_challenge_invites i where i.challenge_id=duel);
 assert public.lumen_player_act(ref,'challenge',q,rev)->>'result'='already_sent','réception unique';
 update lumen_commands.ranking_scores set seconds=40 where user_id=pg_temp.p(1) and quest_id=q;
 assert public.lumen_player_act(ref,'challenge',q,rev)->>'result'='already_sent','un nouveau record n''envoie pas un second défi en attente';
 update lumen_commands.ranking_scores set seconds=44 where user_id=pg_temp.p(1) and quest_id=q;
 assert not exists(select 1 from lumen.social_friend_edges where user_id=pg_temp.p(1)),'jamais ami sans le demander';
 perform pg_temp.act(pg_temp.p(2));
 r:=public.lumen_challenge_inbox()->'received';
 assert jsonb_array_length(r)=1 and r->0->>'stable_quest_id'=q and r->0->>'sender'='D1547-1','reçu une fois, bonne grille : '||r;

 -- 4. Demande d'ami, distincte du défi, répétable sans doublon.
 perform pg_temp.act(pg_temp.p(1));
 assert public.lumen_player_act(ref,'friend')->>'friend'='outgoing';
 assert public.lumen_player_act(ref,'friend')->>'friend'='outgoing';
 perform pg_temp.act(pg_temp.p(2));
 card:=public.lumen_player_card('D1547-1');
 assert card->>'friend'='incoming';
 assert public.lumen_player_act((card->>'ref')::uuid,'friend')->>'friend'='friends','accepter depuis la fiche';

 -- 5. Réglage du destinataire : amis seulement.
 perform pg_temp.act(pg_temp.p(3));
 assert (public.lumen_challenge_preference()->>'open_to_all')::boolean;
 assert not (public.lumen_challenge_preference(false)->>'open_to_all')::boolean;
 perform pg_temp.act(pg_temp.p(1));
 card:=public.lumen_player_card('D1547-3',q,rev);
 assert card->>'duel'='friends_only';
 assert pg_temp.err(format('select public.lumen_player_act(%L,''challenge'',%L,%s)',card->>'ref',q,rev))='not_friends';

 -- 6. Blocage : invisible pour l'autre, et il ne peut ni défier ni redemander.
 perform pg_temp.act(pg_temp.p(2));
 perform public.lumen_player_act((public.lumen_player_card('D1547-1')->>'ref')::uuid,'block');
 assert jsonb_array_length(public.lumen_challenge_inbox()->'received')=0,'le défi jamais ouvert part';
 assert not exists(select 1 from lumen.social_friend_edges where user_id=pg_temp.p(2));
 perform pg_temp.act(pg_temp.p(1));
 card:=public.lumen_player_card('D1547-2b',q,rev);
 assert card->>'duel'='closed' and not (card->>'blocked')::boolean;
 assert pg_temp.err(format('select public.lumen_player_act(%L,''challenge'',%L,%s)',ref,q,rev))='player_unavailable';
 assert pg_temp.err(format('select public.lumen_player_act(%L,''friend'')',ref))='request_cooldown';
 assert pg_temp.err('select public.lumen_friend_request(''D1547-2b'')')='request_cooldown','le parcours existant aussi';
 perform pg_temp.act(pg_temp.p(2));
 assert public.lumen_player_act((public.lumen_player_card('D1547-1')->>'ref')::uuid,'unblock')->>'duel'='open';

 -- 7. Anti-spam : cinq inconnus par jour.
 perform pg_temp.act(pg_temp.p(1));
 n:=0;
 for i in 10..18 loop
  if pg_temp.err(format('select public.lumen_player_act(%L,''challenge'',%L,%s)',public.lumen_player_card('D1547-'||i)->>'ref',q,rev)) is null then n:=n+1; end if;
 end loop;
 assert n=5,format('%s défis à des inconnus',n);
 assert jsonb_array_length(public.lumen_challenge_quests())=2;
 perform pg_temp.act(pg_temp.p(4));
 assert public.lumen_challenge_quests()='[]'::jsonb;
 card:=public.lumen_player_card('D1547-5',q,rev);
 assert pg_temp.err(format('select public.lumen_player_act(%L,''challenge'',%L,%s)',card->>'ref',q,rev))='no_ranked_time';

 -- 8. Duel virtuel : temps du serveur, un seul résultat, revanche, historique à part.
 times:=public.lumen_companions('quest',q,rev)->'companions';
 d:=public.lumen_virtual_duel('create',null,7,q,rev);
 assert d->>'source_duration_seconds'=(select x->>'score' from jsonb_array_elements(times) x where x->>'id'='7') and (d->>'virtual')::boolean,d::text;
 assert public.lumen_virtual_duel('create',null,7,q,rev)->>'challenge_id'=d->>'challenge_id','double appui';
 assert public.lumen_virtual_duel('list')='[]'::jsonb,'un duel jamais commencé n''est pas dans l''historique';
 assert pg_temp.err(format('select public.lumen_virtual_duel(''finish'',%L,null,null,null,''{"status":"completed","duration_seconds":10}'')',d->>'challenge_id'))='duel_not_started';
 perform public.lumen_virtual_duel('start',(d->>'challenge_id')::uuid);
 r:=public.lumen_virtual_duel('finish',(d->>'challenge_id')::uuid,null,null,null,'{"status":"completed","duration_seconds":12.4,"autonomy":true}');
 assert r->>'participant_duration_seconds'='12' and r->>'participant_status'='completed';
 assert public.lumen_virtual_duel('finish',(d->>'challenge_id')::uuid,null,null,null,'{"status":"completed","duration_seconds":1}')=r,'le premier résultat reste';
 assert public.lumen_virtual_duel('create',null,7,q,rev)->>'challenge_id'<>d->>'challenge_id','revanche : un nouveau duel';
 assert jsonb_array_length(public.lumen_virtual_duel('list'))=1;
 assert pg_temp.err(format('select public.lumen_virtual_duel(''create'',null,30,%L,%s)',q,rev))='companion_unavailable';
 assert pg_temp.err('select public.lumen_virtual_duel(''create'',null,1,''inconnue'',0)') is not null;
 perform pg_temp.act(pg_temp.p(5));
 assert pg_temp.err(format('select public.lumen_virtual_duel(''get'',%L)',d->>'challenge_id'))='duel_not_found','le duel d''un autre';
 -- Aucun effet sur les humains : scores, défis, invitations.
 assert not exists(select 1 from lumen_commands.ranking_scores where user_id=pg_temp.p(4));
 assert not exists(select 1 from lumen.social_challenges where sender_user_id=pg_temp.p(4));
 assert (select jsonb_agg(to_jsonb(s) order by s.quest_id,s.grid_revision) from lumen_commands.ranking_scores s where s.user_id=pg_temp.p(1))=before,'le classement n''a pas bougé';
 assert pg_temp.err('select public.lumen_friend_request(''LunaBleue'')')='player_not_found','aucune demande d''ami à un compagnon';

 -- 9. Un invité ne peut rien envoyer ; un compte effacé n'a plus de trace ici.
 perform pg_temp.act(pg_temp.p(9),true);
 assert pg_temp.err('select public.lumen_player_card(''D1547-1'')')='account_required';
 delete from auth.users where id=pg_temp.p(4);
 assert not exists(select 1 from lumen.virtual_duels where user_id=pg_temp.p(4)) and not exists(select 1 from lumen.player_refs where user_id=pg_temp.p(4));
end $$;
do $$ begin
 assert not has_table_privilege('authenticated','lumen.player_refs','select') and not has_table_privilege('authenticated','lumen.virtual_duels','select')
  and not has_function_privilege('anon','public.lumen_player_card(text,text,integer)','execute')
  and not has_function_privilege('anon','public.lumen_virtual_duel(text,uuid,integer,text,integer,jsonb)','execute')
  and has_function_privilege('authenticated','public.lumen_player_act(uuid,text,text,integer)','execute');
end $$;
rollback;
\echo 'player duels #1547: ok'

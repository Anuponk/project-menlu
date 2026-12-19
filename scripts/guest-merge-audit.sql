-- #1361: read-only report on guests and their link to an account (no write, rolled back).
-- Run by an operator in the SQL editor; it returns counts only, never an id, a nickname
-- or an e-mail. Certain link = a merge receipt (guest_merges) or a guest ticket bound to
-- an account by an e-mail signup (guest_signup_tickets). Dates, nicknames, scores or IPs
-- are never a link.
begin transaction read only;
with guests as (select id from auth.users where is_anonymous),
scored as (select distinct user_id from lumen_commands.ranking_scores where user_id in (select id from guests)),
m as (select * from lumen_commands.guest_merges)
select
 (select count(*) from guests) as guests_total,
 (select count(*) from scored) as guests_with_ranked_scores,
 (select count(*) from m) as merges,
 -- complete: nothing left under the temporary pseudonym
 (select count(*) from m where not exists(select 1 from lumen_commands.ranking_scores s where s.user_id=m.guest)
    and not exists(select 1 from lumen_commands.ranking_quest_points s where s.user_id=m.guest)
    and not exists(select 1 from lumen_commands.ranking_members s where s.user_id=m.guest)) as merges_complete,
 -- partial: a merge receipt but scores or a ranked member still under the guest
 (select count(*) from m where exists(select 1 from lumen_commands.ranking_scores s where s.user_id=m.guest)
    or exists(select 1 from lumen_commands.ranking_members s where s.user_id=m.guest and s.participating)) as merges_partial,
 -- conflicts
 (select count(*) from m where not exists(select 1 from auth.users u where u.id=m.account)) as merges_to_missing_account,
 (select count(*) from (select account from m group by account having count(*)>1) x) as accounts_with_several_guests,
 -- certain link not merged yet: a confirmed account holding a bound guest ticket
 (select count(*) from lumen_commands.guest_signup_tickets) as signup_tickets_pending,
 (select count(*) from lumen_commands.guest_signup_tickets t join auth.users u on u.id=t.owner
   where u.email_confirmed_at is not null) as signup_tickets_confirmed_unmerged,
 -- no link: keeps its pseudonym until a sign-in in its browser presents the ticket
 (select count(*) from scored s where not exists(select 1 from m where m.guest=s.user_id)) as scored_guests_without_link,
 (select count(*) from lumen_commands.guest_merge_tickets t where not exists(select 1 from m where m.guest=t.guest)) as open_merge_tickets;
rollback;

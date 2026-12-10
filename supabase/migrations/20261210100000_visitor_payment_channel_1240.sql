-- #1240: a visitor (no account) on the web is told whether web sales are open.
--
-- The shop asked a visitor nothing and said « Le paiement n'est pas disponible pour le
-- moment. », because the payment channel was 'off' for anyone without a session. Paying
-- still needs an account (the checkout function requires one); knowing that sales are
-- open lets the offer ask for an account first, then resume the purchase.
--
-- Additive and idempotent: two function bodies (the visitor branch, the entry point now
-- running as its owner) and one grant. No
-- price, product or commercial rule changes; no player row is read or written.
-- Rollback: restore the previous bodies (visitor → 'off', entry point security invoker)
-- and revoke execute from anon.
begin;

create or replace function lumen_commands.payment_channel() returns text
language sql stable security definer set search_path = '' as $$
 select case when auth.uid() is null then
   case when lumen_commands.stripe_live_enabled() then 'live' else 'off' end
  when lumen_commands.stripe_live_enabled() then 'live'
  when exists(select 1 from lumen.internal_capabilities c where c.user_id=auth.uid() and c.capability='stripe_test_checkout'
   and (c.expires_at is null or c.expires_at>clock_timestamp())) then 'test'
  else 'off' end;
$$;

-- The public entry point runs as its owner, so a visitor needs no access to the private
-- schema: it can only read this one word.
create or replace function public.lumen_payment_channel() returns text
language sql stable security definer set search_path = '' as $$ select lumen_commands.payment_channel() $$;
grant execute on function public.lumen_payment_channel() to anon;

commit;

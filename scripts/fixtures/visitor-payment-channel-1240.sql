-- Disposable PostgreSQL only; synthetic accounts. #1240: a visitor (no session) is told
-- whether web sales are open, so the shop asks for an account instead of saying the
-- payment is unavailable. Signed-in players keep the #730 channel.
do $$begin
 assert has_function_privilege('anon','public.lumen_payment_channel()','EXECUTE'),'a visitor can ask';
 assert has_function_privilege('authenticated','public.lumen_payment_channel()','EXECUTE');
end $$;
insert into auth.users(id) values('00000000-0000-0000-0000-000000124001') on conflict do nothing;

update lumen_commands.feature_flags set enabled=false where name='stripe_live';
reset request.jwt.claim.sub;set role anon;
do $$begin assert public.lumen_payment_channel()='off','sales closed: off for a visitor';end $$;
reset role;

update lumen_commands.feature_flags set enabled=true where name='stripe_live';
reset request.jwt.claim.sub;set role anon;
do $$begin assert public.lumen_payment_channel()='live','sales open: a visitor may buy once signed in';end $$;
reset role;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000124001';set role authenticated;
do $$begin assert public.lumen_payment_channel()='live','a signed-in player still sees live';end $$;
reset role;reset request.jwt.claim.sub;

-- A visitor still cannot start a checkout: the gateway stays service-role only.
do $$begin
 assert not has_function_privilege('anon','public.lumen_stripe_checkout_begin(uuid,text,timestamptz,boolean)','EXECUTE');
end $$;
update lumen_commands.feature_flags set enabled=false where name='stripe_live';
do $$begin raise notice 'visitor payment channel (#1240): off/live for a visitor, signed-in unchanged, checkout still closed to visitors'; end $$;

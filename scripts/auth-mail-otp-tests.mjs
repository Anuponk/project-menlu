// Deployment smoke checks; all Auth, throttle and email-provider requests are simulated.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {stripTypeScriptTypes} from 'node:module';
import {webcrypto} from 'node:crypto';
const source = stripTypeScriptTypes(fs.readFileSync('supabase/functions/lumen-auth-mail/index.ts','utf8'));
const HOST='https://lumen.nopuna.fr', BASE='https://project.supabase.co';
async function scenario(settings={}) {
  let handler;const calls=[],errors=[];
  const env={LUMEN_AUTH_MAIL_ENABLED:'true',LUMEN_RESEND_API_KEY:'fake-only',SUPABASE_SERVICE_ROLE_KEY:'fake-only',SUPABASE_URL:BASE,...settings.env};
  const generated={action_link:BASE+'/auth/v1/verify?token='+('a'.repeat(64))+'&type='+(settings.input?.type||'recovery'),email_otp:'123456',...settings.generated};
  vm.runInNewContext(source,{
    Deno:{env:{get:key=>env[key]},serve:fn=>handler=fn},crypto:webcrypto,TextEncoder,URL,Response,
    console:{error:(...args)=>errors.push(args)},
    fetch:async(url,options)=>{
      calls.push({url,payload:JSON.parse(options.body)});
      if(url.includes('lumen_guest_handoff_bind')){if(settings.handoffThrow)throw Error('simulated network error');return new Response('true',{status:200})}
      if(url.includes('lumen_daily_guest_bind_signup'))return new Response(JSON.stringify(settings.bound??true),{status:200});
      if(url.includes('/rpc/'))return new Response(JSON.stringify(settings.permitted??true),{status:settings.throttleStatus||200});
      if(url.includes('/generate_link'))return new Response(JSON.stringify(settings.nested?{properties:generated}:generated),{status:settings.authStatus||200});
      assert.equal(url,'https://api.resend.com/emails');
      if(settings.providerThrow)throw Error('simulated network error');
      return new Response(JSON.stringify(settings.providerBody??{id:'fake-message-id'}),{status:settings.providerStatus||200});
    }
  },{filename:'lumen-auth-mail/index.ts'});
  const method=settings.method||'POST';
  const request=new Request(BASE+'/functions/v1/lumen-auth-mail',{method,
    headers:{origin:settings.origin||HOST,'content-type':'application/json'},
    ...(method==='POST'?{body:JSON.stringify(settings.input||{type:'recovery',email:'fake@example.test'})}:{})});
  const response=await handler(request);
  return {status:response.status,body:response.status===204?null:await response.json(),calls,errors};
}
(async()=>{
  let r=await scenario({method:'OPTIONS'});assert.equal(r.status,204);assert.equal(r.calls.length,0);
  r=await scenario({origin:'https://other.invalid'});assert.equal(r.status,403);assert.equal(r.calls.length,0);
  r=await scenario({env:{LUMEN_AUTH_MAIL_ENABLED:'false'}});assert.equal(r.body.reason,'mail_disabled');assert.equal(r.calls.length,0);
  r=await scenario({env:{LUMEN_RESEND_API_KEY:''}});assert.equal(r.body.reason,'server_configuration');assert.equal(r.calls.length,0);
  r=await scenario({input:{type:'magiclink',email:'invalid'}});assert.equal(r.status,400);assert.equal(r.calls.length,0);
  r=await scenario({input:{type:'signup',email:'fake@example.test',password:'short'}});assert.equal(r.body.reason,'invalid_password');assert.equal(r.calls.length,0);
  r=await scenario({permitted:false});assert.equal(r.status,429);assert.equal(r.calls.length,1);
  r=await scenario({throttleStatus:500});assert.equal(r.body.reason,'throttle_backend');assert.equal(r.calls.length,1);
  for(const nested of [false,true]){
    r=await scenario({nested});assert.equal(r.status,200);assert.equal(r.calls.length,3);
    assert.match(r.calls[2].payload.text,/https:/);assert.equal(r.calls[2].payload.from,'Lumen <auth@nopuna.fr>');
  }
  r=await scenario({input:{type:'magiclink',email:'fake@example.test'}});assert.equal(r.body.reason,'invalid_type');assert.equal(r.calls.length,0);
  r=await scenario({generated:{action_link:'https://evil.invalid/auth/v1/verify?token=fake&type=magiclink'}});
  assert.equal(r.body.reason,'confirmation_link_unavailable');assert.equal(r.calls.length,2);
  r=await scenario({providerStatus:403});assert.equal(r.status,502);assert.equal(r.body.reason,'mail_provider_rejected');assert.equal(r.errors[0][1].reason,'mail_provider_rejected');
  r=await scenario({providerBody:{}});assert.equal(r.body.reason,'mail_provider_invalid_response');
  r=await scenario({providerThrow:true});assert.equal(r.body.reason,'mail_provider_unavailable');
  r=await scenario({env:{LUMEN_BRANDED_LINKS_ENABLED:'true'},input:{type:'recovery',email:'fake@example.test'},generated:{action_link:BASE+'/auth/v1/verify?token='+('b'.repeat(64))+'&type=recovery'}});
  assert.equal(r.status,200);assert.match(r.calls[2].payload.html,/https:\/\/lumen\.nopuna\.fr\/\?lumen_confirm=/);
  assert.doesNotMatch(r.calls[2].payload.html,/123456/);
  r=await scenario({input:{type:'signup',email:'fake@example.test',password:'a-valid-password'}});assert.equal(r.status,200);assert.equal(r.calls[1].payload.password,'a-valid-password');
  for(const bound of [false,true]){
    const key='f'.repeat(64),id='00000000-0000-4000-8000-000000001057';
    r=await scenario({env:{LUMEN_BRANDED_LINKS_ENABLED:'true'},bound,generated:{id},
      input:{type:'signup',email:'fake@example.test',password:'a-valid-password',dailyGuest:{day:'2026-12-01',key}}});
    assert.equal(r.status,200);
    assert.deepEqual(r.calls[2].payload,{p_key:key,p_day:'2026-12-01',p_owner:id});
    assert.equal(r.calls[3].payload.html.includes('daily_signup=2026-12-01'),bound);
    assert(!r.calls[3].payload.html.includes(key),'possession secret stays out of the email');
  }
  // #876: a signup carries the guest's progress to the account it prepares, whatever
  // browser later opens the link. Only a signup may grow past 4 KiB, by its seed alone.
  {
    const id='00000000-0000-4000-8000-000000000876',guestSeed={solved:{0:1,1:1},badges:{},xp:40,shards:5,notes:'x'.repeat(8000)};
    r=await scenario({generated:{id},input:{type:'signup',email:'fake@example.test',password:'a-valid-password',guestSeed}});
    assert.equal(r.status,200);
    assert.deepEqual(r.calls[2].payload,{p_owner:id,p_seed:guestSeed});
    assert.equal(r.calls[3].url,'https://api.resend.com/emails');
    assert(!r.calls[3].payload.html.includes('xxxx'),'the seed stays out of the email');
    r=await scenario({generated:{id},handoffThrow:true,input:{type:'signup',email:'fake@example.test',password:'a-valid-password',guestSeed}});
    assert.equal(r.status,200,'a failed handoff never blocks the signup');
    r=await scenario({input:{type:'recovery',email:'fake@example.test',guestSeed}});
    assert.equal(r.status,413,'only a signup may carry a seed');assert.equal(r.calls.length,0);
    r=await scenario({input:{type:'signup',email:'fake@example.test',password:'a-valid-password',padding:'x'.repeat(5000)}});
    assert.equal(r.status,413,'a large signup without a seed is refused');assert.equal(r.calls.length,0);
    r=await scenario({input:{type:'signup',email:'fake@example.test',password:'a-valid-password',guestSeed:{solved:{},badges:{},notes:'x'.repeat(2097152)}}});
    assert.equal(r.status,413,'a seed above 2 MiB is refused');assert.equal(r.calls.length,0);
    r=await scenario({input:{type:'signup',email:'fake@example.test',password:'a-valid-password'}});
    assert(!r.calls.some(call=>call.url.includes('lumen_guest_handoff_bind')),'no seed, no handoff');
  }
  // #1294: the guest's ranking ticket is handed the same way, signup only, well-formed only.
  {
    const id='00000000-0000-4000-8000-000000001294',guestTicket='ab'.repeat(32);
    let r=await scenario({generated:{id},input:{type:'signup',email:'fake@example.test',password:'a-valid-password',guestTicket}});
    assert.equal(r.status,200);
    const bind=r.calls.find(call=>call.url.includes('lumen_guest_signup_ticket_bind'));
    assert.deepEqual(bind.payload,{p_owner:id,p_ticket:guestTicket});
    assert(!r.calls.at(-1).payload.html.includes(guestTicket),'the ticket stays out of the email');
    for(const bad of ['AB'.repeat(32),'ab'.repeat(31),{ticket:guestTicket}]){
      r=await scenario({generated:{id},input:{type:'signup',email:'fake@example.test',password:'a-valid-password',guestTicket:bad}});
      assert(!r.calls.some(call=>call.url.includes('lumen_guest_signup_ticket_bind')),'a malformed ticket is not handed');
    }
    r=await scenario({input:{type:'recovery',email:'fake@example.test',guestTicket}});
    assert(!r.calls.some(call=>call.url.includes('lumen_guest_signup_ticket_bind')),'a recovery hands no ticket');
  }
  for(const [locale,lang,button] of [['es','es','Restablecer mi contraseña'],['en','en','Reset my password'],['de','fr','Réinitialiser mon mot de passe']]){
    r=await scenario({input:{type:'recovery',email:'fake@example.test',locale}});
    assert.equal(r.status,200);
    assert.equal(r.calls.length,3);
    assert(r.calls[2].payload.html.includes('lang="'+lang+'"'));
    assert(r.calls[2].payload.html.includes(button));
  }
  console.log('Lumen mail regressions passed: signup/recovery, guest progress handoff (#876), blocked passwordless login, rate limits, provider failures and brand isolation; all requests mocked.');
})().catch(error=>{console.error(error);process.exitCode=1;});

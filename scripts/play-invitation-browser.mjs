// #1194: admin panel of the Android invitation in a real browser with a synthetic
// server. The server answer is the only source of displayed state.
import assert from 'node:assert/strict';
export async function verifyPlayInvitationPanel({ evaluate }) {
  await evaluate(
    `(async()=>{
  const {mountPlayInvitation}=await import('/src/ui/play-invitation-panel.js');
  const calls=[],history=[];let active=false,campaign=true,fail=false,allow=true;
  const client={rpc:async(name,a)=>{
   calls.push({name,...a});await new Promise(r=>setTimeout(r,30));
   if(fail)return {data:null,error:{code:'PGRST301'}};
   let changed=false;
   if(a.p_action==='enable'&&!active){active=true;changed=true}
   if(a.p_action==='disable'&&active){active=false;changed=true}
   if(changed)history.unshift({action:a.p_action,occurred_at:new Date().toISOString()});
   if(a.p_action==='suspend'&&campaign){campaign=false;changed=true}
   if(a.p_action==='resume'&&!campaign){campaign=true;changed=true}
   return {data:{changed,campaign_active:campaign,active,native_seen_at:null,history}};
  }};
  const host=document.createElement('div');document.body.append(host);
  await mountPlayInvitation(host,{client,owner:'synthetic-admin',target:'synthetic-player',authorized:()=>allow});
  window.playInviteFixture={host,calls,fail:v=>{fail=v},deny:()=>{allow=false}};
  host.querySelector('details').open=true;
 })()`,
    true,
  );
  const until = async (expr, label) => {
    for (let i = 0; i < 100; i++) {
      if (await evaluate(expr)) return;
      await new Promise((r) => setTimeout(r, 25));
    }
    throw Error('Timed out: ' + label);
  };
  const host = 'window.playInviteFixture.host';
  const state = () =>
    evaluate(`(()=>{const h=${host},b=[...h.querySelectorAll('button')];return {state:h.querySelector('[data-play-invite-state]').dataset.playInviteState,
     text:h.querySelector('[data-play-invite-state]').textContent,actions:b.map(x=>x.dataset.playInviteAction),
     status:h.querySelector('[data-play-invite-status]').textContent,history:h.querySelectorAll('li').length,
     calls:window.playInviteFixture.calls.map(c=>c.p_action),overflow:document.documentElement.scrollWidth>innerWidth}})()`);
  const press = async (action) => {
    const before = (await state()).calls.length;
    await evaluate(`${host}.querySelector('[data-play-invite-action="${action}"]').click()`);
    await until(
      `window.playInviteFixture.calls.length>${before}&&!${host}.querySelector('button').disabled`,
      action,
    );
  };
  await until(`!!${host}.querySelector('[data-play-invite-state]')`, 'panel loaded');
  let s = await state();
  assert.deepEqual(
    [s.state, s.actions, s.calls],
    ['off', ['enable', 'suspend'], ['list']],
    'off by default',
  );
  assert.equal(
    await evaluate(`window.playInviteFixture.calls[0].p_target_user_id`),
    'synthetic-player',
  );
  await press('enable');
  s = await state();
  assert.deepEqual([s.state, s.actions, s.history], ['on', ['disable', 'suspend'], 1]);
  assert.match(s.status, /ce compte seulement/);
  await press('suspend');
  s = await state();
  assert.deepEqual(
    [s.state, s.actions],
    ['suspended', ['disable', 'resume']],
    'suspended campaign is said plainly',
  );
  await press('resume');
  await evaluate('window.playInviteFixture.fail(true)');
  await press('disable');
  s = await state();
  assert.equal(s.state, 'on', 'an unconfirmed change is never displayed');
  assert.match(s.status, /non confirmée/);
  await evaluate('window.playInviteFixture.fail(false)');
  await press('disable');
  s = await state();
  assert.deepEqual([s.state, s.history, s.overflow], ['off', 2, false]);
  await evaluate('window.playInviteFixture.deny()');
  const before = s.calls.length;
  await evaluate(`${host}.querySelector('[data-play-invite-action="enable"]').click()`);
  await new Promise((r) => setTimeout(r, 120));
  assert.equal((await state()).calls.length, before, 'a stale panel sends nothing');
  await evaluate(`${host}.remove()`);
  return { playInvitationPanel: true };
}

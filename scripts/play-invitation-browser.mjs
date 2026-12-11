// #1194: admin panel of the Android invitation in a real browser with a synthetic
// server. The server answer is the only source of displayed state.
import assert from 'node:assert/strict';
export async function verifyPlayInvitationPanel({ evaluate }) {
  await evaluate(
    `(async()=>{
  const {mountPlayInvitation}=await import('/src/ui/play-invitation-panel.js');
  const calls=[],history=[];let active=false,campaign=true,fail=false,allow=true,paused=null;
  const client={rpc:async(name,a)=>{
   if(name==='lumen_admin_play_campaign'){window.__campaignReads=(window.__campaignReads||0)+1;return {data:{days:14,measured_since:'2026-12-04',external_accounts:4,external_three_days:1,
    invitation:{invited:2,shown:1,install_clicked:1,open_clicked:0,later:1,native_seen:0},
    daily:[{day:'2026-12-03',covered:false,external:null,internal:null},{day:'2026-12-04',covered:true,external:4,internal:2}]}}}
   calls.push({name,...a});await new Promise(r=>setTimeout(r,30));
   if(fail)return {data:null,error:{code:'PGRST301'}};
   let changed=false;
   if(a.p_action==='enable'&&!active){active=true;changed=true;paused=null}
   if(a.p_action==='disable'&&active){active=false;changed=true}
   if(changed)history.unshift({action:a.p_action,occurred_at:new Date().toISOString()});
   if(a.p_action==='suspend'&&campaign){campaign=false;changed=true}
   if(a.p_action==='resume'&&!campaign){campaign=true;changed=true}
   return {data:{changed,campaign_active:campaign,active,native_seen_at:null,paused_until:active?paused:null,history,shown_count:active?2:0,first_shown_at:active?'2026-12-03T10:00:00Z':null,
    last_shown_at:active?'2026-12-04T10:00:00Z':null,install_clicked_at:active?'2026-12-04T10:01:00Z':null,open_clicked_at:null,later_at:null,native_days_14:3}};
  }};
  const host=document.createElement('div');document.body.append(host);
  await mountPlayInvitation(host,{client,owner:'synthetic-admin',target:'synthetic-player',authorized:()=>allow});
  window.playInviteFixture={host,calls,fail:v=>{fail=v},deny:()=>{allow=false},pause:v=>{paused=v}};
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
     status:h.querySelector('[data-play-invite-status]').textContent,history:h.querySelectorAll('.play-invitation-admin-history li').length,
     funnel:[...h.querySelectorAll('[data-play-invite-funnel] li')].map(x=>x.textContent),
     follow:[...h.querySelectorAll('[data-play-invite-follow] tbody tr')].map(r=>[...r.cells].map(c=>c.textContent).join('|')),
     summary:h.querySelector('[data-play-invite-summary]')?.textContent||'',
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
  assert.equal(s.funnel.length, 3, 'shown, install, days in the application');
  assert.match(s.funnel[0], /affichée 2 fois/);
  await until(
    `${host}.querySelectorAll('[data-play-invite-follow] tbody tr').length===2`,
    'campaign follow-up',
  );
  s = await state();
  assert.deepEqual(
    s.follow,
    ['03/12/2026|—|—', '04/12/2026|4|2'],
    'an unmeasured day is a dash, never a zero',
  );
  assert.match(s.summary, /4 comptes externes/);
  assert.equal(await evaluate('window.__campaignReads'), 1, 'one aggregated read per opening');
  // The player answered: the administrator reads the pause at the next server answer,
  // and a new activation (remove, then invite again) clears it.
  await evaluate("window.playInviteFixture.pause('2026-12-07T10:00:00Z')");
  await press('suspend');
  await press('resume');
  s = await state();
  assert.equal(s.state, 'paused');
  assert.match(s.text, /en pause jusqu’au 07.12.2026/);
  await press('disable');
  await press('enable');
  s = await state();
  assert.equal(s.state, 'on', 'a new activation starts without pause');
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
  assert.deepEqual([s.state, s.history, s.overflow], ['off', 4, false]);
  await evaluate('window.playInviteFixture.deny()');
  const before = s.calls.length;
  await evaluate(`${host}.querySelector('[data-play-invite-action="enable"]').click()`);
  await new Promise((r) => setTimeout(r, 120));
  assert.equal((await state()).calls.length, before, 'a stale panel sends nothing');
  await evaluate(`${host}.remove()`);
  return { playInvitationPanel: true };
}

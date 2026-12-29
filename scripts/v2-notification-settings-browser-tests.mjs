// #1349 / #1035 · Real page, shipped V2, on a phone: Mon espace → Préférences has one
// « Notifications » row that opens a dedicated screen (title, back, no folding panel).
// One switch « Rappel du Défi du jour » for the account; this phone's state below it with
// the action that fits; a loading state and a network failure that show neither a switch
// nor an invitation; a reconnection that asks nothing when the phone is ready; an action
// on this phone that never touches another device; the friends' notifications in the same
// screen when the account is served. The backend is a page fixture following the SQL
// contract of lumen_daily_push_v1 / lumen_social_push_v1; no real push service is used.
// LUMEN_NOTIF_SHOTS=<directory> also writes a PNG of each main state (390 × 844, French).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { connectBrowser, navigateAndWait, acknowledgeLearningMilestones } from './cdp-client.mjs';
import { fixture as recapFixture } from './v2-browser-fixture.mjs';

const { send, evaluate, errors } = await connectBrowser();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BASE = process.env.LUMEN_TEST_URL || 'http://127.0.0.1:8000/';
const SHOTS = process.env.LUMEN_NOTIF_SHOTS || '';
const OWNER = '00000000-0000-4000-8000-000001349001';
const THIS_PHONE = '00000000-0000-4000-8000-0000000000aa';
const OTHER_PHONE = '00000000-0000-4000-8000-0000000000bb';
const VAPID = 'B' + 'A'.repeat(86);
// The wording says « ce téléphone » on a phone and « cet appareil » on a computer.
const PHONE_UA =
  'Mozilla/5.0 (Linux; Android 15; Pixel 6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const solved = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [i, 1]));
const profile = {
  solved: solved(12),
  historyBackup: solved(12),
  badges: {},
  stars: {},
  performances: {},
  noHint: {},
  canonicalQuestState: {},
  xp: 100,
  shards: 10,
  skyScore: 10,
  skyHistoryVersion: 4,
  walletRevision: 1,
  daily: { dates: {}, rewards: {} },
  challenges: {},
};

// `server`: {consented, revision, devices:{id:endpoint}, available, preview, social:
// null|{categories:{}}, mode:'ok'|'hold'|'fail'}. `phone`: {permission, grant, enrolled}.
function fixture({ server, phone, signedIn = true, locale = 'fr', keepStorage = false }) {
  return `${keepStorage ? '' : 'localStorage.clear();'}localStorage.setItem('lumen.locale',${JSON.stringify(locale)});localStorage.setItem('lumenPushChoice','off');
  ${keepStorage ? '' : `localStorage.setItem('lumenProgressV1',${JSON.stringify(JSON.stringify(profile))});`}
  for(const k of ['lumenTutorialSeen','lumenTutorialCompletedV1','lumenSkyTourSeen'])localStorage.setItem(k,'1');
  ${signedIn ? `localStorage.setItem('lumenCloudOwnerId',${JSON.stringify(OWNER)});` : ''}
  const kept=${keepStorage}&&JSON.parse(sessionStorage.getItem('notifFixture')||'null');
  // An enrolled phone holds its browser subscription and the worker's local switch.
  window.push=kept||{server:${JSON.stringify(server)},phone:${JSON.stringify(phone)},prompts:0,endpoints:0,calls:[],
   local:${phone.enrolled ? 'true' : 'null'},sub:${JSON.stringify(phone.enrolled ? (server.devices[THIS_PHONE] ?? 'https://fcm.googleapis.com/fcm/send/this-phone-0') : null)}};
  addEventListener('pagehide',()=>sessionStorage.setItem('notifFixture',JSON.stringify(window.push)));
  ${
    phone.enrolled && !keepStorage
      ? `localStorage.setItem('lumenDailyPushDeviceV1',JSON.stringify({owner:${JSON.stringify(OWNER)},id:${JSON.stringify(THIS_PHONE)},timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,language:${JSON.stringify(locale)},refreshedAt:Date.now()}));`
      : ''
  }
  Object.defineProperty(Notification,'permission',{configurable:true,get:()=>window.push.phone.permission});
  Notification.requestPermission=async()=>{window.push.prompts++;if(window.push.phone.grant)window.push.phone.permission=window.push.phone.grant;return window.push.phone.permission};
  // The reminder and the friends' registrations of this browser; the game's own worker is untouched.
  const registration=name=>({scope:location.origin+'/src/ui/'+name+'/',update:async()=>{},
   active:{state:'activated',postMessage(message,[port]){if(name==='notifications')window.push.local=message.enabled;port.postMessage(true)}},
   pushManager:{getSubscription:async()=>window.push.sub?{endpoint:window.push.sub,options:{},toJSON:()=>({endpoint:window.push.sub,keys:{p256dh:'B'+'A'.repeat(86),auth:'A'.repeat(22)}}),unsubscribe:async()=>{window.push.sub=null;return true}}:null,
    subscribe:async()=>{window.push.sub='https://fcm.googleapis.com/fcm/send/this-phone-'+(++window.push.endpoints);return registration(name).pushManager.getSubscription()}}});
  const workers=navigator.serviceWorker,realGet=workers.getRegistration.bind(workers),realRegister=workers.register.bind(workers);
  const pushScope=value=>/\\/src\\/ui\\/(social-)?notifications\\//.exec(String(value||''))?.[0].split('/')[3];
  workers.getRegistration=scope=>pushScope(scope)?Promise.resolve(registration(pushScope(scope))):realGet(scope);
  workers.register=(path,options)=>/(daily|social)-push-worker/.test(path)?Promise.resolve(registration(pushScope(options.scope))):realRegister(path,options);
  const daily=args=>{
   const s=window.push.server,action=args.p_action;window.push.calls.push(action);
   if(action!=='read'){
    if(action!=='unlink'&&s.revision!==args.p_expected_revision)return {error:{code:'40001',message:'push_stale_revision'}};
    if(action==='enable'&&s.failEnable)return {error:{message:'Failed to fetch'}};
    if(action==='enable'){if(args.p_confirm_daily!==true)return {error:{message:'push_consent_required'}};s.devices[args.p_device_id]=args.p_subscription.endpoint;if(!s.consented){s.consented=true;s.revision++}}
    if(action==='unlink'){delete s.devices[args.p_device_id];s.revision++}
    if(action==='disable'){s.consented=false;s.revision++}
   }
   return {data:{version:1,available:s.available,preview:s.preview,dailyEnabled:s.consented,revision:s.revision,reminderHour:18,vapidPublicKey:s.available?${JSON.stringify(VAPID)}:null,
    deviceRegistered:!!args.p_device_id&&Object.hasOwn(s.devices,args.p_device_id)}};
  };
  const social=args=>{
   const s=window.push.server.social;
   if(!s)return {data:{version:1,available:false,offered:[],categories:{},deviceRegistered:false,vapidPublicKey:null}};
   if(args.p_action==='enable'){s.categories[args.p_category]=true;s.device=args.p_device_id}
   if(args.p_action==='disable')delete s.categories[args.p_category];
   return {data:{version:1,available:true,offered:['friend_challenge','duel_result','daily_result','weekly_recap','virtual_challenge'],categories:{...s.categories},
    deviceRegistered:!!args.p_device_id&&s.device===args.p_device_id,vapidPublicKey:${JSON.stringify(VAPID)}}};
  };
  const pushRpc=async(name,args)=>{
   const mode=window.push.server.mode;
   if(mode==='hold')await new Promise(resolve=>{(window.push.release??=[]).push(resolve)});
   if(window.push.server.mode==='fail')return {error:{message:'Failed to fetch'}};
   return name==='lumen_daily_push_v1'?daily(args):social(args);
  };
  const session=()=>window.signedOut?null:${signedIn ? `{user:{id:${JSON.stringify(OWNER)}}}` : 'null'};
  window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:session()}}),getUser:async()=>({data:{user:session()?.user??null}}),
    onAuthStateChange:(cb)=>{window.authCb=cb;return {data:{subscription:{unsubscribe(){}}}}}},
   rpc:async(name,args)=>{
    if(name==='lumen_daily_push_v1'||name==='lumen_social_push_v1')return pushRpc(name,args);
    if(name==='lumen_adventure_podium_v1'){
      if(!window.push.server.podium)return {error:{code:'PGRST202'}};
      if(args.p_expected_user_id!==${JSON.stringify(OWNER)})return {error:{code:'42501'}};
      const data=window.podiumFixture??={enabled:true,events:[]};
      if(typeof args.p_enabled==='boolean')data.enabled=args.p_enabled;
      return {data:{enabled:data.enabled,events:data.enabled?data.events:[]}};
    }
    if(name==='lumen_competition_ranking'){
      window.podiumRanking=args;
      return {data:{scoringVersion:2,rows:[],top:[],participants:0,participating:true,offset:0,more:false}};
    }
    if(name==='lumen_ranking_account')return {data:{nicknameRequired:false,withdrawn:false,participating:true}};
    if(name==='lumen_get_commerce_config')return {data:{premiumEnabled:true,stats:true}};
    if(name==='lumen_get_commerce_state')return {data:{premium:{active:false},preview:false}};
    if(name==='lumen_get_internal_capabilities')return {data:[]};
    if(name==='lumen_restore_profile')return {data:${JSON.stringify(profile)}};
    if(name==='lumen_get_progress')return {data:Array.from({length:12},(_,i)=>({puzzle_id:i+1}))};
    if(name==='lumen_get_engagement')return {data:[{rewarded_days:{}}]};if(name==='lumen_cas_profile')return {data:true};
    if(name==='lumen_canonical_command_version'||name==='lumen_legacy_command_version')return {error:{code:'PGRST202'},status:404};return {data:[]}}})};`;
}

const baseServer = (over = {}) => ({
  consented: false,
  revision: 0,
  devices: {},
  available: true,
  preview: false,
  social: null,
  mode: 'ok',
  ...over,
});
const readyServer = (over = {}) =>
  baseServer({
    consented: true,
    revision: 1,
    devices: { [THIS_PHONE]: 'https://fcm.googleapis.com/fcm/send/this-phone-0' },
    ...over,
  });

async function open({
  server,
  phone,
  width = 390,
  height = 844,
  keepStorage = false,
  userAgent = PHONE_UA,
  ...rest
}) {
  await send('Emulation.setUserAgentOverride', { userAgent });
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    mobile: true,
    deviceScaleFactor: SHOTS ? 2 : 1,
  });
  const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', {
    source: fixture({ server, phone, keepStorage, ...rest }),
  });
  await navigateAndWait({ send, evaluate }, keepStorage ? 'Page.reload' : 'Page.navigate', {
    url: BASE,
  });
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  await sleep(700);
  await acknowledgeLearningMilestones(evaluate).catch(() => {});
  await evaluate(
    `for(const id of ['questStart','returnToast'])document.getElementById(id)?.setAttribute('hidden','')`,
  );
}
async function until(expression, timeout = 4000) {
  for (let waited = 0; waited < timeout; waited += 100) {
    if (await evaluate(expression)) return true;
    await sleep(100);
  }
  return false;
}
const openMenu = async () => {
  if (await evaluate(`document.getElementById('mobileAuthPopover').hidden`))
    await evaluate(`document.getElementById('mobileAccount').click()`);
  await sleep(150);
};
async function openScreen() {
  await openMenu();
  await evaluate(
    `(()=>{const s=document.getElementById('mySpacePreferences');if(!s.open)s.querySelector('summary').click()})()`,
  );
  await sleep(120);
  await evaluate(`document.getElementById('mySpaceNotifications').click()`);
  await sleep(150);
}
const settled = () =>
  until(
    `!document.getElementById('notifDaily').hidden&&!document.getElementById('notifDailySwitch').disabled`,
  );
// What a player sees in the screen: only displayed elements count.
const view = () =>
  evaluate(`(()=>{const $=id=>document.getElementById(id),seen=e=>!!e&&e.checkVisibility(),text=id=>seen($(id))?$(id).textContent.trim():null;
   const screen=$('notificationSettings');
   return {open:seen(screen),title:text('notificationSettingsTitle'),load:text('notifLoad'),retry:seen($('notifRetry')),
    switch:seen($('notifDailySwitch'))?$('notifDailySwitch').getAttribute('aria-checked'):null,switchDisabled:$('notifDailySwitch').disabled,
    label:text('notifDailyLabel'),copy:text('notifDailyCopy'),season:text('notifDailySeason'),scope:text('notifDailyScope'),
    phone:seen($('notifPhone'))?$('notifPhone').dataset.state:null,phoneTitle:text('notifPhoneTitle'),phoneStatus:text('notifPhoneStatus'),
    action:text('notifPhoneAction'),howTo:seen($('notifPhoneHowTo')),recheck:seen($('notifPhoneRecheck')),test:seen($('notifPhoneTest')),
    remove:text('notifPhoneRemove'),notice:text('notifDailyNotice'),
    friends:seen($('notifFriends'))?[...$('notifFriends').querySelectorAll('.notif-item')].filter(seen).map(e=>[e.querySelector('strong').textContent,e.querySelector('.notif-switch').getAttribute('aria-checked')]):null,
    buttons:[...screen.querySelectorAll('button')].filter(seen).map(b=>b.getAttribute('aria-label')||b.textContent.trim()||b.getAttribute('aria-labelledby'))}})()`);
const state = () =>
  evaluate(
    `({server:window.push.server,prompts:window.push.prompts,sub:window.push.sub,local:window.push.local,calls:window.push.calls,device:JSON.parse(localStorage.getItem('lumenDailyPushDeviceV1')||'null')})`,
  );
async function shot(name) {
  if (!SHOTS) return;
  await sleep(250);
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(SHOTS + '/' + name + '.png', Buffer.from(data, 'base64'));
}
const click = async (id) => {
  await evaluate(`document.getElementById(${JSON.stringify(id)}).click()`);
  await sleep(150);
};
const key = async (k, code) => {
  for (const type of ['keyDown', 'keyUp'])
    await send('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: code });
  await sleep(120);
};

const results = [];
try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Network.setBlockedURLs', { urls: ['*supabase*'] });

  // #1388: exercise the shipped Preferences → bell → exact adventure path.
  await open({
    server: readyServer({ podium: true }),
    phone: { permission: 'denied', enrolled: false },
  });
  await openScreen();
  assert(await until("document.getElementById('notifPodium').dataset.state==='ready'"));
  assert.equal(
    await evaluate("document.getElementById('notifPodiumSwitch').getAttribute('aria-checked')"),
    'true',
    'the bell is on without any choice',
  );
  assert.deepEqual(
    await evaluate(
      "['notifBellTitle','notifPushTitle'].map(id=>document.getElementById(id).lastElementChild.textContent)",
    ),
    ['Dans la cloche', 'Notifications push'],
  );
  await shot('00-cloche-et-push');
  for (const expected of ['false', 'true']) {
    await evaluate("document.getElementById('notifPodiumSwitch').click()");
    assert(
      await until(
        `document.getElementById('notifPodiumSwitch').getAttribute('aria-checked')==='${expected}'`,
      ),
    );
  }
  assert.equal(
    await evaluate('window.push.prompts'),
    0,
    'the bell choice never requests phone permission',
  );
  await evaluate(`window.podiumFixture.events=[{id:'100',adventureId:'real-adventure-02',newPlace:null,at:new Date().toISOString()},{id:'101',adventureId:'real-adventure-02',newPlace:2,at:new Date().toISOString()}];
    document.getElementById('notificationSettingsBack').click();
    document.getElementById('mobileAccount').click();
    document.getElementById('v2Bell').click();`);
  assert(
    await until("!!document.querySelector('[data-kind=adventure-podium]')"),
    'new bell notification',
  );
  const podiumCopy = await evaluate(
    "[...document.querySelectorAll('[data-kind=adventure-podium] strong')].map(e=>e.textContent).join(' / ')",
  );
  // #1509: two moves of one ranking are one card, its newest move.
  assert.match(podiumCopy, /^Tu passes à la place n°2 [^/]*$/);
  await evaluate("document.querySelector('[data-kind=adventure-podium]').click()");
  assert(
    await until(
      "!document.getElementById('groupRankingModal').hidden&&window.podiumRanking?.p_id==='real-adventure-02'",
    ),
  );
  assert.equal(await evaluate('window.podiumRanking.p_scope'), 'general');
  results.push({
    adventurePodium: 'on by default, revocable, no device prompt, bell and exact adventure',
  });

  // 1 · Navigation: one row, a dedicated screen, back; no folding panel anywhere.
  for (const [width, height] of [
    [320, 568],
    [390, 844],
  ]) {
    await open({
      server: readyServer(),
      phone: { permission: 'granted', enrolled: true },
      width,
      height,
    });
    await openMenu();
    await evaluate(`document.querySelector('#mySpacePreferences summary').click()`);
    await sleep(120);
    const prefs =
      await evaluate(`(()=>{const p=document.getElementById('mySpacePreferences'),seen=e=>e.checkVisibility();
      return {rows:[...p.querySelectorAll('.my-space-body > *')].filter(seen).map(e=>e.id),
       folding:[...p.querySelectorAll('details')].length,
       legacy:['dailyPushSettings','socialPushSettings'].map(id=>document.getElementById(id).checkVisibility()),
       row:{tag:document.getElementById('mySpaceNotifications').tagName,text:document.getElementById('mySpaceNotifications').textContent.trim(),
        height:Math.round(document.getElementById('mySpaceNotifications').getBoundingClientRect().height)}}})()`);
    assert.deepEqual(prefs.rows, ['gameLocaleSetting', 'mySpaceNotifications']);
    assert.equal(prefs.folding, 0, 'no folding panel in Préférences');
    assert.deepEqual(prefs.legacy, [false, false], 'the V1 panels are not shown in V2');
    assert.deepEqual(
      [prefs.row.tag, prefs.row.text, prefs.row.height >= 38],
      ['BUTTON', 'Notifications', true],
    );
    if (width === 390) await shot('01-preferences-ligne-notifications');
    await click('mySpaceNotifications');
    assert.equal(await settled(), true);
    const screen = await view();
    assert.deepEqual([screen.open, screen.title], [true, 'Notifications']);
    const layout =
      await evaluate(`(()=>{const m=document.getElementById('mobileAuthPopover'),s=document.getElementById('notificationSettings'),b=document.getElementById('notificationSettingsBack').getBoundingClientRect(),sw=document.getElementById('notifDailySwitch').getBoundingClientRect(),r=m.getBoundingClientRect();
      return {others:[...m.children].filter(e=>e!==s&&e.checkVisibility()).map(e=>e.id||e.className),focus:document.activeElement.id,
       back:[Math.round(b.width),Math.round(b.height)],switchInside:sw.right<=r.right&&sw.left>=r.left,
       overflowX:m.scrollWidth>m.clientWidth+1||document.documentElement.scrollWidth>innerWidth,inside:r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight,
       backLabel:document.getElementById('notificationSettingsBack').getAttribute('aria-label'),role:document.getElementById('notifDailySwitch').getAttribute('role'),
       name:document.getElementById(document.getElementById('notifDailySwitch').getAttribute('aria-labelledby')).textContent}})()`);
    assert.deepEqual(layout.others, [], 'the screen replaces the list of Mon espace');
    assert.equal(layout.focus, 'notificationSettingsTitle', 'focus moves to the screen title');
    assert(layout.back[0] >= 44 && layout.back[1] >= 44, 'back is a 44 px target: ' + layout.back);
    assert.deepEqual(
      [layout.switchInside, layout.overflowX, layout.inside],
      [true, false, true],
      'fits ' + width + ' × ' + height,
    );
    assert.deepEqual(
      [layout.backLabel, layout.role, layout.name],
      ['Retour à Mon espace', 'switch', 'Rappel du Défi du jour'],
    );
    // Back returns to the list, focus on the row; Escape does the same, then closes Mon espace.
    await click('notificationSettingsBack');
    assert.deepEqual(
      await evaluate(
        `[document.getElementById('notificationSettings').checkVisibility(),document.getElementById('mySpaceNotifications').checkVisibility(),document.activeElement.id]`,
      ),
      [false, true, 'mySpaceNotifications'],
    );
    await click('mySpaceNotifications');
    await key('Escape', 27);
    assert.deepEqual(
      await evaluate(
        `[document.getElementById('notificationSettings').checkVisibility(),document.getElementById('mobileAuthPopover').hidden]`,
      ),
      [false, false],
      'Escape goes back one level',
    );
    await key('Escape', 27);
    assert.equal(await evaluate(`document.getElementById('mobileAuthPopover').hidden`), true);
    // Closed from the screen (outside tap): the next opening starts from the list.
    await openScreen();
    await evaluate(`document.getElementById('mobileAccount').click()`);
    await sleep(120);
    await openMenu();
    assert.deepEqual(
      await evaluate(
        `[document.getElementById('notificationSettings').checkVisibility(),document.getElementById('mySpaceAccount').checkVisibility()]`,
      ),
      [false, true],
    );
    results.push({ navigation: width + 'x' + height });
  }

  // 2 · Account on + phone ready: a clear state, no action to take, nothing written.
  await open({ server: readyServer(), phone: { permission: 'granted', enrolled: true } });
  await openScreen();
  assert.equal(await settled(), true);
  let v = await view();
  assert.deepEqual(
    [v.switch, v.phone, v.phoneTitle, v.phoneStatus, v.action, v.remove],
    [
      'true',
      'ready',
      'Sur ce téléphone',
      'Prêt : le rappel arrive sur ce téléphone.',
      null,
      'Ne plus recevoir sur ce téléphone',
    ],
  );
  assert.equal(v.label, 'Rappel du Défi du jour');
  assert.equal(v.copy, 'À 18 h, heure de ce téléphone, tant que tu n’as pas joué le défi du jour.');
  assert.equal(v.scope, 'Ce choix vaut pour ton compte, sur tous tes appareils.');
  assert.equal(v.friends, null, 'no friends block while the account is not served');
  // « Défi de l'Avent » is only the seasonal name of the same reminder: the setting keeps
  // its name all year and says so while a seasonal event is on.
  const seasonal = await evaluate(`document.body.dataset.seasonal||''`);
  if (seasonal) assert.match(v.season, /Défi du jour s’appelle .+ : c’est le même rappel\./);
  else assert.equal(v.season, null);
  assert.deepEqual(
    (await state()).calls.filter((c) => c !== 'read'),
    [],
  );
  await shot('02-compte-active-telephone-pret');
  results.push({ ready: true, seasonal: seasonal || 'none' });

  // 3 · Close / reopen, then a reconnection (sign-out, same account back): the phone is
  // recognised again without a permission request, a second device or a new accord.
  await open({
    server: readyServer(),
    phone: { permission: 'granted', enrolled: true },
    keepStorage: true,
  });
  await evaluate(`(()=>{window.signedOut=true;window.authCb('SIGNED_OUT',null)})()`);
  await sleep(400);
  assert.equal((await state()).sub, null, 'a signed-out phone no longer receives');
  assert.equal(
    await evaluate(`document.getElementById('mySpaceNotifications').hidden`),
    true,
    'no notification row without an account',
  );
  await evaluate(
    `(()=>{window.signedOut=false;window.authCb('SIGNED_IN',{user:{id:${JSON.stringify(OWNER)}}})})()`,
  );
  assert.equal(
    await until(
      `!!window.push.sub&&window.push.local===true&&window.push.server.devices[${JSON.stringify(THIS_PHONE)}]===window.push.sub`,
    ),
    true,
    'the registration is repaired as soon as the account is back',
  );
  let s = await state();
  assert.deepEqual(
    [s.prompts, s.server.revision, s.server.consented, Object.keys(s.server.devices)],
    [0, 1, true, [THIS_PHONE]],
    'no permission request, same accord, same device',
  );
  await openScreen();
  assert.equal(await settled(), true);
  v = await view();
  assert.deepEqual([v.switch, v.phone, v.action], ['true', 'ready', null]);
  assert.equal(
    await evaluate(`document.getElementById('dailyPushOffer').checkVisibility()`),
    false,
    'no invitation',
  );
  results.push({ reconnection: 'recognised' });

  // 4 · Account on + permission never asked on this phone: the account stays on, the
  // phone says what is missing, one tap authorises it; another device is untouched.
  const other = { [OTHER_PHONE]: 'https://fcm.googleapis.com/fcm/send/other-phone' };
  await open({
    server: baseServer({ consented: true, revision: 3, devices: { ...other } }),
    phone: { permission: 'default', grant: 'granted' },
  });
  await openScreen();
  assert.equal(await settled(), true);
  v = await view();
  assert.deepEqual(
    [v.switch, v.phone, v.phoneStatus, v.action],
    [
      'true',
      'allow',
      'Rappel activé. Autorise les notifications sur ce téléphone.',
      'Autoriser les notifications',
    ],
  );
  assert.equal((await state()).prompts, 0, 'nothing is asked before the tap');
  await shot('03-compte-active-autorisation-manquante');
  await click('notifPhoneAction');
  assert.equal(await until(`document.getElementById('notifPhone').dataset.state==='ready'`), true);
  s = await state();
  assert.deepEqual([s.prompts, s.server.revision, s.server.consented], [1, 3, true]);
  assert.equal(s.server.devices[OTHER_PHONE], other[OTHER_PHONE], 'the other device is untouched');
  assert.equal(Object.keys(s.server.devices).length, 2);
  // Removing this phone keeps the account's reminder and the other device.
  await click('notifPhoneRemove');
  assert.equal(
    await until(`document.getElementById('notifPhone').dataset.state==='missing'`),
    true,
  );
  s = await state();
  assert.deepEqual(
    [s.server.consented, Object.keys(s.server.devices), s.sub, s.calls.includes('disable')],
    [true, [OTHER_PHONE], null, false],
  );
  v = await view();
  assert.deepEqual(
    [v.switch, v.phoneStatus, v.action],
    ['true', 'Rappel activé, mais pas encore reçu sur ce téléphone.', 'Recevoir sur ce téléphone'],
  );
  await shot('04-compte-active-telephone-non-inscrit');
  // A removed phone is not re-enrolled by itself at the next visit.
  await open({
    server: baseServer({ consented: true, revision: 4, devices: { ...other } }),
    phone: { permission: 'granted' },
    keepStorage: true,
  });
  await openScreen();
  assert.equal(await settled(), true);
  assert.deepEqual(
    [(await view()).phone, (await state()).calls.filter((c) => c !== 'read')],
    ['missing', ['enable', 'unlink']],
  );
  results.push({ allow: true, otherDeviceKept: true, removedStaysRemoved: true });

  // 5 · Account on + notifications blocked on this phone: the account stays on, the
  // phone explains, with the guided help and a re-check; no dead « enable » button.
  await open({
    server: baseServer({ consented: true, revision: 1, devices: { ...other } }),
    phone: { permission: 'denied' },
  });
  await openScreen();
  assert.equal(await settled(), true);
  v = await view();
  assert.deepEqual(
    [v.switch, v.phone, v.phoneStatus, v.action, v.howTo, v.recheck],
    [
      'true',
      'blocked',
      'Rappel activé, mais les notifications sont bloquées sur ce téléphone.',
      null,
      true,
      true,
    ],
  );
  await click('notifPhoneHowTo');
  assert.equal(
    await evaluate(
      `document.getElementById('notifPhoneHelp').checkVisibility()&&document.getElementById('notifPhoneHowTo').getAttribute('aria-expanded')`,
    ),
    'true',
  );
  await shot('05-compte-active-notifications-bloquees');
  await click('notifPhoneRecheck');
  await sleep(300);
  s = await state();
  assert.deepEqual([s.server.consented, s.calls.filter((c) => c !== 'read')], [true, []]);
  results.push({ blocked: true });

  // 6 · Account on, permission granted, phone enrolled before but no longer known by the
  // server (expired endpoint): repaired when the screen opens; if the repair cannot be
  // done, the phone offers « Réparer l'inscription » and the account stays on.
  await open({
    server: baseServer({ consented: true, revision: 2, devices: { ...other }, mode: 'ok' }),
    phone: { permission: 'granted', enrolled: true },
  });
  await openScreen();
  assert.equal(await until(`document.getElementById('notifPhone').dataset.state==='ready'`), true);
  s = await state();
  assert.deepEqual(
    [s.prompts, s.server.revision, Object.keys(s.server.devices).sort()],
    [0, 2, [THIS_PHONE, OTHER_PHONE].sort()],
    'repaired without a request, the accord and the other device untouched',
  );
  assert.notEqual(s.sub, 'https://fcm.googleapis.com/fcm/send/this-phone-0', 'a fresh endpoint');
  await open({
    server: baseServer({ consented: true, revision: 2, devices: { ...other }, failEnable: true }),
    phone: { permission: 'granted', enrolled: true },
  });
  await openScreen();
  assert.equal(await until(`document.getElementById('notifPhone').dataset.state==='repair'`), true);
  v = await view();
  assert.deepEqual(
    [v.switch, v.phoneStatus, v.action],
    [
      'true',
      'Rappel activé, mais l’inscription de ce téléphone est à rétablir.',
      'Réparer l’inscription',
    ],
  );
  await shot('05b-compte-active-inscription-a-reparer');
  await evaluate(`window.push.server.failEnable=false`);
  await click('notifPhoneAction');
  assert.equal(await until(`document.getElementById('notifPhone').dataset.state==='ready'`), true);
  s = await state();
  assert.deepEqual(
    [s.prompts, s.server.revision, s.server.consented, s.server.devices[OTHER_PHONE]],
    [0, 2, true, other[OTHER_PHONE]],
    'the manual repair asks nothing and keeps the accord and the other device',
  );
  results.push({ repaired: true, manualRepair: true });

  // 7 · Account off: the switch is off, nothing about this phone, nothing is asked. Turning
  // it on asks the permission once and enrols this phone; turning it off cuts the account.
  await open({ server: baseServer(), phone: { permission: 'default', grant: 'granted' } });
  await openScreen();
  assert.equal(await settled(), true);
  v = await view();
  assert.deepEqual([v.switch, v.phone, v.action, v.notice], ['false', null, null, null]);
  assert.deepEqual(v.buttons, ['Retour à Mon espace', 'notifDailyLabel']);
  await shot('06-compte-desactive');
  await click('notifDailySwitch');
  assert.equal(await until(`document.getElementById('notifPhone').dataset.state==='ready'`), true);
  s = await state();
  assert.deepEqual(
    [s.prompts, s.server.consented, s.local, (await view()).switch],
    [1, true, true, 'true'],
  );
  await click('notifDailySwitch');
  assert.equal(
    await until(
      `document.getElementById('notifDailySwitch').getAttribute('aria-checked')==='false'`,
    ),
    true,
  );
  s = await state();
  assert.deepEqual([s.server.consented, s.sub, s.local], [false, null, false]);
  results.push({ off: true, toggled: true });

  // 8 · Loading: said as such; no switch (nothing that reads « off »), no invitation.
  await open({
    server: readyServer({ mode: 'hold' }),
    phone: { permission: 'granted', enrolled: true },
  });
  await openScreen();
  v = await view();
  assert.deepEqual(
    [v.load, v.switch, v.phone, v.retry, v.friends],
    ['Chargement de tes réglages…', null, null, false, null],
  );
  assert.deepEqual(v.buttons, ['Retour à Mon espace']);
  assert.equal(
    await evaluate(`document.getElementById('dailyPushOffer').checkVisibility()`),
    false,
  );
  await shot('07-chargement');
  await evaluate(
    `(()=>{window.push.server.mode='ok';for(const release of window.push.release)release()})()`,
  );
  assert.equal(await settled(), true);
  assert.deepEqual([(await view()).switch, (await view()).load], ['true', null]);
  results.push({ loading: true });

  // 9 · Network failure: said as such, with « Réessayer »; no switch, no invitation, and
  // nothing changed on this phone. A retry that succeeds shows the real state.
  await open({
    server: readyServer({ mode: 'fail' }),
    phone: { permission: 'granted', enrolled: true },
  });
  await openScreen();
  assert.equal(await until(`document.getElementById('notifRetry').checkVisibility()`), true);
  v = await view();
  assert.deepEqual(
    [v.load, v.switch, v.phone],
    [
      'Impossible de charger tes réglages de notification. Vérifie ta connexion, puis réessaie.',
      null,
      null,
    ],
  );
  assert.deepEqual(v.buttons, ['Retour à Mon espace', 'Réessayer']);
  s = await state();
  assert.deepEqual(
    [s.sub !== null, s.local, s.prompts, s.device.id],
    [true, true, 0, THIS_PHONE],
    'a failed read changes nothing on this phone',
  );
  await shot('08-reseau-interrompu');
  await evaluate(`window.push.server.mode='ok'`);
  await click('notifRetry');
  assert.equal(await settled(), true);
  assert.deepEqual([(await view()).switch, (await view()).phone], ['true', 'ready']);
  results.push({ networkFailure: true });

  // 10 · #1035: an account served by the friends' pushes finds them in the same screen,
  // one switch per category, all off; one accord never gives another, nor the reminder's.
  await open({
    server: baseServer({ social: { categories: {} } }),
    phone: { permission: 'default', grant: 'granted' },
  });
  await openScreen();
  assert.equal(await settled(), true);
  assert.equal(await until(`document.getElementById('notifFriends').checkVisibility()`), true);
  v = await view();
  assert.deepEqual(v.friends, [
    ['Défis de mes amis', 'false'],
    ['Résultats de mes duels', 'false'],
    ['Classement du Défi du jour', 'false'],
    ['Bilan de la semaine', 'false'],
    ['Défis des compagnons virtuels', 'false'],
  ]);
  assert.equal(
    await evaluate(
      `document.getElementById('notificationSettings').contains(document.getElementById('notifFriends'))`,
    ),
    true,
  );
  await shot('09-notifications-des-amis');
  await click('notifSocialDuelSwitch');
  assert.equal(
    await until(
      `document.getElementById('notifSocialDuelSwitch').getAttribute('aria-checked')==='true'&&!document.getElementById('notifSocialDuelSwitch').disabled`,
    ),
    true,
  );
  v = await view();
  assert.deepEqual(
    v.friends.map(([, on]) => on),
    ['false', 'true', 'false', 'false', 'false'],
  );
  s = await state();
  assert.deepEqual(
    [s.server.social.categories, s.server.consented, v.switch],
    [{ duel_result: true }, false, 'false'],
    'the reminder is not touched by a friends accord',
  );
  await click('notifSocialDuelSwitch');
  assert.equal(
    await until(
      `document.getElementById('notifSocialDuelSwitch').getAttribute('aria-checked')==='false'`,
    ),
    true,
  );
  results.push({ friends: 'same screen, five switches' });

  // 11 · English and Spanish: same screen, translated.
  for (const [locale, title, label] of [
    ['en', 'Notifications', 'Daily Challenge reminder'],
    ['es', 'Notificaciones', 'Recordatorio del Reto del día'],
  ]) {
    await open({ server: readyServer(), phone: { permission: 'granted', enrolled: true }, locale });
    await openScreen();
    assert.equal(await settled(), true);
    v = await view();
    assert.deepEqual([v.title, v.label, v.phone], [title, label, 'ready']);
    assert.doesNotMatch(v.phoneStatus + v.copy + v.scope + v.remove, /téléphone|appareil|rappel/i);
  }
  results.push({ locales: ['fr', 'en', 'es'] });

  // 12 · On a computer the same screen says « cet appareil ».
  await open({
    server: readyServer(),
    phone: { permission: 'granted', enrolled: true },
    userAgent: DESKTOP_UA,
  });
  await openScreen();
  assert.equal(await settled(), true);
  v = await view();
  assert.deepEqual(
    [v.phoneTitle, v.phoneStatus, v.remove],
    [
      'Sur cet appareil',
      'Prêt : le rappel arrive sur cet appareil.',
      'Ne plus recevoir sur cet appareil',
    ],
  );
  results.push({ computer: 'cet appareil' });

  // 13 · A guest has no account choice: no row.
  await open({ server: baseServer(), phone: { permission: 'default' }, signedIn: false });
  await openMenu();
  assert.equal(
    await evaluate(`document.getElementById('mySpaceNotifications').checkVisibility()`),
    false,
  );
  results.push({ guest: 'no row' });

  // 14 · The morning recap lends the invitation band (v2-morning-recap-browser-tests.mjs
  // holds its one-screen contract). The wordings for an account whose reminder is on
  // (permission missing, phone not enrolled, registration to repair) keep that contract,
  // with the longer « yesterday not played » line, in the three languages.
  for (const [width, height] of [
    [360, 640],
    [390, 844],
  ]) {
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      mobile: true,
      deviceScaleFactor: 1,
    });
    const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', {
      source: recapFixture(true, null, undefined, false, 'fr'),
    });
    await navigateAndWait({ send, evaluate }, 'Page.navigate', { url: BASE });
    await send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    await sleep(1200);
    await acknowledgeLearningMilestones(evaluate).catch(() => {});
    const band = await evaluate(
      `(async()=>{
      const {setupDailyMorning}=await import('/src/ui/daily-morning.js');
      const {createTranslator}=await import('/src/ui/i18n.js');
      const offer=document.getElementById('dailyPushOffer'),home=offer.parentElement;
      const pushOffer={async morningOffer(host){host.append(offer);offer.hidden=false;
        document.getElementById('dailyPushOfferAsk').hidden=false;document.getElementById('dailyPushOfferBlocked').hidden=true;return true},
        releaseOffer(){offer.hidden=true;home.append(offer)}};
      const store=new Map(),client={};
      const board={day:'2026-12-05',final:true,my_run:{status:'completed',score:95,catchup:false},
        general:{participants:42,top:[{nickname:'Nébula',score:61,rank:1},{nickname:'Orion',score:70,rank:2},{nickname:'Vega',score:80,rank:3}],me:{rank:5,score:95}}};
      const morning=setupDailyMorning({document,storage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},
        context:()=>({owner:'morning-owner',client,day:'2026-12-06',enabled:true,localToday:'open',safe:true}),
        readBoard:async day=>day==='2026-12-06'?{day,my_run:null,general:{top:[]}}:board,
        pushOffer,t:createTranslator({locale:'fr'}).t,locale:()=>'fr',formatDuration:s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0')});
      await morning.wake();
      const r=document.getElementById('dailyMorningRecap');
      if(!r||!r.contains(offer)||offer.hidden)return {err:'no recap with its band'};
      const card=r.querySelector('.daily-morning-card'),line=r.querySelector('.daily-morning-mine');
      const title=document.getElementById('dailyPushOfferTitle'),text=document.getElementById('dailyPushOfferText'),button=document.getElementById('dailyPushOfferEnable');
      const fits=()=>{const box=card.getBoundingClientRect(),play=r.querySelector('.daily-closure-play').getBoundingClientRect();
        return card.scrollHeight<=card.clientHeight+1&&card.scrollWidth<=card.clientWidth+1&&box.top>=0&&box.bottom<=innerHeight&&play.bottom<=innerHeight};
      const tight=[];
      for(const locale of ['fr','en','es']){
        const t=createTranslator({locale}).t,device=t('notif.thisPhone');
        line.textContent=t('daily.morningMissed');
        for(const [titleKey,buttonKey] of [['notif.phoneAllow','daily.pushOpenSettings'],['notif.phoneMissing','notif.phoneEnrol'],['notif.phoneRepair','notif.phoneRepairAction']]){
          title.textContent=t(titleKey,{device});text.hidden=true;button.textContent=t(buttonKey,{device});
          if(!fits())tight.push(locale+' '+titleKey);
        }
      }
      morning.close?.();
      return {tight};
    })()`,
      true,
    );
    assert.deepEqual(band, { tight: [] }, 'band wordings at ' + width + '×' + height);
    // 28/12/2026: the real controller on the real band, Android refusing Lumen after a
    // reinstall. Real taps: the way to Android's switch replaces the first question, and
    // « Plus tard » closes the band even while the permission has not answered.
    const refused = await evaluate(
      `(async()=>{
      const {setupDailyMorning}=await import('/src/ui/daily-morning.js');
      const {setupDailyPushSettings}=await import('/src/ui/daily-push.js');
      const {createTranslator}=await import('/src/ui/i18n.js');
      const t=createTranslator({locale:'fr'}).t,opened=[],el=id=>document.getElementById(id);
      const state={version:1,owner:'morning-owner',available:true,dailyEnabled:true,deviceRegistered:false,revision:1,vapidPublicKey:'k'};
      let answers=true,late=null;
      const client={supported:true,permission:()=>'default',owner:()=>'morning-owner',read:async()=>({...state}),dismissed:()=>false,dismiss(){},
        enrolledHere:()=>false,recheck:async()=>'default',refreshDevice:async()=>{},
        enable:()=>answers?Promise.resolve(false):new Promise(resolve=>{late=()=>resolve(false)})};
      const pushOffer=setupDailyPushSettings({client,document,t,context:()=>'android-app',canOpenSettings:()=>true,openUrl:url=>opened.push(url)});
      const board={day:'2026-12-05',final:true,my_run:{status:'completed',score:95,catchup:false},
        general:{participants:42,top:[{nickname:'Nébula',score:61,rank:1},{nickname:'Orion',score:70,rank:2},{nickname:'Vega',score:80,rank:3}],me:{rank:5,score:95}}};
      const visible=id=>el(id).checkVisibility(),wait=ms=>new Promise(r=>setTimeout(r,ms)),out={};
      const fits=()=>{const card=document.querySelector('.daily-morning-card'),box=card.getBoundingClientRect();
        return card.scrollWidth<=card.clientWidth+1&&box.top>=0&&box.bottom<=innerHeight&&(card.scrollHeight<=card.clientHeight+1||getComputedStyle(card).overflowY==='auto')};
      const open=async()=>{const store=new Map(),m=setupDailyMorning({document,storage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},
        context:()=>({owner:'morning-owner',client,day:'2026-12-06',enabled:true,localToday:'open',safe:true}),
        readBoard:async day=>day==='2026-12-06'?{day,my_run:null,general:{top:[]}}:board,
        pushOffer,t,locale:()=>'fr',formatDuration:s=>String(s)});await m.wake();return m};
      const first=await open();
      out.title=el('dailyPushOfferTitle').textContent;
      answers=false;el('dailyPushOfferEnable').click();await wait(50);
      out.waiting=el('dailyPushOfferStatus').textContent;out.waitingFits=fits();out.laterFree=!el('dailyPushOfferLater').disabled;
      late();await wait(50);
      out.ask=visible('dailyPushOfferAsk');out.settings=visible('dailyPushOfferOpenSettings');out.refusedFits=fits();
      el('dailyPushOfferOpenSettings').click();await wait(50);out.opened=opened.length;
      el('dailyPushOfferLater').click();out.band=visible('dailyPushOffer');
      first.close();
      return out;
    })()`,
      true,
    );
    assert.deepEqual(
      refused,
      {
        title: 'Rappel activé. Autorise les notifications sur ce téléphone.',
        waiting:
          'Autorisation ou inscription en cours. Vérifie la demande de permission sur cet appareil.',
        waitingFits: true,
        laterFree: true,
        ask: false,
        settings: true,
        refusedFits: true,
        opened: 1,
        band: false,
      },
      'refused in Android at ' + width + '×' + height,
    );
  }
  results.push({
    morningBand: 'fits with every wording',
    androidRefusal: 'way out, « Plus tard » always answers',
  });

  assert.deepEqual(errors, []);
  if (process.argv[2])
    fs.writeFileSync(process.argv[2], JSON.stringify({ results, physicalDevice: false }, null, 2));
  console.log(JSON.stringify(results));
} finally {
  await send('Browser.close').catch(() => {});
}

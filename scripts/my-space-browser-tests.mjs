// #959 · Real page: four header actions with one visual language, and a compact
// « Mon espace » (language, help, report, one section open at a time, tips usable
// by touch and keyboard) for guests and signed-in players, at phone and desktop sizes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { connectBrowser, navigateAndWait, acknowledgeLearningMilestones } from './cdp-client.mjs';

const { send, evaluate, errors } = await connectBrowser();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OWNER = '00000000-0000-4000-8000-000000959101';
const SECOND_OWNER = '00000000-0000-4000-8000-000000959102';
const BASE = process.env.LUMEN_TEST_URL || 'http://127.0.0.1:8000/';
const solved = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [i, 1]));
const profile = (n) => ({
  solved: solved(n),
  historyBackup: solved(n),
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
});
function fixture(
  signedIn,
  locale,
  labGrant,
  publicFlag,
  keepStorage,
  standalone,
  shipped,
  rpcDelay,
  sessionOwner,
) {
  const p = profile(signedIn ? 12 : 2);
  return `${keepStorage ? '' : 'localStorage.clear();'}localStorage.setItem('lumen.locale',${JSON.stringify(locale)});localStorage.setItem('lumenPushChoice','off');
  window.labGrant=${labGrant};window.publicFlag=${JSON.stringify(publicFlag)};window.publicReads=0;window.labReads=0;
  ${standalone ? "Object.defineProperty(navigator, 'standalone', {value:true});" : ''}
  ${keepStorage ? '' : `localStorage.setItem('lumenProgressV1',${JSON.stringify(JSON.stringify(p))});`}for(const k of ['lumenTutorialSeen','lumenTutorialCompletedV1','lumenSkyTourSeen'])localStorage.setItem(k,'1');
  ${signedIn ? `localStorage.setItem('lumenCloudOwnerId',${JSON.stringify(OWNER)});` : ''}
  window.supabase={createClient:()=>({auth:{getSession:async()=>(${signedIn}?{data:{session:{user:{id:${JSON.stringify(OWNER)}}}}}:{data:{session:null}}),
   getUser:async()=>({data:{user:${signedIn ? `{id:${JSON.stringify(OWNER)}}` : 'null'}}}),onAuthStateChange:(cb)=>{window.authCb=cb;return {data:{subscription:{unsubscribe(){}}}}}},
   rpc:async(name)=>{${rpcDelay ? `await new Promise(r=>setTimeout(r,${rpcDelay}));` : ''}if(name==='lumen_ranking_account')return {data:{nicknameRequired:false,withdrawn:false,participating:true}};
    if(name==='lumen_get_internal_capabilities')return {data:${labGrant ? "['ux_v2_preview']" : '[]'}};
    if(name==='lumen_ux_v2_access'){window.labReads++;return {data:window.labGrant}};
    if(name==='lumen_ux_v2_public'){window.publicReads++;if(window.publicFlag==='held')return new Promise(r=>window.resolvePublicV2=v=>{window.publicFlag=v;r({data:v})});return {data:window.publicFlag}};
    if(name==='lumen_restore_profile')return {data:${JSON.stringify(p)}};if(name==='lumen_get_progress')return {data:Array.from({length:${signedIn ? 12 : 2}},(_,i)=>({puzzle_id:i+1}))};
    if(name==='lumen_get_engagement')return {data:[{rewarded_days:{}}]};if(name==='lumen_cas_profile')return {data:true};
    if(name==='lumen_canonical_command_version'||name==='lumen_legacy_command_version')return {error:{code:'PGRST202'},status:404};return {data:[]}}})};
  ${sessionOwner ? `localStorage.setItem('sb-tjdjlavmusmncuszhsuw-auth-token',${JSON.stringify(JSON.stringify({ user: { id: sessionOwner } }))});` : ''}
  window.lumenLegacyUxTestHarness=${!shipped};window.uxTrail=['none'];
  // The document element does not exist yet: record every data-ux value from the first one.
  new MutationObserver(()=>{const r=document.documentElement;if(!r)return;const v=r.dataset.ux??'none';if(window.uxTrail.at(-1)!==v)window.uxTrail.push(v);
   if(window.uxAtShell===undefined&&document.querySelector('.app')){window.uxAtShell=v;const h=document.getElementById('accountSwitchHold');window.holdAtShell={shown:!h.hidden,opening:h.classList.contains('opening-v2')}}}).observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:['data-ux']});`;
}
async function open({
  width,
  height,
  signedIn,
  locale = 'fr',
  labGrant = false,
  publicFlag = false,
  keepStorage = false,
  standalone = false,
  shipped = false,
  rpcDelay = 0,
  sessionOwner = null,
}) {
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    mobile: width < 700,
    deviceScaleFactor: 1,
  });
  const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', {
    source: fixture(
      signedIn,
      locale,
      labGrant,
      publicFlag,
      keepStorage,
      standalone,
      shipped,
      rpcDelay,
      sessionOwner,
    ),
  });
  await navigateAndWait({ send, evaluate }, 'Page.navigate', { url: BASE });
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  await sleep(700);
  await acknowledgeLearningMilestones(evaluate).catch(() => {});
  await evaluate(
    `for(const id of ['questStart','returnToast'])document.getElementById(id)?.setAttribute('hidden','')`,
  );
}
const key = async (k, code) => {
  for (const type of ['keyDown', 'keyUp'])
    await send('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: code });
  await sleep(80);
};
const menuOpen = () => evaluate(`!document.getElementById('mobileAuthPopover').hidden`);

const results = [];
try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Network.setBlockedURLs', { urls: ['*supabase*'] });
  for (const [width, height] of [
    [360, 640],
    [390, 844],
    [1440, 900],
  ]) {
    for (const signedIn of [false, true]) {
      await open({ width, height, signedIn });
      // Header: four actions, same colour and size, nothing overflows.
      const head =
        await evaluate(`(()=>{const row=[...document.querySelectorAll('.head-actions > button')].filter(b=>b.getClientRects().length);
        return {ids:row.map(b=>b.id),colors:[...new Set(row.map(b=>getComputedStyle(b).color))],sizes:[...new Set(row.map(b=>Math.round(b.getBoundingClientRect().width)+'x'+Math.round(b.getBoundingClientRect().height)))],
         names:row.map(b=>b.getAttribute('aria-label')),emoji:row.some(b=>/\\p{Extended_Pictographic}/u.test(b.textContent)),overflow:document.documentElement.scrollWidth>innerWidth}})()`);
      assert.deepEqual(
        head.ids,
        ['soundToggle', 'shareLumen', 'openSocial', 'mobileAccount'],
        'four header actions in order',
      );
      assert.equal(
        head.colors.length,
        1,
        'one colour for every header icon (social is no longer blue): ' + head.colors,
      );
      assert.equal(head.sizes.length, 1, 'one size for every header icon: ' + head.sizes);
      assert(parseInt(head.sizes[0]) >= 36, 'touch target ≥ 36 px: ' + head.sizes[0]);
      assert.equal(head.emoji, false, 'monochrome icons, no colour emoji');
      assert(head.names.every(Boolean), 'every header action has an accessible name');
      assert.equal(head.overflow, false);
      // Sound toggles in one tap, without a submenu.
      const sound = await evaluate(
        `(()=>{const b=document.getElementById('soundToggle'),before=b.getAttribute('aria-pressed');b.click();const after=b.getAttribute('aria-pressed'),stored=localStorage.getItem('lumenSound');b.click();return {before,after,stored,menus:document.querySelectorAll('.mobile-auth-popover:not([hidden]),.social-hub:not([hidden])').length}})()`,
      );
      assert.notEqual(sound.before, sound.after, 'sound toggles in one gesture');
      assert.equal(sound.stored, sound.after === 'true' ? 'on' : 'off');
      // Mon espace: compact first level.
      await evaluate(`document.getElementById('mobileAccount').click()`);
      assert.equal(await menuOpen(), true);
      const menu =
        await evaluate(`(()=>{const m=document.getElementById('mobileAuthPopover'),r=m.getBoundingClientRect(),visible=e=>!!e.getClientRects().length&&!e.closest('[hidden]');
        const first=[...m.querySelectorAll('p,div,span,label')].filter(e=>visible(e)&&!e.closest('details[open] .my-space-body,.tip-bubble')&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim().length>0));
        return {expanded:document.getElementById('mobileAccount').getAttribute('aria-expanded'),
         language:visible(document.getElementById('gameLocaleMode')),help:visible(document.getElementById('tutorialHelp')),report:visible(document.getElementById('betaFeedbackBtn')),
         account:visible(document.getElementById('mySpaceAccount')),longest:Math.max(...first.map(e=>e.textContent.trim().length)),
         bottom:Math.round(r.bottom),viewport:innerHeight,scroll:m.scrollHeight>m.clientHeight+1,
         primary:document.getElementById('mobileAuthAction').classList.contains('primary'),
         rowHeights:[...m.querySelectorAll('.my-space-row,.my-space-section>summary')].filter(visible).map(e=>Math.round(e.getBoundingClientRect().height))}})()`);
      assert.equal(menu.expanded, 'true');
      assert.equal(
        menu.language && menu.help && menu.report,
        true,
        'language, help and report are in Mon espace',
      );
      assert.equal(menu.account, signedIn, 'account section only for signed-in players');
      assert.equal(
        await evaluate("document.getElementById('uxLabPreference').closest('fieldset').hidden"),
        true,
        'normal players and guests never see LUMEN Lab',
      );
      assert.equal(menu.primary, !signedIn, 'guests get sign-in as the primary action');
      assert(
        menu.longest <= 80,
        'no paragraph competes with the actions at first level: ' + menu.longest,
      );
      assert(
        menu.bottom <= menu.viewport && !menu.scroll,
        'Mon espace fits without scrolling at ' + width + 'x' + height,
      );
      assert(
        menu.rowHeights.every((h) => h >= 44),
        'rows are 44 px touch targets: ' + menu.rowHeights,
      );
      // One section open at a time.
      const exclusive = await evaluate(
        `(async()=>{const s=[...document.querySelectorAll('#mobileAuthPopover details.my-space-section')].filter(d=>!d.hidden);
        s[0].querySelector('summary').click();await new Promise(r=>setTimeout(r,60));s[1].querySelector('summary').click();await new Promise(r=>setTimeout(r,60));
        const open=s.filter(d=>d.open).map(d=>d.id);s[1].querySelector('summary').click();return open})()`,
        true,
      );
      assert.deepEqual(exclusive.length, 1, 'only one section open: ' + exclusive);
      // Tip: tap opens it, Escape closes the tip first, then Mon espace, focus back on its button.
      await evaluate(
        `(()=>{const d=document.getElementById('mySpaceData');d.open=true;d.querySelector('.tip-button').click()})()`,
      );
      const tip =
        await evaluate(`(()=>{const b=document.querySelector('#mySpaceData .tip-button'),bubble=document.getElementById(b.getAttribute('aria-controls')),r=bubble.getBoundingClientRect();
        return {expanded:b.getAttribute('aria-expanded'),shown:!bubble.hidden,live:bubble.getAttribute('role'),inside:r.left>=0&&r.right<=innerWidth,label:b.getAttribute('aria-label')}})()`);
      assert.deepEqual(
        tip,
        { expanded: 'true', shown: true, live: 'status', inside: true, label: 'Plus d’infos' },
        'tip opens on tap, announced, fits the screen',
      );
      await evaluate(`document.querySelector('#mySpaceData .tip-button').focus()`);
      await key('Escape', 27);
      assert.equal(
        await evaluate(
          `document.querySelector('#mySpaceData .tip-button').getAttribute('aria-expanded')`,
        ),
        'false',
        'Escape closes the tip',
      );
      assert.equal(await menuOpen(), true, 'Mon espace stays open after closing the tip');
      await key('Escape', 27);
      assert.equal(await menuOpen(), false, 'second Escape closes Mon espace');
      assert.equal(
        await evaluate(`document.activeElement?.id`),
        'mobileAccount',
        'focus returns to Mon espace',
      );
      // Help from Mon espace: the menu closes, the dialog opens, focus comes back.
      await evaluate(`document.getElementById('mobileAccount').click()`);
      await evaluate(`document.getElementById('tutorialHelp').click()`);
      assert.deepEqual(
        await evaluate(
          `[document.getElementById('mobileAuthPopover').hidden,document.getElementById('rulesModal').hidden]`,
        ),
        [true, false],
        'help opens and Mon espace closes',
      );
      assert.equal(
        await evaluate(`document.querySelector('#rulesModal .help-more')?.open`),
        false,
        'gestures and timer details stay folded',
      );
      await evaluate(`document.getElementById('closeRulesModal').click()`);
      assert.equal(await evaluate(`document.activeElement?.id`), 'mobileAccount');
      results.push({ width, signedIn, longestFirstLevel: menu.longest, menuBottom: menu.bottom });
    }
  }
  // Language from Mon espace; labels follow (EN).
  await open({ width: 390, height: 844, signedIn: false });
  await evaluate(`document.getElementById('mobileAccount').click()`);
  await evaluate(
    `(()=>{const s=document.getElementById('gameLocaleMode');s.value='en';s.dispatchEvent(new Event('change',{bubbles:true}))})()`,
  );
  assert.deepEqual(
    await evaluate(
      `[document.documentElement.lang,document.getElementById('mySpaceTitle').textContent,document.querySelector('#tutorialHelp [data-game-text]').textContent,document.querySelector('#mySpaceData .tip-button').getAttribute('aria-label')]`,
    ),
    ['en', 'My space', 'Help and rules', 'More info'],
  );
  assert.match(
    await evaluate(`document.getElementById('mobileAccount').getAttribute('aria-label')`),
    /^My space · /,
  );
  results.push({ english: true });
  await open({ width: 360, height: 640, signedIn: true, labGrant: true });
  await evaluate("document.getElementById('mobileAccount').click()");
  await sleep(100);
  assert.equal(
    await evaluate("document.getElementById('uxLabPreference').closest('fieldset').hidden"),
    false,
  );
  await evaluate(`(()=>{
    const preference=document.getElementById('uxLabPreference');
    preference.value='v2';
    preference.dispatchEvent(new Event('change',{bubbles:true}));
  })()`);
  await sleep(100);
  assert.equal(
    await evaluate(`localStorage.getItem('lumenUxVariantV1:'+${JSON.stringify(OWNER)})`),
    'v2',
  );
  // #1081 PR 1: the V2 shell renders under the fresh grant and the V2 choice only.
  assert.deepEqual(
    await evaluate(`(()=>{const v=el=>!!el&&getComputedStyle(el).display!=='none';return [
      document.documentElement.dataset.ux,
      v(document.getElementById('mySpaceShareLumen')),
      v(document.getElementById('mySpaceSound')),
      v(document.getElementById('shareLumen')),
      v(document.getElementById('soundToggle')),
      document.querySelectorAll('#v2Nav [data-v2-tab]').length]})()`),
    ['v2', true, true, false, false, 4],
  );
  assert.equal(
    await evaluate(
      `(()=>{const m=document.getElementById('mobileAuthPopover');return m.getBoundingClientRect().bottom<=innerHeight&&m.scrollHeight<=m.clientHeight+1})()`,
    ),
    true,
    'the V2 Mon espace (sounds, share) still fits 360x640 without scrolling',
  );
  await evaluate(
    `window.labGrant=false;const button=document.getElementById('mobileAccount');button.click();button.click()`,
  );
  await sleep(100);
  assert.equal(
    await evaluate("document.getElementById('uxLabPreference').closest('fieldset').hidden"),
    true,
    'a fresh server denial hides the Lab even with a stored V2 preference',
  );
  assert.deepEqual(
    await evaluate(
      `[document.documentElement.dataset.ux??'v1',document.getElementById('v2Nav').hidden,getComputedStyle(document.getElementById('shareLumen')).display!=='none']`,
    ),
    ['v1', true, true],
    'a revoked grant returns to the V1 chrome',
  );
  results.push({ labAccess: true, labRevocation: true, v2Shell: true });

  const visibleV2 = () => evaluate("document.documentElement.dataset.ux === 'v2'");
  // #1109: the shipped interface is V2 from the first painted frame, whatever the
  // public switch answers (OFF, held forever, slow) and without reading it at all.
  const firstFrame = () =>
    evaluate(
      `({shell:window.uxAtShell,trail:window.uxTrail.filter((v,i,a)=>i===0||v!==a[i-1]),publicReads,labReads})`,
    );
  for (const [signedIn, standalone, publicFlag] of [
    [false, false, false],
    [false, true, 'held'],
    [true, false, false],
  ]) {
    await open({ width: 390, height: 844, signedIn, shipped: true, publicFlag, standalone });
    assert.equal(
      await visibleV2(),
      true,
      'ordinary players do not need a private grant, local selection or server answer',
    );
    assert.deepEqual(await firstFrame(), {
      shell: 'v2',
      trail: ['none', 'v2'],
      publicReads: 0,
      labReads: 0,
    });
    const state = await evaluate(`({map:!document.getElementById('mapModal').hidden,
      saved:localStorage.getItem('lumenUxVariantV1:'+ ${JSON.stringify(OWNER)}),
      choices:document.getElementById('uxLabPreference').closest('fieldset').hidden})`);
    assert.deepEqual(state, { map: true, saved: null, choices: true }, 'normal start: Mon ciel');
  }

  // An already open pre-update page (legacy V1 build) is never changed under the
  // player: its running attempt, board and clock stay as they are.
  await open({ width: 390, height: 844, signedIn: false, publicFlag: 'held' });
  assert.equal(await visibleV2(), false);
  await evaluate("document.getElementById('attemptMask').click()");
  await evaluate("document.querySelector('#board .cell').click()");
  const attempt = () =>
    evaluate("JSON.parse(localStorage.getItem('lumenActiveAttemptV1')||'null')");
  const running = await attempt();
  assert.equal(running?.state, 'RUNNING');
  await evaluate("window.resolvePublicV2?.(true);window.dispatchEvent(new Event('online'))");
  await sleep(50);
  assert.equal(await visibleV2(), false);
  assert.equal((await attempt()).attemptId, running.attemptId);
  await evaluate("document.getElementById('attemptPause').click()");
  const paused = await attempt();
  assert.ok(paused.activeDuration > 0, 'the sample contains elapsed playing time');
  assert.equal(paused.state, 'PAUSED');
  assert.equal(await visibleV2(), false);
  assert.equal(
    await evaluate("sessionStorage.getItem('lumenV2AttemptViewV1')"),
    null,
    'the pre-update attempt carries no V2 marker',
  );
  const pausedBoard = () => evaluate('JSON.stringify(lumenDiagnostics.snapshot().state)');
  const legacyBoard = await pausedBoard();
  const pausedTitle = await evaluate("document.getElementById('attemptMaskTitle').textContent");

  // Cold mobile starts of the new build with that paused attempt: slow network
  // (every RPC 2.5 s, public switch never answers) then offline from the cache.
  const checkRestoredPause = async (label) => {
    assert.deepEqual(
      await firstFrame(),
      { shell: 'v2', trail: ['none', 'v2'], publicReads: 0, labReads: 0 },
      label,
    );
    const restored = await attempt();
    for (const key of ['attemptId', 'questId', 'state', 'board', 'activeDuration'])
      assert.deepEqual(restored[key], paused[key], `${label}: ${key}`);
    assert.equal(await pausedBoard(), legacyBoard, `${label}: same grid`);
    // D6: a cold start arrives in Mon ciel; the restored run stays paused behind it.
    assert.equal(
      await evaluate("!document.getElementById('mapModal').hidden"),
      true,
      `${label}: arrives in Mon ciel`,
    );
    assert.equal((await attempt()).state, 'PAUSED');
    await evaluate(`document.querySelector('#v2Nav [data-v2-tab="play"]').click()`);
    await sleep(300);
    if (await evaluate("!document.getElementById('v2PlayHome').hidden"))
      await evaluate(
        "document.querySelector('#v2PlayHome [data-v2-play-quest], #v2PlayHome .v2-play-home-quest, #v2PlayHome button')?.click()",
      );
    await sleep(300);
    assert.deepEqual(
      await evaluate(`({map:document.getElementById('mapModal').hidden,inert:document.getElementById('board').inert,
        mask:!document.getElementById('attemptMask').hidden,title:document.getElementById('attemptMaskTitle').textContent})`),
      { map: true, inert: true, mask: true, title: pausedTitle },
      `${label}: Jouer shows the same paused board with Reprendre`,
    );
    // A real tap on a cell reaches the pause mask, never the grid.
    const cell = await evaluate(
      "(()=>{const r=document.querySelector('#board .cell').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()",
    );
    assert.equal(
      await evaluate(`!!document.elementFromPoint(${cell.x},${cell.y})?.closest('#board')`),
      false,
      `${label}: the paused grid cannot be touched`,
    );
    await sleep(400);
    assert.equal(
      (await attempt()).activeDuration,
      paused.activeDuration,
      `${label}: clock stays paused`,
    );
    assert.equal((await attempt()).state, 'PAUSED');
  };
  await open({
    width: 390,
    height: 844,
    signedIn: false,
    shipped: true,
    publicFlag: 'held',
    keepStorage: true,
    standalone: true,
    rpcDelay: 2500,
  });
  await checkRestoredPause('slow network');
  // The app is installed in the service worker cache, then restarts with the network down.
  await evaluate(
    `navigator.serviceWorker.register('/sw.js').then(()=>navigator.serviceWorker.ready).then(()=>true)`,
    true,
  );
  await open({
    width: 390,
    height: 844,
    signedIn: false,
    shipped: true,
    publicFlag: 'held',
    keepStorage: true,
    standalone: true,
  });
  for (
    let i = 0;
    i < 150 &&
    !(await evaluate(
      `(async()=>!!navigator.serviceWorker.controller&&(await Promise.all((await caches.keys()).map(k=>caches.open(k).then(c=>c.keys())))).flat().some(r=>r.url.includes('__lumen_offline_ready')))()`,
      true,
    ));
    i++
  )
    await sleep(200);
  // A relaunched app is a new session (no tab marker), unlike a same-tab reload.
  await evaluate('sessionStorage.clear()');
  await send('Network.emulateNetworkConditions', {
    offline: true,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });
  await open({
    width: 390,
    height: 844,
    signedIn: false,
    shipped: true,
    publicFlag: 'held',
    keepStorage: true,
    standalone: true,
  });
  assert.equal(await evaluate('navigator.onLine'), false, 'offline cold start from the cached app');
  await checkRestoredPause('offline cached app');
  await send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });

  // A real tap on the paused grid places nothing; Reprendre resumes the very same
  // attempt with its elapsed time intact.
  const cellPoint = await evaluate(
    "(()=>{const r=document.querySelector('#board .cell').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()",
  );
  for (const type of ['mousePressed', 'mouseReleased'])
    await send('Input.dispatchMouseEvent', { type, ...cellPoint, button: 'left', clickCount: 1 });
  await sleep(300);
  assert.equal(await pausedBoard(), legacyBoard, 'no move before Reprendre');
  if ((await attempt()).state === 'PAUSED')
    await evaluate("document.getElementById('attemptPause').click()");
  await sleep(1200);
  const resumed = await attempt();
  assert.equal(resumed.attemptId, paused.attemptId);
  assert.equal(resumed.questId, paused.questId);
  assert.equal(resumed.state, 'RUNNING');
  assert.ok(resumed.activeDuration >= paused.activeDuration, 'elapsed time is kept, never reset');
  assert.equal(await evaluate("document.getElementById('board').inert"), false);
  assert.equal(await visibleV2(), true);

  // A server OFF answer cannot take an open V2 page back to V1 (no read at all).
  await evaluate(`(()=>{window.publicFlag=false;const real=Date.now;
    Date.now=()=>real()+6*60000;window.dispatchEvent(new Event('online'));Date.now=real;})()`);
  await sleep(100);
  assert.equal(await visibleV2(), true);
  assert.equal(await evaluate('window.publicReads'), 0);

  // A repeat navigation from a V2 tab restores its own paused presentation.
  await open({ width: 390, height: 844, signedIn: false, shipped: true });
  await evaluate(
    "document.querySelector('[data-v2-tab=play]').click();document.getElementById('attemptMask').click();document.querySelector('#board .cell').click()",
  );
  await sleep(60);
  await evaluate("document.getElementById('attemptPause').click()");
  const previouslyV2 = await attempt();
  assert.equal(previouslyV2.state, 'PAUSED');
  assert.ok(previouslyV2.activeDuration > 0);
  await open({ width: 390, height: 844, signedIn: false, shipped: true, keepStorage: true });
  assert.equal(await visibleV2(), true, 'the same V2 attempt reloads in its original view');
  assert.equal(
    await evaluate(
      "document.getElementById('mapModal').hidden&&document.getElementById('board').inert",
    ),
    true,
  );
  const same = await attempt();
  for (const key of ['attemptId', 'questId', 'state', 'board', 'activeDuration'])
    assert.deepEqual(same[key], previouslyV2[key], key);

  // Account change: an in-page sign-in to another account keeps V2 throughout.
  await open({
    width: 390,
    height: 844,
    signedIn: true,
    shipped: true,
    publicFlag: 'held',
    rpcDelay: 800,
  });
  assert.equal(await evaluate('typeof window.authCb'), 'function');
  await evaluate(`window.authCb('SIGNED_IN` + `',{user:{id:${JSON.stringify(SECOND_OWNER)}}})`);
  await sleep(2500);
  assert.equal(await visibleV2(), true, 'account change keeps V2');
  assert.deepEqual(
    (await firstFrame()).trail,
    ['none', 'v2'],
    'no V1 frame during the account change',
  );
  // A cold start that must restore another account paints « Ton ciel s’éveille… »
  // before any answer (every RPC 2.5 s, switch never answers) and keeps its recovery actions.
  await open({
    width: 390,
    height: 844,
    signedIn: true,
    shipped: true,
    publicFlag: 'held',
    rpcDelay: 2500,
    sessionOwner: SECOND_OWNER,
  });
  assert.deepEqual(
    await evaluate('window.holdAtShell'),
    { shown: true, opening: true },
    'V2 opening from the first frame',
  );
  assert.equal(
    await evaluate(
      "getComputedStyle(document.querySelector('#accountSwitchHold .opening-scene')).display!=='none'&&!!document.getElementById('accountSwitchHoldSignout')",
    ),
    true,
  );
  assert.deepEqual(await firstFrame(), {
    shell: 'v2',
    trail: ['none', 'v2'],
    publicReads: 0,
    labReads: 0,
  });

  results.push({
    sameV2PausedViewRestored: true,
    publicGuest: true,
    publicOrdinary: true,
    standaloneFixture: true,
    shippedIgnoresServerOff: true,
    legacyPausedAttemptOpensInV2: true,
    slowNetworkColdStart: true,
    offlineCachedColdStart: true,
    resumeKeepsAttempt: true,
    accountChangeStaysV2: true,
    pausedAttemptPreserved: true,
  });
  assert.deepEqual(errors, []);
  if (process.argv[2])
    fs.writeFileSync(process.argv[2], JSON.stringify({ results, physicalDevice: false }, null, 2));
  console.log(JSON.stringify(results));
} finally {
  await send('Browser.close').catch(() => {});
}

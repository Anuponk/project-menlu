import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { connectBrowser, closeBrowser } from './cdp-client.mjs';
import { periodFor, parisDate } from '../src/admin/data.js';

const { send, evaluate, errors } = await connectBrowser();
const base = process.env.LUMEN_TEST_URL || 'http://127.0.0.1:8000/';
const yesterday = periodFor({ days: 1 }).from;
const fixture = `(() => {
  const player = 'fixture-player';
  const actor = 'fixture-operator';
  const admin = { user: { id: actor } };
  const asOf = new Date().toISOString();
  let session = null, listener;
  const calls = window.cockpitCalls = [];
  window.useCockpitSession = (id) => {
    session = id ? { user: { id } } : null;
    listener('SIGNED_IN', session);
  };
  const account = { user_id: player, nickname: 'Sirius', email: 'sirius@example.test',
    premium: { active: true, source: 'premium_purchase' }, granted: true,
    activity: { played: 3, unresolved: 1, wins: 2, minutes7: 4, minutes30: null },
    days: [0,0,0,0,0,4,0].map((minutes,i)=>({day:'d'+i,minutes})),
    daily: { started: 1, abandoned: 0 },
    commerce: { shop_open: 2, limit_block_new: 1, limit_block_replay: 0, checkout_start: 0 },
    android: '1.11.1+921', device: {computer:true, mobile:true, computerAt:asOf, mobileAt:asOf, at:asOf, last:'mobile'} };
  const sources = { campaign: '2025-01-01', commerce: '2025-01-01', daily: '2025-01-01', native: '2025-01-01' };
  let revoked = false;
  const respond = (data) => Promise.resolve({ data });
  // #1252: a favourite formerly kept in this browser, imported once to the server.
  const prefs = 'lumenCockpitCentral-v1:' + actor;
  if (!sessionStorage.getItem('seeded')) {
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem(prefs, JSON.stringify({ favorites: [
      { name: 'Ancienne', values: { days: 7, metric: 'players', axis: 'quest' } }] }));
  }
  let favs = [], nextFavorite = 0;
  const favorite = (name, values) => favs.push({ id: 'fav-' + nextFavorite++, name, values });
  const client = {
    auth: {
      getSession: () => respond({ session }),
      onAuthStateChange: (callback) => {
        listener = callback;
        callback('INITIAL_SESSION', session);
      }
    },
    rpc(name,args) {
      calls.push({name,args});
      if (name==='lumen_get_internal_capabilities') {
        return respond(session?.user.id===admin.user.id ? [{capability:'analytics_cockpit'}] : []);
      }
      if (name==='lumen_admin_cockpit_overview') return respond({
        asOf,dataStart:'2025-01-01',activity:{current:12,reference:11,days:[
          {day:${JSON.stringify(yesterday)},players:12}]}
      });
      if (name==='lumen_admin_cockpit_favorites') {
        if (args.p_actor!==actor) return Promise.resolve({ error: { code: '42501' }, status: 403 });
        if (args.p_action==='import') for (const f of args.p_config) favorite(f.name, f.values);
        if (args.p_action==='save') favorite(args.p_name, args.p_config);
        if (args.p_action==='remove') favs = favs.filter((f) => f.id!==args.p_id);
        return respond({ limit: 12, favorites: favs });
      }
      if (name==='lumen_admin_cockpit_explore' && args.p_series) return respond({
        dataStart:'2025-01-01',total:12,groupCount:2,seriesCount:2,
        series:[{key:'free',total:8},{key:'premium',total:4}],
        rows:[{key:args.p_from,series:'free',current_value:8,reference_value:7},
          {key:args.p_from,series:'premium',current_value:4,reference_value:4}]
      });
      if (name==='lumen_admin_cockpit_explore') return respond(args.p_axis==='platform' ? {
        dataStart:'2025-01-01',total:12,coverage:0.5,groupCount:2,rows:[
          {key:'android',current_value:6,reference_value:5},{key:'unknown',current_value:6,reference_value:6}]
      } : {
        dataStart:'2025-01-01',total:12,rows:[{key:args.p_from,current_value:12,reference_value:11}]
      });
      if (name==='lumen_admin_cockpit_players') return respond({total:1,sources,
        window:{until:new Date().toISOString()},
        rows:[args.p_target ? {...account,detail:{quests:[{quest:'q1',attempts:3,wins:2,first_win_attempt:2}],screens:{play:3}}} : account]});
      if (name==='lumen_admin_cockpit_premium') {
        revoked ||= args.p_action==='revoke';
        return respond({ canWrite:true,granted:!revoked,premium:account.premium,
          history:revoked?[{action:'revoke',recorded_at:asOf,reason:args.p_reason}]:[] });
      }
      if (name==='lumen_admin_cockpit_health') return respond({health:{},incidents:[]});
      // #1566: support actions moved from the former in-game window.
      if (name==='lumen_admin_sync_health') return respond({diagnostics:{timeline:[],signatures:[]}});
      if (name==='lumen_admin_feedback_inbox') return respond({items:[],counts:{all:0,action:0,new:0,reviewed:0,answered:0,closed:0},next_before:null});
      // #1392/#1566: the player view reads that player's health.
      if (name==='lumen_admin_player_health') return respond({observed_at:asOf,players:{[args.p_player_keys[0]]:{devices:[{observed_at:asOf,storage_ratio:86}]}}});
      if (name==='lumen_admin_player_sessions') return respond({analytics:[{session_id:'00000000-0000-0000-0000-000000000002',event_name:'attempt_started',quest_ordinal:1,occurred_at:asOf,app_version:'1.11.1+921'}],diagnostics:[]});
      if (['lumen_admin_cockpit_capacity','lumen_admin_cockpit_gameplay'].includes(name)) return respond([]);
      if (['lumen_admin_conversion','lumen_admin_version_health'].includes(name)) return respond({});
      // #1504: one interrupted temporary profile and its timeline.
      if (name==='lumen_admin_guest_journeys_1504') return respond({ days:args.p_days, measuredSince:asOf, profiles:12, hiddenSuspect:2,
        hiddenInternal:1, quiet:10, merged:2, mergedNew:1, d1Due:11, d1Returned:4, d7Due:0, d7Returned:0, causes:{interrupted:6,unknown:4},
        quests:[{quest:'base-q002',started:9,won:7,abandoned:1,attempts:10,observed:4,medianSeconds:210,hints:3,mistakes:2,stops:{interrupted:2}},
          {quest:'base-q001',started:12,won:9,abandoned:0,attempts:12,observed:5,medianSeconds:95,hints:1,mistakes:1,stops:{unknown:3}}],
        list:[{id:'00000000-0000-4000-8000-000000000001',name:'Gardien-4821',createdAt:asOf,lastAt:asOf,quests:2,questsWon:1,lastQuest:'base-q002',
          cause:'interrupted',seconds:310,merged:null,signupWaiting:false,d1:null,d7:null}] });
      // #1507: two publications of one campaign, an unknown origin.
      if (name==='lumen_admin_store_review_1606') return respond({v:1,today:'2027-01-09',since:'2027-01-03',rows:[
        {place:'android-browser',action:'web_shown',version:'abc',guest:true,d7:4,d30:10,all:10},{place:'android-browser',action:'web_play',version:'abc',guest:true,d7:1,d30:3,all:3},
        {place:'android-app',action:'native_asked',version:'1.0.20+21',guest:false,d7:2,d30:6,all:6}]});
      if (name==='lumen_admin_acquisition_1507') {
        const body=(key,parent,players,more={})=>({key,parent,players,q1:players-2,q6:4,q7:3,guests:players,converted:2,d1Due:players,d1Returned:3,d7Due:0,d7Returned:0,...more});
        return respond({ from:args.p_from,to:args.p_to,measuredSince:asOf,unmeasured:5,mergedExisting:1,hiddenInternal:2,total:body(null,null,36),
          options:{source:['facebook','unknown'],campaign:['noel'],content:['post-1','post-2'],platform:['android_web','iphone']},
          groups:{source:[body('unknown',null,20),body('facebook',null,16)],campaign:[body('noel','facebook',16)],
            content:[body('post-1','noel',12),body('post-2','noel',4)],platform:[body('android_web',null,30),body('iphone',null,6)],
            opened:[body('android_app',null,25)],method:[body('none',null,20)]} });
      }
      if (name==='lumen_admin_guest_journey_1504') return respond({ profile:{id:args.p_guest,name:'Gardien-4821',createdAt:asOf,shownAt:asOf,lastAt:asOf,
          entry:'direct',measured:true,platform:'web',version:'1.2.3',lastScreen:'play',lastAction:'hint',cause:'interrupted',quests:2,questsWon:1,
          seconds:310,pending:0,failures:0,invitesShown:0,invitesContinued:0,days:[args.p_guest ? '2026-12-20' : '']},
        attempts:[{attempt_id:'a',quest_id:'base-q002',kind:'new',started_at:asOf,last_at:asOf,cause:'interrupted',observed:true,as_guest:true,
          seconds:215,hints:1,verifies:0,resumes:0,mistake:false,action:'hint'}], steps:[] });
      throw new Error('RPC unexpected in browser fixture '+name);
    }
  };
  Object.defineProperty(window,'supabase',{get:()=>({ createClient:()=>client }),set:()=>{}});
})();`;

async function wait(expression) {
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      if (await evaluate(expression)) return;
    } catch (error) {
      if (
        !/Cannot find context|Execution context was destroyed|Inspected target navigated/.test(
          error.message,
        )
      )
        throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  const state = await evaluate(
    "JSON.stringify({url:location.href,status:document.querySelector('#gate-status')?.textContent,title:document.title})",
  );
  throw Error('Timed out: ' + expression + ' ' + state + ' ' + JSON.stringify(errors));
}
const click = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);

try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: fixture });
  await send('Page.navigate', { url: new URL('/src/admin/index.html', base).href });
  await wait("document.querySelector('#gate-status')?.textContent.includes('Connectez-vous')");
  assert.equal(await evaluate('window.cockpitCalls.length'), 0);

  await evaluate("window.useCockpitSession('fixture-player')");
  await wait("document.querySelector('#gate-status')?.textContent.includes('ne dispose pas')");
  assert.deepEqual(await evaluate('window.cockpitCalls.map(({name})=>name)'), [
    'lumen_get_internal_capabilities',
  ]);

  await evaluate("window.useCockpitSession('fixture-operator')");
  await wait("document.querySelector('#results')?.textContent.includes('Disponibilité 24 h')");
  assert.equal(
    await evaluate(
      "window.cockpitCalls.filter(({name})=>name==='lumen_admin_cockpit_overview').length",
    ),
    1,
  );
  for (const width of [1440, 1920, 2560]) {
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height: 960,
      deviceScaleFactor: 1,
      mobile: false,
    });
    assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'));
  }
  await click('[data-action="period"][data-value="1"]');
  await wait(
    "window.cockpitCalls.filter(({name})=>name==='lumen_admin_cockpit_overview').length===2",
  );
  assert.deepEqual(await evaluate('window.cockpitCalls.at(-1).args'), {
    p_actor: 'fixture-operator',
    p_from: yesterday,
    p_until: parisDate(),
  });
  await wait("document.querySelector('#results')?.textContent.includes('Disponibilité 24 h')");
  await click('[data-route="explorer"]');
  await wait("document.querySelector('#results')?.textContent.includes('Total de période')");
  const favoriteCalls = (action) =>
    `window.cockpitCalls.filter(({name,args})=>name==='lumen_admin_cockpit_favorites'&&args.p_action==='${action}')`;
  assert.equal(await evaluate(favoriteCalls('list') + '.length'), 0, 'favourites read on demand');
  await click('[data-action="favorite"]');
  await wait(favoriteCalls('save') + '.length===1');
  // The browser favourite moved to the server in the first read, then left the browser.
  assert.equal(await evaluate(favoriteCalls('import') + '.length'), 1);
  assert.equal(await evaluate(favoriteCalls('import') + '[0].args.p_config[0].name'), 'Ancienne');
  await wait("!Object.values(localStorage).some((v)=>v.includes('Ancienne'))");
  await click('[data-action="favorites"]');
  await wait("document.querySelector('#drawer')?.textContent.includes('Ancienne')");
  await click('#drawer [data-action="close"]');

  // #1216: matrix, observed-platform axis with coverage, explicit filters, favourite
  // restored without the chart selection, export named after the analysis.
  const lastExplore =
    "window.cockpitCalls.filter(({name})=>name==='lumen_admin_cockpit_explore').at(-1)?.args";
  await click('[data-action="matrix"]');
  await wait("document.querySelector('#drawer')?.textContent.includes('Matrice de compatibilité')");
  assert.ok(
    await evaluate("document.querySelector('#drawer').textContent.includes('Plateforme observée')"),
  );
  await click('#drawer [data-action="close"]');
  const choose = (field, value) =>
    evaluate(
      `(()=>{const s=document.querySelector('[data-field=${field}]');s.value=${JSON.stringify(value)};s.dispatchEvent(new Event('change',{bubbles:true}))})()`,
    );
  await choose('axis', 'platform');
  await wait(lastExplore + "?.p_axis==='platform'");
  await wait(
    "document.querySelector('#results')?.textContent.includes('Couverture de l’axe 50 %')",
  );
  assert.ok(
    await evaluate(
      "document.querySelector('#results').textContent.includes('App Android') && document.querySelector('#results').textContent.includes('Non observée')",
    ),
  );
  await choose('segment', 'premium');
  await wait(lastExplore + "?.p_segment==='premium'");
  await wait("!!document.querySelector('[data-action=clear-segment]')");
  await click('[data-action="mark"]');
  await wait(lastExplore + "?.p_focus==='android'");
  await wait(
    "document.querySelector('.active-filters')?.textContent.includes('Sélection : App Android')",
  );
  await click('[data-action="favorite"]');
  await wait(favoriteCalls('save') + '.length===2');
  const savedConfig = await evaluate(
    'JSON.stringify(' + favoriteCalls('save') + '.at(-1).args.p_config)',
  );
  assert.ok(savedConfig.includes('platform') && !savedConfig.includes('android'));
  const stored = await evaluate(
    "JSON.stringify(Object.keys(localStorage).filter((k)=>k.startsWith('lumenCockpitCentral')).map((k)=>localStorage.getItem(k)))",
  );
  assert.ok(
    stored.includes('platform') &&
      !stored.includes('android') &&
      !stored.includes('fixture-player'),
  );
  await evaluate(
    '(()=>{window.__downloads=[];const o=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.download){window.__downloads.push(this.download);return}return o.call(this)}})()',
  );
  await click('[data-action="export"]');
  assert.match(
    await evaluate('window.__downloads.at(-1)'),
    /^lumen-explorer-players-platform-filtre-\d{4}-\d{2}-\d{2}-\d{4}-\d{2}-\d{2}\.csv$/,
  );
  await click('[data-action="clear-segment"]');
  // Reads are cached per argument set: the UI, not a new call, proves the reset.
  await wait(
    "!document.querySelector('[data-action=clear-segment]') && !document.querySelector('.active-filters').textContent.includes('Sélection') && document.querySelector('[data-field=segment]').value==='all'",
  );
  await choose('axis', 'date');
  await wait(
    "document.querySelector('[data-field=axis]').value==='date' && !document.querySelector('#results').textContent.includes('Couverture')",
  );
  await click('[data-action="favorites"]');
  await wait("document.querySelector('#drawer')?.open");
  await click('#drawer [data-action="restore-favorite"][data-value="2"]');
  await wait(
    "document.querySelector('[data-field=axis]').value==='platform' && document.querySelector('[data-field=segment]').value==='premium' && !document.querySelector('.active-filters').textContent.includes('Sélection')",
  );

  // #1252: a selected group kept as a server filter, then crossed with a series.
  await wait("!!document.querySelector('#results [data-action=mark][data-value=android]')");
  await click('#results [data-action="mark"][data-value="android"]');
  await wait("!!document.querySelector('[data-action=keep-filter]')");
  await click('[data-action="keep-filter"]');
  await wait(
    lastExplore + "?.p_filters?.platform==='android' && " + lastExplore + ".p_axis==='date'",
  );
  await wait(
    "document.querySelector('.active-filters')?.textContent.includes('Plateforme observée : App Android')",
  );
  await click('[data-action="clear-segment"]');
  await click('[data-action="period"][data-value="7"]');
  await wait(
    lastExplore + "?.p_segment==='all' && " + lastExplore + '.p_until>' + lastExplore + '.p_from',
  );
  await choose('series', 'plan');
  await wait(
    lastExplore + "?.p_series==='plan' && " + lastExplore + ".p_filters?.platform==='android'",
  );
  await wait("document.querySelectorAll('#results .legend-item').length===2");
  assert.equal(
    await evaluate('document.querySelectorAll(\'#results .plot path[stroke-width="2.5"]\').length'),
    2,
    'one line per series',
  );
  assert.ok(
    await evaluate(
      "[...document.querySelectorAll('#results thead th')].some((th)=>th.textContent.includes('Premium / Gratuit'))",
    ),
    'the table carries the series column',
  );
  await choose('graphics', 'heat');
  await wait("!!document.querySelector('#results table.heat')");
  assert.equal(await evaluate(lastExplore + '.p_axis'), 'date', 'heat reuses the series answer');
  await click('#results .legend-item[data-value="premium"]');
  await wait(lastExplore + "?.p_filters?.plan==='premium' && !(" + lastExplore + '.p_series)');
  await click('[data-action="favorite"]');
  await wait(favoriteCalls('save') + '.length===3');
  assert.deepEqual(await evaluate(favoriteCalls('save') + '.at(-1).args.p_config.filters'), {
    platform: 'android',
    plan: 'premium',
  });
  await click('[data-action="remove-filter"][data-value="plan"]');
  await wait('!(' + lastExplore + '.p_filters?.plan)');
  await choose('metric', 'screens');
  await wait(lastExplore + "?.p_metric==='screens' && !" + lastExplore + '.p_filters');
  await click('[data-action="favorites"]');
  await wait("document.querySelectorAll('#drawer [data-action=remove-favorite]').length===4");
  await click('#drawer [data-action="remove-favorite"][data-value="0"]');
  await wait(
    favoriteCalls('remove') +
      ".length===1 && document.querySelectorAll('#drawer [data-action=remove-favorite]').length===3",
  );
  await click('#drawer [data-action="close"]');
  // The rest of the journey keeps the one-day period.
  await click('[data-action="period"][data-value="1"]');
  await wait(lastExplore + '?.p_from===' + JSON.stringify(yesterday));

  for (const [view, copy] of [
    ['gameplay', 'Médiane'],
    ['health', 'Aucun épisode'],
    ['capacity', 'Quotas par périmètre'],
    ['business', 'Boutique et conversion'],
    ['releases', 'Publication et CI'],
    ['support', 'Signalements et réponses'],
  ]) {
    await click('[data-route="' + view + '"]');
    await wait(
      "document.querySelector('#results')?.textContent.includes(" + JSON.stringify(copy) + ')',
    );
    assert.ok(
      await evaluate(
        "!document.querySelector('#results').textContent.includes('indisponible. Réessayer')",
      ),
    );
  }

  // #1504: Business › Parcours invités: the list, one timeline, back; on a phone too.
  await click('[data-route="business"]');
  await wait("!!document.querySelector('[data-action=business-tab][data-value=guests]')");
  await click('[data-action="business-tab"][data-value="guests"]');
  await wait("!!document.querySelector('[data-journey-open]')");
  const journeys = await evaluate("document.querySelector('#business-detail').innerText");
  assert.match(journeys, /Q1[\s\S]*Q2/, 'quests in the order of the catalogue');
  assert.match(journeys, /interrompue/);
  assert.doesNotMatch(journeys, /admin\.activity/);
  await click('[data-journey-suspect]');
  await wait("window.cockpitCalls.at(-1).args?.p_include_suspect===true&&!!document.querySelector('[data-journey-open]')");
  if (process.env.LUMEN_SHOT) {
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 1900, deviceScaleFactor: 1, mobile: true });
    writeFileSync(process.env.LUMEN_SHOT + '-list.png', Buffer.from((await send('Page.captureScreenshot')).data, 'base64'));
  }
  await click('[data-journey-open]');
  await wait("!!document.querySelector('.act-timeline li')");
  assert.match(await evaluate("document.querySelector('.act-timeline').innerText"), /Q2[\s\S]*interrompue[\s\S]*3 min 35/);
  if (process.env.LUMEN_SHOT) {
    writeFileSync(process.env.LUMEN_SHOT + '-detail.png', Buffer.from((await send('Page.captureScreenshot')).data, 'base64'));
    await send('Emulation.clearDeviceMetricsOverride');
  }
  await click('[data-journey-back]');
  await wait("!!document.querySelector('[data-journey-open]')");

  // #1507: Business › Sources des joueurs: counts with denominators, filters sent together.
  await click('[data-action="business-tab"][data-value="sources"]');
  await wait("!!document.querySelector('[data-aq-table=content]')");
  const sources = await evaluate("document.querySelector('#business-detail').innerText");
  assert.match(sources, /Facebook[\s\S]*Origine inconnue/, 'the unknown origin comes last');
  assert.match(sources, /post-1 noel\s+12\s+10 \/ 12 · 83,3 %/);
  assert.match(sources, /post-2 noel\s+4\s+2 \/ 4\s/, 'no rate on a handful of players');
  assert.doesNotMatch(sources, /admin\.activity/);
  await evaluate("(()=>{const s=document.querySelector('[data-aq-filter=content]');s.value='post-2';s.dispatchEvent(new Event('change'))})()");
  await wait("window.cockpitCalls.at(-1).args?.p_content==='post-2'&&document.querySelector('[data-aq-filter=content]')?.value==='post-2'");
  await click('[data-aq-days="7"]');
  await wait("window.cockpitCalls.at(-1).args?.p_content==='post-2'&&document.querySelector('[data-aq-days=\"7\"]')?.getAttribute('aria-pressed')==='true'");
  const asked = await evaluate('window.cockpitCalls.at(-1).args');
  assert.equal((Date.parse(asked.p_to) - Date.parse(asked.p_from)) / 86400000, 6, 'seven whole days');
  if (process.env.LUMEN_SHOT) {
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 1900, deviceScaleFactor: 1, mobile: true });
    writeFileSync(process.env.LUMEN_SHOT + '-sources.png', Buffer.from((await send('Page.captureScreenshot')).data, 'base64'));
    await send('Emulation.clearDeviceMetricsOverride');
  }

  // #1606: Business › Avis Google Play.
  await click('[data-action="business-tab"][data-value="reviews"]');
  await wait("document.querySelector('#business-detail')?.innerText.includes('Fenêtres affichées')");
  const reviews = await evaluate("document.querySelector('#business-detail').innerText");
  assert.match(reviews, /3 \/ 10 · 30 %/);
  assert.match(reviews, /Google Play ne dit ni/);
  if (process.env.LUMEN_SHOT) {
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 1900, deviceScaleFactor: 1, mobile: true });
    writeFileSync(process.env.LUMEN_SHOT + '-reviews.png', Buffer.from((await send('Page.captureScreenshot')).data, 'base64'));
    await send('Emulation.clearDeviceMetricsOverride');
  }

  // Joueurs: the presets read a live window, filtered on activity by default.
  const lastPlayers =
    "window.cockpitCalls.filter(({name})=>name==='lumen_admin_cockpit_players').at(-1)?.args";
  await click('[data-route="players"]');
  await wait("!!document.querySelector('[data-field=active]')");
  await wait("document.querySelector('#results')?.textContent.includes('Annuaire joueurs')");
  let listed = await evaluate(lastPlayers);
  assert.equal(listed.p_active, true);
  assert.equal(listed.p_live, true);
  assert.equal(listed.p_from, yesterday);
  assert.equal(listed.p_until, parisDate());
  // #1378: « Tous » lists accounts and temporary accounts; « Temporaires » only them.
  assert.equal(listed.p_plan, 'everyone');
  assert.ok(await evaluate("[...document.querySelector('[data-field=segment]').options].some((o)=>o.value==='temporary'&&o.textContent==='Temporaires')"));
  await choose('segment', 'temporary');
  await wait(lastPlayers + "?.p_plan==='temporary'");
  await choose('segment', 'computer');
  await wait(lastPlayers + "?.p_plan==='computer'");
  await wait("document.querySelector('#results').textContent.includes('Ordinateur')");
  await choose('segment', 'all');
  await wait("document.querySelector('[data-field=segment]').value==='all'");
  assert.ok(await evaluate("document.querySelector('[data-field=active]').checked"));
  assert.ok(
    await evaluate(
      "document.querySelector('#scope').textContent.includes('Dernières 24 heures') && document.querySelector('[data-action=period][data-value=\"1\"]').textContent==='24 h'",
    ),
  );
  await evaluate(
    "(()=>{const box=document.querySelector('[data-field=active]');box.checked=false;box.dispatchEvent(new Event('change',{bubbles:true}))})()",
  );
  await wait(lastPlayers + '?.p_active===false');
  listed = await evaluate(lastPlayers);
  assert.equal(listed.p_plan, 'everyone', 'back on « Tous », temporary accounts are listed again');
  assert.equal(listed.p_live, true);
  // #1209: the 360° columns, J0 marked incomplete, QA/admin excluded unless asked.
  assert.equal(listed.p_internal, false);
  assert.ok(
    await evaluate(
      "['Sans résolution enregistrée','Min. J0 (incomplet)','Blocages nouvelles','Version Android observée'].every((h)=>document.querySelector('#results').textContent.includes(h)) && !document.querySelector('#results').textContent.includes('sirius@example.test')",
    ),
  );
  await evaluate(
    "(()=>{const box=document.querySelector('[data-field=internal]');box.checked=true;box.dispatchEvent(new Event('change',{bubbles:true}))})()",
  );
  await wait(lastPlayers + '?.p_internal===true');
  await click('[data-action="open-player"]');
  await wait(
    "document.querySelector('#drawer')?.textContent.includes('Rang de la 1re résolution')",
  );
  assert.ok(
    await evaluate(
      "document.querySelector('#drawer').textContent.includes('Sans résolution enregistrée') && document.querySelector('#drawer').textContent.includes('Ordinateur') && document.querySelector('#drawer').textContent.includes('Mobile/tablette')",
    ),
  );
  // #1566: the player's support tools (sessions, dossier, adventures, Play) open in Support.
  await click('#drawer [data-action="support-player"]');
  await wait(
    "!document.getElementById('drawer').open && !!document.querySelector('[data-support-player] .admin-timeline details') && !!document.querySelector('[data-support-player] .play-invitation-admin')",
  );
  assert.equal(
    await evaluate(
      "window.cockpitCalls.filter(({name})=>name==='lumen_admin_player_sessions').map(({args})=>args.p_player_key).join()",
    ),
    'u:fixture-player',
  );
  // #1392/#1566: the player's health heads the view, storage detail included.
  assert.match(
    await evaluate("document.querySelector('[data-support-player] .admin-health-summary')?.textContent||''"),
    /Stockage local presque plein \(86 %\)/,
  );
  assert.ok(
    await evaluate(
      "['Dossier d’assistance','Aventures débloquées'].every((s)=>document.querySelector('[data-support-player]').textContent.includes(s)) && !!document.querySelector('[data-support-lookup] form')",
    ),
  );
  await click('[data-route="players"]');
  await wait("!!document.querySelector('[data-action=open-player]')");
  await click('[data-action="period"][data-value="custom"]');
  await wait(lastPlayers + '?.p_live===false');
  assert.ok(
    await evaluate("document.querySelector('#scope').textContent.includes('jours complets')"),
  );
  await click('[data-action="period"][data-value="1"]');
  await wait("document.querySelector('#scope').textContent.includes('Dernières 24 heures')");

  await click('[data-route="premium"]');
  await wait("!!document.querySelector('[data-action=open-premium]')");
  // #1378: the Premium view never asks for temporary accounts.
  assert.equal((await evaluate(lastPlayers)).p_plan, 'all');
  assert.ok(await evaluate("![...document.querySelector('[data-field=segment]').options].some((o)=>o.value==='temporary')"));
  await click('[data-action="open-premium"]');
  await wait("!!document.querySelector('form[data-premium=revoke]')");
  await evaluate("document.querySelector('[name=reason]').value='Vérification locale'");
  await click('form[data-premium=revoke] button[type=submit]');
  await wait(
    "document.querySelector('#drawer-content')?.textContent.includes('Vérification locale')",
  );
  assert.ok(
    await evaluate(
      "document.querySelector('#drawer-content').textContent.includes('achat confirmé')",
    ),
  );
  const call = await evaluate("window.cockpitCalls.find(({args})=>args?.p_action==='revoke').args");
  assert.equal(call.p_target, 'fixture-player');
  assert.match(call.p_operation, /^[0-9a-f-]{36}$/);
  await evaluate("window.useCockpitSession('fixture-player')");
  await wait("document.querySelector('#gate-status')?.textContent.includes('ne dispose pas')");
  assert.ok(
    await evaluate(
      "document.getElementById('cockpit').hidden && !document.body.textContent.includes('sirius@example.test') && !document.getElementById('drawer').open",
    ),
  );
  assert.deepEqual(errors, []);
  if (process.argv[2])
    writeFileSync(process.argv[2], JSON.stringify({ passed: true, widths: [1440, 1920, 2560] }));
  console.log('cockpit-central-browser-tests passed');
} finally {
  await closeBrowser(send);
}

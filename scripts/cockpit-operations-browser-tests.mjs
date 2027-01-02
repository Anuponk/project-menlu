// #1217 · Capacité & coûts and Versions & exploitation in the desktop cockpit.
// Synthetic RPC fixture and build-info.json: no network, no provider call.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { connectBrowser, closeBrowser } from './cdp-client.mjs';

const { send, evaluate, errors } = await connectBrowser();
const base = process.env.LUMEN_TEST_URL || 'http://127.0.0.1:8000/';
const sha = 'c'.repeat(40);
const fixture = `(() => {
  const actor = 'fixture-operator';
  const asOf = new Date().toISOString();
  let session = { user: { id: actor } }, listener;
  const calls = window.cockpitCalls = [];
  const fetchCalls = window.cockpitFetches = [];
  const respond = (data) => Promise.resolve({ data });
  const nativeFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url = String(input?.url ?? input);
    fetchCalls.push(url);
    if (url.includes('build-info.json'))
      return Promise.resolve(new Response(JSON.stringify({ version: '1.11.1+921', sha: ${JSON.stringify(sha)} })));
    if (url.includes('release-status.json'))
      return Promise.resolve(new Response(JSON.stringify({ v: 1, checkedAt: asOf, mode: 'daily',
        window: { next: '2026-12-28T04:05:00Z' }, production: { sha: ${JSON.stringify(sha)}, at: asOf },
        candidate: { sha: 'b'.repeat(40), gates: 'passed', count: 1, changes: [{ sha: 'b'.repeat(40), title: 'feat(#1498): fenêtre (#1506)' }] },
        last: { day: '2026-12-27', sha: ${JSON.stringify(sha)}, result: 'published', at: asOf, simulated: false } })));
    return nativeFetch(input, init);
  };
  const capacity = [
    { metric: 'egress', scope: 'project', unit: 'GB', consumed: 3.6, quota: 5, projected: 4.1, read_at: asOf,
      cycle_from: '2026-12-01', cycle_until: '2026-12-31', unavailable: false, cost: 0, currency: 'USD',
      origin: 'manual', source: 'Console Supabase · Usage de l’organisation',
      previous: { consumed: 3.1, unit: 'GB', scope: 'project', cycle_from: '2026-12-01',
        cycle_until: '2026-12-31', read_at: '2026-12-01T09:00:00Z' } },
    { metric: 'database', scope: 'project', unit: 'MB', consumed: 223.91, quota: 500, projected: null,
      read_at: asOf, unavailable: false, origin: 'automatic', source: 'Postgres · pg_database_size',
      note: 'Plafond Free de 500 MB par projet' },
    { metric: 'storage', scope: 'organization', unit: 'GB', consumed: 0.2, quota: 1, projected: null,
      read_at: asOf, unavailable: false, origin: 'manual', source: 'Console Supabase · Usage de l’organisation',
      previous: { consumed: 0.1, unit: 'GB', scope: 'project', read_at: '2026-12-01T09:00:00Z' } },
    { metric: 'edge', scope: 'project', unit: 'requests', consumed: null, quota: null, projected: null,
      read_at: asOf, unavailable: true, note: 'Usage Edge non affiché' },
  ];
  const proofs = [
    { kind: 'github_build', channel: 'main', status: 'success', version: '1.11.1+921', sha: ${JSON.stringify(sha)},
      run_id: 123456, read_at: asOf, origin: 'automatic', note: 'Automatique · API GitHub · 3 contrôles de main' },
    { kind: 'play_track', channel: 'closed', status: 'available', version: '1.11.1', version_code: 921, read_at: asOf },
  ];
  const client = {
    auth: {
      getSession: () => respond({ session }),
      onAuthStateChange: (callback) => { listener = callback; callback('INITIAL_SESSION', session); }
    },
    rpc(name, args) {
      calls.push({ name, args });
      if (name === 'lumen_get_internal_capabilities') return respond([{ capability: 'analytics_cockpit' }]);
      if (name === 'lumen_admin_cockpit_overview') return respond({ asOf, capacity, activity: { days: [] } });
      if (name === 'lumen_admin_cockpit_capacity') return respond(capacity);
      if (name === 'lumen_admin_cockpit_store_capacity_v2') return respond(capacity);
      if (name === 'lumen_admin_cockpit_refresh_capacity') {
        capacity.find((c) => c.metric === 'database').consumed = 224.5;
        return respond(capacity);
      }
      if (name === 'lumen_admin_module_pause') {
        window.pausedModules ??= {};
        if (args.p_action === 'pause') window.pausedModules[args.p_module] = args.p_reason;
        if (args.p_action === 'resume') delete window.pausedModules[args.p_module];
        return respond({ v: 1, changed: true, history: [],
          modules: ['rankings', 'daily', 'notifications', 'purchases', 'social', 'animations'].map((module) => ({
            module, paused: module in window.pausedModules, reason: window.pausedModules[module] ?? null, updatedAt: asOf })) });
      }
      if (name === 'lumen_admin_voyager') {
        window.voyagerMode ??= 'off';
        if (args.p_action === 'set') window.voyagerMode = args.p_mode;
        return respond({ v: 1, changed: true, mode: window.voyagerMode, pilot: { nickname: 'Pilote', mine: true }, history: [], usage: { players: 1 } });
      }
      if (name === 'lumen_admin_cockpit_releases') return respond({ asOf, proofs,
        native: [{ version: '1.11.1+921', accounts: 4, lastDay: '2026-12-06' }],
        nativeFrom: '2026-11-30', nativeUntil: '2026-12-06' });
      if (name === 'lumen_admin_cockpit_store_release') return respond({ asOf, proofs, native: [] });
      if (name === 'lumen_admin_version_health') return respond({});
      throw new Error('RPC unexpected in browser fixture ' + name);
    }
  };
  Object.defineProperty(window, 'supabase', { get: () => ({ createClient: () => client }), set: () => {} });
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
  throw Error('Timed out: ' + expression + ' ' + JSON.stringify(errors));
}
const click = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
const results = (copy) =>
  wait("document.querySelector('#results')?.textContent.includes(" + JSON.stringify(copy) + ')');
const calls = (name) =>
  evaluate(
    `window.cockpitCalls.filter(({name})=>name===${JSON.stringify(name)}).map(({args})=>args)`,
  );
const fill = (values) =>
  evaluate(`(()=>{const f=document.querySelector('#drawer form');const v=${JSON.stringify(values)};
    for(const [k,x] of Object.entries(v)){const e=f.elements[k];if(e.type==='checkbox')e.checked=x;else e.value=x;}})()`);
const alertText = () => evaluate("document.querySelector('#drawer [role=alert]').textContent");

try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: fixture });
  await send('Page.navigate', { url: new URL('/src/admin/index.html', base).href });
  await wait("!!document.querySelector('[data-route=capacity]')");
  await wait("window.cockpitCalls.some(({name})=>name==='lumen_admin_cockpit_overview')");

  // Capacité & coûts: one read on opening, grey and unavailable states, currency.
  await click('[data-route="capacity"]');
  await results('Quotas par périmètre');
  assert.equal((await calls('lumen_admin_cockpit_capacity')).length, 1);
  for (const copy of [
    'Facteur limitant · Egress',
    'Source indisponible',
    'Usage Edge non affiché',
    'Jamais relevé',
    'Projet partagé Lumen–SoldeZen',
    'Au-delà de 80 %',
    'Coûts relevés',
    '$US',
    'depuis le',
    // #1217: origin, source and scope of each reading; no trend across scopes.
    'Origine et source',
    'Automatique · Postgres · pg_database_size',
    'Manuel · Console Supabase · Usage de l’organisation',
    '223,91 / 500 MB · réel 44,78',
    'Non comparable (périmètre ou cycle différent)',
    'GitHub Actions · minutes facturées',
    'GitHub Actions · durée des jobs',
  ])
    assert.ok(
      await evaluate(
        `document.querySelector('#results').textContent.includes(${JSON.stringify(copy)})`,
      ),
      copy,
    );
  for (const width of [1440, 1920, 2560]) {
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height: 960,
      deviceScaleFactor: 1,
      mobile: false,
    });
    assert.ok(
      await evaluate('document.documentElement.scrollWidth <= innerWidth'),
      'width ' + width,
    );
  }

  // #1217: the operator re-reads the automatic source; the view reloads once with the new figure.
  await click('[data-action="capacity-refresh"]');
  await results('224,5 / 500 MB');
  assert.equal((await calls('lumen_admin_cockpit_refresh_capacity')).length, 1);
  assert.equal((await calls('lumen_admin_cockpit_capacity')).length, 2);

  await click('[data-action="capacity-form"]');
  await wait("!!document.querySelector('#drawer form[data-capacity-form]')");
  await fill({
    metric: 'actions',
    scope: 'project',
    unit: 'minutes',
    consumed: '1200',
    quota: '2000',
  });
  await click('#drawer button[type=submit]');
  assert.match(await alertText(), /compte GitHub/);
  await fill({ scope: 'account' });
  await click('#drawer button[type=submit]');
  assert.match(await alertText(), /source du relevé/);
  assert.equal((await calls('lumen_admin_cockpit_store_capacity_v2')).length, 0);
  await fill({
    source: 'GitHub · facturation du compte',
    cycle_from: '2026-12-01',
    cycle_until: '2026-12-31',
    cost: '0',
    currency: 'USD',
  });
  await click('#drawer button[type=submit]');
  await wait("!document.querySelector('#drawer').open");
  const stored = (await calls('lumen_admin_cockpit_store_capacity_v2'))[0];
  assert.deepEqual(
    [stored.p_metric, stored.p_scope, stored.p_unit, stored.p_consumed, stored.p_currency],
    ['actions', 'account', 'minutes', 1200, 'USD'],
  );
  assert.equal(stored.p_source, 'GitHub · facturation du compte');
  assert.equal(stored.p_actor, 'fixture-operator');

  // Versions & exploitation: build, public Web SHA, Play track and observed versions.
  await click('[data-route="releases"]');
  await results('Concordant');
  for (const copy of [
    'Build GitHub · main',
    // #1217: the build proof says it was read by the workflow, not typed.
    'Automatique · API GitHub · contrôles de main',
    '3 contrôles de main',
    'Web servie',
    // #1498: the daily window.
    'Publication web quotidienne',
    'prêt pour la prochaine fenêtre',
    'PR #1506',
    sha,
    'Test fermé',
    'Versions Android observées',
    'pas une preuve de distribution',
  ])
    assert.ok(
      await evaluate(
        `document.querySelector('#results').textContent.includes(${JSON.stringify(copy)})`,
      ),
      copy,
    );
  assert.ok(
    await evaluate(
      "[...document.querySelectorAll('#results a')].some(a=>a.href.endsWith('/actions/runs/123456'))",
    ),
  );
  assert.deepEqual(
    await evaluate("window.cockpitFetches.filter(u=>!/build-info|release-status/.test(u))"),
    [],
  );
  if (process.env.LUMEN_SHOT) {
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 1500, deviceScaleFactor: 1, mobile: true });
    (await import('node:fs')).writeFileSync(process.env.LUMEN_SHOT, Buffer.from((await send('Page.captureScreenshot')).data, 'base64'));
    await send('Emulation.clearDeviceMetricsOverride');
  }
  await click('[data-action="release-form"][data-value="github_build"]');
  await wait("!!document.querySelector('#drawer form[data-release-form=github_build]')");
  await fill({ status: 'success', sha: 'abc1234' });
  await click('#drawer button[type=submit]');
  assert.match(await alertText(), /40 caractères/);
  assert.equal((await calls('lumen_admin_cockpit_store_release')).length, 0);
  await fill({ sha: 'D'.repeat(40), version: '1.11.2+922', run_id: '77' });
  await click('#drawer button[type=submit]');
  await wait("!document.querySelector('#drawer').open");
  const release = (await calls('lumen_admin_cockpit_store_release'))[0];
  assert.deepEqual(
    [release.p_kind, release.p_channel, release.p_sha, release.p_run_id],
    ['github_build', 'main', 'd'.repeat(40), 77],
  );
  await results('Concordant');
  await click('[data-action="release-form"][data-value="play_track"]');
  await wait("!!document.querySelector('#drawer form[data-release-form=play_track]')");
  await fill({ channel: 'production', status: 'unavailable' });
  await click('#drawer button[type=submit]');
  await wait("!document.querySelector('#drawer').open");
  const track = (await calls('lumen_admin_cockpit_store_release'))[1];
  assert.deepEqual(
    [track.p_kind, track.p_channel, track.p_status, track.p_version_code],
    ['play_track', 'production', 'unavailable', null],
  );
  // #1590: off by default; the pilot first, everybody only from there with a confirmation.
  await results('Voyageur céleste');
  assert.equal(await evaluate(`!!document.querySelector('[data-value^="all:"]')`), false);
  await click('[data-action="voyager-form"][data-value="pilot:off"]');
  await wait("!!document.querySelector('#drawer form[data-voyager-form]')");
  await fill({ reason: 'essai du pilote' });
  await click('#drawer form button[type=submit]');
  await results('Compte pilote : Pilote (votre compte)');
  await click('[data-action="voyager-form"][data-value="all:pilot"]');
  await wait("!!document.querySelector('#drawer form [name=confirm]')");
  await fill({ reason: 'sans confirmation' });
  await click('#drawer form button[type=submit]');
  await click('[data-action="voyager-form"][data-value="off:pilot"]');
  await fill({ reason: 'retour' });
  await click('#drawer form button[type=submit]');
  await wait(`!!document.querySelector('[data-action="voyager-form"][data-value="pilot:off"]')`);
  assert.deepEqual(
    (await calls('lumen_admin_voyager')).filter((c) => c.p_action).map((c) => [c.p_mode, c.p_expected_mode, c.p_pilot_nickname]),
    [['pilot', 'off', null], ['off', 'pilot', null]],
  );
  // #1458: a pause needs its reason, then the panel shows the state read again.
  await results('Tous les modules sont actifs');
  await click('[data-action="pause-form"][data-value="pause:daily"]');
  await wait("!!document.querySelector('#drawer form[data-pause-form]')");
  await fill({ reason: 'panne simulée' });
  await click('#drawer button[type=submit]');
  await wait("!document.querySelector('#drawer').open");
  await results('1 module(s) en pause');
  await click('[data-action="pause-form"][data-value="resume:daily"]');
  await click('#drawer button[type=submit]');
  await results('Tous les modules sont actifs');
  assert.deepEqual(
    (await calls('lumen_admin_module_pause')).filter((c) => c.p_action).map((c) => [c.p_action, c.p_module, c.p_reason]),
    [['pause', 'daily', 'panne simulée'], ['resume', 'daily', null]],
  );
  assert.deepEqual(errors, []);
  if (process.argv[2])
    writeFileSync(process.argv[2], JSON.stringify({ passed: true, widths: [1440, 1920, 2560] }));
  console.log('cockpit-operations-browser-tests passed');
} finally {
  await closeBrowser(send);
}

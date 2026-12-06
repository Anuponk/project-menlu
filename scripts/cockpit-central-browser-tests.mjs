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
    android: '1.11.1+921' };
  const sources = { campaign: '2025-01-01', commerce: '2025-01-01', daily: '2025-01-01', native: '2025-01-01' };
  let revoked = false;
  const respond = (data) => Promise.resolve({ data });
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
      if (['lumen_admin_cockpit_capacity','lumen_admin_cockpit_gameplay'].includes(name)) return respond([]);
      if (['lumen_admin_conversion','lumen_admin_version_health'].includes(name)) return respond({});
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
  await click('[data-action="favorite"]');
  await click('[data-action="favorites"]');
  await wait("document.querySelector('#drawer')?.open");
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
    /^lumen-explorer-players-platform-\d{4}-\d{2}-\d{2}-\d{4}-\d{2}-\d{2}\.csv$/,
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
  await click('#drawer [data-action="restore-favorite"][data-value="1"]');
  await wait(
    "document.querySelector('[data-field=axis]').value==='platform' && document.querySelector('[data-field=segment]').value==='premium' && !document.querySelector('.active-filters').textContent.includes('Sélection')",
  );

  for (const [view, copy] of [
    ['gameplay', 'Médiane'],
    ['health', 'Diagnostics joueurs'],
    ['capacity', 'Quotas par périmètre'],
    ['business', 'Rapports connexes'],
    ['releases', 'Publication et CI'],
    ['support', 'Outils d’administration'],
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
      "document.querySelector('#drawer').textContent.includes('Sans résolution enregistrée')",
    ),
  );
  await click('#drawer [data-action="close"]');
  await click('[data-action="period"][data-value="custom"]');
  await wait(lastPlayers + '?.p_live===false');
  assert.ok(
    await evaluate("document.querySelector('#scope').textContent.includes('jours complets')"),
  );
  await click('[data-action="period"][data-value="1"]');
  await wait("document.querySelector('#scope').textContent.includes('Dernières 24 heures')");

  await click('[data-route="premium"]');
  await wait("!!document.querySelector('[data-action=open-premium]')");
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

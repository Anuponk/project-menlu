// #929 (EPIC #928 V1): private circles client — RPC contract, links, ranking
// view model and copy. The rules themselves are proven by the SQL fixture.
import { gameScreenSource } from './game-screen-source.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  circleErrorKey,
  createCircleClient,
  circleLinkUrl,
  readCircleToken,
  circleBoardModel,
  renderCircleBoard,
  setupCircles,
  PRIVATE_CIRCLES_ENABLED,
  privateCirclesEnabled,
} from '../src/ui/circles.js';
import { createTranslator } from '../src/ui/i18n.js';

const fr = createTranslator({ locale: 'fr' }).t,
  en = createTranslator({ locale: 'en' }).t,
  es = createTranslator({ locale: 'es' }).t;
const token = 'a'.repeat(64);

test('every RPC goes to an account-only server function with the expected arguments', async () => {
  const calls = [];
  const client = createCircleClient({
    rpc: async (name, args) => {
      calls.push({ name, args });
      return { data: { ok: true }, error: null };
    },
  });
  await client.list();
  await client.create('Famille');
  await client.rename('c', 'Amis');
  await client.remove('c');
  await client.leave('c');
  await client.removeMember('c', 'Ben');
  await client.detail('c');
  await client.inviteFriend('c', 'Ben');
  await client.respond('i', 1);
  await client.createLink('c');
  await client.revokeLink('c', 'l');
  await client.previewLink(token);
  await client.joinLink(token);
  await client.board('c', 'base-q012', 1);
  assert.deepEqual(
    calls.map((c) => c.name),
    [
      'lumen_circle_list',
      'lumen_circle_create',
      'lumen_circle_rename',
      'lumen_circle_delete',
      'lumen_circle_leave',
      'lumen_circle_remove_member',
      'lumen_circle_detail',
      'lumen_circle_invite_friend',
      'lumen_circle_respond',
      'lumen_circle_link_create',
      'lumen_circle_link_revoke',
      'lumen_circle_link_preview',
      'lumen_circle_link_join',
      'lumen_circle_board',
    ],
  );
  assert.deepEqual(calls[8].args, { p_invite: 'i', p_accept: true });
  assert.deepEqual(calls.at(-1).args, {
    p_circle: 'c',
    p_quest_id: 'base-q012',
    p_grid_revision: 1,
  });
  // Every function the client calls exists in the migration and is granted to accounts only.
  const sql = fs.readFileSync('supabase/migrations/20261122130000_private_circles_929.sql', 'utf8');
  for (const { name } of calls)
    assert.match(sql, new RegExp('create or replace function public\\.' + name + '\\('), name);
  assert.match(sql, /revoke all on function %s from public,anon/);
  assert.match(sql, /grant execute on function %s to authenticated/);
});

test('server errors become human messages, offline included, in French and English', async () => {
  const failing = createCircleClient({
    rpc: async () => ({ data: null, error: { message: 'circle_link_invalid' } }),
  });
  await assert.rejects(failing.joinLink(token), { message: 'circle_link_invalid' });
  assert.equal(
    circleErrorKey({ message: 'circle_link_invalid' }),
    'circles.error.circle_link_invalid',
  );
  assert.equal(circleErrorKey(new TypeError('Failed to fetch')), 'circles.error.offline');
  assert.equal(circleErrorKey('weird'), 'circles.error.generic');
  await assert.rejects(createCircleClient(null).list(), /cloud_unavailable/);
  const migration = fs.readFileSync(
    'supabase/migrations/20261122130000_private_circles_929.sql',
    'utf8',
  );
  for (const code of new Set(
    migration.match(/message='(circle_[a-z_]+)'/g).map((m) => m.slice(9, -1)),
  )) {
    for (const t of [fr, en])
      assert.notEqual(t('circles.error.' + code), 'circles.error.' + code, code + ' is explained');
  }
  assert.doesNotMatch(
    fr('circles.error.circle_link_invalid') + fr('circles.error.circle_not_found'),
    /membre[s]? :|@/,
    'no member revealed',
  );
});

test('private links carry only the circle token', () => {
  const url = circleLinkUrl(token, 'https://lumen.nopuna.fr/?challenge=x&lang=en#sky');
  assert.equal(url, 'https://lumen.nopuna.fr/?circle=' + token);
  assert.equal(readCircleToken(url), token);
  for (const bad of [
    'https://x/?circle=short',
    'https://x/?circle=' + 'G'.repeat(64),
    'https://x/',
    'not a url',
  ])
    assert.equal(readCircleToken(bad), null, bad);
});

test('the private ranking shows real performances only, with ties and members without a time', () => {
  const board = {
    members: 5,
    ranked: 3,
    top: [
      { nickname: 'Ben', score: 80, place: 1, mine: false },
      { nickname: 'Ana', score: 80, place: 1, mine: true },
      { nickname: 'Cléo', score: 95, place: 3, mine: false },
    ],
    personal: { nickname: 'Ana', score: 80, place: 1, mine: true },
  };
  const model = circleBoardModel(board);
  assert.equal(model.withoutTime, 2);
  assert.equal(model.personalShown, true);
  const html = renderCircleBoard(board, { t: fr, formatDuration: (s) => s + ' s' });
  // #974 shared podium: order 2 – 1 – 3, shared rank for ties.
  assert.match(
    html,
    /ranking-step-2.*>1<.*Ana \(toi\).*80 s.*ranking-step-1.*>1<.*Ben.*80 s.*ranking-step-3.*>3<.*Cléo/s,
  );
  assert.match(html, /2 membres sans temps sur cette quête/);
  assert.doesNotMatch(html, /lumen-my-position/, 'personal row already in the podium');
  const outside = renderCircleBoard(
    {
      ...board,
      top: board.top.filter((r) => !r.mine),
      personal: { nickname: 'Ana', score: 120, place: 4, mine: true },
    },
    { t: en, formatDuration: (s) => s + ' s' },
  );
  assert.match(outside, /lumen-my-position.*Your position.*>4<.*Ana.*120 s/s);
  assert.match(
    renderCircleBoard({ members: 2, ranked: 0, top: [] }, { t: fr, formatDuration: String }),
    /Personne n(?:'|&#39;)a encore de temps officiel/,
  );
  // Markup-safe nicknames.
  assert.doesNotMatch(
    renderCircleBoard(
      { ranked: 1, members: 1, top: [{ nickname: '<b>x</b>', score: 1, place: 1 }] },
      { t: fr, formatDuration: String },
    ),
    /<b>x/,
  );
});

test('wiring: social hub entry, pause, learning filter, confirmations, deep link', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  assert.match(
    html,
    /<button id="openCircles" class="social-hub-item" type="button" data-social-leave hidden>/,
    '#928: the entry is hidden until the page knows circles are on',
  );
  assert.match(
    html,
    /<div id="circlesModal" class="social-overlay circles-modal" hidden role="dialog" aria-modal="true" aria-labelledby="circlesTitle">/,
  );
  const game = gameScreenSource();
  assert.match(
    game,
    /ids:\['socialHub','friendsModal','friendPickerModal','myChallengesModal','circlesModal',/,
    '#925: circles pause the quest',
  );
  assert.match(game, /#circlesModal,#openCircles"\)\)return;/);
  assert.match(
    game,
    /confirm:options=>lumenConfirm\(\)\.open\(options\)/,
    '#921 dialog for destructive actions',
  );
  assert.match(
    game,
    /const link=readCircleToken\(location\.href\);if\(link\)void circles\?\.open\(\{link\}\)/,
  );
  // #928: the entry and every circle request depend on the single switch.
  assert.match(
    game,
    /onLinkDone:forgetCircleLink,enabled:\(\)=>privateCirclesEnabled\(window\)\}\)/,
  );
  assert.match(game, /entry\.hidden=!privateCirclesEnabled\(window\)/);
  assert.match(fs.readFileSync('src/ui/social-hub.js', 'utf8'), /\$\('circlesBadge'\)\]/);
});

// #928 (owner's decision, 11 December 2026): circles are switched off.
function fakePage() {
  const node = (id) => ({
    id,
    hidden: id === 'circlesModal' || id === 'circlesBadge',
    textContent: '',
    innerHTML: '',
    listeners: {},
    attributes: {},
    addEventListener(type, fn) {
      this.listeners[type] = fn;
    },
    setAttribute(name, value) {
      this.attributes[name] = value;
    },
    removeAttribute(name) {
      delete this.attributes[name];
    },
    querySelector: () => null,
    contains: () => true,
  });
  const nodes = Object.fromEntries(
    [
      'circlesModal',
      'circlesBody',
      'circlesStatus',
      'circlesTitle',
      'circlesBack',
      'circlesClose',
      'circlesBadge',
    ].map((id) => [id, node(id)]),
  );
  return { nodes, doc: { getElementById: (id) => nodes[id] ?? null, activeElement: null } };
}

test('#928: circles ship switched off; the preview mark is the only way to draw the dormant screens', () => {
  assert.equal(PRIVATE_CIRCLES_ENABLED, false, 'the decision of 11 December 2026 is in force');
  assert.equal(privateCirclesEnabled({}), false);
  assert.equal(
    privateCirclesEnabled({ LUMEN_PRIVATE_CIRCLES_PREVIEW: 'true' }),
    false,
    'only the exact mark',
  );
  assert.equal(privateCirclesEnabled({ LUMEN_PRIVATE_CIRCLES_PREVIEW: true }), true);
  assert.equal(circleErrorKey({ message: 'circles_disabled' }), 'circles.error.circles_disabled');
  for (const t of [fr, en, es])
    for (const key of [
      'circles.error.circles_disabled',
      'circles.disabledTitle',
      'circles.disabled',
      'circles.disabledClose',
    ])
      assert.notEqual(t(key), key, key + ' is written');
  assert.match(fr('circles.disabled'), /ne sont plus disponibles/);
  assert.match(fr('circles.disabled'), /amis.*Défi du jour.*classements/, 'what stays is named');
  // The server switch and the refusal the client explains.
  const sql = fs.readFileSync(
    'supabase/migrations/20261212110000_private_circles_off_928.sql',
    'utf8',
  );
  assert.match(sql, /values\('private_circles',false\) on conflict\(name\) do nothing/);
  assert.match(sql, /message='circles_disabled'/);
  assert.doesNotMatch(sql, /\b(drop table|delete from|truncate)\b/i, 'nothing is deleted');
});

test('#928: switched off, the screens ask the server nothing and an old link says so once', async () => {
  const calls = [];
  const client = new Proxy({}, { get: (_, name) => async () => calls.push(name) });
  const { nodes, doc } = fakePage();
  let forgotten = 0;
  let prompts = 0;
  const circles = setupCircles({
    doc,
    t: fr,
    client,
    isSignedIn: () => true,
    onSignIn: () => prompts++,
    onLinkDone: () => forgotten++,
    enabled: () => false,
  });
  await circles.refreshBadge();
  assert.equal(nodes.circlesBadge.hidden, true, 'no circle counter');
  await circles.open({ link: token });
  assert.equal(nodes.circlesModal.hidden, false);
  assert.equal(nodes.circlesTitle.textContent, 'Cercles privés');
  assert.match(
    nodes.circlesBody.innerHTML,
    /Les cercles privés ne sont plus disponibles dans Lumen\./,
  );
  assert.match(nodes.circlesBody.innerHTML, /data-circle-action="close"[^>]*>Compris</);
  assert.doesNotMatch(
    nodes.circlesBody.innerHTML,
    /<form|<input|data-circle-action="(?!close)/,
    'no circle action is offered',
  );
  assert.equal(forgotten, 1, 'the old link leaves the address');
  await circles.open();
  assert.equal(forgotten, 1, 'and is not replayed');
  await circles.refresh();
  assert.deepEqual([calls, prompts], [[], 0], 'no request to the server, no sign-in prompt');
  // « Compris » closes.
  nodes.circlesBody.listeners.click({
    target: { closest: () => ({ dataset: { circleAction: 'close' } }) },
  });
  assert.equal(nodes.circlesModal.hidden, true);
});

test('#928: a client still drawing circles is told by the server and shows the same message', async () => {
  const client = { list: async () => Promise.reject({ message: 'circles_disabled' }) };
  const { nodes, doc } = fakePage();
  const circles = setupCircles({ doc, t: en, client, isSignedIn: () => true, enabled: () => true });
  await circles.open();
  assert.equal(nodes.circlesTitle.textContent, 'Private circles');
  assert.match(nodes.circlesBody.innerHTML, /Private circles are no longer available in Lumen\./);
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createAccountInvite,
  createInvitePacing,
  inviteMomentFor,
  renderInvite,
  INVITE_PACING_MS,
  INVITE_SOURCES,
  SPONTANEOUS_SOURCES,
} from '../src/ui/account-invite.js';
import { createSignupFunnel, FUNNEL_STEPS, SIGNUP_SOURCES } from '../src/analytics/signup-funnel.js';
import { buildVoluntarySignupModel, renderVoluntarySignup } from '../src/ui/analytics-voluntary-signup.js';
import { createTranslator } from '../src/ui/i18n.js';

// #1365 / #1355 · the voluntary account invitation and its measure (docs/ANALYTICS_1360.md §7).

// A minimal DOM: enough for the invitation to be built, clicked and read back.
function fakeDocument() {
  const make = (tag) => {
    const node = {
      tagName: tag.toUpperCase(),
      children: [],
      dataset: {},
      attributes: {},
      listeners: {},
      hidden: false,
      className: '',
      id: '',
      _text: '',
      focused: false,
      get textContent() {
        return this._text + this.children.map((c) => c.textContent).join('');
      },
      set textContent(value) {
        this._text = String(value);
        this.children = [];
      },
      append(...nodes) {
        this.children.push(...nodes);
      },
      replaceChildren() {
        this.children = [];
        this._text = '';
      },
      addEventListener(type, fn) {
        (this.listeners[type] ||= []).push(fn);
      },
      dispatch(type, event = {}) {
        for (const fn of this.listeners[type] || []) fn({ stopPropagation() {}, ...event });
      },
      click() {
        this.dispatch('click');
      },
      focus() {
        this.focused = true;
      },
      setAttribute(name, value) {
        this.attributes[name] = String(value);
      },
      querySelector(selector) {
        return all(this).find((n) => matches(n, selector)) || null;
      },
      querySelectorAll(selector) {
        return all(this).filter((n) => matches(n, selector));
      },
    };
    return node;
  };
  const all = (node) => node.children.flatMap((c) => [c, ...all(c)]);
  const matches = (node, selector) => {
    if (selector.startsWith('.')) return node.className.split(' ').includes(selector.slice(1));
    const data = /^\[data-invite="([a-z]+)"\]$/.exec(selector);
    if (data) return node.dataset.invite === data[1];
    if (selector === 'button') return node.tagName === 'BUTTON';
    return false;
  };
  const root = make('div'),
    card = make('div'),
    optin = make('div');
  root.id = 'accountInvite';
  root.hidden = true;
  card.className = 'install-card';
  root.append(card);
  optin.hidden = true;
  return {
    root,
    card,
    optin,
    createElement: make,
    getElementById: (id) => (id === 'accountInvite' ? root : null),
    querySelector: (selector) => (selector === '#accountOptin:not([hidden])' && !optin.hidden ? optin : null),
  };
}
const fr = createTranslator({ locale: 'fr' }).t;
const buttons = (host) => host.querySelectorAll('button').map((b) => [b.dataset.invite, b.textContent]);

// Pacing: one spontaneous invitation every 72 hours in total, kept across reloads.
{
  const store = new Map(),
    storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  let clock = Date.UTC(2026, 11, 20, 12);
  const pacing = createInvitePacing({ storage, now: () => clock });
  assert.equal(pacing.due(), true, 'never shown: due');
  pacing.mark('quest_milestone');
  assert.equal(pacing.due(), false, 'just shown');
  assert.equal(JSON.parse(store.get('lumenAccountInviteV1')).source, 'quest_milestone');
  clock += INVITE_PACING_MS - 1;
  assert.equal(createInvitePacing({ storage, now: () => clock }).due(), false, 'still silent after a reload, before 72 h');
  clock += 1;
  assert.equal(createInvitePacing({ storage, now: () => clock }).due(), true, 'due again at 72 h');
  pacing.mark('constellation');
  clock -= 3600 * 1000;
  assert.equal(pacing.due(), true, 'a clock moved backwards never silences it for ever');
  store.set('lumenAccountInviteV1', '{oops');
  assert.equal(pacing.due(), true, 'unreadable storage: due');
  const broken = { getItem() { throw Error('blocked'); }, setItem() { throw Error('blocked'); } };
  const blocked = createInvitePacing({ storage: broken });
  assert.equal(blocked.due(), true);
  assert.doesNotThrow(() => blocked.mark('constellation'), 'blocked storage never breaks the game');
}

// Moments: the end of discovery (quest 6), then the end of a constellation; first completions only.
{
  const at = (ordinal, firstCompletion = true, constellationComplete = false) =>
    inviteMomentFor({ quest: { ordinal }, firstCompletion, discovery: 6, constellationComplete });
  assert.equal(at(6), 'quest_milestone');
  assert.equal(at(6, false), null, 'a replay of quest 6 invites nobody');
  assert.equal(at(5), null);
  assert.equal(at(5, true, true), 'constellation', 'a constellation finished before quest 6 still counts');
  assert.equal(at(12, true, true), 'constellation');
  assert.equal(at(12, true, false), null, 'an unfinished constellation is no moment');
  assert.equal(at(12, false, true), null);
  assert.equal(inviteMomentFor({ quest: null, firstCompletion: true, discovery: 6 }), null);
  assert.deepEqual(SPONTANEOUS_SOURCES, ['quest_milestone', 'constellation']);
  for (const source of SPONTANEOUS_SOURCES) assert.ok(INVITE_SOURCES.includes(source));
}

// The invitation after quest 6: three buttons, the game stays free, the data stays local.
{
  const doc = fakeDocument(),
    seen = [];
  renderInvite(doc.card, 'quest_milestone', {
    document: doc,
    t: fr,
    onSignup: () => seen.push('signup'),
    onSignin: () => seen.push('signin'),
    onContinue: () => seen.push('continue'),
  });
  assert.deepEqual(buttons(doc.card), [
    ['signup', 'Créer mon compte gratuitement'],
    ['continue', 'Continuer à jouer'],
    ['signin', 'J’ai déjà un compte'],
  ]);
  assert.equal(doc.card.querySelector('.account-invite-title').textContent, fr('invite.milestoneTitle'));
  assert.ok(doc.card.querySelector('.account-invite-note').textContent.length > 0, 'the local save is explained');
  assert.equal(doc.card.querySelector('.account-invite-benefits').children.length, 3);
  for (const key of ['signup', 'continue', 'signin']) doc.card.querySelector(`[data-invite="${key}"]`).click();
  assert.deepEqual(seen, ['signup', 'continue', 'signin']);
}

// #1355: the Défis guest screen, with its exact wording, and no « Continuer » (the ranking is the account's).
{
  const doc = fakeDocument();
  renderInvite(doc.card, 'daily', { document: doc, t: fr, onSignup() {}, onSignin() {}, onContinue() {} });
  assert.equal(doc.card.querySelector('.account-invite-title').textContent, 'Relève le défi du jour !');
  assert.equal(
    doc.card.querySelector('.account-invite-copy').textContent,
    'Crée gratuitement ton compte pour participer aux défis du jour et apparaître dans le classement.',
  );
  assert.deepEqual(buttons(doc.card), [
    ['signup', 'Créer mon compte'],
    ['signin', 'J’ai déjà un compte'],
  ]);
  for (const locale of ['en', 'es']) {
    const t = createTranslator({ locale, onMissing: (code, key) => assert.fail(locale + ' ' + key) }).t;
    const other = fakeDocument();
    renderInvite(other.card, 'daily', { document: other, t, onSignup() {}, onSignin() {} });
    renderInvite(other.card, 'quest_milestone', { document: other, t, onSignup() {}, onSignin() {}, onContinue() {} });
    assert.equal(buttons(other.card).length, 3, locale);
  }
}

// The dialog: never stacked on the account screen, never twice; « Continuer » resumes the game.
{
  const doc = fakeDocument(),
    log = [];
  const invite = createAccountInvite({
    document: doc,
    t: fr,
    onShown: (source) => log.push('shown:' + source),
    onContinued: (source) => log.push('continued:' + source),
    onSignup: (source, resume) => log.push('signup:' + source + ':' + typeof resume),
    onSignin: (source) => log.push('signin:' + source),
  });
  doc.optin.hidden = false;
  assert.equal(invite.show('quest_milestone'), false, 'the account screen is open: no invitation on top');
  doc.optin.hidden = true;
  assert.equal(invite.show('quest_milestone', { onContinue: () => log.push('next quest') }), true);
  assert.equal(doc.root.hidden, false);
  assert.equal(doc.card.querySelector('[data-invite="signup"]').focused, true, 'focus on the main action');
  assert.equal(doc.root.attributes['aria-labelledby'], 'accountInviteTitle-quest_milestone');
  assert.equal(invite.show('constellation'), false, 'one at a time');
  doc.card.querySelector('[data-invite="continue"]').click();
  assert.equal(doc.root.hidden, true);
  assert.deepEqual(log, ['shown:quest_milestone', 'continued:quest_milestone', 'next quest']);
  log.length = 0;
  invite.show('constellation', { onContinue: () => log.push('next quest') });
  doc.root.dispatch('keydown', { key: 'Escape' });
  assert.deepEqual(log, ['shown:constellation', 'continued:constellation', 'next quest'], 'Escape continues the game');
  log.length = 0;
  invite.show('constellation', { onContinue: () => log.push('next quest') });
  doc.card.querySelector('[data-invite="signup"]').click();
  assert.equal(doc.root.hidden, true);
  assert.deepEqual(log, ['shown:constellation', 'signup:constellation:function'], 'the account screen receives the way back');
}

// Measure: the invitation steps are closed lists; a « continue » is a step, never an abandon.
{
  for (const step of ['invite_shown', 'invite_continue']) assert.ok(FUNNEL_STEPS.includes(step));
  assert.deepEqual(INVITE_SOURCES, SIGNUP_SOURCES);
  const calls = [],
    session = { owner: 'guest-a', client: { rpc: async (name, args) => (calls.push(args), { data: null, error: null }) } };
  const funnel = createSignupFunnel({ session: () => session });
  assert.equal(funnel.step('invite_shown', 'constellation'), true);
  assert.equal(funnel.step('invite_continue', 'daily'), true);
  assert.equal(funnel.step('invite_shown', 'somewhere'), false, 'no free text');
  assert.equal(funnel.step('cta_signup', 'sky_banner'), true, 'the provenance travels with the button');
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(
    calls.map((c) => c.p_step + ':' + c.p_detail),
    ['invite_shown:constellation', 'invite_continue:daily', 'cta_signup:sky_banner'],
  );
  const migration = readFileSync(new URL('../supabase/migrations/20261221090000_voluntary_signup_1365.sql', import.meta.url), 'utf8');
  for (const source of SIGNUP_SOURCES) assert.ok(migration.includes(`'${source}'`), 'server list knows ' + source);
}

// Cockpit: before / after on the same days, aggregates only, absent values never shown as zero rates.
{
  const period = (cohort, extra = {}) => ({
    cohort,
    windowOpen: 0,
    enteredQ7: 1,
    enteredQ7Guest: 0,
    merged: 1,
    mergedNew: 1,
    mergedExisting: 0,
    d1Due: 2,
    d1Returned: 1,
    d7Due: 0,
    d7Returned: 0,
    medianQuestsBeforeSignup: null,
    sources: {},
    invitesShown: {},
    invitesContinued: {},
    errors: {},
    ...extra,
  });
  const data = {
    days: 14,
    split: '2026-12-21T10:00:00Z',
    before: period(4),
    after: period(5, {
      enteredQ7: 4,
      enteredQ7Guest: 3,
      medianQuestsBeforeSignup: 9,
      sources: { constellation: 1, bogus: 4 },
      invitesShown: { quest_milestone: 5 },
      invitesContinued: { quest_milestone: 3 },
      errors: { unreachable: 1 },
    }),
    active: { total: 7, guests: 4, accounts: 3, daily: [{ day: '2026-12-21', guests: 2, accounts: 1 }, { nope: 1 }] },
  };
  const m = buildVoluntarySignupModel(data);
  assert.equal(m.available, true);
  assert.deepEqual(m.after.q7Guest, { count: 3, of: 5, rate: m.after.q7Guest.rate });
  assert.deepEqual(m.after.sources, [{ key: 'constellation', count: 1 }], 'unknown categories are dropped');
  assert.equal(m.before.d7.rate, null, 'no due D+7 yet: no rate');
  assert.equal(m.after.questsBeforeSignup, 9);
  assert.deepEqual(m.active.daily, [{ day: '2026-12-21', guests: 2, accounts: 1 }]);
  assert.equal(buildVoluntarySignupModel(null).available, false);
  assert.equal(buildVoluntarySignupModel({ before: {} }).available, false);

  const host = { innerHTML: '', querySelectorAll: () => [] };
  renderVoluntarySignup(host, { data, days: 14 });
  assert.match(host.innerHTML, /Avant/);
  assert.match(host.innerHTML, /Après/);
  assert.match(host.innerHTML, /3 \/ 5/);
  assert.doesNotMatch(host.innerHTML, /bogus|guest-a|@/, 'nothing but aggregates');
  renderVoluntarySignup(host, { failed: true });
  assert.match(host.innerHTML, new RegExp(fr('admin.activity.sfUnavailable').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
}

console.log('Voluntary account invitation (#1365 / #1355): pacing, moments, three buttons, Défis screen, no stack, closed measure, before / after cockpit');

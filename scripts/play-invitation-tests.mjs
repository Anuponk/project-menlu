// #1194 · Invitation to the Android application: who may be asked, the pause after a
// refusal, the daily native report, the screen and the administrator's reading.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  PLAY_INVITATION_PAUSE_MS,
  PLAY_OPEN_APP_URL,
  PLAY_TESTING_URL,
  createPlayInvitation,
  markPlayInvitationAsked,
  markPlayInvitationLater,
  playInvitationContext,
  playInvitationMayAsk,
  playNativeReportDue,
  readPlayInvitation,
  reportPlayInvitationEvent,
} from '../src/ui/play-invitation.js';
import {
  playCampaignModel,
  playInvitationFunnel,
  playInvitationState,
} from '../src/ui/play-invitation-panel.js';
import { locales } from '../src/ui/i18n.js';

const storage = () => {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
  };
};
const ask = (more = {}) =>
  playInvitationMayAsk({
    context: 'web',
    owner: 'a',
    sessionStorage: storage(),
    localStorage: storage(),
    ...more,
  });

test('only an Android browser session outside the application is a Web context', () => {
  assert.equal(playInvitationContext('android-browser'), 'web');
  assert.equal(playInvitationContext('android-app'), 'native');
  for (const other of ['ios-app', 'ios-browser', 'desktop', undefined])
    assert.equal(playInvitationContext(other), 'none');
});

test('guests, other platforms, a running game, QA and offline devices never ask', () => {
  assert.equal(ask(), true);
  assert.equal(ask({ context: 'native' }), false);
  assert.equal(ask({ context: 'none' }), false);
  assert.equal(ask({ owner: null }), false);
  assert.equal(ask({ qa: true }), false);
  assert.equal(ask({ busy: true }), false);
  assert.equal(ask({ online: false }), false);
  const broken = {
    getItem() {
      throw Error('blocked');
    },
  };
  assert.equal(ask({ sessionStorage: broken }), false, 'unreadable storage never invites');
});

test('one question per Web session, and a pause after « Continuer sur le Web »', () => {
  const sessionStorage = storage();
  const localStorage = storage();
  assert.equal(ask({ sessionStorage, localStorage }), true);
  markPlayInvitationAsked(sessionStorage);
  assert.equal(ask({ sessionStorage, localStorage }), false, 'same session');
  const now = 1_800_000_000_000;
  markPlayInvitationLater({ owner: 'a', localStorage, now });
  const next = { localStorage, now: now + PLAY_INVITATION_PAUSE_MS - 1 };
  assert.equal(ask(next), false, 'new session, still paused');
  assert.equal(ask({ localStorage, now: now + PLAY_INVITATION_PAUSE_MS }), true);
  assert.equal(ask({ ...next, owner: 'b' }), true, 'the pause belongs to one account');
});

test('a native session reports once per day and account', () => {
  const localStorage = storage();
  const due = (more = {}) =>
    playNativeReportDue({
      context: 'native',
      owner: 'a',
      localStorage,
      day: '2026-12-03',
      ...more,
    });
  assert.equal(due({ context: 'web' }), false);
  assert.equal(due({ owner: null }), false);
  assert.equal(due({ qa: true }), false);
  assert.equal(due({ online: false }), false);
  assert.equal(due(), true);
  assert.equal(due(), false, 'already reported today');
  assert.equal(due({ owner: 'b' }), true);
  assert.equal(due({ day: '2026-12-04' }), true);
});

test('the server answer invites only when it says so; an error never invites', async () => {
  const calls = [];
  const client = (answer) => ({
    rpc: async (name, args) => {
      calls.push([name, args]);
      if (answer instanceof Error) throw answer;
      return answer;
    },
  });
  assert.equal(await readPlayInvitation(client({ data: { invite: true } })), true);
  assert.deepEqual(calls[0], ['lumen_play_invitation', { p_native: false }]);
  assert.equal(await readPlayInvitation(client({ data: { invite: false } }), true), false);
  assert.deepEqual(calls[1][1], { p_native: true });
  assert.equal(await readPlayInvitation(client({ data: { invite: true }, error: {} })), false);
  assert.equal(await readPlayInvitation(client(Error('network'))), false);
});

function fakeDocument() {
  const doc = { activeElement: null };
  const make = (tag) => {
    const node = {
      tagName: tag.toUpperCase(),
      children: [],
      attributes: {},
      listeners: {},
      parent: null,
      isConnected: true,
      append(...nodes) {
        for (const n of nodes) {
          n.parent = this;
          this.children.push(n);
        }
      },
      remove() {
        if (this.parent) this.parent.children = this.parent.children.filter((n) => n !== this);
        this.parent = null;
      },
      setAttribute(name, value) {
        this.attributes[name] = String(value);
      },
      addEventListener(type, run) {
        (this.listeners[type] ??= []).push(run);
      },
      dispatch(type, event = {}) {
        for (const run of this.listeners[type] ?? []) run({ preventDefault() {}, ...event });
      },
      click() {
        this.dispatch('click');
      },
      focus() {
        doc.activeElement = this;
      },
      all() {
        return this.children.flatMap((n) => [n, ...n.all()]);
      },
    };
    return node;
  };
  doc.createElement = make;
  doc.body = make('body');
  return doc;
}
const labels = { title: 'T', copy: 'C', install: 'I', open: 'O', stay: 'S' };
const byClass = (root, name) => root.all().find((n) => n.className === name);

test('the screen offers the install page, the application and the Web, each once', () => {
  const document = fakeDocument();
  const view = createPlayInvitation({ document });
  const calls = [];
  const show = () =>
    view.show({
      labels,
      onInstall: () => calls.push('install'),
      onOpen: () => calls.push('open'),
      onStay: () => calls.push('stay'),
    });
  show();
  const root = document.body.children[0];
  assert.equal(root.id, 'playInvitation');
  assert.equal(root.attributes.role, 'dialog');
  const install = byClass(root, 'play-invitation-install');
  const open = byClass(root, 'play-invitation-open');
  const stay = byClass(root, 'play-invitation-stay');
  assert.equal(install.href, PLAY_TESTING_URL);
  assert.equal(install.href, 'https://play.google.com/apps/testing/com.nopuna.lumen');
  assert.equal(open.href, PLAY_OPEN_APP_URL);
  assert.match(
    open.href,
    /^intent:\/\/lumen\.nopuna\.fr\/#Intent;scheme=https;package=com\.nopuna\.lumen;/,
  );
  assert.equal(stay.tagName, 'BUTTON');
  assert.equal(document.activeElement, install);
  stay.click();
  stay.click();
  install.click();
  assert.deepEqual(calls, ['stay'], 'one action, once');
  assert.equal(view.active(), false);
  assert.equal(document.body.children.length, 0);

  show();
  document.body.children[0].dispatch('keydown', { key: 'Escape' });
  assert.deepEqual(calls, ['stay', 'stay'], 'Escape continues on the Web');
  show();
  byClass(document.body.children[0], 'play-invitation-open').click();
  show();
  byClass(document.body.children[0], 'play-invitation-install').click();
  assert.deepEqual(calls.slice(2), ['open', 'install']);
});

test('the administrator reads one of four states', () => {
  assert.equal(playInvitationState(null), 'off');
  assert.equal(playInvitationState({ active: false, campaign_active: true }), 'off');
  assert.equal(playInvitationState({ active: true, campaign_active: true }), 'on');
  assert.equal(playInvitationState({ active: true, campaign_active: false }), 'suspended');
  const seen = { active: true, campaign_active: true, native_seen_at: '2026-12-03T10:00:00Z' };
  assert.equal(playInvitationState(seen), 'native');
});

test('every text of the invitation and of its panel exists in the three languages', () => {
  const keys = Object.keys(locales.fr.messages).filter(
    (key) => key.startsWith('playInvite.') || key.startsWith('admin.playInvite.'),
  );
  assert.equal(keys.filter((key) => key.startsWith('playInvite.')).length, 5);
  assert.ok(keys.length > 20);
  for (const locale of ['en', 'es'])
    for (const key of keys) assert.ok(locales[locale].messages[key], locale + ' ' + key);
  assert.match(locales.fr.messages['playInvite.copy'], /même compte/);
});

test('#1192 the invitation reports what happened to it and never disturbs the player', async () => {
  const calls = [];
  reportPlayInvitationEvent({ rpc: async (name, args) => calls.push([name, args]) }, 'shown');
  assert.deepEqual(calls, [['lumen_play_invitation_event', { p_action: 'shown' }]]);
  reportPlayInvitationEvent({ rpc: async () => Promise.reject(Error('network')) }, 'later');
  reportPlayInvitationEvent(
    {
      rpc: () => {
        throw Error('offline');
      },
    },
    'install',
  );
  await new Promise((resolve) => setTimeout(resolve, 5));
});

test('#1192 the funnel of an invited account is a list of dated facts', () => {
  assert.deepEqual(playInvitationFunnel({ active: false, shown_count: 3 }), []);
  const fresh = playInvitationFunnel({ active: true, shown_count: 0, native_days_14: 0 });
  assert.equal(fresh.length, 2);
  assert.match(fresh[0], /pas encore affichée/);
  const full = playInvitationFunnel({
    active: true,
    shown_count: 2,
    first_shown_at: '2026-12-03T10:00:00Z',
    last_shown_at: '2026-12-04T10:00:00Z',
    install_clicked_at: '2026-12-04T10:01:00Z',
    open_clicked_at: null,
    later_at: '2026-12-03T10:02:00Z',
    native_days_14: 3,
  });
  assert.equal(full.length, 4);
  assert.match(full[0], /affichée 2 fois/);
  assert.match(full[1], /Installer/);
  assert.match(full[3], /: 3./);
});

test('#1192 a day before the measurement is unknown, never zero', () => {
  assert.deepEqual(playCampaignModel(null), { available: false });
  const model = playCampaignModel({
    measured_since: '2026-12-04',
    external_accounts: 4,
    external_three_days: 1,
    invitation: {
      invited: 2,
      shown: 1,
      install_clicked: 1,
      open_clicked: 0,
      later: 1,
      native_seen: 0,
    },
    daily: [
      { day: '2026-12-03', covered: false, external: null, internal: null },
      { day: '2026-12-04', covered: true, external: 4, internal: 2 },
    ],
  });
  assert.equal(model.available, true);
  assert.deepEqual(model.days[0], {
    day: '2026-12-03',
    covered: false,
    external: null,
    internal: null,
  });
  assert.deepEqual(model.days[1], { day: '2026-12-04', covered: true, external: 4, internal: 2 });
  assert.deepEqual(model.invitation, {
    invited: 2,
    shown: 1,
    install: 1,
    open: 0,
    later: 1,
    native: 0,
  });
  assert.equal(model.accounts, 4);
  assert.equal(model.threeDays, 1);
});

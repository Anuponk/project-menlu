// #1349 · The « Rappel du Défi du jour » after a reconnection, and the V2 Notifications
// screen (one account switch, this phone's state as technical information). #1035: the
// friends' notifications live in the same screen. Everything here runs on fakes: a server
// that follows the SQL contract of lumen_daily_push_v1, a browser with one push
// subscription per registration, and the reminder worker's local switch.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import {
  createDailyPushClient,
  setupDailyPushSettings,
  reminderModel,
} from '../src/ui/daily-push.js';
import {
  createSocialPushClient,
  setupSocialPushSettings,
  SOCIAL_PUSH_CATEGORIES,
} from '../src/ui/social-push.js';
import { setupNotificationSettings } from '../src/ui/notification-settings.js';
import { seasonalMessageKey } from '../src/campaign/seasonal-events.js';

const ACCOUNT = 'account-a';
const OTHER = 'account-b';
const VAPID = Buffer.alloc(65, 4).toString('base64url');
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
// #1381: short limits for the browser steps, and a browser call that never answers.
// 400 ms, not less: on Windows a setTimeout(0) tick can take ~15 ms, so a dozen settle()
// turns must stay well inside the limit before the screen is checked « in progress ».
const QUICK = { permission: 400, worker: 400, subscription: 400, subscribe: 400, request: 400 };
const never = () => new Promise(() => {});
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const settle = async (turns = 6) => {
  for (let i = 0; i < turns; i++) await tick();
};

// The account's accord and its devices, as lumen_commands.daily_push_v1 keeps them: `enable`
// on an existing accord changes neither its date nor the revision; `disable` keeps the device
// rows; `unlink` removes one device; a stale revision is refused.
function fakeServer({ available = true, preview = false } = {}) {
  const accounts = new Map();
  const calls = [];
  let clock = 1000;
  let offline = false;
  const account = (id) => {
    if (!accounts.has(id)) accounts.set(id, { consentedAt: null, revision: 0, devices: new Map() });
    return accounts.get(id);
  };
  const answer = (id, deviceId) => {
    const a = account(id);
    return {
      version: 1,
      available,
      preview,
      dailyEnabled: a.consentedAt !== null,
      revision: a.revision,
      reminderHour: 18,
      vapidPublicKey: available ? VAPID : null,
      deviceRegistered: !!deviceId && a.devices.has(deviceId),
    };
  };
  const api = {
    failEnable: false,
    calls,
    account,
    setOffline: (value) => {
      offline = value;
    },
    // The provider answered 404/410 for this endpoint: the dispatcher drops the device row.
    expire(endpoint) {
      for (const a of accounts.values())
        for (const [id, device] of a.devices)
          if (device.endpoint === endpoint) a.devices.delete(id);
    },
    rpc: (session) => async (name, args) => {
      calls.push({ name, ...args });
      if (offline) return { error: { message: 'Failed to fetch' } };
      if (name !== 'lumen_daily_push_v1') return { data: { status: 'sent' } };
      if (!session.user || session.user !== args.p_expected_user_id)
        return { error: { code: '42501', message: 'push_account_required' } };
      const a = account(session.user);
      const action = args.p_action;
      if (action !== 'read') {
        if (action !== 'unlink' && a.revision !== args.p_expected_revision)
          return { error: { code: '40001', message: 'push_stale_revision' } };
        if (action === 'enable') {
          if (!available) return { error: { code: '42501', message: 'push_disabled' } };
          if (args.p_confirm_daily !== true)
            return { error: { code: '22023', message: 'push_consent_required' } };
          if (api.failEnable) return { error: { message: 'push_unavailable' } };
          a.devices.set(args.p_device_id, { endpoint: args.p_subscription.endpoint });
          if (a.consentedAt === null) {
            a.consentedAt = clock++;
            a.revision++;
          }
        } else if (action === 'refresh') {
          if (a.consentedAt === null || !a.devices.has(args.p_device_id))
            return { error: { code: '22023', message: 'push_device_unavailable' } };
        } else if (action === 'unlink') {
          a.devices.delete(args.p_device_id);
          a.revision++;
        } else if (action === 'disable') {
          a.consentedAt = null;
          a.revision++;
        }
      }
      return { data: answer(session.user, args.p_device_id) };
    },
  };
  return api;
}

// One phone: its storage, its notification permission, the reminder worker's registration
// with at most one push subscription, and the worker's local switch.
function fakePhone(server, { permission = 'granted', name = 'phone', limits, hang = null } = {}) {
  const data = new Map();
  const session = { user: ACCOUNT };
  const scope = 'https://lumen.example/src/ui/notifications/';
  const phone = {
    session,
    prompts: 0,
    permission,
    grantOnPrompt: null,
    subscription: null,
    localDelivery: false,
    endpoints: 0,
    qa: false,
    hang,
  };
  let registered = false;
  const registration = {
    scope,
    active: {
      state: 'activated',
      postMessage(message, [port]) {
        phone.localDelivery = message.enabled;
        port.postMessage(true);
        port.close();
      },
    },
    update: async () => {},
    pushManager: {
      getSubscription: async () => phone.subscription,
      subscribe: async (options) => {
        if (phone.hang === 'subscribe') return never();
        assert.equal(phone.permission, 'granted', 'a subscription needs the permission');
        const endpoint = `https://fcm.googleapis.com/fcm/send/${name}-${++phone.endpoints}`;
        const subscription = {
          endpoint,
          options,
          toJSON: () => ({ endpoint, keys: { p256dh: 'p', auth: 'a' } }),
          unsubscribe: async () => {
            if (phone.subscription === subscription) phone.subscription = null;
            return true;
          },
        };
        phone.subscription = subscription;
        return subscription;
      },
    },
  };
  const win = {
    navigator: {
      serviceWorker: {
        getRegistration: async () => (registered ? registration : undefined),
        register: async () => {
          registered = true;
          return registration;
        },
      },
    },
    PushManager: {},
    Notification: {
      get permission() {
        return phone.permission;
      },
      requestPermission: async () => {
        phone.prompts++;
        if (phone.hang === 'permission') return never();
        if (phone.grantOnPrompt) phone.permission = phone.grantOnPrompt;
        return phone.permission;
      },
    },
    crypto: { randomUUID: () => `00000000-0000-4000-8000-${name.padEnd(12, '0').slice(0, 12)}` },
    location: { origin: 'https://lumen.example' },
    atob,
    MessageChannel,
    setTimeout,
    clearTimeout,
  };
  phone.storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  };
  // As game-screen.js wires it: a QA session (« Tester comme nouveau joueur ») acts for nobody.
  phone.client = createDailyPushClient({
    win,
    storage: phone.storage,
    getOwner: () => (phone.qa ? null : session.user),
    locale: () => 'fr',
    timeZone: () => 'Europe/Paris',
    rpc: server.rpc(session),
    ...(limits ? { limits } : {}),
  });
  const elements = new Map();
  phone.el = (id) => {
    if (!elements.has(id)) elements.set(id, { hidden: id === 'dailyPushOffer' });
    return elements.get(id);
  };
  phone.settings = setupDailyPushSettings({
    client: phone.client,
    t: (key) => key,
    storage: phone.storage,
    document: { getElementById: phone.el },
  });
  // What the 18:00 job can reach: the server's endpoint for this account is the one this
  // browser still holds, and the worker would show the message.
  phone.receives = (owner = ACCOUNT) =>
    !!phone.subscription &&
    phone.localDelivery &&
    [...server.account(owner).devices.values()].some(
      (device) => device.endpoint === phone.subscription.endpoint,
    );
  phone.deviceId = () => JSON.parse(data.get('lumenDailyPushDeviceV1') ?? 'null')?.id ?? null;
  return phone;
}

async function enrolled(options) {
  const server = fakeServer(options);
  const phone = fakePhone(server);
  assert.equal(await phone.client.enable(await phone.client.read()), true);
  assert.equal(phone.receives(), true, 'the enrolled phone can be reached');
  return { server, phone };
}
const actions = (server) => server.calls.map((call) => call.p_action);

// ---------------------------------------------------------------- #1349 regression

test('#1349 a session that is not known (QA session, start without network) keeps the phone enrolled', async () => {
  const { server, phone } = await enrolled();
  const endpoint = phone.subscription.endpoint;
  const before = server.calls.length;
  // game-screen.js forwards every « account » event; in a QA session, or while the stored
  // session could not be refreshed at start-up, the page acts for no account.
  phone.qa = true;
  phone.settings.ownerChanged();
  await settle();
  phone.qa = false;
  phone.settings.ownerChanged();
  await settle();
  assert.equal(phone.subscription?.endpoint, endpoint, 'the push subscription is untouched');
  assert.equal(phone.receives(), true, 'the 18:00 reminder still reaches this phone');
  assert.deepEqual(
    actions(server)
      .slice(before)
      .filter((action) => action !== 'read'),
    [],
    'nothing is written for an unknown session',
  );
});

test('#1349 after a sign-out and the same account back, the phone is recognised again and nothing is offered', async () => {
  const { server, phone } = await enrolled();
  const device = phone.deviceId();
  const accord = { ...server.account(ACCOUNT), devices: undefined };
  // The session ended (sign-out, or a refresh token the server no longer accepts).
  phone.session.user = null;
  phone.settings.ownerChanged({ signedOut: true });
  await settle();
  assert.equal(phone.receives(), false, 'a signed-out phone receives nothing');
  // The same account signs in again on the same phone.
  phone.session.user = ACCOUNT;
  phone.settings.ownerChanged();
  await settle();
  // First visit of the day: the morning recap asks whether to show the invitation band.
  const offered = await phone.settings.morningOffer({ append() {} });
  assert.equal(offered, false, 'no invitation: the reminder is on and this phone is ready');
  assert.equal(phone.receives(), true, 'the reminder reaches this phone again');
  assert.equal(phone.deviceId(), device, 'same device, not a second registration');
  assert.equal(server.account(ACCOUNT).devices.size, 1);
  assert.equal(phone.prompts, 1, 'the permission is not requested again');
  assert.deepEqual(
    { ...server.account(ACCOUNT), devices: undefined },
    accord,
    'the accord keeps its date and its revision',
  );
});

test('#1349 a registration dropped by the server (expired endpoint) is repaired at the next read, without invitation', async () => {
  const { server, phone } = await enrolled();
  const dead = phone.subscription.endpoint;
  server.expire(dead);
  assert.equal((await phone.client.read()).deviceRegistered, false);
  phone.settings.accountOpened();
  await settle();
  assert.equal(phone.receives(), true);
  assert.notEqual(phone.subscription.endpoint, dead, 'a dropped endpoint is not sent again');
  assert.equal(await phone.settings.morningOffer({ append() {} }), false);
  assert.equal(phone.el('dailyPushStatus').textContent, 'daily.pushOn');
  assert.equal(phone.prompts, 1);
});

test('#1349 another account on the phone still stops it; the first account back is repaired, a removed phone never is', async () => {
  const { server, phone } = await enrolled();
  phone.session.user = OTHER;
  phone.settings.ownerChanged();
  await settle(12);
  assert.equal(phone.receives(), false, 'account B never receives the reminder of account A');
  assert.equal(phone.subscription, null);
  assert.equal(server.account(OTHER).devices.size, 0, 'and is not enrolled by itself');
  phone.session.user = ACCOUNT;
  phone.settings.ownerChanged();
  await settle(12);
  assert.equal(phone.receives(), true, 'account A is back on its own phone');
  // « Ne plus recevoir sur ce téléphone »: the player's own removal is final until a tap.
  await phone.client.unlinkDevice(await phone.client.read());
  assert.notEqual(server.account(ACCOUNT).consentedAt, null, 'the account stays on');
  phone.session.user = null;
  phone.settings.ownerChanged({ signedOut: true });
  await settle(12);
  phone.session.user = ACCOUNT;
  phone.settings.ownerChanged();
  await settle(12);
  await phone.client.refreshDevice();
  phone.settings.accountOpened();
  await settle(12);
  assert.equal(server.account(ACCOUNT).devices.size, 0, 'a removed phone is not re-enrolled');
  assert.equal(phone.subscription, null);
  assert.equal(phone.prompts, 1);
});

test('#1349 a repair never asks the permission, never recreates an accord and never touches another device', async () => {
  const { server, phone } = await enrolled();
  // A second device of the same account, enrolled the same way.
  const tablet = fakePhone(server, { name: 'tablet' });
  assert.equal(await tablet.client.enable(await tablet.client.read()), true);
  const tabletRow = { ...server.account(ACCOUNT).devices.get(tablet.deviceId()) };
  server.expire(phone.subscription.endpoint);
  // Notifications no longer allowed on this phone: nothing is repaired, nothing is asked.
  phone.permission = 'default';
  phone.settings.accountOpened();
  await settle(12);
  assert.equal(phone.prompts, 1, 'only the first enrolment asked');
  assert.equal(server.account(ACCOUNT).devices.has(phone.deviceId()), false);
  // Allowed again: repaired, the tablet's row exactly as it was.
  phone.permission = 'granted';
  await phone.settings.retry();
  assert.equal(phone.receives(), true);
  assert.equal(phone.prompts, 1);
  assert.deepEqual(server.account(ACCOUNT).devices.get(tablet.deviceId()), tabletRow);
  assert.equal(tablet.receives(), true, 'the other device still receives');
  // The reminder is cut from the tablet while this phone holds an older answer.
  const stale = await phone.client.read();
  await tablet.client.disable(await tablet.client.read());
  await assert.rejects(phone.client.restoreDevice({ ...stale, deviceRegistered: false }));
  assert.equal(
    server.account(ACCOUNT).consentedAt,
    null,
    'a cut reminder is never switched back on',
  );
  assert.equal(await phone.client.restoreDevice(await phone.client.read()), false);
  // Removing this phone leaves the tablet's row alone as well.
  assert.equal(await tablet.client.enable(await tablet.client.read()), true);
  assert.equal(await phone.client.enable(await phone.client.read()), true);
  await phone.client.unlinkDevice(await phone.client.read());
  assert.deepEqual([...server.account(ACCOUNT).devices.keys()], [tablet.deviceId()]);
  assert.equal(tablet.receives(), true);
});

test('#1349 the repair at sign-in costs local checks only, then one read and one registration', async () => {
  const { server, phone } = await enrolled();
  const before = server.calls.length;
  await phone.client.refreshDevice();
  assert.equal(server.calls.length, before, 'a healthy phone makes no call');
  phone.session.user = null;
  await phone.client.ownerChanged({ signedOut: true });
  phone.session.user = ACCOUNT;
  await phone.client.refreshDevice();
  await phone.client.refreshDevice();
  assert.deepEqual(actions(server).slice(before), ['read', 'enable'], 'one read, one registration');
  assert.equal(phone.receives(), true);
  // The reminder was cut from this phone: the next visits read nothing.
  await phone.client.disable(await phone.client.read());
  const quiet = server.calls.length;
  await phone.client.refreshDevice();
  assert.equal(server.calls.length, quiet);
  assert.equal(phone.receives(), false);
});

test('#1349 a repair that cannot be done is not retried at every return, and never invents a state', async () => {
  const { server, phone } = await enrolled();
  phone.session.user = null;
  await phone.client.ownerChanged({ signedOut: true });
  phone.session.user = ACCOUNT;
  server.setOffline(true);
  const before = server.calls.length;
  await phone.client.refreshDevice().catch(() => {});
  await phone.client.refreshDevice().catch(() => {});
  await phone.client.refreshDevice().catch(() => {});
  assert.deepEqual(actions(server).slice(before), ['read'], 'one attempt per hour, not per return');
  // The Notifications screen then shows the manual repair, not « ready ».
  server.setOffline(false);
  server.failEnable = true;
  await phone.settings.retry();
  assert.deepEqual(
    { account: phone.settings.model().account, phone: phone.settings.model().phone },
    { account: 'on', phone: 'repair' },
  );
  assert.equal(phone.prompts, 1);
  // « Réparer l'inscription »: the player's tap, still without any permission request.
  server.failEnable = false;
  await phone.settings.enrolPhone();
  assert.equal(phone.settings.model().phone, 'ready');
  assert.equal(phone.receives(), true);
  assert.equal(phone.prompts, 1);
});

// ---------------------------------------------------------------- V2 screen model

const base = { owner: ACCOUNT, phase: 'ready', permission: 'granted' };
const on = { available: true, dailyEnabled: true, deviceRegistered: true };

test('#1349 one account choice, and the phone state as technical information', () => {
  const model = (over) => reminderModel({ ...base, ...over });
  assert.deepEqual(model({ state: on }), { account: 'on', phone: 'ready' });
  assert.deepEqual(model({ state: on, permission: 'default' }), { account: 'on', phone: 'allow' });
  assert.deepEqual(model({ state: on, permission: 'denied', blocked: true }), {
    account: 'on',
    phone: 'blocked',
  });
  assert.deepEqual(model({ state: { ...on, deviceRegistered: false } }), {
    account: 'on',
    phone: 'missing',
  });
  assert.deepEqual(model({ state: { ...on, deviceRegistered: false }, enrolled: true }), {
    account: 'on',
    phone: 'repair',
  });
  assert.deepEqual(model({ state: on, lost: true, enrolled: true }), {
    account: 'on',
    phone: 'repair',
  });
  assert.deepEqual(model({ state: on, permission: 'unsupported' }), {
    account: 'on',
    phone: 'unsupported',
  });
  // Off: nothing about the phone unless it cannot receive at all.
  const off = { available: true, dailyEnabled: false, deviceRegistered: false };
  assert.deepEqual(model({ state: off }), { account: 'off', phone: 'none' });
  assert.deepEqual(model({ state: off, permission: 'default' }), { account: 'off', phone: 'none' });
  assert.deepEqual(model({ state: off, permission: 'denied', blocked: true }), {
    account: 'off',
    phone: 'blocked',
  });
  // Not known yet, or not readable: neither « on » nor « off ».
  assert.deepEqual(model({ state: null, phase: 'idle' }), { account: 'loading', phone: 'none' });
  assert.deepEqual(model({ state: null, phase: 'loading' }), { account: 'loading', phone: 'none' });
  assert.deepEqual(model({ state: null, phase: 'failed' }), { account: 'failed', phone: 'none' });
  assert.deepEqual(model({ state: on, owner: null }), { account: 'guest', phone: 'none' });
  assert.deepEqual(model({ state: { ...off, available: false } }), {
    account: 'closed',
    phone: 'none',
  });
  // An accord kept while the service is closed: shown, never offered for enrolment.
  assert.deepEqual(model({ state: { ...on, available: false, deviceRegistered: false } }), {
    account: 'on',
    phone: 'none',
  });
});

// A document whose elements exist on demand, with what the controllers and the screen use.
function fakeDocument() {
  const elements = new Map();
  const element = (id) => {
    if (!elements.has(id)) {
      const attributes = new Map();
      const classes = new Set();
      elements.set(id, {
        id,
        hidden: id !== 'mobileAuthPopover',
        textContent: '',
        disabled: false,
        dataset: {},
        listeners: {},
        focused: 0,
        setAttribute: (name, value) => attributes.set(name, String(value)),
        getAttribute: (name) => attributes.get(name) ?? null,
        classList: {
          add: (name) => classes.add(name),
          remove: (name) => classes.delete(name),
          contains: (name) => classes.has(name),
        },
        addEventListener(type, listener) {
          this.listeners[type] = listener;
        },
        focus() {
          this.focused++;
        },
      });
    }
    return elements.get(id);
  };
  return { getElementById: element };
}

// The real controller on a fake phone, and the real screen module on top of it.
function screenFor(
  phone,
  { season = () => null, context = 'android-browser', bridge = false } = {},
) {
  const document = fakeDocument();
  const el = document.getElementById;
  const daily = setupDailyPushSettings({
    client: phone.client,
    t: (key, params) => key + (params?.code ? ':' + params.code : ''),
    storage: phone.storage,
    context: () => context,
    canOpenSettings: () => bridge,
    document,
  });
  const screen = setupNotificationSettings({
    document,
    t: (key, params) => key + (params?.name ? ':' + params.name : ''),
    daily,
    season,
  });
  const shown = (id) => !el(id).hidden;
  const inPhone = () => shown('notifDaily') && shown('notifPhone');
  const read = () => ({
    row: shown('mySpaceNotifications'),
    load: shown('notifLoad') ? el('notifLoad').textContent : null,
    retry: shown('notifRetry'),
    switch: shown('notifDaily') ? el('notifDailySwitch').getAttribute('aria-checked') : null,
    phone: inPhone() ? el('notifPhone').dataset.state : null,
    status: inPhone() ? el('notifPhoneStatus').textContent : null,
    action: inPhone() && shown('notifPhoneAction') ? el('notifPhoneAction').textContent : null,
  });
  return { document, el, daily, screen, read };
}
const unknown = { row: true, retry: false, switch: null, phone: null, status: null, action: null };

test('#1349 the screen, state by state: on and ready, permission missing, blocked, not enrolled, off', async () => {
  // Account on + phone ready.
  let { server, phone } = await enrolled();
  let ui = screenFor(phone);
  ui.screen.open();
  await settle(12);
  assert.deepEqual(ui.read(), {
    row: true,
    load: null,
    retry: false,
    switch: 'true',
    phone: 'ready',
    status: 'notif.phoneReady',
    action: null,
  });
  assert.equal(ui.el('notificationSettings').hidden, false);
  assert.equal(ui.el('mobileAuthPopover').classList.contains('my-space-sub'), true);
  assert.equal(ui.el('notificationSettingsTitle').focused, 1, 'focus moves to the screen');
  assert.equal(ui.el('notifDailyCopy').textContent, 'notif.dailyCopy');
  assert.equal(ui.el('notifPhoneRemove').hidden, false);
  assert.equal(ui.el('notifPhoneTest').hidden, true, 'the test stays a private rehearsal tool');
  // Back: the list of Mon espace again, focus on the row.
  ui.el('notificationSettingsBack').onclick();
  assert.equal(ui.el('notificationSettings').hidden, true);
  assert.equal(ui.el('mobileAuthPopover').classList.contains('my-space-sub'), false);
  assert.equal(ui.el('mySpaceNotifications').focused, 1);

  // Account on (accord given on another device) + permission never asked on this phone.
  server = fakeServer();
  const elsewhere = fakePhone(server, { name: 'tablet' });
  assert.equal(await elsewhere.client.enable(await elsewhere.client.read()), true);
  phone = fakePhone(server, { permission: 'default' });
  ui = screenFor(phone);
  ui.screen.open();
  await settle(12);
  assert.deepEqual(
    [ui.read().switch, ui.read().phone, ui.read().status, ui.read().action],
    ['true', 'allow', 'notif.phoneAllow', 'daily.pushOpenSettings'],
  );
  assert.equal(phone.prompts, 0, 'opening the screen asks nothing');
  assert.equal(ui.el('notifPhoneRemove').hidden, true);
  // The tap authorises this phone; the accord and the tablet are untouched.
  const accord = server.account(ACCOUNT).consentedAt;
  phone.grantOnPrompt = 'granted';
  await ui.el('notifPhoneAction').onclick();
  await settle(12);
  assert.deepEqual([ui.read().switch, ui.read().phone], ['true', 'ready']);
  assert.deepEqual(
    [phone.prompts, server.account(ACCOUNT).consentedAt, server.account(ACCOUNT).devices.size],
    [1, accord, 2],
  );
  assert.equal(elsewhere.receives(), true);
  // « Ne plus recevoir sur ce téléphone »: this phone only; the account and the tablet stay.
  await ui.el('notifPhoneRemove').onclick();
  await settle(12);
  assert.deepEqual([ui.read().switch, ui.read().phone], ['true', 'missing']);
  assert.deepEqual([...server.account(ACCOUNT).devices.keys()], [elsewhere.deviceId()]);
  assert.equal(server.account(ACCOUNT).consentedAt, accord);
  assert.equal(elsewhere.receives(), true);

  // Account on + notifications blocked on this phone: guided help and re-check.
  phone = fakePhone(server, { permission: 'denied', name: 'blocked' });
  ui = screenFor(phone);
  ui.screen.open();
  await settle(12);
  assert.deepEqual(
    [ui.read().switch, ui.read().phone, ui.read().status, ui.read().action],
    ['true', 'blocked', 'notif.phoneBlocked', null],
  );
  assert.deepEqual(
    [
      ui.el('notifPhoneHowTo').hidden,
      ui.el('notifPhoneHelp').hidden,
      ui.el('notifPhoneRecheck').hidden,
    ],
    [false, true, false],
  );
  ui.el('notifPhoneHowTo').onclick();
  assert.equal(ui.el('notifPhoneHelp').hidden, false);
  assert.equal(ui.el('notifPhoneHelp').textContent, 'daily.pushHelpAndroidBrowser');
  assert.equal(phone.prompts, 0);
  assert.equal(server.account(ACCOUNT).consentedAt, accord, 'the account choice is untouched');

  // Account on + allowed + never enrolled here: « Recevoir sur ce téléphone », on a tap only.
  phone = fakePhone(server, { name: 'second' });
  ui = screenFor(phone);
  ui.screen.open();
  await settle(12);
  assert.deepEqual(
    [ui.read().switch, ui.read().phone, ui.read().status, ui.read().action],
    ['true', 'missing', 'notif.phoneMissing', 'notif.phoneEnrol'],
  );
  assert.equal(server.account(ACCOUNT).devices.size, 1, 'never enrolled by itself');

  // Account off: the switch is off and nothing is said about the phone.
  server = fakeServer();
  phone = fakePhone(server, { permission: 'default' });
  ui = screenFor(phone);
  ui.screen.open();
  await settle(12);
  assert.deepEqual(ui.read(), { ...unknown, load: null, switch: 'false' });
  assert.equal(ui.el('notifDailySwitch').disabled, false);
  // The switch is the account's choice: on asks this phone once, off cuts the account.
  phone.grantOnPrompt = 'granted';
  await ui.el('notifDailySwitch').onclick();
  await settle(12);
  assert.deepEqual([ui.read().switch, ui.read().phone, phone.prompts], ['true', 'ready', 1]);
  assert.equal(phone.receives(), true);
  await ui.el('notifDailySwitch').onclick();
  await settle(12);
  assert.deepEqual([ui.read().switch, ui.read().phone], ['false', null]);
  assert.equal(server.account(ACCOUNT).consentedAt, null);
  assert.equal(phone.receives(), false);
});

test('#1034 blocked: one short sentence and one button; the restart only once Android said « on »', async () => {
  for (const [context, android, status, action] of [
    ['android-app', null, 'notif.phoneBlocked', 'daily.pushOpenSettings'],
    ['android-app', 'off', 'notif.phoneBlocked', 'daily.pushOpenSettings'],
    ['android-app', 'on', 'daily.pushRestartPhone', 'notif.retry'],
    ['android-browser', null, 'notif.phoneBlocked', null],
  ]) {
    // This phone was enrolled, then blocked (reinstallation, Android switch).
    const { phone } = await enrolled();
    phone.permission = 'denied';
    const asked = phone.prompts;
    const ui = screenFor(phone, { context, bridge: context === 'android-app' });
    ui.screen.open();
    await settle(12);
    if (android) {
      ui.daily.returnFromSettings(android);
      await settle(12);
    }
    const name = context + ' ' + android;
    assert.deepEqual(
      [ui.read().phone, ui.read().status, ui.read().action],
      ['blocked', status, action],
      name,
    );
    assert.equal(ui.el('notifPhoneRemove').hidden, true, 'nothing to stop on a blocked phone');
    assert.notEqual(ui.el('notifDailyNotice').textContent, status, 'never written twice');
    assert.equal(phone.prompts, asked, 'opening the screen never asks the permission');
  }
});

test('#1544 « Réessayer » answered at once by Chrome: its site setting is named, not only the restart', async () => {
  const server = fakeServer();
  const phone = fakePhone(server, { limits: QUICK });
  assert.equal(await phone.client.enable(await phone.client.read()), true);
  // Reinstalled: Android allows Lumen, Chrome refuses from its own memory, at once.
  phone.permission = 'denied';
  const ui = screenFor(phone, { context: 'android-app', bridge: true });
  ui.screen.open();
  await settle(12);
  ui.daily.returnFromSettings('on');
  await settle(12);
  assert.deepEqual([ui.read().status, ui.read().action], ['daily.pushRestartPhone', 'notif.retry']);
  const asked = phone.prompts;
  await ui.el('notifPhoneAction').onclick();
  await settle(12);
  assert.equal(phone.prompts, asked + 1, 'the tap asked Chrome once');
  assert.deepEqual(
    [ui.read().phone, ui.read().status, ui.read().action],
    ['blocked', 'daily.pushChromeHeld', 'notif.retry'],
  );
  // Written once: the notice keeps only the technical line.
  assert.match(
    ui.el('notifDailyNotice').textContent,
    /^\(daily\.pushCode:android=on chrome=denied /,
  );
  // Allowed in Chrome's site settings: the next tap enrols this phone.
  phone.grantOnPrompt = 'granted';
  await ui.el('notifPhoneAction').onclick();
  await settle(12);
  assert.equal(ui.read().phone, 'ready');
  assert.equal(phone.receives(), true);
});

test('#1349 loading and network failure show neither a switch, nor an invitation, nor « off »', async () => {
  const { server, phone } = await enrolled();
  let ui = screenFor(phone);
  // Before the account's answer is known.
  ui.screen.open();
  assert.deepEqual(ui.read(), { ...unknown, load: 'notif.loading' });
  assert.equal(ui.el('dailyPushOffer').hidden, true);
  await settle(12);
  assert.equal(ui.read().switch, 'true');

  // The page is opened again without network: no answer, so no state and no invitation.
  server.setOffline(true);
  const calls = server.calls.length;
  ui = screenFor(phone);
  ui.screen.open();
  await settle(12);
  assert.deepEqual(ui.read(), { ...unknown, load: 'notif.failed', retry: true });
  assert.equal(await ui.daily.morningOffer({ append() {} }), false, 'no invitation offline');
  assert.equal(ui.el('dailyPushOffer').hidden, true);
  assert.deepEqual(
    actions(server)
      .slice(calls)
      .filter((action) => action !== 'read'),
    [],
    'a failed read writes nothing',
  );
  assert.equal(phone.receives(), true, 'and this phone keeps its registration');
  assert.equal(phone.prompts, 1);
  // « Réessayer » once the network is back.
  server.setOffline(false);
  ui.el('notifRetry').onclick();
  await settle(12);
  assert.deepEqual(
    [ui.read().load, ui.read().retry, ui.read().switch, ui.read().phone],
    [null, false, 'true', 'ready'],
  );
});

test('#1349 a guest has no row; the reminder keeps its name in and out of a seasonal event', async () => {
  const { phone } = await enrolled();
  let name = 'Défi de l’Avent';
  const ui = screenFor(phone, { season: () => name });
  ui.screen.open();
  await settle(12);
  assert.equal(ui.el('notifDailySeason').hidden, false);
  assert.equal(ui.el('notifDailySeason').textContent, 'notif.dailySeason:Défi de l’Avent');
  name = null;
  await ui.daily.retry();
  assert.equal(ui.el('notifDailySeason').hidden, true, 'no seasonal line outside the event');
  // The switch label is static: « Rappel du Défi du jour », never a seasonal key.
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /id="notifDailyLabel" data-game-text="notif\.daily">Rappel du Défi du jour</);
  for (const key of ['notif.daily', 'notif.dailyCopy', 'notif.phoneAllow', 'daily.pushOfferTitle'])
    assert.equal(seasonalMessageKey(key), false, key + ' keeps the name of the setting');
  // Signed out: the row disappears and the screen closes.
  phone.session.user = null;
  ui.daily.ownerChanged({ signedOut: true });
  await settle(12);
  assert.equal(ui.el('mySpaceNotifications').hidden, true);
  assert.equal(ui.el('notificationSettings').hidden, true);
  assert.equal(ui.screen.isOpen(), false);
});

test('#1349 the invitation uses the words of the setting and never asks an active account to activate', async () => {
  // Reminder off: the usual invitation.
  let server = fakeServer();
  let phone = fakePhone(server, { permission: 'default' });
  assert.equal(await phone.settings.morningOffer({ append() {} }), true);
  assert.equal(phone.el('dailyPushOfferTitle').textContent, 'daily.pushOfferTitle');
  assert.equal(phone.el('dailyPushOfferEnable').textContent, 'daily.pushOfferEnable');
  assert.equal(phone.el('dailyPushOfferText').hidden, false);
  // Reminder on elsewhere, this phone not allowed yet: « Rappel activé. Autorise… ».
  server = fakeServer();
  const elsewhere = fakePhone(server, { name: 'tablet' });
  assert.equal(await elsewhere.client.enable(await elsewhere.client.read()), true);
  phone = fakePhone(server, { permission: 'default' });
  assert.equal(await phone.settings.morningOffer({ append() {} }), true);
  assert.equal(phone.el('dailyPushOfferTitle').textContent, 'notif.phoneAllow');
  assert.equal(phone.el('dailyPushOfferEnable').textContent, 'daily.pushOpenSettings');
  assert.equal(phone.el('dailyPushOfferText').hidden, true, 'no « activate the reminder »');
  // In French, with the real catalogue. A text that names the device is not left to the
  // page-wide translation of static labels, which knows no device (language change).
  const fr = (await import('../src/ui/locales/fr/daily.js')).default;
  const document = fakeDocument();
  const french = setupDailyPushSettings({
    client: phone.client,
    t: (key, params = {}) => fr[key].replace(/\{(\w+)\}/g, (_, name) => params[name] ?? ''),
    storage: phone.storage,
    context: () => 'android-browser',
    document,
  });
  assert.equal(await french.morningOffer({ append() {} }), true);
  const title = document.getElementById('dailyPushOfferTitle');
  assert.equal(title.textContent, 'Rappel activé. Autorise les notifications sur ce téléphone.');
  assert.equal(title.dataset.gameText, undefined);
  const button = document.getElementById('dailyPushOfferEnable');
  assert.equal(button.textContent, 'Autoriser les notifications');
  assert.equal(button.dataset.gameText, 'daily.pushOpenSettings');
  // Reminder on and this phone ready: no invitation at all.
  const ready = await enrolled();
  assert.equal(await ready.phone.settings.morningOffer({ append() {} }), false);
  // The catalogues: one name for the reminder in the invitation and in the setting.
  assert.equal(fr['notif.daily'], 'Rappel du Défi du jour');
  assert.match(fr['daily.pushOfferTitle'], /Défi du jour/);
  assert.match(fr['daily.pushOfferText'], /^Active le rappel/);
  assert.match(fr['daily.pushOn'], /^Rappel du Défi du jour activé/);
  assert.match(fr['notif.phoneAllow'], /^Rappel activé\./);
  for (const locale of ['en', 'es']) {
    const catalogue = (await import(`../src/ui/locales/${locale}/daily.js`)).default;
    for (const key of Object.keys(fr).filter((item) => item.startsWith('notif.')))
      assert.equal(typeof catalogue[key], 'string', `${locale} ${key}`);
  }
});

// ---------------------------------------------------------------- #1035 in the same screen

function socialFixture({ available = true, categories = {}, limits, hang = null } = {}) {
  const store = { categories: { ...categories }, device: null, calls: [], hang };
  const data = new Map();
  let subscription = null;
  const registration = {
    scope: 'https://lumen.example/src/ui/social-notifications/',
    active: {
      state: 'activated',
      postMessage(message, [port]) {
        store.local = message.categories;
        port.postMessage(true);
        port.close();
      },
    },
    pushManager: {
      getSubscription: async () => subscription,
      subscribe: async () => {
        if (store.hang === 'subscribe') return never();
        subscription = {
          toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/social' }),
          unsubscribe: async () => {
            subscription = null;
            return true;
          },
        };
        return subscription;
      },
    },
  };
  const owner = { id: ACCOUNT };
  const client = createSocialPushClient({
    win: {
      navigator: {
        serviceWorker: {
          getRegistration: async () => registration,
          register: async () => registration,
        },
      },
      PushManager: {},
      Notification: {
        permission: 'granted',
        requestPermission: async () => (store.hang === 'permission' ? never() : 'granted'),
      },
      crypto: { randomUUID: () => '00000000-0000-4000-8000-000000001035' },
      location: { origin: 'https://lumen.example' },
      atob,
      MessageChannel,
      setTimeout,
      clearTimeout,
    },
    storage: {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => data.set(key, value),
    },
    getOwner: () => owner.id,
    locale: () => 'fr',
    timeZone: () => 'Europe/Paris',
    ...(limits ? { limits } : {}),
    rpc: async (name, args) => {
      store.calls.push(args.p_action + (args.p_category ? ':' + args.p_category : ''));
      if (args.p_action === 'enable') {
        store.categories[args.p_category] = true;
        store.device = args.p_device_id;
      }
      if (args.p_action === 'disable') delete store.categories[args.p_category];
      return {
        data: {
          version: 1,
          available,
          offered: available ? Object.keys(SOCIAL_PUSH_CATEGORIES) : [],
          categories: { ...store.categories },
          deviceRegistered: !!args.p_device_id && store.device === args.p_device_id,
          vapidPublicKey: available ? VAPID : null,
        },
      };
    },
  });
  return { store, client, owner, subscribed: () => !!subscription };
}

// Both controllers and the screen on one document, as game-screen.js wires them.
function friendsScreen(phone, friends) {
  const document = fakeDocument();
  const t = (key) => key;
  const daily = setupDailyPushSettings({
    client: phone.client,
    t,
    storage: phone.storage,
    document,
  });
  const social = setupSocialPushSettings({ client: friends.client, t, document });
  const screen = setupNotificationSettings({ document, t, daily, social });
  return { el: document.getElementById, screen };
}
const NAMES = Object.values(SOCIAL_PUSH_CATEGORIES);

test('#1035 a served account finds the friends notifications in the Notifications screen, one switch each', async () => {
  const { server, phone } = await enrolled();
  const friends = socialFixture();
  const { el, screen } = friendsScreen(phone, friends);
  assert.equal(el('notifFriends').hidden, true, 'nothing before the screen is opened');
  assert.deepEqual(friends.store.calls, [], 'and nothing is read before it');
  screen.open();
  await settle(12);
  assert.equal(el('notifFriends').hidden, false);
  assert.deepEqual(
    NAMES.map((name) => [
      el('notifSocial' + name).hidden,
      el('notifSocial' + name + 'Switch').getAttribute('aria-checked'),
      el('notifSocial' + name + 'Switch').disabled,
    ]),
    NAMES.map(() => [false, 'false', false]),
    'every category, all off, each with its own switch',
  );
  // One accord at a time; the reminder is not an accord for them and is not changed.
  const dailyCalls = server.calls.length;
  await el('notifSocialWeeklySwitch').onclick();
  await settle(12);
  assert.deepEqual(
    NAMES.map((name) => el('notifSocial' + name + 'Switch').getAttribute('aria-checked')),
    ['false', 'false', 'false', 'true', 'false'],
  );
  assert.deepEqual(friends.store.categories, { weekly_recap: true });
  assert.equal(
    server.calls.slice(dailyCalls).some((call) => call.p_action !== 'read'),
    false,
  );
  assert.equal(el('notifDailySwitch').getAttribute('aria-checked'), 'true');
  // Off again: that accord only.
  await el('notifSocialWeeklySwitch').onclick();
  await settle(12);
  assert.deepEqual(friends.store.categories, {});
  assert.equal(el('notifSocialWeeklySwitch').getAttribute('aria-checked'), 'false');
});

test('#1035 an account that is not served sees no friends block; an accord given before stays revocable', async () => {
  const { phone } = await enrolled();
  let view = friendsScreen(phone, socialFixture({ available: false }));
  view.screen.open();
  await settle(12);
  assert.equal(view.el('notifFriends').hidden, true, 'closed service, no accord: nothing shown');
  assert.equal(view.el('notifDailySwitch').getAttribute('aria-checked'), 'true');
  // Closed again after an accord: that category only, to end it.
  const kept = socialFixture({ available: false, categories: { friend_challenge: true } });
  view = friendsScreen(phone, kept);
  view.screen.open();
  await settle(12);
  assert.equal(view.el('notifFriends').hidden, false);
  assert.deepEqual(
    NAMES.map((name) => view.el('notifSocial' + name).hidden),
    [false, true, true, true, true],
  );
  assert.equal(view.el('notifSocialFriendSwitch').getAttribute('aria-checked'), 'true');
  assert.equal(view.el('notifSocialFriendSwitch').disabled, false);
  assert.equal(view.el('notifSocialFriendStatus').textContent, 'socialPush.friendOtherDevice');
  assert.equal(view.el('notifSocialFriendEnrol').hidden, true, 'no enrolment while closed');
  await view.el('notifSocialFriendSwitch').onclick();
  await settle(12);
  assert.deepEqual(kept.store.categories, {});
  assert.equal(view.el('notifFriends').hidden, true);
});

test('#1035 the friends registration also survives a session that is not known, and stops at a sign-out', async () => {
  const friends = socialFixture();
  assert.equal(await friends.client.enable(await friends.client.read(), 'friend_challenge'), true);
  assert.equal(friends.subscribed(), true);
  friends.owner.id = null;
  await friends.client.ownerChanged();
  assert.equal(friends.subscribed(), true, 'a QA session or an unrestored one changes nothing');
  await friends.client.ownerChanged({ signedOut: true });
  assert.equal(friends.subscribed(), false, 'a sign-out stops this device');
});

// ---------------------------------------------------------------- #1381 regression

test('#1381 a browser step that never answers ends the attempt with its own code; the next tap works', async () => {
  for (const hang of ['permission', 'subscribe']) {
    const server = fakeServer();
    const phone = fakePhone(server, { permission: 'default', limits: QUICK, hang });
    phone.grantOnPrompt = 'granted';
    const ui = screenFor(phone);
    ui.screen.open();
    await settle(12);
    ui.el('notifDailySwitch').onclick();
    await settle(4);
    assert.equal(ui.el('notifDailyNotice').textContent, 'daily.pushWorking', hang);
    assert.equal(ui.el('notifDailySwitch').disabled, true);
    await pause(QUICK[hang] * 2);
    await settle(12);
    // The Android app: Notification.requestPermission() went to the app, or Chrome's
    // subscription never came back. The screen leaves « in progress » with the step's name.
    const notice = ui.el('notifDailyNotice').textContent;
    assert.match(notice, /^daily\.pushError /, hang);
    assert.ok(notice.includes(`daily_push_${hang}_timeout`), `${hang}: ${notice}`);
    assert.equal(ui.el('notifDailySwitch').disabled, false, `${hang}: the switch answers again`);
    assert.equal(ui.read().switch, 'false');
    assert.equal(server.account(ACCOUNT).consentedAt, null, 'nothing was recorded');
    // The next tap is not queued behind the attempt that never answered.
    phone.hang = null;
    await ui.el('notifDailySwitch').onclick();
    await settle(12);
    assert.deepEqual([ui.read().switch, ui.read().phone], ['true', 'ready'], hang);
    assert.equal(phone.receives(), true);
  }
});

test('#1381 the friends switch also leaves « Un instant… » when a browser step never answers', async () => {
  for (const hang of ['permission', 'subscribe']) {
    const { phone } = await enrolled();
    const friends = socialFixture({ limits: QUICK, hang });
    const { el, screen } = friendsScreen(phone, friends);
    screen.open();
    await settle(12);
    el('notifSocialFriendSwitch').onclick();
    await settle(4);
    assert.equal(el('notifSocialFriendStatus').textContent, 'socialPush.working', hang);
    await pause(QUICK[hang] * 2);
    await settle(12);
    assert.equal(el('notifSocialFriendStatus').textContent, 'socialPush.error', hang);
    assert.equal(el('notifSocialFriendSwitch').disabled, false);
    assert.equal(el('notifSocialFriendSwitch').getAttribute('aria-checked'), 'false');
    assert.deepEqual(friends.store.categories, {});
    friends.store.hang = null;
    await el('notifSocialFriendSwitch').onclick();
    await settle(12);
    assert.equal(el('notifSocialFriendSwitch').getAttribute('aria-checked'), 'true', hang);
  }
});

test('#1381 every browser step of both enrolments has a limit', () => {
  for (const file of ['daily-push.js', 'social-push.js']) {
    const source = readFileSync(new URL('../src/ui/' + file, import.meta.url), 'utf8');
    for (const call of [
      'requestPermission()',
      'getSubscription()',
      'subscribe({',
      'unsubscribe()',
      'getRegistration(scope)',
      'register(WORKER_PATH',
    ])
      for (const line of source.split('\n').filter((text) => text.includes(call)))
        assert.match(line, /step\(|subscriptionOf|askPermission/, `${file}: ${line.trim()}`);
  }
});

test('#1349 Mon espace hosts the row and the screen; the V1 panels are not moved into Préférences', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const shell = readFileSync(new URL('../src/ui/v2-shell.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/ui/styles.css', import.meta.url), 'utf8');
  assert.equal(html.split('id="mySpaceNotifications"').length, 2, 'one row');
  assert.equal(html.split('id="notificationSettings"').length, 2, 'one screen');
  const popover = html.slice(html.indexOf('id="mobileAuthPopover"'), html.indexOf('id="levels"'));
  const screen = popover.slice(popover.indexOf('id="notificationSettings"'));
  assert.ok(
    popover.includes('id="mySpaceNotifications"') && screen.length > 0,
    'both in Mon espace',
  );
  assert.doesNotMatch(screen, /<details/, 'no folding panel in the screen');
  assert.equal(
    screen.split('role="switch"').length - 1,
    7,
    'the reminder, five push categories (#1548 added the companions), and podium',
  );
  // The bell (in the game) and the pushes (on the device) are two titled sections.
  const bell = screen.slice(screen.indexOf('id="notifBell"'), screen.indexOf('id="notifPush"'));
  const push = screen.slice(screen.indexOf('id="notifPush"'));
  assert.match(bell, /id="notifPodiumSwitch"/);
  assert.doesNotMatch(bell, /id="notif(Daily|Phone|Friends)"/);
  assert.match(push, /id="notifDaily"[\s\S]*id="notifPhone"[\s\S]*id="notifFriends"/);
  assert.match(bell, /data-game-text="notif\.bellTitle"/);
  assert.match(push, /data-game-text="notif\.pushTitle"/);
  assert.match(shell, /byId\('gameLocaleSetting'\),\s*byId\('mySpaceNotifications'\),\s*\]/);
  assert.doesNotMatch(shell, /byId\('dailyPushSettings'\)/);
  assert.ok(
    css.includes(
      'html[data-ux="v2"] #dailyPushSettings,html[data-ux="v2"] #socialPushSettings{display:none!important}',
    ),
    'the V1 panels are not shown in V2',
  );
  assert.ok(
    css.includes('.my-space.my-space-sub>:not(#notificationSettings){display:none!important}'),
  );
});

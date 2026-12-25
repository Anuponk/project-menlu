// #1402 · « Lumen, c'est plus sympa entre amis ! »: the threshold (second constellation,
// second session), once per installation, seven days away from the other spontaneous
// requests, the window, the shared destination and its wiring on the result screen.
import { gameScreenSource } from './game-screen-source.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import {
  FRIENDS_SHARE_KEY,
  FRIENDS_SHARE_MIN_CONSTELLATIONS,
  FRIENDS_SHARE_PACING_MS,
  FRIENDS_SHARE_SESSION_KEY,
  createFriendsShareMemory,
  createFriendsSharePrompt,
  friendsShareDue,
} from '../src/ui/friends-share.js';
import { createShareDialog, friendsPageFor } from '../src/ui/lumen-share.js';
import { createTranslator } from '../src/ui/i18n.js';

const DAY = 24 * 3600 * 1000;
const store = (map = new Map()) => ({
  map,
  getItem: (key) => map.get(key) ?? null,
  setItem: (key, value) => map.set(key, String(value)),
});
// One installation (localStorage) visited in successive sessions (one sessionStorage each).
function installation(start = 10 * DAY) {
  const clock = { now: start };
  const storage = store();
  let n = 0;
  const visit = () =>
    createFriendsShareMemory({ storage, session: store(), now: () => clock.now, random: () => 'v' + ++n });
  return { clock, storage, visit };
}

test('#1402 only from a second session, and once per installation', () => {
  const { clock, storage, visit } = installation();
  const first = visit();
  const due = (memory, constellations = 2, others = []) =>
    friendsShareDue({ memory, completedConstellations: constellations, others, now: clock.now });
  assert.equal(first.laterSession(), false, 'the first session of the installation');
  assert.equal(due(first), false);
  const second = visit();
  assert.equal(second.laterSession(), true);
  assert.equal(due(second), true);
  assert.equal(FRIENDS_SHARE_MIN_CONSTELLATIONS, 2);
  assert.equal(due(second, 1), false, 'one completed constellation is not enough');
  assert.equal(due(second, 3), true);
  assert.equal(second.shownThisSession(), false);
  assert.equal(second.mark(), true);
  assert.equal(second.shownThisSession(), true);
  assert.equal(due(second), false, 'never a second automatic display');
  const third = visit();
  assert.equal(third.shownThisSession(), false, 'another visit');
  clock.now += 400 * DAY;
  assert.equal(due(third, 9), false, 'still never, months later');
  const kept = JSON.parse(storage.getItem(FRIENDS_SHARE_KEY));
  assert.deepEqual(Object.keys(kept).sort(), ['firstSession', 'shownAt', 'shownSession', 'v']);
  assert.doesNotMatch(JSON.stringify(kept), /@|user|quest|name/i, 'nothing about the player');
});

test('#1402 seven days away from « Défier un ami » and the Google Play review card', () => {
  const { clock, visit } = installation();
  visit();
  const memory = visit();
  const due = (others) => friendsShareDue({ memory, completedConstellations: 2, others, now: clock.now });
  assert.equal(FRIENDS_SHARE_PACING_MS, 7 * DAY);
  assert.equal(due([null, null]), true, 'never asked before');
  assert.equal(due([clock.now - 2 * DAY, null]), false, 'a challenge invitation two days ago');
  assert.equal(due([null, clock.now - 6 * DAY]), false, 'a review card six days ago');
  assert.equal(due([clock.now - 7 * DAY, clock.now - 30 * DAY]), true, 'seven days later');
  assert.equal(due([clock.now + 3 * DAY]), true, 'a clock moved backwards never silences it for ever');
});

test('#1402 a damaged or unwritable record shows nothing', () => {
  const broken = new Map([[FRIENDS_SHARE_KEY, '{not json']]);
  const storage = store(broken);
  const memory = createFriendsShareMemory({ storage, session: store() });
  assert.equal(memory.shown(), true, 'unreadable: treated as already shown');
  assert.equal(friendsShareDue({ memory, completedConstellations: 5 }), false);
  assert.equal(memory.mark(), false);
  // Storage refusing writes: the first session is never recorded, so no later session either.
  const readOnly = { getItem: () => null, setItem: () => { throw Error('quota'); } };
  const a = createFriendsShareMemory({ storage: readOnly, session: store() });
  const b = createFriendsShareMemory({ storage: readOnly, session: store() });
  assert.equal(a.laterSession() || b.laterSession(), false);
  assert.equal(b.mark(), false);
  // No sessionStorage: no visit known, nothing shown.
  const noSession = createFriendsShareMemory({ storage: store(), session: { getItem() { throw Error('denied'); } } });
  assert.equal(noSession.laterSession(), false);
  assert.equal(noSession.mark(), false);
  assert.equal(FRIENDS_SHARE_SESSION_KEY, 'lumenFriendsShareSessionV1');
});

function prompt() {
  const listeners = new Map();
  const node = (id) => ({
    id,
    hidden: id === 'friendsShare',
    focused: 0,
    addEventListener(type, fn) {
      listeners.set(id + ':' + type, fn);
    },
    focus() {
      this.focused++;
    },
  });
  const nodes = Object.fromEntries(['friendsShare', 'friendsShareAccept', 'friendsShareDecline'].map((id) => [id, node(id)]));
  const fire = (id, type, event = {}) =>
    listeners.get(id + ':' + type)?.({ target: nodes[id], stopPropagation() {}, ...event });
  return { document: { getElementById: (id) => nodes[id] ?? null }, nodes, fire };
}

test('#1402 the window: « Partager Lumen » shares, « Pas maintenant » and every other way out decline', () => {
  const { document, nodes, fire } = prompt();
  const calls = [];
  const window = createFriendsSharePrompt({ document, onShare: () => calls.push('share'), onDecline: () => calls.push('decline') });
  assert.equal(window.show(), true);
  assert.equal(nodes.friendsShareAccept.focused, 1, 'focus on the main action');
  assert.equal(window.show(), false, 'never stacked on itself');
  fire('friendsShareAccept', 'click');
  assert.deepEqual(calls, ['share']);
  assert.equal(nodes.friendsShare.hidden, true);
  fire('friendsShareAccept', 'click');
  assert.deepEqual(calls, ['share'], 'nothing once closed');
  for (const leave of [
    () => fire('friendsShareDecline', 'click'),
    () => fire('friendsShare', 'keydown', { key: 'Escape' }),
    () => fire('friendsShare', 'click'),
  ]) {
    calls.length = 0;
    window.show();
    leave();
    assert.deepEqual(calls, ['decline']);
    assert.equal(nodes.friendsShare.hidden, true);
  }
  window.show();
  calls.length = 0;
  fire('friendsShare', 'click', { target: {} });
  assert.deepEqual(calls, [], 'a tap inside the card is not a tap outside');
  assert.equal(createFriendsSharePrompt({ document: { getElementById: () => null } }).show(), false);
});

test('#1402 the shared destination: the playable page in French, the discovery pages in EN/ES', async () => {
  assert.equal(friendsPageFor('fr'), 'https://lumen.nopuna.fr/jeu-de-logique/');
  assert.equal(friendsPageFor('fr-CA'), 'https://lumen.nopuna.fr/jeu-de-logique/');
  assert.equal(friendsPageFor('en-GB'), 'https://lumen.nopuna.fr/discover.html');
  assert.equal(friendsPageFor('es'), 'https://lumen.nopuna.fr/descubrir.html');
  assert.equal(friendsPageFor('de'), 'https://lumen.nopuna.fr/jeu-de-logique/', 'French stays the default');
  const nodes = {};
  const node = () => ({
    textContent: '', hidden: false, value: '', open: false, listeners: {},
    addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); },
    showModal() { this.open = true; }, close() { this.open = false; }, focus() {}, select() {},
  });
  const document = { getElementById: (id) => (nodes[id] ||= node()) };
  const origin = { getClientRects: () => [1], focus() {} };
  const shared = [];
  let lang = 'fr';
  const t = createTranslator({ locale: 'fr' }).t;
  const dialog = createShareDialog(document, { share: async (data) => { shared.push(data); } }, t, { locale: () => lang, loadImage: async () => null });
  await dialog.invite(origin, { page: friendsPageFor });
  assert.deepEqual(shared.at(-1), {
    title: 'Découvrir Lumen',
    text: '✨ J’ai découvert Lumen, un jeu de logique où tu rallumes les constellations. Tu veux essayer ?',
    url: 'https://lumen.nopuna.fr/jeu-de-logique/?utm_source=player_invite&utm_medium=referral',
  });
  lang = 'es';
  await dialog.invite(origin, { page: friendsPageFor });
  assert.equal(shared.at(-1).url, 'https://lumen.nopuna.fr/descubrir.html?utm_source=player_invite&utm_medium=referral');
  // The manual « Partager Lumen » keeps its discovery page.
  lang = 'fr';
  await dialog.invite(origin);
  assert.equal(shared.at(-1).url, 'https://lumen.nopuna.fr/decouvrir.html?utm_source=player_invite&utm_medium=referral');
  // No native sheet: the existing dialog offers « Copier le lien » with the plain page.
  const fallback = createShareDialog(document, {}, t, { locale: () => 'fr', loadImage: async () => null });
  await fallback.invite(origin, { page: friendsPageFor });
  assert.equal(nodes.lumenShareDialog.open, true);
  assert.equal(nodes.lumenShareCopy.textContent, 'Copier le lien');
  assert.equal(nodes.lumenShareSelection.value, 'https://lumen.nopuna.fr/jeu-de-logique/');
  // A cancelled sheet opens nothing else.
  nodes.lumenShareDialog.open = false;
  const abort = Object.assign(new Error('cancelled'), { name: 'AbortError' });
  const cancelled = createShareDialog(document, { share: async () => { throw abort; } }, t, { locale: () => 'fr', loadImage: async () => null });
  await cancelled.invite(origin, { page: friendsPageFor });
  assert.equal(nodes.lumenShareDialog.open, false);
});

test('#1402 wording in FR, EN and ES, and the markup of the page', async () => {
  const keys = ['friendsShare.title', 'friendsShare.copy', 'friendsShare.accept', 'friendsShare.decline'];
  const fr = (await import('../src/ui/locales/fr/play.js')).default;
  assert.deepEqual(keys.map((key) => fr[key]), [
    'Lumen, c’est plus sympa entre amis !',
    'Fais découvrir Lumen à un ami : il pourra commencer à jouer gratuitement, sans compte.',
    'Partager Lumen',
    'Pas maintenant',
  ]);
  for (const locale of ['en', 'es']) {
    const catalogue = (await import(`../src/ui/locales/${locale}/play.js`)).default;
    for (const key of keys) assert.equal(typeof catalogue[key], 'string', `${locale} ${key}`);
  }
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const markup = html.match(/<div id="friendsShare"[\s\S]*?<\/div><\/div><\/div>/)?.[0] ?? '';
  assert.match(markup, /role="dialog" aria-modal="true" aria-labelledby="friendsShareTitle"/);
  assert.match(markup, /\shidden\s/);
  for (const key of keys) assert.match(markup, new RegExp(`data-game-text="${key.replace('.', '\\.')}"`));
  const css = readFileSync(new URL('../src/ui/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.account-invite\.friends-share\{z-index:2150\}/, 'over the result screen and its celebration');
});

test('#1402 game wiring: noted at the victory, shown after the celebration, never with another request', () => {
  const source = gameScreenSource();
  // Both victory paths, right after the « Défier un ami » moment.
  assert.match(source, /noteChallengeInviteMoment\(q,committed\.newlyCompleted\);noteFriendsShare\(q\);/);
  assert.match(source, /noteChallengeInviteMoment\(celestialQuest,firstCompletion\);noteFriendsShare\(celestialQuest\);/);
  const note = source.slice(source.indexOf('function noteFriendsShare('), source.indexOf('function maybeShowFriendsShare('));
  assert.match(note, /if\(!quest\|\|socialChallenge\|\|learningReplayActive\(\)\)return;/);
  // QA sessions keep their own record, as « Défier un ami » does.
  assert.match(source, /createFriendsShareMemory\(\{storage:localStorage,session:sessionStorage,key:qaKey\(FRIENDS_SHARE_KEY\),sessionKey:qaKey\(FRIENDS_SHARE_SESSION_KEY\)\}\)/);
  const show = source.slice(source.indexOf('function maybeShowFriendsShare('), source.indexOf('function clearFriendsShare('));
  for (const guard of [
    '!celebrated',
    'host.hidden',
    'host.dataset.sync',
    'mastery-prelude-playing',
    'pending.attemptId',
    'pending.owner',
    'guestInviteMoment&&guestInviteEligible()&&invitePacing.due()',
    'challengeInvite.open()',
    'challengeInviteBlocked()',
    "getElementById('lumenShareDialog')?.open",
    'completedConstellations:completedConstellationCount()',
    'challengeInviteMemory.read().at',
    'storeReviewAskedAt(localStorage,qaKey(STORE_REVIEW_KEY))',
  ])
    assert.ok(show.includes(guard), guard);
  // Counted before it opens.
  assert.ok(show.indexOf('friendsShareMemory.mark()') < show.indexOf('friendsShare.show()'));
  // After the celebration, only when « Défier un ami » has nothing for this victory.
  assert.match(source, /if\(friendsSharePending&&!challengeInvitePending\)friendsShareTimer=setTimeout\(maybeShowFriendsShare,/);
  // The existing journey, inside the tap: French playable page, existing fallback.
  assert.match(source, /onShare:\(\)=>\{void trackInviteClick\(\);void lumenShare\.invite\(document\.getElementById\('skyRevealNext'\),\{page:friendsPageFor\}\)\}/);
  // Neither the challenge invitation, the review card nor the push offer follows it.
  assert.match(source, /challengeInviteBlocked\(\)\|\|friendsShareMemory\.shownThisSession\(\)\|\|!challengeInviteMemory\.due\(\)/);
  assert.match(source, /safe:\(\)=>!socialChallenge&&!learningReplayActive\(\)&&!friendsShareMemory\.shownThisSession\(\)&&!challengeInviteShown&&/);
  assert.match(source, /function maybeOfferPush\(\)\{if\(challengeInvite\.open\(\)\)return;if\(friendsShare\.open\(\)\|\|playRating\.open\(\)\)return;/);
  // Leaving the result, or a new grid, forgets it.
  assert.match(source, /function closeUnifiedSkyReveal\(\)\{\n clearWinStar\(\);clearChallengeInvite\(\);clearFriendsShare\(\);/);
  assert.match(source, /function init\(playReviewQuestId=null\)\{clearChallengeInvite\(\);clearFriendsShare\(\);/);
  // No account, no contacts, nothing sent by itself.
  assert.doesNotMatch(note + show, /openAccountFrom|contacts|navigator\.share/);
});

// #1380 · « Et si tu défiais un ami ? »: the two moments, the device memory (each moment
// once, never twice on a grid, one invitation every seven days), the dialog and its wiring
// on the result screen of a victory.
import { gameScreenSource } from './game-screen-source.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import {
  CHALLENGE_INVITE_KEY,
  CHALLENGE_INVITE_MOMENTS,
  CHALLENGE_INVITE_PACING_MS,
  challengeInviteMoment,
  createChallengeInvite,
  createChallengeInviteMemory,
} from '../src/ui/challenge-invite.js';

const DAY = 24 * 3600 * 1000;
function memoryAt(start = 1_000_000, storage = new Map()) {
  const clock = { now: start };
  const store = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  };
  const memory = createChallengeInviteMemory({ storage: store, now: () => clock.now });
  return { memory, clock, storage, store };
}

test('#1380 the first completed constellation is a moment, once', () => {
  const { memory } = memoryAt();
  const victory = { questId: 'q5', eligible: true, closesConstellation: true, completedConstellations: 1, memory };
  assert.equal(challengeInviteMoment(victory), 'first_constellation');
  // Not eligible to « Défier » (unsupported, cooldown, not qualifying): no invitation.
  assert.equal(challengeInviteMoment({ ...victory, eligible: false }), null);
  // A second constellation is not the first one.
  assert.equal(challengeInviteMoment({ ...victory, completedConstellations: 2 }), null);
  // A constellation that does not close, or a replay, is no moment.
  assert.equal(challengeInviteMoment({ ...victory, closesConstellation: false, completedConstellations: 1 }), null);
  memory.mark('first_constellation', 'q5');
  assert.equal(challengeInviteMoment({ ...victory, questId: 'q6' }), null, 'used once only');
});

test('#1380 the first mastery at the first attempt comes after a constellation, on another grid', () => {
  const { memory } = memoryAt();
  const mastery = { questId: 'q9', eligible: true, masteryFirstPlay: true, completedConstellations: 1, memory };
  assert.equal(challengeInviteMoment(mastery), 'first_mastery');
  // Before any complete constellation: nothing.
  assert.equal(challengeInviteMoment({ ...mastery, completedConstellations: 0 }), null);
  // The victory that closes the first constellation is that moment, not the mastery one.
  assert.equal(
    challengeInviteMoment({ ...mastery, closesConstellation: true, completedConstellations: 1 }),
    'first_constellation',
  );
  // A replay mastery, or no mastery: nothing.
  assert.equal(challengeInviteMoment({ ...mastery, masteryFirstPlay: false }), null);
  // The grid of the constellation invitation never gets a second one.
  memory.mark('first_constellation', 'q5');
  assert.equal(challengeInviteMoment({ ...mastery, questId: 'q5' }), null);
  assert.equal(challengeInviteMoment(mastery), 'first_mastery');
  memory.mark('first_mastery', 'q9');
  assert.equal(challengeInviteMoment({ ...mastery, questId: 'q10' }), null, 'used once only');
  assert.deepEqual(CHALLENGE_INVITE_MOMENTS, ['first_constellation', 'first_mastery']);
});

test('#1380 at most one invitation every seven days, kept on the device', () => {
  const { memory, clock, store, storage } = memoryAt();
  assert.equal(memory.due(), true);
  memory.mark('first_constellation', 'q5');
  assert.equal(memory.due(), false);
  clock.now += 6 * DAY;
  assert.equal(memory.due(), false);
  // Reload: a new reader of the same storage keeps the pacing and the moments.
  const again = createChallengeInviteMemory({ storage: store, now: () => clock.now });
  assert.equal(again.due(), false);
  assert.equal(again.used('first_constellation'), true);
  assert.equal(again.shownOn('q5'), true);
  clock.now += DAY;
  assert.equal(again.due(), true, 'seven days later');
  assert.equal(CHALLENGE_INVITE_PACING_MS, 7 * DAY);
  assert.ok(storage.has(CHALLENGE_INVITE_KEY));
  // A clock moved backwards never silences it for ever.
  clock.now -= 30 * DAY;
  assert.equal(again.due(), true);
  // Unreadable or blocked storage: invited at most like a new device, never a crash.
  const broken = createChallengeInviteMemory({
    storage: {
      getItem: () => '{not json',
      setItem: () => {
        throw new Error('blocked');
      },
    },
  });
  assert.equal(broken.due(), true);
  assert.equal(broken.used('first_constellation'), false);
  broken.mark('first_constellation', 'q5');
});

// The dialog markup of index.html, as a minimal DOM.
function dialog() {
  const listeners = new Map();
  const node = (id) => ({
    id,
    hidden: id === 'challengeInvite',
    focused: 0,
    addEventListener(type, fn) {
      listeners.set(id + ':' + type, fn);
    },
    focus() {
      this.focused++;
    },
  });
  const nodes = Object.fromEntries(
    ['challengeInvite', 'challengeInviteAccept', 'challengeInviteDecline'].map((id) => [id, node(id)]),
  );
  const fire = (id, type, event = {}) =>
    listeners.get(id + ':' + type)?.({ target: nodes[id], stopPropagation() {}, ...event });
  return { document: { getElementById: (id) => nodes[id] ?? null }, nodes, fire };
}

test('#1380 the dialog: « Défier un ami » opens the journey, every other way out declines', () => {
  const { document, nodes, fire } = dialog();
  const calls = [];
  const invite = createChallengeInvite({
    document,
    onAccept: () => calls.push('accept'),
    onDecline: () => calls.push('decline'),
  });
  assert.equal(invite.show(), true);
  assert.equal(nodes.challengeInvite.hidden, false);
  assert.equal(nodes.challengeInviteAccept.focused, 1, 'focus on the main action');
  assert.equal(invite.show(), false, 'never stacked on itself');
  fire('challengeInviteAccept', 'click');
  assert.deepEqual(calls, ['accept']);
  assert.equal(nodes.challengeInvite.hidden, true);
  // A second click after closing does nothing.
  fire('challengeInviteAccept', 'click');
  assert.deepEqual(calls, ['accept']);
  for (const leave of [
    () => fire('challengeInviteDecline', 'click'),
    () => fire('challengeInvite', 'keydown', { key: 'Escape' }),
    () => fire('challengeInvite', 'click'),
  ]) {
    calls.length = 0;
    invite.show();
    leave();
    assert.deepEqual(calls, ['decline']);
    assert.equal(nodes.challengeInvite.hidden, true);
  }
  // A click inside the card is not a click outside.
  invite.show();
  calls.length = 0;
  fire('challengeInvite', 'click', { target: nodes.challengeInviteDecline.parent ?? {} });
  assert.deepEqual(calls, []);
  assert.equal(invite.open(), true);
});

test('#1380 wording in FR, EN and ES, and the markup of the page', async () => {
  const keys = ['challengeInvite.title', 'challengeInvite.copy', 'challengeInvite.accept', 'challengeInvite.decline'];
  const fr = (await import('../src/ui/locales/fr/play.js')).default;
  assert.deepEqual(
    keys.map((key) => fr[key]),
    [
      'Et si tu défiais un ami ?',
      'Envoie-lui cette grille et comparez vos résultats.',
      'Défier un ami',
      'Continuer sans partager',
    ],
  );
  for (const locale of ['en', 'es']) {
    const catalogue = (await import(`../src/ui/locales/${locale}/play.js`)).default;
    for (const key of keys) assert.equal(typeof catalogue[key], 'string', `${locale} ${key}`);
  }
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const markup = html.match(/<div id="challengeInvite"[\s\S]*?<\/div><\/div><\/div>/)?.[0] ?? '';
  assert.match(markup, /role="dialog" aria-modal="true" aria-labelledby="challengeInviteTitle"/);
  assert.match(markup, /\shidden\s/);
  for (const key of keys) assert.match(markup, new RegExp(`data-game-text="${key.replace('.', '\\.')}"`));
});

test('#1380 game wiring: noted at the victory, shown after the celebration, never over another dialog', () => {
  const source = gameScreenSource();
  // Both victory paths note the moment right after the « Défier » eligibility is set.
  assert.match(source, /configureVictoryChallenge\(\{priorPerformance:committed[\s\S]{0,400}\}\)\}\);\n noteChallengeInviteMoment\(q,committed\.newlyCompleted\);/);
  assert.match(source, /configureVictoryChallenge\(\{priorPerformance,run:savedPerformance\.run[^\n]*\n noteChallengeInviteMoment\(celestialQuest,firstCompletion\);/);
  const show = source.slice(source.indexOf('function maybeShowChallengeInvite('), source.indexOf('function clearChallengeInvite('));
  // Only once the celebration of the result screen is over, and on that very victory.
  assert.match(source, /addEventListener\('lumen:celebration-end'/);
  for (const guard of [
    '!celebrated',
    'host.hidden',
    'host.dataset.sync',
    'mastery-prelude-playing',
    'pending.attemptId',
    'pending.owner',
    'share.hidden||share.disabled',
    'guestInviteMoment&&guestInviteEligible()&&invitePacing.due()',
    'challengeInviteBlocked()',
    'challengeInviteMemory.due()',
  ])
    assert.ok(show.includes(guard), guard);
  // Marked only once shown; the journey is the existing « Défier » button.
  assert.ok(show.indexOf('challengeInvite.show()') < show.indexOf('challengeInviteMemory.mark('));
  assert.match(source, /onAccept:\(\)=>document\.getElementById\('successShare'\)\?\.click\(\)/);
  const blocked = source.slice(source.indexOf('function challengeInviteBlocked('), source.indexOf('function maybeShowChallengeInvite('));
  for (const other of ['accountOverlayVisible()', 'installOptin', 'pushOptin', 'challengeShareModal', 'challengeNameModal', 'chapterCelebration.active()', 'playInvitation.active()'])
    assert.ok(blocked.includes(other), other);
  // Leaving the result, or a new grid, forgets the moment; the push offer never stacks on it.
  assert.match(source, /function closeUnifiedSkyReveal\(\)\{\n clearWinStar\(\);clearChallengeInvite\(\);/);
  assert.match(source, /function init\(playReviewQuestId=null\)\{clearChallengeInvite\(\);/);
  assert.match(source, /function maybeOfferPush\(\)\{if\(challengeInvite\.open\(\)\)return;/);
  // No guest is asked for an account, no social challenge or learning replay is concerned.
  const note = source.slice(source.indexOf('function noteChallengeInviteMoment('), source.indexOf('function challengeInviteBlocked('));
  assert.match(note, /if\(!quest\|\|socialChallenge\|\|learningReplayActive\(\)\)return;/);
  assert.doesNotMatch(note + show, /openAccountFrom|lumenUser&&!/);
});

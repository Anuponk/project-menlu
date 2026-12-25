// #1360 (docs/ANALYTICS_1360.md): the steps of a guest journey at the account wall.
// The journey is the guest's own anonymous session (the server reads auth.uid()), so
// nothing identifying travels: a step name and, at most, a category from a closed list.
// Best effort: no queue, never awaited by the game, stopped by the audience opt-out.
// #1365: the wall is gone; `invite_shown` / `invite_continue` carry the invitation's
// source and the sign-up / sign-in choice says where it was asked from (provenance).
// `wall_shown` stays accepted for the journeys measured before (#1360).
// Where an invitation or an explicit account request comes from (closed list, shared
// with the account invitation and the cockpit).
export const SIGNUP_SOURCES = Object.freeze([
  'quest_milestone',
  'constellation',
  'sky_banner',
  'ranking',
  'daily',
  'social',
  'premium',
  'menu',
]);
export const FUNNEL_STEPS = Object.freeze([
  'wall_shown',
  'invite_shown',
  'invite_continue',
  'cta_signup',
  'cta_signin',
  'method_email',
  'method_google',
  'request_sent',
  'request_result',
  'resend',
  'closed',
]);
export const FUNNEL_RESULTS = Object.freeze([
  'pending_confirmation',
  'connected',
  'invalid_email',
  'password',
  'rate_limited',
  'unavailable',
  'signup_failed',
  'signin_failed',
  'unreachable',
]);
const SOURCES = ['', ...SIGNUP_SOURCES];
const DETAILS = {
  wall_shown: ['', 'quest_milestone'],
  invite_shown: SIGNUP_SOURCES,
  invite_continue: SIGNUP_SOURCES,
  cta_signup: SOURCES,
  cta_signin: SOURCES,
  request_sent: ['email_signup', 'email_signin', 'google'],
  request_result: FUNNEL_RESULTS,
};
const allowed = (step, detail) =>
  FUNNEL_STEPS.includes(step) && (DETAILS[step] ?? ['']).includes(detail);

// The category of an e-mail sign-up or sign-in answer; never its message.
export function signupResultDetail(result, { createUser = true, thrown = false } = {}) {
  if (thrown) return 'unreachable';
  if (result?.ok) return result.pendingConfirmation ? 'pending_confirmation' : 'connected';
  const reason = result?.reason;
  if (reason === 'email') return 'invalid_email';
  if (reason === 'password') return 'password';
  if (reason === 'signup_rate_limited') return 'rate_limited';
  if (reason === 'signup_unavailable') return 'unavailable';
  return createUser ? 'signup_failed' : 'signin_failed';
}

// session(): the guest ranking session ({owner, client}), a promise of it (a session
// still being read back after a reload) or null; optedOut(): the audience opt-out
// (#1251); onStep(name): an accepted step (#1504 journey). A step is sent at most 3 times per page, 40 steps per page. step() answers
// whether the step was accepted; it is sent only if a guest session exists.
export function createSignupFunnel({ session, optedOut = () => false, limit = 40, onStep = () => {} }) {
  const sent = new Map();
  let total = 0,
    pending = false;
  function step(name, detail = '') {
    try {
      if (!allowed(name, detail) || optedOut()) return false;
      const key = name + '|' + detail,
        count = sent.get(key) ?? 0;
      if (count >= 3 || total >= limit) return false;
      sent.set(key, count + 1);
      total++;
      onStep(name);
      if (name === 'request_result') pending = detail === 'pending_confirmation';
      Promise.resolve()
        .then(session)
        .then((guest) =>
          guest?.owner && guest.client
            ? guest.client.rpc('lumen_signup_funnel_step', { p_step: name, p_detail: detail })
            : null,
        )
        .catch(() => {});
      return true;
    } catch {
      return false;
    }
  }
  return {
    step,
    // An e-mail request after a pending confirmation is a resend.
    request(kind) {
      if (kind === 'email_signup' && pending) step('resend');
      return step('request_sent', kind);
    },
  };
}

// #876 (option C of #850): direct Google sign-in from Lumen with Google Identity
// Services. The player sees lumen.nopuna.fr in Google's window instead of the
// Supabase domain. Nothing is asked of Google before the player's own tap, the
// official Google button is the only thing that opens Google's window, and every
// attempt has its own nonce: Google receives its SHA-256, Supabase the raw value.
// The identity token goes to Supabase and nowhere else: never to a log, a
// diagnostic or an analytics event. The redirect sign-in stays as the fallback.

// Public identifier of the existing Web OAuth client (the one Supabase already
// uses). It is not a secret: Google shows it in every sign-in address.
export const GOOGLE_CLIENT_ID =
  '320681528631-q8ddauua52m3r4ue2v85lhp17v8ult53.apps.googleusercontent.com';
export const GOOGLE_IDENTITY_SCRIPT = 'https://accounts.google.com/gsi/client';
// Reversible switch. Off: « Continuer avec Google » behaves exactly as before.
export const GOOGLE_DIRECT_DEFAULT = false;
const DEVICE_KEY = 'lumenGoogleDirectV1';

// The switch is off for everyone. A recette device turns it on for itself with
// `?googleDirect=1` and off again with `?googleDirect=0`; the choice stays on that
// device only. It changes the sign-in path, never who the player is.
export function googleDirectEnabled({
  search = '',
  localStorage,
  defaultOn = GOOGLE_DIRECT_DEFAULT,
} = {}) {
  let choice = null;
  try {
    choice = new URLSearchParams(search).get('googleDirect');
  } catch {}
  try {
    if (choice === '1') localStorage.setItem(DEVICE_KEY, '1');
    else if (choice === '0') localStorage.removeItem(DEVICE_KEY);
    else choice = localStorage.getItem(DEVICE_KEY) === '1' ? '1' : null;
  } catch {
    if (choice !== '1') choice = null;
  }
  if (choice === '0') return false;
  return choice === '1' || defaultOn === true;
}

// What the direct sign-in needs from the browser. Without it the fallback is used.
export function googleDirectSupported(window) {
  return !!(
    window?.crypto?.subtle?.digest &&
    window.crypto.getRandomValues &&
    typeof window.TextEncoder === 'function'
  );
}

// One nonce per attempt: 32 random bytes. `hashed` goes to Google, `raw` to Supabase.
export async function createGoogleNonce(crypto, Encoder = TextEncoder) {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const raw = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  const digest = await crypto.subtle.digest('SHA-256', new Encoder().encode(raw));
  const hashed = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
  return { raw, hashed };
}

const loading = new WeakMap();
// Loads Google's script once, on demand. Rejects when it is blocked, missing or
// slow, so that the caller can fall back to the redirect sign-in.
export function loadGoogleIdentity({ window, document, timeoutMs = 8000 }) {
  const ready = () => window.google?.accounts?.id || null;
  if (ready()) return Promise.resolve(ready());
  if (loading.has(document)) return loading.get(document);
  const pending = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    let settled = false;
    const finish = (api) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      if (api) return resolve(api);
      loading.delete(document);
      script.remove();
      reject(Error('google_identity_unavailable'));
    };
    const timer = window.setTimeout(() => finish(null), timeoutMs);
    script.src = GOOGLE_IDENTITY_SCRIPT;
    script.async = true;
    script.onload = () => finish(ready());
    script.onerror = () => finish(null);
    document.head.append(script);
  });
  loading.set(document, pending);
  return pending;
}

// One sign-in surface. `signInWithToken(token, nonce)` is the only receiver of the
// token. `stale()` says that the page moved on (another account, dialog closed):
// a late answer from Google is then dropped without signing anyone in.
export function createGoogleDirect({
  window,
  document,
  signInWithToken,
  stale = () => false,
  locale = () => 'fr',
  load = loadGoogleIdentity,
}) {
  let generation = 0;
  let opening = false;
  let api = null;

  async function arm(host, mine, onResult, onState) {
    const nonce = await createGoogleNonce(window.crypto, window.TextEncoder);
    if (mine !== generation) return false;
    let used = false;
    api.initialize({
      client_id: GOOGLE_CLIENT_ID,
      nonce: nonce.hashed,
      auto_select: false,
      ux_mode: 'popup',
      callback: async (response) => {
        // One answer per nonce: a repeated or late callback is ignored.
        if (used || mine !== generation) return;
        used = true;
        const token = response?.credential;
        let result;
        if (typeof token !== 'string' || !token) result = { ok: false, reason: 'credential' };
        else if (stale()) result = { ok: false, reason: 'stale' };
        else {
          onState('verifying');
          try {
            const answer = await signInWithToken(token, nonce.raw);
            result = answer?.ok === true ? { ok: true } : { ok: false, reason: 'id_token' };
          } catch {
            result = { ok: false, reason: 'id_token' };
          }
        }
        if (mine !== generation) return;
        // A failed attempt spent its nonce: the next tap gets a new one.
        if (!result.ok && result.reason !== 'stale') {
          try {
            await arm(host, mine, onResult, onState);
          } catch {}
          if (mine !== generation) return;
        }
        onResult(result);
      },
    });
    host.replaceChildren();
    api.renderButton(host, {
      type: 'standard',
      theme: 'filled_black',
      size: 'large',
      shape: 'pill',
      text: 'continue_with',
      logo_alignment: 'left',
      locale: locale(),
      width: Math.max(200, Math.min(400, Math.round(host.clientWidth || 300))),
    });
    return true;
  }

  // Shows the official button in `host`. Resolves { ok } once the button is there,
  // or { ok:false, reason:'script' } when Google's script cannot be used.
  async function open(host, { onResult = () => {}, onState = () => {} } = {}) {
    if (opening) return { ok: false, reason: 'busy' };
    opening = true;
    const mine = ++generation;
    try {
      onState('loading');
      try {
        api = await load({ window, document });
      } catch {
        return { ok: false, reason: 'script' };
      }
      if (mine !== generation) return { ok: false, reason: 'stale' };
      if (
        typeof api?.initialize !== 'function' ||
        typeof api.renderButton !== 'function' ||
        !googleDirectSupported(window)
      )
        return { ok: false, reason: 'script' };
      try {
        if (!(await arm(host, mine, onResult, onState))) return { ok: false, reason: 'stale' };
      } catch {
        return { ok: false, reason: 'script' };
      }
      onState('ready');
      return { ok: true };
    } finally {
      opening = false;
    }
  }

  // The player left: nothing that Google answers afterwards is used.
  function close(host) {
    generation++;
    try {
      api?.cancel?.();
    } catch {}
    host?.replaceChildren?.();
  }

  return { open, close };
}

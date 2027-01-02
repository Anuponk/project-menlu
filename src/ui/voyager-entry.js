// #1585 « Voyageur céleste »: the only part every player downloads. It asks the server whether
// this account is eligible (rarely), then loads the screens; otherwise the page is untouched.
import { dressedLook, praised } from '../campaign/voyager-catalogue.js';
import { createVoyager } from '../persistence/voyager.js';
import { createInviteReceiver, inviteUrl } from '../acquisition/invite-code.js';

// Accounts whose avatar dressed by itself was already said on this device (identifiers only).
const LOOK_KEY = 'lumenVoyagerLookSeenV1';
// #1614: levels won and not congratulated yet, for one account; kept until the card is shown.
const PRAISE_KEY = 'lumenVoyagerPraiseV1';
const CALM_MS = 1200;

// A computed address keeps the screens out of everybody's offline copy; the service worker
// keeps them for the players who opened them.
const loadScreens = (name = 'view') => import(`./voyager-${name}.js`);

export function createVoyagerEntry({
  document: doc, storage, owner, rpc, t, locale, nickname, hold, invite, optedOut, onCareer, onNotice = () => {}, calm = () => false,
  allowed = () => true, online = () => globalThis.navigator?.onLine !== false, load = loadScreens, now,
}) {
  let view = null,
    loading = false,
    shown = null,
    fresh = {};
  const state = createVoyager({
    storage, owner, rpc, now,
    onChange(data) {
      if (data?.fresh?.length) keepPraise([...pendingPraise(), ...data.fresh]);
      fresh = { fresh: data?.fresh ?? [], equipped: data?.equipped ?? {} };
      shown = null;
      sync();
    },
  });
  const receiver = createInviteReceiver({ storage, optedOut, now });
  const signature = () => (allowed() && state.active() ? [owner(), nickname(), locale(), online(), state.readAt()].join('|') : null);

  function sync() {
    const next = signature();
    if (!next) {
      view?.remove();
      view = shown = null;
      return tell();
    }
    if (next === shown) return;
    if (view) {
      shown = next;
      const news = fresh;
      fresh = {};
      // The result screen has just named the frame or the halo won.
      if (Object.keys(news.equipped ?? {}).length) lookSeen();
      view.update(news);
      congratulate();
      return tell();
    }
    if (loading) return;
    loading = true;
    load()
      .then(async ({ createVoyagerView, voyagerStyles }) => {
        await voyagerStyles(doc);
        if (signature()) view = createVoyagerView({ document: doc, t, locale, voyager: state, nickname, online, hold, onInvite, onCareer, onAvatar: lookSeen, onPraised: () => keepPraise([]) });
      })
      .catch(() => {
        /* Offline before the first visit: the page stays as it is, next opening tries again. */
      })
      .finally(() => {
        loading = false;
        if (view) sync();
      });
  }
  // Once per account on this device: the first time, the server dresses the avatar with past wins
  // without a word. « Mon ciel » says it, with the way to change it.
  const seen = () => {
    try {
      return (storage.getItem(LOOK_KEY) ?? '').split(',');
    } catch {
      return [owner()];
    }
  };
  function lookSeen() {
    const id = owner(), known = seen();
    if (!id || known.includes(id)) return;
    try {
      storage.setItem(LOOK_KEY, [id, ...known.filter(Boolean)].slice(0, 8).join(','));
    } catch {
      /* Said again at the next opening. */
    }
    tell();
  }
  function lookNotice() {
    const model = storage && view && signature() ? state.model() : null;
    const worn = model && !seen().includes(owner()) ? dressedLook(model) : [];
    if (!worn.length) return null;
    return {
      title: t('voyager.dressed'),
      copy: t('voyager.unlocked', { items: worn.map((item) => t(['voyager', 'item', item.id].join('.'))).join(', ') }),
      action: t('voyager.dressedChange'),
      open: (from) => view.open('avatar', undefined, from),
      dismiss: lookSeen,
    };
  }
  let told = false;
  function tell() {
    const now = !!lookNotice();
    if (now === told) return;
    told = now;
    onNotice();
  }
  function pendingPraise() {
    try {
      const kept = JSON.parse(storage?.getItem(PRAISE_KEY) ?? 'null');
      return kept?.owner === owner() && Array.isArray(kept.steps) ? kept.steps : [];
    } catch {
      return [];
    }
  }
  function keepPraise(steps) {
    try {
      if (steps.length) storage?.setItem(PRAISE_KEY, JSON.stringify({ owner: owner(), steps: [...new Set(steps)].slice(-40) }));
      else storage?.removeItem(PRAISE_KEY);
    } catch {
      /* Without storage, the line of the result screen remains. */
    }
  }
  // Never over another celebration, a dialog or a grid: the screen must be calm, and still be so a
  // moment later. Otherwise the levels wait for the next calm screen, even after a restart.
  let waiting = null;
  function congratulate() {
    if (waiting || !view || !signature() || !calm()) return;
    if (!pendingPraise().length) return;
    waiting = setTimeout(() => {
      waiting = null;
      if (!view || !signature() || !calm()) return;
      const steps = praised(pendingPraise());
      if (steps.length) view.praise(steps);
      else keepPraise([]);
    }, CALM_MS);
  }
  const refresh = (why) => (allowed() && online() && !doc.hidden ? state.refresh(why) : Promise.resolve(false));
  // The personal link once the server gave it; any doubt keeps the ordinary invitation.
  async function link(page) {
    if (!allowed() || !state.active() || !online()) return page;
    try {
      const code = await Promise.race([state.inviteCode(), new Promise((done) => setTimeout(done, 1500))]);
      return code ? (language) => inviteUrl(page(language), code) : page;
    } catch {
      return page;
    }
  }
  const onInvite = (node) => invite(node);

  doc.getElementById('skyReveal')?.addEventListener('lumen:celebration-end', () => void refresh({ won: true }));
  globalThis.addEventListener?.('online', sync);
  globalThis.addEventListener?.('offline', sync);
  return {
    sync,
    link,
    lookNotice,
    congratulate,
    // A Défi du jour or a duel just finished: its levels are asked once, not at the next hour.
    won: () => refresh({ won: true }),
    forgetInvite: receiver.forget,
    invited: receiver.pending,
    // #1598: the career ranking shown in « Compétition », once its screens are loaded.
    careerRanking: () => (signature() && state.model()?.career && view ? view.createCareer : null),
    sendInvite: (client) => receiver.send(client),
    account() {
      sync();
      return refresh();
    },
    opened() {
      sync();
      return refresh({ opened: true });
    },
  };
}

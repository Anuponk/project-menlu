// #1585 « Voyageur céleste »: the only part every player downloads. It asks the server whether
// this account is eligible (rarely), then loads the screens; otherwise the page is untouched.
import { dressedLook } from '../campaign/voyager-catalogue.js';
import { createVoyager } from '../persistence/voyager.js';
import { createInviteReceiver, inviteUrl } from '../acquisition/invite-code.js';

// Accounts whose avatar dressed by itself was already said on this device (identifiers only).
const LOOK_KEY = 'lumenVoyagerLookSeenV1';

// A computed address keeps the screens out of everybody's offline copy; the service worker
// keeps them for the players who opened them.
const loadScreens = (name = 'view') => import(`./voyager-${name}.js`);

export function createVoyagerEntry({
  document: doc, storage, owner, rpc, t, locale, nickname, hold, invite, optedOut, onCareer, onNotice = () => {},
  allowed = () => true, online = () => globalThis.navigator?.onLine !== false, load = loadScreens, now,
}) {
  let view = null,
    loading = false,
    shown = null,
    fresh = {};
  const state = createVoyager({
    storage, owner, rpc, now,
    onChange(data) {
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
      return tell();
    }
    if (loading) return;
    loading = true;
    load()
      .then(async ({ createVoyagerView, voyagerStyles }) => {
        await voyagerStyles(doc);
        if (signature()) view = createVoyagerView({ document: doc, t, locale, voyager: state, nickname, online, hold, onInvite, onCareer, onAvatar: lookSeen });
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

// #1585 « Voyageur céleste »: the only part every player downloads. It asks the server whether
// this account is eligible (rarely), then loads the screens; otherwise the page is untouched.
import { createVoyager } from '../persistence/voyager.js';
import { createInviteReceiver, inviteUrl } from '../acquisition/invite-code.js';

// A computed address keeps the screens out of everybody's offline copy; the service worker
// keeps them for the players who opened them.
const loadScreens = (name = 'view') => import(`./voyager-${name}.js`);

export function createVoyagerEntry({
  document: doc, storage, owner, rpc, t, locale, nickname, hold, invite, optedOut, career,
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
      return;
    }
    if (next === shown) return;
    if (view) {
      shown = next;
      const news = fresh;
      fresh = {};
      return view.update(news);
    }
    if (loading) return;
    loading = true;
    load()
      .then(async ({ createVoyagerView, voyagerStyles }) => {
        await voyagerStyles(doc);
        if (signature()) view = createVoyagerView({ document: doc, t, locale, voyager: state, nickname, online, hold, onInvite, career });
      })
      .catch(() => {
        /* Offline before the first visit: the page stays as it is, next opening tries again. */
      })
      .finally(() => {
        loading = false;
        if (view) sync();
      });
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
    forgetInvite: receiver.forget,
    invited: receiver.pending,
    // #1598: the career ranking shown in « Compétition », once its screens are loaded.
    careerRanking: () => (signature() && state.model()?.career && view ? view.createCareer : null),
    redraw() {
      shown = null;
      sync();
    },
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

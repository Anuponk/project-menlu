// #1566: the support actions of the former in-game « Analytics » window, now in
// Cockpit Central (the only administration screen). The existing panels are
// reused as they are: each one checks its guard before and after every call, and
// the RPCs stay the access boundary. Modules load on demand, like the other
// shared panels of the cockpit.
const modules = {
  inbox: () => import('../ui/feedback-inbox.js'),
  support: () => import('../ui/support-panel.js'),
  adventure: () => import('../ui/adventure-access-panel.js'),
  play: () => import('../ui/play-invitation-panel.js'),
  sessions: () => import('../ui/cockpit-sessions.js'),
  health: () => import('../ui/player-health.js'),
  incidents: () => import('../ui/incident-investigation.js'),
  content: () => import('../campaign/content.js'),
  i18n: () => import('../ui/i18n.js'),
};

export const playerKey = (id) => 'u:' + id;
export const playerTarget = (key) =>
  typeof key === 'string' && key.startsWith('u:') && key.length > 2 ? key.slice(2) : null;

// Reports inbox (detail, answer, status), dossier lookup by reference and, for one
// player, sessions, private dossier, unlocked adventures and the Play invitation.
export async function mountSupportWorkspace(
  root,
  { client, owner, authorized, target = null, load = modules },
) {
  const live = () => authorized() && root.isConnected;
  const [
    { mountFeedbackInbox },
    { mountSupportDossier, mountSupportLookup },
    { createTranslator },
  ] = await Promise.all([load.inbox(), load.support(), load.i18n()]);
  if (!live()) return null;
  const { t } = createTranslator({ locale: 'fr' });
  const doc = root.ownerDocument;
  const playerHost = root.querySelector('[data-support-player]');
  let selected = null,
    inbox = null;

  async function showPlayer(id) {
    if (!id || !live() || !playerHost) return;
    const request = {};
    selected = request;
    const own = () => live() && selected === request && playerHost.isConnected;
    const status = doc.createElement('p');
    status.className = 'notice';
    status.textContent = 'Chargement…';
    playerHost.replaceChildren(status);
    const [sessions, adventure, play, content] = await Promise.all([
      load.sessions(),
      load.adventure(),
      load.play(),
      load.content(),
    ]);
    if (!own()) return;
    // #1392/#1566: the player's health (storage detail, waiting saves) was only in the
    // former window's player table; one bounded read for this player, beside the sessions.
    // A Supabase call is a thenable, not always a Promise: read it inside an async call.
    const read = async (name, args) => {
      try {
        return await client.rpc(name, args);
      } catch {
        return { error: true };
      }
    };
    const [answer, health] = await Promise.all([
      read('lumen_admin_player_sessions', { p_player_key: playerKey(id) }),
      load.health
        ? Promise.all([
            load.health(),
            read('lumen_admin_player_health', { p_player_keys: [playerKey(id)] }),
          ]).catch(() => null)
        : null,
    ]);
    if (!own()) return;
    const reports = doc.createElement('button');
    reports.type = 'button';
    reports.className = 'btn';
    reports.textContent = 'Signalements de ce joueur';
    reports.onclick = () => {
      if (own()) void inbox?.filterPlayer(playerKey(id));
    };
    const timeline = doc.createElement('div');
    timeline.className = 'admin-timeline';
    if (answer?.error) timeline.textContent = 'Sessions indisponibles.';
    else
      sessions.renderPlayerSessions(timeline, answer.data, {
        authorized: own,
        scope: owner + ':' + playerKey(id),
      });
    const summary = [];
    if (health) {
      const [{ playerHealth }, read] = health;
      const line = doc.createElement('p');
      line.className = 'admin-health-summary';
      if (!read || read.error) line.textContent = 'Santé du joueur indisponible.';
      else {
        const model = playerHealth(read.data?.players?.[playerKey(id)], { t });
        line.dataset.health = model.state;
        line.textContent = [model.icon + ' ' + model.label, ...model.reasons].join(' · ');
      }
      summary.push(line);
    }
    playerHost.replaceChildren(...summary, reports, timeline);
    void mountSupportDossier(playerHost, { client, owner, target: id, authorized: own });
    void adventure.mountAdventureAccess(playerHost, {
      client,
      owner,
      target: id,
      authorized: own,
      packs: content.CONTENT_PACKS,
    });
    void play.mountPlayInvitation(playerHost, { client, owner, target: id, authorized: own });
  }

  inbox = mountFeedbackInbox(root.querySelector('[data-support-inbox]'), {
    rpc: (name, args) => client.rpc(name, args),
    authorized: live,
    days: () => 30,
    onPlayer: (key) => {
      void showPlayer(playerTarget(key));
      playerHost?.scrollIntoView?.({ block: 'nearest' });
    },
    onDossier: (host, { target: who, reference }) =>
      mountSupportDossier(host, { client, owner, target: who, reference, authorized: live }),
    t,
  });
  void inbox.load();
  const lookup = root.querySelector('[data-support-lookup]');
  if (lookup) mountSupportLookup(lookup, { client, owner, authorized: live });
  if (target) await showPlayer(target);
  return { inbox, showPlayer };
}

// Sync investigations (episodes, sanitised report, GitHub draft) of the health
// view: one read of the existing aggregate, only when the view is shown.
export async function mountSyncInvestigations(host, { client, authorized, days, load = modules }) {
  const live = () => authorized() && host.isConnected;
  host.textContent = 'Chargement…';
  const { renderIncidentInvestigation } = await load.incidents();
  let answer;
  try {
    answer = await client.rpc('lumen_admin_sync_health', { p_days: days });
  } catch {
    answer = { error: true };
  }
  if (!live()) return;
  if (answer?.error) {
    host.textContent = 'Diagnostics indisponibles.';
    return;
  }
  host.replaceChildren();
  renderIncidentInvestigation(host, answer.data?.diagnostics, { authorized: live });
}

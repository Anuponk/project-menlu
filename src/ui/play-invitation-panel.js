// #1194: an internal administrator enables or revokes the Android invitation for ONE
// player, and may suspend the whole campaign. The server checks the capability and
// returns the authoritative state; this panel never shows a change the server did
// not confirm. No collective action exists here.
import { createTranslator } from './i18n.js';

const t = createTranslator().t;
const when = (value) =>
  value ? new Date(value).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '';
const day = (value) => when(value + 'T12:00:00').split(' ')[0];

const STATE_TEXT = {
  off: () => t('admin.playInvite.state.off'),
  on: () => t('admin.playInvite.state.on'),
  suspended: () => t('admin.playInvite.state.suspended'),
  native: (date) => t('admin.playInvite.state.native', { date }),
  paused: (date) => t('admin.playInvite.state.paused', { date }),
};
const DONE_TEXT = {
  enable: () => t('admin.playInvite.done.enable'),
  disable: () => t('admin.playInvite.done.disable'),
  suspend: () => t('admin.playInvite.done.suspend'),
  resume: () => t('admin.playInvite.done.resume'),
};
const HISTORY_TEXT = {
  enable: () => t('admin.playInvite.history.enable'),
  disable: () => t('admin.playInvite.history.disable'),
};

// #1192: the funnel of one invited account, as dated facts. A tap is not an enrolment.
export function playInvitationFunnel(data) {
  if (!data?.active) return [];
  const lines = [
    data.shown_count > 0
      ? t('admin.playInvite.funnel.shown', {
          count: data.shown_count,
          first: when(data.first_shown_at),
          last: when(data.last_shown_at),
        })
      : t('admin.playInvite.funnel.notShown'),
  ];
  if (data.install_clicked_at)
    lines.push(t('admin.playInvite.funnel.install', { date: when(data.install_clicked_at) }));
  if (data.open_clicked_at)
    lines.push(t('admin.playInvite.funnel.open', { date: when(data.open_clicked_at) }));
  if (data.later_at) lines.push(t('admin.playInvite.funnel.later', { date: when(data.later_at) }));
  lines.push(t('admin.playInvite.funnel.nativeDays', { count: data.native_days_14 ?? 0 }));
  return lines;
}

// #1192: the campaign over the period, aggregated. A day before the measurement began
// is unknown, never zero.
export function playCampaignModel(data) {
  if (!data || !Array.isArray(data.daily)) return { available: false };
  const number = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);
  return {
    available: true,
    since: data.measured_since || null,
    accounts: number(data.external_accounts),
    threeDays: number(data.external_three_days),
    invitation: {
      invited: number(data.invitation?.invited),
      shown: number(data.invitation?.shown),
      install: number(data.invitation?.install_clicked),
      open: number(data.invitation?.open_clicked),
      later: number(data.invitation?.later),
      native: number(data.invitation?.native_seen),
    },
    days: data.daily.map((row) => ({
      day: String(row.day),
      covered: row.covered === true,
      external: row.covered === true ? number(row.external) : null,
      internal: row.covered === true ? number(row.internal) : null,
    })),
  };
}

// What the administrator reads for one account.
export function playInvitationState(data) {
  if (!data?.active) return 'off';
  if (data.native_seen_at) return 'native';
  if (!data.campaign_active) return 'suspended';
  return data.paused_until ? 'paused' : 'on';
}

export async function mountPlayInvitation(host, { client, owner, target, authorized }) {
  const details = document.createElement('details');
  const summary = document.createElement('summary');
  const body = document.createElement('div');
  details.className = 'play-invitation-admin';
  summary.textContent = t('admin.playInvite.title');
  details.append(summary, body);
  host.append(details);
  const allowed = () =>
    authorized() && host.isConnected && details.isConnected && host.contains(details);
  let loaded = false;
  let busy = false;

  async function rpc(action) {
    if (!allowed()) throw Error('stale');
    const answer = await client.rpc('lumen_admin_play_invitation', {
      p_expected_user_id: owner,
      p_action: action,
      p_target_user_id: target,
    });
    if (!allowed()) throw Error('stale');
    if (answer.error || !answer.data) throw Error('rpc');
    return answer.data;
  }

  const state = document.createElement('p');
  const status = document.createElement('p');
  const toggle = document.createElement('button');
  const campaign = document.createElement('p');
  const campaignToggle = document.createElement('button');
  const note = document.createElement('p');
  const history = document.createElement('ul');
  const funnel = document.createElement('ul');
  const follow = document.createElement('div');
  funnel.dataset.playInviteFunnel = '';
  follow.dataset.playInviteFollow = '';
  follow.className = 'play-invitation-admin-follow';
  state.dataset.playInviteState = '';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  status.dataset.playInviteStatus = '';
  toggle.type = 'button';
  campaignToggle.type = 'button';
  campaign.dataset.playInviteCampaign = '';
  note.textContent = t('admin.playInvite.note');
  history.className = 'play-invitation-admin-history';

  function render(data) {
    const key = playInvitationState(data);
    state.dataset.playInviteState = key;
    state.textContent = STATE_TEXT[key](
      when(key === 'paused' ? data.paused_until : data.native_seen_at),
    );
    toggle.textContent = t(data.active ? 'admin.playInvite.disable' : 'admin.playInvite.enable');
    toggle.dataset.playInviteAction = data.active ? 'disable' : 'enable';
    campaign.textContent = t(
      data.campaign_active ? 'admin.playInvite.campaignOn' : 'admin.playInvite.campaignOff',
    );
    campaignToggle.textContent = t(
      data.campaign_active ? 'admin.playInvite.suspend' : 'admin.playInvite.resume',
    );
    campaignToggle.dataset.playInviteAction = data.campaign_active ? 'suspend' : 'resume';
    funnel.replaceChildren();
    for (const text of playInvitationFunnel(data)) {
      const item = document.createElement('li');
      item.textContent = text;
      funnel.append(item);
    }
    history.replaceChildren();
    for (const line of data.history || []) {
      const item = document.createElement('li');
      item.textContent = when(line.occurred_at) + ' · ' + (HISTORY_TEXT[line.action]?.() ?? '');
      history.append(item);
    }
  }

  async function change(button) {
    if (busy || !allowed()) return;
    const action = button.dataset.playInviteAction;
    busy = true;
    toggle.disabled = campaignToggle.disabled = true;
    status.textContent = t('admin.playInvite.saving');
    try {
      const data = await rpc(action);
      render(data);
      status.textContent = DONE_TEXT[action]();
    } catch {
      if (allowed()) status.textContent = t('admin.playInvite.failed');
    } finally {
      if (allowed()) {
        busy = false;
        toggle.disabled = campaignToggle.disabled = false;
      }
    }
  }
  toggle.onclick = () => void change(toggle);
  campaignToggle.onclick = () => void change(campaignToggle);

  // One aggregated read when the block is opened; no account identifier in it.
  async function loadCampaign() {
    let model = { available: false };
    try {
      const answer = await client.rpc('lumen_admin_play_campaign', {
        p_expected_user_id: owner,
        p_days: 14,
      });
      if (!answer.error) model = playCampaignModel(answer.data);
    } catch {}
    if (!allowed()) return;
    follow.replaceChildren();
    const title = document.createElement('p');
    title.textContent = t('admin.playInvite.follow.title');
    follow.append(title);
    if (!model.available) {
      const none = document.createElement('p');
      none.textContent = t('admin.playInvite.follow.unavailable');
      follow.append(none);
      return;
    }
    const summary = document.createElement('p');
    summary.dataset.playInviteSummary = '';
    summary.textContent = model.since
      ? t('admin.playInvite.follow.summary', {
          accounts: model.accounts,
          regular: model.threeDays,
          since: day(model.since),
        })
      : t('admin.playInvite.follow.notMeasured');
    const invited = document.createElement('p');
    invited.textContent = t('admin.playInvite.follow.invitation', model.invitation);
    const table = document.createElement('table');
    const head = table.createTHead().insertRow();
    for (const label of [
      t('admin.playInvite.follow.day'),
      t('admin.playInvite.follow.external'),
      t('admin.playInvite.follow.internal'),
    ]) {
      const cell = document.createElement('th');
      cell.scope = 'col';
      cell.textContent = label;
      head.append(cell);
    }
    const rows = table.createTBody();
    for (const entry of model.days) {
      const row = rows.insertRow();
      row.insertCell().textContent = day(entry.day);
      row.insertCell().textContent = entry.covered ? String(entry.external) : '—';
      row.insertCell().textContent = entry.covered ? String(entry.internal) : '—';
    }
    const caution = document.createElement('p');
    caution.textContent = t('admin.playInvite.follow.caution');
    follow.append(summary, invited, table, caution);
  }

  details.ontoggle = async () => {
    if (!details.open || loaded || !allowed()) return;
    loaded = true;
    body.textContent = t('admin.playInvite.loading');
    try {
      const data = await rpc('list');
      body.replaceChildren(
        state,
        toggle,
        status,
        funnel,
        note,
        campaign,
        campaignToggle,
        history,
        follow,
      );
      render(data);
      void loadCampaign();
    } catch {
      if (allowed()) {
        body.textContent = t('admin.playInvite.unavailable');
        loaded = false;
      }
    }
  };
}

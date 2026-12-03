// #1194: an internal administrator enables or revokes the Android invitation for ONE
// player, and may suspend the whole campaign. The server checks the capability and
// returns the authoritative state; this panel never shows a change the server did
// not confirm. No collective action exists here.
import { createTranslator } from './i18n.js';

const t = createTranslator().t;
const when = (value) =>
  value ? new Date(value).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '';

const STATE_TEXT = {
  off: () => t('admin.playInvite.state.off'),
  on: () => t('admin.playInvite.state.on'),
  suspended: () => t('admin.playInvite.state.suspended'),
  native: (date) => t('admin.playInvite.state.native', { date }),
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

// What the administrator reads for one account.
export function playInvitationState(data) {
  if (!data?.active) return 'off';
  if (data.native_seen_at) return 'native';
  return data.campaign_active ? 'on' : 'suspended';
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
    state.textContent = STATE_TEXT[key](when(data.native_seen_at));
    toggle.textContent = t(data.active ? 'admin.playInvite.disable' : 'admin.playInvite.enable');
    toggle.dataset.playInviteAction = data.active ? 'disable' : 'enable';
    campaign.textContent = t(
      data.campaign_active ? 'admin.playInvite.campaignOn' : 'admin.playInvite.campaignOff',
    );
    campaignToggle.textContent = t(
      data.campaign_active ? 'admin.playInvite.suspend' : 'admin.playInvite.resume',
    );
    campaignToggle.dataset.playInviteAction = data.campaign_active ? 'suspend' : 'resume';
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

  details.ontoggle = async () => {
    if (!details.open || loaded || !allowed()) return;
    loaded = true;
    body.textContent = t('admin.playInvite.loading');
    try {
      const data = await rpc('list');
      body.replaceChildren(state, toggle, status, note, campaign, campaignToggle, history);
      render(data);
    } catch {
      if (allowed()) {
        body.textContent = t('admin.playInvite.unavailable');
        loaded = false;
      }
    }
  };
}

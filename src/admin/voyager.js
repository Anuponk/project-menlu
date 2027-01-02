// #1590: the cockpit switch of « Voyageur céleste ». One general switch and three modes; the
// server decides and logs (lumen_admin_voyager). An unreadable answer is said, never « éteint ».
import { button, note, panel, row, stamp, stateBadge, table, text } from './presentation.js';
import { GRADE_TRACKS, TITLE_TRACKS } from '../campaign/voyager-catalogue.js';

export const voyagerModes = {
  off: ['Désactivé', 'Personne ne voit ni n’utilise les fonctions. Rien n’est effacé.'],
  pilot: ['Pilote', 'Un seul compte y a accès. Les autres ne voient aucun changement.'],
  all: ['Ouvert à tous', 'Tous les comptes connectés y ont accès, jamais les invités ni les comptes QA.'],
};
const names = {
  scout: 'Éclaireur', guardian: 'Gardien', watcher: 'Veilleur', astronomer: 'Astronome', constellation_master: 'Maître des constellations', sky_master: 'Maître du ciel',
  first_light: 'Première lueur', podium: 'Étoile du podium', champion: 'Champion céleste', duelist: 'Duelliste', challenger: 'Défieur stellaire',
  daily_watch: 'Veilleur des étoiles', star_master: 'Maître des étoiles', explorer: 'Explorateur céleste', ambassador: 'Ambassadeur',
};
const label = (mode) => voyagerModes[mode]?.[0] ?? 'Inconnu';
const known = (mode) => Object.hasOwn(voyagerModes, String(mode));

export function voyagerPanel(reply) {
  const title = 'Voyageur céleste';
  if (reply?.v !== 1 || !known(reply.mode))
    return panel(title, 'Grades, distinctions et avatars', note('État illisible : migration #1585 absente ou source indisponible. Aucune action possible ici.'));
  const { mode, pilot, usage = {}, history = [] } = reply;
  const on = mode !== 'off';
  const act = (target, copy) => button(copy, 'voyager-form', target + ':' + mode);
  const counts = (tracks, source) => tracks.map((track) => row(names[track], source?.[track] ?? 0));
  return panel(
    title,
    'Grades, distinctions et avatars. Pris en compte à la prochaine ouverture de Mon espace, en 24 heures au plus',
    stateBadge(mode === 'all' ? 'green' : on ? 'orange' : 'gray', label(mode)) +
      note(voyagerModes[mode][1]) +
      (mode === 'pilot' ? note('Compte pilote : ' + (pilot ? pilot.nickname + (pilot.mine ? ' (votre compte)' : '') : 'introuvable')) : '') +
      '<div class="inline">' +
      // The switch always starts with the pilot: opening to everybody is a second decision.
      (on ? act('off', 'Éteindre') : act('pilot', 'Allumer en pilote')) +
      (mode === 'pilot' ? act('pilot', 'Changer de pilote') + act('all', 'Ouvrir à tous') : '') +
      (mode === 'all' ? act('pilot', 'Revenir au pilote') : '') +
      '</div>' +
      table(
        ['Usage', 'Comptes'],
        [
          row('Ont ouvert leur voyage', usage.players ?? 0),
          row('Ont personnalisé leur avatar', usage.customized ?? 0),
          row('Invitations reçues', usage.referrals?.received ?? 0),
          row('Invitations qualifiées', usage.referrals?.qualified ?? 0),
        ],
      ) +
      table(['Grade actuel', 'Comptes'], counts(GRADE_TRACKS, usage.grades)) +
      table(['Distinction obtenue', 'Comptes'], counts(TITLE_TRACKS, usage.titles)) +
      (history.length
        ? table(['Dernières actions', 'Motif', 'Auteur', 'Date'], history.map((h) => row(label(h.mode), h.reason ?? '—', h.mine ? 'Vous' : 'Autre administrateur', stamp(h.at))))
        : ''),
  );
}

export function voyagerFormHtml(value) {
  const [mode, from] = String(value).split(':');
  if (!known(mode) || !known(from)) return '';
  return (
    '<form data-voyager-form="' + mode + ':' + from + '" class="premium-form"><p>' + text(voyagerModes[mode][1]) + '</p>' +
    (mode === 'pilot'
      ? '<label>Pseudo exact du pilote (vide : votre compte) <input class="field" name="pilot" type="text" maxlength="40" autocomplete="off"></label>'
      : '') +
    '<label>Motif (visible des administrateurs) <input class="field" name="reason" type="text" required minlength="3" maxlength="200"></label>' +
    (mode === 'all' ? '<label><input type="checkbox" name="confirm" required> Je confirme l’ouverture à tous les comptes</label>' : '') +
    '<p class="premium-error" role="alert"></p><button class="btn primary" type="submit">' + text('Passer en mode ' + label(mode)) + '</button></form>'
  );
}
export function voyagerPayload(value, data, actor) {
  const [mode, from] = String(value).split(':');
  const reason = String(data.reason ?? '').trim();
  if (!known(mode) || !known(from)) return { error: 'Action inconnue.' };
  if (reason.length < 3) return { error: 'Saisissez un motif d’au moins trois caractères.' };
  if (mode === 'all' && !data.confirm) return { error: 'Confirmez l’ouverture à tous les comptes.' };
  return {
    name: 'lumen_admin_voyager',
    payload: {
      p_expected_user_id: actor, p_action: 'set', p_mode: mode, p_expected_mode: from, p_reason: reason,
      p_pilot_nickname: mode === 'pilot' ? String(data.pilot ?? '').trim() || null : null,
    },
  };
}

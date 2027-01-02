// #1606: Business › Avis Google Play. Pure presentation of daily totals without any identifier
// (lumen_admin_store_review_1606). Every rate shows its count and its denominator, never an empty
// one; nothing here is called a published review, because Google Play never says so.
import { empty, note, panel, row, stamp, table } from './presentation.js';

const WINDOWS = [['d7', '7 jours'], ['d30', '30 jours'], ['all', 'Depuis le début']];
const format = (value) => value.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
const part = (count, of) => (of > 0 ? format(count) + ' / ' + format(of) + ' · ' + format((100 * count) / of) + ' %' : '—');

export function storeReviewView(reply) {
  if (reply?.v !== 1 || !Array.isArray(reply.rows)) return empty('Mesure illisible : migration #1606 absente ou source indisponible.');
  if (!reply.since) return empty('Aucune action mesurée pour le moment. Ce qui précède la mesure n’est pas connu.');
  const sum = (window, action, match = {}) =>
    reply.rows
      .filter((r) => r.action === action && Object.entries(match).every(([key, value]) => r[key] === value))
      .reduce((total, r) => total + (Number(r[window]) || 0), 0);
  const heads = WINDOWS.map(([, label]) => label);
  const line = (label, value) => row(label, ...WINDOWS.map(([window]) => value(window)));
  const counted = (label, action, match) => line(label, (window) => sum(window, action, match));
  const shown = (window, match) => sum(window, 'web_shown', match);
  const rate = (label, action, match) => line(label, (window) => part(sum(window, action, match), shown(window, match)));
  const answered = (window) => sum(window, 'web_play') + sum(window, 'web_declined') + sum(window, 'open_error', { place: 'android-browser' });
  const native = { place: 'android-app' },
    web = { place: 'android-browser' };
  const versions = [...new Set(reply.rows.map((r) => r.place + '|' + r.version))]
    .map((key) => {
      const [place, version] = key.split('|');
      const asked = place === 'android-app' ? 'native_asked' : 'web_shown';
      return { place, version, total: sum('d30', asked, { place, version }), all: sum('all', asked, { place, version }) };
    })
    .filter((v) => v.all > 0)
    .sort((a, b) => b.total - a.total || b.all - a.all)
    .slice(0, 20);
  return (
    note('Mesuré depuis le ' + stamp(reply.since + 'T12:00:00Z').slice(0, 10) + '. Google Play ne dit ni si sa carte s’est affichée, ni si un avis a été écrit.') +
    panel(
      'Application Android',
      'Demandes envoyées à Google Play, pas des cartes affichées ni des avis',
      table(
        ['', ...heads],
        [
          counted('Demandes déclenchées', 'native_asked', native),
          counted('dont invités', 'native_asked', { ...native, guest: true }),
          counted('dont comptes', 'native_asked', { ...native, guest: false }),
          counted('Ouvertures en erreur', 'open_error', native),
        ],
      ),
    ) +
    panel(
      'Navigateur Android',
      'Fenêtre qui invite à installer Lumen · taux sur les fenêtres affichées',
      table(
        ['', ...heads],
        [
          counted('Fenêtres affichées', 'web_shown', web),
          rate('Vers Google Play', 'web_play', web),
          rate('« Pas maintenant »', 'web_declined', web),
          line('Sans réponse', (window) => Math.max(0, shown(window, web) - answered(window))),
          rate('Vers Google Play, invités', 'web_play', { ...web, guest: true }),
          rate('Vers Google Play, comptes', 'web_play', { ...web, guest: false }),
          counted('Ouvertures en erreur', 'open_error', web),
        ],
      ),
    ) +
    panel(
      'Depuis l’Aide',
      'Gestes du joueur, sans demande de Lumen',
      table(
        ['', ...heads],
        [
          counted('« Noter » depuis l’application', 'manual', native),
          counted('« Installer » depuis le navigateur', 'manual', web),
          counted('« Ne plus demander d’avis »', 'muted'),
        ],
      ),
    ) +
    panel(
      'Par version',
      'Demandes ou fenêtres · 20 versions au plus',
      table(
        ['Canal', 'Version', '30 jours', 'Depuis le début'],
        versions.map((v) => row(v.place === 'android-app' ? 'Application' : 'Navigateur', v.version, v.total, v.all)),
      ),
    )
  );
}

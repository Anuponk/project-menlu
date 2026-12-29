// #1530 · Langues préparées, jamais publiées : ce dossier n'est copié par aucun script
// de publication et src/main.js ne le charge que sur un serveur local de recette.
import { registerPreparedLocale } from '../../src/ui/i18n.js';
import de from './de.js';
import it from './it.js';
import pt from './pt.js';

// « pt » est du portugais du Brésil (docs/LANGUAGES_1530.md).
export const PREPARED = Object.freeze({
  de: Object.freeze({ nativeName: 'Deutsch', messages: de }),
  it: Object.freeze({ nativeName: 'Italiano', messages: it }),
  pt: Object.freeze({ nativeName: 'Português (Brasil)', messages: pt }),
});

export function installPreparedLocales() {
  for (const [code, entry] of Object.entries(PREPARED)) registerPreparedLocale(code, entry);
}

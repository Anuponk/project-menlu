// Test only: lets a Node process see chapters III to X as published, without changing
// the repository. `node --import ./scripts/expansion-published-loader.mjs test.mjs`
// answers the three files of the publication switch with a preview built from the
// staged content. LUMEN_EXPANSION_PREVIEW lists the chapters (default: 3).
import { registerHooks } from 'node:module';
import { EXPANSION_FILES, expansionPublicationFiles } from './publish-expansion.mjs';

let files = null;
const preview = () =>
  (files ??= expansionPublicationFiles({
    chapters: (process.env.LUMEN_EXPANSION_PREVIEW || '3').split(',').map(Number),
  }));

registerHooks({
  load(url, context, nextLoad) {
    const key = Object.keys(EXPANSION_FILES).find((name) =>
      url.endsWith('/' + EXPANSION_FILES[name]),
    );
    if (!key) return nextLoad(url, context);
    return { format: 'json', shortCircuit: true, source: JSON.stringify(preview()[key]) };
  },
});

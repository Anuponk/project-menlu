// #1175: how many distinct experiences does a set of grids really hold?
// Offline audit. Reads the canonical catalogue, never writes content.
//   node scripts/catalogue-diversity-audit.mjs            summary on stdout
//   node scripts/catalogue-diversity-audit.mjs --write    refresh docs/validation/catalogue-diversity-1175.{json,md}
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import {
  SIMILARITY_THRESHOLDS,
  SQUARE_SYMMETRIES,
  alignGrids,
  canonicalSignature,
  compareGrids,
  deductionProfile,
  exactSignature,
  relabelTerritories,
  transformGrid,
  transformSolution,
} from './grid-similarity.mjs';

const histogram = (values) => {
  const counts = {};
  for (const value of values) counts[value] = (counts[value] || 0) + 1;
  return counts;
};

/**
 * Compares every pair of same-size grids. `quests` need `id`, `reg`, `sol`;
 * `packId`, `constellationId` and `ordinal` refine the report when present.
 */
export function auditDiversity(quests, { thresholds = SIMILARITY_THRESHOLDS, closest = 40 } = {}) {
  const profiles = new Map(quests.map((q) => [q.id, deductionProfile(q.reg)]));
  const parent = new Map(quests.map((q) => [q.id, q.id]));
  const find = (id) => {
    while (parent.get(id) !== id) {
      parent.set(id, parent.get(parent.get(id)));
      id = parent.get(id);
    }
    return id;
  };
  const twins = new Map(quests.map((q) => [q.id, { exact: 0, symmetric: 0, near: 0 }]));
  const sizes = {},
    pairs = [];
  for (const size of [...new Set(quests.map((q) => q.reg.length))].sort((a, b) => a - b)) {
    const group = quests.filter((q) => q.reg.length === size),
      cells = [],
      kinds = { exact: 0, symmetric: 0, near: 0, distinct: 0 };
    for (let i = 0; i < group.length; i++)
      for (let j = i + 1; j < group.length; j++) {
        const a = group[i],
          b = group[j],
          result = compareGrids(a, b, {
            profileA: profiles.get(a.id),
            profileB: profiles.get(b.id),
            thresholds,
          });
        cells.push(result.differingCells);
        kinds[result.kind]++;
        if (result.kind === 'distinct') continue;
        twins.get(a.id)[result.kind]++;
        twins.get(b.id)[result.kind]++;
        parent.set(find(a.id), find(b.id));
        pairs.push({ a, b, ...result });
      }
    sizes[size] = {
      grids: group.length,
      pairs: cells.length,
      kinds,
      differingCells: histogram(cells),
    };
  }
  const families = new Map();
  for (const q of quests) {
    const root = find(q.id);
    if (!families.has(root)) families.set(root, []);
    families.get(root).push(q.id);
  }
  const clusters = [...families.values()]
    .filter((ids) => ids.length > 1)
    .sort((a, b) => b.length - a.length);
  const duplicateGroups = (signature) => {
    const groups = new Map();
    for (const q of quests) {
      const key = q.reg.length + ':' + signature(q.reg);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(q.id);
    }
    return [...groups.values()].filter((ids) => ids.length > 1);
  };
  const exactGroups = duplicateGroups(exactSignature),
    symmetricGroups = duplicateGroups(canonicalSignature);
  const copied = (q) => twins.get(q.id).exact + twins.get(q.id).symmetric > 0,
    close = (q) => twins.get(q.id).near > 0;
  const byPack = {};
  for (const q of quests) {
    const row = (byPack[q.packId ?? 'unknown'] ??= {
      grids: 0,
      withDuplicate: 0,
      withNearDuplicate: 0,
      unaffected: 0,
    });
    row.grids++;
    if (copied(q)) row.withDuplicate++;
    if (close(q)) row.withNearDuplicate++;
    if (!copied(q) && !close(q)) row.unaffected++;
  }
  // The #640 filter compared relabelled signatures cell by cell, without
  // pairing territories: one moved cell can rename every later territory.
  const positional = (a, b) => {
    const x = canonicalSignature(a.reg).split(','),
      y = canonicalSignature(b.reg).split(',');
    return x.reduce((sum, value, i) => sum + (value !== y[i]), 0);
  };
  const different = pairs.filter((p) => p.differingCells > 0),
    veryClose = different.filter((p) => p.differingCells < 6);
  const ranked = [...different].sort(
    (x, y) =>
      x.differingCells - y.differingCells ||
      y.combined - x.combined ||
      x.a.id.localeCompare(y.a.id),
  );
  const strip = ({ a, b, ...rest }) => ({ a: a.id, b: b.id, ...rest });
  return {
    thresholds,
    grids: quests.length,
    sizes,
    duplicates: {
      exactGroups,
      symmetricGroups,
      redundantByExactCopy: exactGroups.reduce((sum, ids) => sum + ids.length - 1, 0),
      redundantBySymmetry: symmetricGroups.reduce((sum, ids) => sum + ids.length - 1, 0),
    },
    nearDuplicates: {
      pairs: pairs.filter((p) => p.kind === 'near').length,
      gridsWithDuplicate: quests.filter(copied).length,
      gridsWithNearDuplicate: quests.filter(close).length,
      gridsUnaffected: quests.filter((q) => !copied(q) && !close(q)).length,
      sameConstellationPairs: pairs.filter(
        (p) => p.a.constellationId && p.a.constellationId === p.b.constellationId,
      ).length,
      consecutiveQuestPairs: pairs.filter(
        (p) => Number.isInteger(p.a.ordinal) && Math.abs(p.a.ordinal - p.b.ordinal) === 1,
      ).length,
      underSixCells: veryClose.length,
      underSixCellsMissedByPositionalFilter: veryClose.filter((p) => positional(p.a, p.b) >= 6)
        .length,
    },
    families: {
      distinct: families.size,
      clusters: clusters.length,
      largestCluster: clusters[0]?.length ?? 0,
      clusterSizes: histogram(clusters.map((ids) => ids.length)),
    },
    byPack,
    closestPairs: ranked.slice(0, closest).map(strip),
  };
}

const LETTERS = 'ABCDEFGHIJ';
/** Text picture of a pair after alignment: `*` is a guardian, lower case a cell that changes territory. */
export function renderPair(a, b) {
  const n = a.reg.length,
    alignment = alignGrids(a, b),
    symmetry = SQUARE_SYMMETRIES.find((s) => s.id === alignment.symmetry),
    left = relabelTerritories(a.reg),
    image = relabelTerritories(transformGrid(b.reg, symmetry)),
    solution = transformSolution(b.sol, symmetry);
  // Name the territories of the image after the ones they overlap most.
  const overlap = Array.from({ length: n }, () => Array(n).fill(0));
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) overlap[image[r][c]][left[r][c]]++;
  const names = Array(n).fill(null),
    taken = new Set();
  const order = overlap
    .flatMap((row, from) => row.map((count, to) => ({ from, to, count })))
    .sort((x, y) => y.count - x.count || x.from - y.from || x.to - y.to);
  for (const { from, to } of order)
    if (names[from] === null && !taken.has(to)) {
      names[from] = to;
      taken.add(to);
    }
  const right = image.map((row) => row.map((value) => names[value]));
  const picture = (grid, sol, other, r) =>
    Array.from({ length: n }, (_, c) => {
      const letter = LETTERS[grid[r][c]],
        moved = other && other[r][c] !== grid[r][c];
      return (moved ? letter.toLowerCase() : letter) + (sol[r] === c ? '*' : ' ');
    }).join('');
  return Array.from({ length: n }, (_, r) =>
    (picture(left, a.sol, null, r) + '  |  ' + picture(right, solution, left, r)).trimEnd(),
  ).join('\n');
}

function markdown(report, quests, baseline, packNames) {
  const byId = new Map(quests.map((q) => [q.id, q])),
    near = report.nearDuplicates,
    t = report.thresholds,
    lines = [];
  const percent = (value) => ((100 * value) / report.grids).toFixed(1).replace('.', ',') + ' %';
  const table = (head, rows) => {
    lines.push('| ' + head.join(' | ') + ' |', '|' + '---|'.repeat(head.length));
    for (const row of rows) lines.push('| ' + row.join(' | ') + ' |');
    lines.push('');
  };
  lines.push(
    '# Diversité du Ciel réel — point de départ (#1175)',
    '',
    'Rapport produit par `node scripts/catalogue-diversity-audit.mjs --write` sur le catalogue canonique',
    `publié (${baseline}). Le catalogue n’est pas modifié : ce rapport sert de référence pour le`,
    'Chapitre II. Les grilles sont comparées deux à deux à taille égale, après le meilleur alignement',
    'parmi les huit symétries du carré et le meilleur appariement des territoires (les couleurs et les',
    'identifiants ne comptent pas).',
    '',
    '## Résultat',
    '',
    `- **${report.grids} grilles, ${report.families.distinct} familles.** Une grille rejoint la famille de toute grille dont`,
    `  elle est la copie ou le quasi-doublon ; ${report.families.clusters} familles comptent deux grilles ou plus et la`,
    `  plus grande en réunit ${report.families.largestCluster}. Le regroupement se fait de proche en proche : deux grilles d’une`,
    '  même famille peuvent être éloignées l’une de l’autre.',
    `- **${report.duplicates.redundantBySymmetry} grilles sont la copie d’une autre** par rotation ou miroir (dont`,
    `  ${report.duplicates.redundantByExactCopy} sans aucune transformation), en ${report.duplicates.symmetricGroups.length} groupes.`,
    `- **${near.gridsWithNearDuplicate} grilles (${percent(near.gridsWithNearDuplicate)}) ont au moins un quasi-doublon** ;`,
    `  ${near.gridsUnaffected} (${percent(near.gridsUnaffected)}) n’ont ni copie ni quasi-doublon.`,
    `- ${near.pairs} paires de quasi-doublons ; ${near.sameConstellationPairs} paires proches ou identiques dans une même`,
    `  constellation, ${near.consecutiveQuestPairs} entre deux quêtes consécutives.`,
    `- ${near.underSixCells} paires diffèrent de moins de six cases ; ${near.underSixCellsMissedByPositionalFilter} d’entre elles passent le`,
    '  contrôle historique « au moins six cases d’écart entre signatures » (#640), qui compare les',
    '  signatures position par position sans apparier les territoires.',
    '',
    '## Seuils retenus',
    '',
    'Trois mesures, prises dans le même alignement :',
    '',
    '- **découpage** : part des cases qui gardent leur territoire ;',
    '- **gardiens** : part des gardiens posés sur la même case ;',
    '- **profil de déduction** : similarité (Jaccard pondéré) entre les techniques utilisées (verrouillage,',
    '  adjacence, paires, triplets), le nombre de déductions avant le premier gardien, la profondeur du',
    '  premier gardien et la plus longue chaîne, lus par `lumen-logic-v1` sur l’orientation canonique.',
    '',
    `Une paire est un quasi-doublon si le découpage seul atteint **${t.layout}** (trois cases sur quatre`,
    `identiques), ou si le score combiné ${t.weights.layout} × découpage + ${t.weights.guardians} × gardiens + ${t.weights.profile} × profil`,
    `atteint **${t.combined}**. Les deux seuils sont placés dans le creux qui sépare, en 8×8, les grilles`,
    'dérivées les unes des autres des grilles construites indépendamment (répartition ci-dessous). Ils',
    's’appliquent tels quels aux nouveaux packs, entre eux et face au Ciel réel ; ils ne doivent pas être',
    'assouplis pour atteindre un quota.',
    '',
    '## Par taille',
    '',
  );
  table(
    ['Taille', 'Grilles', 'Paires', 'Identiques', 'Par symétrie', 'Quasi-doublons', 'Distinctes'],
    Object.entries(report.sizes).map(([size, row]) => [
      size + '×' + size,
      row.grids,
      row.pairs,
      row.kinds.exact,
      row.kinds.symmetric,
      row.kinds.near,
      row.kinds.distinct,
    ]),
  );
  lines.push('Paires selon le nombre de cases à changer pour passer d’une grille à l’autre :', '');
  for (const [size, row] of Object.entries(report.sizes)) {
    if (row.pairs < 2) continue;
    const buckets = {};
    for (const [cells, count] of Object.entries(row.differingCells)) {
      const bucket = Math.floor(Number(cells) / 4) * 4;
      buckets[bucket] = (buckets[bucket] || 0) + count;
    }
    table(
      [size + '×' + size, ...Object.keys(buckets).map((b) => b + '–' + (Number(b) + 3))],
      [['paires', ...Object.values(buckets)]],
    );
  }
  lines.push('## Par aventure', '');
  table(
    ['Aventure', 'Grilles', 'Copie d’une autre', 'Avec quasi-doublon', 'Sans voisine proche'],
    Object.entries(report.byPack).map(([pack, row]) => [
      packNames[pack] ?? pack,
      row.grids,
      row.withDuplicate,
      row.withNearDuplicate,
      row.unaffected,
    ]),
  );
  lines.push(
    '## Paires les plus proches (revue visuelle)',
    '',
    'À gauche la première grille, à droite la seconde après alignement. Une lettre par territoire, `*`',
    'pour un gardien, une minuscule pour une case qui change de territoire.',
    '',
  );
  for (const pair of report.closestPairs.slice(0, 8))
    lines.push(
      `\`${pair.a}\` / \`${pair.b}\` — ${pair.differingCells} case(s) d’écart, ${pair.sharedGuardians} gardiens communs, profil ${pair.profile}, alignement \`${pair.symmetry}\``,
      '',
      '```',
      renderPair(byId.get(pair.a), byId.get(pair.b)),
      '```',
      '',
    );
  lines.push('## Filtres existants dans les pipelines de génération', '');
  table(
    ['Pipeline', 'Contrôle de doublon', 'Portée'],
    [
      [
        '`pack-generation-audit.mjs` (#98, `generate-pack.mjs`)',
        'chaîne exacte des territoires, sans symétrie ni renommage',
        'le pack en cours seulement',
      ],
      [
        '`generate-diverse-grids.mjs` (#340), `generate-iau-completion.mjs`',
        'signature canonique sur les huit symétries',
        '`CAT` et le catalogue précédent',
      ],
      [
        '`regenerate-logical-grids.mjs` (#640), `regenerate-mixed-difficulty.mjs`',
        'signature canonique, plus six cases d’écart entre signatures comparées position par position',
        'catalogue d’origine et grilles retenues',
      ],
    ],
  );
  lines.push(
    'Aucun de ces pipelines ne mesure la ressemblance après alignement et appariement des territoires,',
    'et celui de #98 ne voit ni les miroirs ni les rotations. Les nouveaux packs doivent passer par',
    '`scripts/grid-similarity.mjs`.',
    '',
  );
  return lines.join('\n');
}

async function cli() {
  const [{ canonicalQuestList }, { CONTENT_PACKS }] = await Promise.all([
    import('../src/campaign/canonical-quests.js'),
    import('../src/campaign/content.js'),
  ]);
  const packNames = Object.fromEntries(
    CONTENT_PACKS.map((pack) => [pack.id, pack.order + 1 + ' · ' + pack.displayName]),
  );
  const quests = canonicalQuestList(),
    started = Date.now(),
    report = auditDiversity(quests);
  console.log(
    JSON.stringify(
      {
        grids: report.grids,
        families: report.families,
        nearDuplicates: report.nearDuplicates,
        redundantBySymmetry: report.duplicates.redundantBySymmetry,
        byPack: report.byPack,
        seconds: Math.round((Date.now() - started) / 1000),
      },
      null,
      1,
    ),
  );
  if (process.argv.includes('--write')) {
    const target = 'docs/validation/catalogue-diversity-1175';
    fs.writeFileSync(target + '.json', JSON.stringify(report, null, 1) + '\n');
    fs.writeFileSync(
      target + '.md',
      markdown(report, quests, quests.length + ' quêtes', packNames),
    );
    console.log('Wrote ' + target + '.{json,md}');
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await cli();

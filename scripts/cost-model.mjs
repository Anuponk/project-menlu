#!/usr/bin/env node
// #1529: what Lumen would consume and cost with more players. A model to recalculate, not a forecast.
//   node scripts/cost-model.mjs [--mau 1000,10000,100000] [--json]
//   node scripts/cost-model.mjs --set daysPerPlayer=8 --set winsPerDay=30
// Contract, sources and unknowns: docs/COST_MODEL_1529.md. No network, no production access.
const MB = 1048576, GB = 1073741824;

// [low, middle, high]. `known`: measured (production aggregates or local test) · deduced · assumed.
export const ASSUMPTIONS = {
  accountShare: { v: [0.3, 0.5, 0.7], known: 'mesuré : 94 comptes, 43 invités', text: 'part des actifs avec un compte' },
  daysPerPlayer: { v: [3, 5, 10], known: 'mesuré : 268 journées pour 52 actifs', text: 'journées jouées par actif et par mois' },
  startsPerDay: { v: [1.5, 2.5, 4], known: 'supposé', text: 'démarrages par journée jouée' },
  winsPerDay: { v: [4, 12, 25], known: 'mesuré : 25 en moyenne, tirée par quelques joueurs ; médiane de 6 par mois', text: 'victoires par journée jouée' },
  startKb: { v: [6, 25, 120], known: 'mesuré en local (#1468) : 3 à 257 Ko', text: 'Ko lus par démarrage' },
  winKb: { v: [4, 10, 30], known: 'déduit de #1468', text: 'Ko lus par victoire (reçu, profil, classement)' },
  screenKb: { v: [4, 12, 30], known: 'supposé', text: 'Ko lus par journée (classements, défi, amis)' },
  winRowsKb: { v: [1.5, 2.3, 3], known: 'mesuré : 25 Mo pour 10 319 parties', text: 'Ko gardés en base par victoire' },
  accountKb: { v: [15, 40, 120], known: 'déduit : profil, droits, session, appareils', text: 'Ko gardés par compte' },
  newShare: { v: [0.2, 0.35, 0.5], known: 'supposé', text: 'part de nouveaux dans les actifs du mois' },
  mailsPerSignup: { v: [0.6, 1, 1.5], known: 'supposé : Google n’envoie rien', text: 'e-mails par compte créé' },
  pushShare: { v: [0.05, 0.15, 0.3], known: 'supposé', text: 'part des comptes avec notifications' },
  pushPerMonth: { v: [8, 15, 30], known: 'supposé', text: 'notifications par abonné et par mois' },
  siteMb: { v: [2, 5, 12], known: 'mesuré : 1,8 Mo la première visite ; les mises à jour quotidiennes rechargent les fichiers', text: 'Mo servis par o2switch par actif et par mois' },
  peakFactor: { v: [3, 5, 8], known: 'supposé', text: 'heure de pointe comparée à l’heure moyenne' },
};
// Read on 29/12/2026. Free: a hard limit. Pro: included, then the price of one more unit, in dollars.
export const OFFERS = {
  database: { unit: 'Mo', free: 500, pro: 8192, over: 0.125 / 1024 },
  egress: { unit: 'Go', free: 5, pro: 250, over: 0.09 },
  mau: { unit: 'actifs', free: 50000, pro: 100000, over: 0.00325 },
  functions: { unit: 'appels', free: 500000, pro: 2000000, over: 2 / 1e6 },
  mails: { unit: 'par jour', free: 300 },
};
export const PRO = 25;
// Shared with SoldeZen, today: 232,6 Mo, of which 123 Mo of old events that expire by the end of January.
export const PRESENT = { databaseMb: 232.6, expiringMb: 123, accounts: 94 };

export function estimate(mau, level, { set = {}, months = 12 } = {}) {
  const a = Object.fromEntries(Object.entries(ASSUMPTIONS).map(([k, x]) => [k, set[k] ?? x.v[level]]));
  const accounts = mau * a.accountShare, days = mau * a.daysPerPlayer, wins = days * a.winsPerDay;
  // Guests write their ranked wins too, but read no saved profile when they start.
  const egress = (days * a.startsPerDay * a.accountShare * a.startKb + wins * a.winKb + days * a.screenKb) * 1024 / GB;
  const monthly = (wins * a.winRowsKb + accounts * a.newShare * a.accountKb) / 1024;
  const signups = accounts * a.newShare, base = PRESENT.databaseMb - PRESENT.expiringMb;
  const use = {
    database: base + monthly * months, egress, mau, functions: accounts * a.pushShare * a.pushPerMonth / 20 + signups * 2 + 45000,
    mails: signups * a.mailsPerSignup / 30 * 2,
  };
  const over = Object.keys(OFFERS).filter((k) => use[k] > OFFERS[k].free);
  const pro = PRO + ['database', 'egress', 'mau', 'functions'].reduce((sum, k) => sum + Math.max(0, use[k] - OFFERS[k].pro) * OFFERS[k].over, 0);
  // Number of months before the free database is full, from today's size.
  const fullIn = monthly > 0 ? (OFFERS.database.free - base) / monthly : Infinity;
  const mailMonth = signups * a.mailsPerSignup;
  return { use, monthly, over, fullIn, wins, dollars: (over.some((k) => k !== 'mails') ? pro : 0) + (over.includes('mails') ? 9 * Math.max(1, mailMonth / 5000) ** 0.85 : 0),
    winsPerSecond: wins / 30 / 86400 * a.peakFactor, siteGb: mau * a.siteMb / 1024 };
}
// The first free limit met while the audience grows, for one level of assumptions.
export function firstLimit(level, options = {}) {
  for (let mau = 50; mau <= 200000; mau = Math.ceil(mau * 1.02)) { const e = estimate(mau, level, options); if (e.over.length) return { mau, limit: e.over[0] }; }
  return null;
}

if (process.argv[1]?.endsWith('cost-model.mjs')) {
  const at = (name, fallback) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback);
  const set = {};
  process.argv.forEach((x, i) => { if (x === '--set') { const [k, v] = process.argv[i + 1].split('='); if (!(k in ASSUMPTIONS) || !Number.isFinite(+v)) throw Error('--set : ' + Object.keys(ASSUMPTIONS).join(', ')); set[k] = +v; } });
  const list = at('--mau', '1000,10000,100000').split(',').map(Number), rows = list.map((mau) => [0, 1, 2].map((l) => estimate(mau, l, { set })));
  if (process.argv.includes('--json')) console.log(JSON.stringify({ list, rows, set }, null, 1));
  else {
    const f = (n) => (n >= 100 ? Math.round(n).toLocaleString('fr-FR') : n.toFixed(1).replace('.', ',')), range = (r, pick) => r.map((e) => f(pick(e))).join(' / ');
    const names = { database: 'base après 12 mois, Mo', egress: 'données lues, Go par mois', mau: 'actifs (Auth)', functions: 'appels de fonctions', mails: 'e-mails, jour de pointe' };
    console.log('Hypothèses basse / moyenne / haute · limites gratuites entre parenthèses\n');
    rows.forEach((r, i) => {
      console.log(`${list[i].toLocaleString('fr-FR')} actifs par mois`);
      for (const k of Object.keys(names)) console.log(`  ${(names[k] + ` (${OFFERS[k].free.toLocaleString('fr-FR')})`).padEnd(44)} ${range(r, (e) => e.use[k])}`);
      console.log(`  ${'victoires par seconde, heure de pointe'.padEnd(44)} ${range(r, (e) => e.winsPerSecond)}`);
      console.log(`  ${'servi par o2switch, Go par mois'.padEnd(44)} ${range(r, (e) => e.siteGb)}`);
      console.log(`  ${'base gratuite pleine dans, mois'.padEnd(44)} ${range(r, (e) => e.fullIn)}`);
      console.log(`  ${'dollars par mois'.padEnd(44)} ${range(r, (e) => e.dollars)}\n`);
    });
    for (const [l, name] of ['basse', 'moyenne', 'haute'].entries()) { const first = firstLimit(l, { set }); console.log(`Premier seuil, hypothèse ${name} : ${first ? `${names[first.limit]} vers ${first.mau.toLocaleString('fr-FR')} actifs` : 'aucun'}`); }
  }
}

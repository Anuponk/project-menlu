// Task class → model and reasoning effort, for Claude and Codex (#1451).
// The grid and its escalation rules are documented in docs/agents/ROUTING.md.
// Deterministic keyword signals only: when in doubt the higher class wins.
const CRITICAL=[
  [/migration|\bsql\b|supabase|rpc\b|lumen_[a-z_]+\(|schema|trigger|rls\b/i,'base ou migration'],
  [/cloud|synchro|sync\b|persist|sauvegard|outbox|restaur|hydrat|digest/i,'persistance cloud'],
  [/achat|purchase|premium|stripe|play billing|paiement|entitlement|wallet|monnaie|ticket d.or|receipt|reçu/i,'achats ou monnaie'],
  [/auth|connexion|sign.?in|compte invité|guest|erasure|suppression de compte|mot de passe/i,'compte ou auth'],
  [/progression|badge|récompense|reward|score public|réécrire un classement|records? historiques?|historical records?|acquisitions? historiques?/i,'progression ou historique'],
  [/production|prod\b|données? (?:de )?joueur|perte de données|data loss/i,'production ou données joueur'],
];
const STANDARD=[
  [/classement|ranking|podium|leaderboard/i,'affichage de classement'],
  [/bug|régression|regression|erreur|error|crash|bloqu|lent|timeout|ne s.affiche pas/i,'correction de bug'],
  [/ajout|nouveau|nouvelle|feature|évolution|option|écran|pop-?up|notification/i,'évolution'],
];
const LIGHT=[[/libellé|texte|wording|traduction|i18n|typo|couleur|marge|police|css|doc(?:umentation)?\b/i,'texte, style ou doc']];

export function classifyTask({text='',files=[],labels=[]}={}){
  const hay=`${text}\n${labels.join(' ')}`; // files are hypotheses: they only add the signal below
  const reasons=[];
  for(const [re,why] of CRITICAL)if(re.test(hay))reasons.push(why);
  if(files.slice(0,3).some(f=>/^supabase\/migrations|persistence\/|wallet|purchase|commerce/.test(f)))reasons.push('fichier sensible probable');
  if(reasons.length)return {level:'critical',reasons:[...new Set(reasons)]};
  for(const [re,why] of STANDARD)if(re.test(hay))reasons.push(why);
  if(reasons.length)return {level:'standard',reasons};
  for(const [re,why] of LIGHT)if(re.test(hay))reasons.push(why);
  if(reasons.length)return {level:'light',reasons};
  return {level:'standard',reasons:['classe incertaine : standard par défaut']};
}

export const ROUTES=Object.freeze({
  light:{claude:'modèle par défaut, effort bas ou moyen',codex:'modèle par défaut, model_reasoning_effort=low',reading:'fiche + fichiers probables, pas de doc complète'},
  standard:{claude:'modèle par défaut, effort moyen',codex:'modèle par défaut, model_reasoning_effort=medium',reading:'fiche + section du domaine (docs/agents/)'},
  critical:{claude:'modèle le plus capable disponible, effort élevé',codex:'modèle le plus capable disponible, model_reasoning_effort=high',reading:'AGENTS.md + docs/agents/<domaine>.md + contrats cités'},
});
export function routeFor(level){return ROUTES[level]||ROUTES.standard}

// Escalation: one step up, never down, on any of these signals.
export function escalate(level,{failures=0,uncertain=false,dataRisk=false}={}){
  if(dataRisk)return 'critical';
  if(failures>=2||uncertain)return level==='light'?'standard':'critical';
  return level;
}

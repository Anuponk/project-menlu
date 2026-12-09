// Single deterministic difficulty contract for all canonical quests.
// Derived from puzzle proof complexity, never from a mutable player rating.
import {logicalDifficultyTier,chapterIIDifficultyTier} from './logical-difficulty-bands.js';
export const DIFFICULTY_LABELS=Object.freeze(["Facile","Intermédiaire","Difficile","Avancé","Expert","Maître"]);
export function qualifyDifficulty(quest){
 if(quest?.logical?.version==='lumen-logic-v1'&&quest.logical.solved){
  const score=quest.logical.score;
  // #1175: the Imaginary Sky is read on its own scale (same measured score).
  // #1266: chapters III to X come from the same generator and are read on the same scale.
  if(/^(?:imaginary-adventure-|expansion-c)/.test(String(quest.packId??'')))return Object.freeze({label:DIFFICULTY_LABELS[[2,4,5][chapterIIDifficultyTier(score)]],score,version:'lumen-logic-v1',scale:'chapter-02',calibrated:false});
  const tier=logicalDifficultyTier(score);
  if(quest.logicalTier!==undefined&&quest.logicalTier!==tier)throw Error('Logical tier does not match measured score');
  const label=['Intermédiaire','Avancé','Expert','Maître'][tier];
  if(!label)throw Error('Missing audited logical tier');
  return Object.freeze({label,score,version:'lumen-logic-v1',calibrated:false});
 }
 const size=Number(quest?.size??quest?.reg?.length);
 const proof=Number(quest?.audit?.proofSteps);
 const rules=quest?.audit?.rules||{};
 const locked=Number(rules.locked)||0,group=Number(rules.group)||0;
 const regions=new Set((quest?.reg||[]).flat()).size;
 // Proof length and advanced deduction dominate; board size is secondary.
 // Missing historical proofs use a reproducible structural estimate.
 const hasProof=Number.isFinite(proof)&&proof>=0;
 const workload=hasProof?proof:Math.max(0,(size||6)*2+regions);
 const score=Math.round(workload+group*1.4+locked*0.7+Math.max(0,(size||6)-5)*3);
 const label=score<25?"Facile":score<45?"Intermédiaire":score<75?"Difficile":"Expert";
 return Object.freeze({label,score,version:"canonical-proof-v1",calibrated:hasProof});
}

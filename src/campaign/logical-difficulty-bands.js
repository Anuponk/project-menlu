// Fixed cutoffs of the audited logic-v1 score. These reproduce the initial
// revision's measured bands; a quest's Adventure never chooses its label.
export const LOGICAL_DIFFICULTY_THRESHOLDS=Object.freeze([133.5,140,149.25]);
export function logicalDifficultyTier(score){
 if(!Number.isFinite(score)||score<0)throw Error('Invalid logical difficulty score');
 return LOGICAL_DIFFICULTY_THRESHOLDS.filter(threshold=>score>=threshold).length;
}
// #1175, owner decision of 4 December 2026: Chapter II (the Imaginary Sky) has its own
// scale, calibrated on its 1,000 grids, because the Real Sky cutoffs would name three
// quarters of them « Maître ». Below 155: Difficile; from 155: Expert; from 185: Maître
// (301, 339 and 360 grids). The scale follows the sky, never one adventure.
export const CHAPTER_II_DIFFICULTY_THRESHOLDS=Object.freeze([155,185]);
export const CHAPTER_II_DIFFICULTY_LABELS=Object.freeze(['Difficile','Expert','Maître']);
export function chapterIIDifficultyTier(score){
 if(!Number.isFinite(score)||score<0)throw Error('Invalid logical difficulty score');
 return CHAPTER_II_DIFFICULTY_THRESHOLDS.filter(threshold=>score>=threshold).length;
}

// #1318 · What one attempt met of the mastery conditions, and what to do next.
// Presentation only: it reads the run the rules really evaluated (performanceAttempt)
// and whether that attempt qualified. It never decides a badge, and it never infers
// mastery from badges earned on other attempts.
import { BADGE_COOLDOWN_MS } from '../campaign/performance.js';

export const MASTERY_CONDITIONS = Object.freeze(['autonomy', 'noError', 'speed']);

// Whole keys, so the catalogue audit can follow each of them.
const CONDITION_LABELS = Object.freeze({
  autonomy: 'mastery.cond.autonomy',
  noError: 'mastery.cond.noError',
  speed: 'mastery.cond.speed',
});
const CONDITION_ADVICE = Object.freeze({
  autonomy: 'mastery.advice.autonomy',
  noError: 'mastery.advice.noError',
  speed: 'mastery.advice.speed',
});

// The name of one condition, with the real target of the speed criterion.
export function masteryConditionLabel(key, summary, t) {
  return t(CONDITION_LABELS[key], { seconds: summary?.targetSeconds ?? 60 });
}

// run: { autonomy, noError, speed, targetSeconds } of this attempt, or null when the
// attempt is not known yet (a victory still waiting for its confirmation).
// prior: the badges held before this attempt. cooldownMs: time left before a replay can
// qualify again, when known.
export function masteryAttemptSummary({ run = null, qualifying = false, prior = {}, cooldownMs = 0 } = {}) {
  if (!run) return null;
  const conditions = MASTERY_CONDITIONS.map((key) => ({ key, met: !!run[key] }));
  const missing = conditions.filter((condition) => !condition.met).map((condition) => condition.key);
  const admissible = !!qualifying;
  return {
    admissible,
    conditions,
    missing,
    // The three conditions on this one attempt, and an attempt that counts.
    mastered: admissible && !missing.length,
    // A weaker replay never removes what was earned.
    kept: !!prior?.mastery,
    targetSeconds: Number.isFinite(run.targetSeconds) ? run.targetSeconds : null,
    waitMinutes: !admissible && cooldownMs > 0 ? Math.ceil(cooldownMs / 60000) : 0,
    windowMinutes: BADGE_COOLDOWN_MS / 60000,
  };
}

// The sentence under the three conditions. Never a square of the solution.
export function masteryAttemptNote(summary, t) {
  if (!summary) return '';
  if (!summary.admissible)
    return (
      t('mastery.notAdmissible', { minutes: summary.windowMinutes }) +
      (summary.waitMinutes ? ' ' + t('badges.retryIn', { minutes: summary.waitMinutes }) + '.' : '') +
      (summary.kept ? ' ' + t('mastery.kept') : '')
    );
  if (summary.mastered) return t('mastery.mastered');
  // An aid also voids « Sans erreur »: say the aid, not an error that may not exist.
  const advice = summary.missing
    .filter((key) => key !== 'noError' || !summary.missing.includes('autonomy'))
    .map((key) => t(CONDITION_ADVICE[key], { seconds: summary.targetSeconds ?? 60 }));
  return (
    (summary.kept ? t('mastery.kept') + ' ' : '') +
    t('mastery.missing', { advice: advice.join(t('mastery.adviceJoin')) })
  );
}

// The single line shown under the five rewards. Its detail lives in the rules dialog.
export function masteryAttemptLine(summary, t) {
  if (!summary) return t('mastery.rulesLink');
  if (!summary.admissible) return t('mastery.line.notAdmissible');
  if (summary.mastered) return t('mastery.line.mastered');
  if (summary.kept) return t('mastery.line.kept');
  const conditions = summary.missing.map((key) => masteryConditionLabel(key, summary, t));
  return t('mastery.line.missing', { conditions: conditions.join(' · ') });
}

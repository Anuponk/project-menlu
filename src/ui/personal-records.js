import { createTranslator } from './i18n.js';

const fr = createTranslator().t;
import { validRecordTime } from '../campaign/personal-records.js';
import { officialRecordTime, officialResult } from '../campaign/official-time.js';
export function recordLabel(record, format, revision = 0, t = fr) {
  const best = officialRecordTime(record, revision);
  return validRecordTime(best) ? t('results.record', { time: format(best) }) : '';
}
// These catalogue lots replaced boards without resetting player acquisitions
// (#1226, #1229, and quest 5 of Adventure 1 in #1568).
export function inheritsQuestRecord(quest) {
  return (
    Number.isSafeInteger(quest?.previousGridRevision) &&
    ((quest.gridRevision === 3 && quest.previousGridRevision === 2) ||
      (quest.gridRevision === 4 && [0, 2].includes(quest.previousGridRevision)) ||
      (quest.gridRevision === 5 && quest.previousGridRevision === 1))
  );
}
export function questRecordTime(record, quest) {
  const best = officialRecordTime(record, quest?.gridRevision ?? 0);
  if (!inheritsQuestRecord(quest)) return best;
  const inherited = officialRecordTime(record, quest.previousGridRevision);
  if (!validRecordTime(inherited)) return best;
  return validRecordTime(best) ? Math.min(best, inherited) : inherited;
}
export function questRecordLabel(record, format, quest, t = fr) {
  const best = questRecordTime(record, quest);
  return validRecordTime(best) ? t('results.record', { time: format(best) }) : '';
}
export function renderRecordResult(
  element,
  previous,
  confirmed,
  facts,
  format,
  { reused = false, t = fr, quest = null } = {},
) {
  if (!element) return;
  const revision = facts?.timing?.gridRevision ?? 0;
  const selected =
    quest?.gridRevision === revision ||
    (inheritsQuestRecord(quest) && quest.previousGridRevision === revision)
      ? quest
      : null;
  const best = selected
    ? questRecordTime(confirmed, selected)
    : officialRecordTime(confirmed, revision);
  const before = selected
    ? questRecordTime(previous, selected)
    : officialRecordTime(previous, revision);
  const seconds = officialResult(facts).score;
  // A raw receipt, or a public ranking improvement, is not proof of a private record.
  const improved =
    !reused && !!facts.timing && best === seconds && (!validRecordTime(before) || seconds < before);
  const label = selected
    ? questRecordLabel(confirmed, format, selected, t)
    : recordLabel(confirmed, format, revision, t);
  element.hidden = !label;
  element.classList.toggle('personal-record-new', improved);
  const message = improved ? t('results.newRecord') : '';
  const delta = validRecordTime(best) && !!facts.timing ? seconds - best : null;
  element.textContent = [
    message,
    label,
    !message && delta !== null
      ? delta === 0
        ? t('results.equalRecord')
        : t('results.recordGap', { time: (delta > 0 ? '+' : '−') + format(Math.abs(delta)) })
      : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

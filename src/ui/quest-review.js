// #695: read-only "bilan" of a completed quest, shown on the shared victory
// surface (#682). It only reads saved progress: no reward, badge, time,
// ranking or progression is written, and no celebration effect is started.
import { REWARD_SLOTS } from './victory-celebration.js';
import { inheritsQuestRecord, questRecordLabel } from './personal-records.js';
import { createTranslator } from './i18n.js';

const fr = createTranslator().t;

export const NO_OFFICIAL_TIME = fr('results.noTime');

export function questReviewModel({ quest, completed = true, badges = {}, record = {}, lit = 0, count = 0, constellationName = '', format, t = fr }) {
  if (!quest) throw Error('Missing reviewed quest');
  const revision = quest.gridRevision ?? 0;
  const previous = quest.previousGridRevision;
  const historical = !inheritsQuestRecord(quest) && Number.isSafeInteger(previous) ? record.officialTimes?.[previous] : null;
  const currentLabel = questRecordLabel(record, format, quest, t);
  // A completed quest always owns its star; badges are the saved ones only.
  const slots = REWARD_SLOTS.map((slot) => ({
    ...slot,
    label: t('results.' + slot.key),
    state: completed && (slot.key === 'star' || badges?.[slot.key]) ? 'owned' : 'missing',
  }));
  return Object.freeze({
    questId: quest.id,
    revision,
    kicker: t('results.reviewQuest', { number: quest.ordinal }),
    title: constellationName || quest.constellationId,
    subtitle: completed ? t('results.bestForPuzzle') : t('results.questWaiting'),
    time: completed ? currentLabel || t('results.noTime') : t('results.ready'),
    historicalTime: completed && Number.isSafeInteger(historical) && historical >= 0
      ? t('results.historicalGridRecord', { time: format(historical) })
      : '',
    slots,
    lit,
    count,
  });
}

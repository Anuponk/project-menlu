// V2 daily play has its own local attempt slot. The normal engine and the V1 slot
// remain unchanged; direct consumers receive the selected key through the adapter.
export const CAMPAIGN_ATTEMPT_KEY = 'lumenActiveAttemptV1';
export function dailyAttemptKey(scope) {
  if (!scope) return CAMPAIGN_ATTEMPT_KEY;
  // #1547: a training duel against a companion never replaces the campaign attempt.
  if (scope.duel) {
    if (!/^[A-Za-z0-9_-]+$/.test(scope.owner ?? '') || !/^[a-f0-9-]{36}$/i.test(scope.duel))
      throw Error('Invalid duel attempt scope');
    return `${CAMPAIGN_ATTEMPT_KEY}:duel:${scope.owner}:${scope.duel}`;
  }
  if (!/^[A-Za-z0-9_-]+$/.test(scope.owner ?? '') || !/^\d{4}-\d{2}-\d{2}$/.test(scope.day ?? ''))
    throw Error('Invalid daily attempt scope');
  return `${CAMPAIGN_ATTEMPT_KEY}:daily:${scope.owner}:${scope.day}:${scope.archive ? 'archive' : scope.training ? 'training' : 'official'}`;
}
export function createDailyAttemptStorage(storage, getScope) {
  const key = () => dailyAttemptKey(getScope());
  const mapped = name => name.startsWith(CAMPAIGN_ATTEMPT_KEY)
    ? key() + name.slice(CAMPAIGN_ATTEMPT_KEY.length) : name;
  return {
    key,
    getItem: name => storage.getItem(mapped(name)),
    removeItem: name => storage.removeItem(mapped(name)),
    setItem(name, value) {
      const target = mapped(name);
      if (target !== name && name === CAMPAIGN_ATTEMPT_KEY) {
        const attempt = JSON.parse(value), scope = getScope();
        if (attempt.mode !== 'challenge' || attempt.challengeId !== scope.challengeId)
          throw Error('Daily attempt identity mismatch');
      }
      storage.setItem(target, value);
      if (target !== name && storage.getItem(target) !== value)
        throw Error('Daily attempt save unverified');
    },
  };
}

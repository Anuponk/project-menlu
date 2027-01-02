// #1606: how the Google Play review invitations go (docs/ANALYTICS_1606.md). Daily totals
// only: the server keeps no account, device or identifier, and never learns whether a review
// was written, because Google Play does not say. One call per action, at most once: nothing is
// stored or sent again, and a failure changes nothing for the player. Guests and accounts alike;
// silent for QA, without a session, and on a device that objected to audience measurement.
export const REVIEW_ACTIONS = Object.freeze([
  'native_asked', 'web_shown', 'web_play', 'web_declined', 'open_error', 'manual', 'muted',
]);

export function createStoreReviewMeter({ rpc, place, version, allowed = () => true }) {
  return function measure(action) {
    try {
      const where = place();
      if (!REVIEW_ACTIONS.includes(action) || !['android-app', 'android-browser'].includes(where) || !allowed()) return false;
      void Promise.resolve(
        rpc('lumen_store_review_signal', { p_action: action, p_place: where, p_version: String(version() || 'unknown').slice(0, 40) }),
      ).catch(() => {});
      return true;
    } catch {
      return false;
    }
  };
}

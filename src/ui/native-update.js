// #1510 · A way to the Play listing from « Mon espace » when the installed Android app
// is older than the version open to everyone. The launcher asks Google Play first, at a
// cold start (#845); this line is for a player who missed or postponed that offer. It
// never opens by itself and never shows in a browser, in the installed web app, on iOS or
// when the native version is unknown. `recommendedVersionCode` is raised by hand once a
// version is fully rolled out in production: a player is never sent to a missing update.
export const PLAY_LISTING = 'https://play.google.com/store/apps/details?id=com.nopuna.lumen';
export const POLICY_URL = '/src/android-update-policy.json';

export function nativeUpdateAvailable(where, nativeVersion, policy) {
  const installed = Number(String(nativeVersion || '').split('+')[1]);
  const recommended = policy?.recommendedVersionCode;
  return (
    where === 'android-app' &&
    Number.isInteger(installed) &&
    installed > 0 &&
    Number.isInteger(recommended) &&
    installed < recommended
  );
}

export function createNativeUpdate({ link, where, nativeVersion, load }) {
  let policy = null,
    reading = null;
  async function refresh() {
    if (!link) return false;
    if (where() !== 'android-app' || !nativeVersion) {
      link.hidden = true;
      return false;
    }
    // One read per visit, at the first opening of « Mon espace »; a failure is retried at
    // the next one and shows nothing.
    if (!policy) {
      reading ??= Promise.resolve()
        .then(load)
        .catch(() => null)
        .finally(() => {
          reading = null;
        });
      policy = await reading;
    }
    link.hidden = !nativeUpdateAvailable(where(), nativeVersion, policy);
    return !link.hidden;
  }
  return { refresh };
}

// Browser updates own only public asset caches, never player storage or Auth.
const CHECK_INTERVAL_MS = 5 * 60_000;
const RELOAD_RETRY_MS = 5_000;
// Only an ephemeral, public build label and timestamp; no player data.
const RELOAD_ATTEMPT_KEY = 'lumenPublicUpdateAttemptV1';
const BUILD_LABEL = /^\d+\.\d+\.\d+\+\d+ \u00b7 [a-f0-9]{7}$/;
export function setupAppUpdates({
  window,
  document,
  navigator,
  location,
  caches,
  console,
  appVersion,
  canReload = () => true,
}) {
  if ('serviceWorker' in navigator) {
    let reloading = false;
    let reloadPending = false;
    let reloadTarget = null;
    let reloadTimer = null;
    let workerCheck = null;
    let buildCheck = null;
    let previousServiceWorkerController = navigator.serviceWorker.controller;
    const updateStatus = (message) => {
      const node = document.getElementById('appUpdateStatus');
      if (node) node.textContent = message;
    };
    const activateWaitingWorker = (registration) => {
      if (registration.waiting) registration.waiting.postMessage({ type: 'SKIP_WAITING' });
    };
    const checkLumenUpdate = async ({ manual = false } = {}) => {
      try {
        if (manual) updateStatus('Recherche d’une mise à jour…');
        const registration = await navigator.serviceWorker.register('/sw.js', {
          updateViaCache: 'none',
        });
        await registration.update();
        activateWaitingWorker(registration);
        if (manual && !registration.waiting && !registration.installing)
          updateStatus('LUMEN est à jour · ' + appVersion());
        return registration;
      } catch (error) {
        console.warn('LUMEN service worker', error);
        if (manual) updateStatus('Impossible de vérifier la mise à jour.');
        return null;
      }
    };
    const isForegroundOnline = () =>
      document.visibilityState === 'visible' && navigator.onLine !== false;
    const recentAttempt = (target) => {
      try {
        const previous = JSON.parse(window.sessionStorage?.getItem(RELOAD_ATTEMPT_KEY) ?? 'null');
        const age = Date.now() - previous?.at;
        return previous?.target === target && age >= 0 && age < CHECK_INTERVAL_MS;
      } catch {
        return false;
      }
    };
    const rememberAttempt = (target) => {
      try {
        if (!window.sessionStorage) return false;
        window.sessionStorage.setItem(
          RELOAD_ATTEMPT_KEY,
          JSON.stringify({ target, at: Date.now() }),
        );
        return true;
      } catch {
        // Without a cross-reload guard, prefer a manual update to a loop.
        return false;
      }
    };
    const applyPendingUpdate = () => {
      window.clearTimeout(reloadTimer);
      reloadTimer = null;
      if (!reloadPending || reloading || !isForegroundOnline()) return;
      if (
        new URLSearchParams(location.search).has('code') ||
        location.hash.includes('access_token=') ||
        !canReload()
      ) {
        reloadTimer = window.setTimeout(applyPendingUpdate, RELOAD_RETRY_MS);
        return;
      }
      if (reloadTarget) {
        if (recentAttempt(reloadTarget)) {
          reloadPending = false;
          console.info?.('LUMEN update deferred: recent reload', reloadTarget);
          return;
        }
        if (!rememberAttempt(reloadTarget)) {
          reloadPending = false;
          console.info?.('LUMEN update deferred: reload guard unavailable', reloadTarget);
          return;
        }
        console.info?.('LUMEN update reload', appVersion(), reloadTarget);
      }
      reloading = true;
      location.reload();
    };
    const queueReload = (target = null) => {
      if (target) reloadTarget = target;
      reloadPending = true;
      applyPendingUpdate();
    };
    const checkPublishedBuild = async () => {
      const loaded = appVersion();
      if (!BUILD_LABEL.test(loaded)) return;
      try {
        // The release SHA also changes for a release whose sw.js is byte-identical.
        const response = await window.fetch('/build-info.json', {
          cache: 'no-store',
          signal: AbortSignal.timeout?.(15_000),
        });
        if (!response.ok) return;
        const { version, sha } = await response.json();
        if (typeof version !== 'string' || typeof sha !== 'string' || !/^[a-f0-9]{40}$/.test(sha))
          return;
        const published = version + ' \u00b7 ' + sha.slice(0, 7);
        if (BUILD_LABEL.test(published) && published !== loaded) {
          queueReload(published);
        } else if (published === loaded) {
          if (reloadTarget) {
            reloadTarget = null;
            reloadPending = false;
          }
          // A successful update clears its cooldown; a later explicit rollback
          // to a published commit can proceed normally.
          try {
            if (
              JSON.parse(window.sessionStorage?.getItem(RELOAD_ATTEMPT_KEY) ?? 'null')?.target ===
              loaded
            )
              window.sessionStorage?.removeItem(RELOAD_ATTEMPT_KEY);
          } catch {}
        }
      } catch {
        // Offline, interrupted or non-JSON deployment response. Retry on the next check.
      }
    };
    // #1187: once this release is loaded and still the published one, let the
    // worker keep its assets for the next starts. The worker verifies it alone.
    const pinLoadedRelease = () => {
      const loaded = appVersion();
      if (reloadTarget || reloadPending || reloading || !BUILD_LABEL.test(loaded)) return;
      navigator.serviceWorker.controller?.postMessage?.({ type: 'PIN_RELEASE', build: loaded });
    };
    const checkInBackground = () => {
      applyPendingUpdate();
      if (reloading || !isForegroundOnline()) return;
      if (!workerCheck)
        workerCheck = checkLumenUpdate().finally(() => {
          workerCheck = null;
        });
      if (!buildCheck)
        buildCheck = checkPublishedBuild().finally(() => {
          buildCheck = null;
        });
      return Promise.all([workerCheck, buildCheck]).then((results) => {
        pinLoadedRelease();
        return results;
      });
    };
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // First installation already serves this document's modules.
      const controller = navigator.serviceWorker.controller;
      const replacingController =
        previousServiceWorkerController &&
        controller &&
        controller !== previousServiceWorkerController;
      previousServiceWorkerController = controller;
      if (replacingController) queueReload();
    });
    if (document.readyState === 'complete') void checkInBackground();
    else window.addEventListener('load', checkInBackground);
    document.addEventListener('visibilitychange', checkInBackground);
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) return checkInBackground();
    });
    window.addEventListener('online', checkInBackground);
    window.setInterval(checkInBackground, CHECK_INTERVAL_MS);
    const forceUpdate = document.getElementById('forceAppUpdate');
    if (forceUpdate)
      forceUpdate.onclick = async () => {
        updateStatus('Mise à jour forcée…');
        if ('caches' in window)
          await caches
            .keys()
            .then((keys) =>
              Promise.all(
                keys
                  .filter((key) => key.startsWith('lumen-assets-'))
                  .map((key) => caches.delete(key)),
              ),
            );
        const registration = await checkLumenUpdate({ manual: true });
        if (registration?.waiting) {
          activateWaitingWorker(registration);
          return;
        }
        location.reload();
      };
  }
}

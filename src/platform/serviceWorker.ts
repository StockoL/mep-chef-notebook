/**
 * The service worker (Gus's own scope and caches, cacheId 'gus'): it keeps the
 * app available offline and fetches new versions in the background. It never
 * touches IndexedDB, so an update can't change the notebook.
 *
 * A new version takes over only when it can't interrupt anything, as in Mep:
 * within a few seconds of opening (nothing typed yet), or the next time the
 * app goes into the background. The page reloads once, quietly.
 */

import { registerSW } from 'virtual:pwa-register';

const JUST_OPENED_MS = 4000;

export function setUpServiceWorker(): void {
  if (!('serviceWorker' in navigator)) return;
  const openedAt = performance.now();
  let updateWaiting = false;

  const applyUpdate = registerSW({
    immediate: true,
    onNeedRefresh() {
      if (performance.now() - openedAt < JUST_OPENED_MS) void applyUpdate(true);
      else updateWaiting = true;
    },
    onRegisteredSW(_url, registration) {
      // iPhones rarely look for updates on their own: look whenever the app comes back.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void registration?.update();
      });
    },
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && updateWaiting) {
      updateWaiting = false;
      void applyUpdate(true);
    }
  });
}

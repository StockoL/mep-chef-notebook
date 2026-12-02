/**
 * Scroll continuity (D104, D124): one authority for where the main area is
 * scrolled after navigation.
 *
 * - Going forward to a new screen starts at its top.
 * - Returning restores where that screen was: browser history back or forward
 *   (iOS swipe-back in an installed web app is history back), and the in-app
 *   "Back to …" of a collection and detail (it calls markReturn()).
 * - Positions are kept per path, saved as the chef leaves a screen, and restored
 *   before the browser paints (the shell calls restoreScroll from a layout
 *   effect), so there is no visible jump to the top first.
 * - If the screen's content is still arriving (a live query), the position is
 *   re-applied as it grows, for up to 2 s, and never against the chef's own
 *   scrolling.
 *
 * Found on the iPhone at the S1 final check (2 Dec 2026): returning to the
 * Library put the list back at the top.
 */

const positions = new Map<string, number>();
/** When a return was announced; it applies only to a navigation that follows at once. */
let returnMarkedAt = -Infinity;

/** The next navigation is a return (history traversal, or an in-app "Back to …"). Lapses after 1 s,
 *  so a "Back to …" that changes no route can't turn a later, forward navigation into a return. */
export function markReturn(): void {
  returnMarkedAt = performance.now();
}

/** Call once before the app renders: a popstate marks a return before the router handles it. */
export function installScrollMemory(): void {
  addEventListener('popstate', markReturn);
}

/** Saves where `path` was scrolled to, as the chef leaves it. */
export function rememberScroll(path: string, top: number): void {
  positions.set(path, top);
}

/** Puts `scroller` where `path` was (when returning) or at the top (when going forward). */
export function restoreScroll(scroller: HTMLElement, path: string): void {
  const returning = performance.now() - returnMarkedAt < 1000;
  returnMarkedAt = -Infinity;
  const target = returning ? (positions.get(path) ?? 0) : 0;
  scroller.scrollTo({ top: target, behavior: 'instant' });
  if (target === 0 || scroller.scrollTop >= target - 1) return;

  // The content isn't tall enough yet: re-apply as it grows, until reached.
  const content = scroller.firstElementChild;
  if (!content) return;
  const observer = new ResizeObserver(() => {
    scroller.scrollTo({ top: target, behavior: 'instant' });
    if (scroller.scrollTop >= target - 1) stop();
  });
  const stop = () => {
    observer.disconnect();
    clearTimeout(timer);
    scroller.removeEventListener('wheel', stop);
    scroller.removeEventListener('touchstart', stop);
    scroller.removeEventListener('keydown', stop);
  };
  const timer = window.setTimeout(stop, 2000);
  observer.observe(content);
  scroller.addEventListener('wheel', stop, { passive: true });
  scroller.addEventListener('touchstart', stop, { passive: true });
  scroller.addEventListener('keydown', stop);
}

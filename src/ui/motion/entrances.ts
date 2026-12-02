/**
 * Arrivals (D125, GUS_DESIGN §6): when the chef opens a Library record or goes
 * back to the list, the content that arrives plays a short entrance: opacity and
 * a small slide, by Web Animations. The new screen is in the page, in place and
 * tappable, from its first frame; the animation starts from a MutationObserver
 * callback, so it begins before that frame is painted, and nothing waits on it
 * or is blocked by it.
 *
 * Never view transitions: S1.1 found that waiting for a frame inside one stalled
 * changes for about 4 s (the browser's view-transition timeout), and that taps
 * made while one played were lost (docs/gus/reports/S1.1-design-exploration.md).
 * Changes within a record (scale, formulation, revision) have no screen
 * animation; their own pressed and selected states acknowledge them.
 * Off with reduced motion.
 */

type Direction = 'forward' | 'back';

/** Links that move between Library records, and the list. */
const RECORD_LINKS = '.record-row, .recipe-line__what > a';

function durationMs(): number {
  const value = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--motion-base'));
  return Number.isFinite(value) ? value : 240;
}

/** The record beside the list, or the region now shown when one is shown at a time. */
function animateArrival(direction: Direction): void {
  const besideList = document.querySelector('.regions[data-wide="true"]');
  const target = besideList ? besideList.querySelector('.record') : document.querySelector('.regions__region:not([hidden])');
  if (!target) return;
  const from = besideList ? 'translateY(6px)' : `translateX(${direction === 'forward' ? 14 : -14}px)`;
  target.animate([{ opacity: 0.35, transform: from }, { opacity: 1, transform: 'none' }], { duration: durationMs(), easing: 'cubic-bezier(0.2, 0, 0, 1)' });
}

export function installEntrances(): void {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  document.addEventListener(
    'click',
    (event) => {
      if (!event.isTrusted || reduced.matches || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target as Element | null;
      const back = target?.closest('.regions__back');
      const link = back ? null : target?.closest<HTMLAnchorElement>(RECORD_LINKS);
      if (!back && !link) return;
      const direction: Direction = back || new URL(link!.href).pathname === '/library' ? 'back' : 'forward';
      const main = document.getElementById('main');
      if (!main) return;
      // The app handles the click as usual; the entrance starts on its first change to the page.
      const observer = new MutationObserver(() => {
        observer.disconnect();
        clearTimeout(stop);
        animateArrival(direction);
      });
      observer.observe(main, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'aria-current'] });
      const stop = window.setTimeout(() => observer.disconnect(), 1000);
    },
    { capture: true, passive: true },
  );
}

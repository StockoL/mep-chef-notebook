/**
 * S1.1 interface previews: a temporary, testing-only way to try three visual
 * treatments of the Library and recipe reader on the same notebook, beside the
 * current S1 interface. Not a theme setting: production builds never load this
 * (main.tsx imports it only outside production, and scripts/previews.ts swaps it
 * for an inert stub in production builds).
 *
 * - The choice lives in localStorage (`gus.dev.preview`, through the gus. helper);
 *   `?preview=a|b|c|current` on any URL sets it too, for quick switching on the desk.
 * - A chosen treatment sets <html data-preview="…"> and loads preview.css, whose rules
 *   are all scoped to that attribute, in three layers: type and colour (always),
 *   depth and controls ([data-pv-depth]) and motion ([data-pv-motion]).
 * - Switching reloads the page, so no screen ever mixes two treatments.
 *
 * Performance investigation (S1.1, testing-only switches in Testing tools):
 * - layers can be switched off one by one, to see which one costs what;
 * - "Motion off" stops every transition and animation, in any interface;
 * - transitions can run "as first built", to reproduce the original fault on a device;
 * - every tap is timed (perf.ts), in Current S1 too.
 */

import { readStored, removeStored, writeStored } from '../../../platform/storage';
import newsreaderLicence from './fonts/OFL-Newsreader.txt?url';
import sourceSerifLicence from './fonts/OFL-SourceSerif4.txt?url';
import { installInteractionTiming, markTransition } from './perf';

export const PREVIEWS = [
  { id: 'current', name: 'Current S1', summary: 'The interface as accepted at S1, for comparison.' },
  { id: 'a', name: 'A · Contemporary editorial', summary: 'Newsreader for reading; warm paper; hairlines and very soft depth.' },
  { id: 'a2', name: 'A′ · Editorial, refined', summary: 'A’s type and material, with the Library, recipe reader and navigation composed: the S1.1 direction under review.' },
  { id: 'b', name: 'B · Precision instrument', summary: 'DM Sans throughout; tabular figures; crisp edges; quick, firm controls.' },
  { id: 'c', name: 'C · Personal atelier', summary: 'Source Serif 4 titles; linen and paper lit from above; fluid motion.' },
] as const;

export type PreviewId = (typeof PREVIEWS)[number]['id'];

export const FONT_LICENCES = [
  { name: 'Newsreader (SIL Open Font License 1.1)', href: newsreaderLicence },
  { name: 'Source Serif 4 (SIL Open Font License 1.1)', href: sourceSerifLicence },
];

/** Diagnostic switches for the performance investigation. */
export interface PreviewDiagnostics {
  /** Layer 2: surfaces, elevation, controls. */
  depth: boolean;
  /** Layer 3: transitions, entrances, view transitions. */
  motion: boolean;
  /** No transition or animation anywhere, in any interface (including Current S1). */
  still: boolean;
  /** 'corrected' (default: non-blocking entrance animations) or 'original' (the first S1.1 build's view transitions, kept only to reproduce the fault). */
  transitions: 'corrected' | 'original';
}

const KEY = 'dev.preview';
const DIAGNOSTICS_KEY = 'dev.previewDiagnostics';
const DEFAULT_DIAGNOSTICS: PreviewDiagnostics = { depth: true, motion: true, still: false, transitions: 'corrected' };
const isPreview = (value: unknown): value is PreviewId => PREVIEWS.some((p) => p.id === value);

export function currentPreview(): PreviewId {
  const stored = readStored<unknown>(KEY, 'current');
  return isPreview(stored) ? stored : 'current';
}

export function previewDiagnostics(): PreviewDiagnostics {
  return { ...DEFAULT_DIAGNOSTICS, ...readStored<Partial<PreviewDiagnostics>>(DIAGNOSTICS_KEY, {}) };
}

function remember(id: PreviewId): void {
  if (id === 'current') removeStored(KEY);
  else writeStored(KEY, id);
}

/** Stores the choice and reloads, so the whole app starts in the chosen treatment. */
export function choosePreview(id: PreviewId): void {
  remember(id);
  location.reload();
}

export function chooseDiagnostics(change: Partial<PreviewDiagnostics>): void {
  writeStored(DIAGNOSTICS_KEY, { ...previewDiagnostics(), ...change });
  location.reload();
}

/** Run once at start-up, before the first render. */
export async function startPreview(): Promise<void> {
  const url = new URL(location.href);
  const asked = url.searchParams.get('preview');
  if (isPreview(asked)) {
    remember(asked);
    url.searchParams.delete('preview');
    history.replaceState(history.state, '', url);
  }
  const preview = isPreview(asked) ? asked : currentPreview();
  const diagnostics = previewDiagnostics();
  installInteractionTiming(preview);
  if (preview === 'current' && !diagnostics.still) return;
  await import('./preview.css');
  const root = document.documentElement;
  if (diagnostics.still) root.dataset.pvStill = '';
  if (preview === 'current') return;
  root.dataset.preview = preview;
  if (diagnostics.depth) root.dataset.pvDepth = '';
  if (diagnostics.motion && !diagnostics.still) {
    root.dataset.pvMotion = '';
    installTransitions(diagnostics.transitions);
  }
}

/* ---------- Spatial continuity ----------
 *
 * The fault found on the iPhone (about 4 s from tap to change), measured in
 * Chrome and desktop WebKit:
 * 1. The first build waited for an animation frame *inside* the view
 *    transition's update callback. While that callback runs the browser
 *    suspends rendering, so the frame never came; the browser gave up after its
 *    4 s view-transition timeout (TimeoutError) and only then showed the change.
 * 2. While any view transition plays, taps go to the document, not to the control
 *    under the finger: a tap during the slide was lost.
 *
 * The correction: no view transitions. The new screen is in the page, in place
 * and tappable, from the first frame; a short entrance animation (opacity and
 * transform only, Web Animations) plays on it, started from a MutationObserver
 * callback so it begins before that first frame is painted. Nothing waits on it
 * and nothing is blocked by it. In-page controls (scale, formulation, revision)
 * have no screen animation at all: they change instantly. Reduced motion, the
 * motion layer switched off, or "Motion off" mean no animation.
 */

type Direction = 'forward' | 'back';

const RECORD_LINKS = '.record-row, .recipe-line__what > a';
/** The first build also framed in-page controls; kept only for the "original" diagnostic. */
const ORIGINAL_LINKS = '.record-row, .recipe-line__what > a, .formulation-card, .scale-control > a, .history-list a';

function durationMs(): number {
  const value = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--pv-dur'));
  return Number.isFinite(value) ? value : 200;
}

/** Plays the arrival of the record (desk) or the region now shown (phones). Never delays or blocks anything. */
function animateArrival(direction: Direction): void {
  const wide = document.querySelector('.regions[data-wide="true"]');
  const target = wide ? document.querySelector('.regions[data-wide="true"] .record') : document.querySelector('.regions__region:not([hidden])');
  if (!target) return;
  const from = wide ? 'translateY(6px)' : `translateX(${direction === 'forward' ? 14 : -14}px)`;
  target.animate([{ opacity: 0.35, transform: from }, { opacity: 1, transform: 'none' }], { duration: durationMs(), easing: 'cubic-bezier(0.2, 0, 0, 1)' });
  markTransition('animated');
}

function installEntrances(): void {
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
      // The app handles the click as usual; the animation starts on its first change to the page.
      markTransition('start');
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

/** The first S1.1 build, unchanged: view transitions that wait for frames inside the update callback. Diagnostic only. */
function original(direction: Direction, update: () => void): void {
  const root = document.documentElement;
  root.dataset.pvDirection = direction;
  markTransition('start');
  const transition = document.startViewTransition(async () => {
    markTransition('update');
    update();
    const started = performance.now();
    await new Promise(requestAnimationFrame);
    while (performance.now() - started < 150) {
      const main = document.getElementById('main');
      if (!main || !main.textContent?.includes('Opening…')) break;
      await new Promise(requestAnimationFrame);
    }
    markTransition('updated');
  });
  transition.ready.then(
    () => markTransition('ready'),
    (error: unknown) => markTransition('error', error instanceof Error ? error.name : String(error)),
  );
  void transition.finished.finally(() => {
    markTransition('finished');
    delete root.dataset.pvDirection;
  });
}

function installOriginalTransitions(): void {
  if (typeof document.startViewTransition !== 'function') return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  document.addEventListener(
    'click',
    (event) => {
      // Our own re-dispatched click (below) is the app's to handle.
      if (!event.isTrusted || reduced.matches || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target as Element | null;
      const back = target?.closest('.regions__back');
      if (back) {
        event.stopImmediatePropagation();
        event.preventDefault();
        original('back', () => (back as HTMLButtonElement).dispatchEvent(new MouseEvent('click', { bubbles: true })));
        return;
      }
      const link = target?.closest<HTMLAnchorElement>(ORIGINAL_LINKS);
      if (!link || !link.href || link.target || link.origin !== location.origin) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const goingToList = new URL(link.href).pathname === '/library';
      original(goingToList ? 'back' : 'forward', () => {
        history.pushState(null, '', link.href);
        dispatchEvent(new PopStateEvent('popstate', { state: null }));
      });
    },
    { capture: true },
  );
}

function installTransitions(mode: PreviewDiagnostics['transitions']): void {
  if (mode === 'original') installOriginalTransitions();
  else installEntrances();
}

export { clearInteractionRecords, interactionReport } from './perf';

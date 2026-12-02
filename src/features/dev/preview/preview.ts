/**
 * S1.1 interface previews: a temporary, testing-only way to try three visual
 * treatments of the Library and recipe reader on the same notebook, beside the
 * current S1 interface. Not a theme setting: production builds never load this
 * (main.tsx imports it only when DEPLOYMENT isn't 'production').
 *
 * - The choice lives in localStorage (`gus.dev.preview`, through the gus. helper); `?preview=a|b|c|current`
 *   on any URL sets it too, for quick switching on the desk.
 * - A chosen treatment sets <html data-preview="…"> and loads preview.css, whose
 *   rules are all scoped to that attribute. "current" loads nothing.
 * - Switching reloads the page, so no screen ever mixes two treatments.
 * - Spatial continuity: with a treatment chosen and motion allowed, opening and
 *   leaving Library records and changing the scale run as view transitions.
 */

import { readStored, removeStored, writeStored } from '../../../platform/storage';
import newsreaderLicence from './fonts/OFL-Newsreader.txt?url';
import sourceSerifLicence from './fonts/OFL-SourceSerif4.txt?url';

export const PREVIEWS = [
  { id: 'current', name: 'Current S1', summary: 'The interface as accepted at S1, for comparison.' },
  { id: 'a', name: 'A · Contemporary editorial', summary: 'Newsreader for reading; warm paper; hairlines and very soft depth.' },
  { id: 'b', name: 'B · Precision instrument', summary: 'DM Sans throughout; tabular figures; crisp edges; quick, firm controls.' },
  { id: 'c', name: 'C · Personal atelier', summary: 'Source Serif 4 titles; linen and paper lit from above; fluid motion.' },
] as const;

export type PreviewId = (typeof PREVIEWS)[number]['id'];

export const FONT_LICENCES = [
  { name: 'Newsreader (SIL Open Font License 1.1)', href: newsreaderLicence },
  { name: 'Source Serif 4 (SIL Open Font License 1.1)', href: sourceSerifLicence },
];

const KEY = 'dev.preview';
const isPreview = (value: unknown): value is PreviewId => PREVIEWS.some((p) => p.id === value);

export function currentPreview(): PreviewId {
  const stored = readStored<unknown>(KEY, 'current');
  return isPreview(stored) ? stored : 'current';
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
  if (preview === 'current') return;
  await import('./preview.css');
  document.documentElement.dataset.preview = preview;
  installTransitions();
}

/* ---------- Spatial continuity ---------- */

type Direction = 'forward' | 'back';

/** Waits for the app to draw the new screen: a frame, then until nothing says "Opening…" (at most 150 ms). */
async function drawn(): Promise<void> {
  const started = performance.now();
  await new Promise(requestAnimationFrame);
  while (performance.now() - started < 150) {
    const main = document.getElementById('main');
    if (!main || !main.textContent?.includes('Opening…')) break;
    await new Promise(requestAnimationFrame);
  }
}

function transition(direction: Direction, update: () => void): void {
  const root = document.documentElement;
  root.dataset.pvDirection = direction;
  const done = document.startViewTransition(async () => {
    update();
    await drawn();
  });
  void done.finished.finally(() => delete root.dataset.pvDirection);
}

/** Links whose navigation keeps its place visually: records, back, scale and formulation choices. */
const CONTINUOUS = '.record-row, .recipe-line__what > a, .formulation-card, .scale-control > a, .history-list a';

function installTransitions(): void {
  if (typeof document.startViewTransition !== 'function') return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  document.addEventListener(
    'click',
    (event) => {
      // Our own re-dispatched click (below) is the app's to handle.
      if (!event.isTrusted || reduced.matches || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target as Element | null;

      // Back to library (phones): the app handles the click; we only frame it.
      const back = target?.closest('.regions__back');
      if (back) {
        event.stopImmediatePropagation();
        event.preventDefault();
        transition('back', () => (back as HTMLButtonElement).dispatchEvent(new MouseEvent('click', { bubbles: true })));
        return;
      }

      const link = target?.closest<HTMLAnchorElement>(CONTINUOUS);
      if (!link || !link.href || link.target || link.origin !== location.origin) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const goingToList = new URL(link.href).pathname === '/library';
      transition(goingToList ? 'back' : 'forward', () => {
        history.pushState(null, '', link.href);
        dispatchEvent(new PopStateEvent('popstate', { state: null }));
      });
    },
    { capture: true },
  );
}

/**
 * Interaction timing (S1.1 performance investigation; testing builds only).
 * Records, for each tap or click, measured on the device itself:
 * - feedback: the first change to the page after the press (a pressed state,
 *   a new screen, new text) — what the eye can first see;
 * - drawn: the first frame after that change (approximates "on screen");
 * - longest block: the longest delay of a 10 ms heartbeat timer during the
 *   interaction, i.e. the main thread being busy;
 * - view transition stages, when one ran: update called, update done, ready,
 *   finished, or the error that ended it (a TimeoutError means the browser gave up).
 * Everything stays in memory on this device; "Copy" puts it on the clipboard.
 */

export interface InteractionRecord {
  at: string;
  target: string;
  interfaceName: string;
  feedbackMs: number | null;
  drawnMs: number | null;
  longestBlockMs: number;
  transition: Record<string, number | string> | null;
}

const records: InteractionRecord[] = [];
let active: { start: number; record: InteractionRecord; observer: MutationObserver; heartbeat: number; lastBeat: number; done: number } | null = null;
let interfaceName = 'current';

function describe(target: EventTarget | null): string {
  const el = target instanceof Element ? target.closest('a, button, summary, input, select, label, [role="tab"]') ?? target : null;
  if (!el) return 'page';
  const text = (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 28);
  const cls = el.classList[0] ? `.${el.classList[0]}` : '';
  return `${el.tagName.toLowerCase()}${cls}${text ? ` “${text}”` : ''}`;
}

function finish(): void {
  if (!active) return;
  active.observer.disconnect();
  clearInterval(active.heartbeat);
  clearTimeout(active.done);
  records.unshift(active.record);
  records.length = Math.min(records.length, 40);
  active = null;
}

function begin(event: Event): void {
  finish();
  const start = performance.now();
  const record: InteractionRecord = { at: new Date().toLocaleTimeString('en-GB'), target: describe(event.target), interfaceName, feedbackMs: null, drawnMs: null, longestBlockMs: 0, transition: null };
  const observer = new MutationObserver(() => {
    if (!active || record.feedbackMs !== null) return;
    record.feedbackMs = Math.round(performance.now() - start);
    requestAnimationFrame(() => {
      if (record.drawnMs === null) record.drawnMs = Math.round(performance.now() - start);
    });
  });
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
  const state = { start, record, observer, heartbeat: 0, lastBeat: start, done: 0 };
  state.heartbeat = window.setInterval(() => {
    const now = performance.now();
    record.longestBlockMs = Math.max(record.longestBlockMs, Math.round(now - state.lastBeat - 10));
    state.lastBeat = now;
  }, 10);
  // An interaction is over after 6 s, or at the next press.
  state.done = window.setTimeout(finish, 6000);
  active = state;
}

/** Called by preview.ts around a view transition. */
export function markTransition(stage: string, value?: string): void {
  if (!active) return;
  const t = active.record.transition ?? (active.record.transition = {});
  t[stage] = value ?? Math.round(performance.now() - active.start);
}

export function installInteractionTiming(name: string): void {
  interfaceName = name;
  document.addEventListener('pointerdown', begin, { capture: true, passive: true });
  // Keyboard activation counts too.
  document.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ' ? begin(e) : undefined), { capture: true, passive: true });
}

export function interactionRecords(): readonly InteractionRecord[] {
  return records;
}

export function clearInteractionRecords(): void {
  records.length = 0;
}

export function interactionReport(): string {
  return records
    .map((r) => {
      const vt = r.transition ? ` | transition ${Object.entries(r.transition).map(([k, v]) => `${k} ${v}`).join(', ')}` : '';
      return `${r.at} [${r.interfaceName}] ${r.target} | feedback ${r.feedbackMs ?? '–'} ms | drawn ${r.drawnMs ?? '–'} ms | longest block ${r.longestBlockMs} ms${vt}`;
    })
    .join('\n');
}

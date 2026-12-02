/**
 * TEMPORARY, testing builds only: the safe-area investigation's experiments
 * (DEVICE_CHECKS.md §6). Each is opt-in from Testing tools, sets a token on
 * <html data-shell-experiment="…">, and is styled in shell.css. Production
 * builds never apply them. Removed when the investigation is concluded.
 *
 * - banner-below: the testing banner sits under the header, to tell blurring
 *   that follows the element from blurring that follows the screen position.
 * - sticky-top: the banner and header become position: sticky at the top (no
 *   visual change: the shell itself never scrolls), to test whether a qualifying
 *   fixed or sticky top element makes iOS paint a solid colour instead of its
 *   top-edge blur (third-party reading of WebKit; not established).
 */

import { DEPLOYMENT } from '../../config/deployment';
import { readStored, writeStored } from '../../platform/storage';

export const SHELL_EXPERIMENTS = ['banner-below', 'sticky-top'] as const;
export type ShellExperiment = (typeof SHELL_EXPERIMENTS)[number];

const KEY = 'dev.shellExperiments';

export function shellExperiments(): ShellExperiment[] {
  if (DEPLOYMENT === 'production') return [];
  const stored = readStored<unknown>(KEY, []);
  return Array.isArray(stored) ? stored.filter((e): e is ShellExperiment => (SHELL_EXPERIMENTS as readonly string[]).includes(e as string)) : [];
}

/** Stores the experiments and reloads, so the whole page is laid out (and sampled by iOS) afresh. */
export function chooseShellExperiments(experiments: ShellExperiment[]): void {
  writeStored(KEY, experiments);
  location.reload();
}

/** Call once before the first render. */
export function applyShellExperiments(): void {
  const active = shellExperiments();
  if (active.length) document.documentElement.dataset.shellExperiment = active.join(' ');
}

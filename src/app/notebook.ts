/**
 * The working notebook: this deployment's database (src/config/deployment.ts),
 * opened once for the app. Tests open their own databases instead.
 */

import { workingDatabaseName } from '../config/deployment';
import { ensureNotebook } from '../data/records';
import { GusDatabase } from '../data/schema';

export const notebook = new GusDatabase(workingDatabaseName());

/**
 * What happens while the notebook's storage version changes (D136):
 * - `blocked`: this build needs a newer storage version, and another window (an
 *   older Gus, still open) holds the notebook. The upgrade waits; the chef is told
 *   to close the other window. Nothing is changed until it can be done safely.
 * - `replaced`: a newer Gus in another window is upgrading the notebook. This window
 *   closes its connection at once, so it can never go on with an older reading of
 *   newer records, and asks to be reloaded.
 */
export type StorageEvent = 'blocked' | 'replaced';

/** Opens the notebook and makes sure it has its identity. Call once at start-up. */
export async function startNotebook(onEvent: (event: StorageEvent) => void = () => {}): Promise<void> {
  notebook.on('blocked', () => onEvent('blocked'));
  notebook.on('versionchange', () => {
    notebook.close();
    onEvent('replaced');
    return false;
  });
  await notebook.open();
  await ensureNotebook(notebook);
}

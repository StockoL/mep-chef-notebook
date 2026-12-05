/**
 * The working notebook: this deployment's database (src/config/deployment.ts),
 * opened once for the app. Tests open their own databases instead.
 */

import { workingDatabaseName } from '../config/deployment';
import { ensureNotebook } from '../data/records';
import { GusDatabase, SCHEMA_VERSION } from '../data/schema';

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

/** The notebook was last opened by a newer Gus: this build won't use it, so it can't misread it (D136). */
export class NewerNotebookError extends Error {
  constructor(readonly found: number) {
    super(`This notebook was opened by a newer version of Gus (storage ${found}; this version understands up to ${SCHEMA_VERSION}).`);
  }
}

/**
 * Refuses a database newer than this build understands (D136). Dexie would open it
 * anyway: when its declared version is lower than the installed one, it reopens at the
 * installed version if the tables it knows are there (found against the S2 builds,
 * 5 Dec 2026). So the check is ours, made right after opening, before anything is read.
 */
export function assertCompatible(db: GusDatabase): void {
  // The version actually opened (native IndexedDB counts in tens), not the one declared.
  const found = Math.floor((db.backendDB()?.version ?? db.verno * 10) / 10);
  if (found > SCHEMA_VERSION) {
    db.close();
    throw new NewerNotebookError(found);
  }
}

/** Opens the notebook and makes sure it has its identity. Call once at start-up. */
export async function startNotebook(onEvent: (event: StorageEvent) => void = () => {}): Promise<void> {
  notebook.on('blocked', () => onEvent('blocked'));
  notebook.on('versionchange', () => {
    notebook.close();
    onEvent('replaced');
    return false;
  });
  await notebook.open();
  assertCompatible(notebook);
  await ensureNotebook(notebook);
}

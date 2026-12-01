/**
 * The working notebook: this deployment's database (src/config/deployment.ts),
 * opened once for the app. Tests open their own databases instead.
 */

import { workingDatabaseName } from '../config/deployment';
import { ensureNotebook } from '../data/records';
import { GusDatabase } from '../data/schema';

export const notebook = new GusDatabase(workingDatabaseName());

/** Opens the notebook and makes sure it has its identity. Call once at start-up. */
export async function startNotebook(): Promise<void> {
  await notebook.open();
  await ensureNotebook(notebook);
}

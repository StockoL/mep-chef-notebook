import { db, ensureBuiltIns } from './db';
import { readUnreadSteps } from './steps';
import { checkPersistence } from './storage';

/** Runs once each time the app opens. */
export async function startData(): Promise<void> {
  // A copy handed to another device changes nothing (DECISION 71).
  if (!db.readOnly) {
    await ensureBuiltIns();
    await readUnreadSteps();
  }
  await checkPersistence();
}

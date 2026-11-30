/**
 * Handing the notebook to another device (Phase 14, DECISION 71).
 *
 * Until there's sync, each browser holds its own copy (DECISIONS 27). To work
 * at a desk and then go back to the phone without losing edits, there's one
 * live copy at a time:
 * - "Move my notebook to another device" exports everything, then (once the
 *   file is saved) locks this copy: read-only, with a banner saying when it
 *   moved;
 * - importing that file on the other device makes that copy the live one;
 * - moving it back is the same, the other way; importing here unlocks it.
 * "Use this copy anyway" unlocks without importing, after a warning.
 *
 * The lock belongs to this device, not the notebook: it's kept in
 * localStorage, so it's never in an export and never travels with the file.
 */

import { recordBackup } from './backup';
import { db as appDb, type MepDatabase } from './db';
import { exportData } from './exportData';
import { nowTimestamp } from './ids';

const KEY = 'mep.handover';

/** Where the lock is kept: localStorage in the app, a stand-in in tests. */
export type DeviceStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface Handover {
  /** When this copy was handed over. */
  movedAt: string;
}

const listeners = new Set<() => void>();

/** Called when the lock changes (for the banner). */
export function onHandoverChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function deviceStore(): DeviceStore | null {
  return typeof localStorage === 'undefined' ? null : localStorage;
}

/** This copy's lock, or null when it's the live one. */
export function getHandover(store: DeviceStore | null = deviceStore()): Handover | null {
  const raw = store?.getItem(KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Handover;
  } catch {
    return null;
  }
}

/** On start: a copy handed over stays read-only. */
export function applyHandover(database: MepDatabase = appDb, store: DeviceStore | null = deviceStore()): void {
  database.readOnly = getHandover(store) !== null;
}

/** Step 1 of moving: the file to take to the other device (the whole notebook). */
export function exportForHandover(database: MepDatabase = appDb): Promise<Uint8Array> {
  return exportData(database);
}

/** Step 2, once the file is saved: it counts as a backup, then this copy is locked. */
export async function lockThisCopy(database: MepDatabase = appDb, store: DeviceStore | null = deviceStore()): Promise<Handover> {
  await recordBackup(database);
  const handover: Handover = { movedAt: nowTimestamp() };
  store?.setItem(KEY, JSON.stringify(handover));
  database.readOnly = true;
  listeners.forEach((l) => l());
  return handover;
}

/**
 * This copy is live again: after importing the notebook here, or when the
 * chef chooses "Use this copy anyway" (the two copies then drift apart).
 */
export function unlockThisCopy(database: MepDatabase = appDb, store: DeviceStore | null = deviceStore()): void {
  store?.removeItem(KEY);
  database.readOnly = false;
  listeners.forEach((l) => l());
}

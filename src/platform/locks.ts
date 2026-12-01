/**
 * Exclusive locks across tabs and background work (GUS_ARCHITECTURE §8.3,
 * §8.6): import, restore and garbage collection never run at the same time.
 * Uses the Web Locks API; where it's missing (tests, very old browsers) a
 * lock within this page is used instead, which still orders work in one tab.
 * Whether Web Locks are reliable on installed iOS PWAs is V-11, checked on a device.
 */

import { STORAGE_PREFIX } from '../config/deployment';

export type LockName = 'notebook-write' | 'media-gc';

const local = new Map<string, Promise<unknown>>();

export async function withLock<T>(name: LockName, work: () => Promise<T>): Promise<T> {
  const full = `${STORAGE_PREFIX}${name}`;
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  if (locks?.request) return locks.request(full, { mode: 'exclusive' }, work) as Promise<T>;
  const previous = local.get(full) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(work);
  local.set(full, next);
  try {
    return await next;
  } finally {
    if (local.get(full) === next) local.delete(full);
  }
}

/** True if the browser provides Web Locks (shown in Settings → About, and checked on devices). */
export function hasWebLocks(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.locks?.request === 'function';
}

/**
 * localStorage and sessionStorage, always under the `gus.` prefix
 * (GUS_ARCHITECTURE §2). The only file allowed to touch either: a guard test
 * fails if any other source file does. Storage can be blocked or full; every
 * call is safe and falls back quietly.
 */

import { STORAGE_PREFIX } from '../config/deployment';

type Area = 'local' | 'session';

function area(which: Area): Storage | null {
  try {
    return which === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

/** "resume" → "gus.resume". A name already carrying the prefix is refused, so keys never double up. */
export function storageKey(name: string): string {
  if (name.startsWith(STORAGE_PREFIX)) throw new Error(`Give the name without the prefix: "${name}"`);
  return `${STORAGE_PREFIX}${name}`;
}

export function readStored<T>(name: string, fallback: T, which: Area = 'local'): T {
  const raw = area(which)?.getItem(storageKey(name));
  if (raw == null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeStored(name: string, value: unknown, which: Area = 'local'): void {
  try {
    area(which)?.setItem(storageKey(name), JSON.stringify(value));
  } catch {
    /* full or blocked: not kept, nothing breaks */
  }
}

export function removeStored(name: string, which: Area = 'local'): void {
  try {
    area(which)?.removeItem(storageKey(name));
  } catch {
    /* blocked */
  }
}

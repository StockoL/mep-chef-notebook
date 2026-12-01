/**
 * Asking the browser to keep Gus's storage (GUS_ARCHITECTURE §13): persist()
 * and estimate(). A grant makes eviction less likely; it never replaces a
 * backup. Behaviour on installed iOS PWAs is checked on a device (V-11).
 */

export interface StorageState {
  supported: boolean;
  persisted: boolean | null;
  usage: number | null;
  quota: number | null;
}

export async function storageState(): Promise<StorageState> {
  const storage = typeof navigator !== 'undefined' ? navigator.storage : undefined;
  if (!storage?.persisted) return { supported: false, persisted: null, usage: null, quota: null };
  const [persisted, estimate] = await Promise.all([storage.persisted(), storage.estimate?.() ?? Promise.resolve({} as StorageEstimate)]);
  return { supported: true, persisted, usage: estimate.usage ?? null, quota: estimate.quota ?? null };
}

/** Asks for persistent storage. Returns whether it's granted. */
export async function requestPersistence(): Promise<boolean> {
  const storage = typeof navigator !== 'undefined' ? navigator.storage : undefined;
  if (!storage?.persist) return false;
  try {
    return await storage.persist();
  } catch {
    return false;
  }
}

import { liveQuery } from 'dexie';
import { useEffect, useState } from 'preact/hooks';

/**
 * Reads data and re-reads it whenever the tables it read change (Dexie
 * liveQuery), as in Mep. The query must only read: no writes inside.
 * `undefined` while loading.
 */
export function useLiveQuery<T>(query: () => Promise<T>, deps: unknown[] = []): T | undefined {
  const [value, setValue] = useState<T | undefined>(undefined);
  useEffect(() => {
    const subscription = liveQuery(query).subscribe({ next: setValue, error: (error: unknown) => console.error(error) });
    return () => subscription.unsubscribe();
  }, deps);
  return value;
}

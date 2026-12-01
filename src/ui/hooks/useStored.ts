import { useEffect, useState } from 'preact/hooks';
import { readStored, writeStored } from '../../platform/storage';

/**
 * A device preference kept under `gus.<name>` (src/platform/storage.ts), shared
 * by every screen that reads it and kept in step across tabs. For preferences
 * of this device only (the current kitchen, the list last open); anything that
 * belongs to the notebook is a record instead.
 */
export function useStored<T>(name: string, fallback: T): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => readStored(name, fallback));
  useEffect(() => {
    const changed = (event: Event) => {
      const detail = (event as CustomEvent<{ name: string }>).detail;
      if (event.type === 'storage' || detail?.name === name) setValue(readStored(name, fallback));
    };
    window.addEventListener('storage', changed);
    window.addEventListener('gus:stored', changed);
    return () => {
      window.removeEventListener('storage', changed);
      window.removeEventListener('gus:stored', changed);
    };
  }, [name]);
  const set = (next: T) => {
    writeStored(name, next);
    setValue(next);
    window.dispatchEvent(new CustomEvent('gus:stored', { detail: { name } }));
  };
  return [value, set];
}

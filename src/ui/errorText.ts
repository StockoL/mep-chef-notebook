import { isReadOnlyError } from '../data/db';
import { ListError } from '../data/lists';

/**
 * What to tell the chef when something couldn't be saved: the data layer's
 * own words for a rule (ListError), why a copy handed to another device
 * refuses changes (DECISION 71), or the screen's fallback.
 */
export function errorText(error: unknown, fallback: string): string {
  if (error instanceof ListError) return error.message;
  if (isReadOnlyError(error)) return 'This copy is read-only: your notebook moved to another device.';
  return fallback;
}

/**
 * Removes media bytes nothing refers to (GUS_ARCHITECTURE §8.3), inside the
 * same lock as import, restore and other notebook-wide writes, so collection
 * never runs while one of them is in progress in any tab.
 */

import { collectUnreferencedBlobs } from '../../data/mediaStore';
import type { GusDatabase } from '../../data/schema';
import { withLock } from '../../platform/locks';

export function collectGarbage(db: GusDatabase): Promise<string[]> {
  return withLock('notebook-write', () => collectUnreferencedBlobs(db));
}

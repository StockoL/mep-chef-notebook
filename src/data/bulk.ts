/**
 * Changing several library items at once (Phase 14, DT2): a type, a tag,
 * the kitchen, workplace or own. One Undo puts every item back as it was.
 */

import { db as appDb, type MepDatabase } from './db';
import { getVariationInUse } from './library';
import type { Snapshot } from './snapshot';
import { NO_KITCHEN_ID, type Id, type KitchenId } from './types';

export type BulkChange =
  | { kind: 'type'; typeId: Id | null }
  | { kind: 'add-tag'; tagId: Id }
  | { kind: 'remove-tag'; tagId: Id }
  | { kind: 'kitchen'; kitchenId: KitchenId | null }
  | { kind: 'workplace'; workplace: boolean };

function withTag(tagIds: Id[], change: BulkChange): Id[] {
  if (change.kind === 'add-tag') return tagIds.includes(change.tagId) ? tagIds : [...tagIds, change.tagId];
  if (change.kind === 'remove-tag') return tagIds.filter((t) => t !== change.tagId);
  return tagIds;
}

/**
 * Dishes: tags, kitchen, workplace. Returns the snapshot for Undo and how
 * many actually changed.
 */
export async function bulkUpdateDishes(ids: Id[], change: BulkChange, database: MepDatabase = appDb): Promise<{ snapshot: Snapshot; changed: number }> {
  return database.transaction('rw', database.dishes, database.media, async () => {
    const before = (await database.dishes.bulkGet(ids)).filter((d) => d !== undefined);
    let changed = 0;
    for (const dish of before) {
      const next =
        change.kind === 'add-tag' || change.kind === 'remove-tag'
          ? { tagIds: withTag(dish.tagIds, change) }
          : change.kind === 'kitchen'
            ? { kitchenId: change.kitchenId && change.kitchenId !== NO_KITCHEN_ID ? change.kitchenId : null }
            : change.kind === 'workplace'
              ? { workplace: change.workplace }
              : null;
      if (!next || Object.entries(next).every(([k, v]) => JSON.stringify((dish as unknown as Record<string, unknown>)[k]) === JSON.stringify(v))) continue;
      await database.dishes.update(dish.id, next);
      // Marking a dish workplace makes its photo workplace; Undo and unmarking never loosen it (DECISION 76).
      if (change.kind === 'workplace' && change.workplace && dish.platingPhotoId) await database.media.update(dish.platingPhotoId, { workplace: true });
      changed++;
    }
    return { snapshot: { dishes: before }, changed };
  });
}

/**
 * Components: type and tags on the component; workplace on the recipe in use
 * in this kitchen (DECISION 72).
 */
export async function bulkUpdateComponents(ids: Id[], change: BulkChange, kitchenId: KitchenId, database: MepDatabase = appDb): Promise<{ snapshot: Snapshot; changed: number }> {
  return database.transaction('rw', database.components, database.variations, database.versions, async () => {
    const before = (await database.components.bulkGet(ids)).filter((c) => c !== undefined);
    const snapshot: Snapshot = { components: before };
    let changed = 0;
    for (const component of before) {
      if (change.kind === 'workplace') {
        const variation = await getVariationInUse(component.id, kitchenId, database);
        if (!variation || variation.workplace === change.workplace) continue;
        (snapshot.variations ??= []).push(variation);
        await database.variations.update(variation.id, { workplace: change.workplace });
        changed++;
        continue;
      }
      const next = change.kind === 'type' ? { typeId: change.typeId } : change.kind === 'add-tag' || change.kind === 'remove-tag' ? { tagIds: withTag(component.tagIds, change) } : null;
      if (!next || Object.entries(next).every(([k, v]) => JSON.stringify((component as unknown as Record<string, unknown>)[k]) === JSON.stringify(v))) continue;
      await database.components.update(component.id, next);
      changed++;
    }
    return { snapshot, changed };
  });
}

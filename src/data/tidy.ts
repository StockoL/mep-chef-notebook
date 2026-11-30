/**
 * Tidy one-ingredient components (Phase 13, DECISION 68): Library → ••• →
 * "Tidy one-ingredient components". Lists components that may be used as an
 * ingredient directly instead ("Basil" with no method, one line of basil),
 * and converts one at a time when the chef says so. Never automatic, never
 * "convert all", always with Undo.
 *
 * What may be offered is decided in src/core/dishes/artificial.ts; this file
 * gathers what's known about each component and does the conversion.
 */

import { eligibility, type ComponentFacts } from '../core/dishes/artificial';
import { mentionedIds } from '../core/techniques/mentions';
import { db as appDb, type MepDatabase } from './db';
import { createIngredient, deleteUnusedIngredients, getVariationInUse } from './library';
import { getSetting, setSetting } from './settings';
import { restoreSnapshot, type Snapshot } from './snapshot';
import type { Component, Id, KitchenId } from './types';

const KEPT_KEY = 'tidy.kept';

export interface TidyCandidate {
  component: Component;
  /** "no method, one ingredient: basil, on 2 dishes". */
  reason: string;
  /** The ingredient its dish lines would use ("Basil"). */
  ingredientName: string;
  dishCount: number;
  /** What would still use the component afterwards, so it would stay: "the Fish section list". */
  stillUsedBy: string[];
}

/** Everything about one component that eligibility needs. */
async function factsFor(component: Component, kitchenId: KitchenId, database: MepDatabase): Promise<ComponentFacts> {
  const id = component.id;
  const variations = await database.variations.where('componentId').equals(id).toArray();
  const versions = await database.versions.where('variationId').anyOf(variations.map((v) => v.id)).toArray();
  const versionIds = versions.map((v) => v.id);
  const inUse = await getVariationInUse(id, kitchenId, database);
  const lines = inUse?.currentVersionId ? await database.lines.where('versionId').equals(inUse.currentVersionId).sortBy('order') : [];
  const techniques = await database.techniques.toArray();
  const stepKey = (k: string | null) => Boolean(k?.startsWith(`${id}|`));
  const [steps, usedIn, notes, batches, timings, partRuns, sheetItems, waste, rules, items] = await Promise.all([
    database.steps.where('versionId').anyOf(versionIds).count(),
    database.lines.where('componentId').equals(id).count(),
    database.notes.filter((n) => n.links.some((l) => (l.kind === 'component' && l.id === id) || (l.kind === 'variation' && variations.some((v) => v.id === l.id)))).count(),
    database.batches.where('componentId').equals(id).count(),
    database.timings.filter((t) => stepKey(t.stepKey)).count(),
    database.partRuns.filter((r) => stepKey(r.stepKey)).count(),
    database.sheetItems.where('componentId').equals(id).count(),
    database.wasteEntries.filter((w) => w.componentId === id).count(),
    database.houseRules.filter((r) => r.componentId === id).count(),
    database.sectionItems.where('componentId').equals(id).toArray(),
  ]);
  const names = new Map((await database.ingredients.bulkGet(lines.map((l) => l.ingredientId ?? ''))).map((row, i) => [lines[i]!.id, row?.name ?? null]));
  return {
    name: component.name,
    hasMethod: steps > 0,
    lines: lines.map((l) => ({
      ingredientName: l.ingredientId ? (names.get(l.id) ?? null) : null,
      isComponent: Boolean(l.componentId),
      prepNote: l.prepNote,
      prepNoteIsTechnique: mentionedIds(l.prepNote, techniques).length > 0,
    })),
    usedInComponents: usedIn,
    history: {
      // Any change after it was made, a rename included.
      edited: component.updatedAt !== component.createdAt,
      versions: versions.length,
      variations: variations.length,
      notes,
      batches,
      timings,
      partRuns,
      sheetItems,
      wasteEntries: waste,
      variationNote: variations.some((v) => v.note.trim() !== ''),
      aliases: component.aliases.length,
    },
    houseRules: rules,
    parItems: items.filter((i) => i.par).length,
  };
}

/** What else, after converting its dish lines, would still use a component (so it stays). */
async function stillUsedBy(componentId: Id, database: MepDatabase): Promise<string[]> {
  const items = await database.sectionItems.where('componentId').equals(componentId).toArray();
  const sections = await database.sections.bulkGet(items.map((i) => i.sectionId));
  return [...new Set(sections.map((s) => (s ? `the ${s.name} section list` : 'a section list')))];
}

/** The components the chef may tidy, A–Z, leaving out the ones they chose to keep. */
export async function listTidyCandidates(kitchenId: KitchenId, database: MepDatabase = appDb): Promise<TidyCandidate[]> {
  const kept = new Set((await getSetting<Id[]>(KEPT_KEY, database)) ?? []);
  const lines = await database.dishComponents.toArray();
  const out: TidyCandidate[] = [];
  for (const component of await database.components.orderBy('name').toArray()) {
    if (kept.has(component.id)) continue;
    const dishCount = new Set(lines.filter((l) => l.componentId === component.id).map((l) => l.dishId)).size;
    if (dishCount === 0) continue;
    const verdict = eligibility(await factsFor(component, kitchenId, database));
    if (!verdict.offer) continue;
    const ingredientName = verdict.kind === 'one-ingredient' ? verdict.ingredientName : component.name;
    const on = `on ${dishCount} ${dishCount === 1 ? 'dish' : 'dishes'}`;
    const reason = verdict.kind === 'empty' ? `empty: no recipe yet, ${on}` : `no method, one ingredient: ${ingredientName.toLowerCase()}, ${on}`;
    out.push({ component, reason, ingredientName, dishCount, stillUsedBy: await stillUsedBy(component.id, database) });
  }
  return out;
}

/** "Keep as a component": remembered, and hidden from the list. */
export async function keepAsComponent(componentId: Id, database: MepDatabase = appDb): Promise<void> {
  const kept = (await getSetting<Id[]>(KEPT_KEY, database)) ?? [];
  if (!kept.includes(componentId)) await setSetting(KEPT_KEY, [...kept, componentId], database);
}

export interface TidyResult {
  /** Everything changed or removed, for Undo. */
  snapshot: Snapshot;
  /** An ingredient made for an empty component ("Basil"), removed again on Undo if nothing uses it. */
  createdIngredientId: Id | null;
  /** The component is gone from the Library (nothing else used it). */
  removed: boolean;
  /** Otherwise, what still uses it. */
  stillUsedBy: string[];
  dishLines: number;
}

/**
 * "Use basil directly": every dish line pointing at the component becomes an
 * ingredient line with the same amount, order and prep note, and In prep not
 * decided; its section assignments move with it (same line). Then, if
 * nothing else refers to the component, it's removed. Refused unless the
 * component may be offered (checked again here). One Undo puts it all back.
 */
export async function useIngredientDirectly(componentId: Id, kitchenId: KitchenId, database: MepDatabase = appDb): Promise<TidyResult> {
  const component = await database.components.get(componentId);
  if (!component) throw new Error('That component no longer exists.');
  const verdict = eligibility(await factsFor(component, kitchenId, database));
  if (!verdict.offer) throw new Error(`“${component.name}” can’t be tidied: ${verdict.why}.`);

  const variation = await getVariationInUse(componentId, kitchenId, database);
  const recipeLine = verdict.kind === 'one-ingredient' && variation?.currentVersionId ? (await database.lines.where('versionId').equals(variation.currentVersionId).toArray())[0] : undefined;
  const before = new Set((await database.ingredients.toArray()).map((i) => i.id));
  const ingredientId = recipeLine?.ingredientId ?? (await createIngredient(component.name, database));
  const createdIngredientId = before.has(ingredientId) ? null : ingredientId;
  // A product chosen on the recipe line is one of this ingredient's: the dish keeps it.
  const productId = recipeLine?.productId ?? null;

  return database.transaction('rw', database.tables, async () => {
    const dishComponents = await database.dishComponents.where('componentId').equals(componentId).toArray();
    const menuSectionAssignments = await database.menuSectionAssignments.where('dishLineId').anyOf(dishComponents.map((l) => l.id)).toArray();
    for (const line of dishComponents) {
      await database.dishComponents.update(line.id, { componentId: null, ingredientId, productId, inPrep: null });
    }
    for (const a of menuSectionAssignments) await database.menuSectionAssignments.update(a.id, { componentId: null, ingredientId });

    const snapshot: Snapshot = { dishComponents, menuSectionAssignments };
    const users = await stillUsedBy(componentId, database);
    if (users.length === 0) {
      const variations = await database.variations.where('componentId').equals(componentId).toArray();
      const versions = await database.versions.where('variationId').anyOf(variations.map((v) => v.id)).toArray();
      const lines = await database.lines.where('versionId').anyOf(versions.map((v) => v.id)).toArray();
      await database.components.delete(componentId);
      await database.variations.bulkDelete(variations.map((v) => v.id));
      await database.versions.bulkDelete(versions.map((v) => v.id));
      await database.lines.bulkDelete(lines.map((l) => l.id));
      Object.assign(snapshot, { components: [component], variations, versions, lines });
    }
    return { snapshot, createdIngredientId, removed: users.length === 0, stillUsedBy: users, dishLines: dishComponents.length };
  });
}

/** Undo a tidy: the component, its recipe, its dish lines and assignments exactly as they were. */
export async function undoTidy(result: TidyResult, database: MepDatabase = appDb): Promise<void> {
  await restoreSnapshot(result.snapshot, database);
  if (result.createdIngredientId) await deleteUnusedIngredients([result.createdIngredientId], database);
}

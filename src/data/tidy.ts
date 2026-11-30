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

import { eligibility, type ComponentFacts, type Eligibility } from '../core/dishes/artificial';
import { mentionedIds } from '../core/techniques/mentions';
import { db as appDb, type MepDatabase } from './db';
import { createIngredient, deleteUnusedIngredients, getVariationInUse } from './library';
import { getSetting, setSetting } from './settings';
import { restoreSnapshot, type Snapshot } from './snapshot';
import type { Component, Id, KitchenId } from './types';

const KEPT_KEY = 'tidy.kept';

export interface TidyCandidate {
  component: Component;
  /**
   * 'likely': only an ingredient as far as Mep can tell. 'check': empty, but
   * its name sounds made here ("Chive oil"); the chef says if it's bought in.
   */
  group: 'likely' | 'check';
  /** "no method, one ingredient: basil, on 2 dishes". */
  reason: string;
  /** The ingredient its dish lines would use ("Basil"). */
  ingredientName: string;
  /** The prep note its lines would get, from a cut in the name ("chopped"), or ''. */
  prepNote: string;
  dishCount: number;
  /** Other recipes using it, whose lines become the ingredient too. */
  recipeCount: number;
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
    recipesUsing(id, database),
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

/** How many other components' recipes (any version) use this one. */
async function recipesUsing(componentId: Id, database: MepDatabase): Promise<number> {
  const lines = await database.lines.where('componentId').equals(componentId).toArray();
  const versions = await database.versions.bulkGet([...new Set(lines.map((l) => l.versionId))]);
  const variations = await database.variations.bulkGet([...new Set(versions.map((v) => v?.variationId ?? ''))]);
  return new Set(variations.map((v) => v?.componentId).filter(Boolean)).size;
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
    const facts = await factsFor(component, kitchenId, database);
    const verdict = eligibility(facts);
    if (!verdict.offer) continue;
    const { ingredientName, prepNote } = target(verdict, component.name);
    const recipeCount = facts.usedInComponents;
    const on = `on ${dishCount} ${dishCount === 1 ? 'dish' : 'dishes'}${recipeCount ? ` and in ${recipeCount} ${recipeCount === 1 ? 'recipe' : 'recipes'}` : ''}`;
    const reason =
      verdict.kind === 'cut'
        ? `${ingredientName.toLowerCase()}, ${prepNote}: ${on}`
        : verdict.kind === 'one-ingredient'
          ? `no method, one ingredient: ${ingredientName.toLowerCase()}, ${on}`
          : `empty: no recipe yet, ${on}`;
    out.push({
      component,
      group: verdict.offer === 'check' ? 'check' : 'likely',
      reason,
      ingredientName,
      prepNote,
      dishCount,
      recipeCount,
      stillUsedBy: await stillUsedBy(component.id, database),
    });
  }
  return out;
}

/** The ingredient and prep note a component would become. */
function target(verdict: Exclude<Eligibility, { offer: false }>, componentName: string): { ingredientName: string; prepNote: string } {
  if (verdict.kind === 'cut') return { ingredientName: verdict.ingredientName, prepNote: verdict.prepNote };
  if (verdict.kind === 'one-ingredient') return { ingredientName: verdict.ingredientName, prepNote: '' };
  return { ingredientName: componentName, prepNote: '' };
}

/** "chopped" + "to finish" → "chopped, to finish"; either alone as it is. */
function joinNotes(cut: string, own: string): string {
  return [cut, own.trim()].filter(Boolean).join(', ');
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
  /** Lines in other recipes that now use the ingredient. */
  recipeLines: number;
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
  if (verdict.offer === false) throw new Error(`“${component.name}” can’t be tidied: ${verdict.why}.`);

  const { ingredientName, prepNote } = target(verdict, component.name);
  const variation = await getVariationInUse(componentId, kitchenId, database);
  const ownLines = variation?.currentVersionId ? await database.lines.where('versionId').equals(variation.currentVersionId).toArray() : [];
  const recipeLine = verdict.kind === 'empty' || verdict.kind === 'sounds-made' ? undefined : ownLines[0];
  const before = new Set((await database.ingredients.toArray()).map((i) => i.id));
  // An existing ingredient of that name is used ("Parsley"); otherwise one is made.
  const ingredientId = recipeLine?.ingredientId ?? (await createIngredient(ingredientName, database));
  const createdIngredientId = before.has(ingredientId) ? null : ingredientId;
  // A product chosen on the recipe line is one of this ingredient's: the dish keeps it.
  const productId = recipeLine?.productId ?? null;

  return database.transaction('rw', database.tables, async () => {
    const dishComponents = await database.dishComponents.where('componentId').equals(componentId).toArray();
    const menuSectionAssignments = await database.menuSectionAssignments.where('dishLineId').anyOf(dishComponents.map((l) => l.id)).toArray();
    for (const line of dishComponents) {
      await database.dishComponents.update(line.id, { componentId: null, ingredientId, productId, prepNote: joinNotes(prepNote, line.prepNote), inPrep: null });
    }
    for (const a of menuSectionAssignments) await database.menuSectionAssignments.update(a.id, { componentId: null, ingredientId });
    // Other recipes using it ("Butter" in a sauce), in every version so history
    // never points at a component that's gone: the line becomes the ingredient.
    const recipeLines = await database.lines.where('componentId').equals(componentId).toArray();
    for (const line of recipeLines) {
      await database.lines.update(line.id, { componentId: null, ingredientId, productId, prepNote: joinNotes(prepNote, line.prepNote) });
    }

    const snapshot: Snapshot = { dishComponents, menuSectionAssignments, lines: recipeLines };
    const users = await stillUsedBy(componentId, database);
    if (users.length === 0) {
      const variations = await database.variations.where('componentId').equals(componentId).toArray();
      const versions = await database.versions.where('variationId').anyOf(variations.map((v) => v.id)).toArray();
      const lines = await database.lines.where('versionId').anyOf(versions.map((v) => v.id)).toArray();
      await database.components.delete(componentId);
      await database.variations.bulkDelete(variations.map((v) => v.id));
      await database.versions.bulkDelete(versions.map((v) => v.id));
      await database.lines.bulkDelete(lines.map((l) => l.id));
      Object.assign(snapshot, { components: [component], variations, versions, lines: [...recipeLines, ...lines] });
    }
    return { snapshot, createdIngredientId, removed: users.length === 0, stillUsedBy: users, dishLines: dishComponents.length, recipeLines: recipeLines.length };
  });
}

/** Undo a tidy: the component, its recipe, its dish lines and assignments exactly as they were. */
export async function undoTidy(result: TidyResult, database: MepDatabase = appDb): Promise<void> {
  await restoreSnapshot(result.snapshot, database);
  if (result.createdIngredientId) await deleteUnusedIngredients([result.createdIngredientId], database);
}

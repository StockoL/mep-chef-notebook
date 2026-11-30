/**
 * Merging duplicates (Phase 14, DT2): "Beurre blanc" and "Beurre Blanc", or
 * "Spring onion" and "Scallion", become one. Everything that pointed at the
 * one going away points at the one kept, its name becomes an alias of the
 * kept one, and nothing is lost: variations, recipes, records and notes all
 * move across. One Undo puts everything back exactly (snapshot.ts).
 */

import { db as appDb, type MepDatabase, type TableName } from './db';
import { ListError } from './lists';
import type { Snapshot } from './snapshot';
import type { AllergenCode } from '../core/allergens/allergens';
import type { Component, Id, Ingredient } from './types';

/** "Scallion" → kept "Spring onion": the merged name and aliases, without repeats. */
function mergedAliases(kept: { name: string; aliases: string[] }, gone: { name: string; aliases: string[] }): string[] {
  const seen = new Set([kept.name.toLowerCase()]);
  const out: string[] = [];
  for (const alias of [...kept.aliases, gone.name, ...gone.aliases]) {
    const key = alias.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(alias);
  }
  return out;
}

/** Records every row before it changes, once, for Undo. */
class Recorder {
  readonly snapshot: Snapshot = {};
  private seen = new Set<string>();
  keep(table: TableName, row: { id?: string; key?: string }) {
    const key = `${table}:${row.id ?? row.key}`;
    if (this.seen.has(key)) return;
    this.seen.add(key);
    (this.snapshot[table] ??= []).push(structuredClone(row));
  }
}

/** Points every `field` equal to `from` in `table` at `to`. */
async function repoint(database: MepDatabase, rec: Recorder, table: TableName, field: string, from: Id, to: Id) {
  const rows = (await database.table(table).toArray()).filter((r: Record<string, unknown>) => r[field] === from);
  for (const row of rows) {
    rec.keep(table, row);
    await database.table(table).update(row.id, { [field]: to });
  }
}

/** Note links and collection members of a kind. */
async function repointLinks(database: MepDatabase, rec: Recorder, kind: 'component' | 'ingredient', from: Id, to: Id) {
  for (const note of await database.notes.toArray()) {
    if (!note.links.some((l) => l.kind === kind && l.id === from)) continue;
    rec.keep('notes', note);
    const links = note.links.map((l) => (l.kind === kind && l.id === from ? { ...l, id: to } : l));
    await database.notes.update(note.id, { links: links.filter((l, i) => links.findIndex((m) => m.kind === l.kind && m.id === l.id) === i) });
  }
  if (kind !== 'component') return;
  for (const collection of await database.collections.toArray()) {
    if (!collection.members.some((m) => m.kind === kind && m.id === from)) continue;
    rec.keep('collections', collection);
    const members = collection.members.map((m) => (m.kind === kind && m.id === from ? { ...m, id: to } : m));
    await database.collections.update(collection.id, { members: members.filter((m, i) => members.findIndex((n) => n.kind === m.kind && n.id === m.id) === i) });
  }
}

export interface MergeResult {
  snapshot: Snapshot;
  keptName: string;
  goneName: string;
}

// ─── Ingredients ──────────────────────────────────────────────────────────

/** Both recorded: everything either says (the safe side). One recorded: that one. */
function mergedAllergens(a: AllergenCode[] | null, b: AllergenCode[] | null): AllergenCode[] | null {
  if (a === null) return b;
  if (b === null) return a;
  return [...new Set([...a, ...b])];
}

/** Merges `goneId` into `keptId`: every use, product and record moves to the kept one. */
export async function mergeIngredients(keptId: Id, goneId: Id, database: MepDatabase = appDb): Promise<MergeResult> {
  if (keptId === goneId) throw new ListError('Pick two different ingredients.');
  return database.transaction('rw', database.tables, async () => {
    const kept = await database.ingredients.get(keptId);
    const gone = await database.ingredients.get(goneId);
    if (!kept || !gone) throw new ListError('That ingredient no longer exists.');
    const rec = new Recorder();

    for (const [table, field] of [
      ['lines', 'ingredientId'],
      ['dishComponents', 'ingredientId'],
      ['products', 'ingredientId'],
      ['sectionItems', 'ingredientId'],
      ['menuSectionAssignments', 'ingredientId'],
      ['wasteEntries', 'ingredientId'],
    ] as [TableName, string][]) {
      await repoint(database, rec, table, field, goneId, keptId);
    }
    await repointLinks(database, rec, 'ingredient', goneId, keptId);
    for (const draft of await database.orderDrafts.toArray()) {
      if (!draft.lines.some((l) => l.ingredientId === goneId)) continue;
      rec.keep('orderDrafts', draft);
      await database.orderDrafts.update(draft.id, { lines: draft.lines.map((l) => (l.ingredientId === goneId ? { ...l, ingredientId: keptId } : l)) });
    }

    rec.keep('ingredients', kept);
    const changes: Partial<Ingredient> = {
      aliases: mergedAliases(kept, gone),
      allergens: mergedAllergens(kept.allergens, gone.allergens),
      density: kept.density ?? gone.density,
      yieldLossPercent: kept.yieldLossPercent ?? gone.yieldLossPercent,
      unitWeights: { ...gone.unitWeights, ...kept.unitWeights },
    };
    await database.ingredients.update(keptId, changes);
    rec.keep('ingredients', gone);
    await database.ingredients.delete(goneId);
    return { snapshot: rec.snapshot, keptName: kept.name, goneName: gone.name };
  });
}

// ─── Components ───────────────────────────────────────────────────────────

/**
 * Merges `goneId` into `keptId`. Its variations (with their versions, history
 * and notes) become ways of making the kept one; dishes, recipes, section
 * lists, records and timings move across. A dish that had both keeps the kept
 * one's line, and the other line's sections follow it. Refused when one is
 * used inside the other's recipe.
 */
export async function mergeComponents(keptId: Id, goneId: Id, database: MepDatabase = appDb): Promise<MergeResult> {
  if (keptId === goneId) throw new ListError('Pick two different components.');
  return database.transaction('rw', database.tables, async () => {
    const kept = await database.components.get(keptId);
    const gone = await database.components.get(goneId);
    if (!kept || !gone) throw new ListError('That component no longer exists.');
    const rec = new Recorder();

    // One inside the other: merging would make a recipe use itself.
    const variations = await database.variations.toArray();
    const ownerOf = new Map((await database.versions.toArray()).map((v) => [v.id, variations.find((x) => x.id === v.variationId)?.componentId]));
    for (const line of await database.lines.where('componentId').anyOf([keptId, goneId]).toArray()) {
      const owner = ownerOf.get(line.versionId);
      if ((owner === keptId && line.componentId === goneId) || (owner === goneId && line.componentId === keptId)) {
        throw new ListError(`“${owner === keptId ? kept.name : gone.name}” uses the other in its recipe: take it out first.`);
      }
    }

    // Dishes: a dish with both keeps one line.
    const keptLines = await database.dishComponents.where('componentId').equals(keptId).toArray();
    for (const line of await database.dishComponents.where('componentId').equals(goneId).toArray()) {
      const twin = keptLines.find((l) => l.dishId === line.dishId);
      const assignments = await database.menuSectionAssignments.where('dishLineId').equals(line.id).toArray();
      if (!twin) {
        rec.keep('dishComponents', line);
        await database.dishComponents.update(line.id, { componentId: keptId });
        for (const a of assignments) {
          rec.keep('menuSectionAssignments', a);
          await database.menuSectionAssignments.update(a.id, { componentId: keptId });
        }
        continue;
      }
      const twinAssignments = await database.menuSectionAssignments.where('dishLineId').equals(twin.id).toArray();
      for (const a of assignments) {
        rec.keep('menuSectionAssignments', a);
        if (twinAssignments.some((t) => t.menuDishId === a.menuDishId)) await database.menuSectionAssignments.delete(a.id);
        else await database.menuSectionAssignments.update(a.id, { dishLineId: twin.id, componentId: keptId });
      }
      rec.keep('dishComponents', line);
      await database.dishComponents.delete(line.id);
    }

    for (const [table, field] of [
      ['variations', 'componentId'],
      ['lines', 'componentId'],
      ['sectionItems', 'componentId'],
      ['houseRules', 'componentId'],
      ['menuSectionAssignments', 'componentId'],
      ['sheetItems', 'componentId'],
      ['batches', 'componentId'],
      ['wasteEntries', 'componentId'],
    ] as [TableName, string][]) {
      await repoint(database, rec, table, field, goneId, keptId);
    }
    await repointLinks(database, rec, 'component', goneId, keptId);
    // Learned times are keyed "componentId|step|part".
    for (const table of ['timings', 'partRuns'] as const) {
      for (const row of await database.table(table).toArray()) {
        if (typeof row.stepKey !== 'string' || !row.stepKey.startsWith(`${goneId}|`)) continue;
        rec.keep(table, row);
        await database.table(table).update(row.id, { stepKey: `${keptId}|${row.stepKey.slice(goneId.length + 1)}` });
      }
    }

    rec.keep('components', kept);
    const changes: Partial<Component> = {
      aliases: mergedAliases(kept, gone),
      typeId: kept.typeId ?? gone.typeId,
      tagIds: [...new Set([...kept.tagIds, ...gone.tagIds])],
    };
    await database.components.update(keptId, changes);
    rec.keep('components', gone);
    await database.components.delete(goneId);
    return { snapshot: rec.snapshot, keptName: kept.name, goneName: gone.name };
  });
}

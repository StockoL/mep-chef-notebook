/**
 * Dish lines (Phase 13, DECISIONS 66): what a dish is made of, in the order
 * the chef writes it. Each line is a prepared component ("potato purée") or
 * an ingredient used directly ("watercress 10 g, picked and washed").
 *
 * Every write to a dish line goes through here, so the rules hold:
 * 1. a line points at exactly one component or one ingredient;
 * 2. its product, when set, is one of its ingredient's products; changing
 *    the ingredient clears it; a component line has none;
 * 3. `inPrep` is null on component lines;
 * 4. assignments never point at a line that's gone: removing a line removes
 *    its assignments on every menu;
 * 5. the same ingredient may be on more than one line ("lemon, zest" and
 *    "lemon, wedges"): assignments point at the line, not the ingredient.
 * Import checks the same rules on a whole file (findDishLineProblem).
 */

import { db as appDb, type MepDatabase } from './db';
import { ListError } from './lists';
import type { Snapshot } from './snapshot';
import type { DishLine, Id, Quantity } from './types';

/** What a dish line points at. */
export type DishLineTarget = { kind: 'component'; id: Id } | { kind: 'ingredient'; id: Id };

/** A line's component or ingredient. Throws on a row breaking rule 1. */
export function dishLineTarget(line: Pick<DishLine, 'id' | 'componentId' | 'ingredientId'>): DishLineTarget {
  if (line.componentId && !line.ingredientId) return { kind: 'component', id: line.componentId };
  if (line.ingredientId && !line.componentId) return { kind: 'ingredient', id: line.ingredientId };
  throw new Error(`Dish line ${line.id} must point at exactly one component or ingredient.`);
}

// ─── Reading ──────────────────────────────────────────────────────────────

/** A dish's lines in order. */
export function listDishLines(dishId: Id, database: MepDatabase = appDb): Promise<DishLine[]> {
  return database.dishComponents.where('dishId').equals(dishId).sortBy('order');
}

/** Lines anywhere that use this ingredient directly. */
export function dishLinesUsingIngredient(ingredientId: Id, database: MepDatabase = appDb): Promise<DishLine[]> {
  return database.dishComponents.where('ingredientId').equals(ingredientId).toArray();
}

// ─── Writing ──────────────────────────────────────────────────────────────

export interface NewDishLine {
  quantityPerPortion?: Quantity | null;
  prepNote?: string;
  inPrep?: boolean | null;
  productId?: Id | null;
}

/**
 * Adds a component or an ingredient to the end of a dish. A component goes
 * on once (adding it again returns the line it's on); an ingredient can be
 * on several lines. Returns the line's id.
 */
export async function addDishLine(dishId: Id, target: DishLineTarget, options: NewDishLine = {}, database: MepDatabase = appDb): Promise<Id> {
  return database.transaction('rw', database.dishComponents, database.products, async () => {
    const lines = await database.dishComponents.where('dishId').equals(dishId).toArray();
    if (target.kind === 'component') {
      const existing = lines.find((l) => l.componentId === target.id);
      if (existing) return existing.id;
    }
    const isIngredient = target.kind === 'ingredient';
    const productId = isIngredient ? (options.productId ?? null) : null;
    if (productId) await checkProduct(productId, target.id, database);
    return database.dishComponents.add({
      dishId,
      componentId: isIngredient ? null : target.id,
      ingredientId: isIngredient ? target.id : null,
      productId,
      quantityPerPortion: options.quantityPerPortion ?? null,
      prepNote: isIngredient ? (options.prepNote ?? '').trim() : '',
      inPrep: isIngredient ? (options.inPrep ?? null) : null,
      order: lines.reduce((max, l) => Math.max(max, l.order + 1), 0),
    });
  });
}

export type DishLineChanges = Partial<Pick<DishLine, 'quantityPerPortion' | 'prepNote' | 'inPrep' | 'productId'>> & {
  /** A different ingredient for an ingredient line: its product is cleared (rule 2). */
  ingredientId?: Id;
};

/** Changes a line, keeping the rules: component lines take only an amount. */
export async function updateDishLine(lineId: Id, changes: DishLineChanges, database: MepDatabase = appDb): Promise<void> {
  await database.transaction('rw', [database.dishComponents, database.products, database.menuSectionAssignments], async () => {
    const line = await database.dishComponents.get(lineId);
    if (!line) throw new Error('That line is no longer on the dish.');
    const target = dishLineTarget(line);
    if (target.kind === 'component') {
      if (changes.quantityPerPortion !== undefined) await database.dishComponents.update(lineId, { quantityPerPortion: changes.quantityPerPortion });
      return;
    }
    const update: Partial<DishLine> = {};
    if (changes.quantityPerPortion !== undefined) update.quantityPerPortion = changes.quantityPerPortion;
    if (changes.prepNote !== undefined) update.prepNote = changes.prepNote.trim();
    if (changes.inPrep !== undefined) update.inPrep = changes.inPrep;
    const ingredientId = changes.ingredientId ?? line.ingredientId!;
    if (changes.ingredientId && changes.ingredientId !== line.ingredientId) {
      update.ingredientId = changes.ingredientId;
      update.productId = null;
      // Its assignments follow the line, so they now name the new ingredient.
      const assignments = await database.menuSectionAssignments.where('dishLineId').equals(lineId).toArray();
      for (const a of assignments) await database.menuSectionAssignments.update(a.id, { ingredientId: changes.ingredientId });
    }
    if (changes.productId !== undefined) {
      if (changes.productId) await checkProduct(changes.productId, ingredientId, database);
      update.productId = changes.productId;
    }
    await database.dishComponents.update(lineId, update);
  });
}

/** Chooses (or clears) a direct bought-in ingredient's product for this dish. */
export function setDishLineProduct(lineId: Id, productId: Id | null, database: MepDatabase = appDb): Promise<void> {
  return updateDishLine(lineId, { productId }, database);
}

/** Rule 2: the product must be one of this ingredient's. */
async function checkProduct(productId: Id, ingredientId: Id, database: MepDatabase) {
  const product = await database.products.get(productId);
  if (!product || product.ingredientId !== ingredientId) throw new ListError('That product is for a different ingredient.');
}

/**
 * Takes a line off a dish, with its section assignments on every menu
 * (rule 4). The component or ingredient itself stays. Returns what Undo needs.
 */
export async function removeDishLine(lineId: Id, database: MepDatabase = appDb): Promise<Snapshot> {
  return database.transaction('rw', database.dishComponents, database.menuSectionAssignments, async () => {
    const line = await database.dishComponents.get(lineId);
    const assignments = await database.menuSectionAssignments.where('dishLineId').equals(lineId).toArray();
    await database.dishComponents.delete(lineId);
    await database.menuSectionAssignments.bulkDelete(assignments.map((a) => a.id));
    return { dishComponents: line ? [line] : [], menuSectionAssignments: assignments };
  });
}

/** Moves a line up or down; one order across components and ingredients. */
export async function moveDishLine(dishId: Id, lineId: Id, direction: -1 | 1, database: MepDatabase = appDb) {
  const lines = await listDishLines(dishId, database);
  const from = lines.findIndex((l) => l.id === lineId);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= lines.length) return;
  const [moved] = lines.splice(from, 1);
  lines.splice(to, 0, moved!);
  await database.transaction('rw', database.dishComponents, async () => {
    for (const [order, line] of lines.entries()) await database.dishComponents.update(line.id, { order });
  });
}

// ─── Checking a whole export (import) ─────────────────────────────────────

type AnyRow = Record<string, unknown>;
const str = (value: unknown): string | null => (typeof value === 'string' && value ? value : null);

/**
 * The first row in an export that breaks a dish line rule, as a message for
 * the chef; null when all is well. Pure: used by import before anything is
 * written, so a broken file changes nothing.
 */
export function findDishLineProblem(tables: { dishComponents?: unknown[]; menuSectionAssignments?: unknown[]; products?: unknown[]; dishes?: unknown[] }): string | null {
  const lines = (tables.dishComponents ?? []) as AnyRow[];
  const products = new Map(((tables.products ?? []) as AnyRow[]).map((p) => [str(p.id), p]));
  const dishNames = new Map(((tables.dishes ?? []) as AnyRow[]).map((d) => [str(d.id), String(d.name ?? '')]));
  const dishName = (line: AnyRow) => {
    const name = dishNames.get(str(line.dishId));
    return name ? `“${name}”` : 'a dish';
  };

  const byId = new Map<string, AnyRow>();
  for (const line of lines) {
    const componentId = str(line.componentId);
    const ingredientId = str(line.ingredientId);
    if (Boolean(componentId) === Boolean(ingredientId)) {
      return `A line on ${dishName(line)} must use exactly one component or ingredient (${String(line.id)}).`;
    }
    if (componentId && line.inPrep != null) return `A component line on ${dishName(line)} has an in-prep choice; only ingredient lines do (${String(line.id)}).`;
    const productId = str(line.productId);
    if (productId) {
      if (componentId) return `A component line on ${dishName(line)} has a product; only ingredient lines do (${String(line.id)}).`;
      const product = products.get(productId);
      if (!product || str(product.ingredientId) !== ingredientId) return `A line on ${dishName(line)} uses a product from a different ingredient (${String(line.id)}).`;
    }
    byId.set(String(line.id), line);
  }

  for (const assignment of (tables.menuSectionAssignments ?? []) as AnyRow[]) {
    const lineId = str(assignment.dishLineId);
    if (!lineId) continue; // From before v10 and never matched: kept, ignored.
    const line = byId.get(lineId);
    if (!line) return `A section assignment points at a dish line that isn’t there (${String(assignment.id)}).`;
    if (str(assignment.componentId) !== str(line.componentId) || str(assignment.ingredientId) !== str(line.ingredientId)) {
      return `A section assignment on ${dishName(line)} doesn’t match its line (${String(assignment.id)}).`;
    }
  }
  return null;
}

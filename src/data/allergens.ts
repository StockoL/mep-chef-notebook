/**
 * Allergens through components (SPEC → Food safety; FS1, FS5; DECISIONS 52).
 *
 * Worked out, never stored: from each recipe line's ingredient (a basic
 * ingredient's own allergens; a bought-in one's product), through every
 * component it uses, for the variation in use (or the one being looked at).
 * Each allergen says where it comes from ("mustard: Dijon via rémoulade").
 * A bought-in ingredient with no product is "not confirmed", and the list
 * is never called complete while anything is.
 */

import { summariseAllergens, type AllergenSource, type AllergenSummary } from '../core/allergens/allergens';
import { db as appDb, type MepDatabase } from './db';
import { getPlace } from './kitchens';
import { parseShorthand } from '../core/ingredients/shorthand';
import { getDishDetails, getVariationInUse, saveLines } from './library';
import { ListError } from './lists';
import { isConfirmed, productForLine } from './products';
import type { Id, Ingredient, KitchenId, Product } from './types';

/** A line that needs its product chosen ("which mayonnaise?"), with where it is. */
export interface UnconfirmedLine {
  /** A recipe line's id, or a dish line's when `onDish`. */
  lineId: Id;
  ingredientId: Id;
  ingredientName: string;
  /** The component whose recipe the line is in ('' for a dish line). */
  componentId: Id;
  /** The component's name, or the dish's when `onDish`. */
  componentName: string;
  /** Its product, when there is one but its label isn't checked yet. */
  productId: Id | null;
  /** A dish line: the ingredient is used directly on the dish (DECISIONS 66). */
  onDish: boolean;
}

export interface Allergens extends AllergenSummary {
  /** The lines to fix, each one tap from the summary. */
  toConfirm: UnconfirmedLine[];
  /**
   * Components with nothing recorded (the ones `unrecorded` names), to fill
   * in with a quick ingredient list: "Roasted butternut: what goes in it?".
   */
  emptyParts: { componentId: Id; name: string }[];
  /** Basic ingredients whose allergens aren't recorded yet (DECISION 70), to record on their page. */
  ingredientsToRecord: { ingredientId: Id; name: string }[];
}

/** What a walk gathers. */
interface Gathered {
  sources: AllergenSource[];
  toConfirm: UnconfirmedLine[];
  unrecorded: string[];
  emptyParts: Map<Id, string>;
  ingredientsToRecord: Map<Id, string>;
  products: Product[];
}

async function gathering(database: MepDatabase): Promise<Gathered> {
  return { sources: [], toConfirm: [], unrecorded: [], emptyParts: new Map(), ingredientsToRecord: new Map(), products: await database.products.toArray() };
}

/** A basic ingredient's own allergens, or "not recorded" (DECISION 70). */
function basicSource(g: Gathered, ingredient: Ingredient, via: string[], onDish = false) {
  const notRecorded = ingredient.allergens === null;
  g.sources.push({ ingredient: ingredient.name, via, contains: ingredient.allergens ?? [], mayContain: [], unconfirmed: false, notRecorded, ...(onDish ? { onDish } : {}) });
  if (notRecorded) g.ingredientsToRecord.set(ingredient.id, ingredient.name);
}

function finish(g: Gathered, unrecorded: readonly string[]): Allergens {
  return {
    ...summariseAllergens(g.sources, unrecorded),
    toConfirm: g.toConfirm,
    emptyParts: [...g.emptyParts].map(([componentId, name]) => ({ componentId, name })),
    ingredientsToRecord: [...g.ingredientsToRecord].map(([ingredientId, name]) => ({ ingredientId, name })),
  };
}

async function walk(componentId: Id, kitchenId: KitchenId, via: string[], g: Gathered, seen: Set<Id>, database: MepDatabase, variationId?: Id | null) {
  if (seen.has(componentId)) return;
  seen.add(componentId);
  const component = await database.components.get(componentId);
  const chosen = variationId ? await database.variations.get(variationId) : undefined;
  const variation = chosen?.componentId === componentId ? chosen : await getVariationInUse(componentId, kitchenId, database);
  const lines = variation?.currentVersionId ? await database.lines.where('versionId').equals(variation.currentVersionId).sortBy('order') : [];
  // A part with nothing recorded: its allergens aren't known, so neither are the whole's.
  if (!lines.some((l) => l.ingredientId || l.componentId)) {
    const name = component?.name ?? 'A component';
    g.unrecorded.push(via.length > 1 ? `${name} (via ${via.slice(0, -1).join(' → ')})` : name);
    if (component) g.emptyParts.set(component.id, component.name);
    seen.delete(componentId);
    return;
  }
  // A house recipe's lines use that kitchen's products; the chef's own use the kitchen they're in.
  const productKitchen = variation?.kitchenId ?? kitchenId;
  for (const line of lines) {
    if (line.componentId) {
      const used = await database.components.get(line.componentId);
      await walk(line.componentId, kitchenId, [...via, used?.name ?? 'a component'], g, seen, database);
      continue;
    }
    if (!line.ingredientId) continue;
    const ingredient = await database.ingredients.get(line.ingredientId);
    if (!ingredient) continue;
    if (ingredient.kind === 'basic') {
      basicSource(g, ingredient, via);
      continue;
    }
    const product = productForLine(line, g.products, productKitchen);
    const confirmed = product !== null && isConfirmed(product);
    g.sources.push({ ingredient: ingredient.name, via, contains: product?.contains ?? [], mayContain: product?.mayContain ?? [], unconfirmed: !confirmed });
    if (!confirmed) {
      g.toConfirm.push({ lineId: line.id, ingredientId: ingredient.id, ingredientName: ingredient.name, componentId, componentName: component?.name ?? '', productId: product?.id ?? null, onDish: false });
    }
  }
  seen.delete(componentId);
}

/** A component's allergens (its own recipe and everything it uses). */
export async function componentAllergens(componentId: Id, kitchenId: KitchenId, variationId?: Id | null, database: MepDatabase = appDb): Promise<Allergens> {
  const g = await gathering(database);
  await walk(componentId, kitchenId, [], g, new Set(), database, variationId);
  // The component itself being empty is said by `empty`; only name its parts.
  return finish(g, g.sources.length ? g.unrecorded : []);
}

/**
 * A dish's allergens (MS2, FS1), from every line in order: through each
 * component's recipe, and from each ingredient used directly on the dish
 * (DECISIONS 66), whether it's prepped or added to order. A direct bought-in
 * ingredient uses the line's product, else the dish's kitchen's only one;
 * with none confirmed, it's "not confirmed" and the dish isn't complete.
 */
export async function dishAllergens(dishId: Id, kitchenId: KitchenId, database: MepDatabase = appDb): Promise<Allergens> {
  const details = await getDishDetails(dishId, database);
  const g = await gathering(database);
  // A house dish's direct ingredients are its kitchen's products; the chef's own use the kitchen they're in.
  const productKitchen = details?.dish.kitchenId ?? kitchenId;
  for (const entry of details?.lines ?? []) {
    if (entry.kind === 'component') {
      await walk(entry.component.id, kitchenId, [entry.component.name], g, new Set(), database);
      continue;
    }
    const { line, ingredient } = entry;
    if (ingredient.kind === 'basic') {
      basicSource(g, ingredient, [], true);
      continue;
    }
    const product = productForLine(line, g.products, productKitchen);
    const confirmed = product !== null && isConfirmed(product);
    g.sources.push({ ingredient: ingredient.name, via: [], contains: product?.contains ?? [], mayContain: product?.mayContain ?? [], unconfirmed: !confirmed, onDish: true });
    if (!confirmed) {
      g.toConfirm.push({ lineId: line.id, ingredientId: ingredient.id, ingredientName: ingredient.name, componentId: '', componentName: details!.dish.name, productId: product?.id ?? null, onDish: true });
    }
  }
  return finish(g, g.sources.length ? g.unrecorded : []);
}

/**
 * "Roasted butternut: what goes in it?" → "butternut, sage, butter": the
 * names (amounts optional) become the draft recipe of an empty component,
 * so its allergens can be worked out (DECISION 52 still holds: nothing about
 * allergens is stored on the component). Refused once it has a recipe:
 * that's edited on its page. Returns how many lines were written.
 */
export async function writeWhatGoesIn(componentId: Id, kitchenId: KitchenId, text: string, database: MepDatabase = appDb): Promise<number> {
  const items = parseShorthand(text);
  if (items.length === 0) throw new ListError('Type what goes in it, separated by commas.');
  const variation = await getVariationInUse(componentId, kitchenId, database);
  if (!variation) throw new ListError('That component no longer exists.');
  const existing = variation.currentVersionId ? await database.lines.where('versionId').equals(variation.currentVersionId).count() : 0;
  if (existing > 0) throw new ListError('It already has ingredients: change them on its page.');
  await saveLines(variation.id, items, database);
  return items.length;
}

/** For the current kitchen. */
export async function dishAllergensHere(dishId: Id, database: MepDatabase = appDb) {
  return dishAllergens(dishId, (await getPlace(database)).kitchenId, database);
}

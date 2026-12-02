/**
 * What a formulation costs to make, through every preparation it uses (Mep's
 * componentCost and dishCost, DECISIONS 53, 66; on Gus's walker and quantity
 * rules). Worked out, never stored; never shown on reading pages (DECISION 54).
 * Anything that can't be priced is listed by name, never counted as zero:
 * qualitative or unknown amounts, missing prices, unresolved or cyclic
 * preparations, a preparation with no recorded yield. Pure.
 */

import type { Dish, DishLine, Id, Ingredient, Product } from '../culinary/types';
import { costingAmount } from '../quantity/costing';
import type { Weights } from '../scaling/scaling';
import { convertAmount } from '../scaling/scaling';
import { productForLine } from '../allergens/recipeAllergens';
import { walkFormulation, lineReading, type CulinaryData, type WalkedLine } from '../formulations/walk';
import { resolveInForce } from '../formulations/inForce';
import { costPerUnit, lineCost, type PackPrice } from './costing';

export interface RecipeCost {
  /** The whole batch as written, in pence (rounded). */
  batch: number;
  yield: { amount: number; unit: string } | null;
  perUnit: number | null;
  /** What couldn't be costed: "salt (to taste)", "chives (no price)", "stock in romesco (formulation not chosen)". */
  missing: string[];
}

/** The pack price for a line (Mep's packFor): the chosen or only product, else the first with a price. */
export function packFor(productId: Id | null, ingredientId: Id, products: readonly Product[], kitchenId: Id | null): PackPrice | null {
  const priced = (p: Product | null | undefined) => (p && p.price !== null && p.pack ? { amount: p.pack.amount, unit: p.pack.unit, price: p.price } : null);
  const chosen = priced(productForLine(productId, ingredientId, products, kitchenId));
  if (chosen) return chosen;
  for (const p of products) if (p.ingredientId === ingredientId && p.kitchenId === kitchenId && priced(p)) return priced(p);
  return null;
}

const weightsOf = (ingredient: Ingredient | undefined): Weights => ({ density: ingredient?.density, unitWeights: ingredient?.unitWeights });

const REASON: Record<string, string> = {
  qualitative: 'no amount',
  'not-recorded': 'no amount',
  'unresolved-reference': 'amount refers to another line',
  'basis-not-recorded': 'basis not recorded',
  'needs-yield-loss': 'yield loss not recorded',
  'needs-pack-size': 'pack size not recorded',
  'needs-unit-weight': 'weight per unit not recorded',
};

function costLines(lines: readonly WalkedLine[], data: CulinaryData, productKitchen: Id | null, kitchenId: Id | null): { pence: number; missing: string[] } {
  let pence = 0;
  const missing: string[] = [];
  for (const walked of lines) {
    const target = walked.line.target;
    if (target.kind === 'unresolved') {
      missing.push(`${target.text || 'an unnamed line'} (not linked to an ingredient)`);
      continue;
    }
    // D132: an unclassified qualifier ("plus extra to serve", "or vegetable stock") may change
    // the amount or the ingredient: the line is costed as written, and the cost says it isn't established.
    const q = walked.line.qualifier?.trim();
    if (q) {
      const named = target.kind === 'ingredient' ? data.ingredients.get(target.ingredientId)?.name : data.preparations.get(target.preparationId)?.name;
      missing.push(`${(named ?? 'a line').toLowerCase()} (“${q}” not taken into account)`);
    }
    if (target.kind === 'ingredient') {
      const ingredient = data.ingredients.get(target.ingredientId);
      const name = (ingredient?.name ?? 'an ingredient').toLowerCase();
      const amount = costingAmount(lineReading(walked.line));
      if (amount.kind === 'missing') {
        missing.push(`${name} (${REASON[amount.reason]})`);
        continue;
      }
      const cost = lineCost(amount.amount, amount.unit, packFor(target.productId, target.ingredientId, data.products, productKitchen), weightsOf(ingredient), ingredient?.yieldLossPercent ?? null);
      if (cost === null) missing.push(`${name} (no price)`);
      else pence += cost;
      continue;
    }
    const nested = walked.nested!;
    const name = (nested.trail[nested.trail.length - 1] ?? 'a preparation').toLowerCase();
    if (nested.status !== 'resolved') {
      missing.push(`${name} (${nested.status === 'unresolved' ? 'formulation not chosen' : nested.status === 'cycle' ? 'uses itself' : 'nothing recorded'})`);
      continue;
    }
    const formulation = data.formulationById.get(nested.formulationId!);
    const sub = costLines(nested.lines, data, formulation?.kitchenId ?? kitchenId, kitchenId);
    if (nested.factor === null) missing.push(`${name} (${nested.unscaled === 'yield-not-recorded' ? 'set what it makes' : nested.unscaled === 'different-measure' ? 'can’t compare its units' : 'no amount'})`);
    else pence += sub.pence * nested.factor;
    missing.push(...sub.missing.map((m) => `${m} in ${name}`));
  }
  return { pence, missing };
}

/** A formulation's batch cost in a kitchen context (its adopted revision as written). */
export function formulationCost(formulationId: Id, kitchenId: Id | null, data: CulinaryData): RecipeCost {
  const walk = walkFormulation(formulationId, [kitchenId], data);
  const formulation = data.formulationById.get(formulationId);
  const revision = walk.revisionId ? data.revisions.get(walk.revisionId) : undefined;
  const y = revision?.yield?.quantity.value;
  const yieldQ = y && y.kind === 'exact' ? { amount: y.amount, unit: y.unit } : null;
  const { pence, missing } = costLines(walk.lines, data, formulation?.kitchenId ?? kitchenId, kitchenId);
  const batch = Math.round(pence);
  return { batch, yield: yieldQ, perUnit: yieldQ ? costPerUnit(batch, yieldQ.amount) : null, missing };
}

/** A dish's cost per portion: preparations by amount per portion × cost per unit, ingredients by their price. */
export function dishCost(dish: Dish, lines: readonly DishLine[], kitchenId: Id | null, data: CulinaryData): { perPortion: number; missing: string[] } {
  let perPortion = 0;
  const missing: string[] = [];
  const productKitchen = dish.kitchenId ?? kitchenId;
  for (const line of [...lines].sort((a, b) => a.order - b.order)) {
    const per = line.quantityPerPortion?.value;
    const target = line.target;
    if (target.kind === 'ingredient') {
      const ingredient = data.ingredients.get(target.ingredientId);
      const name = (ingredient?.name ?? 'an ingredient').toLowerCase();
      if (!per || per.kind !== 'exact') {
        missing.push(`${name} (no amount per portion)`);
        continue;
      }
      const cost = lineCost(per.amount, per.unit, packFor(target.productId, target.ingredientId, data.products, productKitchen), weightsOf(ingredient), ingredient?.yieldLossPercent ?? null);
      if (cost === null) missing.push(`${name} (no price)`);
      else perPortion += cost;
      continue;
    }
    const name = data.preparations.get(target.preparationId)?.name ?? 'a preparation';
    const formulationId = target.formulationId ?? (() => {
      const r = resolveInForce(target.preparationId, [kitchenId], data);
      return r.status === 'resolved' ? r.formulationId : null;
    })();
    if (!formulationId) {
      missing.push(`${name} (formulation not chosen)`);
      continue;
    }
    const cost = formulationCost(formulationId, kitchenId, data);
    const amount = per && per.kind === 'exact' && cost.yield ? convertAmount(per.amount, per.unit, cost.yield.unit) : null;
    if (!per || per.kind !== 'exact') missing.push(`${name} (no amount per portion)`);
    else if (cost.perUnit === null || amount === null) missing.push(`${name} (${cost.yield ? 'can’t compare its units' : 'set what it makes'})`);
    else perPortion += amount * cost.perUnit;
    missing.push(...cost.missing.map((m) => `${m} in ${name.toLowerCase()}`));
  }
  return { perPortion: Math.round(perPortion), missing };
}

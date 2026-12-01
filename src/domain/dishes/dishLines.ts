/**
 * Dish-line rules (GUS_ARCHITECTURE §6.1; Mep's five rules, DECISIONS 66).
 * 1. A line points at exactly one preparation or one ingredient (the type enforces it).
 * 2. Its product, when set, is one of its ingredient's products; a preparation line has none.
 * 3. `inPrep` is null on preparation lines.
 * 4. Assignments never point at a line that's gone (checked when menus arrive; S7).
 * 5. The same ingredient may be on more than one line; assignments point at the line.
 * Rules 1–3 and 5 are checked here; the integrity checker and the importer use it. Pure.
 */

import type { DishLine, Product } from '../culinary/types';

export function dishLineProblems(lines: readonly DishLine[], products: readonly Product[]): { lineId: string; problem: string }[] {
  const byId = new Map(products.map((p) => [p.id, p]));
  const problems: { lineId: string; problem: string }[] = [];
  for (const line of lines) {
    const target = line.target;
    if (target.kind === 'preparation') {
      if (line.inPrep !== null) problems.push({ lineId: line.id, problem: 'a preparation line has an in-prep choice; only ingredient lines do' });
      if ('productId' in target && (target as { productId?: unknown }).productId) problems.push({ lineId: line.id, problem: 'a preparation line has a product' });
      continue;
    }
    if (target.kind === 'ingredient' && target.productId) {
      const product = byId.get(target.productId);
      if (!product || product.ingredientId !== target.ingredientId) problems.push({ lineId: line.id, problem: 'its product belongs to a different ingredient' });
    }
  }
  return problems;
}

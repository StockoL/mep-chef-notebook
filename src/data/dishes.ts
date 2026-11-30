/**
 * A dish at work (MS2): one tap to put it on today's sheet. Its allergens are
 * in allergens.ts.
 */

import { prepKey, prepTodoKey, prepTodoText, readPrepTodoText } from '../core/dishes/inPrep';
import { convertAmount } from '../core/scaling/scaling';
import { toCalendarDate } from '../core/time/calendar';
import { db as appDb, type MepDatabase } from './db';
import { getPlace } from './kitchens';
import { getDishNeeds } from './scaling';
import { addSheetItems, getOrCreateSheet } from './sheets';
import type { Id } from './types';

/**
 * Puts a dish on today's sheet (MS2, one tap). Each component goes on as now;
 * each ingredient line marked in prep (DECISIONS 67) goes on as a plain to-do,
 * "Watercress, picked and washed (for Roast chicken)", never planned (it has
 * no steps). With a number of portions, each goes on with the amount needed.
 *
 * Two dishes needing the same ingredient with the same prep share one to-do
 * with the amounts added, when the units can be added (DECISIONS 41);
 * otherwise each keeps its own. Lines not in prep, or not decided, stay off.
 * Returns how many items went on or were added to.
 */
export async function addDishToSheet(dishId: Id, portions: number | null, database: MepDatabase = appDb): Promise<{ sheetId: Id; added: number }> {
  const place = await getPlace(database);
  const sheetId = await getOrCreateSheet(place.kitchenId, toCalendarDate(new Date()), [], database);
  const needs = await getDishNeeds(dishId, place.kitchenId, portions ?? 1, database);
  const dish = await database.dishes.get(dishId);
  const dishName = dish?.name ?? 'a dish';

  const components = needs.flatMap((need) =>
    need.kind === 'component'
      ? [{ componentId: need.component.id, quantity: portions && need.amount !== null && need.unit ? { amount: need.amount, unit: need.unit } : null, source: 'dish' as const }]
      : [],
  );
  const ids = await addSheetItems(sheetId, components, database);
  let added = ids.length;

  for (const need of needs) {
    if (need.kind !== 'ingredient' || need.line.inPrep !== true) continue;
    const { ingredient, line } = need;
    const quantity = portions && need.amount !== null && need.unit ? { amount: need.amount, unit: need.unit } : null;
    const key = prepTodoKey(ingredient.name, line.prepNote);
    const open = (await database.sheetItems.where('sheetId').equals(sheetId).toArray()).filter(
      (item) => item.source === 'dish' && !item.done && item.text && prepKey(readPrepTodoText(item.text).what) === key,
    );
    // Combine with the first open to-do whose amount this one can be added to.
    const weights = { density: ingredient.density, unitWeights: ingredient.unitWeights };
    const match = open.find((item) => {
      if (!item.quantity || !quantity) return !item.quantity && !quantity;
      return convertAmount(quantity.amount, quantity.unit, item.quantity.unit, weights) !== null;
    });
    if (match) {
      // Keeps the wording it was first written with; adds this dish and its amount.
      const { what, dishNames } = readPrepTodoText(match.text!);
      const names = dishNames.includes(dishName) ? dishNames : [...dishNames, dishName];
      const sum = match.quantity && quantity ? { amount: match.quantity.amount + convertAmount(quantity.amount, quantity.unit, match.quantity.unit, weights)!, unit: match.quantity.unit } : null;
      await database.sheetItems.update(match.id, { text: `${what} (for ${names.join(', ')})`, quantity: sum });
    } else {
      await addSheetItems(sheetId, [{ text: prepTodoText(ingredient.name, line.prepNote, [dishName]), quantity, source: 'dish' }], database);
    }
    added++;
  }
  return { sheetId, added };
}


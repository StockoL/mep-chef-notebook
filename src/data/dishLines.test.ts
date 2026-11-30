/**
 * Phase 13: ingredients used directly on dishes (DECISIONS 66–67). Rules,
 * costing, allergens, scaling, sheet, sections, usage, and the acceptance
 * scenarios in docs/PHASE13_DIRECT_INGREDIENTS.md.
 */

import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseShorthand } from '../core/ingredients/shorthand';
import { dishAllergens } from './allergens';
import { dishCost } from './costing';
import type { MepDatabase } from './db';
import { addDishToSheet } from './dishes';
import { addDishLine, removeDishLine, setDishLineProduct, updateDishLine } from './dishLines';
import { alsoUsedElsewhere, alsoUsedForIngredient } from './elsewhere';
import { exportData } from './exportData';
import { importData } from './importData';
import { createKitchen, listSections, setPlace } from './kitchens';
import {
  addComponentToDish,
  createComponent,
  createDish,
  createIngredient,
  deleteIngredient,
  getDishDetails,
  getIngredientDetails,
  getVariationInUse,
  saveLines,
  setBaseYield,
  updateIngredient,
} from './library';
import { addDishToMenu, copyMenu, createMenu, getMenuView, menuItemsForSection, setLineSection } from './menus';
import { createProduct, updateProduct } from './products';
import { getDishNeeds, setQuantityPerPortion } from './scaling';
import { searchLibrary } from './search';
import { addSectionItem, listSectionEntries, updateSectionItem } from './sectionItems';
import { getSheetView } from './sheets';
import { restoreSnapshot } from './snapshot';
import { draftOrders, setCount } from './stock';
import { techniquesForIngredient } from './techniques';
import { freshDatabase } from './testing';
import { ensureSupplier } from './products';
import type { Id } from './types';
import type { AllergenCode } from '../core/allergens/allergens';

let db: MepDatabase;
let kitchenId: string;
let sectionId: (name: string) => Promise<Id>;
beforeEach(async () => {
  db = await freshDatabase();
  kitchenId = await createKitchen('Dumbleton Hall', db);
  await setPlace(kitchenId, db);
  sectionId = async (name) => (await listSections(kitchenId, db)).find((s) => s.name === name)!.id;
});
afterEach(async () => {
  await db.delete();
});

const g = (amount: number, unit = 'g') => ({ quantityPerPortion: { amount, unit } });
async function ingredient(name: string, fields: Parameters<typeof updateIngredient>[1] = {}) {
  const id = await createIngredient(name, db);
  if (Object.keys(fields).length) await updateIngredient(id, fields, db);
  return id;
}
async function recipe(name: string, lines: string, makes: { amount: number; unit: string } | null = null) {
  const id = await createComponent(name, kitchenId, db);
  const variation = (await getVariationInUse(id, kitchenId, db))!;
  await saveLines(variation.id, parseShorthand(lines), db);
  if (makes) await setBaseYield(variation.id, makes, db);
  return id;
}
async function priced(ingredientId: Id, pack: { amount: number; unit: string }, pence: number, label?: { contains?: AllergenCode[]; mayContain?: AllergenCode[] }, supplierId: Id | null = null) {
  const product = await createProduct(ingredientId, kitchenId, 'House supplier', db);
  await updateProduct(product, { pack, price: pence, supplierId, ...(label ?? {}) }, db);
  return product;
}
const idOf = async (name: string) => (await db.ingredients.toArray()).find((i) => i.name === name)!.id;
async function componentLine(dishId: Id, componentId: Id, per: { amount: number; unit: string }) {
  await addComponentToDish(dishId, componentId, db);
  const line = (await db.dishComponents.where('dishId').equals(dishId).toArray()).find((l) => l.componentId === componentId)!;
  await setQuantityPerPortion(line.id, per, db);
  return line.id;
}

describe('the rules (DECISIONS 66)', () => {
  it('refuses a product from another ingredient, and clears the product when the ingredient changes', async () => {
    const dish = await createDish('Cheese board', kitchenId, db);
    const brie = await ingredient('Brie', { kind: 'bought-in' });
    const stilton = await ingredient('Stilton', { kind: 'bought-in' });
    const brieProduct = await priced(brie, { amount: 1, unit: 'kg' }, 1200);
    await expect(addDishLine(dish, { kind: 'ingredient', id: stilton }, { productId: brieProduct }, db)).rejects.toThrow(/different ingredient/);
    const line = await addDishLine(dish, { kind: 'ingredient', id: brie }, { productId: brieProduct }, db);
    await expect(setDishLineProduct(line, await priced(stilton, { amount: 1, unit: 'kg' }, 1500), db)).rejects.toThrow(/different ingredient/);
    await updateDishLine(line, { ingredientId: stilton }, db);
    expect(await db.dishComponents.get(line)).toMatchObject({ ingredientId: stilton, productId: null });
  });

  it('keeps component lines free of products, prep notes and in-prep choices', async () => {
    const dish = await createDish('Roast chicken', kitchenId, db);
    const jus = await recipe('Chicken jus', 'chicken stock 2l');
    const line = await addDishLine(dish, { kind: 'component', id: jus }, { prepNote: 'hot', inPrep: true, productId: 'x' }, db);
    expect(await db.dishComponents.get(line)).toMatchObject({ componentId: jus, ingredientId: null, productId: null, prepNote: '', inPrep: null });
    await updateDishLine(line, { inPrep: true, prepNote: 'hot', ...g(40, 'ml') }, db);
    expect(await db.dishComponents.get(line)).toMatchObject({ prepNote: '', inPrep: null, quantityPerPortion: { amount: 40, unit: 'ml' } });
  });

  it('lets the same ingredient sit on two lines, each with its own assignment and prep choice', async () => {
    const dish = await createDish('Sea bass', kitchenId, db);
    const lemon = await ingredient('Lemon');
    const zest = await addDishLine(dish, { kind: 'ingredient', id: lemon }, { prepNote: 'zest', inPrep: false }, db);
    const wedges = await addDishLine(dish, { kind: 'ingredient', id: lemon }, { prepNote: 'cut into wedges', inPrep: true }, db);
    const menu = await createMenu(kitchenId, 'À la carte', { status: 'on-now' }, db);
    const place = await addDishToMenu(menu, dish, null, db);
    await setLineSection(place, zest, await sectionId('Fish'), db);
    await setLineSection(place, wedges, await sectionId('Starters and garnish'), db);
    const view = (await getMenuView(menu, [], db))!;
    const lines = view.courses[0]!.dishes[0]!.lines;
    expect(lines.map((l) => [l.name, l.prepNote, l.sectionId])).toEqual([
      ['Lemon', 'zest', await sectionId('Fish')],
      ['Lemon', 'cut into wedges', await sectionId('Starters and garnish')],
    ]);
  });

  it('removing a line removes its assignments on every menu; undo puts both back', async () => {
    const dish = await createDish('Sea bass', kitchenId, db);
    const cress = await addDishLine(dish, { kind: 'ingredient', id: await ingredient('Watercress') }, {}, db);
    const fish = await sectionId('Fish');
    for (const name of ['Lunch', 'Dinner']) {
      const menu = await createMenu(kitchenId, name, { status: 'on-now' }, db);
      await setLineSection(await addDishToMenu(menu, dish, null, db), cress, fish, db);
    }
    expect(await db.menuSectionAssignments.count()).toBe(2);
    const snapshot = await removeDishLine(cress, db);
    expect(await db.menuSectionAssignments.count()).toBe(0);
    expect(await menuItemsForSection(fish, db)).toEqual([]);
    await restoreSnapshot(snapshot, db);
    expect(await db.menuSectionAssignments.count()).toBe(2);
    expect((await getDishDetails(dish, db))!.lines).toHaveLength(1);
  });

  it('won’t delete an ingredient a dish uses directly', async () => {
    const dish = await createDish('Sea bass', kitchenId, db);
    const cress = await ingredient('Watercress');
    const line = await addDishLine(dish, { kind: 'ingredient', id: cress }, {}, db);
    await expect(deleteIngredient(cress, db)).rejects.toThrow(/still used/);
    await removeDishLine(line, db);
    await deleteIngredient(cress, db);
  });
});

describe('costing (DECISIONS 53, 66)', () => {
  it('adds exactly a priced direct ingredient’s cost, with its yield loss', async () => {
    const sauce = await recipe('Beurre blanc', 'butter 250g', { amount: 500, unit: 'ml' });
    await priced(await idOf('Butter'), { amount: 1, unit: 'kg' }, 800); // 250 g = 200p, 500 ml → 0.4p/ml
    const dish = await createDish('Cod', kitchenId, db);
    await componentLine(dish, sauce, { amount: 50, unit: 'ml' }); // 20p
    const before = await dishCost(dish, kitchenId, db);
    expect(before).toEqual({ perPortion: 20, missing: [] });

    // Samphire: £10 a kg, 20% trim → 20 g costs 20 / 0.8 = 25 g worth = 25p.
    const samphire = await ingredient('Samphire', { yieldLossPercent: 20 });
    await priced(samphire, { amount: 1, unit: 'kg' }, 1000);
    await addDishLine(dish, { kind: 'ingredient', id: samphire }, g(20), db);
    expect(await dishCost(dish, kitchenId, db)).toEqual({ perPortion: 45, missing: [] });
  });

  it('lists an unpriced or amount-less ingredient as missing, never as zero', async () => {
    const dish = await createDish('Sea bass', kitchenId, db);
    await addDishLine(dish, { kind: 'ingredient', id: await ingredient('Watercress') }, g(10), db);
    await addDishLine(dish, { kind: 'ingredient', id: await ingredient('Maldon salt') }, {}, db);
    expect(await dishCost(dish, kitchenId, db)).toEqual({ perPortion: 0, missing: ['watercress (no price)', 'maldon salt (no amount per portion)'] });
  });

  it('counts butter used directly and inside the dish’s sauce, once for each use', async () => {
    const sauce = await recipe('Beurre blanc', 'butter 250g', { amount: 500, unit: 'ml' });
    const butter = await idOf('Butter');
    await priced(butter, { amount: 1, unit: 'kg' }, 800);
    const dish = await createDish('Cod', kitchenId, db);
    await componentLine(dish, sauce, { amount: 50, unit: 'ml' }); // 20p
    await addDishLine(dish, { kind: 'ingredient', id: butter }, g(10), db); // 8p
    expect((await dishCost(dish, kitchenId, db)).perPortion).toBe(28);
  });

  it('changes at once when a direct ingredient’s product changes', async () => {
    const dish = await createDish('Cheese board', kitchenId, db);
    const brie = await ingredient('Brie', { kind: 'bought-in' });
    const cheap = await priced(brie, { amount: 1, unit: 'kg' }, 1000);
    const dear = await priced(brie, { amount: 1, unit: 'kg' }, 3000);
    const line = await addDishLine(dish, { kind: 'ingredient', id: brie }, { ...g(50), productId: cheap }, db);
    expect((await dishCost(dish, kitchenId, db)).perPortion).toBe(50);
    await setDishLineProduct(line, dear, db);
    expect((await dishCost(dish, kitchenId, db)).perPortion).toBe(150);
  });
});

describe('allergens (FS1, DECISIONS 66): safety-critical', () => {
  it('a basic and a bought-in direct ingredient, with may-contain and sub-types, named "on the dish"', async () => {
    const dish = await createDish('Burrata', kitchenId, db);
    await addDishLine(dish, { kind: 'ingredient', id: await ingredient('Hazelnuts', { allergens: ['tree-nuts:hazelnut'] }) }, {}, db);
    const burrata = await ingredient('Burrata', { kind: 'bought-in' });
    await priced(burrata, { amount: 1, unit: 'kg' }, 2000, { contains: ['milk'], mayContain: ['eggs'] });
    await addDishLine(dish, { kind: 'ingredient', id: burrata }, {}, db);
    const allergens = await dishAllergens(dish, kitchenId, db);
    expect(allergens.contains.map((c) => [c.label, c.subTypes, c.from])).toEqual([
      ['Milk', [], ['Burrata (on the dish)']],
      ['Tree nuts', ['hazelnut'], ['Hazelnuts (on the dish)']],
    ]);
    expect(allergens.mayContain.map((m) => m.label)).toEqual(['Eggs']);
    expect(allergens).toMatchObject({ complete: true, empty: false, toConfirm: [] });
  });

  it('a bought-in ingredient with no confirmed product leaves the dish incomplete, with the fix on the dish line', async () => {
    const dish = await createDish('Steak', kitchenId, db);
    const mayo = await ingredient('Mayonnaise', { kind: 'bought-in' });
    const line = await addDishLine(dish, { kind: 'ingredient', id: mayo }, {}, db);
    const before = await dishAllergens(dish, kitchenId, db);
    expect(before.complete).toBe(false);
    expect(before.unconfirmed).toEqual(['Mayonnaise (on the dish)']);
    expect(before.toConfirm).toEqual([expect.objectContaining({ lineId: line, onDish: true, componentName: 'Steak', productId: null })]);

    // Two products (so neither is "the only one"); choosing one with a checked label confirms it.
    await priced(mayo, { amount: 5, unit: 'l' }, 1500, { contains: ['eggs'] });
    const other = await priced(mayo, { amount: 5, unit: 'l' }, 1800, { contains: ['eggs', 'mustard'] });
    expect((await dishAllergens(dish, kitchenId, db)).complete).toBe(false);
    await setDishLineProduct(line, other, db);
    const after = await dishAllergens(dish, kitchenId, db);
    expect(after.complete).toBe(true);
    expect(after.contains.map((c) => c.allergen)).toEqual(['eggs', 'mustard']);
  });

  it('a dish whose only allergen is a direct ingredient’s', async () => {
    const dish = await createDish('Sea bass', kitchenId, db);
    await componentLine(dish, await recipe('Crushed potatoes', 'potato 1kg, olive oil 50ml', { amount: 1, unit: 'kg' }), { amount: 150, unit: 'g' });
    await addDishLine(dish, { kind: 'ingredient', id: await ingredient('Brown shrimp', { allergens: ['crustaceans'] }) }, g(15), db);
    const allergens = await dishAllergens(dish, kitchenId, db);
    expect(allergens.contains.map((c) => [c.allergen, c.from])).toEqual([['crustaceans', ['Brown shrimp (on the dish)']]]);
  });

  it('a mixed dish with an empty component and a complete ingredient is incomplete', async () => {
    const dish = await createDish('Sea bass', kitchenId, db);
    await addComponentToDish(dish, await createComponent('Sauce vierge', kitchenId, db), db);
    await addDishLine(dish, { kind: 'ingredient', id: await ingredient('Watercress') }, {}, db);
    const allergens = await dishAllergens(dish, kitchenId, db);
    expect(allergens).toMatchObject({ empty: false, complete: false, unrecorded: ['Sauce vierge'] });
  });

  it('a dish of only bought-in ingredients (a cheese board) is valid and complete when confirmed', async () => {
    const dish = await createDish('Cheese board', kitchenId, db);
    for (const [name, contains] of [['Brie', ['milk']], ['Oatcakes', ['cereals-gluten:oats']]] as const) {
      const id = await ingredient(name, { kind: 'bought-in' });
      await priced(id, { amount: 1, unit: 'kg' }, 1000, { contains: [...contains] });
      await addDishLine(dish, { kind: 'ingredient', id }, g(40), db);
    }
    const allergens = await dishAllergens(dish, kitchenId, db);
    expect(allergens).toMatchObject({ complete: true, empty: false });
    expect(allergens.contains.map((c) => [c.allergen, c.subTypes])).toEqual([
      ['cereals-gluten', ['oats']],
      ['milk', []],
    ]);
    expect((await dishCost(dish, kitchenId, db)).perPortion).toBe(80);
  });

  it('an ingredient added to order (not in prep) still counts', async () => {
    const dish = await createDish('Burrata', kitchenId, db);
    await addDishLine(dish, { kind: 'ingredient', id: await ingredient('Pesto', { allergens: ['tree-nuts', 'milk'] }) }, { prepNote: 'to finish', inPrep: false }, db);
    expect((await dishAllergens(dish, kitchenId, db)).contains.map((c) => c.allergen)).toEqual(['milk', 'tree-nuts']);
  });

  it('a dish with nothing on it is empty: "not known yet"', async () => {
    const dish = await createDish('New dish', kitchenId, db);
    expect(await dishAllergens(dish, kitchenId, db)).toMatchObject({ empty: true, complete: false });
  });
});

describe('scaling (S1, DECISIONS 41–42)', () => {
  it('a mixed dish at 1 and 40 portions, in the written order', async () => {
    const dish = await createDish('Roast chicken', kitchenId, db);
    const jus = await recipe('Chicken jus', 'chicken stock 2l', { amount: 2, unit: 'l' });
    await componentLine(dish, jus, { amount: 40, unit: 'ml' });
    await addDishLine(dish, { kind: 'ingredient', id: await ingredient('Watercress') }, g(10), db);
    await addDishLine(dish, { kind: 'ingredient', id: await ingredient('Maldon salt') }, { quantityPerPortion: { amount: 1, unit: 'pinch' } }, db);
    const one = await getDishNeeds(dish, kitchenId, 1, db);
    expect(one.map((n) => [n.kind, n.needed])).toEqual([
      ['component', '40ml'],
      ['ingredient', '10g'],
      ['ingredient', '1 pinch'],
    ]);
    const forty = await getDishNeeds(dish, kitchenId, 40, db);
    expect(forty.map((n) => n.needed)).toEqual(['1.6l', '400g', '40 pinches']);
    expect(forty[2]).toMatchObject({ kind: 'ingredient', estimate: expect.stringMatching(/tsp|tbsp/) });
  });

  it('an ingredient with no amount scales to "amount not set", never a guess', async () => {
    const dish = await createDish('Sea bass', kitchenId, db);
    await addDishLine(dish, { kind: 'ingredient', id: await ingredient('Dill') }, {}, db);
    expect((await getDishNeeds(dish, kitchenId, 40, db))[0]).toMatchObject({ kind: 'ingredient', needed: null, amount: null });
  });

  it('a count unit, with and without the chef’s weight for it', async () => {
    const dish = await createDish('Sea bass', kitchenId, db);
    const lemon = await ingredient('Lemon');
    await addDishLine(dish, { kind: 'ingredient', id: lemon }, { quantityPerPortion: { amount: 0.25, unit: 'each' } }, db);
    expect((await getDishNeeds(dish, kitchenId, 40, db))[0]).toMatchObject({ needed: '10', estimate: null });
    await updateIngredient(lemon, { unitWeights: { each: 110 } }, db);
    expect((await getDishNeeds(dish, kitchenId, 40, db))[0]).toMatchObject({ needed: '10', estimate: expect.stringContaining('1.1kg') });
  });
});

describe('on today’s sheet (DECISIONS 67)', () => {
  async function dishWith(name: string, lines: [string, string, boolean | null, number][]) {
    const dish = await createDish(name, kitchenId, db);
    for (const [ingredientName, prepNote, inPrep, grams] of lines) {
      await addDishLine(dish, { kind: 'ingredient', id: await ingredient(ingredientName) }, { prepNote, inPrep, ...g(grams) }, db);
    }
    return dish;
  }
  const sheetItems = async (sheetId: Id) => (await getSheetView(sheetId, kitchenId, db))!.items.map((i) => [i.name, i.amount]);

  it('two dishes needing picked watercress give one combined to-do, saying which dishes', async () => {
    const chicken = await dishWith('Roast chicken', [['Watercress', 'picked', true, 10]]);
    const bass = await dishWith('Sea bass', [['Watercress', 'Picked.', true, 5]]);
    const first = await addDishToSheet(chicken, 20, db);
    const second = await addDishToSheet(bass, 20, db);
    expect([first.added, second.added]).toEqual([1, 1]);
    expect(await sheetItems(second.sheetId)).toEqual([['Watercress, picked (for Roast chicken, Sea bass)', '300g']]);
  });

  it('never combines different prep, and leaves to-order and undecided lines off', async () => {
    const chicken = await dishWith('Roast chicken', [
      ['Watercress', 'picked', true, 10],
      ['Watercress', 'to finish', false, 2],
      ['Basil', 'torn to order', null, 2],
    ]);
    const { sheetId, added } = await addDishToSheet(chicken, 10, db);
    expect(added).toBe(1);
    expect(await sheetItems(sheetId)).toEqual([['Watercress, picked (for Roast chicken)', '100g']]);
  });

  it('keeps amounts apart when their units can’t be added', async () => {
    const one = await dishWith('Roast chicken', [['Lemon', 'cut into wedges', true, 0]]);
    await db.dishComponents.where('dishId').equals(one).modify({ quantityPerPortion: { amount: 0.25, unit: 'each' } });
    const two = await dishWith('Sea bass', [['Lemon', 'cut into wedges', true, 30]]);
    await addDishToSheet(one, 4, db);
    const { sheetId } = await addDishToSheet(two, 4, db);
    expect(await sheetItems(sheetId)).toEqual([
      ['Lemon, cut into wedges (for Roast chicken)', '1'],
      ['Lemon, cut into wedges (for Sea bass)', '120g'],
    ]);
  });

  it('counts components and to-dos in "added"', async () => {
    const dish = await dishWith('Roast chicken', [['Watercress', 'picked', true, 10]]);
    await addComponentToDish(dish, await createComponent('Chicken jus', kitchenId, db), db);
    expect((await addDishToSheet(dish, null, db)).added).toBe(2);
  });

  it('a remembered in-prep choice survives export and import', async () => {
    const dish = await dishWith('Roast chicken', [['Watercress', 'picked', true, 10], ['Basil', 'torn to order', false, 2]]);
    const target = await freshDatabase();
    await importData(await exportData(db), target);
    expect((await target.dishComponents.where('dishId').equals(dish).sortBy('order')).map((l) => [l.prepNote, l.inPrep])).toEqual([
      ['picked', true],
      ['torn to order', false],
    ]);
    await target.delete();
  });
});

describe('sections: assignments, lists, counts and orders', () => {
  it('a section looks after an assigned ingredient: on its list, counted against par, and ordered by supplier', async () => {
    const larder = await sectionId('Starters and garnish');
    const dish = await createDish('Sea bass', kitchenId, db);
    const cress = await ingredient('Watercress');
    const line = await addDishLine(dish, { kind: 'ingredient', id: cress }, { prepNote: 'picked', ...g(10) }, db);
    const menu = await createMenu(kitchenId, 'À la carte', { status: 'on-now' }, db);
    await setLineSection(await addDishToMenu(menu, dish, null, db), line, larder, db);

    expect(await menuItemsForSection(larder, db)).toEqual([{ kind: 'ingredient', id: cress, name: 'Watercress', menuNames: ['À la carte'] }]);
    expect((await listSectionEntries([larder], db)).map((e) => [e.name, e.ingredientId, e.stored])).toEqual([['Watercress', cress, null]]);

    // Given a par, it's a section item like any standing ingredient: counted and ordered.
    const brakes = await ensureSupplier(kitchenId, 'Brakes', db);
    await priced(cress, { amount: 500, unit: 'g' }, 400, undefined, brakes);
    const item = await addSectionItem(larder, { ingredientId: cress }, db);
    await updateSectionItem(item, { par: { amount: 1, unit: 'kg' } }, db);
    await setCount(larder, item, { amount: 200, unit: 'g' }, '2026-11-30', db);
    const [order] = await draftOrders(kitchenId, db);
    expect(order!.supplier?.name).toBe('Brakes');
    expect(order!.lines).toEqual([expect.objectContaining({ ingredientName: 'Watercress', packs: 2 })]);
    expect((await listSectionEntries([larder], db)).map((e) => [e.name, e.menuNames])).toEqual([['Watercress', ['À la carte']]]);
  });

  it('copying a menu copies ingredient assignments too', async () => {
    const larder = await sectionId('Starters and garnish');
    const dish = await createDish('Sea bass', kitchenId, db);
    const line = await addDishLine(dish, { kind: 'ingredient', id: await ingredient('Watercress') }, {}, db);
    const menu = await createMenu(kitchenId, 'Winter', { status: 'on-now' }, db);
    await setLineSection(await addDishToMenu(menu, dish, null, db), line, larder, db);
    const copy = await copyMenu(menu, 'Spring', db);
    const view = (await getMenuView(copy, [], db))!;
    expect(view.courses[0]!.dishes[0]!.lines[0]).toMatchObject({ name: 'Watercress', sectionId: larder });
  });

  it('readiness counts components only; a dish of only ingredients has none', async () => {
    const board = await createDish('Cheese board', kitchenId, db);
    await addDishLine(board, { kind: 'ingredient', id: await ingredient('Brie') }, {}, db);
    const menu = await createMenu(kitchenId, 'Bar', { status: 'on-now' }, db);
    await addDishToMenu(menu, board, null, db);
    const view = (await getMenuView(menu, [], db))!;
    expect(view.readiness).toEqual({ ready: 0, total: 0 });
    expect(view.courses[0]!.dishes[0]!.components).toEqual([]);
    expect(view.courses[0]!.dishes[0]!.lines).toHaveLength(1);
  });
});

describe('who uses an ingredient (I1, A9, R2)', () => {
  it('lists dishes using it directly, finds them in search, and reads technique words in prep notes', async () => {
    const dish = await createDish('Duck salad', kitchenId, db);
    const carrot = await ingredient('Carrot', { aliases: ['carrots'] });
    await addDishLine(dish, { kind: 'ingredient', id: carrot }, { prepNote: 'julienne' }, db);
    const details = (await getIngredientDetails(carrot, db))!;
    expect(details.dishes.map((d) => d.name)).toEqual(['Duck salad']);
    expect(details.onDish.has(dish)).toBe(true);
    expect((await searchLibrary('carrots', db)).dishes.map((d) => d.name)).toEqual(['Duck salad']);
    const applied = await techniquesForIngredient(carrot, db);
    expect(applied.map((a) => [a.technique.name, a.dishes.map((d) => d.name)])).toEqual([['Julienne', ['Duck salad']]]);
  });

  it('also used elsewhere: a component’s ingredient on another dish directly, and an ingredient as the subject', async () => {
    const sauce = await recipe('Salsa verde', 'parsley 50g, capers 20g');
    const parsley = await idOf('Parsley');
    const lamb = await createDish('Lamb', kitchenId, db);
    await addComponentToDish(lamb, sauce, db);
    const bass = await createDish('Sea bass', kitchenId, db);
    await addDishLine(bass, { kind: 'ingredient', id: parsley }, { prepNote: 'picked' }, db);
    const menu = await createMenu(kitchenId, 'À la carte', { status: 'on-now' }, db);
    await addDishToMenu(menu, lamb, null, db);
    await addDishToMenu(menu, bass, null, db);
    expect(await alsoUsedElsewhere(sauce, kitchenId, db)).toEqual([{ name: 'Parsley', uses: ['À la carte: sea bass'] }]);
    expect(await alsoUsedForIngredient(parsley, kitchenId, ['Sea bass'], db)).toEqual([{ name: 'Parsley', uses: ['À la carte: lamb'] }]);
  });
});

describe('the upgrade changes nothing a dish shows', () => {
  it('a v9 export of component-only dishes reads, costs, scales and shows allergens exactly as before', async () => {
    const sauce = await recipe('Beurre blanc', 'butter 250g, white wine 100ml', { amount: 500, unit: 'ml' });
    await priced(await idOf('Butter'), { amount: 1, unit: 'kg' }, 800);
    await updateIngredient(await idOf('Butter'), { allergens: ['milk'] }, db);
    const cod = await recipe('Cod portions', 'cod 10', { amount: 10, unit: 'portion' });
    const dish = await createDish('Cornish cod', kitchenId, db);
    await componentLine(dish, cod, { amount: 1, unit: 'portion' });
    await componentLine(dish, sauce, { amount: 50, unit: 'ml' });
    const menu = await createMenu(kitchenId, 'À la carte', { status: 'on-now' }, db);
    const place = await addDishToMenu(menu, dish, null, db);
    const lines = await db.dishComponents.where('dishId').equals(dish).sortBy('order');
    await setLineSection(place, lines[1]!.id, await sectionId('Meat'), db);

    const shows = async (database: MepDatabase) => ({
      details: (await getDishDetails(dish, database))!.lines.map((l) => [l.kind, l.line.id, l.line.quantityPerPortion]),
      cost: await dishCost(dish, kitchenId, database),
      allergens: await dishAllergens(dish, kitchenId, database),
      needs: (await getDishNeeds(dish, kitchenId, 40, database)).map((n) => n.needed),
      menu: (await getMenuView(menu, [], database))!.courses[0]!.dishes[0]!.components.map((c) => [c.component.name, c.sectionId, c.ready]),
    });
    const before = await shows(db);

    // The same data as a v9 export: no v10 fields on dish lines or assignments.
    const files = unzipSync(await exportData(db));
    const data = JSON.parse(strFromU8(files['data.json']!));
    data.schemaVersion = 9;
    for (const row of data.tables.dishComponents) for (const field of ['ingredientId', 'productId', 'prepNote', 'inPrep']) delete row[field];
    for (const row of data.tables.menuSectionAssignments) for (const field of ['ingredientId', 'dishLineId']) delete row[field];
    const target = await freshDatabase();
    await importData(zipSync({ ...files, 'data.json': strToU8(JSON.stringify(data)) }), target);
    expect(await shows(target)).toEqual(before);
    await target.delete();
  });
});

describe('acceptance: roast chicken, three components and three direct ingredients', () => {
  it('one ordered list; costs, allergens, scaling and assignments cover all six', async () => {
    const dish = await createDish('Roast chicken', kitchenId, db);
    const chicken = await recipe('Roast chicken', 'chicken 10', { amount: 1800, unit: 'g' });
    const puree = await recipe('Potato purée', 'potato 1kg, butter 200g', { amount: 1200, unit: 'g' });
    const jus = await recipe('Chicken jus', 'chicken stock 2l', { amount: 1, unit: 'l' });
    await componentLine(dish, chicken, { amount: 180, unit: 'g' });
    await componentLine(dish, puree, { amount: 120, unit: 'g' });
    await componentLine(dish, jus, { amount: 40, unit: 'ml' });
    await updateIngredient(await idOf('Butter'), { allergens: ['milk'] }, db);
    const cress = await addDishLine(dish, { kind: 'ingredient', id: await ingredient('Watercress') }, { ...g(10), prepNote: 'picked and washed', inPrep: true }, db);
    await addDishLine(dish, { kind: 'ingredient', id: await ingredient('Lemon', { allergens: [] }) }, { quantityPerPortion: { amount: 0.25, unit: 'each' }, prepNote: 'cut into wedges', inPrep: true }, db);
    await addDishLine(dish, { kind: 'ingredient', id: await ingredient('Maldon salt') }, { quantityPerPortion: { amount: 1, unit: 'pinch' }, prepNote: 'to finish', inPrep: false }, db);
    await priced(await idOf('Watercress'), { amount: 1, unit: 'kg' }, 1200);

    const details = (await getDishDetails(dish, db))!;
    expect(details.lines.map((l) => (l.kind === 'component' ? l.component.name : l.ingredient.name))).toEqual(['Roast chicken', 'Potato purée', 'Chicken jus', 'Watercress', 'Lemon', 'Maldon salt']);
    expect((await getDishNeeds(dish, kitchenId, 1, db)).map((n) => n.needed)).toEqual(['180g', '120g', '40ml', '10g', '¼', '1 pinch']);
    const cost = await dishCost(dish, kitchenId, db);
    expect(cost.missing).toEqual(expect.arrayContaining(['lemon (no price)', 'maldon salt (no price)', 'chicken (no price) in roast chicken']));
    expect(cost.missing).not.toContain('watercress (no price)');
    expect((await dishAllergens(dish, kitchenId, db)).contains.map((c) => c.from)).toEqual([['Butter (via Potato purée)']]);

    const menu = await createMenu(kitchenId, 'À la carte', { status: 'on-now' }, db);
    const place = await addDishToMenu(menu, dish, null, db);
    await setLineSection(place, cress, await sectionId('Starters and garnish'), db);
    const lines = (await getMenuView(menu, [], db))!.courses[0]!.dishes[0]!.lines;
    expect(lines).toHaveLength(6);
    expect(lines.filter((l) => l.sectionId).map((l) => l.name)).toEqual(['Watercress']);
  });
});

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseShorthand } from '../core/ingredients/shorthand';
import { dishAllergens } from './allergens';
import { dishCost } from './costing';
import type { MepDatabase } from './db';
import { createKitchen, listSections, setPlace } from './kitchens';
import { addComponentToDish, createComponent, createDish, getDishDetails, getVariationInUse, saveLines, saveSteps, setBaseYield, updateComponent, updateIngredient } from './library';
import { addDishToMenu, createMenu, getMenuView, setComponentSection } from './menus';
import { createProduct, updateProduct } from './products';
import { setQuantityPerPortion } from './scaling';
import { addSectionItem } from './sectionItems';
import { freshDatabase } from './testing';
import { keepAsComponent, listTidyCandidates, undoTidy, useIngredientDirectly } from './tidy';
import type { Id } from './types';

let db: MepDatabase;
let kitchenId: string;
beforeEach(async () => {
  db = await freshDatabase();
  kitchenId = await createKitchen('Dumbleton Hall', db);
  await setPlace(kitchenId, db);
});
afterEach(async () => {
  await db.delete();
});

async function component(name: string, lines = '', makes: { amount: number; unit: string } | null = null) {
  const id = await createComponent(name, kitchenId, db);
  const variation = (await getVariationInUse(id, kitchenId, db))!;
  if (lines) await saveLines(variation.id, parseShorthand(lines), db);
  if (makes) await setBaseYield(variation.id, makes, db);
  // saveLines and setBaseYield touch the variation and version, not the component: still unedited.
  return id;
}
async function onDish(dishName: string, componentId: Id, per = { amount: 5, unit: 'g' }) {
  const dish = (await db.dishes.toArray()).find((d) => d.name === dishName)?.id ?? (await createDish(dishName, kitchenId, db));
  await addComponentToDish(dish, componentId, db);
  const line = (await db.dishComponents.where('dishId').equals(dish).toArray()).find((l) => l.componentId === componentId)!;
  await setQuantityPerPortion(line.id, per, db);
  return dish;
}
const candidates = async () => (await listTidyCandidates(kitchenId, db)).map((c) => [c.component.name, c.reason]);

describe('the review list (DECISION 68)', () => {
  it('offers "Basil", an empty "Apple" and one another recipe uses, never "Pickled shallot", one with a method or history', async () => {
    await onDish('Burrata', await component('Basil', 'basil 50g'));
    await onDish('Pork', await component('Apple'));
    await onDish('Pork', await component('Pickled shallot', 'shallot 200g'));
    const method = await component('Chervil', 'chervil 20g');
    await saveSteps((await getVariationInUse(method, kitchenId, db))!.id, ['Pick the leaves'], db);
    await onDish('Pork', method);
    const renamed = await component('Sage', 'sage 10g');
    await updateComponent(renamed, { name: 'Sage leaves' }, db);
    await onDish('Pork', renamed);
    const inRecipe = await component('Tarragon', 'tarragon 10g');
    await component('Béarnaise', 'tarragon 10g, butter 250g');
    await db.lines.add({ versionId: (await getVariationInUse((await db.components.where('name').equals('Béarnaise').first())!.id, kitchenId, db))!.currentVersionId!, ingredientId: null, componentId: inRecipe, productId: null, quantity: 10, unit: 'g', prepNote: '', order: 2 });
    await onDish('Steak', inRecipe);
    await component('Mint'); // on no dish: nothing to tidy

    expect(await candidates()).toEqual([
      ['Apple', 'empty: no recipe yet, on 1 dish'],
      ['Basil', 'no method, one ingredient: basil, on 1 dish'],
      ['Tarragon', 'no method, one ingredient: tarragon, on 1 dish and in 1 recipe'],
    ]);
  });

  it('a cut name is likely; an empty one that sounds made is listed to check', async () => {
    await onDish('Lamb', await component('Chopped parsley'));
    await onDish('Lamb', await component('Chive oil'));
    const list = await listTidyCandidates(kitchenId, db);
    expect(list.map((c) => [c.component.name, c.group, c.ingredientName, c.prepNote])).toEqual([
      ['Chive oil', 'check', 'Chive oil', ''],
      ['Chopped parsley', 'likely', 'Parsley', 'chopped'],
    ]);
  });

  it('remembers "Keep as a component"', async () => {
    const basil = await component('Basil', 'basil 50g');
    await onDish('Burrata', basil);
    await keepAsComponent(basil, db);
    expect(await candidates()).toEqual([]);
  });
});

describe('Use basil directly', () => {
  it('keeps order, amounts, prep notes and assignments; cost and allergens stay the same; removed with Undo', async () => {
    const basil = await component('Basil', 'basil 100g', { amount: 100, unit: 'g' });
    const basilId = (await db.ingredients.where('name').equals('Basil').first())!.id;
    await updateIngredient(basilId, { allergens: ['celery'] }, db); // any allergen, to see it carried
    await updateProduct(await createProduct(basilId, kitchenId, 'Herb co', db), { pack: { amount: 100, unit: 'g' }, price: 200 }, db);
    const burrata = await component('Burrata', 'burrata 1');
    const dish = await onDish('Burrata salad', burrata, { amount: 1, unit: 'each' });
    await onDish('Burrata salad', basil, { amount: 5, unit: 'g' });
    const lineBefore = (await db.dishComponents.where('dishId').equals(dish).sortBy('order'))[1]!;
    const menu = await createMenu(kitchenId, 'À la carte', { status: 'on-now' }, db);
    const place = await addDishToMenu(menu, dish, null, db);
    const larder = (await listSections(kitchenId, db))[0]!.id;
    await setComponentSection(place, basil, larder, db);
    const costBefore = await dishCost(dish, kitchenId, db);
    const allergensBefore = (await dishAllergens(dish, kitchenId, db)).contains.map((c) => c.allergen);

    const result = await useIngredientDirectly(basil, kitchenId, db);
    expect(result).toMatchObject({ removed: true, stillUsedBy: [], dishLines: 1, createdIngredientId: null });
    const details = (await getDishDetails(dish, db))!;
    expect(details.lines.map((l) => [l.kind, l.line.id, l.line.order, l.line.quantityPerPortion, l.line.prepNote, l.line.inPrep])).toEqual([
      ['component', expect.any(String), 0, { amount: 1, unit: 'each' }, '', null],
      ['ingredient', lineBefore.id, 1, { amount: 5, unit: 'g' }, '', null],
    ]);
    const view = (await getMenuView(menu, [], db))!.courses[0]!.dishes[0]!;
    expect(view.lines.map((l) => [l.name, l.sectionId])).toEqual([['Burrata', null], ['Basil', larder]]);
    expect((await dishCost(dish, kitchenId, db)).perPortion).toBe(costBefore.perPortion);
    expect((await dishAllergens(dish, kitchenId, db)).contains.map((c) => c.allergen)).toEqual(allergensBefore);
    expect(await db.components.get(basil)).toBeUndefined();

    // One Undo restores exactly.
    await undoTidy(result, db);
    expect(await db.components.get(basil)).toBeDefined();
    expect(await db.dishComponents.get(lineBefore.id)).toEqual(lineBefore);
    expect((await getMenuView(menu, [], db))!.courses[0]!.dishes[0]!.components.map((c) => [c.component.name, c.sectionId])).toEqual([
      ['Burrata', null],
      ['Basil', larder],
    ]);
    expect((await getComponentLines(basil)).length).toBe(1);
  });

  it('an empty component becomes a new ingredient of its name, gone again on Undo', async () => {
    const apple = await component('Apple');
    const dish = await onDish('Pork', apple);
    const result = await useIngredientDirectly(apple, kitchenId, db);
    expect(result.createdIngredientId).not.toBeNull();
    expect((await getDishDetails(dish, db))!.ingredients.map((i) => i.ingredient.name)).toEqual(['Apple']);
    await undoTidy(result, db);
    expect(await db.ingredients.get(result.createdIngredientId!)).toBeUndefined();
    expect((await getDishDetails(dish, db))!.components.map((c) => c.component.name)).toEqual(['Apple']);
  });

  it('a component still on a section list stays, and says so', async () => {
    const basil = await component('Basil', 'basil 50g');
    await onDish('Burrata', basil);
    const fish = (await listSections(kitchenId, db)).find((s) => s.name === 'Fish')!.id;
    await addSectionItem(fish, { componentId: basil }, db);
    expect((await listTidyCandidates(kitchenId, db))[0]!.stillUsedBy).toEqual(['the Fish section list']);
    const result = await useIngredientDirectly(basil, kitchenId, db);
    expect(result).toMatchObject({ removed: false, stillUsedBy: ['the Fish section list'] });
    expect(await db.components.get(basil)).toBeDefined();
  });

  it('"Chopped parsley" becomes parsley, chopped (with the line’s own note), using the Parsley already there', async () => {
    await component('Salsa verde', 'parsley 50g');
    const parsleyId = (await db.ingredients.where('name').equals('Parsley').first())!.id;
    const chopped = await component('Chopped parsley');
    const dish = await onDish('Lamb', chopped);
    const line = (await db.dishComponents.where('dishId').equals(dish).first())!;
    await db.dishComponents.update(line.id, { prepNote: 'to finish' });
    const result = await useIngredientDirectly(chopped, kitchenId, db);
    expect(result).toMatchObject({ removed: true, createdIngredientId: null });
    expect(await db.dishComponents.get(line.id)).toMatchObject({ componentId: null, ingredientId: parsleyId, prepNote: 'chopped, to finish', inPrep: null });
    await undoTidy(result, db);
    expect(await db.dishComponents.get(line.id)).toMatchObject({ componentId: chopped, ingredientId: null, prepNote: 'to finish' });
  });

  it('"Chive oil", bought in: the dish uses a new Chive oil ingredient', async () => {
    const oil = await component('Chive oil');
    const dish = await onDish('Mackerel', oil);
    const result = await useIngredientDirectly(oil, kitchenId, db);
    expect((await getDishDetails(dish, db))!.ingredients.map((i) => i.ingredient.name)).toEqual(['Chive oil']);
    expect(await db.components.get(oil)).toBeUndefined();
    await undoTidy(result, db);
    expect(await db.ingredients.get(result.createdIngredientId!)).toBeUndefined();
  });

  it('"Butter" used in another recipe: that recipe’s lines (every version) become butter too, and the component goes; Undo restores', async () => {
    const butter = await component('Butter');
    await onDish('Steak', butter);
    const sauce = await component('Beurre blanc', 'shallot 20g');
    const versionId = (await getVariationInUse(sauce, kitchenId, db))!.currentVersionId!;
    const recipeLine = await db.lines.add({ versionId, ingredientId: null, componentId: butter, productId: null, quantity: 250, unit: 'g', prepNote: 'cold, diced', order: 1 });
    const before = (await db.lines.get(recipeLine))!;

    const result = await useIngredientDirectly(butter, kitchenId, db);
    expect(result).toMatchObject({ removed: true, dishLines: 1, recipeLines: 1 });
    expect(await db.lines.get(recipeLine)).toMatchObject({ componentId: null, ingredientId: result.createdIngredientId, quantity: 250, unit: 'g', prepNote: 'cold, diced' });
    expect(await db.components.get(butter)).toBeUndefined();

    await undoTidy(result, db);
    expect(await db.lines.get(recipeLine)).toEqual(before);
    expect(await db.components.get(butter)).toBeDefined();
  });

  it('refuses one that may not be offered', async () => {
    const pickled = await component('Pickled shallot', 'shallot 200g');
    await onDish('Pork', pickled);
    await expect(useIngredientDirectly(pickled, kitchenId, db)).rejects.toThrow(/preparation/);
  });
});

async function getComponentLines(id: Id) {
  const variation = (await getVariationInUse(id, kitchenId, db))!;
  return db.lines.where('versionId').equals(variation.currentVersionId!).toArray();
}

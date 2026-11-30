import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseShorthand } from '../core/ingredients/shorthand';
import { bulkUpdateComponents, bulkUpdateDishes } from './bulk';
import type { MepDatabase } from './db';
import { addDishLine } from './dishLines';
import { exportData } from './exportData';
import { createKitchen, listSections } from './kitchens';
import { createComponent, createDish, createIngredient, getDishDetails, getVariationInUse, saveLines, updateIngredient } from './library';
import { addDishToMenu, createMenu, setLineSection } from './menus';
import { mergeComponents, mergeIngredients } from './merge';
import { createProduct } from './products';
import { addSectionItem } from './sectionItems';
import { restoreSnapshot } from './snapshot';
import { ensureTag } from './tags';
import { freshDatabase } from './testing';
import { createVariation } from './variations';

let db: MepDatabase;
let kitchenId: string;
beforeEach(async () => {
  db = await freshDatabase();
  kitchenId = await createKitchen('Dumbleton Hall', db);
});
afterEach(async () => {
  await db.delete();
});

/** Everything in the notebook, to compare before a merge and after its Undo. */
async function everything() {
  const { strFromU8, unzipSync } = await import('fflate');
  const data = JSON.parse(strFromU8(unzipSync(await exportData(db))['data.json']!)) as { tables: Record<string, { id?: string }[]> };
  return Object.fromEntries(Object.entries(data.tables).map(([t, rows]) => [t, rows.map((r) => JSON.stringify(r)).sort()]));
}

describe('merging ingredients (DT2)', () => {
  it('moves recipe lines, dish lines, products and sections; keeps the name as an alias; Undo restores exactly', async () => {
    const sauce = await createComponent('Salsa verde', kitchenId, db);
    await saveLines((await getVariationInUse(sauce, kitchenId, db))!.id, parseShorthand('scallion 20g, parsley 50g'), db);
    const scallion = (await db.ingredients.where('name').equals('Scallion').first())!.id;
    const springOnion = await createIngredient('Spring onion', db);
    await updateIngredient(scallion, { allergens: [] }, db);
    await updateIngredient(springOnion, { aliases: ['Green onion'] }, db);
    const dish = await createDish('Crab', kitchenId, db);
    const line = await addDishLine(dish, { kind: 'ingredient', id: scallion }, { prepNote: 'sliced' }, db);
    await createProduct(scallion, kitchenId, 'Watts Farms', db);
    const fish = (await listSections(kitchenId, db)).find((s) => s.name === 'Fish')!.id;
    await addSectionItem(fish, { ingredientId: scallion }, db);
    const before = await everything();

    const result = await mergeIngredients(springOnion, scallion, db);
    expect(result).toMatchObject({ keptName: 'Spring onion', goneName: 'Scallion' });
    expect(await db.ingredients.get(scallion)).toBeUndefined();
    expect(await db.ingredients.get(springOnion)).toMatchObject({ aliases: ['Green onion', 'Scallion'], allergens: [] });
    expect(await db.lines.where('ingredientId').equals(springOnion).count()).toBe(1);
    expect(await db.dishComponents.get(line)).toMatchObject({ ingredientId: springOnion, prepNote: 'sliced' });
    expect(await db.products.where('ingredientId').equals(springOnion).count()).toBe(1);
    expect(await db.sectionItems.where('ingredientId').equals(springOnion).count()).toBe(1);

    await restoreSnapshot(result.snapshot, db);
    expect(await everything()).toEqual(before);
  });

  it('keeps every allergen either recorded', async () => {
    const a = await createIngredient('Crème fraîche', db);
    const b = await createIngredient('Creme fraiche (Isigny)', db);
    await updateIngredient(a, { allergens: ['milk'] }, db);
    await updateIngredient(b, { allergens: ['milk', 'sulphites'] }, db);
    await mergeIngredients(a, b, db);
    expect((await db.ingredients.get(a))!.allergens).toEqual(['milk', 'sulphites']);
  });
});

describe('merging components (DT2)', () => {
  it('moves variations, dishes and sections; a dish with both keeps one line and its sections; Undo restores exactly', async () => {
    const kept = await createComponent('Beurre blanc', kitchenId, db);
    const gone = await createComponent('Beurre Blanc sauce', kitchenId, db);
    await saveLines((await getVariationInUse(gone, kitchenId, db))!.id, parseShorthand('butter 250g, shallot 20g'), db);
    await createVariation(gone, { source: 'idea', sourceDetail: null, note: 'brown the butter' }, db);
    const both = await createDish('Hake', kitchenId, db);
    const keptLine = await addDishLine(both, { kind: 'component', id: kept }, {}, db);
    const goneLine = await addDishLine(both, { kind: 'component', id: gone }, {}, db);
    const only = await createDish('Brill', kitchenId, db);
    const onlyLine = await addDishLine(only, { kind: 'component', id: gone }, {}, db);
    const menu = await createMenu(kitchenId, 'À la carte', {}, db);
    const place = await addDishToMenu(menu, only, null, db);
    const sauce = (await listSections(kitchenId, db)).find((s) => s.name === 'Fish')!.id;
    await setLineSection(place, onlyLine, sauce, db);
    const before = await everything();

    const result = await mergeComponents(kept, gone, db);
    expect(await db.components.get(gone)).toBeUndefined();
    expect((await db.components.get(kept))!.aliases).toEqual(['Beurre Blanc sauce']);
    expect(await db.variations.where('componentId').equals(kept).count()).toBe(3);
    expect((await getDishDetails(both, db))!.lines.map((l) => l.line.id)).toEqual([keptLine]);
    expect(await db.dishComponents.get(goneLine)).toBeUndefined();
    expect(await db.dishComponents.get(onlyLine)).toMatchObject({ componentId: kept });
    expect(await db.menuSectionAssignments.where('dishLineId').equals(onlyLine).first()).toMatchObject({ componentId: kept, sectionId: sauce });

    await restoreSnapshot(result.snapshot, db);
    expect(await everything()).toEqual(before);
  });

  it('refuses when one is inside the other’s recipe', async () => {
    const stock = await createComponent('Chicken stock', kitchenId, db);
    const jus = await createComponent('Chicken jus', kitchenId, db);
    await saveLines((await getVariationInUse(jus, kitchenId, db))!.id, parseShorthand('chicken stock 2l'), db);
    await expect(mergeComponents(stock, jus, db)).rejects.toThrow(/uses the other in its recipe/);
  });
});

describe('changing several at once (DT2)', () => {
  it('tags, kitchen and workplace on dishes; type, tags and workplace on components; Undo restores', async () => {
    const a = await createDish('Crab', kitchenId, db);
    const b = await createDish('Hake', null, db);
    const summer = await ensureTag('summer', db);
    expect((await bulkUpdateDishes([a, b], { kind: 'add-tag', tagId: summer }, db)).changed).toBe(2);
    const { snapshot, changed } = await bulkUpdateDishes([a, b], { kind: 'kitchen', kitchenId }, db);
    expect(changed).toBe(1);
    expect((await db.dishes.get(b))!.kitchenId).toBe(kitchenId);
    await restoreSnapshot(snapshot, db);
    expect((await db.dishes.get(b))!.kitchenId).toBeNull();
    expect((await db.dishes.get(b))!.tagIds).toEqual([summer]);

    const c1 = await createComponent('Jus', kitchenId, db);
    const c2 = await createComponent('Gel', kitchenId, db);
    const sauces = (await db.listValues.toArray()).find((v) => v.value === 'Sauces and emulsions')!.id;
    await bulkUpdateComponents([c1, c2], { kind: 'type', typeId: sauces }, kitchenId, db);
    expect((await db.components.bulkGet([c1, c2])).map((c) => c!.typeId)).toEqual([sauces, sauces]);
    const own = await bulkUpdateComponents([c1, c2], { kind: 'workplace', workplace: false }, kitchenId, db);
    expect((await getVariationInUse(c1, kitchenId, db))!.workplace).toBe(false);
    await restoreSnapshot(own.snapshot, db);
    expect((await getVariationInUse(c1, kitchenId, db))!.workplace).toBe(true);
  });
});

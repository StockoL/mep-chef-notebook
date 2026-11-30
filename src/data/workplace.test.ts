import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { MepDatabase } from './db';
import { createKitchen } from './kitchens';
import { createComponent, createDish, getVariationInUse, updateDish } from './library';
import { copyMenu, createMenu, updateMenu } from './menus';
import { freshDatabase } from './testing';
import { NO_KITCHEN_ID } from './types';
import { componentWorkplace, createVariation, forkVariation, setVariationWorkplace } from './variations';

let db: MepDatabase;
let kitchenId: string;
beforeEach(async () => {
  db = await freshDatabase();
  kitchenId = await createKitchen('Dumbleton Hall', db);
});
afterEach(async () => {
  await db.delete();
});

describe('workplace material (DECISION 72)', () => {
  it('starts from the kitchen: house recipes, kitchen dishes and menus are workplace; the chef’s own are not', async () => {
    const sauce = await createComponent('Beurre blanc', kitchenId, db);
    const house = (await getVariationInUse(sauce, kitchenId, db))!;
    expect(house.workplace).toBe(true);
    // A copy keeps the house recipe's mark (DECISION 76); the chef can mark it their own.
    const mine = await forkVariation(house.id, db);
    expect((await db.variations.get(mine))!.workplace).toBe(true);
    const idea = await createVariation(sauce, { source: 'idea', sourceDetail: null }, db);
    expect((await db.variations.get(idea))!.workplace).toBe(false);
    const own = await createComponent('My dashi', NO_KITCHEN_ID, db);
    expect((await getVariationInUse(own, NO_KITCHEN_ID, db))!.workplace).toBe(false);

    expect((await db.dishes.get(await createDish('Slimbridge beef', kitchenId, db)))!.workplace).toBe(true);
    expect((await db.dishes.get(await createDish('My crudo', null, db)))!.workplace).toBe(false);
    const menu = await createMenu(kitchenId, 'À la carte', {}, db);
    expect((await db.menus.get(menu))!.workplace).toBe(true);

    // The filter: Beurre blanc has both a workplace recipe and one of the chef's own.
    expect((await componentWorkplace(db)).get(sauce)).toEqual({ workplace: true, own: true });
    expect((await componentWorkplace(db)).get(own)).toEqual({ workplace: false, own: true });
  });

  it('is the chef’s to change, and a copied menu keeps it', async () => {
    const dish = await createDish('Crudo', kitchenId, db);
    await updateDish(dish, { workplace: false }, db);
    expect((await db.dishes.get(dish))!.workplace).toBe(false);
    const menu = await createMenu(kitchenId, 'My pop-up', {}, db);
    await updateMenu(menu, { workplace: false }, db);
    const copy = await copyMenu(menu, 'My pop-up, spring', db);
    expect((await db.menus.get(copy))!.workplace).toBe(false);
    const sauce = await createComponent('Jus', kitchenId, db);
    const variation = (await getVariationInUse(sauce, kitchenId, db))!;
    await setVariationWorkplace(variation.id, false, db);
    expect((await db.variations.get(variation.id))!.workplace).toBe(false);
  });
});

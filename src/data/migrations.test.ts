import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { strToU8, zipSync } from 'fflate';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ASSIGNMENTS_V10, DISH_LINES_V10, DISHES_V8, MepDatabase, SCHEMA_V1, SCHEMA_VERSION, TABLES_ADDED } from './db';
import { newId } from './ids';
import { importData } from './importData';

const names: string[] = [];
afterEach(async () => {
  await Promise.all(names.splice(0).map((name) => Dexie.delete(name)));
});

describe('upgrading a version 1 database already on the phone', () => {
  it('fills in the new fields and keeps everything else', async () => {
    const name = `v1-${newId()}`;
    names.push(name);

    // A database exactly as Phase 0 left it.
    const v1 = new Dexie(name);
    v1.version(1).stores(SCHEMA_V1);
    await v1.open();
    await v1.table('kitchens').add({ id: 'none', name: 'No kitchen', archived: false, sheetName: "Today's sheet", builtIn: true, createdAt: 't', updatedAt: 't' });
    await v1.table('settings').put({ key: 'storage.marker', value: '2026-11-24T18:00:00.000Z' });
    await v1.table('services').add({ id: 's1', kitchenId: 'k', name: 'Lunch', firstTickets: '12:00', lastBookings: '16:30', usualFinish: null, days: [1, 2], iWorkThis: true, createdAt: 't', updatedAt: 't' });
    v1.close();

    const upgraded = new MepDatabase(name);
    await upgraded.open();
    expect(upgraded.verno).toBe(SCHEMA_VERSION);
    expect(await upgraded.kitchens.get('none')).toMatchObject({ name: 'No kitchen', usualSectionId: null });
    expect(await upgraded.settings.get('storage.marker')).toEqual({ key: 'storage.marker', value: '2026-11-24T18:00:00.000Z' });
    expect(await upgraded.services.get('s1')).toMatchObject({
      name: 'Lunch',
      order: 0,
      hidden: false,
      mergedIntoId: null,
      windows: [{ days: [1, 2], firstTickets: '12:00', lastBookings: '16:30', usualFinish: null }],
    });
    expect(await upgraded.services.get('s1')).not.toHaveProperty('firstTickets');
    upgraded.close();
  });
});

describe('dishes get a kitchen (v8)', () => {
  const row = (fields: object) => ({ createdAt: '2026-01-01T00:00:00.000Z', updatedAt: 't', ...fields });
  const dishes = [
    row({ id: 'on-menu', name: 'Steak', description: '', platingPhotoId: null, platingSpec: '', tagIds: [] }),
    row({ id: 'house-parts', name: 'Fish and chips', description: '', platingPhotoId: null, platingSpec: '', tagIds: [] }),
    row({ id: 'nothing', name: 'Toast', description: '', platingPhotoId: null, platingSpec: '', tagIds: [] }),
  ];
  const others = {
    menus: [row({ id: 'm1', kitchenId: 'dumbleton', name: 'À la carte', typeId: null, status: 'on-now', starts: null, ends: null, copiedFromId: null })],
    menuDishes: [row({ id: 'md1', menuId: 'm1', dishId: 'on-menu', courseId: null, order: 0, price: null, targetGpPercent: null })],
    dishComponents: [row({ id: 'dc1', dishId: 'house-parts', componentId: 'batter', quantityPerPortion: null, order: 0 })],
    variations: [row({ id: 'v1', componentId: 'batter', source: 'house', sourceDetail: null, kitchenId: 'ellenborough', forkedFromId: null, status: 'draft', baseYield: null, note: '', suggestedToChef: null, currentVersionId: null })],
  };

  it('from its first menu, else its house recipes, else the chef’s own, on the phone', async () => {
    const name = `v1-dishes-${newId()}`;
    names.push(name);
    const v1 = new Dexie(name);
    v1.version(1).stores(SCHEMA_V1);
    await v1.open();
    await v1.table('dishes').bulkAdd(dishes);
    for (const [table, rows] of Object.entries(others)) await v1.table(table).bulkAdd(rows);
    v1.close();

    const upgraded = new MepDatabase(name);
    await upgraded.open();
    expect((await upgraded.dishes.orderBy('name').toArray()).map((d) => [d.name, d.kitchenId])).toEqual([
      ['Fish and chips', 'ellenborough'],
      ['Steak', 'dumbleton'],
      ['Toast', null],
    ]);
    expect(await upgraded.dishes.where('kitchenId').equals('dumbleton').count()).toBe(1);
    // v9: menus from before say nothing about days or services, so they're served every day.
    expect(await upgraded.menus.get('m1')).toMatchObject({ days: [], serviceIds: [] });
    upgraded.close();
  });

  it('the same way from an older export', async () => {
    const name = `import-dishes-${newId()}`;
    names.push(name);
    const database = new MepDatabase(name);
    await database.open();
    const file = { format: 'mep-export', formatVersion: 1, schemaVersion: 7, tables: { dishes, ...others } };
    await importData(zipSync({ 'data.json': strToU8(JSON.stringify(file)) }), database);
    expect((await database.dishes.get('house-parts'))?.kitchenId).toBe('ellenborough');
    expect((await database.dishes.get('nothing'))?.kitchenId).toBeNull();
    database.close();
  });
});

describe('importing a version 1 export', () => {
  it('upgrades its rows the same way', async () => {
    const name = `import-${newId()}`;
    names.push(name);
    const database = new MepDatabase(name);
    await database.open();

    const file = {
      format: 'mep-export',
      formatVersion: 1,
      schemaVersion: 1,
      tables: { kitchens: [{ id: 'none', name: 'No kitchen', archived: false, sheetName: "Today's sheet", builtIn: true, createdAt: 't', updatedAt: 't' }] },
    };
    await importData(zipSync({ 'data.json': strToU8(JSON.stringify(file)) }), database);
    expect(await database.kitchens.get('none')).toMatchObject({ usualSectionId: null });
    database.close();
  });
});

describe('dishes use ingredients directly (v10)', () => {
  const row = (fields: object) => ({ createdAt: '2026-01-01T00:00:00.000Z', updatedAt: 't', ...fields });
  const v9 = {
    menuDishes: [row({ id: 'md1', menuId: 'm1', dishId: 'roast', courseId: null, order: 0, price: null, targetGpPercent: null })],
    dishComponents: [
      row({ id: 'dc-puree', dishId: 'roast', componentId: 'puree', quantityPerPortion: { amount: 120, unit: 'g' }, order: 1 }),
      row({ id: 'dc-jus', dishId: 'roast', componentId: 'jus', quantityPerPortion: { amount: 40, unit: 'ml' }, order: 0 }),
      row({ id: 'dc-jus-2', dishId: 'roast', componentId: 'jus', quantityPerPortion: null, order: 2 }),
    ],
    menuSectionAssignments: [
      row({ id: 'a-jus', menuDishId: 'md1', componentId: 'jus', sectionId: 'sauce' }),
      row({ id: 'a-puree', menuDishId: 'md1', componentId: 'puree', sectionId: 'veg' }),
      // Its component was taken off the dish long ago: no line to match.
      row({ id: 'a-orphan', menuDishId: 'md1', componentId: 'gone', sectionId: 'veg' }),
    ],
  };

  it('on the phone: additive only, assignments find their line, an orphan is kept and logged', async () => {
    const name = `v9-${newId()}`;
    names.push(name);
    const old = new Dexie(name);
    old.version(9).stores({ ...SCHEMA_V1, dishes: DISHES_V8, ...TABLES_ADDED });
    await old.open();
    for (const [table, rows] of Object.entries(v9)) await old.table(table).bulkAdd(rows);
    old.close();

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const upgraded = new MepDatabase(name);
    await upgraded.open();
    expect(upgraded.verno).toBe(SCHEMA_VERSION);
    // Every old line is a component line, unchanged apart from the new fields.
    expect(await upgraded.dishComponents.get('dc-jus')).toEqual({
      ...v9.dishComponents[1],
      ingredientId: null,
      productId: null,
      prepNote: '',
      inPrep: null,
    });
    expect(await upgraded.dishComponents.count()).toBe(3);
    // The first line by order with the same component.
    expect(await upgraded.menuSectionAssignments.get('a-jus')).toMatchObject({ dishLineId: 'dc-jus', componentId: 'jus', ingredientId: null });
    expect(await upgraded.menuSectionAssignments.get('a-puree')).toMatchObject({ dishLineId: 'dc-puree' });
    expect(await upgraded.menuSectionAssignments.get('a-orphan')).toMatchObject({ dishLineId: null, componentId: 'gone', sectionId: 'veg' });
    expect(await upgraded.menuSectionAssignments.count()).toBe(3);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('1 section assignment'), ['a-orphan']);
    expect(await upgraded.dishComponents.where('ingredientId').equals('x').count()).toBe(0); // the new index exists
    warn.mockRestore();
    upgraded.close();
  });

  it('the same way from a v9 export', async () => {
    const name = `import-v9-${newId()}`;
    names.push(name);
    const database = new MepDatabase(name);
    await database.open();
    const file = { format: 'mep-export', formatVersion: 1, schemaVersion: 9, tables: v9 };
    await importData(zipSync({ 'data.json': strToU8(JSON.stringify(file)) }), database);
    expect(await database.dishComponents.get('dc-jus')).toMatchObject({ ingredientId: null, productId: null, prepNote: '', inPrep: null });
    expect(await database.menuSectionAssignments.get('a-jus')).toMatchObject({ dishLineId: 'dc-jus' });
    expect(await database.menuSectionAssignments.get('a-orphan')).toMatchObject({ dishLineId: null });
    database.close();
  });

  describe('refuses a file that breaks a dish line rule, changing nothing', () => {
    const line = (fields: object) => row({ id: 'l1', dishId: 'roast', componentId: null, ingredientId: null, productId: null, quantityPerPortion: null, prepNote: '', inPrep: null, order: 0, ...fields });
    const cases: [string, object, RegExp][] = [
      ['neither', { dishComponents: [line({})] }, /exactly one component or ingredient/],
      ['both', { dishComponents: [line({ componentId: 'jus', ingredientId: 'salt' })] }, /exactly one component or ingredient/],
      ['in prep on a component', { dishComponents: [line({ componentId: 'jus', inPrep: true })] }, /in-prep choice/],
      ['a product on a component', { dishComponents: [line({ componentId: 'jus', productId: 'p1' })], products: [row({ id: 'p1', ingredientId: 'salt' })] }, /has a product/],
      ['another ingredient’s product', { dishComponents: [line({ ingredientId: 'cress', productId: 'p1' })], products: [row({ id: 'p1', ingredientId: 'salt' })] }, /different ingredient/],
      ['an assignment to a missing line', { dishComponents: [], menuSectionAssignments: [row({ id: 'a', menuDishId: 'md1', dishLineId: 'nope', componentId: 'jus', ingredientId: null, sectionId: 's' })] }, /isn’t there/],
      ['an assignment that doesn’t match', { dishComponents: [line({ ingredientId: 'cress' })], menuSectionAssignments: [row({ id: 'a', menuDishId: 'md1', dishLineId: 'l1', componentId: null, ingredientId: 'salt', sectionId: 's' })] }, /doesn’t match/],
    ];
    it.each(cases)('%s', async (_label, tables, message) => {
      const name = `refuse-${newId()}`;
      names.push(name);
      const database = new MepDatabase(name);
      await database.open();
      await database.dishes.add({ name: 'Kept', kitchenId: null, workplace: false, description: '', platingPhotoId: null, platingSpec: '', tagIds: [] });
      const file = { format: 'mep-export', formatVersion: 1, schemaVersion: 10, tables: { dishes: [row({ id: 'roast', name: 'Roast chicken', kitchenId: null, description: '', platingPhotoId: null, platingSpec: '', tagIds: [] })], ...tables } };
      await expect(importData(zipSync({ 'data.json': strToU8(JSON.stringify(file)) }), database)).rejects.toThrow(message);
      expect((await database.dishes.toArray()).map((d) => d.name)).toEqual(['Kept']);
      database.close();
    });
  });
});

describe('ingredients’ allergens not recorded until set (v11, DECISION 70)', () => {
  const row = (fields: object) => ({ createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-02-02T00:00:00.000Z', ...fields });
  const ingredients = [
    row({ id: 'butter', name: 'Butter', aliases: [], kind: 'basic', allergens: ['milk'], density: null, yieldLossPercent: null, unitWeights: {} }),
    row({ id: 'salt', name: 'Salt', aliases: [], kind: 'basic', allergens: [], density: null, yieldLossPercent: null, unitWeights: {} }),
  ];

  it('on the phone: an empty list becomes not recorded, a recorded one stays, timestamps kept', async () => {
    const name = `v10-${newId()}`;
    names.push(name);
    const old = new Dexie(name);
    old.version(10).stores({ ...SCHEMA_V1, dishes: DISHES_V8, dishComponents: DISH_LINES_V10, menuSectionAssignments: ASSIGNMENTS_V10, ...TABLES_ADDED });
    await old.open();
    await old.table('ingredients').bulkAdd(ingredients);
    old.close();

    const upgraded = new MepDatabase(name);
    await upgraded.open();
    expect(upgraded.verno).toBe(SCHEMA_VERSION);
    expect(await upgraded.ingredients.get('butter')).toEqual(ingredients[0]);
    expect(await upgraded.ingredients.get('salt')).toEqual({ ...ingredients[1], allergens: null });
    upgraded.close();
  });

  it('the same from an older export; a v11 export keeps a chosen “none”', async () => {
    for (const [schemaVersion, expected] of [[10, null], [11, []]] as const) {
      const name = `import-v${schemaVersion}-${newId()}`;
      names.push(name);
      const database = new MepDatabase(name);
      await database.open();
      const file = { format: 'mep-export', formatVersion: 1, schemaVersion, tables: { ingredients } };
      await importData(zipSync({ 'data.json': strToU8(JSON.stringify(file)) }), database);
      expect((await database.ingredients.get('salt'))!.allergens).toEqual(expected);
      expect((await database.ingredients.get('butter'))!.allergens).toEqual(['milk']);
      database.close();
    }
  });
});

describe('workplace material flagged from its kitchen (v12, DECISION 72)', () => {
  const row = (fields: object) => ({ createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-02-02T00:00:00.000Z', ...fields });
  const tables = {
    variations: [
      row({ id: 'house', componentId: 'c', source: 'house', kitchenId: 'dumbleton', sourceDetail: null, forkedFromId: null, status: 'draft', baseYield: null, note: '', suggestedToChef: null, currentVersionId: null }),
      row({ id: 'mine', componentId: 'c', source: 'mine', kitchenId: null, sourceDetail: null, forkedFromId: 'house', status: 'draft', baseYield: null, note: '', suggestedToChef: null, currentVersionId: null }),
    ],
    dishes: [
      row({ id: 'beef', name: 'Slimbridge beef', kitchenId: 'dumbleton', description: '', platingPhotoId: null, platingSpec: '', tagIds: [] }),
      row({ id: 'own', name: 'My crudo', kitchenId: null, description: '', platingPhotoId: null, platingSpec: '', tagIds: [] }),
    ],
    menus: [row({ id: 'm', kitchenId: 'dumbleton', name: 'À la carte', typeId: null, status: 'on-now', starts: null, ends: null, copiedFromId: null, days: [], serviceIds: [] })],
  };

  it('on the phone and from an export: house and kitchen things are workplace, the chef’s own are not; timestamps kept', async () => {
    const name = `v11-${newId()}`;
    names.push(name);
    const old = new Dexie(name);
    old.version(11).stores({ ...SCHEMA_V1, dishes: DISHES_V8, dishComponents: DISH_LINES_V10, menuSectionAssignments: ASSIGNMENTS_V10, ...TABLES_ADDED });
    await old.open();
    for (const [table, rows] of Object.entries(tables)) await old.table(table).bulkAdd(rows);
    old.close();
    const upgraded = new MepDatabase(name);
    await upgraded.open();

    const imported = new MepDatabase(`import-v11-${newId()}`);
    names.push(imported.name);
    await imported.open();
    await importData(zipSync({ 'data.json': strToU8(JSON.stringify({ format: 'mep-export', formatVersion: 1, schemaVersion: 11, tables })) }), imported);

    for (const database of [upgraded, imported]) {
      // v12 marks only from the kitchen; v14 then makes a copy of a workplace recipe workplace again (DECISION 76).
      expect((await database.variations.toArray()).map((v) => [v.id, v.workplace])).toEqual([['house', true], ['mine', true]]);
      expect((await database.dishes.toArray()).map((d) => [d.id, d.workplace])).toEqual([['beef', true], ['own', false]]);
      expect(await database.menus.get('m')).toEqual({ ...tables.menus[0], workplace: true });
      database.close();
    }
  });
});

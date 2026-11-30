import 'fake-indexeddb/auto';
import { strToU8, unzipSync, zipSync, strFromU8 } from 'fflate';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ensureBuiltIns, MepDatabase, SCHEMA_VERSION, TABLE_NAMES } from './db';
import { exportData } from './exportData';
import { exportFileName } from './exportFormat';
import { newId } from './ids';
import { importData, ImportError } from './importData';
import { NO_KITCHEN_ID } from './types';

let source: MepDatabase;
let target: MepDatabase;

beforeEach(async () => {
  source = new MepDatabase(`source-${newId()}`);
  target = new MepDatabase(`target-${newId()}`);
  await Promise.all([source.open(), target.open()]);
});

afterEach(async () => {
  await Promise.all([source.delete(), target.delete()]);
});

/** Every table's rows, sorted by key, with each Blob swapped for its text. */
async function snapshot(database: MepDatabase) {
  const result: Record<string, unknown[]> = {};
  for (const name of TABLE_NAMES) {
    const rows = await database.table(name).toArray();
    const keyField = name === 'settings' ? 'key' : 'id';
    rows.sort((a, b) => String(a[keyField]).localeCompare(String(b[keyField])));
    result[name] = await Promise.all(
      rows.map(async (row) => (row.blob instanceof Blob ? { ...row, blob: await row.blob.text() } : row)),
    );
  }
  return result;
}

describe('export → import', () => {
  it('round-trips an empty database (with its built-in No kitchen)', async () => {
    await ensureBuiltIns(source);
    await importData(await exportData(source), target);
    expect(await snapshot(target)).toEqual(await snapshot(source));
  });

  it('round-trips rows, ids, timestamps, settings and media without loss', async () => {
    await ensureBuiltIns(source);
    const photoId = await source.media.add({
      blob: new Blob(['jpeg bytes'], { type: 'image/jpeg' }),
      type: 'image/jpeg',
      workplace: true,
    });
    const voiceId = await source.media.add({
      blob: new Blob(['audio bytes'], { type: 'audio/mp4' }),
      type: 'audio/mp4',
      workplace: null,
    });
    await source.notes.add({
      kind: 'inbox',
      body: 'Chef: quenelles three-sided here',
      mediaIds: [photoId, voiceId],
      kitchenId: NO_KITCHEN_ID,
      sectionId: null,
      journal: null,
      workplace: null,
      links: [],
    });
    await source.listValues.add({
      list: 'waste-reasons',
      kitchenId: null,
      value: 'Over-prep',
      order: 1,
      hidden: false,
      mergedIntoId: null,
    });
    await source.settings.put({ key: 'theme', value: 'dark' });
    // Phase 4: a step with the reader's parts, and the chef's word list.
    await source.steps.add({
      versionId: 'v1',
      order: 0,
      text: 'Cook down 20 min, blend',
      confirmed: true,
      parts: [
        {
          text: 'Cook down 20 min',
          verb: 'cook down',
          mode: 'check-in',
          minutesMin: 20,
          minutesMax: 20,
          equipmentTypeId: 'hob-id',
          equipmentSetting: 'low',
          checkEveryMinutes: 5,
          dependsOnComponentIds: ['c1'],
          scalesWithLineId: 'l1',
          templateComponentId: null,
          hold: { minutes: 4320, where: 'fridge' },
          pausable: true,
          pauseBlocker: null,
          criticalPoint: null,
          atService: false,
          relativeTime: false,
          noGap: true,
          previousDay: false,
        },
      ],
    });
    await source.wordListEntries.add({ word: 'toast', mode: 'passive', equipmentTypeId: 'oven-id' });
    // Phase 5: an ingredient with a density and the chef's own weights.
    await source.ingredients.add({ name: 'Parsley', aliases: [], kind: 'basic', allergens: [], density: null, yieldLossPercent: null, unitWeights: { handful: 40 } });
    // Phase 7: a technique with a variant, a kitchen note and a method template.
    const techniqueId = await source.techniques.add({ name: 'Quenelle', aliases: ['rocher'], categoryId: null, notes: 'Warm spoon', mistakes: 'Too big', mediaIds: [] });
    await source.techniqueVariants.add({ techniqueId, context: 'textured mixes', notes: 'Three passes' });
    await source.techniqueKitchenNotes.add({ techniqueId, kitchenId: NO_KITCHEN_ID, notes: 'Three-sided here' });
    await source.methodTemplates.add({ techniqueId, steps: [{ text: 'Quenelle to order', parts: [] }] });
    // Phase 9: a prep record and the timing it left.
    await source.partRuns.add({ kitchenId: NO_KITCHEN_ID, date: '2026-11-25', jobId: 'item-1', partKey: '0', stepKey: 'c|brunoise shallots|0', mode: 'active', equipmentTypeId: null, quantity: 2, startedAt: '2026-11-25T10:00:00.000Z', doneAt: '2026-11-25T10:28:00.000Z', interrupted: false, inServiceWindow: false });
    await source.timings.add({ stepKey: 'c|brunoise shallots|0', equipmentId: null, kitchenId: NO_KITCHEN_ID, quantity: 2, minutes: 28, interrupted: false, inServiceWindow: false });
    // Phase 10: a supplier, a product with allergens and sub-types, a house rule and a batch.
    const supplierId = await source.suppliers.add({ kitchenId: NO_KITCHEN_ID, name: 'Brakes', contact: '', cutOff: null, minimumOrder: null, deliveryDays: [] });
    await source.products.add({ ingredientId: 'mayo', kitchenId: NO_KITCHEN_ID, supplierId, brand: 'Hellmann’s', pack: { amount: 5, unit: 'l' }, contains: ['eggs', 'tree-nuts:walnut'], mayContain: ['milk'], labelPhotoId: null, checkedOn: '2026-11-25', price: null, priceDate: null });
    await source.houseRules.add({ kitchenId: NO_KITCHEN_ID, kind: 'cooling', componentId: null, componentTypeId: null, value: 'below 5°C within 90 min' });
    await source.batches.add({ componentId: 'c1', kitchenId: NO_KITCHEN_ID, madeAt: '2026-11-25T10:00:00.000Z', useBy: '2026-11-27T10:00:00.000Z' });
    // Phase 11: a count, a checklist with a day's ticks, and a costed waste entry's raw data.
    await source.stockCounts.add({ sectionId: 's1', date: '2026-11-25', counts: [{ sectionItemId: 'i1', quantity: { amount: 1.5, unit: 'kg' } }] });
    const checklistId = await source.checklists.add({ sectionId: 's1', kind: 'open', items: [{ id: 'c1', text: 'Fridge temps', order: 0 }] });
    await source.checklistRuns.add({ checklistId, date: '2026-11-25', ticked: [{ itemId: 'c1', at: '2026-11-25T09:00:00.000Z' }] });
    // Phase 13: a mixed dish. A component, a basic direct ingredient with a prep
    // note and in prep, a bought-in one with its product, the same ingredient on
    // two lines, and a section assignment for each line.
    const dishId = await source.dishes.add({ name: 'Roast chicken', kitchenId: null, workplace: false, description: '', platingPhotoId: null, platingSpec: '', tagIds: [] });
    const cremeId = await source.ingredients.add({ name: 'Crème fraîche', aliases: [], kind: 'bought-in', allergens: [], density: null, yieldLossPercent: null, unitWeights: {} });
    const cremeProduct = await source.products.add({ ingredientId: cremeId, kitchenId: NO_KITCHEN_ID, supplierId, brand: 'Longley Farm', pack: { amount: 1, unit: 'kg' }, contains: ['milk'], mayContain: [], labelPhotoId: null, checkedOn: '2026-11-25', price: 450, priceDate: '2026-11-25' });
    const lemonId = await source.ingredients.add({ name: 'Lemon', aliases: [], kind: 'basic', allergens: [], density: null, yieldLossPercent: null, unitWeights: { each: 110 } });
    const base = { dishId, componentId: null, ingredientId: null, productId: null, quantityPerPortion: null, prepNote: '', inPrep: null };
    const lines = [
      await source.dishComponents.add({ ...base, componentId: 'c1', quantityPerPortion: { amount: 40, unit: 'ml' }, order: 0 }),
      await source.dishComponents.add({ ...base, ingredientId: 'parsley', quantityPerPortion: { amount: 5, unit: 'g' }, prepNote: 'picked and washed', inPrep: true, order: 1 }),
      await source.dishComponents.add({ ...base, ingredientId: cremeId, productId: cremeProduct, quantityPerPortion: { amount: 15, unit: 'g' }, order: 2 }),
      await source.dishComponents.add({ ...base, ingredientId: lemonId, prepNote: 'zest', inPrep: false, order: 3 }),
      await source.dishComponents.add({ ...base, ingredientId: lemonId, quantityPerPortion: { amount: 0.25, unit: 'each' }, prepNote: 'cut into wedges', inPrep: true, order: 4 }),
    ];
    const menuDishId = await source.menuDishes.add({ menuId: 'm1', dishId, courseId: null, order: 0, price: 2400, targetGpPercent: 70 });
    for (const lineId of lines) {
      const line = (await source.dishComponents.get(lineId))!;
      await source.menuSectionAssignments.add({ menuDishId, dishLineId: lineId, componentId: line.componentId, ingredientId: line.ingredientId, sectionId: 's1' });
    }

    await importData(await exportData(source), target);
    expect(await snapshot(target)).toEqual(await snapshot(source));
  });

  it('writes media as files beside data.json, not inside it', async () => {
    const id = await source.media.add({ blob: new Blob(['x'], { type: 'image/png' }), type: 'image/png', workplace: null });
    const files = unzipSync(await exportData(source));
    expect(Object.keys(files).sort()).toEqual(['data.json', `media/${id}.png`]);
    const data = JSON.parse(strFromU8(files['data.json']!));
    expect(data).toMatchObject({ format: 'mep-export', formatVersion: 1, schemaVersion: SCHEMA_VERSION });
    expect(data.tables.media[0]).toEqual(expect.objectContaining({ id, file: `media/${id}.png` }));
    expect(data.tables.media[0]).not.toHaveProperty('blob');
  });

  it('replaces what was there before', async () => {
    await target.notes.add({ kind: 'inbox', body: 'old', mediaIds: [], kitchenId: NO_KITCHEN_ID, sectionId: null, journal: null, workplace: null, links: [] });
    await importData(await exportData(source), target);
    expect(await target.notes.count()).toBe(0);
    expect(await target.kitchens.get(NO_KITCHEN_ID)).toBeDefined(); // built-ins restored
  });
});

describe('import refuses bad files and changes nothing', () => {
  const zipWith = (data: unknown) => zipSync({ 'data.json': strToU8(JSON.stringify(data)) });
  const valid = { format: 'mep-export', formatVersion: 1, schemaVersion: 1, tables: {} };

  async function expectRefused(bytes: Uint8Array, message: RegExp) {
    await target.collections.add({ name: 'keep me', members: [] });
    await expect(importData(bytes, target)).rejects.toThrow(ImportError);
    await expect(importData(bytes, target)).rejects.toThrow(message);
    expect(await target.collections.count()).toBe(1);
  }

  it('a file that is not a zip', () => expectRefused(strToU8('hello'), /couldn't be opened/));
  it('a zip without data.json', () => expectRefused(zipSync({ 'other.txt': strToU8('x') }), /no data\.json/));
  it('another app\'s file', () => expectRefused(zipWith({ ...valid, format: 'other' }), /isn't a Mep export/));
  it('an export from a newer Mep', () => expectRefused(zipWith({ ...valid, schemaVersion: 99 }), /newer version/));
  it('a table Mep does not know', () => expectRefused(zipWith({ ...valid, tables: { recipes: [] } }), /"recipes"/));
  it('a row without an id', () => expectRefused(zipWith({ ...valid, tables: { notes: [{ body: 'x' }] } }), /without an id/));
  it('a missing media file', () =>
    expectRefused(
      zipWith({ ...valid, tables: { media: [{ id: 'm1', createdAt: '', updatedAt: '', type: 'image/jpeg', file: 'media/m1.jpg' }] } }),
      /missing a photo/,
    ));
});

describe('exportFileName', () => {
  it('names the file by local date', () => {
    expect(exportFileName(new Date(2026, 10, 4))).toBe('mep-export-2026-11-04.zip');
  });
});

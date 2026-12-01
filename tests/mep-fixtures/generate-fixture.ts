// Copied into a temporary worktree of an old Mep commit and run there with that commit's own code.
// Builds a representative synthetic notebook ("Example Kitchen") using whichever data functions this
// version has, then writes the version's own export (exportData) and a manifest of what was exercised.
// Functions are called without a database argument: they use the default database, which
// fake-indexeddb provides in memory. Nothing here touches a real notebook.
import 'fake-indexeddb/auto';
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';

type Fn = (...args: unknown[]) => unknown;
const done: string[] = [];
const skipped: string[] = [];

async function mod(path: string): Promise<Record<string, unknown>> {
  try {
    return (await import(/* @vite-ignore */ path)) as Record<string, unknown>;
  } catch {
    return {};
  }
}
/** Calls fn with only as many leading arguments as it requires (fn.length), so it uses its default database. */
async function call(m: Record<string, unknown>, name: string, ...args: unknown[]): Promise<unknown> {
  const fn = m[name] as Fn | undefined;
  if (typeof fn !== 'function') throw new Error(`no ${name}`);
  return fn(...args.slice(0, fn.length));
}
async function feature(label: string, run: () => Promise<unknown>) {
  try {
    await run();
    done.push(label);
  } catch (error) {
    skipped.push(`${label}: ${error instanceof Error ? error.message.split('\n')[0] : String(error)}`);
  }
}
const jpeg = () => new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9])], { type: 'image/jpeg' });

it('builds the fixture', { timeout: 60000 }, async () => {
  const dbm = await mod('./data/db');
  const db = dbm.db as { table: (n: string) => { add: (r: unknown) => Promise<unknown>; toArray: () => Promise<unknown[]> }; tables: { name: string }[] };
  if (typeof dbm.ensureBuiltIns === 'function') await (dbm.ensureBuiltIns as Fn)();
  const kitchens = await mod('./data/kitchens');
  const lib = await mod('./data/library');
  const menus = await mod('./data/menus');
  const notes = await mod('./data/notes');
  const sheets = await mod('./data/sheets');
  const products = await mod('./data/products');
  const variations = await mod('./data/variations');
  const journal = await mod('./data/journal');
  const dishLines = await mod('./data/dishLines');
  const steps = await mod('./data/steps');
  const defaults = await mod('./data/defaults');
  const goals = await mod('./data/goals');
  const shorthand = await mod('./core/ingredients/shorthand');
  const calendar = await mod('./core/time/calendar');
  const parse = (t: string) => (shorthand.parseShorthand as Fn)(t);

  let kitchenId = '';
  let romesco = '', stock = '', crumpet = '', dish = '', menu = '', place = '', salt = '', butter = '', product = '';
  const ids: Record<string, string> = {};

  const version = Number(dbm.SCHEMA_VERSION ?? 0);
  // Schema v1 had no data functions (Phase 1 built only the database and backup), so its rows
  // are written in the exact v1 shape (types.ts at that commit) through the v1 database, whose
  // hooks fill ids and timestamps. These are the rows the v2 upgrade changes.
  await feature('v1-shaped kitchen, section and single-window service rows (v1 only)', async () => {
    if (version !== 1) throw new Error('only written at v1; later versions create these through their data functions');
    const k = 'fixture-kitchen';
    await db.table('kitchens').add({ id: k, name: 'Example Kitchen', archived: false, sheetName: 'MEP sheet', builtIn: false });
    await db.table('sections').add({ kitchenId: k, name: 'Larder', order: 0, hidden: false });
    await db.table('services').add({ kitchenId: k, name: 'Dinner', firstTickets: '18:00', lastBookings: '21:00', usualFinish: '22:30', days: [3, 4, 5, 6, 7], iWorkThis: true });
    await db.table('services').add({ kitchenId: k, name: 'Lunch', firstTickets: null, lastBookings: null, usualFinish: null, days: [], iWorkThis: false });
  });

  await feature('kitchen', async () => {
    kitchenId = (await call(kitchens, 'createKitchen', 'Example Kitchen')) as string;
    await call(kitchens, 'setPlace', kitchenId);
  });
  await feature('techniques seeded', async () => { const fn = defaults.seedTechniquesOnce as Fn; if (typeof fn !== 'function') throw new Error('no seedTechniquesOnce'); await fn(db); });
  const variationOf = async (componentId: string) => ((await call(lib, 'getVariationInUse', componentId, kitchenId)) as { id: string }).id;
  await feature('components with lines, steps and yield', async () => {
    stock = (await call(lib, 'createComponent', 'Chicken stock', kitchenId)) as string;
    await call(lib, 'saveLines', await variationOf(stock), parse('chicken bones 2kg, onion 1 each, water 3l'));
    romesco = (await call(lib, 'createComponent', 'Romesco sauce', kitchenId)) as string;
    const v = await variationOf(romesco);
    await call(lib, 'saveLines', v, parse('red pepper 4 (roasted, peeled), blanched almonds 100g (toasted), garlic 3 cloves, sherry vinegar 40ml, olive oil 200ml, salt to taste, chicken stock 100ml'));
    await call(lib, 'saveSteps', v, ['Roast the peppers in the oven at 220°C, 25 min', 'Blitz the nuts and garlic in the blender, 2 min', 'Blend in the oil slowly, 3 min']);
    await call(lib, 'setBaseYield', v, { amount: 1, unit: 'l' });
    crumpet = (await call(lib, 'createComponent', 'Crumpet', kitchenId)) as string;
    await call(lib, 'saveLines', await variationOf(crumpet), parse('strong white flour 450g, milk 400ml (warm), dried yeast 10g, salt 10g'));
    ids.romesco = romesco; ids.stock = stock; ids.crumpet = crumpet;
  });
  await feature('nested component line (stock inside romesco)', async () => {
    const lines = (await db.table('lines').toArray()) as { componentId?: string | null }[];
    if (!lines.some((l) => l.componentId === stock)) throw new Error('stock not linked as a component line');
  });
  await feature('step parts (schema v4+)', async () => {
    const all = (await db.table('steps').toArray()) as { parts?: unknown[] }[];
    if (!all.some((s) => Array.isArray(s.parts) && s.parts.length)) throw new Error('no parts');
    for (const s of (await db.table('steps').toArray()) as { id: string }[]) await call(steps, 'confirmStep', s.id, true);
  });
  await feature('pre-v4 step with readings stored on the step (v2-v3)', async () => {
    if (version >= 4) throw new Error('from v4 readings live in step parts');
    const first = ((await db.table('steps').toArray()) as { id: string; order: number }[]).sort((a, b) => a.order - b.order)[0];
    if (!first) throw new Error('no steps');
    await (db.table('steps') as unknown as { update: (id: string, c: unknown) => Promise<number> }).update(first.id, { mode: 'passive', minutesMin: 25, minutesMax: 25, equipmentSetting: '220°C' });
  });
  await feature('ingredient unit weights and density (schema v5+)', async () => {
    const ings = (await db.table('ingredients').toArray()) as { id: string; name: string }[];
    const onion = ings.find((i) => /onion/i.test(i.name))!;
    await call(lib, 'updateIngredient', onion.id, { unitWeights: { each: 160 }, density: null });
    const after = (await db.table('ingredients').toArray()) as { id: string; unitWeights?: unknown }[];
    if (!after.find((i) => i.id === onion.id)?.unitWeights) throw new Error('unitWeights not stored');
  });
  await feature('ingredient allergens: one recorded, one empty list (v11 turns [] into not recorded)', async () => {
    const ings = (await db.table('ingredients').toArray()) as { id: string; name: string }[];
    salt = ings.find((i) => /^salt/i.test(i.name))!.id;
    butter = (await call(lib, 'createIngredient', 'Butter')) as string;
    await call(lib, 'updateIngredient', butter, { allergens: ['milk'] });
    await call(lib, 'updateIngredient', salt, { allergens: [] });
  });
  await feature('dish with components', async () => {
    dish = (await call(lib, 'createDish', 'Grilled leeks, romesco', kitchenId)) as string;
    await call(lib, 'addComponentToDish', dish, romesco);
    await call(lib, 'addComponentToDish', dish, crumpet);
    ids.dish = dish;
  });
  await feature('dish line using an ingredient directly (schema v10+)', async () => {
    await call(dishLines, 'addDishLine', dish, { kind: 'ingredient', id: butter }, { prepNote: 'to finish' });
  });
  await feature('own dish with no kitchen (schema v8+ kitchenId)', async () => {
    ids.ownDish = (await call(lib, 'createDish', 'My crudo', null)) as string;
  });
  await feature('menu with a priced dish', async () => {
    menu = (await call(menus, 'createMenu', kitchenId, 'À la carte')) as string;
    place = (await call(menus, 'addDishToMenu', menu, dish, null)) as string;
    await call(menus, 'updateMenuDish', place, { price: 1450 });
  });
  await feature('menu days and services (schema v9+)', async () => call(menus, 'updateMenu', menu, { days: [3, 4, 5, 6, 7], serviceIds: [] }));
  await feature('section assignment for a dish component', async () => {
    const sections = (await call(kitchens, 'listSections', kitchenId)) as { id: string }[];
    await call(menus, 'setComponentSection', place, romesco, sections[0]!.id);
  });
  await feature('orphan section assignment (component no longer on the dish)', async () => {
    const sections = (await call(kitchens, 'listSections', kitchenId)) as { id: string }[];
    const now = new Date().toISOString();
    const v10 = Number(dbm.SCHEMA_VERSION ?? 0) >= 10;
    // Before v10 an assignment names a component; from v10 an orphan is what Mep's upgrade leaves: no dish line.
    await db.table('menuSectionAssignments').add({ id: 'fixture-orphan-assignment', menuDishId: place, componentId: stock, sectionId: sections[1]!.id, createdAt: now, updatedAt: now, ...(v10 ? { dishLineId: null, ingredientId: null } : {}) });
  });
  await feature('inbox note, kitchen note, attempt note', async () => {
    await call(notes, 'createTextNote', 'Leeks in on Tuesday');
    const k = (await call(notes, 'createTextNote', 'Walk-in door sticks')) as string;
    await call(notes, 'sortToKitchenNote', k);
    const a = (await call(notes, 'createTextNote', 'Crumpet batter rested 20 min: better holes')) as string;
    await call(notes, 'sortToNewComponent', a, 'Crumpet batter test');
  });
  await feature('photo note (media)', async () => call(notes, 'createMediaNote', jpeg()));
  await feature('sheet with items, one done', async () => {
    const today = (calendar.toCalendarDate as Fn)(new Date());
    let sheet: string;
    try {
      sheet = (await call(sheets, 'getOrCreateSheet', kitchenId, today, [])) as string;
    } catch {
      sheet = (await call(sheets, 'getOrCreateSheet', kitchenId, today)) as string;
    }
    const items = (await call(sheets, 'addSheetItems', sheet, [
      { componentId: romesco, quantity: { amount: 1, unit: 'l' }, source: 'manual' },
      { text: 'Pick dill', source: 'manual' },
    ])) as string[];
    await call(sheets, 'setItemDone', items[1], true);
    ids.sheet = sheet;
  });
  await feature('sheet entered from a paper photo (inherently workplace in v14)', async () => call(sheets, 'setSheetPhoto', ids.sheet, jpeg()));
  await feature('dish plating photo (workplace when its dish is, v14)', async () => call(lib, 'setDishPhoto', dish, jpeg()));
  await feature('product with a label photo (inherently workplace in v14)', async () => {
    product = (await call(products, 'createProduct', butter, kitchenId, 'Example Dairy')) as string;
    await call(products, 'setProductLabelPhoto', product, jpeg());
  });
  await feature('fork of a house recipe (workplace mark kept in v12+)', async () => {
    await call(variations, 'forkVariation', await variationOf(romesco));
  });
  await feature('idea variation with a source text', async () => {
    await call(variations, 'createVariation', crumpet, { source: 'book', sourceDetail: 'Example cookbook' });
  });
  await feature('journal hypothesis, resolved (schema v13+)', async () => {
    const h = (await call(journal, 'createJournalEntry', 'hypothesis', 'Resting the batter longer gives more holes', [{ kind: 'component', id: crumpet }])) as string;
    await call(journal, 'resolveHypothesis', h, 'confirmed', 'Yes at 20 min');
  });
  await feature('weekly goal', async () => call(goals, 'setGoalText', (calendar.isoWeek as Fn)(new Date()), 'Learn the starters'));

  const ex = await mod('./data/exportData');
  const bytes = (await (ex.exportData as Fn)()) as Uint8Array;
  writeFileSync(process.env.FX_OUT!, bytes);
  const counts: Record<string, number> = {};
  for (const t of db.tables) counts[t.name] = (await db.table(t.name).toArray()).length;
  writeFileSync(`${process.env.FX_OUT}.manifest.json`, JSON.stringify({ schemaVersion: version, sourceCommit: process.env.FX_COMMIT, generatedWith: "zz-fixture.test.ts run with that commit's own code", exercised: done, notAvailableAtThisVersion: skipped, counts }, null, 2));
});

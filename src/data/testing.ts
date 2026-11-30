/** Helpers for data tests: a fresh, uniquely named database per test. */
import 'fake-indexeddb/auto';
import { MepDatabase, ensureBuiltIns } from './db';
import { newId } from './ids';

export async function freshDatabase(): Promise<MepDatabase> {
  const database = new MepDatabase(`test-${newId()}`);
  await database.open();
  await ensureBuiltIns(database);
  return database;
}

/** One line of a seed dish: a component the kitchen makes, or an ingredient used directly. */
type SeedLine = { component: string; type: string } | { ingredient: string };

/**
 * Loads seed/dumbleton-hall.json into a database: the kitchen, its menus by
 * course, each dish's lines in menu order (draft components with their type,
 * one per name; ingredients used directly), for tests against real menus.
 * Returns the kitchen's id.
 */
export async function loadSeed(database: MepDatabase): Promise<string> {
  const { default: raw } = await import('../../seed/dumbleton-hall.json?raw');
  const seed = JSON.parse(raw) as {
    kitchen: { name: string };
    menus: { name: string; status: 'on-now' | 'coming-up' | 'past'; courses: { name: string; dishes: { name: string; price_pence?: number; lines: SeedLine[] }[] }[] }[];
  };
  const { createKitchen } = await import('./kitchens');
  const { createComponent, createDish, createIngredient, updateComponent } = await import('./library');
  const { addDishLine } = await import('./dishLines');
  const { addDishToMenu, createMenu, updateMenuDish } = await import('./menus');
  const { addListItem, getListItems } = await import('./lists');
  const kitchenId = await createKitchen(seed.kitchen.name, database);
  const typesRef = { kind: 'values' as const, list: 'component-types' as const, kitchenId: null };
  const typeId = async (name: string) => (await getListItems(typesRef, database)).find((t) => t.name === name)?.id ?? (await addListItem(typesRef, name, database));
  const capital = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);
  const components = new Map<string, string>();
  for (const menu of seed.menus) {
    const menuId = await createMenu(kitchenId, menu.name, { status: menu.status }, database);
    for (const course of menu.courses) {
      const ref = { kind: 'values' as const, list: 'courses' as const, kitchenId };
      const courseId = (await getListItems(ref, database)).find((c) => c.name === course.name)?.id ?? (await addListItem(ref, course.name, database));
      for (const dish of course.dishes) {
        const dishId = await createDish(dish.name, kitchenId, database);
        for (const line of dish.lines) {
          if ('ingredient' in line) {
            // createIngredient reuses one of the same name.
            await addDishLine(dishId, { kind: 'ingredient', id: await createIngredient(capital(line.ingredient), database) }, {}, database);
            continue;
          }
          const key = line.component.toLowerCase();
          if (!components.has(key)) {
            const id = await createComponent(capital(line.component), kitchenId, database);
            await updateComponent(id, { typeId: await typeId(line.type) }, database);
            components.set(key, id);
          }
          await addDishLine(dishId, { kind: 'component', id: components.get(key)! }, {}, database);
        }
        const placeId = await addDishToMenu(menuId, dishId, courseId, database);
        if (dish.price_pence) await updateMenuDish(placeId, { price: dish.price_pence }, database);
      }
    }
  }
  return kitchenId;
}

import Dexie, { type EntityTable, type Transaction } from 'dexie';
import { addBenchOnce, seedChefLists, seedNoKitchenEquipment, seedTechniquesOnce } from './defaults';
import { newId, nowTimestamp } from './ids';
import { inferDishKitchens } from './dishKitchens';
import { linkAssignmentsToLines, markWorkplaceV14, ROW_FIXES } from './migrations';
import {
  NO_KITCHEN_ID,
  type Batch,
  type Checklist,
  type Collection,
  type Component,
  type Dish,
  type DishLine,
  type Equipment,
  type Event,
  type EventService,
  type HouseRule,
  type Ingredient,
  type Kitchen,
  type Line,
  type ListValue,
  type Media,
  type Menu,
  type MenuDish,
  type MenuSectionAssignment,
  type MethodTemplate,
  type Note,
  type OrderDraft,
  type Product,
  type Row,
  type Section,
  type SectionItem,
  type Service,
  type Setting,
  type Sheet,
  type SheetItem,
  type ShiftPattern,
  type Step,
  type StockCount,
  type Supplier,
  type Technique,
  type TechniqueKitchenNote,
  type TechniqueVariant,
  type PartRun,
  type ChecklistRun,
  type Timing,
  type Variation,
  type Version,
  type WasteEntry,
  type WeeklyGoal,
  type WordListEntry,
} from './types';

/**
 * Schema version 1: every table in SPEC → Data model, plus media and settings
 * (DECISIONS 20, 29). Each string lists the primary key, then the indexes:
 *   'id, kitchenId'      look up by kitchenId
 *   '[kitchenId+date]'   compound: kitchen and date together
 *   '*tagIds'            multi-entry: one index entry per array item
 *   '&word'              unique
 * Only indexed fields appear here; every other field is still stored.
 * Booleans can't be indexed in IndexedDB, so none are.
 *
 * NEVER edit this object once released. A change is a new version:
 *   this.version(n).stores({ …changed tables… }).upgrade(tx => …)
 * and, for changes to the rows themselves, an entry in migrations.ts.
 */
export const SCHEMA_V1 = {
  kitchens: 'id',
  sections: 'id, kitchenId',
  sectionItems: 'id, sectionId, componentId, ingredientId',
  checklists: 'id, sectionId',
  services: 'id, kitchenId',
  shiftPatterns: 'id, kitchenId',
  events: 'id, date, [kitchenId+date]',
  eventServices: 'id, eventId',
  equipment: 'id, kitchenId',
  suppliers: 'id, kitchenId',
  houseRules: 'id, kitchenId',
  menus: 'id, kitchenId, [kitchenId+status]',
  menuDishes: 'id, menuId, dishId',
  menuSectionAssignments: 'id, menuDishId, componentId, sectionId',
  dishes: 'id, name, *tagIds',
  dishComponents: 'id, dishId, componentId',
  components: 'id, name, typeId, *tagIds, *aliases',
  variations: 'id, componentId, kitchenId',
  versions: 'id, variationId',
  lines: 'id, versionId, ingredientId, componentId, productId',
  steps: 'id, versionId',
  ingredients: 'id, name, *aliases',
  products: 'id, ingredientId, kitchenId, supplierId',
  techniques: 'id, name, categoryId, *aliases',
  techniqueVariants: 'id, techniqueId',
  techniqueKitchenNotes: 'id, techniqueId, kitchenId',
  methodTemplates: 'id, techniqueId',
  notes: 'id, kind, kitchenId, createdAt',
  sheets: 'id, date, [kitchenId+date]',
  sheetItems: 'id, sheetId, componentId',
  timings: 'id, stepKey',
  batches: 'id, componentId, kitchenId',
  stockCounts: 'id, sectionId',
  orderDrafts: 'id, supplierId',
  wasteEntries: 'id, kitchenId, date',
  weeklyGoals: 'id, &week',
  collections: 'id',
  listValues: 'id, list, [list+kitchenId]',
  wordListEntries: 'id, &word',
  media: 'id',
  settings: 'key',
} as const;

/** v8: dishes are indexed by kitchen too (the library's "where it's from" filter). */
export const DISHES_V8 = 'id, name, kitchenId, *tagIds';

/** v10 (Phase 13): dish lines can be ingredients; assignments are for a dish line. */
export const DISH_LINES_V10 = 'id, dishId, componentId, ingredientId';
export const ASSIGNMENTS_V10 = 'id, menuDishId, dishLineId, componentId, ingredientId, sectionId';

/** Tables added after v1, by the version that added them. */
export const TABLES_ADDED = {
  /** v6 (Phase 9): prep mode's record of what's been started and done. */
  partRuns: 'id, [kitchenId+date], stepKey',
  /** v7 (Phase 11): each day's ticks on a section's opening and closing checklists. */
  checklistRuns: 'id, [checklistId+date]',
} as const;

export type TableName = keyof typeof SCHEMA_V1 | keyof typeof TABLES_ADDED;

/**
 * The schema version this code writes. Goes into every export.
 * v1: Phase 0. v2: Phase 1 row changes. v3: Phase 3, sheets keep a photo.
 * v4: steps hold parts. v5: ingredient weights. v6: the partRuns table.
 * v7: the checklistRuns table. v8: dishes have a kitchen (indexed).
 * v9: menus say which days and services they're served.
 * v10: dishes use ingredients directly; assignments are for a dish line.
 * v14: captures and media carry a workplace mark (DECISION 76).
 * (Row changes are in migrations.ts.)
 */
export const SCHEMA_VERSION = 14;

/** Setting holding recipe copies the v14 upgrade made workplace again, for the chef to look over (DECISION 76). */
export const WORKPLACE_REVIEW_KEY = 'workplace.review';

/** Setting holding recipes made from a capture whose owner isn't known: treated as workplace, not confirmed (DECISION 76). */
export const WORKPLACE_UNCONFIRMED_KEY = 'workplace.unconfirmed';

/** Every table name, in schema order. */
export const TABLE_NAMES = [...Object.keys(SCHEMA_V1), ...Object.keys(TABLES_ADDED)] as TableName[];

/** What you pass to add(): a row without id and timestamps (the hooks add those). */
export type Insert<T extends Row> = Omit<T, keyof Row> & Partial<Row>;

/** A table of rows with an `id` key. */
type RowTable<T extends Row> = EntityTable<T, 'id', Insert<T>>;

export class MepDatabase extends Dexie {
  // `declare` says "Dexie creates these"; TypeScript adds no code for them.
  declare kitchens: RowTable<Kitchen>;
  declare sections: RowTable<Section>;
  declare sectionItems: RowTable<SectionItem>;
  declare checklists: RowTable<Checklist>;
  declare services: RowTable<Service>;
  declare shiftPatterns: RowTable<ShiftPattern>;
  declare events: RowTable<Event>;
  declare eventServices: RowTable<EventService>;
  declare equipment: RowTable<Equipment>;
  declare suppliers: RowTable<Supplier>;
  declare houseRules: RowTable<HouseRule>;
  declare menus: RowTable<Menu>;
  declare menuDishes: RowTable<MenuDish>;
  declare menuSectionAssignments: RowTable<MenuSectionAssignment>;
  declare dishes: RowTable<Dish>;
  /** Dish lines (DishLine): the table keeps its first name for storage and export. */
  declare dishComponents: RowTable<DishLine>;
  declare components: RowTable<Component>;
  declare variations: RowTable<Variation>;
  declare versions: RowTable<Version>;
  declare lines: RowTable<Line>;
  declare steps: RowTable<Step>;
  declare ingredients: RowTable<Ingredient>;
  declare products: RowTable<Product>;
  declare techniques: RowTable<Technique>;
  declare techniqueVariants: RowTable<TechniqueVariant>;
  declare techniqueKitchenNotes: RowTable<TechniqueKitchenNote>;
  declare methodTemplates: RowTable<MethodTemplate>;
  declare notes: RowTable<Note>;
  declare sheets: RowTable<Sheet>;
  declare sheetItems: RowTable<SheetItem>;
  declare timings: RowTable<Timing>;
  declare partRuns: RowTable<PartRun>;
  declare checklistRuns: RowTable<ChecklistRun>;
  declare batches: RowTable<Batch>;
  declare stockCounts: RowTable<StockCount>;
  declare orderDrafts: RowTable<OrderDraft>;
  declare wasteEntries: RowTable<WasteEntry>;
  declare weeklyGoals: RowTable<WeeklyGoal>;
  declare collections: RowTable<Collection>;
  declare listValues: RowTable<ListValue>;
  declare wordListEntries: RowTable<WordListEntry>;
  declare media: RowTable<Media>;
  declare settings: EntityTable<Setting, 'key'>;

  constructor(name = 'mep') {
    super(name);
    this.version(1).stores(SCHEMA_V1);
    // Later versions change no indexes, only rows: run each table's fix over what's stored.
    for (const version of [2, 3, 4, 5]) {
      this.version(version)
        .stores({})
        .upgrade(async (transaction) => {
          for (const [table, fix] of Object.entries(ROW_FIXES[version] ?? {})) {
            await transaction.table(table).toCollection().modify((row) => fix(row));
          }
        });
    }
    // Schema v6 (Phase 9): prep mode's record of what's been started and done.
    this.version(6).stores({ partRuns: TABLES_ADDED.partRuns });
    // Schema v7 (Phase 11): checklist ticks per day.
    this.version(7).stores({ checklistRuns: TABLES_ADDED.checklistRuns });
    // Schema v8: a dish knows its kitchen, worked out once from its menus and recipes.
    this.version(8)
      .stores({ dishes: DISHES_V8 })
      .upgrade(async (transaction) => {
        const read = (name: string) => transaction.table(name).toArray();
        const kitchens = inferDishKitchens({
          dishes: await read('dishes'),
          menus: await read('menus'),
          menuDishes: await read('menuDishes'),
          dishComponents: await read('dishComponents'),
          variations: await read('variations'),
        });
        await transaction
          .table('dishes')
          .toCollection()
          .modify((row: Dish) => {
            if (row.kitchenId === undefined) row.kitchenId = kitchens.get(row.id) ?? null;
          });
      });
    // Schema v9: when each menu is served (row fixes in migrations.ts).
    this.version(9)
      .stores({})
      .upgrade(async (transaction) => {
        for (const [table, fix] of Object.entries(ROW_FIXES[9] ?? {})) {
          await transaction.table(table).toCollection().modify((row) => fix(row));
        }
      });
    // Schema v10 (Phase 13, DECISIONS 66): direct ingredients on dishes. Additive only.
    this.version(10)
      .stores({ dishComponents: DISH_LINES_V10, menuSectionAssignments: ASSIGNMENTS_V10 })
      .upgrade(async (transaction) => {
        // Only the new fields change: rows keep their updatedAt.
        this.keepTimestamps = true;
        try {
          await this.upgradeToV10(transaction);
        } finally {
          this.keepTimestamps = false;
        }
      });
    // Schema v11 (DECISION 70): ingredients' allergens not recorded until set.
    // Schema v12 (DECISION 72): workplace material flagged on recipes, dishes, menus.
    // Rows only, timestamps kept.
    // Schema v13 (DECISION 73): notes get a journal part.
    for (const version of [11, 12, 13]) {
      this.version(version)
        .stores({})
        .upgrade(async (transaction) => {
          this.keepTimestamps = true;
          try {
            for (const [table, fix] of Object.entries(ROW_FIXES[version] ?? {})) {
              await transaction.table(table).toCollection().modify((row) => fix(row));
            }
          } finally {
            this.keepTimestamps = false;
          }
        });
    }
    // Schema v14 (DECISION 76): captures and media carry a workplace mark.
    // Rows only, timestamps kept; then media and copies of recipes are made
    // stricter from what uses them. Nothing is deleted or loosened.
    this.version(14)
      .stores({})
      .upgrade(async (transaction) => {
        this.keepTimestamps = true;
        try {
          await this.upgradeToV14(transaction);
        } finally {
          this.keepTimestamps = false;
        }
      });
    this.addRowHooks();
  }

  private async upgradeToV14(transaction: Transaction) {
    for (const [table, fix] of Object.entries(ROW_FIXES[14] ?? {})) {
      await transaction.table(table).toCollection().modify((row) => fix(row));
    }
    const read = (name: string) => transaction.table(name).toArray();
    const { workplaceMedia, restoredForks } = markWorkplaceV14({
      media: await read('media'),
      products: await read('products'),
      sheets: await read('sheets'),
      dishes: await read('dishes'),
      variations: await read('variations'),
    });
    if (workplaceMedia.length) await transaction.table('media').where('id').anyOf(workplaceMedia).modify({ workplace: true });
    if (restoredForks.length) {
      await transaction.table('variations').where('id').anyOf(restoredForks).modify({ workplace: true });
      // Kept for the chef to look over: copies that were "my own" and are now workplace again.
      const key = WORKPLACE_REVIEW_KEY;
      const before = ((await transaction.table('settings').get(key)) as { value?: string[] } | undefined)?.value ?? [];
      await transaction.table('settings').put({ key, value: [...new Set([...before, ...restoredForks])] });
    }
  }

  /** While true, updates leave updatedAt alone (a schema upgrade that only adds fields). */
  private keepTimestamps = false;

  /**
   * Schema v10 (Phase 13): new fields on dish lines and assignments, then each
   * old assignment is matched to its dish line (migrations.ts). Additive only:
   * nothing is deleted or reordered; an assignment with no line is kept,
   * logged and ignored by readers.
   */
  private async upgradeToV10(transaction: Transaction) {
    for (const [table, fix] of Object.entries(ROW_FIXES[10] ?? {})) {
      await transaction.table(table).toCollection().modify((row) => fix(row));
    }
    const { links, orphans } = linkAssignmentsToLines({
      menuSectionAssignments: await transaction.table('menuSectionAssignments').toArray(),
      menuDishes: await transaction.table('menuDishes').toArray(),
      dishComponents: await transaction.table('dishComponents').toArray(),
    });
    await transaction
      .table('menuSectionAssignments')
      .toCollection()
      .modify((row: MenuSectionAssignment) => {
        const lineId = links.get(row.id);
        if (lineId) row.dishLineId = lineId;
      });
    if (orphans.length) console.warn(`Mep v10 upgrade: ${orphans.length} section assignment(s) had no matching dish line and are kept but ignored:`, orphans);
  }

  /**
   * Every row table fills in its own id and timestamps:
   * - on create: id, createdAt and updatedAt, unless already given (import
   *   gives them, and they must survive the round trip);
   * - on update: updatedAt, unless the update sets it itself.
   */
  private addRowHooks() {
    for (const table of this.tables) {
      if (table.name === 'settings') continue;

      table.hook('creating', (_primaryKey, row: Partial<Row>) => {
        this.refuseIfReadOnly();
        const now = nowTimestamp();
        row.id ??= newId();
        row.createdAt ??= now;
        row.updatedAt ??= row.createdAt;
      });

      table.hook('updating', (changes: Partial<Row>) => {
        this.refuseIfReadOnly();
        if ('updatedAt' in changes || this.keepTimestamps) return undefined;
        return { updatedAt: nowTimestamp() };
      });

      table.hook('deleting', () => {
        this.refuseIfReadOnly();
      });
    }
  }

  /**
   * True while this copy of the notebook has been handed to another device
   * (handover.ts, DECISION 71): every change is refused, except the device's
   * own settings and an import (which makes this copy the live one again).
   */
  readOnly = false;

  private refuseIfReadOnly() {
    if (this.readOnly) throw new ReadOnlyError();
  }
}

/** A change refused because this copy is read-only (handed to another device). */
export class ReadOnlyError extends Error {
  override name = 'ReadOnlyError';
  constructor() {
    super(READ_ONLY_MESSAGE);
  }
}

const READ_ONLY_MESSAGE = 'This copy is read-only: your notebook moved to another device.';

/** True for a refused change, even when Dexie has wrapped the error. */
export function isReadOnlyError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const inner = (error as Error & { inner?: unknown }).inner;
  return error.name === 'ReadOnlyError' || error.message.includes(READ_ONLY_MESSAGE) || (inner !== undefined && isReadOnlyError(inner));
}

/** The app's one database. Screens reach it through src/data, never directly. */
export const db = new MepDatabase();

/**
 * Makes sure built-in rows exist: the "No kitchen" record (DECISIONS 30) and
 * the chef's own lists with their starting values (DECISIONS 16). Safe to
 * call on every start and after every import.
 */
export async function ensureBuiltIns(database: MepDatabase = db): Promise<void> {
  await database.transaction('rw', database.kitchens, database.listValues, async () => {
    const existing = await database.kitchens.get(NO_KITCHEN_ID);
    if (!existing) {
      await database.kitchens.add({
        id: NO_KITCHEN_ID,
        name: 'No kitchen',
        archived: false,
        sheetName: "Today's sheet",
        builtIn: true,
        usualSectionId: null,
      });
    }
    await seedChefLists(database);
    await seedNoKitchenEquipment(database, NO_KITCHEN_ID);
  });
  await addBenchOnce(database);
  await seedTechniquesOnce(database);
}

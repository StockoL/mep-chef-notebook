/**
 * How stored rows change between schema versions. Used in two places, so
 * old data is upgraded the same way however it arrives:
 * - the database upgrade (db.ts → this.version(n).upgrade), for data already
 *   on the phone;
 * - import (importData.ts), for an export file made by an older version.
 *
 * Each fix edits a row in place and must be safe to run twice.
 * NEVER change a released version's fixes; add a new version instead.
 */

// FROZEN copy of Mep's src/data/migrations.ts at mep-baseline-2026-12 (BASELINE.md).
// Only this import changed: Mep's db.ts isn't on the gus branch. Never edit the fixes.
type TableName = string;

type Row = Record<string, unknown>;
type RowFix = (row: Row) => void;

export const ROW_FIXES: Record<number, Partial<Record<TableName, RowFix>>> = {
  /** Schema v2 (Phase 1): usual section, merging, services hold a list of time windows. */
  2: {
    kitchens: (row) => {
      row.usualSectionId ??= null;
    },
    sections: (row) => {
      row.mergedIntoId ??= null;
    },
    services: (row) => {
      if (!Array.isArray(row.windows)) {
        // v1 stored one window's fields on the service itself.
        const hadTimes = row.firstTickets != null || row.lastBookings != null;
        row.windows = hadTimes
          ? [
              {
                days: row.days ?? [],
                firstTickets: row.firstTickets ?? null,
                lastBookings: row.lastBookings ?? null,
                usualFinish: row.usualFinish ?? null,
              },
            ]
          : [];
        delete row.days;
        delete row.firstTickets;
        delete row.lastBookings;
        delete row.usualFinish;
      }
      row.order ??= 0;
      row.hidden ??= false;
      row.mergedIntoId ??= null;
    },
  },
  /** Schema v3 (Phase 3): a sheet can keep the photo it was entered from. */
  3: {
    sheets: (row) => {
      row.photoId ??= null;
    },
  },
  /**
   * Schema v4 (Phase 4): a step holds the parts the step reader found
   * (DECISIONS 38). Readings stored on the step itself become its one part;
   * a step with no readings gets none, and is read at start-up
   * (steps.ts → readUnreadSteps).
   */
  4: {
    steps: (row) => {
      if (Array.isArray(row.parts)) return;
      const hadReadings = row.mode != null || row.minutesMin != null || row.equipmentTypeId != null;
      row.parts = hadReadings
        ? [
            {
              text: row.text ?? '',
              verb: null,
              mode: row.mode ?? null,
              minutesMin: row.minutesMin ?? null,
              minutesMax: row.minutesMax ?? null,
              equipmentTypeId: row.equipmentTypeId ?? null,
              equipmentSetting: row.equipmentSetting ?? null,
              checkEveryMinutes: null,
              dependsOnComponentIds: row.dependsOnComponentIds ?? [],
              scalesWithLineId: row.scalesWithLineId ?? null,
              templateComponentId: null,
              hold: null,
              pausable: row.pausable ?? true,
              pauseBlocker: row.pauseBlocker ?? null,
              criticalPoint: row.criticalPoint ?? null,
              atService: row.atService ?? false,
              relativeTime: false,
              noGap: false,
              previousDay: false,
            },
          ]
        : [];
      for (const field of [
        'mode',
        'minutesMin',
        'minutesMax',
        'equipmentTypeId',
        'equipmentSetting',
        'dependsOnComponentIds',
        'scalesWithLineId',
        'hold',
        'pausable',
        'pauseBlocker',
        'criticalPoint',
        'atService',
      ]) {
        delete row[field];
      }
      row.confirmed ??= false;
    },
  },
  /** Schema v5 (Phase 5): ingredients can hold the chef's own weights for counts (DECISIONS 41). */
  5: {
    ingredients: (row) => {
      row.unitWeights ??= {};
    },
  },
  /** Schema v9: a menu says when it's served; empty = every day, every service (DECISIONS 57). */
  9: {
    menus: (row) => {
      row.days ??= [];
      row.serviceIds ??= [];
    },
  },
  /**
   * Schema v10 (Phase 13, DECISIONS 66): a dish line can be an ingredient
   * used directly, and an assignment is for a dish line. Additive only: old
   * dish lines are component lines; an assignment's line is found by
   * linkAssignmentsToLines (below), which needs the other tables.
   */
  10: {
    dishComponents: (row) => {
      row.ingredientId ??= null;
      row.productId ??= null;
      row.prepNote ??= '';
      row.inPrep ??= null;
    },
    menuSectionAssignments: (row) => {
      row.ingredientId ??= null;
      row.dishLineId ??= null;
    },
  },
  // Schema v11 (DECISION 70): an ingredient's allergens are "not recorded"
  // (null) until the chef sets them. Before, [] meant both "none" and "never
  // set"; it can't be told apart, so it becomes not recorded, the safe side.
  11: {
    ingredients: (row) => {
      if (!Array.isArray(row.allergens) || row.allergens.length === 0) row.allergens = null;
    },
  },
  // Schema v12 (DECISION 72): workplace material, from its kitchen.
  12: {
    variations: (row) => {
      row.workplace ??= row.kitchenId != null || row.source === 'house';
    },
    dishes: (row) => {
      row.workplace ??= row.kitchenId != null;
    },
    menus: (row) => {
      row.workplace ??= true;
    },
  },
  // Schema v13 (Phase 15, DECISION 73): journal entries are notes with a journal part.
  13: {
    notes: (row) => {
      row.journal ??= null;
    },
  },
  // Schema v14 (DECISION 76): captures and media carry a workplace mark. Every
  // note becomes "not known yet", whatever its kind or kitchen; media starts
  // "not known yet" and is then made stricter from what uses it
  // (markWorkplaceV14, which needs other tables).
  14: {
    notes: (row) => {
      if (row.workplace === undefined) row.workplace = null;
    },
    media: (row) => {
      if (row.workplace === undefined) row.workplace = null;
    },
  },
};

type MediaOwnerRows = {
  media: readonly { id: string; workplace?: boolean | null }[];
  products: readonly { labelPhotoId?: string | null }[];
  sheets: readonly { photoId?: string | null }[];
  dishes: readonly { platingPhotoId?: string | null; workplace?: boolean }[];
  variations: readonly { id: string; forkedFromId?: string | null; workplace?: boolean }[];
};

/**
 * Schema v14 (DECISION 76), the part that reads several tables. Pure: returns
 * what to change, never anything less strict than what's there.
 * - Media: a product label or a paper sheet photo is workplace; a plating
 *   photo is workplace when its dish is; anything else stays "not known yet".
 * - Copies of a workplace recipe (forks) become workplace again: before v14
 *   a copy always dropped the mark, and copying or adapting must not lift a
 *   restriction. The ids are returned so the chef can review them.
 * Safe to run twice.
 */
export function markWorkplaceV14(rows: MediaOwnerRows): { workplaceMedia: string[]; restoredForks: string[] } {
  const strict = new Set<string>();
  for (const product of rows.products) if (product.labelPhotoId) strict.add(product.labelPhotoId);
  for (const sheet of rows.sheets) if (sheet.photoId) strict.add(sheet.photoId);
  for (const dish of rows.dishes) if (dish.platingPhotoId && dish.workplace === true) strict.add(dish.platingPhotoId);
  const workplaceMedia = rows.media.filter((m) => strict.has(m.id) && m.workplace !== true).map((m) => m.id);

  // Follow copies of copies: a copy of a restored copy is restored too.
  const workplace = new Map(rows.variations.map((v) => [v.id, v.workplace === true]));
  const restoredForks: string[] = [];
  let changed = true;
  while (changed) {
    changed = false;
    for (const v of rows.variations) {
      if (workplace.get(v.id) || !v.forkedFromId || !workplace.get(v.forkedFromId)) continue;
      workplace.set(v.id, true);
      restoredForks.push(v.id);
      changed = true;
    }
  }
  return { workplaceMedia, restoredForks };
}

type Assignment = { id: string; menuDishId: string; dishLineId?: string | null; componentId?: string | null };
type DishLineRow = { id: string; dishId: string; componentId?: string | null; order?: number };

/**
 * Schema v10: each assignment from before v10 is for the dish line on its
 * menu dish's dish with the same component (the first by order if there are
 * several). Pure: returns assignment id → dish line id, and the ids it
 * couldn't match (left with no line, logged, ignored by readers; never
 * deleted). Assignments that already have a line are left alone, so this is
 * safe to run twice.
 */
export function linkAssignmentsToLines(rows: {
  menuSectionAssignments: readonly Assignment[];
  menuDishes: readonly { id: string; dishId: string }[];
  dishComponents: readonly DishLineRow[];
}): { links: Map<string, string>; orphans: string[] } {
  const dishOf = new Map(rows.menuDishes.map((p) => [p.id, p.dishId]));
  const links = new Map<string, string>();
  const orphans: string[] = [];
  for (const assignment of rows.menuSectionAssignments) {
    if (assignment.dishLineId) continue;
    const dishId = dishOf.get(assignment.menuDishId);
    const line = rows.dishComponents
      .filter((l) => l.dishId === dishId && l.componentId && l.componentId === assignment.componentId)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))[0];
    if (line) links.set(assignment.id, line.id);
    else orphans.push(assignment.id);
  }
  return { links, orphans };
}

/** Brings one row from `fromVersion` up to `toVersion`. */
export function upgradeRow(table: TableName, row: Row, fromVersion: number, toVersion: number): Row {
  for (let version = fromVersion + 1; version <= toVersion; version++) {
    ROW_FIXES[version]?.[table]?.(row);
  }
  return row;
}

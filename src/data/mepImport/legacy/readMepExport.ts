/**
 * Reads a Mep backup (mep-export, format 1, schema 1–14) and brings it to v14
 * rows exactly as Mep's own importer did (Mep's importData.ts → readExport and
 * importData, at mep-baseline-2026-12): the same checks, then the frozen row
 * fixes, then v10 assignment linking, v14 workplace marks, and the dish-kitchen
 * fill Mep ran after import. Nothing is written anywhere.
 *
 * Gus differences, by contract (GUS_MIGRATION §2): a table Mep v14 didn't know
 * is kept for legacy preservation instead of refused; the backup's logical
 * identity is computed (§8.5); every transformation the compatibility code made
 * is recorded for the report. Steps with no readings stay unread (Mep read
 * them at start-up; Gus's reader takes them in S6), and that's reported too.
 */

import { strFromU8, unzipSync } from 'fflate';
import { sha256Hex } from '../../mediaStore';
import { inferDishKitchens } from './dishKitchens';
import { linkAssignmentsToLines, markWorkplaceV14, upgradeRow } from './migrations';

export const MEP_SCHEMA_VERSION = 14;

/** Every table Mep v14 knew (Mep db.ts → TABLE_NAMES). */
export const MEP_V14_TABLES = [
  'kitchens', 'sections', 'sectionItems', 'checklists', 'services', 'shiftPatterns', 'events', 'eventServices', 'equipment', 'suppliers',
  'houseRules', 'menus', 'menuDishes', 'menuSectionAssignments', 'dishes', 'dishComponents', 'components', 'variations', 'versions', 'lines',
  'steps', 'ingredients', 'products', 'techniques', 'techniqueVariants', 'techniqueKitchenNotes', 'methodTemplates', 'notes', 'sheets',
  'sheetItems', 'timings', 'batches', 'stockCounts', 'orderDrafts', 'wasteEntries', 'weeklyGoals', 'collections', 'listValues',
  'wordListEntries', 'media', 'settings', 'partRuns', 'checklistRuns',
] as const;

export type MepRow = Record<string, unknown>;

export interface MepMedia {
  id: string;
  type: string;
  workplace: boolean | null;
  createdAt: string;
  updatedAt: string;
  bytes: Uint8Array;
  hash: string;
  size: number;
}

export interface MepBackup {
  schemaVersion: number;
  exportedAt: string | null;
  /** Logical identity: SHA-256 of the canonical data.json plus the sorted media hashes (§8.5). */
  logicalHash: string;
  /** v14 rows by table (media rows without bytes; their bytes are in `media`). */
  tables: Record<string, MepRow[]>;
  media: MepMedia[];
  /** Tables Mep v14 didn't know, kept as they were. */
  unexpectedTables: Record<string, MepRow[]>;
  /** What the compatibility code changed, for the report. */
  transformations: string[];
}

export class MepImportError extends Error {
  constructor(
    readonly problem: 'not-a-mep-backup' | 'unsupported-format' | 'newer-schema' | 'damaged' | 'missing-key' | 'missing-media' | 'dish-line-rule',
    message: string,
  ) {
    super(message);
  }
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** JSON with keys sorted at every level: the same content always gives the same text. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (isObject(value)) return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(',')}}`;
  return JSON.stringify(value);
}

export async function readMepExport(zipBytes: Uint8Array): Promise<MepBackup> {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(zipBytes);
  } catch {
    throw new MepImportError('not-a-mep-backup', 'This isn’t a Mep backup: it couldn’t be opened as a .zip file.');
  }
  const dataFile = files['data.json'];
  if (!dataFile) throw new MepImportError('not-a-mep-backup', 'This isn’t a Mep backup: it has no data.json.');
  let data: unknown;
  try {
    data = JSON.parse(strFromU8(dataFile));
  } catch {
    throw new MepImportError('damaged', 'The backup’s data.json is damaged and can’t be read.');
  }
  if (!isObject(data) || data.format !== 'mep-export') throw new MepImportError('not-a-mep-backup', 'This isn’t a Mep backup.');
  if (data.formatVersion !== 1) throw new MepImportError('unsupported-format', 'This Mep backup uses a format Gus doesn’t read.');
  if (typeof data.schemaVersion !== 'number' || data.schemaVersion < 1 || data.schemaVersion > MEP_SCHEMA_VERSION)
    throw new MepImportError('newer-schema', `This Mep backup is from schema ${String(data.schemaVersion)}; Gus reads schemas 1 to ${MEP_SCHEMA_VERSION}.`);
  if (!isObject(data.tables)) throw new MepImportError('damaged', 'The backup has no data in it.');

  const fileVersion = data.schemaVersion;
  const source = data.tables as Record<string, unknown>;
  const transformations: string[] = [];

  // Media bytes, verified and hashed while read.
  const exportedMedia = (Array.isArray(source.media) ? source.media : []) as MepRow[];
  const mediaHashes: string[] = [];
  const media: MepMedia[] = [];
  for (const row of exportedMedia) {
    const file = String(row.file ?? '');
    const bytes = files[file];
    if (!bytes) throw new MepImportError('missing-media', `The backup is missing a photo or voice note (${file}).`);
    const hash = await sha256Hex(bytes);
    mediaHashes.push(hash);
    media.push({ id: String(row.id), type: String(row.type ?? ''), workplace: (row.workplace as boolean | null | undefined) ?? null, createdAt: String(row.createdAt ?? ''), updatedAt: String(row.updatedAt ?? ''), bytes, hash, size: bytes.length });
  }
  const logicalHash = await sha256Hex(new TextEncoder().encode(`${canonicalJson(data.tables)}\n${[...mediaHashes].sort().join('\n')}`));

  const tables: Record<string, MepRow[]> = {};
  const unexpectedTables: Record<string, MepRow[]> = {};
  for (const name of Object.keys(source)) {
    if (!(MEP_V14_TABLES as readonly string[]).includes(name)) {
      unexpectedTables[name] = (Array.isArray(source[name]) ? source[name] : []) as MepRow[];
      transformations.push(`Table “${name}” isn’t one Mep v14 knew: kept as legacy.`);
    }
  }
  for (const name of MEP_V14_TABLES) {
    const rows = source[name] ?? [];
    if (!Array.isArray(rows)) throw new MepImportError('damaged', `The backup’s “${name}” data is damaged.`);
    const keyField = name === 'settings' ? 'key' : 'id';
    for (const row of rows) if (!isObject(row) || typeof row[keyField] !== 'string') throw new MepImportError('missing-key', `The backup’s “${name}” data has a row without an ${keyField}.`);
    tables[name] = rows.map((row) => upgradeRow(name, structuredClone(row) as MepRow, fileVersion, MEP_SCHEMA_VERSION));
  }
  // Media rows keep their (upgraded) fields; the bytes travel separately.
  for (const row of tables.media!) delete row.file;
  if (fileVersion < MEP_SCHEMA_VERSION) transformations.push(`Rows upgraded from schema ${fileVersion} to 14 with Mep’s own row fixes.`);

  if (fileVersion < 10) {
    const assignments = tables.menuSectionAssignments as { id: string; menuDishId: string; dishLineId: string | null }[];
    const { links, orphans } = linkAssignmentsToLines({
      menuSectionAssignments: assignments,
      menuDishes: tables.menuDishes as { id: string; dishId: string }[],
      dishComponents: tables.dishComponents as { id: string; dishId: string; componentId: string | null; order?: number }[],
    });
    for (const a of assignments) a.dishLineId = links.get(a.id) ?? a.dishLineId ?? null;
    transformations.push(`Section assignments linked to dish lines (v10): ${links.size} linked, ${orphans.length} with no matching line.`);
  }
  if (fileVersion < 14) {
    const mediaRows = tables.media as { id: string; workplace: boolean | null }[];
    const variations = tables.variations as { id: string; forkedFromId: string | null; workplace: boolean }[];
    const { workplaceMedia, restoredForks } = markWorkplaceV14({
      media: mediaRows,
      products: tables.products as { labelPhotoId: string | null }[],
      sheets: tables.sheets as { photoId: string | null }[],
      dishes: tables.dishes as { platingPhotoId: string | null; workplace: boolean }[],
      variations,
    });
    const strict = new Set(workplaceMedia);
    for (const row of mediaRows) if (strict.has(row.id)) row.workplace = true;
    const restored = new Set(restoredForks);
    for (const row of variations) if (restored.has(row.id)) row.workplace = true;
    transformations.push(`Workplace marks (v14): ${workplaceMedia.length} photos marked workplace, ${restoredForks.length} copies of workplace recipes made workplace again.`);
  }
  for (const m of media) {
    const row = (tables.media as { id: string; workplace: boolean | null }[]).find((r) => r.id === m.id);
    if (row) m.workplace = row.workplace;
  }

  // Mep filled a dish's kitchen after import when it had none (v8; dishOrigin.ts → fillMissingDishKitchens).
  const dishes = tables.dishes as { id: string; kitchenId?: string | null }[];
  const missing = dishes.filter((d) => d.kitchenId === undefined);
  if (missing.length) {
    const inferred = inferDishKitchens({
      dishes: missing,
      menus: tables.menus as never,
      menuDishes: tables.menuDishes as never,
      dishComponents: tables.dishComponents as never,
      variations: tables.variations as never,
    });
    for (const d of missing) d.kitchenId = inferred.get(d.id) ?? null;
    transformations.push(`Kitchens filled in for ${missing.length} dishes from their menus and house recipes (Mep’s v8 rule).`);
  }

  const unread = (tables.steps as { parts?: unknown[] }[]).filter((s) => !Array.isArray(s.parts) || s.parts.length === 0).length;
  if (unread) transformations.push(`${unread} steps have no readings yet (Mep read these at start-up); kept as text.`);

  const problem = dishLineProblem(tables);
  if (problem) throw new MepImportError('dish-line-rule', `This backup can’t be imported: ${problem}`);

  return { schemaVersion: fileVersion, exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : null, logicalHash, tables, media, unexpectedTables, transformations };
}

/** Mep's dish-line rules on a whole file (Mep dishLines.ts → findDishLineProblem, rules 1–3). */
function dishLineProblem(tables: Record<string, MepRow[]>): string | null {
  const products = new Map((tables.products ?? []).map((p) => [String(p.id), p]));
  for (const line of tables.dishComponents ?? []) {
    const componentId = line.componentId ? String(line.componentId) : '';
    const ingredientId = line.ingredientId ? String(line.ingredientId) : '';
    if (Boolean(componentId) === Boolean(ingredientId)) return `a dish line must use exactly one component or ingredient (${String(line.id)}).`;
    if (componentId && line.inPrep != null) return `a component dish line has an in-prep choice (${String(line.id)}).`;
    const productId = line.productId ? String(line.productId) : '';
    if (productId) {
      if (componentId) return `a component dish line has a product (${String(line.id)}).`;
      const product = products.get(productId);
      if (!product || String(product.ingredientId) !== ingredientId) return `a dish line uses a product from a different ingredient (${String(line.id)}).`;
    }
  }
  return null;
}

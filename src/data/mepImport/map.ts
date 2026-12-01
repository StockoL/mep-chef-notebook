/**
 * Mep v14 rows → Gus records (GUS_MIGRATION §4–§7). Pure and deterministic:
 * the same backup always gives the same records, ids and relationships.
 *
 * S1 maps the culinary core properly: kitchens, list values, components →
 * preparations, variations → formulations, versions → revisions (ordered by
 * ancestry; lines and steps embedded, with conservative element identity),
 * ingredients, products, suppliers, dishes, dish lines and media. Everything
 * else is kept as TEMPORARY legacy, named in the report, until the slice that
 * builds its feature. Nothing is invented: unknown stays unknown, not-recorded
 * stays not recorded, and restrictions never loosen.
 */

import { measurementOf } from '../../domain/quantity/read';
import { formatQuantity } from '../../domain/units/units';
import { fromMepMark, strictest, type Restriction } from '../../domain/restriction/restriction';
import { isOperational, resolveInForce } from '../../domain/formulations/inForce';
import type * as C from '../../domain/culinary/types';
import type { Quantity } from '../../domain/quantity/types';
import { importedId } from './uuidv5';
import type { MepBackup, MepRow } from './legacy/readMepExport';

const NO_KITCHEN = 'none';
const realKitchen = (id: unknown): string | null => (typeof id === 'string' && id && id !== NO_KITCHEN ? id : null);
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const timestamps = (row: MepRow) => ({ createdAt: str(row.createdAt) || undefined, updatedAt: str(row.updatedAt) || str(row.createdAt) || undefined });

/** Tables S1 maps; every other Mep table is kept as temporary legacy. */
export const MAPPED_IN_S1 = ['kitchens', 'listValues', 'components', 'variations', 'versions', 'lines', 'steps', 'ingredients', 'products', 'suppliers', 'dishes', 'dishComponents', 'media'] as const;

/** Settings that are Mep interface or device state: intentionally omitted (§4.7). */
const OMITTED_SETTINGS = ['hints.seen', 'library.recent', 'storage.persistence', 'storage.marker'];

type Stampable = { id: string; aggregateId?: string; createdAt?: string; updatedAt?: string };
export type GusRow<T> = T & Stampable;

export interface ImportedMedia {
  id: string;
  hash: string;
  type: string;
  size: number;
  restriction: Restriction;
  inherentlyWorkplace: boolean;
}

export interface LegacyRow extends Stampable {
  sourceTable: string;
  sourceId: string | null;
  reason: 'unexpected-table' | 'unmapped-field' | 'orphan' | 'superseded-setting' | 'no-equivalent';
  temporary: boolean;
  data: unknown;
  related: { kind: string; id: string } | null;
  restriction: Restriction;
  state: 'unreviewed';
  resolution: string;
}

export interface ImportMapRow extends Stampable {
  mepTable: string;
  mepId: string;
  gusKind: string;
  gusId: string;
  element: { revisionId: string; elementId: string } | null;
}

export type Category = 'fully-mapped' | 'mapped-with-uncertainty' | 'legacy' | 'temporary-legacy' | 'omitted';

export interface MappingResult {
  records: {
    kitchens: GusRow<C.Kitchen>[];
    listValues: GusRow<C.ListValue>[];
    preparations: GusRow<C.Preparation>[];
    formulations: GusRow<C.Formulation>[];
    formulationRevisions: GusRow<C.FormulationRevision>[];
    formulationChoiceSuggestions: GusRow<C.FormulationChoiceSuggestion>[];
    ingredients: GusRow<C.Ingredient>[];
    products: GusRow<C.Product>[];
    suppliers: GusRow<C.Supplier>[];
    dishes: GusRow<C.Dish>[];
    dishLines: GusRow<C.DishLine>[];
    sources: GusRow<{ kind: 'unknown'; title: string; restriction: Restriction; note: string }>[];
  };
  media: ImportedMedia[];
  legacy: LegacyRow[];
  importMap: ImportMapRow[];
  /** Per Mep table: how many rows fell into each category (§7). */
  accounting: Record<string, Partial<Record<Category, number>>>;
  /** The kitchen Mep was set to (`place`), as a device preference to offer. */
  place: string | null;
  review: {
    /** Preparations with several formulations and no resolution in a kitchen: a suggestion was stored. */
    choicesToReview: { preparationId: string; kitchenId: string; suggestionId: string }[];
    restrictionFlags: { formulationId: string; flag: string }[];
    readinessDifferences: { formulationId: string; readiness: string }[];
    suggestedCorrections: { ingredientId: string; name: string; why: string }[];
    possibleDuplicateSources: { title: string; sourceIds: string[] }[];
    historicalUncertainty: string[];
    informational: string[];
  };
}

/** Mep's display form of a quantity, kept as derived text (§5). */
function mepQuantity(amount: unknown, unit: unknown): Quantity {
  if (typeof amount !== 'number') return { text: '', textOrigin: 'derived', value: { kind: 'unknown' }, measurement: null, container: null, remainder: '' };
  const u = str(unit, 'each');
  return { text: formatQuantity(amount, u), textOrigin: 'derived', value: { kind: 'exact', amount, unit: u }, measurement: measurementOf(u), container: null, remainder: '' };
}

/** Mep step parts with component references renamed to preparation references (same ids). */
function stepParts(parts: unknown): C.StepPart[] {
  if (!Array.isArray(parts)) return [];
  return parts.map((part: Record<string, unknown>) => {
    const { dependsOnComponentIds, templateComponentId, ...rest } = part;
    return { ...rest, text: str(part.text), dependsOnPreparationIds: Array.isArray(dependsOnComponentIds) ? dependsOnComponentIds : [], templatePreparationId: templateComponentId ?? null } as C.StepPart;
  });
}

/** Versions in ancestry order: parents before children; date only breaks ties between siblings and roots. */
function ancestryOrder(versions: MepRow[]): MepRow[] {
  const byParent = new Map<string | null, MepRow[]>();
  const ids = new Set(versions.map((v) => String(v.id)));
  for (const v of versions) {
    const parent = typeof v.parentId === 'string' && ids.has(v.parentId) ? v.parentId : null;
    byParent.set(parent, [...(byParent.get(parent) ?? []), v]);
  }
  const ordered: MepRow[] = [];
  const queue = [...(byParent.get(null) ?? [])].sort((a, b) => str(a.createdAt).localeCompare(str(b.createdAt)));
  while (queue.length) {
    const next = queue.shift()!;
    ordered.push(next);
    queue.push(...[...(byParent.get(String(next.id)) ?? [])].sort((a, b) => str(a.createdAt).localeCompare(str(b.createdAt))));
  }
  return ordered;
}

const normalise = (text: string) => text.replace(/\s+/g, ' ').trim();
const lineKey = (l: MepRow) => `${str(l.ingredientId) || `c:${str(l.componentId)}`}`;

export function mapMepV14(backup: MepBackup): MappingResult {
  const t = backup.tables;
  const rows = (name: string) => t[name] ?? [];
  const accounting: MappingResult['accounting'] = {};
  const count = (table: string, category: Category, n = 1) => {
    const entry = (accounting[table] ??= {});
    entry[category] = (entry[category] ?? 0) + n;
  };
  const legacy: LegacyRow[] = [];
  const importMap: ImportMapRow[] = [];
  const mapEntry = (mepTable: string, mepId: string, gusKind: string, gusId: string, element: ImportMapRow['element'] = null) =>
    importMap.push({ id: importedId(`map:${mepTable}`, element ? `${mepId}@${element.revisionId}` : mepId), mepTable, mepId, gusKind, gusId, element });
  const review: MappingResult['review'] = { choicesToReview: [], restrictionFlags: [], readinessDifferences: [], suggestedCorrections: [], possibleDuplicateSources: [], historicalUncertainty: [], informational: [] };

  // ─── Kitchens and list values ──────────────────────────────────────────
  const kitchens = rows('kitchens').filter((k) => k.id !== NO_KITCHEN && !k.builtIn).map((k) => {
    count('kitchens', 'fully-mapped');
    mapEntry('kitchens', String(k.id), 'kitchens', String(k.id));
    return { id: String(k.id), name: str(k.name), archived: Boolean(k.archived), ...timestamps(k) };
  });
  if (rows('kitchens').some((k) => k.id === NO_KITCHEN || k.builtIn)) {
    count('kitchens', 'fully-mapped', rows('kitchens').filter((k) => k.id === NO_KITCHEN || k.builtIn).length);
    review.informational.push('Mep’s built-in “No kitchen” is “no kitchen” (null) in Gus.');
  }
  const listValues = rows('listValues').map((v) => {
    count('listValues', 'fully-mapped');
    mapEntry('listValues', String(v.id), 'listValues', String(v.id));
    return { id: String(v.id), list: str(v.list) === 'component-types' ? 'preparation-types' : str(v.list), kitchenId: realKitchen(v.kitchenId), value: str(v.value), order: Number(v.order ?? 0), hidden: Boolean(v.hidden), ...timestamps(v) };
  });

  // ─── Ingredients, products, suppliers ─────────────────────────────────
  const ingredients = rows('ingredients').map((i) => {
    count('ingredients', 'fully-mapped');
    mapEntry('ingredients', String(i.id), 'ingredients', String(i.id));
    const name = str(i.name);
    if (/\b(to taste|enough to cover|as required|for dusting|to finish)\b/i.test(name)) review.suggestedCorrections.push({ ingredientId: String(i.id), name, why: 'The name holds an amount; Gus reads that as a quantity. Correcting it would be a correction revision of the formulations that use it.' });
    return {
      id: String(i.id),
      name,
      aliases: Array.isArray(i.aliases) ? (i.aliases as string[]) : [],
      kind: i.kind === 'bought-in' ? ('bought-in' as const) : ('basic' as const),
      allergens: Array.isArray(i.allergens) ? (i.allergens as C.Ingredient['allergens']) : null,
      density: typeof i.density === 'number' ? i.density : null,
      unitWeights: (i.unitWeights ?? {}) as C.Ingredient['unitWeights'],
      yieldLossPercent: typeof i.yieldLossPercent === 'number' ? i.yieldLossPercent : null,
      ...timestamps(i),
    };
  });
  const products = rows('products').map((p) => {
    count('products', 'fully-mapped');
    mapEntry('products', String(p.id), 'products', String(p.id));
    const pack = p.pack as { amount: number; unit: string } | null;
    return {
      id: String(p.id),
      ingredientId: String(p.ingredientId),
      kitchenId: realKitchen(p.kitchenId),
      supplierId: (p.supplierId as string | null) ?? null,
      brand: str(p.brand),
      pack: pack ? { amount: pack.amount, unit: pack.unit } : null,
      contains: (p.contains ?? []) as C.Product['contains'],
      mayContain: (p.mayContain ?? []) as C.Product['mayContain'],
      labelPhotoId: (p.labelPhotoId as string | null) ?? null,
      checkedOn: (p.checkedOn as string | null) ?? null,
      price: typeof p.price === 'number' ? p.price : null,
      priceDate: (p.priceDate as string | null) ?? null,
      ...timestamps(p),
    };
  });
  const suppliers = rows('suppliers').map((s) => {
    count('suppliers', 'fully-mapped');
    mapEntry('suppliers', String(s.id), 'suppliers', String(s.id));
    return { id: String(s.id), kitchenId: realKitchen(s.kitchenId), name: str(s.name), contact: str(s.contact), cutOff: (s.cutOff as string | null) ?? null, minimumOrder: typeof s.minimumOrder === 'number' ? s.minimumOrder : null, deliveryDays: (s.deliveryDays ?? []) as number[], ...timestamps(s) };
  });

  // ─── Media: every row its own record (§4.5) ───────────────────────────
  const labelPhotos = new Set(rows('products').map((p) => p.labelPhotoId).filter(Boolean) as string[]);
  const sheetPhotos = new Set(rows('sheets').map((s) => s.photoId).filter(Boolean) as string[]);
  const media: ImportedMedia[] = backup.media.map((m) => {
    const inherent = labelPhotos.has(m.id) || sheetPhotos.has(m.id);
    count('media', 'mapped-with-uncertainty');
    mapEntry('media', m.id, 'mediaRecords', m.id);
    return { id: m.id, hash: m.hash, type: m.type, size: m.size, restriction: inherent ? 'workplace' : fromMepMark(m.workplace), inherentlyWorkplace: inherent };
  });
  if (media.length) review.historicalUncertainty.push(`${media.length} photos and recordings are Mep’s stored copies (Mep shrank photos when saving them), not full-resolution originals.`);

  // ─── Components → preparations ────────────────────────────────────────
  const preparations = rows('components').map((c) => {
    count('components', 'fully-mapped');
    mapEntry('components', String(c.id), 'preparations', String(c.id));
    return { id: String(c.id), name: str(c.name), aliases: (c.aliases ?? []) as string[], typeId: (c.typeId as string | null) ?? null, tagIds: (c.tagIds ?? []) as string[], archivedAt: null, ...timestamps(c) };
  });

  // ─── Variations → formulations; versions → revisions ──────────────────
  const variations = rows('variations');
  const variationIds = new Set(variations.map((v) => String(v.id)));
  const sources: MappingResult['records']['sources'] = [];
  const formulations = variations.map((v) => {
    count('variations', 'mapped-with-uncertainty');
    mapEntry('variations', String(v.id), 'formulations', String(v.id));
    const restriction = fromMepMark(v.workplace as boolean | null);
    const sourceRefs: C.SourceRef[] = [];
    const detail = str(v.sourceDetail);
    if (detail) {
      const sourceId = importedId('source', String(v.id));
      // Identity and workplace status of a Mep source text are uncertain: never looser than unknown (§6).
      sources.push({ id: sourceId, kind: 'unknown', title: detail, restriction: strictest(restriction, 'unknown'), note: 'Recorded in Mep as the recipe’s source.', ...timestamps(v) });
      sourceRefs.push({ sourceId, locator: null });
    }
    const forked = typeof v.forkedFromId === 'string' && variationIds.has(v.forkedFromId) ? v.forkedFromId : null;
    const suggested = v.suggestedToChef as { on: string; response: string | null } | null;
    if (suggested) {
      legacy.push(legacyRow('variations', String(v.id), 'no-equivalent', false, { suggestedToChef: suggested }, { kind: 'formulation', id: String(v.id) }, restriction));
    }
    if (v.status === 'ready') review.readinessDifferences.push({ formulationId: String(v.id), readiness: 'ready' });
    return {
      id: String(v.id),
      preparationId: String(v.componentId),
      name: '',
      restriction,
      kitchenId: realKitchen(v.kitchenId),
      // D123: "Mine" in Mep establishes the chef's personal practice; nothing else does.
      // Not read from the workplace mark (disclosure), nor from a fork (derivation).
      personalPractice: v.source === 'mine' ? true : null,
      sourceRefs,
      derivedFrom: forked ? { formulationId: forked, revisionId: null, relation: 'copy' as const, note: '' } : null,
      development: null,
      labelIds: [],
      note: str(v.note),
      batchLimit: null,
      adoptedRevisionId: null as string | null,
      archivedAt: null,
      legacy: { sourceCategory: (v.source as C.FormulationLegacy['sourceCategory']) ?? null, readiness: (v.status as C.FormulationLegacy['readiness']) ?? null, attributionText: detail || null },
      ...timestamps(v),
    };
  });
  const formulationById = new Map(formulations.map((f) => [f.id, f]));
  if (variations.some((v) => v.source === 'idea')) review.informational.push('Recipes marked “idea” in Mep keep that as a legacy category; Gus doesn’t record them as experimental.');

  // Duplicate source texts are kept apart, and listed as possible duplicates (§4.2).
  const byTitle = new Map<string, string[]>();
  for (const s of sources) byTitle.set(s.title, [...(byTitle.get(s.title) ?? []), s.id]);
  for (const [title, ids] of byTitle) if (ids.length > 1) review.possibleDuplicateSources.push({ title, sourceIds: ids });

  const linesByVersion = new Map<string, MepRow[]>();
  for (const l of rows('lines')) linesByVersion.set(String(l.versionId), [...(linesByVersion.get(String(l.versionId)) ?? []), l]);
  const stepsByVersion = new Map<string, MepRow[]>();
  for (const s of rows('steps')) stepsByVersion.set(String(s.versionId), [...(stepsByVersion.get(String(s.versionId)) ?? []), s]);
  const versionsByVariation = new Map<string, MepRow[]>();
  for (const v of rows('versions')) versionsByVariation.set(String(v.variationId), [...(versionsByVariation.get(String(v.variationId)) ?? []), v]);

  const revisions: MappingResult['records']['formulationRevisions'] = [];
  const unreachableVersions = rows('versions').filter((v) => !variationIds.has(String(v.variationId)));
  for (const v of unreachableVersions) legacy.push(legacyRow('versions', String(v.id), 'orphan', false, v, null, 'unknown'));

  for (const variation of variations) {
    const formulation = formulationById.get(String(variation.id))!;
    const ordered = ancestryOrder(versionsByVariation.get(String(variation.id)) ?? []);
    // Gus element ids by Mep version: for continuity with the parent.
    const gusLineIds = new Map<string, Map<string, string>>(); // versionId → mep line id → gus line id
    const gusStepIds = new Map<string, Map<string, string>>();
    const baseYield = variation.baseYield as { amount: number; unit: string } | null;
    ordered.forEach((version, index) => {
      count('versions', 'mapped-with-uncertainty');
      const versionId = String(version.id);
      const parentId = typeof version.parentId === 'string' ? version.parentId : null;
      const parentLines = parentId ? (linesByVersion.get(parentId) ?? []) : [];
      const parentSteps = parentId ? (stepsByVersion.get(parentId) ?? []) : [];
      const lines = [...(linesByVersion.get(versionId) ?? [])].sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0));
      const steps = [...(stepsByVersion.get(versionId) ?? [])].sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0));

      // Conservative element identity (§4.1): same target, quantity and prep note, target appearing once in both.
      const lineIds = new Map<string, string>();
      const once = (list: MepRow[], key: string) => list.filter((l) => lineKey(l) === key).length === 1;
      for (const l of lines) {
        const key = lineKey(l);
        const match = parentId && once(lines, key) && once(parentLines, key) ? parentLines.find((p) => lineKey(p) === key && p.quantity === l.quantity && p.unit === l.unit && str(p.prepNote) === str(l.prepNote)) : undefined;
        lineIds.set(String(l.id), match ? (gusLineIds.get(parentId!)?.get(String(match.id)) ?? String(match.id)) : String(l.id));
      }
      gusLineIds.set(versionId, lineIds);
      const stepIds = new Map<string, string>();
      const usedParentSteps = new Set<string>();
      for (const s of steps) {
        const match = parentSteps.find((p) => !usedParentSteps.has(String(p.id)) && normalise(str(p.text)) === normalise(str(s.text)));
        if (match) usedParentSteps.add(String(match.id));
        stepIds.set(String(s.id), match ? (gusStepIds.get(parentId!)?.get(String(match.id)) ?? String(match.id)) : String(s.id));
      }
      gusStepIds.set(versionId, stepIds);

      const isAdopted = variation.currentVersionId === versionId;
      const revision: C.FormulationRevision & Stampable = {
        id: versionId,
        aggregateId: formulation.id,
        formulationId: formulation.id,
        number: index + 1,
        parentRevisionId: parentId && ordered.some((o) => o.id === parentId) ? parentId : null,
        changeKind: 'import',
        changeNote: str(version.changeNote),
        adoptedAt: str(version.createdAt),
        adoptedBy: null,
        yield:
          isAdopted && baseYield
            ? { quantity: mepQuantity(baseYield.amount, baseYield.unit), provenance: 'mep-variation-level', note: 'Mep recorded yield for the recipe, not per version.' }
            : null,
        uncertainties: isAdopted && baseYield ? [] : [{ kind: 'unknown-yield', note: isAdopted ? 'No yield was recorded in Mep.' : 'Mep recorded yield for the recipe as a whole, not for this earlier version.' }],
        content: {
          groups: [
            {
              id: importedId('group', versionId),
              name: null,
              lines: lines.map((l) => {
                const gusId = lineIds.get(String(l.id))!;
                mapEntry('lines', String(l.id), 'formulationRevisions', versionId, { revisionId: versionId, elementId: gusId });
                count('lines', 'mapped-with-uncertainty');
                const target: C.LineTarget = l.ingredientId
                  ? { kind: 'ingredient', ingredientId: String(l.ingredientId), productId: (l.productId as string | null) ?? null }
                  : l.componentId
                    ? { kind: 'preparation', preparationId: String(l.componentId), formulationId: null }
                    : { kind: 'unresolved', text: '' };
                return { id: gusId, derivedFromLineId: null, target, quantity: mepQuantity(l.quantity, l.unit), scaling: null, state: str(l.prepNote), basis: null, sourceRefs: [], uncertainties: [] };
              }),
            },
          ],
          steps: steps.map((s) => {
            const gusId = stepIds.get(String(s.id))!;
            mapEntry('steps', String(s.id), 'formulationRevisions', versionId, { revisionId: versionId, elementId: gusId });
            count('steps', 'fully-mapped');
            return { id: gusId, text: str(s.text), parts: stepParts(s.parts), confirmed: Boolean(s.confirmed), sourceRefs: [], uncertainties: [] };
          }),
          doneWhen: [],
          storageAndUse: [],
        },
        createdAt: str(version.createdAt) || undefined,
        updatedAt: str(version.updatedAt) || str(version.createdAt) || undefined,
      };
      revisions.push(revision);
      mapEntry('versions', versionId, 'formulationRevisions', versionId);
    });
    // Adoption is never invented (D100, D-2 and D-3). Mep's current saved version becomes the
    // adopted revision for continuity: its changeKind 'import' and adoptedBy null tell it apart
    // from an adoption made in Gus. A recipe with no versions gets no revision at all, and one
    // whose current version wasn't recorded gets none adopted: both stay readable and
    // available for development, but can't be in force until a revision is adopted.
    if (ordered.length === 0) {
      review.informational.push(`A recipe had nothing recorded in Mep: it can be read and developed, and isn’t used in a kitchen until a revision is adopted (${formulation.id}).`);
    } else {
      const current = str(variation.currentVersionId);
      if (ordered.some((o) => String(o.id) === current)) formulation.adoptedRevisionId = current;
      else review.historicalUncertainty.push(`A recipe’s current version wasn’t recorded in Mep, so none is adopted: its versions can be read, and it isn’t used in a kitchen until one is adopted (${formulation.id}).`);
    }
  }
  if (rows('versions').length) review.historicalUncertainty.push('Mep recorded yield for each recipe, not each version: only the adopted revision carries it, marked as such.');

  // ─── Dishes and dish lines ────────────────────────────────────────────
  const dishes = rows('dishes').map((d) => {
    count('dishes', 'fully-mapped');
    mapEntry('dishes', String(d.id), 'dishes', String(d.id));
    return { id: String(d.id), name: str(d.name), description: str(d.description), kitchenId: realKitchen(d.kitchenId), restriction: fromMepMark(d.workplace as boolean | null), platingPhotoId: (d.platingPhotoId as string | null) ?? null, platingSpec: str(d.platingSpec), tagIds: (d.tagIds ?? []) as string[], ...timestamps(d) };
  });
  const dishLines = rows('dishComponents').map((l) => {
    count('dishComponents', 'fully-mapped');
    mapEntry('dishComponents', String(l.id), 'dishLines', String(l.id));
    const per = l.quantityPerPortion as { amount: number; unit: string } | null;
    const target: C.DishLine['target'] = l.componentId
      ? { kind: 'preparation', preparationId: String(l.componentId), formulationId: null }
      : { kind: 'ingredient', ingredientId: String(l.ingredientId), productId: (l.productId as string | null) ?? null };
    return { id: String(l.id), aggregateId: String(l.dishId), dishId: String(l.dishId), target, quantityPerPortion: per ? mepQuantity(per.amount, per.unit) : null, state: str(l.prepNote), inPrep: l.componentId ? null : ((l.inPrep as boolean | null) ?? null), order: Number(l.order ?? 0), ...timestamps(l) };
  });

  // ─── Formulation suggestions (§4.2, §9): wherever Gus can't resolve but Mep picked one ─────
  // Mep's getVariationInUse always picked something, falling back to the oldest recipe even
  // from another kitchen. Gus never assumes that (D100); Mep's pick is offered as a suggestion.
  const suggestions: MappingResult['records']['formulationChoiceSuggestions'] = [];
  const inForceData = { formulations, choices: [], suggestions: [] };
  for (const preparation of preparations) {
    const own = variations.filter((v) => v.componentId === preparation.id).sort((a, b) => str(a.createdAt).localeCompare(str(b.createdAt)));
    if (own.length === 0) continue;
    for (const kitchen of kitchens) {
      if (resolveInForce(preparation.id, [kitchen.id], inForceData).status !== 'unresolved') continue;
      // What Mep's getVariationInUse would have picked: house recipe in this kitchen, else the chef's own, else the oldest.
      const mepPick = own.find((v) => v.source === 'house' && v.kitchenId === kitchen.id) ?? own.find((v) => v.source === 'mine') ?? own[0]!;
      // Only offered if it can be chosen: Mep's pick with no adopted revision can't be used yet.
      if (!isOperational(formulations.find((f) => f.id === String(mepPick.id))!)) continue;
      const id = importedId('suggestion', `${preparation.id}|${kitchen.id}`);
      suggestions.push({ id, contextId: kitchen.id, preparationId: preparation.id, formulationId: String(mepPick.id), origin: 'mep-import' });
      review.choicesToReview.push({ preparationId: preparation.id, kitchenId: kitchen.id, suggestionId: String(mepPick.id) });
    }
  }

  // ─── Settings (§4.7) ──────────────────────────────────────────────────
  let place: string | null = null;
  for (const s of rows('settings')) {
    const key = String(s.key);
    if (key === 'place') {
      // Mep stored { kitchenId } (and, earlier, the bare id).
      const value = s.value as { kitchenId?: unknown } | string | null;
      place = realKitchen(typeof value === 'object' && value !== null ? value.kitchenId : value);
      count('settings', 'fully-mapped');
    } else if (OMITTED_SETTINGS.includes(key)) {
      count('settings', 'omitted');
    } else if (key === 'workplace.review' || key === 'workplace.unconfirmed') {
      for (const id of Array.isArray(s.value) ? (s.value as string[]) : []) review.restrictionFlags.push({ formulationId: id, flag: key === 'workplace.review' ? 'Check whether this is workplace material (copied from a workplace recipe)' : 'Workplace status wasn’t confirmed in Mep' });
      legacy.push(legacyRow('settings', key, 'superseded-setting', true, s, null, 'workplace'));
      count('settings', 'temporary-legacy');
    } else if (key === 'tidy.kept') {
      legacy.push(legacyRow('settings', key, 'superseded-setting', false, s, null, 'unknown'));
      count('settings', 'legacy');
    } else {
      // scale.<id>, portions.<id>, backup and anything else: kept until their features exist.
      legacy.push(legacyRow('settings', key, key.startsWith('scale.') || key.startsWith('portions.') || key === 'backup' ? 'superseded-setting' : 'unmapped-field', true, s, null, 'unknown'));
      count('settings', 'temporary-legacy');
    }
  }
  if (rows('settings').some((s) => OMITTED_SETTINGS.includes(String(s.key)))) review.informational.push(`Mep interface settings left out on purpose: ${OMITTED_SETTINGS.join(', ')}.`);

  // ─── Everything else: temporary legacy until its slice ────────────────
  for (const [table, list] of Object.entries(t)) {
    if ((MAPPED_IN_S1 as readonly string[]).includes(table) || table === 'settings') continue;
    for (const row of list) {
      const mark = 'workplace' in row ? fromMepMark(row.workplace as boolean | null) : table.startsWith('menu') || table === 'sheets' || table === 'sheetItems' || table === 'techniqueKitchenNotes' ? 'workplace' : 'unknown';
      const orphan = table === 'menuSectionAssignments' && row.dishLineId === null;
      legacy.push(legacyRow(table, String(row.id), orphan ? 'orphan' : 'no-equivalent', !orphan, row, orphan ? { kind: 'menuDish', id: String(row.menuDishId) } : null, mark));
      count(table, orphan ? 'legacy' : 'temporary-legacy');
    }
  }
  for (const [table, list] of Object.entries(backup.unexpectedTables)) {
    for (const row of list) {
      legacy.push(legacyRow(table, typeof row.id === 'string' ? row.id : null, 'unexpected-table', false, row, null, 'unknown'));
      count(table, 'legacy');
    }
  }
  review.informational.push(...backup.transformations);

  return {
    records: { kitchens, listValues, preparations, formulations, formulationRevisions: revisions, formulationChoiceSuggestions: suggestions, ingredients, products, suppliers, dishes, dishLines, sources },
    media,
    legacy,
    importMap,
    accounting,
    place,
    review,
  };

  function legacyRow(sourceTable: string, sourceId: string | null, reason: LegacyRow['reason'], temporary: boolean, data: unknown, related: LegacyRow['related'], restriction: Restriction): LegacyRow {
    // A legacy record is never looser than the row it came from (§6): unknown at the least, unless known personal.
    return { id: importedId(`legacy:${sourceTable}:${reason}`, sourceId ?? JSON.stringify(data).slice(0, 200)), sourceTable, sourceId, reason, temporary, data, related, restriction, state: 'unreviewed', resolution: '' };
  }
}


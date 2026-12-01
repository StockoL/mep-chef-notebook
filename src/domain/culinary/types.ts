/**
 * The culinary building blocks (GUS_ARCHITECTURE §3–§6; D98, D99, D101, D113).
 * Pure shapes: the data layer stores them with change metadata (D121).
 *
 *   Preparation        an enduring culinary entity ("Romesco")
 *   Formulation        one specification of how it's made, with six independent dimensions
 *   FormulationRevision an immutable adopted specification; its content is embedded
 *   Dish / DishLine    what's served, and what it's made of
 *   Ingredient, Product, Supplier   knowledge records; products and suppliers are always workplace
 * A recipe is how a revision reads; it's never stored separately.
 */

import type { AllergenCode } from '../allergens/allergens';
import type { Basis, LineScaling, Quantity, UncertaintyKind } from '../quantity/types';
import type { Restriction } from '../restriction/restriction';

export type Id = string;

export interface Kitchen {
  id: Id;
  name: string;
  archived: boolean;
}

/** An editable list value (DECISION 16): preparation types, formulation labels, tags. */
export interface ListValue {
  id: Id;
  list: string;
  kitchenId: Id | null;
  value: string;
  order: number;
  hidden: boolean;
}

export interface Preparation {
  id: Id;
  name: string;
  aliases: string[];
  typeId: Id | null;
  tagIds: Id[];
  archivedAt: string | null;
}

/** Where a formulation came from (§6.3). Empty means "not recorded". */
export interface SourceRef {
  sourceId: Id;
  locator: string | null;
}

export interface Derivation {
  formulationId: Id;
  /** The revision it was derived from; null when that isn't known (Mep forks). */
  revisionId: Id | null;
  relation: 'copy' | 'adaptation';
  note: string;
}

/** What Gus keeps from Mep that has no Gus meaning, shown as "Recorded in Mep as: …". */
export interface FormulationLegacy {
  sourceCategory: 'house' | 'mine' | 'book' | 'idea' | null;
  readiness: 'draft' | 'ready' | null;
  attributionText: string | null;
}

export interface Formulation {
  id: Id;
  preparationId: Id;
  name: string;
  /** Disclosure restriction (§7.4, D112). Never inferred from kitchen, source, labels or personal practice. */
  restriction: Restriction;
  /** Kitchen association and historical context. Not a disclosure rule; independent of personal practice. */
  kitchenId: Id | null;
  /**
   * Part of the chef's personal culinary practice (D123): true = established as theirs,
   * false = deliberately established as not, null = not recorded (never a "no").
   * Used only by D100's personal tier. Not ownership, not a disclosure permission, not
   * a rights statement; never derived from restriction or derivation. Editable metadata:
   * changing it makes no revision.
   */
  personalPractice: boolean | null;
  sourceRefs: SourceRef[];
  derivedFrom: Derivation | null;
  /** Recorded by the chef; null is legitimate (not recorded). */
  development: 'established' | 'experimental' | null;
  labelIds: Id[];
  note: string;
  batchLimit: { amount: number; unit: string } | null;
  adoptedRevisionId: Id | null;
  archivedAt: string | null;
  legacy: FormulationLegacy | null;
}

export type LineTarget =
  | { kind: 'ingredient'; ingredientId: Id; productId: Id | null }
  /** Live (formulationId null: through the formulation in force) or pinned to a formulation. */
  | { kind: 'preparation'; preparationId: Id; formulationId: Id | null }
  /** Text that names nothing known yet; never auto-creates an ingredient. */
  | { kind: 'unresolved'; text: string };

export interface Uncertainty {
  kind: UncertaintyKind;
  note: string;
}

export interface IngredientLine {
  /** Stable across revisions where identity continues (§4.6). */
  id: Id;
  derivedFromLineId: Id | null;
  target: LineTarget;
  quantity: Quantity;
  scaling: LineScaling;
  state: string;
  basis: Basis;
  sourceRefs: SourceRef[];
  uncertainties: Uncertainty[];
}

export interface IngredientGroup {
  id: Id;
  /** Null: a single unnamed group reads as a plain list. */
  name: string | null;
  lines: IngredientLine[];
}

/** The step reader's readings (src/domain/parsing), with preparation references. */
export interface StepPart {
  text: string;
  [reading: string]: unknown;
}

export interface MethodStep {
  id: Id;
  text: string;
  parts: StepPart[];
  confirmed: boolean;
  sourceRefs: SourceRef[];
  uncertainties: Uncertainty[];
}

export interface Guidance {
  id: Id;
  text: string;
}

export interface FormulationContent {
  groups: IngredientGroup[];
  steps: MethodStep[];
  doneWhen: Guidance[];
  storageAndUse: Guidance[];
}

/** Where a yield figure came from. */
export interface RevisionYield {
  quantity: Quantity;
  provenance: 'chef' | 'mep-variation-level';
  note: string;
}

export interface FormulationRevision {
  id: Id;
  formulationId: Id;
  number: number;
  parentRevisionId: Id | null;
  changeKind: 'initial' | 'correction' | 'revision' | 'restore' | 'import';
  changeNote: string;
  adoptedAt: string;
  adoptedBy: string | null;
  yield: RevisionYield | null;
  /** Uncertainties about the revision as a whole ("unknown-yield"). */
  uncertainties: Uncertainty[];
  content: FormulationContent;
}

/** An explicit choice of the formulation in force (D100). */
export interface FormulationChoice {
  id: Id;
  contextKind: 'kitchen';
  contextId: Id;
  preparationId: Id;
  formulationId: Id;
  chosenAt: string;
}

/** A suggestion only; never treated as a choice (directive §10, §36). */
export interface FormulationChoiceSuggestion {
  id: Id;
  contextId: Id;
  preparationId: Id;
  formulationId: Id;
  origin: 'mep-import';
}

export interface Ingredient {
  id: Id;
  name: string;
  aliases: string[];
  kind: 'basic' | 'bought-in';
  /** Null: not recorded (DECISION 70); [] = none of the 14. */
  allergens: AllergenCode[] | null;
  density: number | null;
  unitWeights: Partial<Record<string, number>>;
  yieldLossPercent: number | null;
}

export interface Product {
  id: Id;
  ingredientId: Id;
  /** Null for Mep's "No kitchen". */
  kitchenId: Id | null;
  supplierId: Id | null;
  brand: string;
  pack: { amount: number; unit: string } | null;
  contains: AllergenCode[];
  mayContain: AllergenCode[];
  labelPhotoId: Id | null;
  checkedOn: string | null;
  /** Pence, including VAT where Mep recorded it so. */
  price: number | null;
  priceDate: string | null;
}

export interface Supplier {
  id: Id;
  kitchenId: Id | null;
  name: string;
  contact: string;
  cutOff: string | null;
  minimumOrder: number | null;
  deliveryDays: number[];
}

export interface Dish {
  id: Id;
  name: string;
  description: string;
  kitchenId: Id | null;
  restriction: Restriction;
  platingPhotoId: Id | null;
  platingSpec: string;
  tagIds: Id[];
}

/** Exactly one ingredient or preparation (live or pinned); Mep's five rules carry over. */
export interface DishLine {
  id: Id;
  dishId: Id;
  target: Exclude<LineTarget, { kind: 'unresolved' }>;
  quantityPerPortion: Quantity | null;
  state: string;
  /** Ingredient lines only: prepped ahead (true) or added to order (false); null for preparations. */
  inPrep: boolean | null;
  order: number;
}

/** An empty revision content: incomplete knowledge is legitimate (D101). */
export function emptyContent(groupId: Id): FormulationContent {
  return { groups: [{ id: groupId, name: null, lines: [] }], steps: [], doneWhen: [], storageAndUse: [] };
}

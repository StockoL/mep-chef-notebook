/**
 * Quantities (GUS_ARCHITECTURE §5, D102). What the chef wrote is kept apart
 * from what Gus can calculate with it:
 * - `text` is the quantity as written ("1,5kg", "a pinch", "to taste");
 * - `value` is the interpretation, which may be exact, a range, approximate,
 *   relative to another line, qualitative, or unknown. Unknown is never zero.
 * Pure types: no database, no DOM.
 */

/** A fixed unit from `units.ts` (g, kg, ml, l, tsp, pinch, tin…) or a count of something else ("lemon"). */
export type UnitRef = string;

/** What a phrase like "to taste" asks for. `other` keeps an expression Gus can't represent reliably. */
export type QualitativeKind = 'to-taste' | 'as-required' | 'to-cover' | 'to-finish' | 'for-dusting' | 'other';

export type QuantityValue =
  | { kind: 'exact'; amount: number; unit: UnitRef }
  | { kind: 'range'; min: number; max: number; unit: UnitRef; approximate: boolean }
  | { kind: 'approximate'; amount: number; unit: UnitRef }
  /**
   * "the same weight as the egg whites". `toLineId` is null until the line is
   * resolved against the other lines of the same formulation (S1); an
   * unresolved reference is shown as such and never guessed.
   */
  | { kind: 'relative'; toLineId: string | null; factor: number; dimension: 'weight' | 'volume' | 'amount' }
  | { kind: 'qualitative'; expression: QualitativeKind }
  | { kind: 'unknown' };

/**
 * What the number means physically. "2 pinches" is an exact count without an
 * exact mass. Null for values with no number (qualitative, unknown, relative).
 */
export type Measurement = 'measured' | 'counted' | 'rough';

export interface Quantity {
  /** As written; '' when nothing was written. */
  text: string;
  /** 'derived' when Gus composed the text (from Mep's numbers, for example). */
  textOrigin: 'chef' | 'derived';
  value: QuantityValue;
  measurement: Measurement | null;
  /** "2 × 400g tins": the recipe amount is 2 tins; each holds 400 g. */
  container: { size: { amount: number; unit: UnitRef } } | null;
  /** Text kept after the computable part: "or to taste". */
  remainder: string;
}

/** Which state of the ingredient the quantity measures (§4.3, §5.3). Null = not recorded. */
export type Basis = 'as-listed' | 'before-preparation' | 'after-preparation' | null;

/** Kinds of uncertainty a line can carry (§5.4). No confidence scores. */
export type UncertaintyKind =
  | 'missing-quantity'
  | 'ambiguous-unit'
  | 'ambiguous-basis'
  | 'unclear-handwriting'
  | 'inferred-ingredient'
  | 'unconfirmed-instruction'
  | 'unknown-yield'
  | 'unknown-storage'
  | 'conflicting-evidence';

/** Per-line scaling exception (§5.6). Null = no classification needed: proportional where calculable. */
export type LineScaling = null | 'proportional' | 'fixed' | 'adjust' | 'not-scalable';

/** One ingredient line as read from text. Matching names to ingredients happens in the data layer. */
export interface LineReading {
  /** The ingredient or preparation as named; '' for a fragment like "3–4 tbsp, or to taste". */
  name: string;
  /** What is done to it, or a size: "roasted and peeled", "large", "brunoise". */
  state: string | null;
  /**
   * Qualifying text kept as written and deliberately not classified (D132):
   * "unsalted", "or vegetable stock", "plus extra to serve". Absent when there's none.
   */
  qualifier?: string;
  basis: Basis;
  quantity: Quantity;
  /** For a relative quantity: the name of the line it refers to, until resolved. */
  reference: string | null;
  uncertainties: UncertaintyKind[];
}

/**
 * What costing can use from a line (GUS_ARCHITECTURE §5.1, §5.3): the amount
 * to price, or the reason it can't be priced. Incomplete calculations are
 * listed, never guessed; a recipe quantity never silently becomes a
 * purchasing quantity. Prices themselves are applied in the costing module
 * (S7, from Mep's `core/costing`). Pure.
 */

import { ROUGH_TSP } from '../scaling/scaling';
import type { Unit } from '../units/units';
import type { LineReading, UnitRef } from './types';

export type CostingMissing =
  | 'qualitative'
  | 'not-recorded'
  | 'unresolved-reference'
  | 'basis-not-recorded'
  | 'needs-yield-loss'
  | 'needs-pack-size'
  | 'needs-unit-weight';

export type CostingAmount =
  | {
      kind: 'amount';
      amount: number;
      unit: UnitRef;
      /** Worked out from something recorded (a container size, a pack size, a yield). */
      derived?: true;
      /** A rough measure turned into teaspoons (DECISION 41): an estimate, and labelled so. */
      estimate?: true;
      /** A range priced at its top, so the cost isn't understated. */
      upperBound?: true;
      approximate?: true;
    }
  | { kind: 'missing'; reason: CostingMissing };

/** What's known beyond the line itself. All optional; S0 fixtures use none. */
export interface CostingContext {
  /** The product's recorded pack size, for "butter 1 pack". */
  packSize?: { amount: number; unit: Unit };
  /** The chef's weights for count units, in grams: { lemon: 120, knob: 15 }. */
  unitWeights?: Partial<Record<string, number>>;
  /** Fraction lost in preparation (0–1), for amounts measured after preparation. */
  yieldLoss?: number;
  /** The referenced line's amount, once resolved. */
  reference?: { amount: number; unit: UnitRef };
}

const COUNT_UNITS_PRICED_DIRECTLY = new Set<string>(['each', 'clove', 'sprig', 'bunch', 'slice', 'sheet', 'leaf', 'portion', 'tin']);

export function costingAmount(reading: LineReading, context: CostingContext = {}): CostingAmount {
  const { value, container } = reading.quantity;
  const missing = (reason: CostingMissing): CostingAmount => ({ kind: 'missing', reason });

  if (value.kind === 'qualitative') return missing('qualitative');
  if (value.kind === 'unknown') return missing('not-recorded');
  if (value.kind === 'relative') {
    const ref = context.reference;
    return ref ? { kind: 'amount', amount: ref.amount * value.factor, unit: ref.unit, derived: true } : missing('unresolved-reference');
  }

  // The state the amount measures has to be settled first (§5.3).
  if (reading.uncertainties.includes('ambiguous-basis')) return missing('basis-not-recorded');

  const upper = value.kind === 'range';
  let amount = value.kind === 'range' ? value.max : value.amount;
  const unit = value.unit;
  const flags: { upperBound?: true; approximate?: true } = {};
  if (upper) flags.upperBound = true;
  if (value.kind === 'approximate' || (value.kind === 'range' && value.approximate)) flags.approximate = true;

  if (reading.basis === 'after-preparation') {
    if (context.yieldLoss === undefined || context.yieldLoss >= 1) return missing('needs-yield-loss');
    amount = amount / (1 - context.yieldLoss);
  }

  // "2 × 400g tins": the mass comes from the stated container, and says so.
  if (container) return { kind: 'amount', amount: amount * container.size.amount, unit: container.size.unit, derived: true, ...flags };

  if (unit === 'pack') {
    const pack = context.packSize;
    return pack ? { kind: 'amount', amount: amount * pack.amount, unit: pack.unit, derived: true, ...flags } : missing('needs-pack-size');
  }

  const weight = context.unitWeights?.[unit];
  if (weight) return { kind: 'amount', amount: amount * weight, unit: 'g', derived: true, ...flags };

  const tsp = ROUGH_TSP[unit as Unit];
  if (tsp) return { kind: 'amount', amount: amount * tsp, unit: 'tsp', estimate: true, ...flags };

  const metricOrSpoon = ['g', 'kg', 'ml', 'l', 'pint', 'tsp', 'tbsp'].includes(unit);
  if (metricOrSpoon || COUNT_UNITS_PRICED_DIRECTLY.has(unit)) {
    const result: CostingAmount = { kind: 'amount', amount, unit, ...flags };
    if (reading.basis === 'after-preparation') result.derived = true;
    return result;
  }
  // A knob, a handful, or a count of something else ("½ lemon" of lemon juice).
  return missing('needs-unit-weight');
}

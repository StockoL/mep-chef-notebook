/**
 * Quantities back to words (GUS_ARCHITECTURE §5.6: calculation, display
 * rounding and culinary interpretation are three separate functions).
 * - `composeLine`: canonical text for a reading; reading it again gives the
 *   same interpretation (the round trip the fixtures check).
 * - `displayQuantity`: the quantity as stored, for reading.
 * - `scaleLine`: the working quantity at a factor, rounded for the kitchen.
 *   Working quantities are a derived view: nothing here changes a reading.
 * Pure.
 */

import { roundForKitchen } from '../scaling/rounding';
import { UNITS, type Unit } from '../units/units';
import { isFixedUnit, QUALITATIVE_TEXT } from './read';
import type { LineReading, LineScaling, QuantityValue, UnitRef } from './types';

const METRIC = new Set<string>(['g', 'kg', 'ml', 'l']);
const FRACTIONS: [number, string][] = [
  [0.25, '¼'],
  [0.5, '½'],
  [0.75, '¾'],
];

/** The number part: metric stays decimal; spoons and counts use ¼ ½ ¾. */
export function numberText(amount: number, unit: UnitRef): string {
  if (METRIC.has(unit)) return String(Math.round(amount * 1000) / 1000);
  const whole = Math.floor(amount);
  const fraction = FRACTIONS.find(([value]) => Math.abs(amount - whole - value) < 0.01)?.[1];
  return fraction ? `${whole || ''}${fraction}` : String(Math.round(amount * 100) / 100);
}

/** The unit after a number: "g" against it, "each" not at all, words with a space and a plural. */
export function unitText(amount: number, unit: UnitRef): string {
  if (METRIC.has(unit)) return unit;
  if (unit === 'each') return '';
  const plural = amount > 1 ? (isFixedUnit(unit) ? UNITS[unit].plural : pluralOf(unit)) : unit;
  return ` ${plural}`;
}

function amountText(amount: number, unit: UnitRef): string {
  return `${numberText(amount, unit)}${unitText(amount, unit)}`;
}

function pluralOf(word: string): string {
  if (/(s|sh|ch|x)$/.test(word)) return `${word}es`;
  if (/[^aeiou]y$/.test(word)) return `${word.slice(0, -1)}ies`;
  return `${word}s`;
}

/** "2 × 400g tins". */
function containerText(count: number, unit: UnitRef, size: { amount: number; unit: UnitRef }): string {
  return `${numberText(count, unit)} × ${amountText(size.amount, size.unit)}${unitText(count === 1 ? 1 : 2, unit)}`;
}

/** The value in words, as Gus writes it: "approx 100–150ml", "2–3 cloves", "to taste". */
function valueText(reading: LineReading, value: QuantityValue): string {
  switch (value.kind) {
    case 'exact':
      return reading.quantity.container ? containerText(value.amount, value.unit, reading.quantity.container.size) : amountText(value.amount, value.unit);
    case 'approximate':
      return `approx ${amountText(value.amount, value.unit)}`;
    case 'range': {
      const text = `${numberText(value.min, value.unit)}–${numberText(value.max, value.unit)}${unitText(value.max, value.unit)}`;
      return value.approximate ? `approx ${text}` : text;
    }
    case 'qualitative':
      return value.expression === 'other' ? reading.quantity.text : QUALITATIVE_TEXT[value.expression];
    case 'relative': {
      const how = value.factor === 1 ? 'same' : value.factor === 0.5 ? 'half the' : value.factor === 2 ? 'twice the' : `${value.factor} ×`;
      return `${how} ${value.dimension} ${value.factor === 1 ? 'as' : 'of'} the ${reading.reference ?? 'other line'}`;
    }
    case 'unknown':
      return '';
  }
}

function withRemainder(text: string, remainder: string): string {
  return remainder ? `${text}, ${remainder}` : text;
}

/** Canonical text for a line; `readLine` reads it back to the same interpretation. */
export function composeLine(reading: LineReading): string {
  const { value } = reading.quantity;
  const name = reading.name;
  if (value.kind === 'qualitative' || value.kind === 'relative') return [name, reading.qualifier, valueText(reading, value)].filter(Boolean).join(', ');
  const before = reading.basis === 'after-preparation' && reading.state ? `${reading.state} ` : '';
  const after = reading.basis !== 'after-preparation' && reading.state ? ` (${reading.state})` : '';
  const amount = valueText(reading, value);
  const body = [`${before}${name}`.trim(), amount].filter(Boolean).join(' ');
  // D132: unclassified qualifying text, as written, after a comma; reading it back keeps it unclassified.
  const qualifier = reading.qualifier ? `, ${reading.qualifier}` : '';
  return withRemainder(`${body}${qualifier}${after}`, reading.quantity.remainder);
}

/** The quantity as stored, for reading: "1½ tbsp", "approx 100ml", "to taste", "not recorded". */
export function displayQuantity(reading: LineReading): string {
  const { value } = reading.quantity;
  if (value.kind === 'unknown') return withRemainder('not recorded', reading.quantity.remainder);
  return withRemainder(valueText(reading, value), reading.quantity.remainder);
}

// ─── Working quantities ───────────────────────────────────────────────────

/** Why a working quantity isn't simply the proportional amount. */
export type ScaleNote = 'fixed' | 'adjust' | 'not-scalable' | 'qualitative' | 'unknown' | 'follows-reference';

export interface ScaledLine {
  value: QuantityValue;
  display: string;
  note: ScaleNote | null;
}

/** Rounds to what can be measured (DECISION 42), for units Mep's rounding doesn't know: counts. */
function roundAmount(amount: number, unit: UnitRef): { amount: number; unit: UnitRef } {
  if (isFixedUnit(unit)) return roundForKitchen(amount, unit as Unit);
  const step = 0.5;
  if (amount >= 3) return { amount: Math.round(amount), unit };
  return { amount: Math.max(step, Math.round(amount / step) * step), unit };
}

/**
 * The working quantity at `factor`. Exact, range and approximate amounts scale
 * proportionally; qualitative and unknown pass through; per-line exceptions
 * (`fixed`, `adjust`, `not-scalable`) are applied and named. Never written back.
 */
export function scaleLine(reading: LineReading, factor: number, scaling: LineScaling = null): ScaledLine {
  const { value } = reading.quantity;
  const same = (note: ScaleNote | null): ScaledLine => ({ value, display: displayQuantity(reading), note });

  if (value.kind === 'qualitative') return same('qualitative');
  if (value.kind === 'unknown') return same('unknown');
  // A reference follows its line; it's resolved and scaled with the formulation (S1).
  if (value.kind === 'relative') return same('follows-reference');
  if (scaling === 'fixed') return same('fixed');
  if (scaling === 'not-scalable') return same('not-scalable');
  const note: ScaleNote | null = scaling === 'adjust' ? 'adjust' : null;
  if (factor === 1) return same(note);

  let scaled: QuantityValue;
  let display: string;
  if (value.kind === 'range') {
    const min = roundAmount(value.min * factor, value.unit);
    const max = roundAmount(value.max * factor, value.unit);
    // Both ends in the unit the larger end rounds to (300 ml, not 0.3 l and 200 ml).
    const unit = max.unit;
    const minAmount = min.unit === unit ? min.amount : (unit === 'kg' || unit === 'l') && (min.unit === 'g' || min.unit === 'ml') ? min.amount / 1000 : min.amount;
    scaled = { kind: 'range', min: minAmount, max: max.amount, unit, approximate: value.approximate };
    display = valueText(reading, scaled);
  } else {
    const rounded = roundAmount(value.amount * factor, value.unit);
    scaled = { ...value, amount: rounded.amount, unit: rounded.unit };
    display = valueText(reading, scaled);
    const container = reading.quantity.container;
    if (container && value.kind === 'exact') {
      // The recipe amount stays in tins; the mass is derived from the stated container and labelled.
      const total = roundAmount(rounded.amount * container.size.amount, container.size.unit);
      display = `${display} (${amountText(total.amount, total.unit)})`;
    }
  }
  return { value: scaled, display: withRemainder(display, reading.quantity.remainder), note };
}

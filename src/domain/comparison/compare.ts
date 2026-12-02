/**
 * Comparing two formulations, two revisions, or a draft with its base
 * (GUS_ARCHITECTURE §4.7, GUS §27). Pure arithmetic and alignment: no verdict,
 * no ranking, no culinary interpretation. Presentation lives in the UI.
 *
 * 1. Normalise each side to a basis the chef chooses:
 *    - as written (no normalisation);
 *    - a target yield (each side scaled to make the same amount);
 *    - an ingredient anchor (side B scaled so the anchor line equals side A's).
 *    A side that can't be normalised says why; nothing is guessed.
 * 2. Align lines: the same element id (revisions of one formulation), then the
 *    same target, then derivation (`derivedFromLineId`), then the name.
 * 3. Classify each pair:
 *    - quantitative: both amounts calculable in one kind of measure;
 *    - not-equivalent: a different state or basis ("whole" against "clarified",
 *      raw against roasted), so equal numbers wouldn't mean equal things;
 *    - not-comparable: qualitative, unknown, relative, or measured differently;
 *    - only-a / only-b: on one side only.
 * Units convert within mass, volume or count only; across mass and volume only
 * with the ingredient's recorded density, and then the pair says so.
 */

import { namesMatch } from '../ingredients/names';
import { numberText, unitText } from '../quantity/format';
import { convertAmount, type Weights } from '../scaling/scaling';
import { isUnit, UNITS } from '../units/units';
import type { FormulationContent, Id, IngredientLine, LineTarget, MethodStep, RevisionYield } from '../culinary/types';

export interface ComparisonSide {
  label: string;
  content: FormulationContent;
  yield: RevisionYield | null;
}

export type ComparisonBasis =
  | { kind: 'as-written' }
  | { kind: 'yield'; amount: number; unit: string }
  /** The anchor line on side A; it's matched to side B by alignment. */
  | { kind: 'anchor'; lineIdA: Id };

export type BasisProblem = 'yield-not-recorded' | 'yield-different-measure' | 'anchor-not-found' | 'anchor-only-one-side' | 'anchor-not-calculable';

export type PairClass = 'quantitative' | 'not-equivalent' | 'not-comparable' | 'only-a' | 'only-b';
/** Not equivalent: equivalence isn't established (D132), not that the two are incompatible. */
export type NotEquivalentReason = 'state' | 'basis' | 'qualifier';
export type NotComparableReason = 'qualitative' | 'unknown' | 'relative' | 'different-measure' | 'not-normalised' | 'not-scalable';
export type AlignedBy = 'same-element' | 'target' | 'derivation' | 'name' | null;

export interface NormalisedAmount {
  /** Kept in the unit the A side used, when they share a measure. */
  min: number;
  max: number;
  unit: string;
  approximate: boolean;
  /** Fixed lines (`scaling: fixed`) aren't normalised. */
  fixed: boolean;
}

export interface ComparedLine {
  a: IngredientLine | null;
  b: IngredientLine | null;
  alignedBy: AlignedBy;
  class: PairClass;
  notEquivalent: NotEquivalentReason[];
  notComparable: NotComparableReason | null;
  amountA: NormalisedAmount | null;
  amountB: NormalisedAmount | null;
  /** B − A in A's unit, for single amounts on both sides; null otherwise. */
  difference: number | null;
  /** B ÷ A; null when A is zero or not single. */
  ratio: number | null;
  /** A conversion across mass and volume used a recorded density. */
  converted: boolean;
}

export interface ComparedStep {
  a: MethodStep | null;
  b: MethodStep | null;
  /** Only for steps sharing an element id: whether the text is the same. */
  same: boolean | null;
}

export interface Comparison {
  basis: ComparisonBasis;
  factorA: number | null;
  factorB: number | null;
  problem: BasisProblem | null;
  lines: ComparedLine[];
  steps: ComparedStep[];
}

export interface CompareOptions {
  /** Names for targets (ingredient and preparation ids), for name alignment. */
  nameOf: (target: LineTarget) => string;
  /** Recorded weights for an ingredient, for crossing mass and volume. */
  weightsOf?: (target: LineTarget) => Weights | undefined;
}

const lines = (content: FormulationContent) => content.groups.flatMap((g) => g.lines);

function sameTarget(a: LineTarget, b: LineTarget): boolean {
  if (a.kind === 'ingredient' && b.kind === 'ingredient') return a.ingredientId === b.ingredientId;
  if (a.kind === 'preparation' && b.kind === 'preparation') return a.preparationId === b.preparationId;
  return false;
}

/** Pairs lines in A's order; B's unmatched lines follow. */
export function alignLines(a: readonly IngredientLine[], b: readonly IngredientLine[], nameOf: CompareOptions['nameOf']): { a: IngredientLine | null; b: IngredientLine | null; by: AlignedBy }[] {
  const used = new Set<Id>();
  const pairs: { a: IngredientLine; b: IngredientLine | null; by: AlignedBy }[] = a.map((line) => ({ a: line, b: null, by: null }));
  const passes: [AlignedBy, (x: IngredientLine, y: IngredientLine) => boolean][] = [
    ['same-element', (x, y) => x.id === y.id],
    ['target', (x, y) => sameTarget(x.target, y.target)],
    ['derivation', (x, y) => y.derivedFromLineId === x.id || x.derivedFromLineId === y.id || (x.derivedFromLineId !== null && x.derivedFromLineId === y.derivedFromLineId)],
    ['name', (x, y) => namesMatch(nameOf(x.target), nameOf(y.target))],
  ];
  for (const [by, matches] of passes) {
    for (const pair of pairs) {
      if (pair.b) continue;
      const found = b.find((y) => !used.has(y.id) && matches(pair.a, y));
      if (found) {
        pair.b = found;
        pair.by = by;
        used.add(found.id);
      }
    }
  }
  return [...pairs, ...b.filter((y) => !used.has(y.id)).map((y) => ({ a: null, b: y, by: null as AlignedBy }))];
}

/** A line's amount as a min–max in its own unit, or why it has none. */
function amountOf(line: IngredientLine): { min: number; max: number; unit: string; approximate: boolean } | NotComparableReason {
  const v = line.quantity.value;
  switch (v.kind) {
    case 'exact':
      return { min: v.amount, max: v.amount, unit: v.unit, approximate: false };
    case 'approximate':
      return { min: v.amount, max: v.amount, unit: v.unit, approximate: true };
    case 'range':
      return { min: v.min, max: v.max, unit: v.unit, approximate: v.approximate };
    case 'qualitative':
      return 'qualitative';
    case 'relative':
      return 'relative';
    default:
      return 'unknown';
  }
}

function single(line: IngredientLine): { amount: number; unit: string } | null {
  const v = line.quantity.value;
  return v.kind === 'exact' || v.kind === 'approximate' ? { amount: v.amount, unit: v.unit } : null;
}

function sameMeasure(a: string, b: string): boolean {
  if (a === b) return true;
  return isUnit(a) && isUnit(b) && UNITS[a].dimension === UNITS[b].dimension;
}

/** The factor that makes `y` produce `target`; null with a reason when it can't. */
function yieldFactorOf(y: RevisionYield | null, target: { amount: number; unit: string }): number | BasisProblem {
  const v = y?.quantity.value;
  if (!v || (v.kind !== 'exact' && v.kind !== 'approximate') || v.amount <= 0) return 'yield-not-recorded';
  const inYieldUnit = sameMeasure(target.unit, v.unit) ? convertAmount(target.amount, target.unit, v.unit) : null;
  return inYieldUnit === null ? 'yield-different-measure' : inYieldUnit / v.amount;
}

/** Works out each side's factor for the basis. */
function factors(a: ComparisonSide, b: ComparisonSide, basis: ComparisonBasis, aligned: ReturnType<typeof alignLines>, options: CompareOptions): { factorA: number | null; factorB: number | null; problem: BasisProblem | null } {
  if (basis.kind === 'as-written') return { factorA: 1, factorB: 1, problem: null };
  if (basis.kind === 'yield') {
    const fa = yieldFactorOf(a.yield, basis);
    const fb = yieldFactorOf(b.yield, basis);
    const problem = typeof fa === 'string' ? fa : typeof fb === 'string' ? fb : null;
    return { factorA: typeof fa === 'number' ? fa : null, factorB: typeof fb === 'number' ? fb : null, problem };
  }
  const pair = aligned.find((p) => p.a?.id === basis.lineIdA);
  if (!pair) return { factorA: 1, factorB: null, problem: 'anchor-not-found' };
  if (!pair.b) return { factorA: 1, factorB: null, problem: 'anchor-only-one-side' };
  const x = single(pair.a!);
  const y = single(pair.b);
  if (!x || !y || y.amount <= 0) return { factorA: 1, factorB: null, problem: 'anchor-not-calculable' };
  const yInX = convertAmount(y.amount, y.unit, x.unit, options.weightsOf?.(pair.a!.target) ?? {});
  if (yInX === null || yInX <= 0) return { factorA: 1, factorB: null, problem: 'anchor-not-calculable' };
  return { factorA: 1, factorB: x.amount / yInX, problem: null };
}

function normalise(line: IngredientLine, factor: number | null): NormalisedAmount | NotComparableReason {
  const amount = amountOf(line);
  if (typeof amount === 'string') return amount;
  if (line.scaling === 'not-scalable' && factor !== 1) return 'not-scalable';
  const fixed = line.scaling === 'fixed';
  if (factor === null && !fixed) return 'not-normalised';
  const f = fixed ? 1 : (factor ?? 1);
  return { min: amount.min * f, max: amount.max * f, unit: amount.unit, approximate: amount.approximate, fixed };
}

const norm = (text: string) => text.trim().toLowerCase().replace(/\s+/g, ' ');

/** Compares two sides on a basis. */
export function compare(a: ComparisonSide, b: ComparisonSide, basis: ComparisonBasis, options: CompareOptions): Comparison {
  const aligned = alignLines(lines(a.content), lines(b.content), options.nameOf);
  const { factorA, factorB, problem } = factors(a, b, basis, aligned, options);

  const compared: ComparedLine[] = aligned.map(({ a: x, b: y, by }) => {
    const base: ComparedLine = { a: x, b: y, alignedBy: by, class: 'only-a', notEquivalent: [], notComparable: null, amountA: null, amountB: null, difference: null, ratio: null, converted: false };
    const na = x ? normalise(x, factorA) : null;
    const nb = y ? normalise(y, factorB) : null;
    base.amountA = na && typeof na !== 'string' ? na : null;
    base.amountB = nb && typeof nb !== 'string' ? nb : null;
    if (!x) return { ...base, class: 'only-b' };
    if (!y) return { ...base, class: 'only-a' };

    // Different state or basis: equal numbers wouldn't mean equal things.
    if (norm(x.state) !== norm(y.state)) base.notEquivalent.push('state');
    if (x.basis && y.basis && x.basis !== y.basis) base.notEquivalent.push('basis');
    if (norm(x.qualifier ?? '') !== norm(y.qualifier ?? '')) base.notEquivalent.push('qualifier');

    const reason = typeof na === 'string' ? na : typeof nb === 'string' ? nb : null;
    if (reason) return { ...base, class: base.notEquivalent.length ? 'not-equivalent' : 'not-comparable', notComparable: reason };

    // Both have amounts: bring B into A's unit.
    const A = na as NormalisedAmount;
    const B = nb as NormalisedAmount;
    const crosses = !sameMeasure(A.unit, B.unit);
    const weights = crosses ? options.weightsOf?.(x.target) : undefined;
    const minB = crosses && !weights ? null : convertAmount(B.min, B.unit, A.unit, weights ?? {});
    const maxB = crosses && !weights ? null : convertAmount(B.max, B.unit, A.unit, weights ?? {});
    if (minB === null || maxB === null) return { ...base, class: base.notEquivalent.length ? 'not-equivalent' : 'not-comparable', notComparable: 'different-measure' };
    base.amountB = { ...B, min: minB, max: maxB, unit: A.unit };
    base.converted = crosses;
    if (A.min === A.max && minB === maxB) {
      base.difference = minB - A.min;
      base.ratio = A.min > 0 ? minB / A.min : null;
    }
    return { ...base, class: base.notEquivalent.length ? 'not-equivalent' : 'quantitative' };
  });

  return { basis, factorA, factorB, problem, lines: compared, steps: alignSteps(a.content.steps, b.content.steps) };
}

/**
 * Steps side by side. Steps sharing an element id (revisions of one
 * formulation) are paired and marked same or changed; otherwise steps pair by
 * position. Procedure is shown, never judged.
 */
export function alignSteps(a: readonly MethodStep[], b: readonly MethodStep[]): ComparedStep[] {
  const shared = a.some((s) => b.some((t) => t.id === s.id));
  if (!shared) {
    const n = Math.max(a.length, b.length);
    return Array.from({ length: n }, (_, i) => ({ a: a[i] ?? null, b: b[i] ?? null, same: null }));
  }
  const out: ComparedStep[] = [];
  const used = new Set<Id>();
  for (const s of a) {
    const t = b.find((x) => x.id === s.id) ?? null;
    if (t) used.add(t.id);
    out.push({ a: s, b: t, same: t ? t.text === s.text : null });
  }
  // B's new steps go after the A step they follow in B.
  b.forEach((t, i) => {
    if (used.has(t.id)) return;
    const before = b.slice(0, i).reverse().find((x) => used.has(x.id));
    const at = before ? out.findIndex((p) => p.b?.id === before.id) + 1 : 0;
    out.splice(at, 0, { a: null, b: t, same: null });
    used.add(t.id);
  });
  return out;
}

/** "250 g", "approx 2–3 cloves": a normalised amount in words. */
export function amountText(n: NormalisedAmount): string {
  const round = (x: number) => Math.round(x * 100) / 100;
  const prefix = n.approximate ? 'approx ' : '';
  if (n.min === n.max) return `${prefix}${numberText(round(n.min), n.unit)}${unitText(n.min, n.unit)}`.trim();
  return `${prefix}${numberText(round(n.min), n.unit)}–${numberText(round(n.max), n.unit)}${unitText(n.max, n.unit)}`.trim();
}

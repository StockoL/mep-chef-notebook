/**
 * Comparison fixtures (S2 acceptance: "comparison fixtures pass"), on the S1
 * difficult cases: revisions of one formulation, alternative formulations,
 * yield and anchor normalisation, state and basis, qualitative lines, different
 * measures, ranges, fixed lines, derived lines, and steps.
 */
import { describe, expect, it } from 'vitest';
import { ingredients, preparations, revisions } from '../culinary/difficultCases';
import type { FormulationContent, FormulationRevision, LineTarget } from '../culinary/types';
import { deriveContent, newLine, addLines, updateLine } from '../formulations/editing';
import { readIngredientLine } from '../formulations/reading';
import { readLine } from '../quantity/read';
import { alignSteps, amountText, compare, type ComparisonSide } from './compare';

const names = new Map<string, string>([...ingredients.map((i) => [i.id, i.name] as const), ...preparations.map((p) => [p.id, p.name] as const)]);
const nameOf = (t: LineTarget) => (t.kind === 'unresolved' ? t.text : (names.get(t.kind === 'ingredient' ? t.ingredientId : t.preparationId) ?? ''));
const side = (id: string, label = id): ComparisonSide => {
  const r = revisions.find((x) => x.id === id) as FormulationRevision;
  return { label, content: r.content, yield: r.yield };
};
const known = { ingredients: ingredients.map((i) => ({ id: i.id, name: i.name, aliases: i.aliases })), preparations: [] };
const options = { nameOf };

describe('comparing revisions of one formulation', () => {
  const result = compare(side('f-romesco-kitchen-r1'), side('f-romesco-kitchen-r2'), { kind: 'as-written' }, options);

  it('aligns lines that are the same element, and the rewritten vinegar line by its target', () => {
    expect(result.lines.filter((l) => l.alignedBy === 'same-element')).toHaveLength(6);
    const vinegar = result.lines.find((l) => l.a?.id === 'l-r-vinegar-1')!;
    expect(vinegar.b?.id).toBe('l-r-vinegar-2');
    expect(vinegar.alignedBy).toBe('target');
  });

  it('shows the established quantitative difference, and nothing else as different', () => {
    const vinegar = result.lines.find((l) => l.a?.id === 'l-r-vinegar-1')!;
    expect(vinegar).toMatchObject({ class: 'quantitative', difference: -10, ratio: 0.75 });
    const differing = result.lines.filter((l) => l.difference !== null && l.difference !== 0);
    expect(differing).toHaveLength(1);
  });

  it('keeps qualitative quantities not comparable, never zero', () => {
    const salt = result.lines.find((l) => l.a?.id === 'l-r-salt')!;
    expect(salt).toMatchObject({ class: 'not-comparable', notComparable: 'qualitative', difference: null });
  });
});

describe('comparing alternative formulations, normalised to a yield', () => {
  it('scales both sides to the target yield before comparing', () => {
    const result = compare(side('f-hollandaise-classic-r1'), side('f-hollandaise-lemon-r1'), { kind: 'yield', amount: 300, unit: 'ml' }, options);
    expect(result.factorA).toBe(1);
    expect(result.factorB).toBeCloseTo(1.2);
    const butter = result.lines.find((l) => l.a?.id === 'l-h-butter')!;
    expect(butter.alignedBy).toBe('target');
    expect(butter.amountB?.min).toBeCloseTo(240);
    expect(butter.difference).toBeCloseTo(-10);
    expect(result.lines.find((l) => l.b?.id === 'l-hl-lemon')!.class).toBe('only-b');
    expect(result.lines.find((l) => l.a?.id === 'l-h-yolk')!.class).toBe('only-a');
  });

  it('converts within one kind of measure (1 l against ml)', () => {
    const result = compare(side('f-romesco-kitchen-r2'), side('f-romesco-bistro-r1'), { kind: 'yield', amount: 1, unit: 'l' }, options);
    expect(result.problem).toBeNull();
    const almonds = result.lines.find((l) => l.a?.id === 'l-r-almond')!;
    expect(almonds).toMatchObject({ class: 'quantitative', difference: 50 });
  });

  it('says why a side can’t be normalised, and never guesses: no yield recorded', () => {
    const result = compare(side('f-pickle-r1'), side('f-romesco-kitchen-r2'), { kind: 'yield', amount: 1, unit: 'l' }, options);
    expect(result.problem).toBe('yield-not-recorded');
    expect(result.factorA).toBeNull();
    expect(result.lines.every((l) => l.class !== 'quantitative')).toBe(true);
  });

  it('a yield in a different measure from the target is a problem, not a conversion', () => {
    const result = compare(side('f-peppers-r1'), side('f-peppers-r1'), { kind: 'yield', amount: 1, unit: 'l' }, options);
    expect(result.problem).toBe('yield-different-measure');
  });
});

describe('comparing by an ingredient anchor', () => {
  it('scales side B so the anchor matches side A', () => {
    const result = compare(side('f-hollandaise-classic-r1'), side('f-hollandaise-lemon-r1'), { kind: 'anchor', lineIdA: 'l-h-butter' }, options);
    expect(result.factorB).toBeCloseTo(1.25);
    expect(result.lines.find((l) => l.a?.id === 'l-h-butter')!.difference).toBeCloseTo(0);
    const lemon = result.lines.find((l) => l.b?.id === 'l-hl-lemon')!.amountB!;
    expect(lemon.min).toBeCloseTo(0.625);
    expect(amountText(lemon)).toBe('0.63'); // "each": a count of the ingredient itself
  });

  it('refuses an anchor on one side only', () => {
    const result = compare(side('f-hollandaise-classic-r1'), side('f-hollandaise-lemon-r1'), { kind: 'anchor', lineIdA: 'l-h-yolk' }, options);
    expect(result.problem).toBe('anchor-only-one-side');
    expect(result.factorB).toBeNull();
  });

  it('refuses an anchor with no calculable amount', () => {
    const result = compare(side('f-romesco-kitchen-r1'), side('f-romesco-kitchen-r2'), { kind: 'anchor', lineIdA: 'l-r-salt' }, options);
    expect(result.problem).toBe('anchor-not-calculable');
  });
});

describe('what isn’t equivalent or comparable', () => {
  it('a different state is not equivalent, even at equal mass (whole against browned butter)', () => {
    const result = compare(side('f-hollandaise-classic-r1'), side('f-hollandaise-brown-r1'), { kind: 'as-written' }, options);
    const butter = result.lines.find((l) => l.a?.id === 'l-h-butter')!;
    expect(butter.class).toBe('not-equivalent');
    expect(butter.notEquivalent).toEqual(['state']);
    expect(butter.difference).toBe(0);
  });

  it('a different basis is not equivalent (before against after preparation)', () => {
    const a: ComparisonSide = { label: 'a', yield: null, content: content([line('l1', '500g red peppers', 'ing-pepper', { basis: 'before-preparation' })]) };
    const b: ComparisonSide = { label: 'b', yield: null, content: content([line('l2', '500g red peppers', 'ing-pepper', { basis: 'after-preparation' })]) };
    expect(compare(a, b, { kind: 'as-written' }, options).lines[0]!.notEquivalent).toEqual(['basis']);
  });

  it('mass against volume is not comparable without a recorded density, and converted (and said so) with one', () => {
    const a: ComparisonSide = { label: 'a', yield: null, content: content([line('l1', 'double cream 200g', 'ing-cream')]) };
    const b: ComparisonSide = { label: 'b', yield: null, content: content([line('l2', 'double cream 200ml', 'ing-cream')]) };
    expect(compare(a, b, { kind: 'as-written' }, options).lines[0]).toMatchObject({ class: 'not-comparable', notComparable: 'different-measure' });
    const withDensity = compare(a, b, { kind: 'as-written' }, { ...options, weightsOf: () => ({ density: 1.01 }) }).lines[0]!;
    expect(withDensity).toMatchObject({ class: 'quantitative', converted: true });
    expect(withDensity.amountB!.min).toBeCloseTo(202);
  });

  it('ranges are compared as ranges, with no single difference', () => {
    const a: ComparisonSide = { label: 'a', yield: null, content: content([line('l1', 'garlic 2–3 cloves', 'ing-garlic')]) };
    const b: ComparisonSide = { label: 'b', yield: null, content: content([line('l2', 'garlic 3 cloves', 'ing-garlic')]) };
    const pair = compare(a, b, { kind: 'as-written' }, options).lines[0]!;
    expect(pair.class).toBe('quantitative');
    expect(pair.amountA).toMatchObject({ min: 2, max: 3 });
    expect(pair.difference).toBeNull();
  });

  it('fixed lines are not normalised (a bay leaf stays one bay leaf)', () => {
    const result = compare(side('f-stock-r1'), side('f-stock-r1'), { kind: 'yield', amount: 6, unit: 'l' }, options);
    const bay = result.lines.find((l) => l.a?.id === 'l-bay')!;
    expect(bay.amountA).toMatchObject({ min: 1, fixed: true });
    expect(result.lines.find((l) => l.a?.id === 'l-water')!.amountA!.min).toBeCloseTo(8);
  });
});

describe('derived formulations and steps', () => {
  it('aligns a derived formulation’s lines with their originals, even when renamed or retargeted', () => {
    const original = side('f-hollandaise-classic-r1');
    let derived = deriveContent(original.content);
    const yolkLine = derived.groups[0]!.lines[1]!;
    derived = updateLine(derived, yolkLine.id, { target: { kind: 'unresolved', text: 'pasteurised yolk' } });
    const result = compare(original, { label: 'mine', content: derived, yield: original.yield }, { kind: 'as-written' }, options);
    expect(result.lines.find((l) => l.a?.id === 'l-h-yolk')!.alignedBy).toBe('derivation');
  });

  it('aligns by name when nothing else links the lines', () => {
    const a: ComparisonSide = { label: 'a', yield: null, content: content([line('l1', 'butter 100g', 'ing-butter')]) };
    const b: ComparisonSide = { label: 'b', yield: null, content: addLines(content([]), 'g', [newLine(readIngredientLine('butters 120g', { ingredients: [], preparations: [] }), () => 'x1')]) };
    expect(compare(a, b, { kind: 'as-written' }, options).lines[0]).toMatchObject({ alignedBy: 'name', difference: 20 });
  });

  it('pairs steps by element when they share ids, and marks what changed', () => {
    const s = (id: string, text: string) => ({ id, text, parts: [], confirmed: false, sourceRefs: [], uncertainties: [] });
    const steps = alignSteps([s('a', 'Roast'), s('b', 'Peel'), s('c', 'Blend')], [s('a', 'Roast'), s('n', 'Rest 10 min'), s('b', 'Peel carefully')]);
    expect(steps.map((p) => [p.a?.id ?? null, p.b?.id ?? null, p.same])).toEqual([
      ['a', 'a', true],
      [null, 'n', null],
      ['b', 'b', false],
      ['c', null, null],
    ]);
  });

  it('pairs steps by position between unrelated formulations', () => {
    const s = (id: string) => ({ id, text: id, parts: [], confirmed: false, sourceRefs: [], uncertainties: [] });
    expect(alignSteps([s('a')], [s('x'), s('y')]).map((p) => [p.a?.id ?? null, p.b?.id ?? null])).toEqual([
      ['a', 'x'],
      [null, 'y'],
    ]);
  });

  it('never ranks: the result has no verdict', () => {
    const result = compare(side('f-hollandaise-classic-r1'), side('f-hollandaise-lemon-r1'), { kind: 'as-written' }, options);
    expect(Object.keys(result).sort()).toEqual(['basis', 'factorA', 'factorB', 'lines', 'problem', 'steps']);
  });
});

function content(lines: ReturnType<typeof line>[]): FormulationContent {
  return { groups: [{ id: 'g', name: null, lines }], steps: [], doneWhen: [], storageAndUse: [] };
}

function line(id: string, text: string, ingredientId: string, extra: Partial<ReturnType<typeof newLine>> = {}) {
  const r = readLine(text);
  return { ...newLine({ target: { kind: 'ingredient', ingredientId, productId: null }, quantity: r.quantity, state: r.state ?? '', basis: r.basis, scaling: null, uncertainties: [] }, () => id), ...extra };
}
void known;

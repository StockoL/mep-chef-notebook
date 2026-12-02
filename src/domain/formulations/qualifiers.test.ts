/**
 * S2.1 regression cases (D131, D132): reading qualifying text conservatively,
 * sizes that never change identity, newline-only paste, wording kept and
 * cleared when stale, and qualifiers that keep calculations honest.
 */
import { describe, expect, it } from 'vitest';
import { readLine } from '../quantity/read';
import { composeLine } from '../quantity/format';
import { formulationAllergens } from '../allergens/recipeAllergens';
import { formulationCost } from '../costing/recipeCost';
import { compare } from '../comparison/compare';
import { formulations, ingredients, KITCHEN, preparations, products, revisions } from '../culinary/difficultCases';
import type { FormulationRevision } from '../culinary/types';
import { culinaryData } from './walk';
import { addLines, newLine, updateLine } from './editing';
import { readIngredientLine, readIngredientList } from './reading';

const read = (text: string) => {
  const r = readLine(text);
  return { name: r.name, state: r.state, qualifier: r.qualifier ?? '', value: r.quantity.value, ambiguous: r.uncertainties.includes('ambiguous-basis') };
};
const grams = (amount: number) => ({ kind: 'exact', amount, unit: 'g' });

describe('reading qualifying text (D132)', () => {
  it.each([
    [' salted butter, cubed and left to soften at room temperature 200g ', { name: 'salted butter', state: 'cubed and left to soften at room temperature', qualifier: '', value: grams(200), ambiguous: true }],
    ['200g salted butter, cubed and left to soften at room temperature', { name: 'salted butter', state: 'cubed and left to soften at room temperature', qualifier: '', value: grams(200), ambiguous: true }],
    ['salted butter 200g, cubed and left to soften at room temperature', { name: 'salted butter', state: 'cubed and left to soften at room temperature', qualifier: '', value: grams(200), ambiguous: true }],
    ['Butter, unsalted', { name: 'Butter', state: null, qualifier: 'unsalted', value: { kind: 'unknown' }, ambiguous: false }],
    ['Butter, unsalted, cubed 200g', { name: 'Butter', state: 'cubed', qualifier: 'unsalted', value: grams(200), ambiguous: true }],
    ['Salt, to taste', { name: 'Salt', state: null, qualifier: '', value: { kind: 'qualitative', expression: 'to-taste' }, ambiguous: false }],
    ['Chicken stock, or vegetable stock', { name: 'Chicken stock', state: null, qualifier: 'or vegetable stock', value: { kind: 'unknown' }, ambiguous: false }],
    ['Cream, plus extra to serve', { name: 'Cream', state: null, qualifier: 'plus extra to serve', value: { kind: 'unknown' }, ambiguous: false }],
    ['Flour, divided', { name: 'Flour', state: null, qualifier: 'divided', value: { kind: 'unknown' }, ambiguous: false }],
    ['Smoked pork belly, in one piece', { name: 'Smoked pork belly', state: null, qualifier: 'in one piece', value: { kind: 'unknown' }, ambiguous: false }],
    ['200 g butter, browned', { name: 'butter', state: 'browned', qualifier: '', value: grams(200), ambiguous: true }],
    // Before the name, only the long-established preparation words count: "browned butter" keeps its name.
    ['200 g browned butter', { name: 'browned butter', state: null, qualifier: '', value: grams(200), ambiguous: false }],
    ['2 large shallots', { name: 'shallots', state: 'large', qualifier: '', value: { kind: 'exact', amount: 2, unit: 'each' }, ambiguous: false }],
    // A count isn't weighed: no before-or-after question (D132).
    ['2 large shallots, finely chopped', { name: 'shallots', state: 'large, finely chopped', qualifier: '', value: { kind: 'exact', amount: 2, unit: 'each' }, ambiguous: false }],
    ['2 onions, halved', { name: 'onions', state: 'halved', qualifier: '', value: { kind: 'exact', amount: 2, unit: 'each' }, ambiguous: false }],
    // A decimal comma is part of the number, not a boundary.
    ['1,5kg potatoes, peeled', { name: 'potatoes', state: 'peeled', qualifier: '', value: { kind: 'exact', amount: 1.5, unit: 'kg' }, ambiguous: true }],
    ['frozen peas 200g', { name: 'frozen peas', state: null, qualifier: '', value: grams(200), ambiguous: false }],
  ])('%s', (text, expected) => {
    expect(read(text)).toEqual(expected);
  });

  it('keeps every word: what was written is recoverable from the interpretation', () => {
    for (const text of ['Butter, unsalted, cubed 200g', 'Chicken stock, or vegetable stock', 'Cream 300ml, plus extra to serve', '2 large shallots, finely chopped']) {
      const first = readLine(text);
      const again = readLine(composeLine(first));
      expect({ name: again.name, state: again.state, qualifier: again.qualifier ?? '', value: again.quantity.value }).toEqual({ name: first.name, state: first.state, qualifier: first.qualifier ?? '', value: first.quantity.value });
    }
  });
});

describe('sizes never change an established identity (D132)', () => {
  const shallot = { id: 'ing-shallot', name: 'Shallot', aliases: [] };
  const largeEggs = { id: 'ing-large-eggs', name: 'Large eggs', aliases: [] };
  const known = { ingredients: [shallot, largeEggs, { id: 'ing-eggs', name: 'Eggs', aliases: [] }], preparations: [] };

  it('matches the ingredient without the size, keeping the size as description', () => {
    expect(readIngredientLine('2 large shallots, finely chopped', known)).toMatchObject({ target: { kind: 'ingredient', ingredientId: 'ing-shallot' }, state: 'large, finely chopped' });
  });

  it('keeps a known ingredient named with its size', () => {
    expect(readIngredientLine('3 large eggs', known)).toMatchObject({ target: { kind: 'ingredient', ingredientId: 'ing-large-eggs' }, state: '' });
  });

  it('leaves an unknown name unresolved, the size kept as description', () => {
    expect(readIngredientLine('2 large banana shallots', { ingredients: [], preparations: [] })).toMatchObject({ target: { kind: 'unresolved', text: 'banana shallots' }, state: 'large' });
  });
});

describe('paste and wording', () => {
  const lines = [
    '500g dried haricot beans, soaked overnight', '2 onions, halved', '1 carrot, peeled', '1 celery stick', '1 head of garlic, halved', '2 bay leaves',
    '4 sprigs thyme', '300g smoked pork belly, in one piece', '4 duck legs, confit', '6 Toulouse sausages', '2 tbsp duck fat', '1 onion, finely diced',
    '4 garlic cloves, crushed', '2 tbsp tomato purée', '400g tin chopped tomatoes', '200ml dry white wine', '1l chicken stock', '1 tsp black peppercorns',
    '2 cloves', '100g fresh breadcrumbs', '20g flat-leaf parsley, chopped', '1 lemon, zested', 'salt, to taste', 'pepper, to taste',
  ];
  const none = { ingredients: [], preparations: [] };

  it('a pasted list is one ingredient per line: 24 lines, 24 entries', () => {
    const read = readIngredientList(`\n${lines.join('\n')}\n\n`, none);
    expect(read).toHaveLength(24);
    expect(read[7]).toMatchObject({ target: { kind: 'unresolved', text: 'smoked pork belly' }, qualifier: 'in one piece', written: '300g smoked pork belly, in one piece' });
  });

  it('keeps the wording as written (outer spaces trimmed), and never invents it', () => {
    expect(readIngredientLine('  50ml dry white wine ', none).written).toBe('50ml dry white wine');
    const imported = revisions[0]!.content.groups[0]!.lines[0]!;
    expect(imported.written ?? null).toBeNull();
  });

  it('clears the wording when a structured edit changes what it says, and keeps it for a link', () => {
    const written = readIngredientLine('200g salted butter, cubed', none);
    const content = addLines({ groups: [{ id: 'g', name: null, lines: [] }], steps: [], doneWhen: [], storageAndUse: [] }, 'g', [newLine(written, () => 'l1')]);
    const linked = updateLine(content, 'l1', { target: { kind: 'ingredient', ingredientId: 'ing-butter', productId: null } }, () => 'x', null);
    expect(linked.groups[0]!.lines[0]!.written).toBe('200g salted butter, cubed');
    const restated = updateLine(linked, 'l1', { state: 'cubed and softened' });
    expect(restated.groups[0]!.lines[0]!.written).toBeNull();
    const retyped = updateLine(linked, 'l1', { ...readIngredientLine('250g salted butter, cubed', none), target: linked.groups[0]!.lines[0]!.target });
    expect(retyped.groups[0]!.lines[0]!.written).toBe('250g salted butter, cubed');
  });
});

describe('an unclassified qualifier keeps calculations honest (D132)', () => {
  const qualifiedRevision = (): FormulationRevision => {
    const base = structuredClone(revisions.find((r) => r.id === 'f-hollandaise-classic-r1')!);
    base.content.groups[0]!.lines[0]!.qualifier = 'or ghee';
    return base;
  };
  const data = () =>
    culinaryData({
      preparations,
      formulations,
      revisions: [...revisions.filter((r) => r.id !== 'f-hollandaise-classic-r1'), qualifiedRevision()],
      ingredients,
      products,
    });

  it('allergens are not complete, and the qualifier is named', () => {
    const result = formulationAllergens('f-hollandaise-classic', KITCHEN, data());
    expect(result.complete).toBe(false);
    expect(JSON.stringify(result)).toContain('or ghee');
  });

  it('costing lists it as not taken into account', () => {
    expect(formulationCost('f-hollandaise-classic', KITCHEN, data()).missing.some((m) => m.includes('or ghee'))).toBe(true);
  });

  it('comparison: equivalence isn’t established when qualifiers differ', () => {
    const plain = revisions.find((r) => r.id === 'f-hollandaise-classic-r1')!;
    const q = qualifiedRevision();
    const pair = compare({ label: 'a', content: plain.content, yield: plain.yield }, { label: 'b', content: q.content, yield: q.yield }, { kind: 'as-written' }, { nameOf: () => '' }).lines[0]!;
    expect(pair.class).toBe('not-equivalent');
    expect(pair.notEquivalent).toEqual(['qualifier']);
  });
});

describe('qualifier limitations propagate through nesting and dishes (S2.1 review)', () => {
  // Romesco (in force in Example Kitchen) gets a qualifier on its garlic; the dressing uses romesco; the leeks dish uses romesco.
  const qualifiedRomesco = (): FormulationRevision => {
    const r = structuredClone(revisions.find((x) => x.id === 'f-romesco-kitchen-r2')!);
    r.content.groups[0]!.lines.find((l) => l.id === 'l-r-garlic')!.qualifier = 'or wild garlic';
    return r;
  };
  const data = () =>
    culinaryData({ preparations, formulations, revisions: [...revisions.filter((r) => r.id !== 'f-romesco-kitchen-r2'), qualifiedRomesco()], ingredients, products });

  it('a nested preparation’s qualifier makes the using formulation’s allergens incomplete, named with its path', () => {
    const result = formulationAllergens('f-dressing', KITCHEN, data());
    expect(result.complete).toBe(false);
    expect(JSON.stringify(result)).toContain('or wild garlic');
    expect(JSON.stringify(result)).toContain('Romesco');
  });

  it('and its costing lists it, inside the nested preparation', () => {
    expect(formulationCost('f-dressing', KITCHEN, data()).missing.some((m) => m.includes('or wild garlic') && m.includes('romesco'))).toBe(true);
  });

  it('a dish using the preparation inherits both limitations', async () => {
    const { dish, dishLines } = await import('../culinary/difficultCases');
    const { dishAllergens } = await import('../allergens/recipeAllergens');
    const { dishCost } = await import('../costing/recipeCost');
    const allergens = dishAllergens(dish, dishLines, KITCHEN, data());
    expect(allergens.complete).toBe(false);
    expect(JSON.stringify(allergens)).toContain('or wild garlic');
    expect(dishCost(dish, dishLines, KITCHEN, data()).missing.some((m) => m.includes('or wild garlic'))).toBe(true);
  });
});

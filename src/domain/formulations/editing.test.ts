import { describe, expect, it } from 'vitest';
import { revisions } from '../culinary/difficultCases';
import type { FormulationContent } from '../culinary/types';
import {
  addCue,
  addGroup,
  addGuidance,
  addLines,
  addStep,
  blankContent,
  contentProblems,
  deriveContent,
  editStep,
  elementIds,
  isReplacedOutright,
  moveLine,
  moveStep,
  newLine,
  newStep,
  removeGroup,
  removeLine,
  sameContent,
  splitStep,
  updateLine,
} from './editing';
import { readIngredientLine, readIngredientList, readStepParts, splitMethod, targetFor } from './reading';

/** Predictable ids for tests. */
function ids(prefix = 'n') {
  let i = 0;
  return () => `${prefix}${++i}`;
}

const romesco = () => structuredClone(revisions.find((r) => r.id === 'f-romesco-kitchen-r2')!.content);
const known = {
  ingredients: [
    { id: 'ing-butter', name: 'Butter', aliases: [] },
    { id: 'ing-salt', name: 'Salt', aliases: [] },
    { id: 'ing-shallot', name: 'Shallot', aliases: ['eschalot'] },
  ],
  preparations: [
    { id: 'prep-stock', name: 'Chicken stock', aliases: [] },
    { id: 'prep-romesco', name: 'Romesco', aliases: [] },
  ],
};

describe('editing content keeps identity as specified (§4.6)', () => {
  it('never changes the content it was given', () => {
    const before = romesco();
    const frozen = JSON.stringify(before);
    updateLine(before, 'l-r-almond', { state: 'toasted' });
    removeLine(before, 'l-r-garlic');
    moveLine(before, 'l-r-oil', before.groups[0]!.id, 0);
    expect(JSON.stringify(before)).toBe(frozen);
  });

  it('keeps a line’s id when its quantity, state or basis is corrected, or it is moved', () => {
    let c = romesco();
    c = updateLine(c, 'l-r-almond', { state: 'toasted', quantity: readIngredientLine('almonds 120g', known).quantity });
    c = addGroup(c, 'To finish', ids('g'));
    c = moveLine(c, 'l-r-almond', 'g1', 0);
    expect(c.groups[1]!.lines[0]!.id).toBe('l-r-almond');
    expect(c.groups[1]!.lines[0]!.state).toBe('toasted');
  });

  it('keeps the id when an unresolved line is resolved, and when a product or a pin is chosen', () => {
    let c = blankContent(ids('g'));
    c = addLines(c, 'g1', [newLine(readIngredientLine('200g beurre', known), ids('l'))]);
    expect(c.groups[0]!.lines[0]!.target).toEqual({ kind: 'unresolved', text: 'beurre' });
    c = updateLine(c, 'l1', { target: { kind: 'ingredient', ingredientId: 'ing-butter', productId: null } });
    c = updateLine(c, 'l1', { target: { kind: 'ingredient', ingredientId: 'ing-butter', productId: 'prod-x' } });
    expect(c.groups[0]!.lines[0]!.id).toBe('l1');
    let p = addLines(blankContent(ids('g')), 'g1', [newLine(readIngredientLine('100ml chicken stock', known), ids('l'))]);
    p = updateLine(p, 'l1', { target: { kind: 'preparation', preparationId: 'prep-stock', formulationId: 'f-stock' } });
    expect(p.groups[0]!.lines[0]!.id).toBe('l1');
  });

  it('gives a new id when the line now names a different ingredient (materially distinct)', () => {
    const c = updateLine(romesco(), 'l-r-oil', { target: { kind: 'ingredient', ingredientId: 'ing-butter', productId: null } }, ids('new'));
    const line = c.groups[0]!.lines.find((l) => l.target.kind === 'ingredient' && l.target.ingredientId === 'ing-butter')!;
    expect(line.id).toBe('new1');
    expect(c.groups[0]!.lines.findIndex((l) => l.id === 'new1')).toBe(4); // same place
  });

  it('judges identity against the base while the chef types: butter → (unresolved) → salt is a new line', () => {
    const base = romesco();
    const oil = base.groups[0]!.lines.find((l) => l.id === 'l-r-oil')!;
    const next = ids('new');
    let c = updateLine(base, 'l-r-oil', { target: { kind: 'unresolved', text: 's' } }, next, oil.target);
    expect(c.groups[0]!.lines[4]!.id).toBe('l-r-oil');
    c = updateLine(c, 'l-r-oil', { target: { kind: 'ingredient', ingredientId: 'ing-salt', productId: null } }, next, oil.target);
    expect(c.groups[0]!.lines[4]!.id).toBe('new1');
    // Further commits of the same target keep the new id (it isn't in the base).
    c = updateLine(c, 'new1', { target: { kind: 'unresolved', text: 'sal' } }, next, null);
    c = updateLine(c, 'new1', { target: { kind: 'ingredient', ingredientId: 'ing-butter', productId: null }, state: 'flaky' }, next, null);
    expect(c.groups[0]!.lines[4]!.id).toBe('new1');
    // Typing back to the base's own ingredient isn't a replacement of the base line.
    const back = updateLine(updateLine(base, 'l-r-oil', { target: { kind: 'unresolved', text: 'ol' } }, next, oil.target), 'l-r-oil', { target: oil.target }, next, oil.target);
    expect(back.groups[0]!.lines[4]!.id).toBe('l-r-oil');
  });

  it('judges a replaced step against the base text, not the keystroke before', () => {
    let c = addStep(blankContent(ids('g')), newStep('Roast the peppers until blackened', [], ids('s')));
    const base = c.steps[0]!.text;
    const next = ids('x');
    for (const text of ['B', 'Bl', 'Blend', 'Blend everything smooth']) c = editStep(c, c.steps[0]!.id, text, [], next, c.steps[0]!.id === 's1' ? base : null);
    expect(c.steps[0]!.id).toBe('x1');
    expect(c.steps[0]!.text).toBe('Blend everything smooth');
  });

  it('keeps a step’s id when reworded, and gives a new one only when replaced outright', () => {
    let c = addStep(blankContent(ids('g')), newStep('Roast the peppers until blackened', [], ids('s')));
    c = editStep(c, 's1', 'Roast the peppers until well blackened, then peel', [], ids('x'));
    expect(c.steps[0]!.id).toBe('s1');
    c = editStep(c, 's1', 'Blend everything smooth', [], ids('x'));
    expect(c.steps[0]!.id).toBe('x1');
    expect(isReplacedOutright('Toast almonds', 'Toast the almonds lightly')).toBe(false);
    expect(isReplacedOutright('', 'Anything')).toBe(false);
  });

  it('a changed step is no longer confirmed; an unchanged one keeps its confirmation', () => {
    let c = addStep(blankContent(ids('g')), { ...newStep('Whisk the yolks', [], ids('s')), confirmed: true });
    expect(editStep(c, 's1', 'Whisk the yolks', [], ids('x')).steps[0]!.confirmed).toBe(true);
    c = editStep(c, 's1', 'Whisk the yolks over a bain-marie', [], ids('x'));
    expect(c.steps[0]!.confirmed).toBe(false);
  });

  it('splits a step: the first part keeps the id and its cues, the second is new', () => {
    let c = addStep(blankContent(ids('g')), newStep('Roast the peppers, then peel and blend', [], ids('s')));
    c = addCue(c, 's1', 'ready', 'Skins blistered all over', ids('c'));
    c = splitStep(c, 's1', { text: 'Roast the peppers', parts: [] }, { text: 'Peel and blend', parts: [] }, ids('x'));
    expect(c.steps.map((s) => s.id)).toEqual(['s1', 'x1']);
    expect(c.steps[0]!.cues).toHaveLength(1);
    expect(c.steps[1]!.cues).toEqual([]);
  });

  it('reorders steps without changing their ids', () => {
    let c = blankContent(ids('g'));
    const next = ids('s');
    for (const text of ['One', 'Two', 'Three']) c = addStep(c, newStep(text, [], next));
    c = moveStep(c, 's3', 0);
    expect(c.steps.map((s) => s.id)).toEqual(['s3', 's1', 's2']);
  });

  it('removing a group never loses its lines; the last group stays', () => {
    let c = addGroup(romesco(), 'Garnish', ids('g'));
    c = addLines(c, 'g1', [newLine(readIngredientLine('salt to taste', known), ids('l'))]);
    c = removeGroup(c, 'g1');
    expect(c.groups).toHaveLength(1);
    expect(c.groups[0]!.lines.map((l) => l.id)).toContain('l1');
    expect(removeGroup(c, c.groups[0]!.id).groups).toHaveLength(1);
  });

  it('derives content with new ids everywhere, each line remembering where it came from', () => {
    let c = romesco();
    c = addStep(c, newStep('Blend', [], ids('s')));
    c = addCue(c, 's1', 'watch', 'Don’t over-blend', ids('c'));
    c = addGuidance(c, 'doneWhen', 'Thick enough to hold a line', ids('d'));
    const derived = deriveContent(c, ids('dv'));
    const before = new Set(elementIds(c));
    expect(elementIds(derived).some((id) => before.has(id))).toBe(false);
    expect(derived.groups[0]!.lines.map((l) => l.derivedFromLineId)).toEqual(c.groups[0]!.lines.map((l) => l.id));
    expect(contentProblems(derived)).toEqual([]);
  });

  it('reports duplicate ids and a missing group', () => {
    const c: FormulationContent = { groups: [], steps: [newStep('a', [], () => 's'), newStep('b', [], () => 's')], doneWhen: [], storageAndUse: [] };
    expect(contentProblems(c)).toEqual(['there must be at least one ingredient group', 'step id s is used twice']);
  });

  it('treats steps without cues (before S2) as the same as an empty cue list', () => {
    const c = romesco();
    const withSteps = addStep(c, { ...newStep('Blend', [], () => 's1'), cues: undefined });
    const withEmpty = addStep(c, newStep('Blend', [], () => 's1'));
    expect(sameContent(withSteps, withEmpty)).toBe(true);
  });
});

describe('reading what the chef writes', () => {
  it('matches known ingredients and preparations, and leaves everything else unresolved', () => {
    expect(targetFor('eschalots', known)).toEqual({ kind: 'ingredient', ingredientId: 'ing-shallot', productId: null });
    expect(targetFor('chicken stock', known)).toEqual({ kind: 'preparation', preparationId: 'prep-stock', formulationId: null });
    expect(targetFor('yuzu kosho', known)).toEqual({ kind: 'unresolved', text: 'yuzu kosho' });
  });

  it('never matches a formulation’s own preparation (it would use itself)', () => {
    expect(targetFor('Romesco', known, 'prep-romesco')).toEqual({ kind: 'unresolved', text: 'Romesco' });
  });

  it('keeps qualitative quantities meaningful: salt to taste is salt, to taste, never zero', () => {
    const line = readIngredientLine('salt to taste', known);
    expect(line.target).toEqual({ kind: 'ingredient', ingredientId: 'ing-salt', productId: null });
    expect(line.quantity.value).toEqual({ kind: 'qualitative', expression: 'to-taste' });
  });

  it('reads a pasted list line by line', () => {
    const lines = readIngredientList('250g butter\n3 egg yolks\n\nsalt to taste', known);
    expect(lines).toHaveLength(3);
    expect(lines[0]!.quantity.value).toEqual({ kind: 'exact', amount: 250, unit: 'g' });
  });

  it('reads a step’s parts and matches @references to preparations', () => {
    const parts = readStepParts('Simmer with @chicken stock for 20 min', known.preparations);
    expect(parts[0]).toMatchObject({ dependsOnPreparationIds: ['prep-stock'] });
    expect((parts[0] as unknown as { minutes: { min: number } | null }).minutes?.min).toBe(20);
  });

  it('splits a pasted method into steps, without the numbering', () => {
    expect(splitMethod('1. Roast the peppers\n2) Peel\n\n- Blend')).toEqual(['Roast the peppers', 'Peel', 'Blend']);
  });
});

import { describe, expect, it } from 'vitest';
import { eligibility, nameSaysPreparation, splitCutName, type ComponentFacts } from './artificial';

const facts = (fields: Partial<ComponentFacts> = {}, history: Partial<ComponentFacts['history']> = {}): ComponentFacts => ({
  name: 'Basil',
  hasMethod: false,
  lines: [],
  usedInComponents: 0,
  history: { edited: false, versions: 1, variations: 1, notes: 0, batches: 0, timings: 0, partRuns: 0, sheetItems: 0, wasteEntries: 0, variationNote: false, aliases: 0, ...history },
  houseRules: 0,
  parItems: 0,
  ...fields,
});
const line = (ingredientName: string, prepNote = '') => ({ ingredientName, isComponent: false, prepNote, prepNoteIsTechnique: false });

describe('nameSaysPreparation', () => {
  it.each(['Pickled shallot', 'Preserved lemon', 'Cured salmon', 'Brown butter', 'Apple gel', 'Roast beetroot', 'Whipped feta', 'Braised leeks', 'Basil oil', 'Chicken jus', 'Mint sauce', 'Vanilla ice cream', 'Potato purée'])(
    '"%s" is a preparation',
    (name) => expect(nameSaysPreparation(name)).toBe(true),
  );
  // From a real notebook: empty components on dishes that are clearly made, not bought.
  it.each(['Beurre blanc', 'Crispy onions', 'Crispy sage leaves', 'Crushed peas', 'Mashed potato', 'Honey Parsnips', 'Onion Tart', 'Risotto base', 'Pink grapefruit segments', 'Gnocchi', 'Brioche', 'Velouté'])(
    '"%s" is a preparation',
    (name) => expect(nameSaysPreparation(name)).toBe(true),
  );
  it.each(['Basil', 'Apple', 'Olive oil', 'Butter', 'Watercress', 'Maldon salt', 'Double cream', 'Crème fraîche', 'Lemon', 'Honey', 'Sesame oil', 'Lemon juice', 'Cotswold Brie', 'Pumpkin seeds', 'Cavolo nero', 'Pine nuts', 'Micro mix cress'])('"%s" is not', (name) =>
    expect(nameSaysPreparation(name)).toBe(false),
  );
});

describe('eligibility (DECISION 68)', () => {
  it('offers an empty component, and one naming its own ingredient', () => {
    expect(eligibility(facts())).toEqual({ offer: true, kind: 'empty' });
    expect(eligibility(facts({ lines: [line('Basil')] }))).toEqual({ offer: true, kind: 'one-ingredient', ingredientName: 'Basil' });
    expect(eligibility(facts({ name: 'Apples', lines: [line('Apple')] }))).toMatchObject({ offer: true });
  });

  it('never offers a preparation, a method, more lines or a line with a prep note', () => {
    expect(eligibility(facts({ name: 'Pickled shallot', lines: [line('Shallot')] }))).toMatchObject({ offer: false });
    expect(eligibility(facts({ hasMethod: true }))).toMatchObject({ offer: false, why: 'it has a method' });
    expect(eligibility(facts({ lines: [line('Basil'), line('Salt')] }))).toMatchObject({ offer: false });
    expect(eligibility(facts({ lines: [line('Basil', 'picked')] }))).toMatchObject({ offer: false });
    expect(eligibility(facts({ lines: [line('Olive oil')] }))).toMatchObject({ offer: false, why: 'its ingredient has another name' });
    expect(eligibility(facts({ lines: [{ ingredientName: null, isComponent: true, prepNote: '', prepNoteIsTechnique: false }] }))).toMatchObject({ offer: false });
  });

  it.each([
    ['edited (a rename)', { edited: true }],
    ['a second version', { versions: 2 }],
    ['another variation', { variations: 2 }],
    ['an attempt or idea', { notes: 1 }],
    ['a batch or label', { batches: 1 }],
    ['a timing', { timings: 1 }],
    ['a prep run', { partRuns: 1 }],
    ['a sheet item', { sheetItems: 1 }],
    ['waste', { wasteEntries: 1 }],
  ] as const)('never offers one with history: %s', (_label, history) => {
    expect(eligibility(facts({}, history))).toMatchObject({ offer: false });
  });

  it('never offers one with a house rule or a par; another recipe using it is fine (converted too)', () => {
    expect(eligibility(facts({ houseRules: 1 }))).toMatchObject({ offer: false });
    expect(eligibility(facts({ parItems: 1 }))).toMatchObject({ offer: false });
    expect(eligibility(facts({ name: 'Butter', usedInComponents: 1 }))).toEqual({ offer: true, kind: 'empty' });
  });

  it('offers a cut name as the ingredient with that prep note', () => {
    expect(eligibility(facts({ name: 'Chopped parsley' }))).toEqual({ offer: true, kind: 'cut', ingredientName: 'Parsley', prepNote: 'chopped' });
    expect(eligibility(facts({ name: 'Chopped parsley', lines: [line('Parsley')] }))).toEqual({ offer: true, kind: 'cut', ingredientName: 'Parsley', prepNote: 'chopped' });
    expect(eligibility(facts({ name: 'Chopped parsley', hasMethod: true }))).toMatchObject({ offer: false });
  });

  it('lists an empty one that sounds made apart, for the chef to check; never one with a line', () => {
    expect(eligibility(facts({ name: 'Chive oil' }))).toEqual({ offer: 'check', kind: 'sounds-made' });
    expect(eligibility(facts({ name: 'Brioche' }))).toEqual({ offer: 'check', kind: 'sounds-made' });
    expect(eligibility(facts({ name: 'Chive oil', lines: [line('Chives')] }))).toMatchObject({ offer: false });
    expect(eligibility(facts({ name: 'Chive oil' }, { edited: true }))).toMatchObject({ offer: false });
  });
});

describe('splitCutName', () => {
  it.each([
    ['Chopped parsley', 'Parsley', 'chopped'],
    ['Parsley chopped', 'Parsley', 'chopped'],
    ['Picked parsley', 'Parsley', 'picked'],
    ['Finely chopped chives', 'Chives', 'finely chopped'],
    ['Shallot dice', 'Shallot', 'diced'],
    ['Red pepper dice', 'Red pepper', 'diced'],
    ['Sliced fennel', 'Fennel', 'sliced'],
    ['New potatoes (chopped)', 'New potatoes', 'chopped'],
    ['Shallot (thinly sliced)', 'Shallot', 'thinly sliced'],
    ['Pink grapefruit segments', 'Pink grapefruit', 'segmented'],
    ['Lemon wedge', 'Lemon', 'wedges'],
  ])('"%s" → %s, %s', (name, ingredientName, prepNote) => expect(splitCutName(name)).toEqual({ ingredientName, prepNote }));

  it.each(['Parsley', 'Sourdough dice', 'Roasted beetroot wedges', 'Crushed peas', 'Pork jus (whole grain mustard)', 'Tuna (soy/sesame marinated)', 'Chopped'])('"%s" is not split', (name) =>
    expect(splitCutName(name)).toBeNull(),
  );
});

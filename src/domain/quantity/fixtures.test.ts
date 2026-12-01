import { describe, expect, it } from 'vitest';
import { parseItem } from '../ingredients/shorthand';
import { costingAmount } from './costing';
import fixtures from './fixtures.json';
import { composeLine, displayQuantity, scaleLine } from './format';
import { readLine, readList } from './read';
import type { LineReading, LineScaling } from './types';

interface Fixture {
  typed: string;
  scaling?: LineScaling;
  read: {
    name: string;
    state?: string | null;
    basis?: LineReading['basis'];
    value: unknown;
    measurement?: string | null;
    container?: { amount: number; unit: string } | null;
    remainder?: string;
    reference?: string | null;
    uncertainties?: string[];
    quantityText: string;
  };
  text: string;
  display: string;
  times2: string;
  times2Note?: string;
  costing: unknown;
}

const cases = fixtures.cases as Fixture[];

/** The interpretation only: what the reading means, not how it was written. */
function meaning(reading: LineReading) {
  return {
    name: reading.name,
    state: reading.state,
    basis: reading.basis,
    value: reading.quantity.value,
    measurement: reading.quantity.measurement,
    container: reading.quantity.container?.size ?? null,
    remainder: reading.quantity.remainder,
    reference: reading.reference,
    uncertainties: reading.uncertainties,
  };
}

describe.each(cases.map((c) => [`${c.typed}${c.scaling ? ` (${c.scaling})` : ''}`, c] as const))('%s', (_label, fixture) => {
  const reading = readLine(fixture.typed);

  it('reads', () => {
    expect(meaning(reading)).toEqual({
      name: fixture.read.name,
      state: fixture.read.state ?? null,
      basis: fixture.read.basis ?? null,
      value: fixture.read.value,
      measurement: fixture.read.measurement ?? null,
      container: fixture.read.container ?? null,
      remainder: fixture.read.remainder ?? '',
      reference: fixture.read.reference ?? null,
      uncertainties: fixture.read.uncertainties ?? [],
    });
    // What the chef wrote is kept beside the interpretation.
    expect(reading.quantity.text).toBe(fixture.read.quantityText);
    expect(reading.quantity.textOrigin).toBe('chef');
  });

  it('round-trips through its canonical text', () => {
    const text = composeLine(reading);
    expect(text).toBe(fixture.text);
    expect(meaning(readLine(text))).toEqual(meaning(reading));
  });

  it('displays', () => {
    expect(displayQuantity(reading)).toBe(fixture.display);
  });

  it('scales ×2', () => {
    const scaled = scaleLine(reading, 2, fixture.scaling ?? null);
    expect(scaled.display).toBe(fixture.times2);
    expect(scaled.note).toBe(fixture.times2Note ?? null);
  });

  it('gives costing what it can use, or the reason it can’t', () => {
    expect(costingAmount(reading)).toEqual(fixture.costing);
  });
});

describe('quantity principles', () => {
  it('never reads unknown as zero', () => {
    for (const text of ['mirepoix', 'salt to taste', 'stock, as required']) {
      const value = readLine(text).quantity.value;
      expect(value.kind === 'exact' && value.amount === 0).toBe(false);
      expect(['unknown', 'qualitative']).toContain(value.kind);
    }
  });

  it('never makes "to taste" part of an ingredient name (Mep read "salt to taste" as a name)', () => {
    expect(parseItem('salt to taste').name).toBe('salt to taste'); // Mep's behaviour, kept as evidence of the bug
    expect(readLine('salt to taste').name).toBe('salt');
  });

  it('scaling never changes the reading', () => {
    const reading = readLine('butter 500g');
    const before = structuredClone(reading);
    scaleLine(reading, 3);
    expect(reading).toEqual(before);
  });

  it('display rounding never rounds an amount away to nothing', () => {
    expect(scaleLine(readLine('salt 1g'), 0.1).display).toBe('0.5g');
  });

  it('keeps a qualitative phrase after a comma with the item before it in a list', () => {
    const lines = readList('oil, enough to cover, salt 10g');
    expect(lines.map((l) => l.name)).toEqual(['oil', 'salt']);
    expect(lines[0]!.quantity.value).toEqual({ kind: 'qualitative', expression: 'to-cover' });
  });

  it('keeps a preparation after a comma with the item before it in a list', () => {
    const lines = readList('red peppers 500g, roasted and peeled, garlic 2 cloves');
    expect(lines.map((l) => [l.name, l.state])).toEqual([
      ['red peppers', 'roasted and peeled'],
      ['garlic', null],
    ]);
  });
});

/**
 * Every case Mep's shorthand reader gets right stays right (§5.5). Mep's
 * reading of name, amount and unit for numeric lines must match Gus's, except
 * where §5.5 deliberately changes it ("3 large eggs": the size is the state).
 */
describe('regression: Mep shorthand cases', () => {
  const mepCases = [
    'bones 2kg', 'cream 500 ml', 'thyme 3 sprigs', '2kg bones', '1½ l chicken stock', '3 eggs', 'egg yolks 4',
    'mirepoix', 'brandy 5cl', 'flour 1 kilo', 'milk 2 litres', 'salt 1 tsp', 'turmeric pinch', 'lager/beer pint',
    'pinch of salt', 'a handful of parsley', 'knob butter', 'splash vinegar', 'worcester sauce dash', 'smidgen of cayenne',
    'olive oil glug', '2 dollops creme fraiche', 'half pint lager', 'lager half a pint', 'lager 1 pint', '2 pints milk',
    'milk ½ pint', 'bay leaf', 'garlic clove', 'shallots 200g (brunoise)',
  ];
  it.each(mepCases)('%s', (text) => {
    const mep = parseItem(text);
    const gus = readLine(text);
    expect(gus.name).toBe(mep.name);
    const value = gus.quantity.value;
    if (mep.quantity === null) {
      expect(value.kind).toBe('unknown');
    } else {
      expect(value).toEqual({ kind: 'exact', amount: mep.quantity, unit: mep.unit });
    }
    expect(gus.state ?? '').toBe(mep.prepNote);
  });

  it('changes "3 large eggs" deliberately: the size is the state, not part of the name', () => {
    expect(parseItem('3 large eggs').name).toBe('large eggs');
    expect(readLine('3 large eggs')).toMatchObject({ name: 'eggs', state: 'large' });
  });
});

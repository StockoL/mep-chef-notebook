// Split from Mep's costing test when costing moved to src/domain (S1); stock follows in S7.
import { describe, expect, it } from 'vitest';
import { packsToOrder, shortOfPar, stockValue, suggestPar } from './stock';

describe('pars, counts and orders (A2, A3)', () => {
  it('works out what’s short of par, in the par’s unit', () => {
    expect(shortOfPar({ par: { amount: 2, unit: 'l' }, count: { amount: 500, unit: 'ml' } })).toBe(1.5);
    expect(shortOfPar({ par: { amount: 2, unit: 'l' }, count: { amount: 3, unit: 'l' } })).toBe(0);
    expect(shortOfPar({ par: null, count: { amount: 1, unit: 'l' } })).toBeNull();
  });

  it('orders whole packs', () => {
    expect(packsToOrder({ amount: 3.2, unit: 'kg' }, { amount: 2.5, unit: 'kg' })).toBe(2);
    expect(packsToOrder({ amount: 5, unit: 'kg' }, { amount: 2.5, unit: 'kg' })).toBe(2);
    expect(packsToOrder({ amount: 0, unit: 'kg' }, { amount: 2.5, unit: 'kg' })).toBe(0);
    expect(packsToOrder({ amount: 1, unit: 'kg' }, null)).toBeNull();
  });

  it('values stock and says what it couldn’t cost', () => {
    expect(stockValue([
      { name: 'Butter', count: 2, unitCost: 425 },
      { name: 'Chives', count: 3, unitCost: null },
      { name: 'Cream', count: 0, unitCost: null },
    ])).toEqual({ pence: 850, uncosted: ['Chives'] });
  });

  it('suggests a par only from a pattern, with the reason', () => {
    expect(suggestPar(4, 3, 0)).toEqual({ par: 5, reason: 'Short at 3 of your recent counts.' });
    expect(suggestPar(5, 0, 2)).toEqual({ par: 4, reason: 'Wasted as over-prep 2 times lately.' });
    expect(suggestPar(5, 1, 1)).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { costPerUnit, formatPence, grossProfitPercent, lineCost } from './costing';

describe('costing (A1)', () => {
  it('costs a line as its share of the pack, across units', () => {
    // Butter £8.50 for 2 kg; 250 g → £1.0625.
    expect(lineCost(250, 'g', { amount: 2, unit: 'kg', price: 850 })).toBeCloseTo(106.25);
    // Milk £1.20 a pint (568 ml); 500 ml.
    expect(lineCost(500, 'ml', { amount: 1, unit: 'pint', price: 120 })).toBeCloseTo(105.63, 1);
    // Eggs £3.60 for 12; 3 eggs.
    expect(lineCost(3, 'each', { amount: 12, unit: 'each', price: 360 })).toBe(90);
  });

  it('grosses up for yield loss', () => {
    // Carrots £1 a kg, 20% lost to peeling: 1 kg needed costs £1.25.
    expect(lineCost(1, 'kg', { amount: 1, unit: 'kg', price: 100 }, {}, 20)).toBeCloseTo(125);
  });

  it('can’t cost what can’t be compared, or has no price', () => {
    expect(lineCost(1, 'bunch', { amount: 1, unit: 'kg', price: 100 })).toBeNull();
    expect(lineCost(1, 'kg', null)).toBeNull();
    // …unless the chef has said what a bunch weighs.
    expect(lineCost(1, 'bunch', { amount: 1, unit: 'kg', price: 1000 }, { unitWeights: { bunch: 100 } })).toBeCloseTo(100);
  });

  it('works GP from the price without VAT', () => {
    // £20 on the menu is £16.67 without VAT; £5 cost → 70% GP.
    expect(grossProfitPercent(2000, 500)).toBe(70);
    expect(grossProfitPercent(null, 500)).toBeNull();
    expect(costPerUnit(1200, 3)).toBe(400);
    expect(formatPence(427.4)).toBe('£4.27');
  });
});

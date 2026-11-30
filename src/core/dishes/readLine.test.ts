import { describe, expect, it } from 'vitest';
import { readDishLine } from './readLine';

describe('readDishLine', () => {
  it('reads amount, unit and prep note', () => {
    expect(readDishLine('watercress 5g, to finish')).toEqual({ name: 'watercress', quantity: 5, unit: 'g', prepNote: 'to finish' });
    expect(readDishLine('lemon ¼, cut into wedges')).toMatchObject({ name: 'lemon', quantity: 0.25, prepNote: 'cut into wedges' });
    expect(readDishLine('Maldon salt 1 pinch')).toMatchObject({ name: 'Maldon salt', quantity: 1, unit: 'pinch', prepNote: '' });
  });

  it('takes just a name, and a bracketed note', () => {
    expect(readDishLine('Watercress')).toEqual({ name: 'Watercress', quantity: null, unit: null, prepNote: '' });
    expect(readDishLine('basil (torn to order)')).toMatchObject({ name: 'basil', prepNote: 'torn to order' });
  });
});

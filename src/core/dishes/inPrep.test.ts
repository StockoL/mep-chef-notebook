import { describe, expect, it } from 'vitest';
import { prepKey, suggestInPrep } from './inPrep';

describe('suggestInPrep', () => {
  it.each(['picked and washed', 'picked', 'washed', 'chopped', 'cut into wedges', 'segmented', 'softened', 'julienne', 'finely diced'])('suggests in prep for "%s"', (note) => {
    expect(suggestInPrep(note)).toBe(true);
  });

  it.each(['to finish', 'to serve', 'drizzle', 'drizzled over', 'freshly ground', 'to taste', 'torn to order', 'à la minute', 'a la minute'])('suggests not in prep for "%s"', (note) => {
    expect(suggestInPrep(note)).toBe(false);
  });

  it('lets service and plating cues win over a verb', () => {
    expect(suggestInPrep('picked to order')).toBe(false);
    expect(suggestInPrep('chopped, to finish')).toBe(false);
  });

  it('makes no suggestion when the note says nothing clear', () => {
    expect(suggestInPrep('')).toBeNull();
    expect(suggestInPrep('large')).toBeNull();
    expect(suggestInPrep('Cornish')).toBeNull();
  });
});

describe('prepKey', () => {
  it('ignores case, spaces and punctuation', () => {
    expect(prepKey('Picked & washed')).toBe(prepKey('picked, washed'));
    expect(prepKey('picked')).toBe(prepKey(' Picked. '));
  });

  it('keeps different prep apart', () => {
    expect(prepKey('picked')).not.toBe(prepKey('to finish'));
  });
});

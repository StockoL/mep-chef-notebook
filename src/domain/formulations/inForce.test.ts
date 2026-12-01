/**
 * Regression fixtures for the D100 resolution hierarchy, as decided on
 * 1 Dec 2026 (S1 D-1 to D-3). Eligibility for automatic resolution: not
 * archived, not experimental, an adopted revision, and established (or the
 * Mep compatibility rule). Tier 4's "personal" is still the interim reading of
 * `restriction` until the D-4 applicability amendment is approved.
 */
import { describe, expect, it } from 'vitest';
import type { Formulation, FormulationChoice, FormulationChoiceSuggestion, FormulationLegacy } from '../culinary/types';
import { isAutoEligible, isOperational, mepCompatible, resolveInForce, type InForceData } from './inForce';

const KITCHEN = 'kitchen-a';
const OTHER = 'kitchen-b';

function f(id: string, extra: Partial<Formulation> = {}): Formulation {
  return { id, preparationId: 'prep', name: '', restriction: 'personal', kitchenId: null, sourceRefs: [], derivedFrom: null, development: 'established', labelIds: [], note: '', batchLimit: null, adoptedRevisionId: `${id}-r1`, archivedAt: null, legacy: null, ...extra };
}
const fromMep = (sourceCategory: FormulationLegacy['sourceCategory'], readiness: FormulationLegacy['readiness'] = null): Partial<Formulation> => ({ development: null, legacy: { sourceCategory, readiness, attributionText: null } });
const choose = (formulationId: string, contextId = KITCHEN, preparationId = 'prep'): FormulationChoice => ({ id: `c-${formulationId}`, contextKind: 'kitchen', contextId, preparationId, formulationId, chosenAt: '2026-12-01' });
const suggest = (formulationId: string, contextId = KITCHEN): FormulationChoiceSuggestion => ({ id: `s-${formulationId}`, contextId, preparationId: 'prep', formulationId, origin: 'mep-import' });
const data = (formulations: Formulation[], choices: FormulationChoice[] = [], suggestions: FormulationChoiceSuggestion[] = []): InForceData => ({ formulations, choices, suggestions });
const inKitchen = (d: InForceData) => resolveInForce('prep', [KITCHEN], d);

describe('eligibility (D-1, D-2, D-3)', () => {
  it('needs: not archived, not experimental, an adopted revision, established or the Mep rule', () => {
    expect(isAutoEligible(f('ok'))).toBe(true);
    expect(isAutoEligible(f('archived', { archivedAt: '2026-11-30' }))).toBe(false);
    expect(isAutoEligible(f('trial', { development: 'experimental' }))).toBe(false);
    expect(isAutoEligible(f('unadopted', { adoptedRevisionId: null }))).toBe(false);
    expect(isAutoEligible(f('made in Gus, development not recorded', { development: null }))).toBe(false);
  });

  it('the Mep compatibility rule covers imported recipes with unknown development, never ideas, never Gus’s own', () => {
    expect(mepCompatible(f('house', fromMep('house')))).toBe(true);
    expect(mepCompatible(f('mine', fromMep('mine')))).toBe(true);
    expect(mepCompatible(f('book', fromMep('book')))).toBe(true);
    expect(mepCompatible(f('unrecorded category', fromMep(null)))).toBe(true);
    expect(mepCompatible(f('idea', fromMep('idea')))).toBe(false);
    expect(mepCompatible(f('gus', { development: null }))).toBe(false);
    // Recorded development wins over the rule: a recorded experiment stays an experiment.
    expect(isAutoEligible(f('mep-experiment', { ...fromMep('house'), development: 'experimental' }))).toBe(false);
  });

  it('Mep’s “ready” is not evidence of anything: an idea marked ready is still not automatic', () => {
    expect(isAutoEligible(f('idea', fromMep('idea', 'ready')))).toBe(false);
    expect(isAutoEligible(f('house', fromMep('house', 'draft')))).toBe(true);
  });

  it('operational use needs only an adopted revision and no archive; an experiment can be operational', () => {
    expect(isOperational(f('trial', { development: 'experimental' }))).toBe(true);
    expect(isOperational(f('unadopted', { adoptedRevisionId: null }))).toBe(false);
    expect(isOperational(f('archived', { archivedAt: '2026-11-30' }))).toBe(false);
  });
});

describe('the hierarchy', () => {
  it('1. a valid explicit choice decides, even over a sole kitchen formulation', () => {
    expect(inKitchen(data([f('house', { kitchenId: KITCHEN, restriction: 'workplace' }), f('own')], [choose('own')]))).toMatchObject({ status: 'resolved', formulationId: 'own', via: 'choice' });
  });

  it('1. an adopted experimental formulation can be chosen deliberately', () => {
    const d = data([f('trial', { kitchenId: KITCHEN, development: 'experimental' }), f('house', { kitchenId: KITCHEN, restriction: 'workplace' })], [choose('trial')]);
    expect(inKitchen(d)).toMatchObject({ status: 'resolved', formulationId: 'trial', via: 'choice' });
  });

  it('1. invalid choices are ignored: archived, unadopted, another kitchen’s, another preparation’s, or missing', () => {
    const two = [f('a', { kitchenId: KITCHEN }), f('b', { kitchenId: KITCHEN })];
    const unresolved = { status: 'unresolved', reason: 'several' };
    expect(inKitchen(data([...two, f('old', { kitchenId: KITCHEN, archivedAt: '2026-11-30' })], [choose('old')]))).toMatchObject(unresolved);
    expect(inKitchen(data([...two, f('unadopted', { kitchenId: KITCHEN, adoptedRevisionId: null })], [choose('unadopted')]))).toMatchObject(unresolved);
    expect(inKitchen(data(two, [choose('a', OTHER)]))).toMatchObject(unresolved);
    expect(inKitchen(data([...two, f('other-prep', { preparationId: 'prep-2' })], [choose('other-prep', KITCHEN, 'prep')]))).toMatchObject(unresolved);
    expect(inKitchen(data(two, [choose('gone')]))).toMatchObject(unresolved);
  });

  it('2. the sole eligible kitchen formulation resolves; a personal one does not compete', () => {
    expect(inKitchen(data([f('house', { kitchenId: KITCHEN, restriction: 'workplace' }), f('own')]))).toMatchObject({ status: 'resolved', formulationId: 'house', via: 'single-candidate' });
  });

  it('2. a sole experimental kitchen formulation is not automatic: the personal tier applies instead', () => {
    expect(inKitchen(data([f('trial', { kitchenId: KITCHEN, development: 'experimental' })]))).toMatchObject({ status: 'unresolved', reason: 'none-eligible', candidates: ['trial'] });
    expect(inKitchen(data([f('trial', { kitchenId: KITCHEN, development: 'experimental' }), f('own')]))).toMatchObject({ status: 'resolved', formulationId: 'own' });
  });

  it('2. ineligible kitchen formulations don’t make the eligible one ambiguous', () => {
    const d = data([f('house', { kitchenId: KITCHEN }), f('trial', { kitchenId: KITCHEN, development: 'experimental' }), f('unadopted', { kitchenId: KITCHEN, adoptedRevisionId: null })]);
    expect(inKitchen(d)).toMatchObject({ status: 'resolved', formulationId: 'house' });
  });

  it('2. an unadopted formulation is never in force, and isn’t a candidate for choosing', () => {
    const result = inKitchen(data([f('unadopted', { kitchenId: KITCHEN, adoptedRevisionId: null })]));
    expect(result).toEqual({ status: 'unresolved', reason: 'none-eligible', candidates: [], suggestionId: null, contextId: KITCHEN });
  });

  it('3. several eligible kitchen formulations alongside a personal one need an explicit choice', () => {
    const d = data([f('a', { kitchenId: KITCHEN, restriction: 'workplace' }), f('b', { kitchenId: KITCHEN, restriction: 'personal' }), f('own')], [], [suggest('b')]);
    expect(inKitchen(d)).toMatchObject({ status: 'unresolved', reason: 'several', suggestionId: 'b' });
  });

  it('4. with no eligible kitchen formulation, the sole eligible personal one resolves; workplace from elsewhere is never assumed', () => {
    expect(inKitchen(data([f('bistro', { kitchenId: OTHER, restriction: 'workplace' }), f('own')]))).toMatchObject({ status: 'resolved', formulationId: 'own' });
  });

  it('4. an experimental personal formulation never becomes the default by existing', () => {
    expect(inKitchen(data([f('trial', { development: 'experimental' })]))).toMatchObject({ status: 'unresolved', reason: 'none-eligible' });
  });

  it('5. several eligible personal formulations need a choice; Mep’s pick stays a suggestion', () => {
    const result = inKitchen(data([f('one'), f('two')], [], [suggest('two')]));
    expect(result).toMatchObject({ status: 'unresolved', reason: 'several', suggestionId: 'two', candidates: ['one', 'two'] });
  });

  it('6. nothing eligible: unresolved; no formulation at all: none', () => {
    expect(inKitchen(data([f('bistro', { kitchenId: OTHER, restriction: 'workplace' })]))).toMatchObject({ status: 'unresolved', reason: 'none-eligible' });
    expect(inKitchen(data([f('mystery', { restriction: 'unknown' })]))).toMatchObject({ status: 'unresolved', reason: 'none-eligible' });
    expect(inKitchen(data([]))).toEqual({ status: 'none' });
  });

  it('a suggestion of a formulation that can’t be chosen isn’t offered', () => {
    expect(inKitchen(data([f('a'), f('b'), f('unadopted', { adoptedRevisionId: null })], [], [suggest('unadopted')]))).toMatchObject({ status: 'unresolved', suggestionId: null });
  });
});

describe('imported Mep formulations', () => {
  it('a current version with unknown development resolves under the compatibility rule', () => {
    expect(inKitchen(data([f('house', { kitchenId: KITCHEN, restriction: 'unknown', ...fromMep('house') })]))).toMatchObject({ status: 'resolved', formulationId: 'house', via: 'single-candidate' });
  });

  it('an idea never becomes the default; Mep’s pick is offered as a suggestion', () => {
    const d = data([f('idea', { kitchenId: KITCHEN, ...fromMep('idea') })], [], [suggest('idea')]);
    expect(inKitchen(d)).toMatchObject({ status: 'unresolved', reason: 'none-eligible', candidates: ['idea'], suggestionId: 'idea' });
  });

  it('an empty imported recipe (no adopted revision) can be read but is never in force', () => {
    expect(inKitchen(data([f('empty', { kitchenId: KITCHEN, adoptedRevisionId: null, ...fromMep('house') })]))).toMatchObject({ status: 'unresolved', candidates: [] });
  });
});

describe('applicability and restriction (D-4, awaiting the amendment)', () => {
  it.todo('a formulation of the chef’s personal practice keeps a workplace restriction inherited from its sources, and still resolves in tier 4');
});

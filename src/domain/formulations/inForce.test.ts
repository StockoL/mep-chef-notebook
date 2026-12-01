/**
 * Regression fixtures for the D100 resolution hierarchy, as restated in the S1
 * acceptance (1 Dec 2026). These pin the behaviour that already agrees with it.
 * The points still awaiting a decision (development and adoption in the kitchen
 * tier, what "personal" means in tier 4, evidence for imported formulations) are
 * listed in docs/gus/reports/S1.md, addendum, and get fixtures once decided.
 */
import { describe, expect, it } from 'vitest';
import type { Formulation, FormulationChoice, FormulationChoiceSuggestion } from '../culinary/types';
import { resolveInForce, type InForceData } from './inForce';

const KITCHEN = 'kitchen-a';
const OTHER = 'kitchen-b';

function f(id: string, extra: Partial<Formulation> = {}): Formulation {
  return { id, preparationId: 'prep', name: '', restriction: 'personal', kitchenId: null, sourceRefs: [], derivedFrom: null, development: null, labelIds: [], note: '', batchLimit: null, adoptedRevisionId: `${id}-r1`, archivedAt: null, legacy: null, ...extra };
}
const choose = (formulationId: string, contextId = KITCHEN): FormulationChoice => ({ id: `c-${formulationId}`, contextKind: 'kitchen', contextId, preparationId: 'prep', formulationId, chosenAt: '2026-12-01' });
const suggest = (formulationId: string, contextId = KITCHEN): FormulationChoiceSuggestion => ({ id: `s-${formulationId}`, contextId, preparationId: 'prep', formulationId, origin: 'mep-import' });
const data = (formulations: Formulation[], choices: FormulationChoice[] = [], suggestions: FormulationChoiceSuggestion[] = []): InForceData => ({ formulations, choices, suggestions });

describe('D100 hierarchy: agreed behaviour', () => {
  it('1. a valid explicit choice in the context decides, even over a sole kitchen formulation', () => {
    const d = data([f('house', { kitchenId: KITCHEN, restriction: 'workplace' }), f('own')], [choose('own')]);
    expect(resolveInForce('prep', [KITCHEN], d)).toMatchObject({ status: 'resolved', formulationId: 'own', via: 'choice' });
  });

  it('1. an experimental formulation can be chosen deliberately', () => {
    const d = data([f('trial', { kitchenId: KITCHEN, development: 'experimental' }), f('house', { kitchenId: KITCHEN, restriction: 'workplace' })], [choose('trial')]);
    expect(resolveInForce('prep', [KITCHEN], d)).toMatchObject({ status: 'resolved', formulationId: 'trial', via: 'choice' });
  });

  it('1. a choice belongs to its own context only', () => {
    const d = data([f('a', { kitchenId: OTHER }), f('b', { kitchenId: OTHER })], [choose('a', OTHER)]);
    expect(resolveInForce('prep', [KITCHEN], d)).toMatchObject({ status: 'unresolved', contextId: KITCHEN });
  });

  it('1. a choice of an archived formulation is no longer valid', () => {
    const d = data([f('old', { kitchenId: KITCHEN, archivedAt: '2026-11-30' }), f('a', { kitchenId: KITCHEN }), f('b', { kitchenId: KITCHEN })], [choose('old')]);
    expect(resolveInForce('prep', [KITCHEN], d)).toMatchObject({ status: 'unresolved' });
  });

  it('2. the sole formulation associated with the kitchen resolves; a personal one elsewhere does not compete', () => {
    const d = data([f('house', { kitchenId: KITCHEN, restriction: 'workplace' }), f('own')]);
    expect(resolveInForce('prep', [KITCHEN], d)).toMatchObject({ status: 'resolved', formulationId: 'house', via: 'single-candidate' });
  });

  it('3. several kitchen formulations need an explicit choice, by no ownership, recency or order', () => {
    const d = data([f('a', { kitchenId: KITCHEN, restriction: 'workplace' }), f('b', { kitchenId: KITCHEN, restriction: 'personal' }), f('own')]);
    expect(resolveInForce('prep', [KITCHEN], d)).toMatchObject({ status: 'unresolved', suggestionId: null });
  });

  it('4. with no kitchen formulation, the sole personal formulation resolves; a workplace one from another kitchen is never assumed', () => {
    const d = data([f('bistro', { kitchenId: OTHER, restriction: 'workplace' }), f('own')]);
    expect(resolveInForce('prep', [KITCHEN], d)).toMatchObject({ status: 'resolved', formulationId: 'own' });
  });

  it('4. an experimental personal formulation never becomes the default by existing', () => {
    const d = data([f('trial', { development: 'experimental' })]);
    expect(resolveInForce('prep', [KITCHEN], d)).toMatchObject({ status: 'unresolved' });
  });

  it('5. several personal formulations need an explicit choice; Mep’s pick stays a suggestion', () => {
    const d = data([f('one'), f('two')], [], [suggest('two')]);
    const result = resolveInForce('prep', [KITCHEN], d);
    expect(result).toMatchObject({ status: 'unresolved', suggestionId: 'two' });
    expect(result.status === 'unresolved' && result.candidates).toEqual(['one', 'two']);
  });

  it('6. nothing eligible: unresolved (workplace from elsewhere, unknown ownership), or none at all', () => {
    expect(resolveInForce('prep', [KITCHEN], data([f('bistro', { kitchenId: OTHER, restriction: 'workplace' })]))).toMatchObject({ status: 'unresolved' });
    expect(resolveInForce('prep', [KITCHEN], data([f('mystery', { restriction: 'unknown' })]))).toMatchObject({ status: 'unresolved' });
    expect(resolveInForce('prep', [KITCHEN], data([]))).toEqual({ status: 'none' });
  });
});

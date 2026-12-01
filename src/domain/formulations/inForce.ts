/**
 * The formulation in force (GUS_ARCHITECTURE §4.4, D100). Pure.
 *
 * For each context in order (today: the current kitchen):
 *   1. the explicit choice for that context;
 *   2. otherwise exactly one eligible candidate: the only formulation associated
 *      with that kitchen, or, when no formulation is associated with it, the
 *      only personal formulation that isn't experimental;
 *   3. otherwise unresolved, with any suggestion offered first.
 * Several candidates are never decided by ownership, recency, order or priority.
 * A suggestion is never a choice.
 *
 * Interpretation recorded for review (S1 report): "established" in rule 2 is read
 * as "not experimental", so `development: null` (not recorded, as every imported
 * formulation is, D117) stays eligible. A strict reading would leave every Mep
 * recipe unresolved and contradict GUS_MIGRATION §9.
 */

import type { Formulation, FormulationChoice, FormulationChoiceSuggestion, Id } from '../culinary/types';

export type InForce =
  | { status: 'resolved'; formulationId: Id; via: 'choice' | 'single-candidate'; contextId: Id | null }
  | { status: 'unresolved'; candidates: Id[]; suggestionId: Id | null; contextId: Id | null }
  | { status: 'none' };

export interface InForceData {
  formulations: readonly Formulation[];
  choices: readonly FormulationChoice[];
  suggestions: readonly FormulationChoiceSuggestion[];
}

function eligible(formulations: readonly Formulation[], kitchenId: Id | null): Formulation[] {
  const live = formulations.filter((f) => !f.archivedAt);
  if (kitchenId !== null) {
    const here = live.filter((f) => f.kitchenId === kitchenId);
    if (here.length > 0) return here;
  }
  return live.filter((f) => f.restriction === 'personal' && f.development !== 'experimental');
}

/** Which formulation of `preparationId` is in force, for the contexts given (most specific first). */
export function resolveInForce(preparationId: Id, contexts: readonly (Id | null)[], data: InForceData): InForce {
  const formulations = data.formulations.filter((f) => f.preparationId === preparationId && !f.archivedAt);
  if (formulations.length === 0) return { status: 'none' };
  const ordered = contexts.length ? contexts : [null];
  for (const contextId of ordered) {
    if (contextId !== null) {
      const choice = data.choices.find((c) => c.contextKind === 'kitchen' && c.contextId === contextId && c.preparationId === preparationId);
      if (choice && formulations.some((f) => f.id === choice.formulationId)) return { status: 'resolved', formulationId: choice.formulationId, via: 'choice', contextId };
    }
    const candidates = eligible(formulations, contextId);
    if (candidates.length === 1) return { status: 'resolved', formulationId: candidates[0]!.id, via: 'single-candidate', contextId };
  }
  const contextId = ordered[0] ?? null;
  const suggestion = data.suggestions.find((s) => s.preparationId === preparationId && s.contextId === contextId && formulations.some((f) => f.id === s.formulationId));
  return { status: 'unresolved', candidates: formulations.map((f) => f.id), suggestionId: suggestion?.formulationId ?? null, contextId };
}

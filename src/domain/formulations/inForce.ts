/**
 * The formulation in force (GUS_ARCHITECTURE §4.4, D100 as clarified on
 * 1 Dec 2026). Pure.
 *
 * For each context in order (today: the current kitchen):
 *   1. a valid explicit operational choice for that context: the formulation
 *      is this preparation's, not archived and has an adopted revision. A
 *      deliberately chosen experimental formulation counts;
 *   2. otherwise the sole *eligible* formulation associated with that kitchen;
 *   3. several eligible kitchen formulations: unresolved, the chef chooses;
 *   4. no eligible kitchen formulation: the sole eligible personal formulation;
 *   5. several eligible personal formulations: unresolved, the chef chooses;
 *   6. none eligible: unresolved.
 * Several candidates are never decided by ownership, recency, order or priority.
 * A suggestion (Mep's previous resolution) is offered, never treated as a choice.
 *
 * Eligible for automatic resolution (tiers 2 and 4): not archived, not
 * experimental, with an adopted revision, and either recorded as established
 * or covered by the Mep compatibility rule (see `mepCompatible`). Not recorded
 * development is *not* established in general.
 *
 * Tier 4's "personal" still reads the `restriction` field: the separate
 * applicability dimension awaits approval (S1 D-4 amendment). Until then this
 * is the one known interim reading.
 */

import type { Formulation, FormulationChoice, FormulationChoiceSuggestion, Id } from '../culinary/types';

export type InForce =
  | { status: 'resolved'; formulationId: Id; via: 'choice' | 'single-candidate'; contextId: Id | null }
  | {
      status: 'unresolved';
      /** Why: several eligible formulations, or none that can be used automatically. */
      reason: 'several' | 'none-eligible';
      /** Formulations that can be chosen for operational use (not archived, adopted). */
      candidates: Id[];
      suggestionId: Id | null;
      contextId: Id | null;
    }
  | { status: 'none' };

export interface InForceData {
  formulations: readonly Formulation[];
  choices: readonly FormulationChoice[];
  suggestions: readonly FormulationChoiceSuggestion[];
}

/** Can this formulation be in force at all (chosen, or automatically)? Reading and development need neither. */
export function isOperational(f: Formulation): boolean {
  return !f.archivedAt && f.adoptedRevisionId !== null;
}

/**
 * The Mep compatibility rule (D100, D-3): a formulation imported from Mep whose
 * development wasn't recorded may resolve automatically, because its adopted
 * revision is Mep's current saved version, which is what Mep used. Not when
 * Mep recorded it as an idea. This is a migration exception only: it never
 * makes not-recorded development "established" for anything made in Gus.
 */
export function mepCompatible(f: Formulation): boolean {
  return f.development === null && f.legacy !== null && f.legacy.sourceCategory !== 'idea';
}

/** Eligible for automatic resolution (tiers 2 and 4). */
export function isAutoEligible(f: Formulation): boolean {
  if (!isOperational(f) || f.development === 'experimental') return false;
  return f.development === 'established' || mepCompatible(f);
}

/** Which formulation of `preparationId` is in force, for the contexts given (most specific first). */
export function resolveInForce(preparationId: Id, contexts: readonly (Id | null)[], data: InForceData): InForce {
  const own = data.formulations.filter((f) => f.preparationId === preparationId && !f.archivedAt);
  if (own.length === 0) return { status: 'none' };
  const operational = own.filter(isOperational);
  const eligible = operational.filter(isAutoEligible);
  const ordered = contexts.length ? contexts : [null];
  let reason: 'several' | 'none-eligible' = 'none-eligible';
  for (const contextId of ordered) {
    if (contextId !== null) {
      const choice = data.choices.find((c) => c.contextKind === 'kitchen' && c.contextId === contextId && c.preparationId === preparationId);
      if (choice && operational.some((f) => f.id === choice.formulationId)) return { status: 'resolved', formulationId: choice.formulationId, via: 'choice', contextId };
    }
    const here = contextId === null ? [] : eligible.filter((f) => f.kitchenId === contextId);
    const candidates = here.length > 0 ? here : eligible.filter((f) => f.restriction === 'personal');
    if (candidates.length === 1) return { status: 'resolved', formulationId: candidates[0]!.id, via: 'single-candidate', contextId };
    if (candidates.length > 1 && contextId === ordered[0]) reason = 'several';
  }
  const contextId = ordered[0] ?? null;
  const suggestion = data.suggestions.find((s) => s.preparationId === preparationId && s.contextId === contextId && operational.some((f) => f.id === s.formulationId));
  return { status: 'unresolved', reason, candidates: operational.map((f) => f.id), suggestionId: suggestion?.formulationId ?? null, contextId };
}

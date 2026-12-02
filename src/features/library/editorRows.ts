/**
 * Shared by the ingredient and method editors (S2, S2.1).
 * - `baseIndex`: each element as it is in the draft's base revision, for identity
 *   judgements (§4.6) while the chef types.
 * - `useRowKeys`: stable keys for rows whose element id changes (a replaced line, or
 *   the always-ready row becoming an ingredient), so the same input element, and its
 *   focus, carries on.
 */

import { useRef } from 'preact/hooks';
import type { FormulationRevision, IngredientLine, MethodStep } from '../../domain/culinary/types';

export function baseIndex(base: FormulationRevision | null) {
  const lines = new Map<string, IngredientLine>();
  const steps = new Map<string, MethodStep>();
  for (const g of base?.content.groups ?? []) for (const l of g.lines) lines.set(l.id, l);
  for (const s of base?.content.steps ?? []) steps.set(s.id, s);
  return { lines, steps };
}

export function useRowKeys() {
  const keys = useRef(new Map<string, string>());
  return {
    key: (id: string) => {
      if (!keys.current.has(id)) keys.current.set(id, id);
      return keys.current.get(id)!;
    },
    /** `to` takes over `from`'s key (a replaced element, same row). */
    carry: (from: string, to: string) => {
      if (from !== to) keys.current.set(to, keys.current.get(from) ?? from);
    },
    /** `id` takes a given key (the ready row that became this line). */
    assign: (id: string, key: string) => {
      keys.current.set(id, key);
    },
  };
}

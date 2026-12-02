/**
 * Reading a formulation's method and guidance (S2): numbered steps, each with
 * its cues beneath (D129: signs it's working, ready when, watch out for), then
 * "Done when" and "Storage and use" (DECISION 78). Used by the recipe page and
 * by the editor's preview, so a draft reads exactly as it will once adopted.
 * Reading only: no inputs.
 */

import type { FormulationContent, MethodStep } from '../../domain/culinary/types';
import { CUE_TEXT } from './words';

export function MethodSteps({ steps }: { steps: readonly MethodStep[] }) {
  return (
    <ol class="method-steps" role="list">
      {steps.map((s) => (
        <li key={s.id}>
          {s.text}
          {(s.cues ?? []).length > 0 && (
            <dl class="step-cues">
              {(s.cues ?? []).map((c) => (
                <div key={c.id} class="step-cues__cue" data-kind={c.kind}>
                  <dt>{CUE_TEXT[c.kind]}</dt>
                  <dd>{c.text}</dd>
                </div>
              ))}
            </dl>
          )}
        </li>
      ))}
    </ol>
  );
}

/** "Done when" and "Storage and use", when recorded. */
export function GuidanceSections({ content, level = 4 }: { content: FormulationContent; level?: 3 | 4 }) {
  const H = level === 3 ? 'h3' : 'h4';
  return (
    <>
      {content.doneWhen.length > 0 && (
        <div class="recipe__guidance">
          <H class="recipe__label">Done when</H>
          <ul class="guidance-list" role="list">
            {content.doneWhen.map((g) => (
              <li key={g.id}>{g.text}</li>
            ))}
          </ul>
        </div>
      )}
      {content.storageAndUse.length > 0 && (
        <div class="recipe__guidance">
          <H class="recipe__label">Storage and use</H>
          <ul class="guidance-list" role="list">
            {content.storageAndUse.map((g) => (
              <li key={g.id}>{g.text}</li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

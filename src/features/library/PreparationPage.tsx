/**
 * A preparation, read (S1): its formulations with their independent
 * dimensions, which one is in force in the current kitchen (and the
 * deliberate "Use this one in [kitchen]"), the adopted revision as a recipe
 * with working quantities, nested preparations, method, allergens, revision
 * history and where it's used. Reading pages hold no inputs (Mep's rule, kept).
 *
 * Tap counts: open a preparation from the Library list = 1; scale ×2 = +1;
 * see what's in a nested preparation = +1; choose the formulation in force = +1.
 */

import { useState } from 'preact/hooks';
import { notebook } from '../../app/notebook';
import { chooseFormulation } from '../../data/culinary';
import { isOperational } from '../../domain/formulations/inForce';
import { preparationView } from '../../data/library';
import type { WalkedLine } from '../../domain/formulations/walk';
import { displayQuantity } from '../../domain/quantity/format';
import { useLiveQuery } from '../../ui/hooks/useLiveQuery';
import { Notice } from '../../ui/primitives/Page';
import { AllergenSummary } from './AllergenSummary';
import { CHANGE_KIND_TEXT, formatDate, MEP_CATEGORY_TEXT, PERSONAL_PRACTICE_TEXT, RESTRICTION_TEXT, SCALE_NOTE_TEXT, UNSCALED_TEXT } from './words';

export const FACTORS: [number, string][] = [
  [0.5, '×½'],
  [1, '×1'],
  [2, '×2'],
  [4, '×4'],
];

/**
 * "200g" → 200 and g; "1½ l" → 1½ and l; "6 cloves" → 6 and cloves. For the refined
 * preview's typography only: the text read aloud and copied stays the same.
 */
export function splitQuantity(display: string): { amount: string; unit: string } | null {
  const m = /^((?:approx\s+)?[\d½¼¾⅓⅔⅛.,–-]+(?:\s*[–-]\s*[\d½¼¾⅓⅔⅛.,]+)?)\s*(.*)$/.exec(display);
  return m ? { amount: m[1]!, unit: m[2] ?? '' } : null;
}

function Quantity({ display, refined }: { display: string; refined: boolean }) {
  const text = display === 'not recorded' ? '—' : display;
  const parts = refined ? splitQuantity(text) : null;
  if (!parts || !parts.unit) return <>{text}</>;
  return (
    <>
      <span class="quantity__amount">{parts.amount}</span>
      <span class="quantity__unit">{parts.unit}</span>
    </>
  );
}

export function LineRows({ lines, names, depth = 0, refined = false }: { lines: readonly WalkedLine[]; names: Record<string, string>; depth?: number; refined?: boolean }) {
  return (
    <>
      {lines.map((walked) => {
        const t = walked.line.target;
        const name = t.kind === 'unresolved' ? t.text || 'Not linked to an ingredient' : (names[t.kind === 'ingredient' ? t.ingredientId : t.preparationId] ?? 'Missing');
        const href = t.kind === 'ingredient' ? `/library/ingredient/${t.ingredientId}` : t.kind === 'preparation' ? `/library/preparation/${t.preparationId}` : null;
        const note = walked.unscaled ? UNSCALED_TEXT[walked.unscaled] : walked.working.note ? SCALE_NOTE_TEXT[walked.working.note] : '';
        const uncertain = walked.line.uncertainties.some((u) => u.kind === 'ambiguous-basis') ? 'weighed before or after? not recorded' : '';
        const nested = walked.nested;
        return (
          <li key={walked.path.join('/')} class="recipe-line" data-depth={depth}>
            <span class="recipe-line__quantity">
              <Quantity display={walked.working.display} refined={refined} />
            </span>
            <span class="recipe-line__what">
              {href ? <a href={href}>{name}</a> : <span>{name}</span>}
              {walked.line.state && <span class="recipe-line__state">, {walked.line.state}</span>}
              {[note, uncertain].filter(Boolean).map((n) => (
                <span key={n} class="recipe-line__note">
                  {n}
                </span>
              ))}
              {nested && nested.status !== 'resolved' && (
                <span class="recipe-line__note recipe-line__note--limit">
                  {nested.status === 'unresolved' ? 'formulation not chosen for this kitchen' : nested.status === 'cycle' ? `uses itself (${nested.trail.join(' → ')})` : nested.status === 'none' ? 'no formulation recorded' : 'nothing recorded'}
                </span>
              )}
              {nested && nested.status === 'resolved' && nested.lines.length > 0 && (
                <details class="recipe-line__nested">
                  <summary>What goes in{nested.factor !== null ? '' : ` (${UNSCALED_TEXT[nested.unscaled ?? 'quantity-not-calculable']})`}</summary>
                  <ul class="recipe-lines" role="list">
                    <LineRows lines={nested.lines} names={names} depth={depth + 1} refined={refined} />
                  </ul>
                </details>
              )}
            </span>
          </li>
        );
      })}
    </>
  );
}

export function PreparationPage({ id, kitchenId, kitchenName, query }: { id: string; kitchenId: string | null; kitchenName: string | null; query: Record<string, string> }) {
  const factor = Number(query.x ?? '1') || 1;
  const view = useLiveQuery(() => preparationView(notebook, id, kitchenId, { formulationId: query.f ?? null, revisionId: query.r ?? null, factor }), [id, kitchenId, query.f, query.r, factor]);
  const [status, setStatus] = useState<string | null>(null);
  if (view === undefined) return <p>Opening…</p>;
  if (view === null) return <Notice tone="warning">This preparation isn’t in the notebook.</Notice>;

  const reading = view.reading;
  const here = (params: Record<string, string | number | null>) => {
    const next = { f: query.f ?? null, r: query.r ?? null, x: factor === 1 ? null : factor, ...params };
    const search = Object.entries(next)
      .filter(([, v]) => v !== null && v !== undefined)
      .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
      .join('&');
    return `/library/preparation/${id}${search ? `?${search}` : ''}`;
  };
  const inForceId = view.inForce.status === 'resolved' ? view.inForce.formulationId : null;
  const choose = async () => {
    if (!kitchenId || !reading) return;
    await chooseFormulation(notebook, kitchenId, id, reading.formulation.id);
    setStatus(`In force in ${kitchenName} from now on.`);
  };
  const yieldText = view.revision?.yield ? displayQuantity({ name: '', state: null, basis: null, quantity: view.revision.yield.quantity, reference: null, uncertainties: [] }) : null;

  return (
    <article class="flow record" aria-labelledby="record-name">
      <header class="record__header">
        <p class="record__kind">Preparation{view.preparation.type ? ` · ${view.preparation.type}` : ''}</p>
        <h2 id="record-name" class="record__name">
          {view.preparation.name}
        </h2>
        {view.preparation.aliases.length > 0 && <p class="text-muted">Also called {view.preparation.aliases.join(', ')}</p>}
      </header>

      <section class="flow" aria-labelledby="formulations">
        <h3 id="formulations" class="section-label">
          Formulations
        </h3>
        {view.formulations.length === 0 && <p>No formulation recorded yet.</p>}
        <ul class="formulation-list" role="list">
          {view.formulations.map((s) => {
            const f = s.formulation;
            const isReading = reading?.formulation.id === f.id;
            return (
              <li key={f.id}>
                <a class="formulation-card" href={here({ f: f.id, r: null })} aria-current={isReading ? 'true' : undefined}>
                  <span class="formulation-card__name">{f.name || s.kitchenName || (f.personalPractice === true ? 'Your practice' : 'Formulation')}</span>
                  <span class="formulation-card__facts">
                    {[
                      s.kitchenName ? `Kitchen: ${s.kitchenName}` : 'No kitchen',
                      RESTRICTION_TEXT[f.restriction],
                      f.personalPractice === true ? PERSONAL_PRACTICE_TEXT.yes : f.personalPractice === false ? PERSONAL_PRACTICE_TEXT.no : null,
                      ...s.sources.map((src) => `Source: ${src.title}`),
                      ...s.labels,
                      f.development ? (f.development === 'experimental' ? 'Experimental' : 'Established') : null,
                      f.legacy?.sourceCategory ? `Recorded in Mep as ${MEP_CATEGORY_TEXT[f.legacy.sourceCategory]}` : null,
                      f.derivedFrom ? 'A copy of another formulation' : null,
                      f.adoptedRevisionId ? null : 'No adopted revision',
                      inForceId === f.id && kitchenName ? `In force in ${kitchenName}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
        {view.inForce.status === 'unresolved' && (
          <Notice tone="warning">
            {!kitchenName
              ? 'Choose a kitchen to see which formulation is in force.'
              : view.inForce.reason === 'several'
                ? `No formulation is in force in ${kitchenName} yet: there’s more than one that could be.`
                : view.inForce.candidates.length > 0
                  ? `No formulation is in force in ${kitchenName}: none can be used here automatically. Choose one to use it here.`
                  : `No formulation is in force in ${kitchenName}: none has an adopted revision yet.`}
            {view.inForce.suggestionId &&
              (view.inForce.suggestionId === reading?.formulation.id
                ? ' Mep used this one here; that’s only a suggestion.'
                : ` Mep used ${view.formulations.find((s) => s.formulation.id === (view.inForce as { suggestionId: string }).suggestionId)?.kitchenName ?? 'another one'}’s; that’s only a suggestion.`)}
          </Notice>
        )}
        {kitchenId && reading && inForceId !== reading.formulation.id && isOperational(reading.formulation) && (
          <p>
            <button type="button" class="button" onClick={() => void choose()}>
              Use this one in {kitchenName}
            </button>
          </p>
        )}
        {kitchenId && reading && !isOperational(reading.formulation) && !reading.formulation.archivedAt && (
          <p class="text-muted">This formulation can be read, but it can’t be used in {kitchenName} until a revision of it is adopted.</p>
        )}
        {status && <Notice tone="success">{status}</Notice>}
      </section>

      {reading && view.revision && (
        <section class="flow" aria-labelledby="recipe">
          <h3 id="recipe" class="section-label">
            Recipe{yieldText ? ` · makes ${yieldText}` : ''}
          </h3>
          {!view.isAdoptedRevision &&
            (reading.formulation.adoptedRevisionId ? (
              <Notice tone="info">
                You’re reading revision {view.revision.number}, an earlier one. <a href={here({ r: null })}>Read the current one</a>.
              </Notice>
            ) : (
              <Notice tone="info">No revision of this formulation is adopted. You’re reading revision {view.revision.number}, as saved.</Notice>
            ))}
          {view.revision.yield?.provenance === 'mep-variation-level' && <p class="text-muted">Yield from Mep, which recorded it for the recipe rather than each version.</p>}
          <div class="cluster scale-control" role="group" aria-label="Working quantities">
            {FACTORS.map(([value, label]) => (
              <a key={value} class="button" href={here({ x: value === 1 ? null : value })} aria-current={factor === value ? 'true' : undefined}>
                {label}
              </a>
            ))}
          </div>
          {factor !== 1 && <p class="text-muted">Working quantities at {FACTORS.find(([v]) => v === factor)?.[1] ?? `×${factor}`}; times and temperatures aren’t scaled.</p>}
          {view.walk && view.walk.lines.length > 0 ? (
            <ul class="recipe-lines" role="list" aria-label="Ingredients">
              <LineRows lines={view.walk.lines} names={view.names} />
            </ul>
          ) : (
            <p>No ingredients recorded.</p>
          )}
          {view.revision.content.steps.length > 0 && (
            <>
              <h3 class="section-label">Method</h3>
              <ol class="method-steps">
                {view.revision.content.steps.map((s) => (
                  <li key={s.id}>{s.text}</li>
                ))}
              </ol>
            </>
          )}
        </section>
      )}

      {view.allergens && (
        <section class="flow" aria-labelledby="allergens">
          <h3 id="allergens" class="section-label">
            Allergens{kitchenName ? ` in ${kitchenName}` : ''}
          </h3>
          <AllergenSummary allergens={view.allergens} />
        </section>
      )}

      {reading && !view.revision && (
        <section class="flow" aria-labelledby="recipe">
          <h3 id="recipe" class="section-label">
            Recipe
          </h3>
          <p>Nothing has been recorded for this formulation yet.</p>
        </section>
      )}

      {reading && reading.revisions.length > 0 && (
        <section class="flow" aria-labelledby="history">
          <h3 id="history" class="section-label">
            Revisions
          </h3>
          <ul class="history-list" role="list">
            {reading.revisions.map((r) => (
              <li key={r.id}>
                <a href={here({ r: r.id === reading.formulation.adoptedRevisionId ? null : r.id })} aria-current={view.revision?.id === r.id ? 'true' : undefined}>
                  Revision {r.number}
                </a>{' '}
                · {CHANGE_KIND_TEXT[r.changeKind]} · {r.changeKind === 'import' ? `saved in Mep ${formatDate(r.adoptedAt)}` : formatDate(r.adoptedAt)}
                {r.id === reading.formulation.adoptedRevisionId ? (r.changeKind === 'import' ? ' · current, carried over from Mep' : ' · current') : ''}
                {r.changeNote ? ` · ${r.changeNote}` : ''}
              </li>
            ))}
          </ul>
        </section>
      )}

      {view.usedIn.length > 0 && (
        <section class="flow" aria-labelledby="used-in">
          <h3 id="used-in" class="section-label">
            Used in
          </h3>
          <ul class="link-list" role="list">
            {view.usedIn.map((u) => (
              <li key={`${u.kind}-${u.id}`}>
                <a href={u.kind === 'dish' ? `/library/dish/${u.id}` : `/library/preparation/${u.preparationId}`}>{u.name}</a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {view.legacyNotes.length > 0 && (
        <p class="text-muted">
          Mep had more about this formulation than Gus shows yet. <a href="/settings/from-mep">See what came from Mep</a>.
        </p>
      )}
    </article>
  );
}

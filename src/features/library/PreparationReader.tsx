/**
 * A preparation, read: the refined editorial composition (S1.1 preview A′,
 * testing builds only; LibraryScreen chooses it through refinedPresentation()).
 * Same data, same rules and same actions as PreparationPage; only the
 * composition differs:
 * - identity first: name, then one summary line (yield, what's in force here);
 * - formulations as a compact chooser: each says only what tells it apart, the
 *   one in force carries a badge, the one being read is the selected row; the
 *   full metadata is in one "About this formulation" disclosure, not on every row;
 * - the recipe as ingredients and method, set side by side where there's room
 *   (a container query in the preview stylesheet), quantities set apart from units.
 *
 * Tap counts: as PreparationPage (open = 1, ×2 = +1, nested = +1, choose = +1);
 * "About this formulation" = +1 when wanted.
 */

import { useState } from 'preact/hooks';
import { notebook } from '../../app/notebook';
import { chooseFormulation } from '../../data/culinary';
import { preparationView, type FormulationSummary } from '../../data/library';
import { isOperational } from '../../domain/formulations/inForce';
import { displayQuantity } from '../../domain/quantity/format';
import { useLiveQuery } from '../../ui/hooks/useLiveQuery';
import { Icon } from '../../ui/primitives/Icon';
import { Notice } from '../../ui/primitives/Page';
import { AllergenSummary } from './AllergenSummary';
import { FACTORS, LineRows } from './PreparationPage';
import { CHANGE_KIND_TEXT, formatDate, MEP_CATEGORY_TEXT, PERSONAL_PRACTICE_TEXT, RESTRICTION_TEXT } from './words';

/** The name a formulation goes by. */
function labelOf(s: FormulationSummary): string {
  return s.formulation.name || s.kitchenName || (s.formulation.personalPractice === true ? 'Your practice' : 'Formulation');
}

/** Only what tells this formulation apart from the others, in a few words. */
function distinguishing(s: FormulationSummary, all: FormulationSummary[]): string {
  const f = s.formulation;
  const parts: string[] = [];
  if (s.kitchenName && labelOf(s) !== s.kitchenName) parts.push(s.kitchenName);
  if (!s.kitchenName && all.some((o) => o.kitchenName)) parts.push('No kitchen');
  if (f.personalPractice === true && labelOf(s) !== 'Your practice') parts.push('your practice');
  if (f.development === 'experimental') parts.push('experimental');
  if (!f.adoptedRevisionId) parts.push('no adopted revision');
  if (f.derivedFrom) parts.push('a copy');
  if (parts.length === 0 && f.legacy?.sourceCategory) parts.push(`recorded in Mep as ${MEP_CATEGORY_TEXT[f.legacy.sourceCategory]}`);
  return parts.join(' · ');
}

export function PreparationReader({ id, kitchenId, kitchenName, query }: { id: string; kitchenId: string | null; kitchenName: string | null; query: Record<string, string> }) {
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
  const inForce = view.formulations.find((s) => s.formulation.id === inForceId) ?? null;
  const choose = async () => {
    if (!kitchenId || !reading) return;
    await chooseFormulation(notebook, kitchenId, id, reading.formulation.id);
    setStatus(`In force in ${kitchenName} from now on.`);
  };
  const yieldText = view.revision?.yield ? displayQuantity({ name: '', state: null, basis: null, quantity: view.revision.yield.quantity, reference: null, uncertainties: [] }) : null;
  const several = view.formulations.length > 1;
  const summary = [
    yieldText ? `Makes ${yieldText}` : null,
    kitchenName
      ? inForce
        ? several
          ? `In force in ${kitchenName}: ${labelOf(inForce) === kitchenName ? 'its own formulation' : labelOf(inForce)}`
          : `In force in ${kitchenName}`
        : `Nothing in force in ${kitchenName} yet`
      : null,
  ].filter(Boolean);
  const f = reading?.formulation;

  return (
    <article class="flow record record--refined" aria-labelledby="record-name">
      <header class="record__header">
        <p class="record__kind">Preparation{view.preparation.type ? ` · ${view.preparation.type}` : ''}</p>
        <h2 id="record-name" class="record__name">
          {view.preparation.name}
        </h2>
        {view.preparation.aliases.length > 0 && <p class="text-muted">Also called {view.preparation.aliases.join(', ')}</p>}
        {summary.length > 0 && <p class="record__summary">{summary.join(' · ')}</p>}
      </header>

      <section class="flow formulations" aria-labelledby="formulations">
        <h3 id="formulations" class="section-label">
          {several ? `Formulations · ${view.formulations.length}` : 'Formulation'}
        </h3>
        {view.formulations.length === 0 && <p>No formulation recorded yet.</p>}
        <ul class="formulation-list" role="list">
          {view.formulations.map((s) => {
            const isReading = reading?.formulation.id === s.formulation.id;
            const facts = distinguishing(s, view.formulations);
            return (
              <li key={s.formulation.id}>
                <a class="formulation-card" href={here({ f: s.formulation.id, r: null })} aria-current={isReading ? 'true' : undefined}>
                  <span class="formulation-card__name">{labelOf(s)}</span>
                  {facts && <span class="formulation-card__facts">{facts}</span>}
                  {several && inForceId === s.formulation.id && kitchenName && (
                    <span class="formulation-card__badge">
                      <Icon name="check" />
                      In force in {kitchenName}
                    </span>
                  )}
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
          <p class="formulations__action">
            <button type="button" class="button" onClick={() => void choose()}>
              Use this one in {kitchenName}
            </button>
          </p>
        )}
        {kitchenId && reading && !isOperational(reading.formulation) && !reading.formulation.archivedAt && (
          <p class="text-muted">This formulation can be read, but it can’t be used in {kitchenName} until a revision of it is adopted.</p>
        )}
        {status && <Notice tone="success">{status}</Notice>}
        {reading && f && (
          <details class="formulation-about">
            <summary>About this formulation</summary>
            <dl class="formulation-about__list">
              <dt>Kitchen</dt>
              <dd>{reading.kitchenName ?? 'No kitchen'}</dd>
              <dt>Workplace status</dt>
              <dd>{RESTRICTION_TEXT[f.restriction]}</dd>
              <dt>Personal practice</dt>
              <dd>{f.personalPractice === true ? PERSONAL_PRACTICE_TEXT.yes : f.personalPractice === false ? PERSONAL_PRACTICE_TEXT.no : 'Not recorded'}</dd>
              <dt>Development</dt>
              <dd>{f.development === 'experimental' ? 'Experimental' : f.development === 'established' ? 'Established' : 'Not recorded'}</dd>
              {reading.sources.length > 0 && (
                <>
                  <dt>Source</dt>
                  <dd>{reading.sources.map((src) => src.title).join('; ')}</dd>
                </>
              )}
              {reading.labels.length > 0 && (
                <>
                  <dt>Labels</dt>
                  <dd>{reading.labels.join(', ')}</dd>
                </>
              )}
              {f.legacy?.sourceCategory && (
                <>
                  <dt>From Mep</dt>
                  <dd>Recorded as {MEP_CATEGORY_TEXT[f.legacy.sourceCategory]}</dd>
                </>
              )}
              {f.derivedFrom && (
                <>
                  <dt>Derivation</dt>
                  <dd>A copy of another formulation</dd>
                </>
              )}
            </dl>
          </details>
        )}
      </section>

      {reading && view.revision && (
        <section class="flow recipe" aria-labelledby="recipe">
          <div class="recipe__head">
            <h3 id="recipe" class="section-label">
              Recipe
            </h3>
            <div class="cluster scale-control" role="group" aria-label="Working quantities">
              {FACTORS.map(([value, label]) => (
                <a key={value} class="button" href={here({ x: value === 1 ? null : value })} aria-current={factor === value ? 'true' : undefined}>
                  {label}
                </a>
              ))}
            </div>
          </div>
          {!view.isAdoptedRevision &&
            (reading.formulation.adoptedRevisionId ? (
              <Notice tone="info">
                You’re reading revision {view.revision.number}, an earlier one. <a href={here({ r: null })}>Read the current one</a>.
              </Notice>
            ) : (
              <Notice tone="info">No revision of this formulation is adopted. You’re reading revision {view.revision.number}, as saved.</Notice>
            ))}
          {(factor !== 1 || view.revision.yield?.provenance === 'mep-variation-level') && (
            <p class="recipe__note">
              {[
                factor !== 1 ? `Working quantities at ${FACTORS.find(([v]) => v === factor)?.[1] ?? `×${factor}`}; times and temperatures aren’t scaled.` : null,
                view.revision.yield?.provenance === 'mep-variation-level' ? 'Yield from Mep, which recorded it for the recipe rather than each version.' : null,
              ]
                .filter(Boolean)
                .join(' ')}
            </p>
          )}
          <div class="recipe__body">
            <div class="recipe__ingredients">
              <h4 class="recipe__label">Ingredients</h4>
              {view.walk && view.walk.lines.length > 0 ? (
                <ul class="recipe-lines" role="list" aria-label="Ingredients">
                  <LineRows lines={view.walk.lines} names={view.names} refined />
                </ul>
              ) : (
                <p>No ingredients recorded.</p>
              )}
            </div>
            {view.revision.content.steps.length > 0 && (
              <div class="recipe__method">
                <h4 class="recipe__label">Method</h4>
                <ol class="method-steps" role="list">
                  {view.revision.content.steps.map((s) => (
                    <li key={s.id}>{s.text}</li>
                  ))}
                </ol>
              </div>
            )}
          </div>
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

      {view.allergens && (
        <section class="flow" aria-labelledby="allergens">
          <h3 id="allergens" class="section-label">
            Allergens{kitchenName ? ` in ${kitchenName}` : ''}
          </h3>
          <AllergenSummary allergens={view.allergens} />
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

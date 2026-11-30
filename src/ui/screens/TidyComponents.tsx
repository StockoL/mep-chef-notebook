/**
 * Library → ••• → Tidy one-ingredient components (Phase 13, DECISION 68).
 *
 * Components that are only an ingredient ("Basil": no method, one line of
 * basil), each with why it's offered. One tap per component, never "all":
 * "Use basil directly" turns its dish lines into ingredient lines (amounts,
 * order, prep notes and sections kept) and removes the component when
 * nothing else uses it, with Undo; "Keep as a component" hides it for good.
 */

import { useState } from 'preact/hooks';
import { getPlace } from '../../data/kitchens';
import { keepAsComponent, listTidyCandidates, undoTidy, useIngredientDirectly, type TidyCandidate } from '../../data/tidy';
import { exportBackup } from '../backupActions';
import { ScreenHeader } from '../components/ScreenHeader';
import { showMessage } from '../components/UndoBar';
import { useLiveQuery } from '../hooks/useLiveQuery';
import { paths } from '../router';
import { trackSave } from '../saveStatus';

export function TidyComponents() {
  const place = useLiveQuery(() => getPlace());
  const kitchenId = place?.kitchenId;
  const candidates = useLiveQuery(async () => (kitchenId ? listTidyCandidates(kitchenId) : []), [kitchenId]);
  const [busy, setBusy] = useState<string | null>(null);

  async function convert(c: TidyCandidate) {
    if (!kitchenId) return;
    setBusy(c.component.id);
    try {
      const result = await trackSave(useIngredientDirectly(c.component.id, kitchenId));
      const what = c.prepNote ? `${c.ingredientName.toLowerCase()}, ${c.prepNote}` : c.ingredientName.toLowerCase();
      const users = [
        result.dishLines ? `${result.dishLines} ${result.dishLines === 1 ? 'dish uses' : 'dishes use'}` : '',
        result.recipeLines ? `${result.recipeLines} recipe ${result.recipeLines === 1 ? 'line uses' : 'lines use'}` : '',
      ].filter(Boolean);
      const tail = result.removed ? '' : `. The component stays: ${result.stillUsedBy.join(', ')} still uses it`;
      showMessage(`${users.join(' and ')} ${what} directly now${tail}.`, () => undoTidy(result));
    } catch (error) {
      showMessage(error instanceof Error ? error.message : 'That couldn’t be tidied.');
    } finally {
      setBusy(null);
    }
  }

  const likely = candidates?.filter((c) => c.group === 'likely') ?? [];
  const check = candidates?.filter((c) => c.group === 'check') ?? [];

  return (
    <section class="flow">
      <ScreenHeader title="Tidy one-ingredient components" back={{ href: paths.library, label: 'Library' }} />
      <p class="field__hint">
        Components that are only an ingredient, with no method or history. Using the ingredient directly keeps each dish’s amounts, order and sections; a cut in the name
        (“Chopped parsley”) becomes the prep note. Anything with a method or a history is never listed.
      </p>
      <button class="button" type="button" onClick={exportBackup}>
        Export a backup first
      </button>
      {candidates?.length === 0 && (
        <div class="empty-state">
          <p>Nothing to tidy.</p>
        </div>
      )}
      {likely.length > 0 && <Rows items={likely} busy={busy} onConvert={convert} label={(c) => (c.prepNote ? `Use ${c.ingredientName.toLowerCase()}, ${c.prepNote}` : `Use ${c.ingredientName.toLowerCase()} directly`)} />}
      {check.length > 0 && (
        <>
          <h2 class="section-label">Sounds made here: check these</h2>
          <p class="field__hint">Empty components whose name sounds like something you make. If you buy it in, use it as an ingredient; if you make it, keep it.</p>
          <Rows items={check} busy={busy} onConvert={convert} label={() => 'It’s bought in: use as an ingredient'} />
        </>
      )}
    </section>
  );
}

function Rows({ items, busy, onConvert, label }: { items: TidyCandidate[]; busy: string | null; onConvert: (c: TidyCandidate) => void; label: (c: TidyCandidate) => string }) {
  return (
    <ul class="row-list" role="list">
      {items.map((c) => (
        <li key={c.component.id}>
          <div class="list-row" data-static>
            <span class="list-row__main flow" style={{ '--flow-space': 'var(--space-2xs)' }}>
              <span class="list-row__title">{c.component.name}</span>
              <span class="list-row__meta">
                {c.reason}
                {c.stillUsedBy.length ? `; stays as a component for ${c.stillUsedBy.join(', ')}` : ''}
              </span>
              <span class="cluster" style={{ '--gutter': 'var(--space-2xs)' }}>
                <button class="button" type="button" disabled={busy === c.component.id} onClick={() => onConvert(c)}>
                  {label(c)}
                </button>
                <button
                  class="button"
                  type="button"
                  data-variant="ghost"
                  onClick={async () => {
                    await trackSave(keepAsComponent(c.component.id));
                    showMessage(`Keeping ${c.component.name} as a component.`);
                  }}
                >
                  Keep as a component
                </button>
              </span>
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}

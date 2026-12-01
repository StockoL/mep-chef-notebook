/**
 * Import from Mep (S1; GUS_MIGRATION §3, §8). The working notebook is replaced
 * only after the candidate is verified, and only with the chef's confirmation
 * when it already has records. The review afterwards is ordered by urgency.
 *
 * Tap counts: Settings → Import from Mep → choose the file = 3 (+1 to confirm replacing).
 */

import { useRef, useState } from 'preact/hooks';
import { importMepBackup, type ImportOutcome } from '../../app/migration/importMepBackup';
import { notebook } from '../../app/notebook';
import { useStored } from '../../ui/hooks/useStored';
import { Notice } from '../../ui/primitives/Page';

function created(report: Extract<ImportOutcome, { kind: 'imported' }>['report']): string {
  const c = report.created;
  return `${c.preparations ?? 0} preparations, ${c.formulations ?? 0} formulations, ${c.dishes ?? 0} dishes, ${c.ingredients ?? 0} ingredients, ${c.mediaRecords ?? 0} photos and recordings`;
}

export function MepImportSection() {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<ImportOutcome | { kind: 'failed'; message: string } | null>(null);
  const [kitchen, setKitchen] = useStored<string | null>('kitchen', null);

  const run = async (chosen: File, options: { replace?: boolean; again?: boolean } = {}) => {
    setBusy(true);
    setOutcome(null);
    try {
      const result = await importMepBackup(notebook, chosen, options);
      setOutcome(result);
      if (result.kind === 'imported' && result.report.place && !kitchen) setKitchen(result.report.place);
    } catch (error) {
      setOutcome({ kind: 'failed', message: error instanceof Error ? error.message : 'The import didn’t finish. Nothing was lost: your notebook is as it was.' });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <section class="flow settings-section" aria-labelledby="mep-import">
      <h2 id="mep-import" class="section-label">
        Import from Mep
      </h2>
      <p>Bring a Mep backup into Gus. Gus checks everything before changing your notebook, and keeps what it can’t use yet so nothing is lost.</p>
      <p>
        <button type="button" class="button" onClick={() => input.current?.click()} disabled={busy}>
          Choose a Mep backup
        </button>
        <input
          ref={input}
          type="file"
          accept=".zip,application/zip"
          class="visually-hidden"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const chosen = (e.currentTarget as HTMLInputElement).files?.[0];
            if (chosen) {
              setFile(chosen);
              void run(chosen);
            }
          }}
        />
      </p>
      <div aria-live="polite" class="flow">
        {busy && <Notice tone="info">Reading and checking the backup…</Notice>}
        {outcome?.kind === 'imported' && (
          <Notice tone="success">
            Imported: {created(outcome.report)}. {outcome.report.review.operational.length ? `${outcome.report.review.operational.length} things to review. ` : ''}
            <a href="/settings/from-mep">Read the import report</a>.
          </Notice>
        )}
        {outcome?.kind === 'already-imported' && file && (
          <Notice tone="info">
            This backup was already imported on {new Date(outcome.on).toLocaleDateString('en-GB')}.{' '}
            <button type="button" class="button" onClick={() => void run(file, { again: true, replace: true })}>
              Import it again
            </button>
          </Notice>
        )}
        {outcome?.kind === 'needs-confirmation' && file && (
          <div class="alert flow" data-variant="warning" role="status">
            <p>Your Gus notebook already has records. Importing replaces them with what’s in the backup. Gus keeps a checked copy of your current notebook until the import has finished, so nothing is lost if it fails.</p>
            <button type="button" class="button" data-variant="danger" onClick={() => void run(file, { replace: true })}>
              Replace with the Mep backup
            </button>
          </div>
        )}
        {outcome?.kind === 'refused' && <Notice tone="danger">Not imported: {outcome.message} Your notebook wasn’t changed.</Notice>}
        {outcome?.kind === 'failed' && <Notice tone="danger">{outcome.message}</Notice>}
      </div>
      <p>
        <a href="/settings/from-mep">What came from Mep</a>
      </p>
    </section>
  );
}

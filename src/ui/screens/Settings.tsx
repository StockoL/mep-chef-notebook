import { useState } from 'preact/hooks';
import { getBackupStatus, REMINDER_CHOICES, setReminderDays, type ReminderDays } from '../../data/backup';
import { exportForHandover, getHandover, lockThisCopy, unlockThisCopy } from '../../data/handover';
import { importData, ImportError } from '../../data/importData';
import { checkPersistence, getStorageEstimate, readMarker, writeMarker } from '../../data/storage';
import { chooseRecipeWorkplace, holdsRestricted, listWorkplaceReview, workplaceSummary, type ReviewItem } from '../../data/workplace';
import { exportBackup } from '../backupActions';
import { exportFileName } from '../../data/exportFormat';
import { saveFile } from '../saveFile';
import { Segmented } from '../components/Controls';
import { ScreenHeader } from '../components/ScreenHeader';
import { showMessage } from '../components/UndoBar';
import { formatDaysAgo } from '../format';
import { useLiveQuery } from '../hooks/useLiveQuery';
import { usePromise } from '../hooks/usePromise';
import { Icon } from '../icons';
import { isInstalled } from '../platform';
import { paths } from '../router';
import { trackSave } from '../saveStatus';
import { getTheme, setTheme, type ThemeChoice } from '../theme';

/** The chef's own lists, edited here (kitchen lists are in kitchen settings). */
const CHEF_LISTS = [
  { list: 'waste-reasons', label: 'Waste reasons' },
  { list: 'component-types', label: 'Component types' },
  { list: 'technique-categories', label: 'Technique categories' },
] as const;

/** App settings (F3, D1, D2; UX → App settings). */
export function Settings() {
  const backup = useLiveQuery(() => getBackupStatus());
  const [theme, setThemeState] = useState<ThemeChoice>(getTheme);

  function chooseTheme(choice: ThemeChoice) {
    setTheme(choice);
    setThemeState(choice);
  }

  async function onImport(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // so choosing the same file again still fires
    if (!file) return;
    // Replacing everything can't be undone, so this is the one place to confirm (UX rule 3).
    if (!confirm('Replace everything in Mep with this backup? What’s on this phone now will be lost.')) return;
    try {
      await importData(new Uint8Array(await file.arrayBuffer()));
      // Importing here makes this copy the live one (DECISION 71).
      const wasHandedOver = getHandover() !== null;
      unlockThisCopy();
      showMessage(wasHandedOver ? `Imported ${file.name}. This copy is live again.` : `Imported ${file.name}.`);
    } catch (error) {
      showMessage(error instanceof ImportError ? error.message : 'Import failed: the file couldn’t be read.');
    }
  }

  return (
    <section class="flow">
      <ScreenHeader title="App settings" />

      <section class="card" aria-labelledby="backup-title">
        <div class="card__body flow">
          <h2 class="section-label" id="backup-title">Backup</h2>
          <p>
            Your notebook is only on this phone.{' '}
            {backup?.lastBackupAt
              ? `Last backup ${formatDaysAgo(backup.daysSince ?? 0)}.`
              : 'It hasn’t been backed up yet.'}
          </p>
          <button class="button" type="button" data-variant="primary" onClick={exportBackup}>
            Back up now
          </button>
          <PrivateFileNote />
          <div class="flow" style={{ '--flow-space': 'var(--space-2xs)' }}>
            <p class="label">Remind me to back up</p>
            {backup && (
              <div class="fill-segments">
              <Segmented<ReminderDays>
                label="Remind me to back up"
                choices={REMINDER_CHOICES.map((days) => ({
                  value: days,
                  label: days === 1 ? 'Daily' : days === 7 ? 'Weekly' : `Every ${days} days`,
                }))}
                value={backup.everyDays}
                onChange={(days) => trackSave(setReminderDays(days))}
              />
              </div>
            )}
          </div>
          <label class="button">
            Import a backup…
            <input class="visually-hidden" type="file" accept=".zip,application/zip" onChange={onImport} />
          </label>
          <p class="field__hint">Importing replaces everything on this phone with the backup.</p>
        </div>
      </section>

      <MoveNotebook />

      <WorkplaceReview />

      <section class="card" aria-labelledby="appearance-title">
        <div class="card__body flow">
          <h2 class="section-label" id="appearance-title">Appearance</h2>
          <div class="fill-segments">
          <Segmented<ThemeChoice>
            label="Dark mode"
            choices={[
              { value: 'auto', label: 'Follow phone' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
            value={theme}
            onChange={chooseTheme}
          />
          </div>
          <p class="field__hint">
            Text size follows your phone: Settings → Display &amp; Brightness → Text Size.
          </p>
        </div>
      </section>

      <section class="flow" aria-labelledby="lists-title">
        <h2 class="section-label" id="lists-title">Your lists</h2>
        <ul class="row-list" role="list">
          {CHEF_LISTS.map(({ list, label }) => (
            <li key={list}>
              <a class="list-row" href={paths.settingsList(list)}>
                <span class="list-row__main">
                  <span class="list-row__title">{label}</span>
                </span>
                <Icon name="chevron-right" />
              </a>
            </li>
          ))}
        </ul>
        <p class="field__hint">A kitchen’s own lists (sections, services, equipment) are in its kitchen settings.</p>
        <ul class="row-list" role="list">
          <li>
            <a class="list-row" href={paths.wordList}>
              <span class="list-row__main">
                <span class="list-row__title">Step reader’s words</span>
                <span class="list-row__meta">Your corrections: what your words mean</span>
              </span>
              <Icon name="chevron-right" />
            </a>
          </li>
        </ul>
      </section>

      <StorageCheck />

      <p class="field__hint">
        About your data: everything stays on this phone. No account, no server. Mep {__APP_VERSION__}.
      </p>
    </section>
  );
}

/**
 * Backups and moves keep everything, workplace and not-yet-known material
 * included (DECISION 76): the file is for the chef's own storage and devices.
 * Gus can't see where the share sheet sends it, so it says so.
 */
const REVIEW_REASON: Record<ReviewItem['reason'], string> = {
  'restored-copy': 'A copy of a kitchen recipe. It was marked yours before; Mep now treats it as the kitchen’s.',
  'unknown-capture': 'Made from a note that isn’t marked yet, so it’s treated as the kitchen’s.',
};

/**
 * Recipes whose "whose is it" Mep chose for the chef (DECISION 76): copies
 * of workplace recipes restored by the v14 upgrade, and recipes sorted from
 * unmarked notes. One tap answers each; nothing here is ever loosened
 * without that tap. Hidden when the list is empty.
 */
function WorkplaceReview() {
  const items = useLiveQuery(() => listWorkplaceReview());
  if (!items?.length) return null;
  return (
    <section class="card" id="workplace-review" aria-labelledby="workplace-review-title">
      <div class="card__body flow">
        <h2 class="section-label" id="workplace-review-title">Whose is it: recipes to check</h2>
        <p class="field__hint">Until you choose, these stay out of anything shared.</p>
        <ul class="flow" role="list">
          {items.map((item) => (
            <li key={item.variation.id} class="flow" style={{ '--flow-space': 'var(--space-2xs)' }}>
              <a href={`${paths.component(item.variation.componentId)}?v=${item.variation.id}`}>
                {item.componentName}
                {item.variation.sourceDetail ? ` (${item.variation.sourceDetail})` : ''}
              </a>
              <p class="field__hint">{REVIEW_REASON[item.reason]}</p>
              <div class="cluster">
                <button class="button" type="button" onClick={() => trackSave(chooseRecipeWorkplace(item.variation.id, false))}>
                  Mine
                </button>
                <button class="button" type="button" onClick={() => trackSave(chooseRecipeWorkplace(item.variation.id, true))}>
                  The kitchen’s
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function PrivateFileNote() {
  const summary = useLiveQuery(() => workplaceSummary());
  if (!summary || !holdsRestricted(summary)) return null;
  return (
    <p class="field__hint">
      The file includes workplace material and notes not yet marked as yours. Keep it on your own devices or storage; it isn’t for sharing.
    </p>
  );
}

/**
 * "Move my notebook to another device" (DECISION 71): saves the whole
 * notebook as a file, then this copy goes read-only. Import the file on the
 * desktop (or the phone) and that copy is the live one. 2 taps plus saving.
 */
function MoveNotebook() {
  async function move() {
    if (!confirm('Move your notebook? Mep saves it as a file to import on the other device; this copy then becomes read-only until you bring it back.')) return;
    const saved = await saveFile(await exportForHandover(), exportFileName(), 'application/zip');
    if (!saved) {
      showMessage('Move cancelled: this copy is still the live one.');
      return;
    }
    await trackSave(lockThisCopy());
    showMessage('Saved. Import the file on the other device: this copy is now read-only.');
  }
  return (
    <section class="card" aria-labelledby="move-title">
      <div class="card__body flow">
        <h2 class="section-label" id="move-title">Phone and desktop</h2>
        <p>Your notebook lives on one device at a time. Move it to work at a desk, then move it back the same way.</p>
        <PrivateFileNote />
        <button class="button" type="button" onClick={move} disabled={getHandover() !== null}>
          Move my notebook to another device…
        </button>
      </div>
    </section>
  );
}

/**
 * Whether the phone has promised to keep Mep's data, and the test marker
 * (Phase 0: does the data survive days unused?).
 */
function StorageCheck() {
  // Asking writes the answer to settings, so it can't be a live query (those only read).
  const persistence = usePromise(() => checkPersistence());
  const estimate = usePromise(() => getStorageEstimate());
  const marker = useLiveQuery(() => readMarker());

  return (
    <section class="card" aria-labelledby="storage-title">
      <div class="card__body flow">
        <h2 class="section-label" id="storage-title">Storage</h2>
        <dl class="details-list">
          <dt>Opened from</dt>
          <dd>{isInstalled() ? 'Home Screen' : 'Browser tab'}</dd>
          <dt>Kept safe by the phone</dt>
          <dd>{persistence === undefined ? '…' : !persistence.supported ? 'Not supported' : persistence.persisted ? 'Yes' : 'No'}</dd>
          <dt>Space used</dt>
          <dd>{estimate ? formatBytes(estimate.usage) : 'Unknown'}</dd>
        </dl>
        {/* The Phase 0 persistence test: a developer tool, folded away (FEEL_PASS 8). */}
        <details class="developer">
          <summary class="developer__summary">Developer</summary>
          <dl class="details-list">
            <dt>Test marker</dt>
            <dd>{marker ? new Date(marker).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : 'Not written'}</dd>
          </dl>
          <button class="button" type="button" onClick={() => trackSave(writeMarker())}>
            Write test marker
          </button>
        </details>
      </div>
    </section>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
}

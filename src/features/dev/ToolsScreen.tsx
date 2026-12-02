/**
 * Testing tools for device checks (DEVICE_CHECKS.md), in non-production builds
 * only. Everything here uses synthetic data in the test notebook.
 * - Synthetic media, to fill the notebook to realistic sizes (V-2, V-9).
 * - Storage usage.
 * - Continuity probe P1 (CONTINUITY.md §8): PBKDF2 timing, and whether a
 *   non-extractable key survives closing and reopening the app.
 * - Interface previews (S1.1, temporary): the current S1 interface and three treatments.
 * - Screen diagnostics (temporary, DEVICE_CHECKS.md §6): what this installed copy
 *   runs and measures, for the portrait safe-area investigation.
 * The log at the foot collects results to copy into DEVICE_CHECKS.md §3.
 */

import { useState } from 'preact/hooks';
import { notebook } from '../../app/notebook';
import { getSetting, setSetting, tombstone } from '../../data/records';
import { addSyntheticMedia, removeSyntheticMedia, syntheticMediaSummary } from '../../data/testTools';
import { checkProbeKey, makeProbeKey, timePbkdf2, type ProbeKey } from '../../platform/cryptoProbe';
import { storageState } from '../../platform/storagePersistence';
import { Focused } from '../../ui/compositions/Compositions';
import { useLiveQuery } from '../../ui/hooks/useLiveQuery';
import { Notice, PageHeading } from '../../ui/primitives/Page';
import { chooseDiagnostics, choosePreview, clearInteractionRecords, currentPreview, FONT_LICENCES, interactionReport, previewDiagnostics, PREVIEWS } from './preview/preview';
import { readScreenDiagnostics } from './screenDiagnostics';

const PROBE_KEY = 'dev.continuityProbe';
const SIZES: [number, number, string][] = [
  [25, 1, '25 × 1 MB'],
  [100, 1, '100 × 1 MB'],
  [100, 10, '100 × 10 MB (1 GB)'],
];

function mb(bytes: number | null | undefined): string {
  return bytes == null ? 'not known' : `${(bytes / 1_000_000).toFixed(1)} MB`;
}

export function ToolsScreen() {
  const [busy, setBusy] = useState<string | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [refresh, setRefresh] = useState(0);
  const [screen, setScreen] = useState<string | null>(null);
  const [screenStatus, setScreenStatus] = useState('');
  const [timing, setTiming] = useState(() => interactionReport());
  const [timingStatus, setTimingStatus] = useState('');
  const diagnostics = previewDiagnostics();
  const synthetic = useLiveQuery(() => syntheticMediaSummary(notebook), []);
  const storage = useLiveQuery(() => storageState(), [refresh, synthetic?.count]);

  const note = (line: string) => setLog((lines) => [...lines, `${new Date().toLocaleTimeString('en-GB')} ${line}`]);

  const run = async (label: string, work: () => Promise<string>) => {
    setBusy(label);
    const start = performance.now();
    try {
      const result = await work();
      note(`${label}: ${result} (${((performance.now() - start) / 1000).toFixed(1)} s)`);
    } catch (error) {
      note(`${label}: FAILED: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setBusy(null);
      setRefresh((r) => r + 1);
    }
  };

  const copyLog = async () => {
    const text = [`Device: ${navigator.userAgent}`, `Build: ${__APP_VERSION__}`, ...log].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      note('Log copied.');
    } catch {
      note('Copying isn’t allowed here; select the log text instead.');
    }
  };

  const copyTiming = async () => {
    const text = interactionReport();
    setTiming(text);
    try {
      await navigator.clipboard.writeText(`Build: ${__GUS_BUILD__}
Device: ${navigator.userAgent}
Switches: ${JSON.stringify(previewDiagnostics())}
${text}`);
      setTimingStatus('Copied.');
    } catch {
      setTimingStatus('Copying isn’t allowed here; select the text instead.');
    }
  };

  const readScreen = async () => {
    setScreenStatus('');
    setScreen(await readScreenDiagnostics());
  };
  const copyScreen = async () => {
    if (!screen) return;
    try {
      await navigator.clipboard.writeText(screen);
      setScreenStatus('Copied.');
    } catch {
      setScreenStatus('Copying isn’t allowed here; select the text instead.');
    }
  };

  return (
    <Focused>
      <PageHeading title="Testing tools">Testing tools</PageHeading>
      <Notice tone="warning">For device checks only. Everything here is synthetic and stays in this test notebook.</Notice>

      <section class="flow settings-section" aria-labelledby="tools-preview" id="preview">
        <h2 id="tools-preview" class="section-label">
          Interface previews
        </h2>
        <p>The same notebook in each treatment, light and dark (follows the device). Choosing one reloads Gus. On the desk, add <code>?preview=a</code>, <code>b</code>, <code>c</code> or <code>current</code> to any address.</p>
        <fieldset class="preview-choice">
          <legend class="visually-hidden">Interface</legend>
          {PREVIEWS.map((p) => (
            <label key={p.id} class="preview-choice__option">
              <input type="radio" name="preview" value={p.id} checked={currentPreview() === p.id} onChange={() => choosePreview(p.id)} />
              <span>
                <span class="preview-choice__name">{p.name}</span>
                <span class="preview-choice__summary">{p.summary}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <fieldset class="preview-choice">
          <legend class="label">Performance investigation (reloads Gus)</legend>
          <label class="preview-choice__option">
            <input type="checkbox" checked={diagnostics.depth} onChange={(e) => chooseDiagnostics({ depth: e.currentTarget.checked })} />
            <span>
              <span class="preview-choice__name">Depth and controls</span>
              <span class="preview-choice__summary">Surfaces, elevation, segmented controls. Off: the treatment’s type and colour only.</span>
            </span>
          </label>
          <label class="preview-choice__option">
            <input type="checkbox" checked={diagnostics.motion} onChange={(e) => chooseDiagnostics({ motion: e.currentTarget.checked })} />
            <span>
              <span class="preview-choice__name">Interactions and motion</span>
              <span class="preview-choice__summary">Transitions between records, entrances, pressed-state easing.</span>
            </span>
          </label>
          <label class="preview-choice__option">
            <input type="checkbox" checked={diagnostics.still} onChange={(e) => chooseDiagnostics({ still: e.currentTarget.checked })} />
            <span>
              <span class="preview-choice__name">Motion off everywhere</span>
              <span class="preview-choice__summary">No transition or animation in any interface, Current S1 included.</span>
            </span>
          </label>
          <label class="preview-choice__option">
            <input type="checkbox" checked={diagnostics.transitions === 'original'} onChange={(e) => chooseDiagnostics({ transitions: e.currentTarget.checked ? 'original' : 'corrected' })} />
            <span>
              <span class="preview-choice__name">Original S1.1 transitions (fault reproduction)</span>
              <span class="preview-choice__summary">The first build’s view transitions, which waited about 4 s. Only to confirm the cause on a device.</span>
            </span>
          </label>
        </fieldset>
        <h3 class="section-label">Interaction timing</h3>
        <p>Every tap is timed in this copy of Gus, in any interface. Use the Library, then come back here to read and copy the timings.</p>
        <div class="cluster">
          <button type="button" class="button" onClick={() => setTiming(interactionReport())}>
            Show the timings
          </button>
          <button type="button" class="button" onClick={() => void copyTiming()}>
            Copy the timings
          </button>
          <button
            type="button"
            class="button"
            onClick={() => {
              clearInteractionRecords();
              setTiming('');
            }}
          >
            Clear
          </button>
        </div>
        <p aria-live="polite">{timingStatus}</p>
        <pre class="tools-log" tabIndex={0} aria-label="Interaction timings">
          {timing || 'No taps timed yet.'}
        </pre>
        <p class="text-muted">
          Font licences:{' '}
          {FONT_LICENCES.map((l, i) => (
            <span key={l.href}>
              {i > 0 && ', '}
              <a href={l.href}>{l.name}</a>
            </span>
          ))}
          .
        </p>
      </section>

      <section class="flow settings-section" aria-labelledby="tools-screen">
        <h2 id="tools-screen" class="section-label">
          Screen diagnostics
        </h2>
        <p>What this copy of Gus is running, and where the testing notice and header sit. Read it in portrait, copy it, and send it; then the same in landscape.</p>
        <div class="cluster">
          <button type="button" class="button" onClick={() => void readScreen()}>
            Read the screen
          </button>
          <button type="button" class="button" onClick={() => void copyScreen()} disabled={!screen}>
            Copy the diagnostics
          </button>
        </div>
        <p aria-live="polite">{screenStatus}</p>
        {screen && (
          <pre class="tools-log" tabIndex={0} aria-label="Screen diagnostics text">
            {screen}
          </pre>
        )}
      </section>

      <section class="flow settings-section" aria-labelledby="tools-media">
        <h2 id="tools-media" class="section-label">
          Synthetic media
        </h2>
        <p>
          {synthetic ? `${synthetic.count} synthetic files, ${mb(synthetic.bytes)}.` : 'Counting…'} Storage used: {mb(storage?.usage)} of {mb(storage?.quota)}
          {storage?.persisted ? ' (kept)' : ''}.
        </p>
        <div class="cluster">
          {SIZES.map(([count, size, label]) => (
            <button
              key={label}
              type="button"
              class="button"
              disabled={busy !== null}
              onClick={() =>
                void run(`Add ${label}`, async () => {
                  await addSyntheticMedia(notebook, count, size, (done) => setBusy(`Adding ${done} of ${count}`));
                  return 'added';
                })
              }
            >
              Add {label}
            </button>
          ))}
          <button type="button" class="button" disabled={busy !== null} onClick={() => void run('Remove synthetic media', async () => `${await removeSyntheticMedia(notebook)} removed`)}>
            Remove all synthetic media
          </button>
        </div>
      </section>

      <section class="flow settings-section" aria-labelledby="tools-probe">
        <h2 id="tools-probe" class="section-label">
          Continuity probe (P1)
        </h2>
        <p>Checks this device’s encryption: how long unlocking would take, and whether a protected key survives closing the app. Make the key, close Gus completely (swipe it away), reopen it, then check the key.</p>
        <div class="cluster">
          <button type="button" class="button" disabled={busy !== null} onClick={() => void run('PBKDF2 600,000 iterations', async () => `${Math.round(await timePbkdf2())} ms`)}>
            Time unlocking
          </button>
          <button
            type="button"
            class="button"
            disabled={busy !== null}
            onClick={() =>
              void run('Make and store a protected key', async () => {
                await setSetting(notebook, PROBE_KEY, await makeProbeKey());
                return 'stored';
              })
            }
          >
            Make and store a key
          </button>
          <button
            type="button"
            class="button"
            disabled={busy !== null}
            onClick={() =>
              void run('Check the stored key', async () => {
                const result = await checkProbeKey(await getSetting<ProbeKey | null>(notebook, PROBE_KEY, null));
                return `${result.ok ? 'PASS' : 'FAIL'}: ${result.detail}`;
              })
            }
          >
            Check the stored key
          </button>
          <button
            type="button"
            class="button"
            disabled={busy !== null}
            onClick={() =>
              void run('Remove the probe key', async () => {
                await tombstone(notebook, 'settings', PROBE_KEY);
                return 'removed';
              })
            }
          >
            Remove the key
          </button>
        </div>
      </section>

      <section class="flow settings-section" aria-labelledby="tools-log">
        <h2 id="tools-log" class="section-label">
          Results
        </h2>
        <p aria-live="polite">{busy ? `${busy}…` : 'Ready.'}</p>
        <pre class="tools-log" tabIndex={0} aria-label="Results log">
          {log.length ? log.join('\n') : 'Nothing yet.'}
        </pre>
        <button type="button" class="button" onClick={() => void copyLog()} disabled={log.length === 0}>
          Copy the results
        </button>
      </section>
    </Focused>
  );
}

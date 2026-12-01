/**
 * Reads a backup and restores it into an EMPTY database: in practice a
 * staging database (GUS_ARCHITECTURE §8.6). The working notebook is replaced
 * only after the candidate is verified, by the restore operation in src/app.
 *
 * Streaming: the zip is read in chunks (fflate's Unzip). Each file is checked
 * as it completes: the manifest first, then data.json against its hash and
 * counts, then every blob against its hash and size, written to the target as
 * it's verified. Nothing is trusted that hasn't been checked; any problem
 * stops the restore with a stated reason (BackupError), and the caller
 * discards the candidate.
 */

import { strFromU8, Unzip, UnzipInflate } from 'fflate';
import { rebuildIndexes } from '../indexes';
import { checkIntegrity } from '../integrity';
import { sha256Hex } from '../mediaStore';
import { RECORD_TABLES, SCHEMA_VERSION, type GusDatabase } from '../schema';
import { upgradeRows } from '../rowFixes';
import {
  BACKUP_FORMAT,
  BACKUP_FORMAT_VERSION,
  BackupError,
  DATA_FILE,
  MANIFEST_FILE,
  MEDIA_FOLDER,
  type BackupData,
  type BackupManifest,
} from './format';

export type BackupSource = Uint8Array | Blob | AsyncIterable<Uint8Array>;

export interface RestoreResult {
  manifest: BackupManifest;
  counts: Record<string, number>;
  mediaRestored: number;
}

const CHUNK = 1 << 20;

async function* chunks(source: BackupSource): AsyncIterable<Uint8Array> {
  if (source instanceof Uint8Array) {
    for (let i = 0; i < source.length; i += CHUNK) yield source.subarray(i, i + CHUNK);
  } else if (source instanceof Blob) {
    const reader = source.stream().getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      yield value;
    }
  } else {
    yield* source;
  }
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** Checks the manifest's own claims: format, versions, shape. */
function checkManifest(value: unknown): BackupManifest {
  const manifest = value as Partial<BackupManifest>;
  if (manifest?.format !== BACKUP_FORMAT) throw new BackupError('unknown-format', 'This file isn’t a Gus backup.');
  if (manifest.backupFormatVersion !== BACKUP_FORMAT_VERSION)
    throw new BackupError('unsupported-format-version', `Backup format ${String(manifest.backupFormatVersion)} isn’t supported by this version of Gus.`);
  if (typeof manifest.schemaVersion !== 'number' || manifest.schemaVersion > SCHEMA_VERSION)
    throw new BackupError('newer-schema', 'This backup was made by a newer version of Gus. Update Gus, then restore it.');
  if (!manifest.data?.sha256 || !Array.isArray(manifest.media) || !manifest.counts) throw new BackupError('malformed-data', 'The backup’s manifest is incomplete.');
  return manifest as BackupManifest;
}

export async function restoreBackup(target: GusDatabase, source: BackupSource, options: { newEpoch?: boolean } = {}): Promise<RestoreResult> {
  let existing = await target.blobs.count();
  for (const name of RECORD_TABLES) existing += await target.table(name).count();
  if (existing > 0) {
    throw new BackupError('target-not-empty', 'A backup is only restored into an empty notebook.');
  }

  let manifest: BackupManifest | null = null;
  let data: BackupData | null = null;
  const mediaSeen = new Set<string>();
  const completed: { name: string; bytes: Uint8Array }[] = [];
  let failure: Error | null = null;

  const unzip = new Unzip((file) => {
    const parts: Uint8Array[] = [];
    file.ondata = (error, chunk, final) => {
      if (error) {
        failure = new BackupError('not-a-backup', `The backup is damaged (${file.name}).`);
        return;
      }
      parts.push(chunk);
      if (final) completed.push({ name: file.name, bytes: concat(parts) });
    };
    file.start();
  });
  unzip.register(UnzipInflate);

  const handle = async ({ name, bytes }: { name: string; bytes: Uint8Array }) => {
    if (!manifest) {
      if (name !== MANIFEST_FILE) throw new BackupError('missing-manifest', 'The backup has no manifest at its start.');
      manifest = checkManifest(parseJson(bytes));
      return;
    }
    if (name === DATA_FILE) {
      if ((await sha256Hex(bytes)) !== manifest.data.sha256 || bytes.length !== manifest.data.size)
        throw new BackupError('data-hash-mismatch', 'The backup’s records don’t match its manifest: it may be damaged.');
      data = parseJson(bytes) as BackupData;
      if (!data?.notebook?.notebookId || !data.tables) throw new BackupError('malformed-data', 'The backup’s records are incomplete.');
      const unknown = Object.keys(data.tables).filter((t) => !(RECORD_TABLES as readonly string[]).includes(t));
      if (unknown.length) throw new BackupError('malformed-data', `The backup holds tables this Gus doesn’t know (${unknown.join(', ')}).`);
      for (const [table, count] of Object.entries(manifest.counts)) {
        const rows = (data.tables as Record<string, unknown[]>)[table];
        if (!Array.isArray(rows) || rows.length !== count) throw new BackupError('count-mismatch', `The backup’s ${table} don’t match its manifest.`);
      }
      return;
    }
    if (name.startsWith(MEDIA_FOLDER)) {
      const hash = name.slice(MEDIA_FOLDER.length);
      const expected = manifest.media.find((m) => m.hash === hash);
      if (!expected) throw new BackupError('unexpected-file', `The backup holds a file its manifest doesn’t list (${name}).`);
      if (bytes.length !== expected.size || (await sha256Hex(bytes)) !== hash)
        throw new BackupError('media-hash-mismatch', 'A photo or recording in the backup is damaged.');
      await target.blobs.put({ hash, blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: expected.type }), size: expected.size, type: expected.type, createdAt: new Date().toISOString() });
      mediaSeen.add(hash);
      return;
    }
    throw new BackupError('unexpected-file', `The backup holds a file Gus doesn’t know (${name}).`);
  };

  const drain = async () => {
    if (failure) throw failure;
    while (completed.length) await handle(completed.shift()!);
  };

  try {
    for await (const chunk of chunks(source)) {
      unzip.push(chunk, false);
      await drain();
    }
    unzip.push(new Uint8Array(0), true);
    await drain();
  } catch (error) {
    if (error instanceof BackupError) throw error;
    throw new BackupError('not-a-backup', 'This file isn’t a readable backup.');
  }

  const finalManifest = manifest as BackupManifest | null;
  const finalData = data as BackupData | null;
  if (!finalManifest) throw new BackupError('missing-manifest', 'This file isn’t a Gus backup.');
  if (!finalData) throw new BackupError('missing-data', 'The backup has no records.');
  const missing = finalManifest.media.filter((m) => !mediaSeen.has(m.hash));
  if (missing.length) throw new BackupError('media-missing', `${missing.length} photo or recording file(s) are missing from the backup.`);

  // A backup from an earlier schema gets the same row fixes as a database upgrade.
  const tables = Object.fromEntries(Object.entries(finalData.tables).map(([name, rows]) => [name, upgradeRows(name, rows ?? [], finalManifest.schemaVersion)]));

  // Records, then identity, in one transaction.
  const notebook = { ...finalData.notebook, epoch: options.newEpoch ? crypto.randomUUID() : finalData.notebook.epoch };
  await target.transaction('rw', [target.meta, ...RECORD_TABLES.map((name) => target.table(name))], async () => {
    for (const name of RECORD_TABLES) {
      const rows = tables[name];
      if (rows?.length) await target.table(name).bulkAdd(rows);
    }
    await target.meta.put({ key: 'notebook', value: notebook });
    // This installation's device identity is its own, never the backup's (CONTINUITY.md §4).
  });

  // Derived indexes are never in a backup: rebuilt from the records (§8.5).
  await rebuildIndexes(target);

  const problems = await checkIntegrity(target);
  if (problems.length) throw new BackupError('integrity', `The restored notebook failed its integrity check: ${problems[0]!.table} ${problems[0]!.problem}.`);

  return {
    manifest: finalManifest,
    counts: Object.fromEntries(Object.entries(finalData.tables).map(([table, rows]) => [table, (rows ?? []).length])),
    mediaRestored: mediaSeen.size,
  };
}

function parseJson(bytes: Uint8Array): unknown {
  try {
    return JSON.parse(strFromU8(bytes));
  } catch {
    throw new BackupError('malformed-data', 'Part of the backup isn’t readable.');
  }
}

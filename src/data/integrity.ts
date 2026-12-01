/**
 * The integrity checker (GUS_ARCHITECTURE §8.1). One checker, run after every
 * operation in tests, on import and restore candidates before they're
 * committed, and on demand. It reports problems; it never repairs. Later
 * slices add their tables' rules (typed references, cycles, adoption).
 */

import { sha256Hex } from './mediaStore';
import { RECORD_TABLES, TERMINAL_RUN_STATES, type GusDatabase, type MediaRecord, type NotebookMeta, type RecordBase } from './schema';

export interface IntegrityProblem {
  table: string;
  id: string;
  problem: string;
}

const RESTRICTIONS = new Set(['workplace', 'unknown', 'personal']);

/**
 * Checks the whole database. `deep` also re-hashes every blob (slower; used
 * on import and restore candidates).
 */
export async function checkIntegrity(db: GusDatabase, options: { deep?: boolean } = {}): Promise<IntegrityProblem[]> {
  const problems: IntegrityProblem[] = [];
  const report = (table: string, id: string, problem: string) => problems.push({ table, id, problem });

  const notebook = (await db.meta.get('notebook'))?.value as NotebookMeta | undefined;
  if (!notebook) report('meta', 'notebook', 'missing notebook identity');

  for (const name of RECORD_TABLES) {
    for (const record of (await db.table(name).toArray()) as RecordBase[]) {
      for (const problem of recordProblems(record)) report(name, record.id, problem);
    }
  }

  const blobs = new Map((await db.blobs.toArray()).map((b) => [b.hash, b]));
  for (const media of (await db.mediaRecords.toArray()) as MediaRecord[]) {
    const blob = blobs.get(media.blobHash);
    if (!blob) report('mediaRecords', media.id, `blob ${media.blobHash} is missing`);
    else if (blob.size !== media.size) report('mediaRecords', media.id, `size ${media.size} doesn't match its blob (${blob.size})`);
    if (!RESTRICTIONS.has(media.restriction)) report('mediaRecords', media.id, `unknown restriction "${media.restriction}"`);
    if (media.inherentlyWorkplace && media.restriction !== 'workplace') report('mediaRecords', media.id, 'label or sheet photo is not workplace');
  }

  for (const run of await db.runs.toArray()) {
    if (TERMINAL_RUN_STATES.includes(run.state)) continue;
    for (const hash of run.blobHashes) if (!blobs.has(hash)) report('runs', run.id, `unfinished run refers to missing blob ${hash}`);
  }

  if (options.deep) {
    for (const [hash, row] of blobs) {
      if (row.blob.size !== row.size) report('blobs', hash, 'stored size differs from the bytes');
      if ((await sha256Hex(await row.blob.arrayBuffer())) !== hash) report('blobs', hash, 'bytes don’t match their hash');
    }
  }
  return problems;
}

function recordProblems(record: RecordBase): string[] {
  const problems: string[] = [];
  if (!record.id) problems.push('no id');
  if (!record.aggregateId) problems.push('no aggregate');
  if (!record.createdAt || !record.updatedAt) problems.push('missing timestamps');
  if (!record.epoch) problems.push('no epoch');
  if (!record.dot?.deviceId || !(record.dot.counter > 0)) problems.push('no change dot');
  else if (record.vv?.[record.dot.deviceId] !== record.dot.counter) problems.push('version vector doesn’t include its own change');
  if (record.deletedAt && !record.deletedBy) problems.push('tombstone without the change that deleted it');
  if (!record.deletedAt && record.deletedBy) problems.push('deletedBy on a record that isn’t deleted');
  return problems;
}

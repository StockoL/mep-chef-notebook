/**
 * Backing up and checking backups (GUS_ARCHITECTURE §8.5–8.6, D118).
 *
 * - `backUpNotebook`: writes a complete backup. On the desk it streams to a
 *   file the chef chooses; elsewhere it's collected and downloaded.
 * - `verifyBackupFile`: re-reads a saved backup into a throwaway staging
 *   database and checks it completely: format, hashes, counts, integrity.
 *   A started download isn't proof a backup exists; this is.
 *
 * Replacing the working notebook from a backup (restore with a recovery copy,
 * a new epoch and a durable run record) is built with import and restore,
 * not in S0.
 */

import { stagingDatabaseName } from '../../config/deployment';
import { BackupError, backupFileName, type BackupManifest } from '../../data/backup/format';
import { restoreBackup, type RestoreResult } from '../../data/backup/restoreBackup';
import { backupToBlob, writeBackup } from '../../data/backup/writeBackup';
import { checkIntegrity } from '../../data/integrity';
import { GusDatabase } from '../../data/schema';
import { canStreamToFile, chooseFileToStream, downloadBlob } from '../../platform/files';
import { withLock } from '../../platform/locks';

export type BackupOutcome = { kind: 'saved'; manifest: BackupManifest; streamed: boolean } | { kind: 'cancelled' };

export async function backUpNotebook(db: GusDatabase, appVersion: string): Promise<BackupOutcome> {
  const problems = await checkIntegrity(db);
  if (problems.length) throw new Error(`The notebook failed its integrity check (${problems[0]!.table}: ${problems[0]!.problem}). Nothing was backed up.`);
  const name = backupFileName();
  if (canStreamToFile()) {
    const writer = await chooseFileToStream(name);
    if (!writer) return { kind: 'cancelled' };
    try {
      const manifest = await writeBackup(db, (chunk) => writer.write(chunk), { appVersion });
      await writer.close();
      return { kind: 'saved', manifest, streamed: true };
    } catch (error) {
      await writer.abort();
      throw error;
    }
  }
  const { blob, manifest } = await backupToBlob(db, { appVersion });
  downloadBlob(blob, name);
  return { kind: 'saved', manifest, streamed: false };
}

export type VerifyOutcome = { ok: true; result: RestoreResult } | { ok: false; problem: string; message: string };

/** Checks a saved backup end to end in a staging database, then throws the staging copy away. */
export async function verifyBackupFile(file: Blob): Promise<VerifyOutcome> {
  return withLock('notebook-write', async () => {
    const staging = new GusDatabase(stagingDatabaseName(`verify-${crypto.randomUUID()}`));
    try {
      await staging.open();
      const result = await restoreBackup(staging, file);
      const problems = await checkIntegrity(staging, { deep: true });
      if (problems.length) return { ok: false, problem: 'integrity', message: `${problems[0]!.table}: ${problems[0]!.problem}` };
      return { ok: true, result };
    } catch (error) {
      if (error instanceof BackupError) return { ok: false, problem: error.problem, message: error.message };
      throw error;
    } finally {
      staging.close();
      await GusDatabase.delete(staging.name);
    }
  });
}

/** Test helpers for the data layer. fake-indexeddb is loaded for every test (vite.config.ts → setupFiles). */

import { checkIntegrity } from './integrity';
import { ensureNotebook } from './records';
import { GusDatabase } from './schema';

/** A new, empty in-memory database with its notebook identity. Name starts `gus-unit-`. */
export async function freshDatabase(): Promise<GusDatabase> {
  const db = new GusDatabase(`gus-unit-${crypto.randomUUID()}`);
  await db.open();
  await ensureNotebook(db);
  return db;
}

/** An empty database without identity, as a staging target is. */
export async function emptyDatabase(): Promise<GusDatabase> {
  const db = new GusDatabase(`gus-unit-${crypto.randomUUID()}`);
  await db.open();
  return db;
}

/** Fails the test with the problems listed, if the database isn't sound. */
export async function expectIntegrity(db: GusDatabase): Promise<void> {
  const problems = await checkIntegrity(db, { deep: true });
  if (problems.length) throw new Error(`Integrity problems:\n${problems.map((p) => `  ${p.table} ${p.id}: ${p.problem}`).join('\n')}`);
}

/** A small synthetic "photo": bytes that differ per seed. */
export function syntheticImage(seed: number, size = 64): Blob {
  const bytes = new Uint8Array(size);
  bytes[0] = 0xff;
  bytes[1] = 0xd8;
  for (let i = 2; i < size; i++) bytes[i] = (seed * 31 + i * 7) % 256;
  return new Blob([bytes], { type: 'image/jpeg' });
}

import { afterEach, describe, expect, it } from 'vitest';
import { addMedia } from './mediaStore';
import type { GusDatabase } from './schema';
import { addSyntheticMedia, removeSyntheticMedia, syntheticMediaSummary } from './testTools';
import { expectIntegrity, freshDatabase, syntheticImage } from './testing';

let db: GusDatabase;
afterEach(async () => db?.delete());

describe('testing tools: synthetic media', () => {
  it('adds synthetic files and removes them completely, leaving everything else', async () => {
    db = await freshDatabase();
    const kept = await addMedia(db, syntheticImage(1), { restriction: 'personal' });
    await addSyntheticMedia(db, 3, 0.05);
    expect(await syntheticMediaSummary(db)).toEqual({ count: 3, bytes: 150_000 });
    await expectIntegrity(db);
    expect(await removeSyntheticMedia(db)).toBe(3);
    expect(await syntheticMediaSummary(db)).toEqual({ count: 0, bytes: 0 });
    expect(await db.mediaRecords.get(kept)).toBeDefined();
    expect(await db.blobs.count()).toBe(1);
    await expectIntegrity(db);
  });
});

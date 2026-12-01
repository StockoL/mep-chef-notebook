/**
 * D121 end to end, with real records: a notebook copied to a second device
 * through a backup, both edited offline, the edits compared. No sync engine:
 * this shows the metadata is enough to detect what S9 will have to reconcile.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { compareVersions } from '../domain/versions/versionVector';
import { restoreBackup } from './backup/restoreBackup';
import { backupToBlob } from './backup/writeBackup';
import { ensureNotebook, setSetting, tombstone } from './records';
import type { GusDatabase } from './schema';
import { emptyDatabase, expectIntegrity, freshDatabase } from './testing';

const opened: GusDatabase[] = [];
afterEach(async () => {
  await Promise.all(opened.splice(0).map((db) => db.delete()));
});

async function twoDevices() {
  const phone = await freshDatabase();
  opened.push(phone);
  await setSetting(phone, 'units', 'metric');
  const { blob } = await backupToBlob(phone, { appVersion: 'test' });
  const desk = await emptyDatabase();
  opened.push(desk);
  await restoreBackup(desk, blob);
  return { phone, desk };
}

describe('change metadata across devices (D121)', () => {
  it('the copy has its own device identity; its changes never reuse the original’s dots', async () => {
    const { phone, desk } = await twoDevices();
    const phoneDevice = (await ensureNotebook(phone)).device.deviceId;
    const deskDevice = (await ensureNotebook(desk)).device.deviceId;
    expect(deskDevice).not.toBe(phoneDevice);
    await setSetting(desk, 'units', 'imperial');
    const row = (await desk.settings.get('units'))!;
    expect(row.dot.deviceId).toBe(deskDevice);
    expect(Object.keys(row.vv).sort()).toEqual([deskDevice, phoneDevice].sort());
    await expectIntegrity(desk);
  });

  it('identical copies compare as the same version', async () => {
    const { phone, desk } = await twoDevices();
    expect(compareVersions((await desk.settings.get('units'))!.vv, (await phone.settings.get('units'))!.vv)).toBe('same');
  });

  it('a later edit on one device is simply newer', async () => {
    const { phone, desk } = await twoDevices();
    await setSetting(desk, 'units', 'imperial');
    expect(compareVersions((await desk.settings.get('units'))!.vv, (await phone.settings.get('units'))!.vv)).toBe('after');
  });

  it('edits on both devices while apart are detected as concurrent', async () => {
    const { phone, desk } = await twoDevices();
    await setSetting(phone, 'units', 'metric (g only)');
    await setSetting(desk, 'units', 'imperial');
    expect(compareVersions((await phone.settings.get('units'))!.vv, (await desk.settings.get('units'))!.vv)).toBe('concurrent');
  });

  it('a deletion on one device and an edit on the other are concurrent, not a silent win for either', async () => {
    const { phone, desk } = await twoDevices();
    await tombstone(phone, 'settings', 'units');
    await setSetting(desk, 'units', 'imperial');
    const deleted = (await phone.settings.get('units'))!;
    const edited = (await desk.settings.get('units'))!;
    expect(deleted.deletedAt).not.toBeNull();
    expect(deleted.deletedBy).toEqual(deleted.dot);
    expect(compareVersions(deleted.vv, edited.vv)).toBe('concurrent');
  });
});

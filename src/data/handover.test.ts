import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getBackupStatus } from './backup';
import { isReadOnlyError, type MepDatabase } from './db';
import { applyHandover, exportForHandover, getHandover, lockThisCopy, unlockThisCopy, type DeviceStore } from './handover';
import { importData } from './importData';
import { createKitchen } from './kitchens';
import { createComponent } from './library';
import { setSetting } from './settings';
import { freshDatabase } from './testing';

/** A stand-in for localStorage. */
function memoryStore(): DeviceStore {
  const items = new Map<string, string>();
  return { getItem: (k) => items.get(k) ?? null, setItem: (k, v) => void items.set(k, v), removeItem: (k) => void items.delete(k) };
}

let phone: MepDatabase;
let desk: MepDatabase;
beforeEach(async () => {
  phone = await freshDatabase();
  desk = await freshDatabase();
});
afterEach(async () => {
  await phone.delete();
  await desk.delete();
});

describe('handing the notebook over (DECISION 71)', () => {
  it('phone → desk → phone: one live copy at a time, nothing lost', async () => {
    const phoneStore = memoryStore();
    const deskStore = memoryStore();
    const kitchen = await createKitchen('Dumbleton Hall', phone);
    await createComponent('Beurre blanc', kitchen, phone);

    // Move to the desk: the file, then the phone locks.
    const file = await exportForHandover(phone);
    await lockThisCopy(phone, phoneStore);
    expect(getHandover(phoneStore)?.movedAt).toBeTruthy();
    expect((await getBackupStatus(new Date(), phone)).daysSince).toBe(0);
    await expect(createComponent('Jus', kitchen, phone)).rejects.toSatisfy(isReadOnlyError);
    await expect(phone.components.update((await phone.components.toArray())[0]!.id, { name: 'x' })).rejects.toSatisfy(isReadOnlyError);
    await expect(phone.components.delete((await phone.components.toArray())[0]!.id)).rejects.toSatisfy(isReadOnlyError);
    // The device's own settings still save (hints, reminders).
    await setSetting('hints.seen', ['x'], phone);

    // The desk takes it and edits.
    await importData(file, desk);
    expect(getHandover(deskStore)).toBeNull();
    await createComponent('Chicken jus', kitchen, desk);

    // Back to the phone: importing there makes it live again.
    const back = await exportForHandover(desk);
    await lockThisCopy(desk, deskStore);
    await importData(back, phone);
    unlockThisCopy(phone, phoneStore);
    expect(phone.readOnly).toBe(false);
    expect((await phone.components.toArray()).map((c) => c.name).sort()).toEqual(['Beurre blanc', 'Chicken jus']);
    await expect(createComponent('Jus', kitchen, desk)).rejects.toSatisfy(isReadOnlyError);
  });

  it('stays locked across a restart, until "Use this copy anyway"', async () => {
    const store = memoryStore();
    await lockThisCopy(phone, store);
    phone.readOnly = false; // a fresh start…
    applyHandover(phone, store); // …reads the lock again
    expect(phone.readOnly).toBe(true);
    unlockThisCopy(phone, store);
    expect(getHandover(store)).toBeNull();
    await createKitchen('Home', phone);
  });

  it('a failed import leaves a locked copy locked', async () => {
    const store = memoryStore();
    await lockThisCopy(phone, store);
    await expect(importData(new Uint8Array([1, 2, 3]), phone)).rejects.toThrow();
    expect(phone.readOnly).toBe(true);
  });
});

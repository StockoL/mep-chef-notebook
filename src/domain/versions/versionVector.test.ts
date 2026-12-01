import { describe, expect, it } from 'vitest';
import { compareVersions, mergeVersions } from './versionVector';

describe('version vectors (D121)', () => {
  it('orders changes one device made after another', () => {
    expect(compareVersions({ phone: 2 }, { phone: 1 })).toBe('after');
    expect(compareVersions({ phone: 1 }, { phone: 2 })).toBe('before');
    expect(compareVersions({ phone: 2, desk: 1 }, { phone: 2, desk: 1 })).toBe('same');
  });

  it('a change made after seeing the other device’s change is later, not concurrent', () => {
    // The desk received the phone's change (phone 4) and then edited (desk 3).
    expect(compareVersions({ phone: 4, desk: 3 }, { phone: 4, desk: 2 })).toBe('after');
  });

  it('detects concurrent offline edits, which timestamps can’t', () => {
    // Both started from { phone: 3, desk: 2 }; each edited offline.
    const phone = { phone: 4, desk: 2 };
    const desk = { phone: 3, desk: 3 };
    expect(compareVersions(phone, desk)).toBe('concurrent');
    expect(compareVersions(desk, phone)).toBe('concurrent');
  });

  it('a device that never touched the record counts as zero', () => {
    expect(compareVersions({ phone: 1 }, {})).toBe('after');
    expect(compareVersions({ phone: 1 }, { desk: 1 })).toBe('concurrent');
  });

  it('after reconciliation, the merged vector supersedes both sides', () => {
    const merged = mergeVersions({ phone: 4, desk: 2 }, { phone: 3, desk: 3 });
    expect(merged).toEqual({ phone: 4, desk: 3 });
    expect(compareVersions(merged, { phone: 4, desk: 2 })).toBe('after');
    expect(compareVersions(merged, { phone: 3, desk: 3 })).toBe('after');
  });
});

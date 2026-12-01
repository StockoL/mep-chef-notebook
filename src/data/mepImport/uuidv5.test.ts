import { describe, expect, it } from 'vitest';
import { importedId, uuidv5 } from './uuidv5';

describe('deterministic imported ids (UUIDv5)', () => {
  it('matches the RFC 9562 test vector', () => {
    // RFC 9562 Appendix A.4: UUIDv5 of "www.example.com" in the DNS namespace.
    expect(uuidv5('www.example.com', '6ba7b810-9dad-11d1-80b4-00c04fd430c8')).toBe('2ed6657d-e927-568b-95e1-2665a8aea6a2');
  });
  it('is stable for the same role and id, and differs between roles', () => {
    expect(importedId('source', 'abc')).toBe(importedId('source', 'abc'));
    expect(importedId('source', 'abc')).not.toBe(importedId('group', 'abc'));
    expect(importedId('source', 'abc')).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

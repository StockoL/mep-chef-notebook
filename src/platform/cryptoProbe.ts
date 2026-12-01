/**
 * Continuity prototype P1 (feasibility/CONTINUITY.md §8): what the device's
 * WebCrypto can do, with no network and no account. Synthetic only.
 * - PBKDF2-SHA256 at 600,000 iterations: how long unlocking would take here.
 * - A non-extractable AES-GCM key: made, used, and (by the caller) stored in
 *   IndexedDB, then used again after the app is closed and reopened, which
 *   is the open question on iOS (WebKit bug reports, CONTINUITY.md §3).
 */

const PROBE_TEXT = 'Gus continuity probe: synthetic text only.';

export interface ProbeKey {
  key: CryptoKey;
  iv: Uint8Array;
  ciphertext: Uint8Array;
}

export async function timePbkdf2(iterations = 600_000): Promise<number> {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode('synthetic passphrase for timing'), 'PBKDF2', false, ['deriveKey']);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const start = performance.now();
  await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, material, { name: 'AES-KW', length: 256 }, false, ['wrapKey', 'unwrapKey']);
  return performance.now() - start;
}

/** Makes a non-extractable key and encrypts the probe text with it. */
export async function makeProbeKey(): Promise<ProbeKey> {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(PROBE_TEXT)));
  return { key, iv, ciphertext };
}

/** True if the stored key still decrypts the probe text. Explains what failed otherwise. */
export async function checkProbeKey(probe: Partial<ProbeKey> | null | undefined): Promise<{ ok: boolean; detail: string }> {
  if (!probe) return { ok: false, detail: 'No probe key is stored. Make one first.' };
  if (!(probe.key instanceof CryptoKey)) return { ok: false, detail: `The stored key came back as ${probe.key === null ? 'null' : typeof probe.key}, not a key.` };
  if (probe.key.extractable) return { ok: false, detail: 'The key came back extractable.' };
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: probe.iv as Uint8Array<ArrayBuffer> }, probe.key, probe.ciphertext as Uint8Array<ArrayBuffer>);
    const text = new TextDecoder().decode(plain);
    return text === PROBE_TEXT ? { ok: true, detail: 'The stored key decrypted the probe text.' } : { ok: false, detail: 'The key decrypted something unexpected.' };
  } catch (error) {
    return { ok: false, detail: `Decryption failed: ${error instanceof Error ? error.message : String(error)}` };
  }
}

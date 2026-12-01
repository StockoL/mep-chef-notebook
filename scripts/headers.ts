/**
 * The `_headers` file for Cloudflare Pages (the approved testing host, O-13).
 * - Content-Security-Policy: everything from Gus's own origin. `connect-src
 *   'self'` means the browser itself blocks any network call elsewhere, so
 *   nothing leaves the device unless a later, approved slice opens a door
 *   (D97, D112). The inline theme script is allowed by its hash, not by
 *   'unsafe-inline'.
 * - Test and preview builds are never indexed by search engines.
 * - The service worker is always revalidated, so updates arrive.
 */
import { createHash } from 'node:crypto';

export function scriptHash(script: string): string {
  return `'sha256-${createHash('sha256').update(script, 'utf8').digest('base64')}'`;
}

export function contentSecurityPolicy(inlineScripts: string[]): string {
  return [
    "default-src 'self'",
    `script-src 'self' ${inlineScripts.map(scriptHash).join(' ')}`,
    "style-src 'self'",
    "img-src 'self' blob: data:",
    "media-src 'self' blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "worker-src 'self'",
    "manifest-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
  ].join('; ');
}

export function headersFile(kind: string, inlineScripts: string[]): string {
  const csp = contentSecurityPolicy(inlineScripts);
  const lines = [
    '/*',
    `  Content-Security-Policy: ${csp}`,
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: no-referrer',
    '  Permissions-Policy: geolocation=(), payment=(), usb=()',
    ...(kind === 'production' ? [] : ['  X-Robots-Tag: noindex, nofollow']),
    '/sw.js',
    '  Cache-Control: no-cache',
    '',
  ];
  return lines.join('\n');
}

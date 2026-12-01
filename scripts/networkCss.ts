/**
 * Finds network references in CSS (GUS_ARCHITECTURE §10 guard): @import of a
 * URL, absolute http(s) or protocol-relative url(), anything that would make
 * a stylesheet fetch from the internet. Comments are ignored, so a licence
 * banner's link doesn't count. Used by the build (vite.config.ts) and by the
 * guard tests (tests/guards). Node and browser safe: plain string work.
 */
export function findNetworkReferences(css: string): string[] {
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const found: string[] = [];
  const patterns = [
    /@import\s+(?:url\()?\s*['"]?\s*(?:https?:)?\/\/[^'")\s;]+/gi,
    /url\(\s*['"]?\s*(?:https?:)?\/\/[^'")\s]+/gi,
    /@import\s+url\(/gi,
  ];
  for (const pattern of patterns) {
    for (const match of withoutComments.matchAll(pattern)) found.push(match[0].trim());
  }
  return [...new Set(found)];
}

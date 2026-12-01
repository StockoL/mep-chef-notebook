/**
 * Deployment kind and namespaces (GUS_ARCHITECTURE §2, D109). Kept apart from
 * Mep in every way storage can collide: origin (by hosting), database names,
 * storage keys, service-worker caches (vite.config.ts) and workflows.
 *
 * `src/config` imports nothing and may be imported by any layer: it holds
 * only build-time constants. Guards in tests/guards check that nothing else
 * names a database or a storage key.
 */

export type DeploymentKind = 'development' | 'test' | 'preview' | 'production';

/** Chosen at build time (vite.config.ts), never from the URL. */
export const DEPLOYMENT: DeploymentKind = __GUS_DEPLOYMENT__;

/**
 * The working database for each kind:
 *   gus          the authoritative notebook: the professional trial, then production
 *   gus-test     engineering testing and rehearsals; disposable (also local development)
 *   gus-preview  throwaway branch previews
 */
export const DATABASE_NAMES: Record<DeploymentKind, string> = {
  production: 'gus',
  test: 'gus-test',
  development: 'gus-test',
  preview: 'gus-preview',
};

/** Candidates for import and restore are prepared in their own database, one per run (§8.6). */
export const STAGING_DATABASE_PREFIX = 'gus-staging-';

/** Every localStorage and sessionStorage key starts with this. */
export const STORAGE_PREFIX = 'gus.';

export function workingDatabaseName(kind: DeploymentKind = DEPLOYMENT): string {
  return DATABASE_NAMES[kind];
}

export function stagingDatabaseName(runId: string): string {
  if (!/^[a-z0-9-]+$/i.test(runId)) throw new Error(`A staging run id must be letters, digits and hyphens: "${runId}"`);
  return `${STAGING_DATABASE_PREFIX}${runId}`;
}

/** Notices that make a non-production build impossible to mistake for the real notebook. */
export const DEPLOYMENT_NOTICE: Record<DeploymentKind, string | null> = {
  production: null,
  development: 'Development build: data here is for testing.',
  test: 'Testing build: data here is disposable.',
  preview: 'Preview: data here is temporary.',
};

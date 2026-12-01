# Gus changelog

One entry per slice. Mep's history is in `docs/CHANGELOG.md`.

## S0: Foundations (1 Dec 2026)

- **Branch**: `gus` from `mep-baseline-2026-12`. Mep's app layer is removed from the branch (it stays at the tag and on `main`). Mep's pure units, scaling, step reader and ingredient names moved to `src/domain` with their tests; the rest wait in `src/core`.
- **Isolation**:
  - database by build kind (`gus`, `gus-test`, `gus-preview`, `gus-staging-*`);
  - `gus.` storage keys, with LooseLeaf's theme keys rewritten;
  - own dev and preview ports, Workbox `cacheId: 'gus'`, own workflows;
  - guards for databases, storage, deployment targets, dependency boundaries and network CSS.
- **Hosting**: Cloudflare Pages deployment for `test` and `preview` builds (it skips until the token exists). Strict CSP with `connect-src 'self'`.
- **Quantities**: fixtures first (42 cases), then the reader, canonical text, display, scaling with per-line exceptions, and costing behaviour. "Salt to taste" is no longer an ingredient name.
- **Restrictions**: Mep's workplace rules as `workplace | unknown | personal`, plus `canDisclose` checking each purpose separately.
- **Data**:
  - schema v1 with change metadata (D121: version vectors, dots, epochs, tombstones);
  - content-addressed media store with safe garbage collection;
  - integrity checker;
  - backup format v1 with streaming write, checked restore and `GUS_BACKUP_FORMAT.md`.
- **Interface**:
  - v0.4 tokens compiled by LooseLeaf's compiler, with a distinct hover;
  - self-hosted Instrument Serif and DM Sans (OFL) with metric-matched fallbacks;
  - shell with five destinations and Capture, desk sidebar, resume;
  - four compositions keeping state on narrow screens;
  - Settings with back up, check a saved backup, storage and build information.
- **Tests**:
  - 607 Vitest tests;
  - 48 Playwright journeys with axe at 320, 390 and 1400 px, light and dark, 200 % text, offline, under the CSP.
- **Feasibility** (desk): continuity, literature, backup streaming. Measured foundations in `feasibility/measurements-desk.json`.
- **Dependencies added**:
  - `@playwright/test`: browser journeys (approved S0 scope);
  - `@axe-core/playwright`: automated accessibility checks.

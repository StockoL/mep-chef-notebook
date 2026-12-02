/** S1.1 previews never reach production: the build swaps the preview module for an inert stub. */
import { describe, expect, it } from 'vitest';
import { PREVIEW_STUB, previewsOnlyInTesting } from '../../scripts/previews.ts';

const load = (kind: string, id: string) => (previewsOnlyInTesting(kind).load as (id: string) => string | null)(id);
const PARTS = ['F:', 'repo', 'src', 'features', 'dev', 'preview', 'preview.ts'];
const WINDOWS = PARTS.join('\\');
const POSIX = PARTS.slice(1).join('/');

describe('interface previews are testing-only', () => {
  it('production builds get the stub, whatever the path separators', () => {
    expect(load('production', WINDOWS)).toBe(PREVIEW_STUB);
    expect(load('production', `/${POSIX}`)).toBe(PREVIEW_STUB);
  });

  it('test, preview and development builds get the real module, and nothing else is touched', () => {
    for (const kind of ['test', 'preview', 'development']) expect(load(kind, WINDOWS)).toBeNull();
    expect(load('production', '/repo/src/features/dev/ToolsScreen.tsx')).toBeNull();
  });

  it('the stub imports nothing (so no stylesheet, font or licence is emitted) and exports what callers use', () => {
    expect(PREVIEW_STUB).not.toMatch(/import/);
    for (const name of ['PREVIEWS', 'FONT_LICENCES', 'currentPreview', 'choosePreview', 'startPreview', 'previewDiagnostics', 'chooseDiagnostics', 'interactionReport', 'clearInteractionRecords']) expect(PREVIEW_STUB).toContain(name);
  });
});

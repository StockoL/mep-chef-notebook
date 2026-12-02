import type { Plugin } from 'vite';

/**
 * S1.1 interface previews are for testing builds only. In a production build the
 * preview module is replaced by an inert stub before its imports are read, so none
 * of its stylesheet, fonts or licences is emitted or precached (dead-code removal
 * alone drops the code but Vite would still emit the assets).
 */
export const PREVIEW_STUB = `export const PREVIEWS = []; export const FONT_LICENCES = [];
export function currentPreview() { return 'current'; }
export function choosePreview() {}
export async function startPreview() {}
export function previewDiagnostics() { return { depth: true, motion: true, still: false, transitions: 'corrected' }; }
export function chooseDiagnostics() {}
export function interactionReport() { return ''; }
export function clearInteractionRecords() {}`;

export function previewsOnlyInTesting(kind: string): Plugin {
  return {
    name: 'gus:previews-testing-only',
    apply: 'build',
    enforce: 'pre',
    load(id) {
      if (kind === 'production' && id.split('\\').join('/').endsWith('/src/features/dev/preview/preview.ts')) return PREVIEW_STUB;
      return null;
    },
  };
}


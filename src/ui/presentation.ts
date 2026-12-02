/**
 * Structural presentation variants for S1.1 design review (testing builds only).
 *
 * The refined editorial treatment (A′) changes some markup as well as styling:
 * a compact Library toolbar, counts set apart from labels, a formulation chooser
 * that separates "reading" from "in force", ingredients and method side by side
 * where there's room, and the lowercase `gus.` wordmark. Screens ask here, so the
 * canonical markup (Current S1, A, B, C, and every production build) is untouched.
 *
 * The flag is the <html data-preview> attribute, set before the first render by the
 * testing-only preview module; it is never set in production builds. Changing the
 * preview reloads the app, so this never changes while a screen is showing.
 */
export function refinedPresentation(): boolean {
  return typeof document !== 'undefined' && document.documentElement.dataset.preview === 'a2';
}

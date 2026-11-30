import type { ComponentChildren } from 'preact';

/**
 * Two columns on a wide screen (Phase 14): the main column and a side one
 * (the library list beside a page, or the reading view beside the editor).
 * Each column scrolls on its own. Only used when useWide() is true.
 */
export function Split({ side, sideLabel, sideFirst = false, children }: { side: ComponentChildren; sideLabel: string; sideFirst?: boolean; children: ComponentChildren }) {
  return (
    <div class="split" data-side-first={sideFirst || undefined}>
      <div class="split__main">{children}</div>
      <aside class="split__side" aria-label={sideLabel}>
        {side}
      </aside>
    </div>
  );
}

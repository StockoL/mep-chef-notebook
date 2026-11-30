/**
 * Keyboard shortcuts for a desk (Phase 14, DT1). Phones without a keyboard
 * never fire them.
 * - /         search the library
 * - n         new (dish, component or ingredient), from the library
 * - e         Edit the page you're reading
 * - Esc, Ctrl/⌘+Enter, Ctrl/⌘+S   Done: saves what you're typing, then leaves edit mode
 * Single keys are ignored while typing in a box; a sheet that's open keeps
 * Esc for itself.
 */

import { useEffect } from 'preact/hooks';
import { paths } from '../router';

function typingIn(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

/** The header's one action ("Edit" or "Done") on the main page, not a preview beside it. */
function headerAction(label: string): HTMLButtonElement | undefined {
  return [...document.querySelectorAll<HTMLButtonElement>('.screen-header__action')].find((b) => b.textContent?.trim() === label && !b.closest('.split__side'));
}

export function useShortcuts(route: (url: string) => void) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const mod = event.ctrlKey || event.metaKey;
      const sheetOpen = document.querySelector('dialog[open]') !== null;
      const done = headerAction('Done');

      if (done && !sheetOpen && ((mod && (event.key === 'Enter' || event.key.toLowerCase() === 's')) || event.key === 'Escape')) {
        event.preventDefault();
        // Text boxes save on blur (useAutosave): leave the box first.
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        done.click();
        return;
      }
      if (mod || event.altKey || typingIn(event.target) || sheetOpen) return;
      if (event.key === '/') {
        event.preventDefault();
        route(`${paths.library}?search=1`);
      } else if (event.key === 'n') {
        event.preventDefault();
        route(`${paths.library}?new=1`);
      } else if (event.key === 'e') {
        const edit = headerAction('Edit');
        if (edit) {
          event.preventDefault();
          edit.click();
        }
      }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [route]);
}

/**
 * Which input the chef is using: <html data-input="pointer|keyboard">. Lets the
 * heading the app focuses after navigation (so screen readers announce the new
 * screen, Page.tsx) show its focus ring to keyboard users only, not after every
 * tap (foundation.css). Focus itself always moves; only the ring is affected.
 */
export function trackInputModality(): void {
  const root = document.documentElement;
  root.dataset.input = 'pointer';
  addEventListener('pointerdown', () => (root.dataset.input = 'pointer'), { capture: true, passive: true });
  addEventListener(
    'keydown',
    (event) => {
      // Modifier presses alone (a screenshot, a shortcut) don't switch to keyboard.
      if (!['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) root.dataset.input = 'keyboard';
    },
    { capture: true, passive: true },
  );
}

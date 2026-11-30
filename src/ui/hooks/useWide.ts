/**
 * Wide screens (a desk, Phase 14, DECISION 62): from 900 px the library and
 * its pages sit side by side, and edit mode shows the reading view beside
 * the editor. Phones never see any of it.
 */

import { useEffect, useState } from 'preact/hooks';

/** 900 px, in em so it follows the browser's text size like the rest of the layout. */
export const WIDE_QUERY = '(min-width: 56.25em)';

export function useWide(): boolean {
  const [wide, setWide] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(WIDE_QUERY).matches);
  useEffect(() => {
    const query = matchMedia(WIDE_QUERY);
    const update = () => setWide(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return wide;
}

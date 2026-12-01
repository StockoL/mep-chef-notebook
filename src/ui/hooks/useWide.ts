import { useEffect, useState } from 'preact/hooks';

/** The width at which the desk layout starts: sidebar navigation, regions side by side. */
export const WIDE_QUERY = '(min-width: 56.25em)'; // 900 px at the default text size; grows with text size

/** True on the desk layout. Follows the window (and text size) as it changes. */
export function useWide(): boolean {
  const [wide, setWide] = useState(() => typeof matchMedia === 'function' && matchMedia(WIDE_QUERY).matches);
  useEffect(() => {
    const query = matchMedia(WIDE_QUERY);
    const update = () => setWide(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return wide;
}

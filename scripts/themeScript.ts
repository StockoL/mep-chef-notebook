/**
 * LooseLeaf's theme.js, with its storage keys moved into the `gus.` namespace
 * (theme, motion, sound → gus.theme, gus.motion, gus.sound; GUS_ARCHITECTURE
 * §2). Throws if the script changes and a key can't be found, so the build
 * fails rather than shipping an unprefixed key.
 */
const REPLACEMENTS: [string, string][] = [
  ['const THEME_KEY = "theme";', 'const THEME_KEY = "gus.theme";'],
  ['const MOTION_KEY = "motion";', 'const MOTION_KEY = "gus.motion";'],
  ['const SOUND_KEY = "sound";', 'const SOUND_KEY = "gus.sound";'],
];

export function namespaceThemeScript(source: string): string {
  let script = source;
  for (const [from, to] of REPLACEMENTS) {
    if (!script.includes(from)) throw new Error(`LooseLeaf's theme.js changed: "${from}" not found, so its storage key can't be namespaced`);
    script = script.replace(from, to);
  }
  return script;
}

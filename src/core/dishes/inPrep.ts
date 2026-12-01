/**
 * Is a direct ingredient's prep note a prep job? (Phase 13, DECISIONS 67)
 *
 * Not every prep note is: "picked and washed" is mise en place; "to finish",
 * "drizzle over" and "torn to order" are plating or service. The chef
 * decides; Mep only suggests, and only when the note says so clearly:
 * - not in prep (false) when it has a service or plating cue;
 * - in prep (true) when it has a preparation verb from the step reader's list;
 * - otherwise no suggestion (null).
 * Service and plating cues win: "basil, torn to order" is never a prep job.
 * Pure.
 */

import { normaliseStepText } from '../../domain/parsing/tokens';
import { MINOR_VERBS, SERVICE_CUES, VERBS } from '../../domain/parsing/words';

/** Plating and service: done at the pass, not in prep. */
const PLATING_CUES = /\b(to finish|to serve|to garnish|drizzle[sd]?|over|freshly (ground|grated|cracked)|to taste|on the side|at the pass)\b/;

/** Base forms of the step reader's verbs, single words only ("pick", "wash", "julienne"). */
const PREP_VERBS = new Set([
  ...[...Object.keys(VERBS), ...MINOR_VERBS].filter((v) => !v.includes(' ')),
  // Mise en place the step reader doesn't start steps with.
  ...['segment', 'peel', 'zest', 'trim', 'slice', 'dice', 'shred', 'grate', 'pod', 'stone', 'halve', 'quarter', 'portion', 'wash', 'pick', 'chop', 'cut'],
]);

/** Verbs whose past form isn't a regular -ed: "cut", "torn". */
const IRREGULAR: Record<string, string> = { cut: 'cut', torn: 'tear', ground: 'grind', grated: 'grate', sliced: 'slice', diced: 'dice', minced: 'mince' };

/** "picked" → "pick", "chopped" → "chop", "diced" → "dice", "segmented" → "segment". */
function baseForms(word: string): string[] {
  const forms = [word];
  if (IRREGULAR[word]) forms.push(IRREGULAR[word]);
  if (word.endsWith('ied')) forms.push(`${word.slice(0, -3)}y`);
  if (word.endsWith('ed')) {
    const stem = word.slice(0, -2);
    forms.push(stem, `${stem}e`);
    // chopped → chop, trimmed → trim
    if (stem.length > 2 && stem.at(-1) === stem.at(-2)) forms.push(stem.slice(0, -1));
  }
  return forms;
}

/** Mep's suggestion for a prep note: true (in prep), false (not), or null (no suggestion). */
export function suggestInPrep(prepNote: string): boolean | null {
  const text = normaliseStepText(prepNote).trim();
  if (!text) return null;
  if (SERVICE_CUES.test(text) || PLATING_CUES.test(text)) return false;
  const words = text.split(/[^a-z]+/).filter(Boolean);
  return words.some((word) => baseForms(word).some((form) => PREP_VERBS.has(form))) ? true : null;
}

/**
 * The same prep, however it's typed: case, spaces and punctuation ignored
 * ("Picked & washed" and "picked, washed" are the same). For combining
 * sheet to-dos from several dishes.
 */
export function prepKey(prepNote: string): string {
  return normaliseStepText(prepNote)
    .replace(/\band\b|&/g, ' ')
    .replace(/[^a-z0-9]+/g, '');
}

// ─── On the sheet: a plain to-do per prepped ingredient ───────────────────

/** "Watercress, picked and washed (for Roast chicken, Sea bass)". */
export function prepTodoText(ingredientName: string, prepNote: string, dishNames: readonly string[]): string {
  const what = prepNote.trim() ? `${ingredientName}, ${prepNote.trim()}` : ingredientName;
  return dishNames.length ? `${what} (for ${dishNames.join(', ')})` : what;
}

/** Reads a to-do written by prepTodoText back into what it is and the dishes it's for. */
export function readPrepTodoText(text: string): { what: string; dishNames: string[] } {
  const match = /^(.*) \(for (.*)\)$/.exec(text);
  return match ? { what: match[1]!, dishNames: match[2]!.split(', ') } : { what: text, dishNames: [] };
}

/** Same ingredient, same prep: the key two dishes' to-dos combine on. */
export function prepTodoKey(ingredientName: string, prepNote: string): string {
  return prepKey(prepNote.trim() ? `${ingredientName}, ${prepNote}` : ingredientName);
}

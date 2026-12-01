/**
 * What a chef types to add something to a dish (Phase 13): the shorthand
 * reader from recipe lines, with everything after the first comma as the
 * prep note. "watercress 5g, to finish" → watercress, 5 g, "to finish".
 * Pure.
 */

import { parseItem, type ShorthandLine } from '../../domain/ingredients/shorthand';

export function readDishLine(text: string): ShorthandLine {
  const comma = text.indexOf(',');
  const head = comma < 0 ? text : text.slice(0, comma);
  const tail = comma < 0 ? '' : text.slice(comma + 1).trim();
  const line = parseItem(head);
  return { ...line, prepNote: [line.prepNote, tail].filter(Boolean).join(', ') };
}

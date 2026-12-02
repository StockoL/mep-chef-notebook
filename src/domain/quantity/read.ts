/**
 * Reads one ingredient line as a chef writes it (GUS_ARCHITECTURE §5, D102):
 *   "butter 500g", "2–3 cloves garlic", "approx 100ml cream", "salt to taste",
 *   "2 x 400g tins tomatoes", "500g red peppers, roasted and peeled",
 *   "sugar, same weight as the egg whites".
 *
 * Grown from Mep's shorthand reader (`ingredients/shorthand.ts`, kept with its
 * tests): the same unit words, number forms and item splitting. What's new:
 * - the quantity as written is kept beside its interpretation;
 * - ranges, approximate amounts, qualitative phrases, containers and
 *   references to another line are understood, and unknown is never zero;
 * - what is done to the ingredient (its state) is kept apart from its name,
 *   and the reader never guesses which state a quantity measures: it records
 *   the basis only when the wording settles it, and otherwise marks the line
 *   `ambiguous-basis` for the chef.
 * Anything it can't represent reliably is kept as written ("other").
 * Pure: no database, no DOM.
 */

import { SCALED_UNITS, splitItems, UNIT_BY_WORD, UNITS_WITHOUT_NUMBER } from '../ingredients/shorthand';
import { isUnit, type Unit } from '../units/units';
import type { Basis, LineReading, Measurement, QualitativeKind, Quantity, QuantityValue, UncertaintyKind, UnitRef } from './types';

// ─── Words ────────────────────────────────────────────────────────────────

/** Phrases that stand for an amount without a number. Longest first. */
const QUALITATIVE: [string, QualitativeKind][] = [
  ['enough to cover', 'to-cover'],
  ['to cover', 'to-cover'],
  ['to taste', 'to-taste'],
  ['to season', 'to-taste'],
  ['for dusting', 'for-dusting'],
  ['to dust', 'for-dusting'],
  ['to finish', 'to-finish'],
  ['to garnish', 'to-finish'],
  ['as required', 'as-required'],
  ['as needed', 'as-required'],
  ['as necessary', 'as-required'],
];

/** How each kind is written when Gus composes the text. */
export const QUALITATIVE_TEXT: Record<Exclude<QualitativeKind, 'other'>, string> = {
  'to-taste': 'to taste',
  'to-cover': 'enough to cover',
  'for-dusting': 'for dusting',
  'to-finish': 'to finish',
  'as-required': 'as required',
};

/** Words for what has been done to an ingredient. Explicit, so "red" in "red peppers" never counts. */
const PREPARATION_WORDS = new Set([
  'roasted', 'peeled', 'chopped', 'diced', 'sliced', 'minced', 'grated', 'toasted', 'blanched',
  'cooked', 'picked', 'shredded', 'crushed', 'melted', 'softened', 'beaten', 'whipped', 'sifted',
  'trimmed', 'cleaned', 'boned', 'skinned', 'deseeded', 'pitted', 'zested', 'juiced', 'halved',
  'quartered', 'washed', 'drained', 'rinsed', 'soaked', 'cubed', 'julienned', 'torn', 'brunoise',
  'chiffonade', 'finely', 'roughly', 'thinly', 'freshly', 'coarsely', 'lightly',
]);

/**
 * S2.1 (D132): more words that begin a preparation instruction, used only for text
 * after a comma ("butter, browned"). Never for words before a name: "frozen peas" and
 * "clarified butter" keep their names (an ingredient's identity isn't changed).
 */
const QUALIFYING_PREPARATION_WORDS = new Set([
  ...PREPARATION_WORDS,
  'browned', 'clarified', 'cut', 'left', 'warmed', 'chilled', 'frozen', 'defrosted', 'thawed',
  'scored', 'pricked', 'segmented', 'stoned', 'hulled', 'cored', 'shelled', 'smashed', 'bashed', 'snipped', 'reduced',
]);

/** Adverbs that may come before a preparation word ("finely chopped"). */
const PREPARATION_ADVERBS = new Set(['finely', 'roughly', 'thinly', 'freshly', 'coarsely', 'lightly', 'very', 'well']);

/** Sizes describe the ingredient, not its preparation: no question of basis. */
export const SIZE_WORDS = ['extra large', 'extra-large', 'large', 'medium', 'small', 'jumbo'];

/** Units whose number is a measurement, a count, or a rough amount. */
const MEASURED = new Set<string>(['g', 'kg', 'ml', 'l', 'pint', 'tsp', 'tbsp']);
const ROUGH = new Set<string>(['pinch', 'dash', 'splash', 'handful', 'knob', 'smidgen', 'glug', 'dollop']);

/** Containers in "2 x 400g tins". */
const CONTAINERS: Record<string, Unit> = { tin: 'tin', tins: 'tin', can: 'tin', cans: 'tin', pack: 'pack', packs: 'pack', packet: 'pack', packets: 'pack' };

const WORD_AMOUNTS: Record<string, number> = { a: 1, an: 1, one: 1, 'half a': 0.5, half: 0.5, two: 2, three: 3, four: 4 };

// ─── Patterns ─────────────────────────────────────────────────────────────

const FRACTION_CHARS = '½¼¾⅓⅔⅛';
/** A number as a chef writes it: 2, 1.5, 1,5, ½, 1½, 1/2, 1 1/2. */
const NUMBER = String.raw`(?:\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?\s*[${FRACTION_CHARS}]?|[${FRACTION_CHARS}])`;
const RANGE_JOIN = String.raw`\s*(?:-|–|—|to)\s*`;
const APPROX_BEFORE = String.raw`(?:approx\.?|approximately|about|around|roughly|c\.|ca\.|~)`;
const APPROX_AFTER = String.raw`(?:approx\.?|approximately|roughly)`;
/** approx? (number | number–number) unit-word? approx? */
const AMOUNT = String.raw`(?:(${APPROX_BEFORE})\s*)?(${NUMBER})(?:${RANGE_JOIN}(${NUMBER}))?(?:\s*([a-zA-Z]+))?(?:\s+(${APPROX_AFTER}))?`;
const CONTAINER = String.raw`(${NUMBER})\s*[x×]\s*(${NUMBER})\s*([a-zA-Z]+)\s+([a-zA-Z]+)`;

const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 };

/** "2", "1,5", "½", "1½", "1/2", "1 1/2" → a number. */
export function readNumber(text: string): number | null {
  const trimmed = text.trim();
  const mixed = /^(\d+)\s+(\d+)\/(\d+)$/.exec(trimmed);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const cleaned = trimmed.replace(/\s+/g, '').replace(',', '.');
  const fraction = /^(\d+)\/(\d+)$/.exec(cleaned);
  if (fraction) return Number(fraction[2]) ? Number(fraction[1]) / Number(fraction[2]) : null;
  const last = cleaned.slice(-1);
  if (FRACTIONS[last] !== undefined) {
    const whole = cleaned.slice(0, -1);
    return (whole ? Number(whole) : 0) + FRACTIONS[last]!;
  }
  const value = Number(cleaned);
  return cleaned !== '' && Number.isFinite(value) ? value : null;
}

// ─── Reading ──────────────────────────────────────────────────────────────

interface AmountRead {
  value: QuantityValue;
  measurement: Measurement;
  container: Quantity['container'];
  text: string;
}

/** Reads a whole ingredient list: one line per new line or comma, as Mep did. */
export function readList(text: string): LineReading[] {
  // A qualitative phrase after a comma belongs to the item before it: "oil, enough to cover".
  const items: string[] = [];
  for (const item of splitItems(text)) {
    const previous = items.length - 1;
    if (previous >= 0 && (isQualitativePhrase(item) || isPreparationPhrase(item))) items[previous] += `, ${item}`;
    else items.push(item);
  }
  return items.map(readLine);
}

/** Reads one line. Never throws: what it can't interpret is kept as written. */
export function readLine(raw: string): LineReading {
  let text = raw.replace(/\s+/g, ' ').trim();
  let remainder = '';

  // 1. A reference to another line: "sugar, same weight as the egg whites".
  const relative = new RegExp(String.raw`^(.*?)(?:\s*,\s*|\s+|^)((?:the\s+)?(same|half the|twice the)\s+(weight|volume|amount)\s+(?:as|of)\s+(?:the\s+)?(.+))$`, 'i').exec(text);
  if (relative) {
    const factor = { same: 1, 'half the': 0.5, 'twice the': 2 }[relative[3]!.toLowerCase() as 'same' | 'half the' | 'twice the'];
    return reading(tidy(relative[1]!), {
      quantity: quantity(relative[2]!, { kind: 'relative', toLineId: null, factor, dimension: relative[4]!.toLowerCase() as 'weight' | 'volume' | 'amount' }),
      reference: relative[5]!.trim(),
    });
  }

  // 2. Weight or volume expressions Gus can't represent reliably: kept as written.
  const other = /^(.*?)(?:\s*,\s*|\s+|^)((?:the\s+)?(?:weight|volume) of .+)$/i.exec(text);
  if (other) return reading(tidy(other[1]!), { quantity: quantity(other[2]!, { kind: 'qualitative', expression: 'other' }) });

  // 3. A qualitative phrase at the end: "salt to taste", "salt (to taste)", "chives, to finish".
  //    After "or" it's what's left of a numeric amount: "3–4 tbsp, or to taste".
  for (const [phrase, expression] of QUALITATIVE) {
    const match = new RegExp(String.raw`^(.*?)(?:\s*,\s*|\s+|\s*\(|^)(or\s+)?(${phrase})\)?$`, 'i').exec(text);
    if (!match) continue;
    if (match[2]) {
      remainder = `${match[2]}${match[3]}`.trim();
      text = match[1]!.trim();
      break;
    }
    return reading(tidy(match[1]!), { quantity: quantity(match[3]!, { kind: 'qualitative', expression }) });
  }

  // 4. What is done to it, in brackets at the end: "(brunoise)".
  let state: string | null = null;
  let qualifier = '';
  const bracket = /^(.*?)\s*\(([^)]*)\)$/.exec(text);
  if (bracket) {
    state = bracket[2]!.trim() || null;
    text = bracket[1]!.trim();
  }

  // 5. The amount first (D132), wherever it can be identified without ambiguity: at the start or
  //    the end of the line, otherwise just before the first comma ("butter 200g, unsalted").
  let found = readAmountAndName(text);
  let rest = found ? found.name : tidy(text);
  if (!found) {
    const comma = firstComma(text);
    if (comma > 0) {
      const head = readAmountAndName(text.slice(0, comma).trim());
      if (head && head.name) {
        found = head;
        rest = `${head.name}, ${text.slice(comma + 1).trim()}`;
      }
    }
  }

  // 6. The first comma is a potential boundary between the ingredient and qualifying text.
  //    Each qualifying segment is preparation (state) only when it plainly is one; anything
  //    else is kept, as written and unclassified, as the qualifier. Nothing is dropped.
  let name = rest;
  const boundary = firstComma(rest);
  if (boundary > 0) {
    name = tidy(rest.slice(0, boundary));
    const preparation: string[] = [];
    const other: string[] = [];
    for (const segment of splitAtCommas(rest.slice(boundary + 1))) (isPreparationSegment(segment) ? preparation : other).push(segment);
    if (preparation.length) state = [...preparation, ...(state ? [state] : [])].join(', ');
    qualifier = other.join(', ');
  }
  let basis: Basis = null;
  const uncertainties: UncertaintyKind[] = [];

  // 7. Words before the name: a size ("3 large eggs") or a preparation ("500g roasted peeled red peppers").
  //    A size joins the description; the data layer still matches a known ingredient named with it.
  const size = SIZE_WORDS.find((word) => name.toLowerCase().startsWith(`${word} `));
  if (size) {
    const sizeText = name.slice(0, size.length);
    name = name.slice(size.length).trim();
    state = state ? `${sizeText}, ${state}` : sizeText;
  } else if (state === null) {
    const words = name.split(' ');
    let count = 0;
    while (count < words.length - 1 && (PREPARATION_WORDS.has(words[count]!.toLowerCase()) || (count > 0 && words[count]!.toLowerCase() === 'and'))) count++;
    if (count > 0) {
      state = words.slice(0, count).join(' ');
      name = words.slice(count).join(' ');
      // Written before the name, the quantity is of the prepared ingredient.
      basis = 'after-preparation';
    }
  }

  // A preparation written after the quantity leaves open whether it was weighed before or after.
  // Asked only of measured amounts (weight, volume): a count of onions isn't weighed (D132).
  const hasAmount = found !== null && found.amount.value.kind !== 'unknown';
  const preparationState = state === null ? null : withoutSize(state);
  if (hasAmount && found!.amount.measurement === 'measured' && preparationState && basis === null) uncertainties.push('ambiguous-basis');

  return {
    name,
    state,
    ...(qualifier ? { qualifier } : {}),
    basis,
    quantity: found
      ? { text: found.amount.text, textOrigin: 'chef', value: found.amount.value, measurement: found.amount.measurement, container: found.amount.container, remainder }
      : { ...quantity('', { kind: 'unknown' }), remainder },
    reference: null,
    uncertainties,
  };
}

/** Finds the amount in what's left of the line, at its end or its start, and the name around it. */
function readAmountAndName(text: string): { name: string; amount: AmountRead } | null {
  // "2 x 400g tins tomatoes" / "tomatoes 2 x 400g tins"
  const containerStart = new RegExp(String.raw`^(${CONTAINER})(?:\s+of)?(?:\s+(.+))?$`, 'i').exec(text);
  if (containerStart) {
    const read = containerRead(containerStart.slice(1, 6));
    if (read) return { name: tidy(containerStart[6] ?? ''), amount: read };
  }
  const containerEnd = new RegExp(String.raw`^(.*?\S)\s+(${CONTAINER})$`, 'i').exec(text);
  if (containerEnd) {
    const read = containerRead(containerEnd.slice(2, 7));
    if (read) return { name: tidy(containerEnd[1]!), amount: read };
  }

  // Just an amount: "3–4 tbsp" (the rest of the line was "or to taste").
  const bare = new RegExp(String.raw`^(${AMOUNT})$`, 'i').exec(text);
  if (bare) {
    // Read as if at the start, so an unknown word ("½ lemon") is a name, not a unit.
    const read = amountRead(bare.slice(1, 7), 'start');
    if (read && !read.nameWord) return { name: '', amount: read.amount };
  }

  // At the end: "bones 2kg", "garlic 2–3 cloves", "lemon juice ½ lemon", "cream 100–150ml approx".
  const atEnd = new RegExp(String.raw`^(.*?\S)\s+(${AMOUNT})$`, 'i').exec(text);
  if (atEnd) {
    const read = amountRead(atEnd.slice(2, 8), 'end');
    if (read && !read.nameWord) return { name: tidy(atEnd[1]!), amount: read.amount };
  }

  // At the start: "2kg bones", "½ lemon", "3 large eggs", "approx 100ml cream".
  const atStart = new RegExp(String.raw`^(${AMOUNT})\s+(.+)$`, 'i').exec(text);
  if (atStart) {
    const read = amountRead(atStart.slice(1, 7), 'start');
    if (read) return { name: tidy(read.nameWord ? `${read.nameWord} ${atStart[7]}` : atStart[7]!), amount: read.amount };
  }

  // A unit without a number: "a pinch of salt", "turmeric pinch", "half a pint lager".
  const unitWords = String.raw`(?:(a|an|one|half a|half)\s+)?([a-zA-Z]+)`;
  const unitFirst = new RegExp(String.raw`^(${unitWords})(?:\s+of)?\s+(.+)$`, 'i').exec(text);
  if (unitFirst) {
    const unit = unitWithoutNumber(unitFirst[3]!);
    if (unit) return { name: tidy(unitFirst[4]!), amount: counted(wordAmount(unitFirst[2]), unit, unitFirst[1]!) };
  }
  const unitLast = new RegExp(String.raw`^(.*?\S)\s+(${unitWords})$`, 'i').exec(text);
  if (unitLast) {
    const unit = unitWithoutNumber(unitLast[4]!);
    if (unit) return { name: tidy(unitLast[1]!), amount: counted(wordAmount(unitLast[3]), unit, unitLast[2]!) };
  }

  // A word for the number: "half a lemon", "two eggs".
  const words = /^(half a|half|one|two|three|four|an|a)\s+(.+)$/i.exec(text);
  if (words && !/^(?:of)\b/i.test(words[2]!)) {
    return { name: tidy(words[2]!), amount: counted(wordAmount(words[1]), 'each', words[1]!) };
  }
  return null;
}

/** [whole, approxBefore, first, second, unitWord, approxAfter] → an amount, or null if it isn't one. */
function amountRead(groups: (string | undefined)[], position: 'start' | 'end'): { amount: AmountRead; nameWord: string | null } | null {
  const [whole, before, first, second, unitWord, after] = groups;
  const min = readNumber(first ?? '');
  const max = second === undefined ? null : readNumber(second);
  if (min === null || (second !== undefined && max === null)) return null;

  let unit: UnitRef = 'each';
  let factor = 1;
  let nameWord: string | null = null;
  let text = whole!.trim();
  if (unitWord) {
    const lower = unitWord.toLowerCase();
    const scaled = SCALED_UNITS[lower];
    const known = UNIT_BY_WORD.get(lower);
    if (scaled) {
      unit = scaled.unit;
      factor = scaled.factor;
    } else if (known) {
      unit = known;
    } else if (position === 'start') {
      // "3 large eggs", "½ lemon": the word belongs to the name.
      if (after) return null;
      nameWord = unitWord;
      text = text.slice(0, text.length - unitWord.length).trim();
    } else if (!SIZE_WORDS.includes(lower) && lower !== 'and' && lower !== 'or') {
      // "lemon juice ½ lemon": a count of something else, converted only through a recorded weight.
      unit = singular(lower);
    } else {
      return null;
    }
  }

  const approximate = Boolean(before || after);
  const value: QuantityValue =
    max !== null
      ? { kind: 'range', min: min * factor, max: max * factor, unit, approximate }
      : approximate
        ? { kind: 'approximate', amount: min * factor, unit }
        : { kind: 'exact', amount: min * factor, unit };
  return { amount: { value, measurement: measurementOf(unit), container: null, text }, nameWord };
}

/** [whole, count, size, sizeUnit, containerWord] → "2 × 400g tins". */
function containerRead(groups: (string | undefined)[]): AmountRead | null {
  const [whole, count, size, sizeUnit, containerWord] = groups;
  const n = readNumber(count ?? '');
  const amount = readNumber(size ?? '');
  const container = CONTAINERS[containerWord?.toLowerCase() ?? ''];
  const lower = sizeUnit?.toLowerCase() ?? '';
  const scaled = SCALED_UNITS[lower];
  const unit = scaled?.unit ?? UNIT_BY_WORD.get(lower);
  if (n === null || amount === null || !container || !unit) return null;
  return {
    value: { kind: 'exact', amount: n, unit: container },
    measurement: 'counted',
    container: { size: { amount: amount * (scaled?.factor ?? 1), unit } },
    text: whole!.trim(),
  };
}

// ─── Helpers ──────────────────────────────────────────────────────────────

function reading(name: string, parts: { quantity: Quantity; reference?: string }): LineReading {
  return { name, state: null, basis: null, quantity: parts.quantity, reference: parts.reference ?? null, uncertainties: [] };
}

function quantity(text: string, value: QuantityValue): Quantity {
  return { text: text.trim(), textOrigin: 'chef', value, measurement: null, container: null, remainder: '' };
}

function counted(amount: number, unit: Unit, text: string): AmountRead {
  return { value: { kind: 'exact', amount, unit }, measurement: measurementOf(unit), container: null, text: text.trim() };
}

function wordAmount(word: string | undefined): number {
  return word ? (WORD_AMOUNTS[word.toLowerCase()] ?? 1) : 1;
}

function unitWithoutNumber(word: string): Unit | null {
  const unit = UNIT_BY_WORD.get(word.toLowerCase());
  return unit && UNITS_WITHOUT_NUMBER.has(unit) ? unit : null;
}

/** Measured, counted or rough (§5.1): a pinch is an exact count without an exact mass. */
export function measurementOf(unit: UnitRef): Measurement {
  if (MEASURED.has(unit)) return 'measured';
  if (ROUGH.has(unit)) return 'rough';
  return 'counted';
}

function isQualitativePhrase(text: string): boolean {
  const lower = text.trim().toLowerCase();
  return QUALITATIVE.some(([phrase]) => lower === phrase);
}

/** "roasted and peeled", "finely chopped": every word is a preparation word (or "and"). */
function isPreparationPhrase(text: string): boolean {
  const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return words.length > 0 && words.some((w) => PREPARATION_WORDS.has(w)) && words.every((w) => PREPARATION_WORDS.has(w) || w === 'and');
}

/** The state without a leading size word: "large, finely chopped" → "finely chopped"; "large" → null. */
export function withoutSize(state: string): string | null {
  const lower = state.toLowerCase();
  const size = SIZE_WORDS.find((word) => lower === word || lower.startsWith(`${word},`) || lower.startsWith(`${word} `));
  if (!size) return state;
  const rest = state.slice(size.length).replace(/^\s*,?\s*/, '');
  return rest || null;
}

/** The size word a state starts with, if any. */
export function sizeOf(state: string | null): string | null {
  if (!state) return null;
  const lower = state.toLowerCase();
  return SIZE_WORDS.find((word) => lower === word || lower.startsWith(`${word},`) || lower.startsWith(`${word} `)) ?? null;
}

/** A comma that separates text, not one inside a number ("1,5kg"). */
function firstComma(text: string): number {
  for (let i = 0; i < text.length; i++) {
    if (text[i] === ',' && !(/\d/.test(text[i - 1] ?? '') && /\d/.test(text[i + 1] ?? ''))) return i;
  }
  return -1;
}

function splitAtCommas(text: string): string[] {
  const out: string[] = [];
  let rest = text;
  for (let i = firstComma(rest); i >= 0; i = firstComma(rest)) {
    out.push(rest.slice(0, i));
    rest = rest.slice(i + 1);
  }
  out.push(rest);
  return out.map((part) => part.trim()).filter(Boolean);
}

/**
 * Plainly a preparation instruction (D132): it begins with a preparation word,
 * after optional adverbs ("finely chopped", "cubed and left to soften at room
 * temperature", "browned"). Never one starting with "or" or "plus".
 */
function isPreparationSegment(segment: string): boolean {
  const words = segment.toLowerCase().split(/\s+/).filter(Boolean);
  let i = 0;
  while (i < words.length - 1 && PREPARATION_ADVERBS.has(words[i]!)) i++;
  const first = words[i];
  return Boolean(first) && !['or', 'plus', 'and'].includes(words[0]!) && QUALIFYING_PREPARATION_WORDS.has(first!) && !PREPARATION_ADVERBS.has(first!);
}

function singular(word: string): string {
  if (word.endsWith('ies') && word.length > 4) return `${word.slice(0, -3)}y`;
  if (word.endsWith('s') && !word.endsWith('ss') && word.length > 3) return word.slice(0, -1);
  return word;
}

function tidy(name: string): string {
  return name.replace(/\s+/g, ' ').replace(/^[-–•*]\s*/, '').replace(/[\s,]+$/, '').trim();
}

/** True for a fixed unit from units.ts; false for a count of something else ("lemon"). */
export function isFixedUnit(unit: UnitRef): unit is Unit {
  return isUnit(unit);
}

/**
 * Components that may be offered as "use the ingredient directly" (Phase 13,
 * DECISION 68). Eligibility, not classification: these checks only decide
 * whether a component may be *offered* for conversion; they don't say what
 * a component is. When in doubt it's left alone: a few redundant components
 * are better than lost culinary knowledge. Pure.
 */

import { namesMatch, normalizeName } from '../../domain/ingredients/names';
import { MINOR_VERBS, VERBS } from '../../domain/parsing/words';

/**
 * Words that say a name is a preparation, not an ingredient: "Pickled
 * shallot", "Brown butter", "Apple gel". Checked as whole words.
 */
export const PREPARATION_WORDS = [
  'pickled', 'pickle', 'cured', 'cure', 'confit', 'roasted', 'roast', 'brown', 'browned', 'burnt', 'charred', 'smoked', 'dried', 'fermented',
  'puree', 'gel', 'crumb', 'crumble', 'oil', 'butter', 'sorbet', 'ice cream', 'sauce', 'dressing', 'dough', 'jus', 'stock', 'gravy',
  'mayonnaise', 'mayo', 'aioli', 'ketchup', 'chutney', 'jam', 'compote', 'salsa', 'pesto', 'vinaigrette', 'glaze', 'foam', 'mousse',
  'parfait', 'custard', 'curd', 'caramel', 'praline', 'tuile', 'crisp', 'crisps', 'pastry', 'batter', 'brine', 'powder', 'dust',
  'emulsion', 'reduction', 'syrup', 'coulis', 'relish', 'tartare', 'terrine', 'croquette', 'fritter', 'espuma', 'granita', 'cream',
  // Found in real menus ("Beurre blanc", "Crispy onions", "Risotto base", "Onion tart").
  'crispy', 'crushed', 'mash', 'mashed', 'segments', 'base', 'beurre', 'hollandaise', 'bearnaise', 'veloute', 'sabayon',
  'gastrique', 'consomme', 'bisque', 'ganache', 'anglaise', 'tapenade', 'gremolata', 'rouille', 'remoulade', 'risotto', 'gnocchi',
  'tart', 'quiche', 'pie', 'fondant', 'gratin', 'dauphinoise', 'boulangere', 'rosti', 'bread', 'brioche', 'focaccia', 'sourdough',
] as const;

/**
 * Flavourings that, in front of something else, make a dish of it: "Honey
 * parsnips", "Garlic mushrooms", "Spiced red cabbage". Alone ("Honey") they're
 * ingredients.
 */
const FLAVOURED_BY = ['honey', 'maple', 'garlic', 'herb', 'herbed', 'spiced', 'buttered', 'minted'];

/**
 * Oils and butters bought as they are: "Olive oil" is an ingredient, "Basil
 * oil" a preparation; "Butter" an ingredient, "Brown butter" not.
 */
const BOUGHT_FATS = new Set(['oil', 'butter', 'olive oil', 'extra virgin olive oil', 'rapeseed oil', 'vegetable oil', 'sunflower oil', 'groundnut oil', 'sesame oil', 'truffle oil', 'unsalted butter', 'salted butter', 'cultured butter', 'double cream', 'single cream', 'whipping cream', 'clotted cream', 'sour cream', 'cream']);

const VERB_WORDS = new Set([
  ...[...Object.keys(VERBS), ...MINOR_VERBS].filter((v) => !v.includes(' ') && v !== 'mix'), // "Micro mix cress" is bought
  // Ways of making things the step reader doesn't start steps with.
  ...['whip', 'whisk', 'poach', 'fry', 'grill', 'char', 'burn', 'candy', 'preserve', 'smoke', 'dehydrate', 'compress', 'marinate', 'macerate', 'glaze', 'toast'],
]);

/** "Pickled shallot", "Roast beetroot", "Whipped feta": the name says it's made. */
export function nameSaysPreparation(name: string): boolean {
  const text = normalizeName(name);
  if (BOUGHT_FATS.has(text)) return false;
  const words = ` ${text} `;
  if (PREPARATION_WORDS.some((w) => words.includes(` ${w} `))) return true;
  if (text.includes(' ') && FLAVOURED_BY.some((w) => words.startsWith(` ${w} `))) return true;
  // A cooking verb in any form: "whipped" → whip, "braised" → braise.
  return text.split(' ').some((word) => {
    const forms = [word, word.replace(/ed$/, ''), word.replace(/d$/, ''), word.replace(/ied$/, 'y'), word.replace(/(.)\1ed$/, '$1')];
    return forms.some((f) => VERB_WORDS.has(f));
  });
}

// ─── "Chopped parsley": an ingredient and a cut ───────────────────────────

/** Knife work and picking: no cooking, so "parsley, chopped" is still parsley. */
const CUTS = new Set(['chopped', 'picked', 'sliced', 'diced', 'minced', 'shredded', 'grated', 'peeled', 'halved', 'quartered', 'torn', 'washed', 'segmented', 'julienned']);
/** Cuts written as a noun after the ingredient: "Shallot dice" → "diced". */
const CUT_NOUNS: Record<string, string> = { dice: 'diced', brunoise: 'brunoise', julienne: 'julienne', segments: 'segmented', wedge: 'wedges', wedges: 'wedges' };
const ADVERBS = new Set(['finely', 'thinly', 'roughly', 'coarsely', 'freshly']);

/** True when every word is a cut, with optional adverbs: "thinly sliced". */
function isCut(words: string[]): boolean {
  return words.length > 0 && words.every((w) => CUTS.has(w) || ADVERBS.has(w)) && words.some((w) => CUTS.has(w));
}

/**
 * Splits a name that's an ingredient plus a cut into both: "Chopped parsley",
 * "Parsley chopped", "Shallot dice", "Shallot (thinly sliced)" →
 * { ingredientName: "Parsley", prepNote: "chopped" }. Null when the rest
 * still names a preparation ("Sourdough dice") or there's no cut.
 */
export function splitCutName(name: string): { ingredientName: string; prepNote: string } | null {
  const paren = /^(.+?)\s*\(([^)]+)\)$/.exec(name.trim());
  let rest: string | null = null;
  let prepNote = '';
  if (paren) {
    const inside = normalizeName(paren[2]!).split(' ');
    if (isCut(inside)) [rest, prepNote] = [paren[1]!, inside.join(' ')];
  } else {
    const original = name.trim().split(/\s+/);
    const words = normalizeName(name).split(' ');
    if (words.length !== original.length) return null;
    // Leading cut: "Finely chopped parsley".
    let lead = 0;
    while (lead < words.length - 1 && (CUTS.has(words[lead]!) || ADVERBS.has(words[lead]!))) lead++;
    if (lead > 0 && isCut(words.slice(0, lead))) [rest, prepNote] = [original.slice(lead).join(' '), words.slice(0, lead).join(' ')];
    // Trailing cut: "Parsley chopped", "Shallot dice", "Lemon wedge".
    const last = words.at(-1)!;
    if (!rest && words.length > 1 && (CUTS.has(last) || CUT_NOUNS[last])) [rest, prepNote] = [original.slice(0, -1).join(' '), CUT_NOUNS[last] ?? last];
  }
  if (!rest || !normalizeName(rest) || nameSaysPreparation(rest)) return null;
  return { ingredientName: rest.charAt(0).toUpperCase() + rest.slice(1), prepNote };
}

/** What's known about a component, gathered by the data layer. */
export interface ComponentFacts {
  name: string;
  /** Any step in any version: a method, typed or from a template. */
  hasMethod: boolean;
  /** Lines of the recipe in use: the ingredient's name and the line's prep note. */
  lines: { ingredientName: string | null; isComponent: boolean; prepNote: string; prepNoteIsTechnique: boolean }[];
  /** Used in another component's recipe (any version). */
  usedInComponents: number;
  /** Anything recorded about it beyond being created (each counted). */
  history: {
    edited: boolean;
    versions: number;
    variations: number;
    notes: number;
    batches: number;
    timings: number;
    partRuns: number;
    sheetItems: number;
    wasteEntries: number;
    variationNote: boolean;
    aliases: number;
  };
  houseRules: number;
  /** Section-list items for it with a par of its own. */
  parItems: number;
}

/**
 * - offer true: listed as likely just an ingredient;
 * - offer 'check': empty, no history, but its name sounds made here ("Chive
 *   oil"): listed apart, for the chef to say "it's bought in";
 * - offer false: never listed.
 */
export type Eligibility =
  | { offer: true; kind: 'empty' }
  | { offer: true; kind: 'one-ingredient'; ingredientName: string }
  | { offer: true; kind: 'cut'; ingredientName: string; prepNote: string }
  | { offer: 'check'; kind: 'sounds-made' }
  | { offer: false; why: string };

/**
 * May this component be offered as "use the ingredient directly"? Only when
 * nothing about it has a story (no method, history, house rule or par) and
 * it's empty or one line naming an ingredient of (nearly) its own name. A
 * name with a cut ("Chopped parsley") is offered as the ingredient with that
 * prep note. An empty one whose name sounds made is offered apart, for the
 * chef to check. Being used in another recipe doesn't stop it: those lines
 * are converted too.
 */
export function eligibility(facts: ComponentFacts): Eligibility {
  const h = facts.history;
  if (facts.hasMethod) return { offer: false, why: 'it has a method' };
  if (facts.lines.length > 1) return { offer: false, why: 'it has more than one line' };
  if (h.edited || h.versions > 1 || h.variations > 1 || h.variationNote || h.aliases) return { offer: false, why: 'it’s been worked on' };
  if (h.notes || h.batches || h.timings || h.partRuns || h.sheetItems || h.wasteEntries) return { offer: false, why: 'it has records' };
  if (facts.houseRules || facts.parItems) return { offer: false, why: 'it has a house rule or a par' };
  const [line] = facts.lines;
  const cut = splitCutName(facts.name);
  if (cut) {
    if (!line) return { offer: true, kind: 'cut', ...cut };
    if (!line.isComponent && line.ingredientName && !line.prepNote && namesMatch(line.ingredientName, cut.ingredientName)) {
      return { offer: true, kind: 'cut', ingredientName: line.ingredientName, prepNote: cut.prepNote };
    }
  }
  if (nameSaysPreparation(facts.name)) return line ? { offer: false, why: 'its name says it’s a preparation' } : { offer: 'check', kind: 'sounds-made' };
  if (!line) return { offer: true, kind: 'empty' };
  if (line.isComponent || !line.ingredientName) return { offer: false, why: 'its line is another component' };
  if (line.prepNote || line.prepNoteIsTechnique) return { offer: false, why: 'its line has a prep note' };
  // The same or nearly the same name: "Basil" → basil, "Apples" → apple.
  if (!namesMatch(line.ingredientName, facts.name)) return { offer: false, why: 'its ingredient has another name' };
  return { offer: true, kind: 'one-ingredient', ingredientName: line.ingredientName };
}

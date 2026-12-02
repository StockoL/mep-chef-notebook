/**
 * Reading what the chef writes into a formulation's content (S2): ingredient
 * lines with the quantity reader, method steps with the step reader. What was
 * written is always kept; readings sit beside it.
 *
 * - A line's name is matched to a known ingredient or preparation (by name or
 *   alias). Anything else stays **unresolved** text: an ingredient is never
 *   created behind the chef's back (S0: "salt to taste" is not an ingredient).
 * - A step keeps its text, and the reader's parts are stored with it, with
 *   `@`references matched to preparations by name. Imported steps are read only
 *   when the chef edits them; reading all of them at once is S6.
 * Pure.
 */

import { findByName } from '../ingredients/names';
import { readLine, sizeOf, withoutSize } from '../quantity/read';
import type { LineReading } from '../quantity/types';
import { readStep, type ReadPart } from '../parsing/parseStep';
import type { Id, LineTarget, StepPart } from '../culinary/types';
import type { LineFields } from './editing';

export interface Named {
  id: Id;
  name: string;
  aliases: string[];
}

export interface Known {
  ingredients: readonly Named[];
  preparations: readonly Named[];
}

/**
 * The record a name refers to. Ingredients are matched first. A name that is
 * the formulation's own preparation never matches it (that would be a cycle).
 */
export function targetFor(name: string, known: Known, ownPreparationId: Id | null = null): LineTarget {
  const text = name.trim();
  if (!text) return { kind: 'unresolved', text: '' };
  const ingredient = findByName(known.ingredients, text);
  if (ingredient) return { kind: 'ingredient', ingredientId: ingredient.id, productId: null };
  const preparation = findByName(known.preparations.filter((p) => p.id !== ownPreparationId), text);
  if (preparation) return { kind: 'preparation', preparationId: preparation.id, formulationId: null };
  return { kind: 'unresolved', text };
}

/**
 * A read line as the fields of an ingredient line (D132).
 * A size the reader moved into the description goes back into the name when a
 * known ingredient or preparation is named with it ("Large eggs"), so a size never
 * changes an established identity. `written` is the line as the chef wrote it in
 * Gus (D131); null when it wasn't written here.
 */
export function fieldsFromReading(reading: LineReading, known: Known, ownPreparationId: Id | null = null, written: string | null = null): LineFields {
  let name = reading.name;
  let state = reading.state;
  const size = sizeOf(state);
  if (size && name) {
    const withSize = `${state!.slice(0, size.length)} ${name}`;
    if (targetFor(withSize, known, ownPreparationId).kind !== 'unresolved') {
      name = withSize;
      state = withoutSize(state!);
    }
  }
  return {
    target: targetFor(name, known, ownPreparationId),
    quantity: reading.quantity,
    state: state ?? '',
    qualifier: reading.qualifier ?? '',
    basis: reading.basis,
    scaling: null,
    uncertainties: reading.uncertainties.map((kind) => ({ kind, note: '' })),
    written,
  };
}

/** One typed line ("200g butter, diced") as line fields, keeping the chef's wording (D131). */
export function readIngredientLine(text: string, known: Known, ownPreparationId: Id | null = null): LineFields {
  const written = text.trim();
  return fieldsFromReading(readLine(written), known, ownPreparationId, written || null);
}

/** A pasted list: one ingredient per line; commas never split a line (D132). Blank lines are left out. */
export function readIngredientList(text: string, known: Known, ownPreparationId: Id | null = null): LineFields[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => readIngredientLine(line, known, ownPreparationId));
}

/** A step's parts as stored: the reader's readings, with @references matched to preparations. */
export function readStepParts(text: string, preparations: readonly Named[]): StepPart[] {
  return readStep(text).map((part: ReadPart) => {
    const { dependsOn, templateRef, ...rest } = part;
    const ids = dependsOn.map((name) => findByName(preparations, name)?.id).filter((id): id is Id => Boolean(id));
    return {
      ...rest,
      dependsOn,
      templateRef,
      dependsOnPreparationIds: ids,
      templatePreparationId: templateRef ? (findByName(preparations, templateRef)?.id ?? null) : null,
    } as StepPart;
  });
}

/** A pasted method: one step per non-empty line, numbering ("1.", "2)") removed. */
export function splitMethod(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:\d+[.)]|[-•*])\s*/, '').trim())
    .filter(Boolean);
}

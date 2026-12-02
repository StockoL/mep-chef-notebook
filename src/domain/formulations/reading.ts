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
import { readLine, readList } from '../quantity/read';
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

/** A read line as the fields of an ingredient line. */
export function fieldsFromReading(reading: LineReading, known: Known, ownPreparationId: Id | null = null): LineFields {
  return {
    target: targetFor(reading.name, known, ownPreparationId),
    quantity: reading.quantity,
    state: reading.state ?? '',
    basis: reading.basis,
    scaling: null,
    uncertainties: reading.uncertainties.map((kind) => ({ kind, note: '' })),
  };
}

/** One typed line ("200g butter, diced") as line fields. */
export function readIngredientLine(text: string, known: Known, ownPreparationId: Id | null = null): LineFields {
  return fieldsFromReading(readLine(text), known, ownPreparationId);
}

/** A pasted list, one line each; blank lines and headings the reader skips are left out. */
export function readIngredientList(text: string, known: Known, ownPreparationId: Id | null = null): LineFields[] {
  return readList(text).map((reading) => fieldsFromReading(reading, known, ownPreparationId));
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

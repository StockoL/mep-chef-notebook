/**
 * The culinary core in the database (S1): loading what the walker reads, and
 * the one write S1's reading screens make, the deliberate choice of the
 * formulation in force ("Use this one in [kitchen]", D100). Formulation
 * development (drafts, adoption) is S2.
 */

import { culinaryData, type CulinaryData } from '../domain/formulations/walk';
import { isOperational } from '../domain/formulations/inForce';
import { createRecord, tombstone, updateRecord } from './records';
import type { Formulation, FormulationChoice, GusDatabase } from './schema';

const live = <T extends { deletedAt: string | null }>(rows: T[]) => rows.filter((r) => !r.deletedAt);

/** Everything the walker reads, from the live records. Read-only (safe in a live query). */
export async function loadCulinaryData(db: GusDatabase): Promise<CulinaryData> {
  const [preparations, formulations, revisions, choices, suggestions, ingredients, products] = await Promise.all([
    db.preparations.toArray(),
    db.formulations.toArray(),
    db.formulationRevisions.toArray(),
    db.formulationChoices.toArray(),
    db.formulationChoiceSuggestions.toArray(),
    db.ingredients.toArray(),
    db.products.toArray(),
  ]);
  return culinaryData({
    preparations: live(preparations),
    formulations: live(formulations),
    revisions: live(revisions),
    choices: live(choices),
    suggestions: live(suggestions),
    ingredients: live(ingredients),
    products: live(products),
  });
}

export class ChoiceError extends Error {}

/**
 * "Use this one in [kitchen]": the chef's explicit choice of the formulation
 * in force for a preparation in a kitchen. One choice per kitchen and
 * preparation; choosing again replaces it as a new change in the same record.
 */
export async function chooseFormulation(db: GusDatabase, kitchenId: string, preparationId: string, formulationId: string): Promise<void> {
  await db.transaction('rw', [db.meta, db.formulations, db.formulationChoices], async () => {
    const formulation = await db.formulations.get(formulationId);
    if (!formulation || formulation.deletedAt || formulation.preparationId !== preparationId) throw new ChoiceError('That formulation isn’t one of this preparation’s.');
    // Choosing for operational use needs an adopted revision; reading or developing doesn't (D100, D-2).
    if (!isOperational(formulation)) throw new ChoiceError(formulation.archivedAt ? 'That formulation is archived.' : 'That formulation has no adopted revision yet, so it can’t be used in a kitchen.');
    const existing = (await db.formulationChoices.where('[contextId+preparationId]').equals([kitchenId, preparationId]).toArray()).find((c) => !c.deletedAt);
    const chosenAt = new Date().toISOString();
    if (existing) await updateRecord<FormulationChoice>(db, 'formulationChoices', existing.id, { formulationId, chosenAt });
    else await createRecord<FormulationChoice>(db, 'formulationChoices', { contextKind: 'kitchen', contextId: kitchenId, preparationId, formulationId, chosenAt });
  });
}

/** Removes the explicit choice, so the rules (or "unresolved") apply again. */
export async function clearFormulationChoice(db: GusDatabase, kitchenId: string, preparationId: string): Promise<void> {
  const existing = (await db.formulationChoices.where('[contextId+preparationId]').equals([kitchenId, preparationId]).toArray()).find((c) => !c.deletedAt);
  if (existing) await tombstone(db, 'formulationChoices', existing.id);
}


/**
 * Records whether a formulation is part of the chef's personal practice (D123):
 * yes, no, or not recorded. Editable metadata: an ordinary record change (its
 * version vector moves, for synchronisation), never a new revision and never a
 * re-adoption. It changes no restriction and grants no disclosure. The editing
 * control arrives with S2's editors.
 */
export async function setPersonalPractice(db: GusDatabase, formulationId: string, value: boolean | null): Promise<void> {
  await db.transaction('rw', [db.meta, db.formulations], async () => {
    const formulation = await db.formulations.get(formulationId);
    if (!formulation || formulation.deletedAt) throw new ChoiceError('That formulation no longer exists.');
    if (formulation.personalPractice !== value) await updateRecord<Formulation>(db, 'formulations', formulationId, { personalPractice: value });
  });
}

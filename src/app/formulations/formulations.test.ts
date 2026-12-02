/**
 * S2 acceptance in the data: autosave never adopts; adoption is atomic; element
 * ids stay stable; evidential references stay fixed to their revision (history
 * is immutable); drafts survive restart; restore makes a new revision; creating
 * and deriving follow D130 and §7.4; corrections and revisions are the chef's
 * choice (D128).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KITCHEN } from '../../domain/culinary/difficultCases';
import { addLines, editStep, newLine, newStep, addStep, updateLine, elementIds } from '../../domain/formulations/editing';
import { readIngredientLine } from '../../domain/formulations/reading';
import { restoreBackup } from '../../data/backup/restoreBackup';
import { backupToBlob } from '../../data/backup/writeBackup';
import { createIngredient, setFormulationRestriction, updateFormulationAbout } from '../../data/culinary';
import { discardDraft, draftOf, openDraft, rebaseDraft, saveDraft, undoDiscard, DraftError } from '../../data/drafts';
import { rebuildIndexes } from '../../data/indexes';
import { GusDatabase, type Formulation, type FormulationRevision } from '../../data/schema';
import { emptyDatabase, expectIntegrity, freshDatabase, seedDifficultCases } from '../../data/testing';
import { AdoptionError, adoptDraft, restoreRevision } from './adopt';
import { CreateError, createFormulation, createPreparation, deriveFormulation } from './create';
import { RestrictionError } from '../../domain/restriction/restriction';

const opened: GusDatabase[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(opened.splice(0).map((db) => db.delete()));
});
async function seeded() {
  const db = await freshDatabase();
  opened.push(db);
  await seedDifficultCases(db);
  return db;
}
const known = { ingredients: [{ id: 'ing-vinegar', name: 'Sherry vinegar', aliases: [] }], preparations: [] };
const revisionsOf = async (db: GusDatabase, formulationId: string) => (await db.formulationRevisions.where('formulationId').equals(formulationId).toArray()).sort((a, b) => a.number - b.number);
const snapshot = async (db: GusDatabase) => JSON.stringify({ f: await db.formulations.toArray(), r: await db.formulationRevisions.toArray(), u: (await db.ingredientUses.toArray()).sort((a, b) => a.id.localeCompare(b.id)) });

describe('drafts: autosave never adopts', () => {
  it('opens a draft from the adopted revision, with the same element ids', async () => {
    const db = await seeded();
    const draft = await openDraft(db, 'f-romesco-kitchen');
    const adopted = (await db.formulationRevisions.get('f-romesco-kitchen-r2'))!;
    expect(draft.baseRevisionId).toBe('f-romesco-kitchen-r2');
    expect(elementIds(draft.content)).toEqual(elementIds(adopted.content));
    await expectIntegrity(db);
  });

  it('saving a draft changes nothing adopted: formulation, revisions and indexes stay as they were', async () => {
    const db = await seeded();
    await openDraft(db, 'f-romesco-kitchen');
    const before = await snapshot(db);
    const draft = (await draftOf(db, 'f-romesco-kitchen'))!;
    for (let i = 0; i < 5; i++) {
      await saveDraft(db, 'f-romesco-kitchen', { content: updateLine(draft.content, 'l-r-oil', { state: `pass ${i}` }) });
    }
    expect(await snapshot(db)).toBe(before);
    expect((await draftOf(db, 'f-romesco-kitchen'))!.content.groups[0]!.lines[4]!.state).toBe('pass 4');
    await expectIntegrity(db);
  });

  it('a draft survives closing and reopening the database (restart)', async () => {
    const db = await seeded();
    const draft = await openDraft(db, 'f-peppers');
    await saveDraft(db, 'f-peppers', { content: updateLine(draft.content, 'l-pep', { state: 'charred, peeled' }) });
    const name = db.name;
    db.close();
    const again = new GusDatabase(name);
    opened.push(again);
    await again.open();
    expect((await draftOf(again, 'f-peppers'))!.content.groups[0]!.lines[0]!.state).toBe('charred, peeled');
  });

  it('opening again returns the same draft, never a fresh copy over the chef’s work', async () => {
    const db = await seeded();
    const draft = await openDraft(db, 'f-peppers');
    await saveDraft(db, 'f-peppers', { content: updateLine(draft.content, 'l-pep', { state: 'kept' }) });
    expect((await openDraft(db, 'f-peppers')).content.groups[0]!.lines[0]!.state).toBe('kept');
  });

  it('discarding is explicit and can be undone exactly', async () => {
    const db = await seeded();
    const draft = await openDraft(db, 'f-peppers');
    await saveDraft(db, 'f-peppers', { content: updateLine(draft.content, 'l-pep', { state: 'undo me back' }) });
    await discardDraft(db, 'f-peppers');
    expect(await draftOf(db, 'f-peppers')).toBeNull();
    await expect(saveDraft(db, 'f-peppers', { content: draft.content })).rejects.toThrow(DraftError);
    await undoDiscard(db, 'f-peppers');
    expect((await draftOf(db, 'f-peppers'))!.content.groups[0]!.lines[0]!.state).toBe('undo me back');
    await expectIntegrity(db);
  });
});

describe('adoption', () => {
  it('adopts a correction as a new immutable revision; the earlier revision is untouched (D128)', async () => {
    const db = await seeded();
    const r2Before = JSON.stringify(await db.formulationRevisions.get('f-romesco-kitchen-r2'));
    const draft = await openDraft(db, 'f-romesco-kitchen');
    const corrected = updateLine(draft.content, 'l-r-vinegar-2', { quantity: readIngredientLine('sherry vinegar 35ml', known).quantity });
    await saveDraft(db, 'f-romesco-kitchen', { content: corrected });
    const id = await adoptDraft(db, 'f-romesco-kitchen', { kind: 'correction', note: 'Transcribed 30 instead of 35' });

    const r3 = (await db.formulationRevisions.get(id))!;
    expect(r3).toMatchObject({ number: 3, parentRevisionId: 'f-romesco-kitchen-r2', changeKind: 'correction', changeNote: 'Transcribed 30 instead of 35' });
    expect((await db.formulations.get('f-romesco-kitchen'))!.adoptedRevisionId).toBe(id);
    expect(await draftOf(db, 'f-romesco-kitchen')).toBeNull();
    // Stable ids: the corrected line is the same element; evidence on r2 still finds r2 as it was.
    expect(elementIds(r3.content)).toEqual(elementIds(corrected));
    expect(JSON.stringify(await db.formulationRevisions.get('f-romesco-kitchen-r2'))).toBe(r2Before);
    await expectIntegrity(db);
  });

  it('records a revision when the chef says the specification changed, and keeps derived indexes consistent with a rebuild', async () => {
    const db = await seeded();
    const draft = await openDraft(db, 'f-hollandaise-classic');
    const lemon = newLine({ target: { kind: 'ingredient', ingredientId: 'ing-lemon', productId: null }, quantity: readIngredientLine('lemon ½', known).quantity, state: '', basis: null, scaling: null, uncertainties: [] });
    await saveDraft(db, 'f-hollandaise-classic', { content: addLines(draft.content, draft.content.groups[0]!.id, [lemon]) });
    await adoptDraft(db, 'f-hollandaise-classic', { kind: 'revision', note: '' });
    const incremental = (await db.ingredientUses.toArray()).map((u) => u.id).sort();
    expect(incremental).toContain('ing-lemon|formulation|f-hollandaise-classic');
    await rebuildIndexes(db);
    expect((await db.ingredientUses.toArray()).map((u) => u.id).sort()).toEqual(incremental);
    expect((await revisionsOf(db, 'f-hollandaise-classic')).at(-1)!.changeKind).toBe('revision');
  });

  it('is atomic: when any step fails, nothing is adopted and the draft is kept', async () => {
    const db = await seeded();
    const draft = await openDraft(db, 'f-romesco-kitchen');
    await saveDraft(db, 'f-romesco-kitchen', { content: updateLine(draft.content, 'l-r-oil', { state: 'cold-pressed' }) });
    const before = await snapshot(db);
    vi.spyOn(db.ingredientUses, 'bulkPut').mockRejectedValue(new Error('disk full'));
    await expect(adoptDraft(db, 'f-romesco-kitchen', { kind: 'revision', note: '' })).rejects.toThrow('disk full');
    vi.restoreAllMocks();
    expect(await snapshot(db)).toBe(before);
    expect((await draftOf(db, 'f-romesco-kitchen'))!.content.groups[0]!.lines[4]!.state).toBe('cold-pressed');
    await expectIntegrity(db);
  });

  it('stops when the formulation changed since the draft began, and never merges (base check)', async () => {
    const db = await seeded();
    await openDraft(db, 'f-romesco-kitchen');
    await restoreRevision(db, 'f-romesco-kitchen', 'f-romesco-kitchen-r1');
    const before = await snapshot(db);
    const error = await adoptDraft(db, 'f-romesco-kitchen', { kind: 'revision', note: '' }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AdoptionError);
    expect((error as AdoptionError).refusal).toMatchObject({ reason: 'base-moved', baseRevisionId: 'f-romesco-kitchen-r2' });
    expect(await snapshot(db)).toBe(before);
    // The chef compares, then deliberately brings the draft up to date; now it can be adopted.
    await rebaseDraft(db, 'f-romesco-kitchen');
    const id = await adoptDraft(db, 'f-romesco-kitchen', { kind: 'revision', note: 'Back to 30 ml after comparing' });
    expect((await db.formulationRevisions.get(id))!.content.groups[0]!.lines[3]!.id).toBe('l-r-vinegar-2');
  });

  it('refuses a revision that would use itself, and names the path', async () => {
    const db = await seeded();
    const draft = await openDraft(db, 'f-peppers');
    const romesco = newLine({ target: { kind: 'preparation', preparationId: 'prep-romesco', formulationId: null }, quantity: readIngredientLine('50g', known).quantity, state: '', basis: null, scaling: null, uncertainties: [] });
    await saveDraft(db, 'f-peppers', { content: addLines(draft.content, draft.content.groups[0]!.id, [romesco]) });
    const error = (await adoptDraft(db, 'f-peppers', { kind: 'revision', note: '' }).catch((e: unknown) => e)) as AdoptionError;
    expect(error.refusal).toEqual({ reason: 'cycle', trail: ['Roasted peppers', 'Romesco', 'Roasted peppers'] });
    expect((await db.formulations.get('f-peppers'))!.adoptedRevisionId).toBe('f-peppers-r1');
  });

  it('refuses content whose references don’t resolve', async () => {
    const db = await seeded();
    const draft = await openDraft(db, 'f-peppers');
    await saveDraft(db, 'f-peppers', { content: updateLine(draft.content, 'l-pep-oil', { target: { kind: 'ingredient', ingredientId: 'ing-nowhere', productId: null } }) });
    const error = (await adoptDraft(db, 'f-peppers', { kind: 'revision', note: '' }).catch((e: unknown) => e)) as AdoptionError;
    expect(error.refusal.reason).toBe('integrity');
  });

  it('refuses to adopt an unchanged draft of an adopted formulation', async () => {
    const db = await seeded();
    await openDraft(db, 'f-peppers');
    await expect(adoptDraft(db, 'f-peppers', { kind: 'revision', note: '' })).rejects.toThrow(AdoptionError);
  });

  it('a formulation with revisions but none adopted: the draft starts from the latest, and adopting it is the chef’s act', async () => {
    const db = await seeded();
    await updateFormulationAbout(db, 'f-romesco-kitchen', {});
    await db.formulations.update('f-romesco-kitchen', { adoptedRevisionId: null }); // as imported from Mep without a current version
    const draft = await openDraft(db, 'f-romesco-kitchen');
    expect(draft.baseRevisionId).toBe('f-romesco-kitchen-r2');
    const id = await adoptDraft(db, 'f-romesco-kitchen', { kind: 'revision', note: 'Adopted as it is' });
    expect((await db.formulationRevisions.get(id))!.parentRevisionId).toBe('f-romesco-kitchen-r2');
    expect((await db.formulations.get('f-romesco-kitchen'))!.adoptedRevisionId).toBe(id);
  });

  it('keeps step ids through rewording, and a replaced step is a new element', async () => {
    const db = await seeded();
    let content = (await openDraft(db, 'f-peppers')).content;
    content = addStep(content, newStep('Roast the peppers until blackened', [], () => 'step-roast'));
    await saveDraft(db, 'f-peppers', { content });
    await adoptDraft(db, 'f-peppers', { kind: 'revision', note: '' });
    content = (await openDraft(db, 'f-peppers')).content;
    content = editStep(content, 'step-roast', 'Roast the peppers until well blackened', []);
    await saveDraft(db, 'f-peppers', { content });
    const r = await adoptDraft(db, 'f-peppers', { kind: 'correction', note: '' });
    expect((await db.formulationRevisions.get(r))!.content.steps[0]!.id).toBe('step-roast');
  });
});

describe('restore', () => {
  it('makes a new revision with the earlier content; history is never modified', async () => {
    const db = await seeded();
    const before = JSON.stringify(await revisionsOf(db, 'f-romesco-kitchen'));
    const id = await restoreRevision(db, 'f-romesco-kitchen', 'f-romesco-kitchen-r1');
    const all = await revisionsOf(db, 'f-romesco-kitchen');
    expect(JSON.stringify(all.slice(0, 2))).toBe(before);
    expect(all[2]).toMatchObject({ id, number: 3, changeKind: 'restore', parentRevisionId: 'f-romesco-kitchen-r2', changeNote: 'Restored revision 1' });
    expect(all[2]!.content).toEqual(all[0]!.content);
    await expectIntegrity(db);
  });
});

describe('creating and classifying (D130)', () => {
  it('a new preparation: "Not sure yet" by default is unknown, with no kitchen, personal practice and development not recorded', async () => {
    const db = await seeded();
    const { preparationId, formulationId } = await createPreparation(db, { name: 'Burnt onion oil', classification: 'unknown', kitchenId: KITCHEN });
    const f = (await db.formulations.get(formulationId))!;
    expect(f).toMatchObject({ preparationId, restriction: 'unknown', kitchenId: null, personalPractice: null, development: null, adoptedRevisionId: null, restrictionAssertion: null });
    const draft = (await draftOf(db, formulationId))!;
    expect(draft.baseRevisionId).toBeNull();
    const id = await adoptDraft(db, formulationId, { kind: 'revision', note: '' });
    expect((await db.formulationRevisions.get(id))!.changeKind).toBe('initial');
    await expectIntegrity(db);
  });

  it('workplace material keeps the suggested kitchen; "Not workplace material" is an assertion and nothing more', async () => {
    const db = await seeded();
    const work = await createPreparation(db, { name: 'House dressing', classification: 'workplace', kitchenId: KITCHEN });
    expect(await db.formulations.get(work.formulationId)).toMatchObject({ restriction: 'workplace', kitchenId: KITCHEN, restrictionAssertion: null });
    const own = await createFormulation(db, 'prep-hollandaise', { name: 'Mine', classification: 'personal', kitchenId: KITCHEN });
    const f = (await db.formulations.get(own))!;
    expect(f).toMatchObject({ restriction: 'personal', kitchenId: null, personalPractice: null });
    expect(f.restrictionAssertion?.assertedBy).toMatch(/^device /);
  });

  it('a new formulation is never chosen as the one in force', async () => {
    const db = await seeded();
    const id = await createFormulation(db, 'prep-stock', { name: '', classification: 'workplace', kitchenId: KITCHEN });
    const draft = (await draftOf(db, id))!;
    await saveDraft(db, id, { content: addLines(draft.content, draft.content.groups[0]!.id, [newLine(readIngredientLine('water 1l', known))]) });
    await adoptDraft(db, id, { kind: 'revision', note: '' });
    expect((await db.formulationChoices.toArray()).filter((c) => !c.deletedAt)).toHaveLength(0);
  });

  it('derivation inherits the strictest restriction, can only tighten it, and copies content with new ids', async () => {
    const db = await seeded();
    const { formulationId } = await deriveFormulation(db, 'f-romesco-kitchen', { relation: 'adaptation', name: 'Lighter' });
    const f = (await db.formulations.get(formulationId))!;
    expect(f).toMatchObject({ restriction: 'workplace', kitchenId: null, personalPractice: null, derivedFrom: { formulationId: 'f-romesco-kitchen', revisionId: 'f-romesco-kitchen-r2', relation: 'adaptation' } });
    const draft = (await draftOf(db, formulationId))!;
    expect(draft.content.groups[0]!.lines.map((l) => l.derivedFromLineId)).toContain('l-r-vinegar-2');
    expect(draft.content.groups[0]!.lines.map((l) => l.id)).not.toContain('l-r-vinegar-2');
    await expect(deriveFormulation(db, 'f-romesco-kitchen', { relation: 'copy', name: '', stricter: 'personal' })).rejects.toThrow(CreateError);
    // Loosening afterwards is only the chef's recorded assertion, never part of creation.
    await expect(setFormulationRestriction(db, formulationId, 'personal', null)).rejects.toThrow(RestrictionError);
    await expectIntegrity(db);
  });

  it('derives a related but independent preparation', async () => {
    const db = await seeded();
    const { preparationId, formulationId } = await deriveFormulation(db, 'f-hollandaise-classic', { relation: 'adaptation', name: '', asPreparation: 'Béarnaise' });
    expect((await db.preparations.get(preparationId))!.name).toBe('Béarnaise');
    expect((await db.formulations.get(formulationId))!.preparationId).toBe(preparationId);
  });

  it('metadata edits make no revision, and each dimension stays independent', async () => {
    const db = await seeded();
    const before = (await revisionsOf(db, 'f-peppers')).length;
    await updateFormulationAbout(db, 'f-peppers', { development: 'experimental', personalPractice: false, name: 'Charred', kitchenId: KITCHEN });
    const f = (await db.formulations.get('f-peppers')) as Formulation;
    expect(f).toMatchObject({ development: 'experimental', personalPractice: false, name: 'Charred', kitchenId: KITCHEN, restriction: 'personal' });
    expect((await revisionsOf(db, 'f-peppers')).length).toBe(before);
  });

  it('adds an ingredient only when asked, reusing one that already matches', async () => {
    const db = await seeded();
    expect(await createIngredient(db, 'butter')).toBe('ing-butter');
    const id = await createIngredient(db, 'yuzu kosho');
    expect((await db.ingredients.get(id))!).toMatchObject({ name: 'Yuzu kosho', allergens: null });
  });
});

describe('drafts in backups', () => {
  it('round-trips drafts through back up and restore', async () => {
    const db = await seeded();
    const draft = await openDraft(db, 'f-peppers');
    await saveDraft(db, 'f-peppers', { content: updateLine(draft.content, 'l-pep', { state: 'in the backup' }) });
    const { blob } = await backupToBlob(db, { appVersion: 'test' });
    const target = await emptyDatabase();
    opened.push(target);
    await restoreBackup(target, blob);
    expect((await draftOf(target, 'f-peppers'))!.content.groups[0]!.lines[0]!.state).toBe('in the backup');
    expect(((await target.formulationRevisions.toArray()) as FormulationRevision[]).length).toBe((await db.formulationRevisions.toArray()).length);
  });
});

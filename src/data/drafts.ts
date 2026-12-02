/**
 * Drafts (S2; GUS_ARCHITECTURE §4.3, D101, GUS §45). Developing work on a
 * formulation, kept apart from what's adopted:
 * - at most one draft per formulation; its id is the formulation's id;
 * - autosave (`saveDraft`) writes only here and never adopts;
 * - a draft lives in the database, so it survives navigation, reload,
 *   interruption and restart, and goes into backups;
 * - discarding is explicit and undoable (the tombstone keeps the content);
 *   nothing else ever discards a draft;
 * - drafts carry change metadata (D121) like every record, ready for continuity.
 *   When continuity arrives (S9), two devices' drafts of one formulation are
 *   both kept for the chef: never merged, never adopted by sync.
 * Adoption itself is in src/app/formulations/adopt.ts.
 */

import { blankContent, copyContent } from '../domain/formulations/editing';
import type { FormulationContent, RevisionYield } from '../domain/culinary/types';
import { createRecord, tombstone, updateRecord } from './records';
import type { Formulation, FormulationDraft, FormulationRevision, GusDatabase } from './schema';

export class DraftError extends Error {
  constructor(
    readonly reason: 'no-formulation' | 'no-draft',
    message: string,
  ) {
    super(message);
  }
}

/**
 * The formulation's head: the revision a new draft starts from and adoption
 * checks against. Its adopted revision; when none is adopted (Mep recipes with
 * no current version, D-1 to D-3), its latest; null when it has none.
 */
export async function headRevision(db: GusDatabase, formulation: Formulation): Promise<FormulationRevision | null> {
  if (formulation.adoptedRevisionId) {
    const adopted = await db.formulationRevisions.get(formulation.adoptedRevisionId);
    if (adopted && !adopted.deletedAt) return adopted;
  }
  const all = (await db.formulationRevisions.where('formulationId').equals(formulation.id).toArray()).filter((r) => !r.deletedAt);
  return all.sort((a, b) => b.number - a.number)[0] ?? null;
}

/** The formulation's draft, if it has one (read-only: safe in a live query). */
export async function draftOf(db: GusDatabase, formulationId: string): Promise<FormulationDraft | null> {
  const draft = await db.formulationDrafts.get(formulationId);
  return draft && !draft.deletedAt ? draft : null;
}

async function liveFormulation(db: GusDatabase, formulationId: string): Promise<Formulation> {
  const formulation = await db.formulations.get(formulationId);
  if (!formulation || formulation.deletedAt) throw new DraftError('no-formulation', 'That formulation no longer exists.');
  return formulation;
}

/**
 * Opens the formulation's draft, starting one from the head if there isn't
 * one. Starting a draft changes nothing adopted. A discarded draft's record is
 * reused (as a new change), so the history of the draft stays one record.
 */
export async function openDraft(db: GusDatabase, formulationId: string): Promise<FormulationDraft> {
  return db.transaction('rw', [db.meta, db.formulations, db.formulationRevisions, db.formulationDrafts], async () => {
    const existing = await draftOf(db, formulationId);
    if (existing) return existing;
    const formulation = await liveFormulation(db, formulationId);
    const head = await headRevision(db, formulation);
    const fields = {
      formulationId,
      baseRevisionId: head?.id ?? null,
      content: head ? copyContent(head.content) : blankContent(),
      yield: head?.yield ? structuredClone(head.yield) : null,
      startedAt: new Date().toISOString(),
    };
    if (await db.formulationDrafts.get(formulationId)) await updateRecord<FormulationDraft>(db, 'formulationDrafts', formulationId, fields, { revive: true });
    else await createRecord<FormulationDraft>(db, 'formulationDrafts', { id: formulationId, ...fields });
    return (await db.formulationDrafts.get(formulationId))!;
  });
}

/**
 * Starts the draft on the chef's first change in the editor, from what the
 * editor showed: the base it loaded and the content as changed. Opening the
 * editor only to look writes nothing. If a draft exists already (another tab
 * started one), it's returned unchanged and the caller saves over it.
 */
export async function beginDraft(db: GusDatabase, formulationId: string, baseRevisionId: string | null, content: FormulationContent, yieldValue: RevisionYield | null): Promise<FormulationDraft> {
  return db.transaction('rw', [db.meta, db.formulations, db.formulationRevisions, db.formulationDrafts], async () => {
    const existing = await draftOf(db, formulationId);
    if (existing) return existing;
    await liveFormulation(db, formulationId);
    if (baseRevisionId && (await db.formulationRevisions.get(baseRevisionId))?.formulationId !== formulationId) throw new DraftError('no-formulation', 'That revision belongs to another formulation.');
    const fields = { formulationId, baseRevisionId, content: copyContent(content), yield: yieldValue ? structuredClone(yieldValue) : null, startedAt: new Date().toISOString() };
    if (await db.formulationDrafts.get(formulationId)) await updateRecord<FormulationDraft>(db, 'formulationDrafts', formulationId, fields, { revive: true });
    else await createRecord<FormulationDraft>(db, 'formulationDrafts', { id: formulationId, ...fields });
    return (await db.formulationDrafts.get(formulationId))!;
  });
}

/** Starts a draft with given content (a new or derived formulation). Replaces nothing adopted. */
export async function startDraftWith(db: GusDatabase, formulationId: string, content: FormulationContent, yieldValue: RevisionYield | null): Promise<void> {
  await db.transaction('rw', [db.meta, db.formulations, db.formulationDrafts], async () => {
    await liveFormulation(db, formulationId);
    const fields = { formulationId, baseRevisionId: null, content: copyContent(content), yield: yieldValue, startedAt: new Date().toISOString() };
    if (await db.formulationDrafts.get(formulationId)) await updateRecord<FormulationDraft>(db, 'formulationDrafts', formulationId, fields, { revive: true });
    else await createRecord<FormulationDraft>(db, 'formulationDrafts', { id: formulationId, ...fields });
  });
}

/**
 * Autosave: writes the draft's content and yield. Never adopts, never touches
 * the formulation or its revisions. Refuses when the draft has gone (adopted or
 * discarded elsewhere), so the editor can say so instead of resurrecting it.
 */
export async function saveDraft(db: GusDatabase, formulationId: string, changes: { content?: FormulationContent; yield?: RevisionYield | null }): Promise<void> {
  await db.transaction('rw', [db.meta, db.formulationDrafts], async () => {
    if (!(await draftOf(db, formulationId))) throw new DraftError('no-draft', 'This draft was adopted or discarded, so it can’t be saved.');
    await updateRecord<FormulationDraft>(db, 'formulationDrafts', formulationId, changes);
  });
}

/** Discards the draft (explicit only). The content is kept in the tombstone for `undoDiscard`. */
export async function discardDraft(db: GusDatabase, formulationId: string): Promise<void> {
  await tombstone(db, 'formulationDrafts', formulationId);
}

/** Brings back a discarded draft as it was, unless a new draft was started since. */
export async function undoDiscard(db: GusDatabase, formulationId: string): Promise<void> {
  await db.transaction('rw', [db.meta, db.formulationDrafts], async () => {
    const draft = await db.formulationDrafts.get(formulationId);
    if (draft?.deletedAt) await updateRecord<FormulationDraft>(db, 'formulationDrafts', formulationId, {}, { revive: true });
  });
}

/**
 * Re-bases the draft on the formulation's current head, keeping the draft's
 * content: the chef's deliberate answer to "the formulation changed since this
 * draft began", after comparing. Nothing is merged.
 */
export async function rebaseDraft(db: GusDatabase, formulationId: string): Promise<void> {
  await db.transaction('rw', [db.meta, db.formulations, db.formulationRevisions, db.formulationDrafts], async () => {
    const formulation = await liveFormulation(db, formulationId);
    if (!(await draftOf(db, formulationId))) throw new DraftError('no-draft', 'There’s no draft to bring up to date.');
    const head = await headRevision(db, formulation);
    await updateRecord<FormulationDraft>(db, 'formulationDrafts', formulationId, { baseRevisionId: head?.id ?? null });
  });
}

/** Every live draft, newest first: for "Drafts not adopted" in the Library. */
export async function allDrafts(db: GusDatabase): Promise<FormulationDraft[]> {
  return (await db.formulationDrafts.toArray()).filter((d) => !d.deletedAt).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

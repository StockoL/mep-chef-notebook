/**
 * Workplace marking for captures and media (DECISION 76, docs/WORKPLACE_CAPTURES.md).
 *
 * Recipes (variations), dishes and menus are marked true or false
 * (DECISION 72). Notes and media can also be "not known yet" (null), which
 * every capture starts as. For anything leaving the device, null counts as
 * workplace.
 *
 * A media row keeps its own mark, so removing whatever uses it never lifts a
 * restriction. Automatic changes only ever make a mark stricter; only the
 * chef loosens one, and marking something "mine" is the chef's assertion,
 * not proof of who owns what's in it.
 */

import { db as appDb, WORKPLACE_REVIEW_KEY, WORKPLACE_UNCONFIRMED_KEY, type MepDatabase } from './db';
import { getSetting, setSetting } from './settings';
import type { Id, Variation, WorkplaceMark } from './types';

/** The strictest of several marks: workplace, then not known, then the chef's own. */
export function strictest(...marks: WorkplaceMark[]): WorkplaceMark {
  if (marks.some((m) => m === true)) return true;
  if (marks.some((m) => m === null)) return null;
  return false;
}

/** Whether something must be kept back from anything leaving the device. Not known counts as workplace. */
export function isRestricted(mark: WorkplaceMark): boolean {
  return mark !== false;
}

/**
 * A photo's or recording's restriction now: the strictest of its own mark and
 * the marks of whatever uses it. A technique has no mark of its own, so its
 * photos count by their own.
 */
export async function effectiveMediaWorkplace(mediaId: Id, database: MepDatabase = appDb): Promise<WorkplaceMark> {
  const media = await database.media.get(mediaId);
  const marks: WorkplaceMark[] = [media?.workplace ?? null];
  const notes = await database.notes.filter((n) => n.mediaIds.includes(mediaId)).toArray();
  marks.push(...notes.map((n) => n.workplace));
  const dishes = await database.dishes.filter((d) => d.platingPhotoId === mediaId).toArray();
  marks.push(...dishes.map((d) => d.workplace));
  if (await database.products.filter((p) => p.labelPhotoId === mediaId).count()) marks.push(true);
  if (await database.sheets.filter((s) => s.photoId === mediaId).count()) marks.push(true);
  return strictest(...marks);
}

/**
 * The chef says whose a note is: the kitchen's (true), theirs (false) or not
 * known (null). Its photos and recordings follow, since they're the note's
 * own; this is the one place a mark can be loosened, and only by the chef.
 */
export async function setNoteWorkplace(noteId: Id, mark: WorkplaceMark, database: MepDatabase = appDb): Promise<void> {
  await database.transaction('rw', [database.notes, database.media, database.products, database.sheets], async () => {
    const note = await database.notes.get(noteId);
    if (!note) return;
    await database.notes.update(noteId, { workplace: mark });
    for (const mediaId of note.mediaIds) await database.media.update(mediaId, { workplace: await allowedMediaMark(mediaId, mark, database) });
  });
}

export interface WorkplaceSummary {
  workplaceNotes: number;
  unknownNotes: number;
  workplaceMedia: number;
  unknownMedia: number;
}

/** How much workplace and not-yet-known material the notebook holds: for the backup warning. */
export async function workplaceSummary(database: MepDatabase = appDb): Promise<WorkplaceSummary> {
  const [notes, media] = await Promise.all([database.notes.toArray(), database.media.toArray()]);
  return {
    workplaceNotes: notes.filter((n) => n.workplace === true).length,
    unknownNotes: notes.filter((n) => n.workplace === null).length,
    workplaceMedia: media.filter((m) => m.workplace === true).length,
    unknownMedia: media.filter((m) => m.workplace === null).length,
  };
}

/** True when a backup or move would carry workplace or not-yet-known material, so the chef is told. */
export function holdsRestricted(summary: WorkplaceSummary): boolean {
  return summary.workplaceNotes + summary.unknownNotes + summary.workplaceMedia + summary.unknownMedia > 0;
}

/**
 * The chef says whose a photo or recording is, on a technique or a dish
 * (DECISION 76). Explicit, so it may loosen the photo's own mark; whatever
 * uses it still counts (a workplace dish keeps its photo restricted, see
 * effectiveMediaWorkplace). Product label and paper-sheet photos have no such
 * control: products and kitchen sheets always belong to the kitchen.
 */
/**
 * Photos that are the kitchen's by what they are: a product's label and a
 * photo of the kitchen's paper sheet (DECISION 76). Their own mark is always
 * workplace, whatever is asked. Other photos only *inherit* a restriction
 * (e.g. a plating photo on a workplace dish): those may carry the chef's own
 * mark and still be restricted through `effectiveMediaWorkplace`.
 */
export async function isInherentlyWorkplace(mediaId: Id, database: MepDatabase = appDb): Promise<boolean> {
  if (await database.products.filter((p) => p.labelPhotoId === mediaId).count()) return true;
  return (await database.sheets.filter((s) => s.photoId === mediaId).count()) > 0;
}
async function allowedMediaMark(mediaId: Id, mark: WorkplaceMark, database: MepDatabase): Promise<WorkplaceMark> {
  return mark !== true && (await isInherentlyWorkplace(mediaId, database)) ? true : mark;
}
/**
 * The chef marks a photo or video (an explicit choice: the only other way a
 * media mark is loosened besides its note's). Label and sheet photos stay
 * workplace: asking for anything else changes nothing. Returns the mark kept.
 */
export async function setMediaWorkplace(mediaId: Id, mark: WorkplaceMark, database: MepDatabase = appDb): Promise<WorkplaceMark> {
  return database.transaction('rw', [database.media, database.products, database.sheets], async () => {
    const kept = await allowedMediaMark(mediaId, mark, database);
    await database.media.update(mediaId, { workplace: kept });
    return kept;
  });
}

/** Why a recipe is on the "whose is it?" list. */
export type ReviewReason = 'restored-copy' | 'unknown-capture';

export interface ReviewItem {
  variation: Variation;
  componentName: string;
  reason: ReviewReason;
}

/**
 * Recipes whose workplace mark the chef hasn't chosen: copies the v14
 * upgrade made workplace again, and recipes made from a capture whose owner
 * isn't known (treated as workplace, not confirmed as the kitchen's). Never
 * required: they stay restricted until the chef says otherwise.
 */
export async function listWorkplaceReview(database: MepDatabase = appDb): Promise<ReviewItem[]> {
  const restored = (await getSetting<string[]>(WORKPLACE_REVIEW_KEY, database)) ?? [];
  const unknown = (await getSetting<string[]>(WORKPLACE_UNCONFIRMED_KEY, database)) ?? [];
  const reasons = new Map<string, ReviewReason>([...unknown.map((id) => [id, 'unknown-capture'] as const), ...restored.map((id) => [id, 'restored-copy'] as const)]);
  const variations = (await database.variations.bulkGet([...reasons.keys()])).filter((v): v is Variation => v !== undefined);
  const components = new Map((await database.components.bulkGet(variations.map((v) => v.componentId))).filter((c) => c !== undefined).map((c) => [c.id, c.name]));
  return variations.map((variation) => ({ variation, componentName: components.get(variation.componentId) ?? 'A recipe', reason: reasons.get(variation.id)! }));
}

/** Whether a recipe is restricted only because the capture it came from isn't marked yet. */
export async function isUnconfirmedWorkplace(variationId: Id, database: MepDatabase = appDb): Promise<boolean> {
  return ((await getSetting<string[]>(WORKPLACE_UNCONFIRMED_KEY, database)) ?? []).includes(variationId);
}

/** Remembers a recipe made from a not-known capture (notes.ts → sortToNewComponent). */
export async function noteUnconfirmedWorkplace(variationId: Id, database: MepDatabase = appDb): Promise<void> {
  const ids = (await getSetting<string[]>(WORKPLACE_UNCONFIRMED_KEY, database)) ?? [];
  if (!ids.includes(variationId)) await setSetting(WORKPLACE_UNCONFIRMED_KEY, [...ids, variationId], database);
}

/**
 * The chef chooses whose a recipe is (from the review list or the recipe's
 * switch): sets the mark and takes it off both lists.
 */
export async function chooseRecipeWorkplace(variationId: Id, workplace: boolean, database: MepDatabase = appDb): Promise<void> {
  await database.variations.update(variationId, { workplace });
  await dismissWorkplaceReview(variationId, database);
}

/** Takes a recipe off the review lists (the chef has chosen, or doesn't want to now). */
export async function dismissWorkplaceReview(variationId: Id, database: MepDatabase = appDb): Promise<void> {
  for (const key of [WORKPLACE_REVIEW_KEY, WORKPLACE_UNCONFIRMED_KEY]) {
    const ids = (await getSetting<string[]>(key, database)) ?? [];
    if (ids.includes(variationId)) await setSetting(key, ids.filter((id) => id !== variationId), database);
  }
}

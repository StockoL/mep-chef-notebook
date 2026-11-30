import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { strToU8, zipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ASSIGNMENTS_V10, DISH_LINES_V10, DISHES_V8, MepDatabase, SCHEMA_V1, SCHEMA_VERSION, TABLES_ADDED } from './db';
import { exportData } from './exportData';
import { newId } from './ids';
import { importData } from './importData';
import { createKitchen, setPlace } from './kitchens';
import { createDish, createIngredient, getVariationInUse, setDishPhoto, updateDish } from './library';
import { markWorkplaceV14 } from './migrations';
import { createMediaNote, createTextNote, deleteNote, returnToInbox, sortToKitchenNote, sortToNewComponent } from './notes';
import { createProduct, setProductLabelPhoto } from './products';
import { getOrCreateSheet, setSheetPhoto } from './sheets';
import { addTechniqueMedia, createTechnique, sortToTechnique } from './techniques';
import { freshDatabase } from './testing';
import { NO_KITCHEN_ID } from './types';
import { addAttempt, createVariation, forkVariation } from './variations';
import { chooseRecipeWorkplace, effectiveMediaWorkplace, holdsRestricted, isInherentlyWorkplace, isRestricted, isUnconfirmedWorkplace, listWorkplaceReview, setMediaWorkplace, setNoteWorkplace, strictest, workplaceSummary } from './workplace';
import { setVariationWorkplace } from './variations';
import { bulkUpdateDishes } from './bulk';
import { createJournalEntry } from './journal';

const photo = () => new Blob(['jpeg bytes'], { type: 'image/jpeg' });

let db: MepDatabase;
let kitchenId: string;
beforeEach(async () => {
  db = await freshDatabase();
  kitchenId = await createKitchen('Dumbleton Hall', db);
  await setPlace(kitchenId, db);
});
afterEach(async () => {
  await db.delete();
});

describe('workplace marks: the rules (DECISION 76)', () => {
  it('strictest: workplace, then not known, then the chef’s own; not known counts as restricted', () => {
    expect(strictest(false, null)).toBe(null);
    expect(strictest(false, true, null)).toBe(true);
    expect(strictest(false, false)).toBe(false);
    expect(isRestricted(null)).toBe(true);
    expect(isRestricted(true)).toBe(true);
    expect(isRestricted(false)).toBe(false);
  });
});

describe('capturing (DECISION 76)', () => {
  it('every capture starts not known, in a kitchen and under No kitchen, with nothing asked', async () => {
    const text = await createTextNote('Pass everything through the chinois', db);
    const shot = await createMediaNote(photo(), db);
    await setPlace(NO_KITCHEN_ID, db);
    const agency = await createMediaNote(photo(), db);
    for (const id of [text, shot, agency]) expect((await db.notes.get(id))!.workplace).toBeNull();
    for (const id of [shot, agency]) {
      const [mediaId] = (await db.notes.get(id))!.mediaIds;
      expect((await db.media.get(mediaId!))!.workplace).toBeNull();
    }
  });

  it('journal entries and attempts written in the app start not known too', async () => {
    const entry = await createJournalEntry('observation', 'Mackerel skin went soggy', [], db);
    expect((await db.notes.get(entry))!.workplace).toBeNull();
    const component = await sortToNewComponent(await createTextNote('Celeriac purée', db), 'Celeriac purée', db);
    const variation = (await getVariationInUse(component, kitchenId, db))!;
    const attempt = await addAttempt(component, variation.id, 'Too loose', kitchenId, db);
    expect((await db.notes.get(attempt))!.workplace).toBeNull();
  });
});

describe('organising never weakens a mark', () => {
  it('a not-known capture under No kitchen becomes a workplace recipe; one marked mine becomes the chef’s own', async () => {
    await setPlace(NO_KITCHEN_ID, db);
    const unknown = await createMediaNote(photo(), db);
    const component = await sortToNewComponent(unknown, 'Shallot gel', db);
    expect((await getVariationInUse(component, NO_KITCHEN_ID, db))!.workplace).toBe(true);
    // The capture keeps its own mark: sorting doesn't decide whose it is.
    expect((await db.notes.get(unknown))!.workplace).toBeNull();

    const mine = await createTextNote('My own dashi ratio', db);
    await setNoteWorkplace(mine, false, db);
    const dashi = await sortToNewComponent(mine, 'Dashi', db);
    expect((await getVariationInUse(dashi, NO_KITCHEN_ID, db))!.workplace).toBe(false);
  });

  it('sorting into a kitchen note or a technique, and back to the inbox, keeps the mark', async () => {
    const note = await createMediaNote(photo(), db);
    await setNoteWorkplace(note, true, db);
    await sortToKitchenNote(note, db);
    expect((await db.notes.get(note))!.workplace).toBe(true);
    await returnToInbox(note, db);
    const technique = await createTechnique('Quenelle', db);
    await sortToTechnique(note, technique, db);
    expect((await db.notes.get(note))!.workplace).toBe(true);
    const [mediaId] = (await db.notes.get(note))!.mediaIds;
    expect((await db.media.get(mediaId!))!.workplace).toBe(true);
  });

  it('copying a house recipe keeps it workplace; copying the chef’s own keeps it theirs', async () => {
    const note = await createTextNote('Beurre blanc', db);
    const component = await sortToNewComponent(note, 'Beurre blanc', db);
    const house = (await getVariationInUse(component, kitchenId, db))!;
    expect(house.workplace).toBe(true);
    const copy = await forkVariation(house.id, db);
    expect((await db.variations.get(copy))!.workplace).toBe(true);
    const idea = await createVariation(component, { source: 'idea', sourceDetail: null }, db);
    const ideaCopy = await forkVariation(idea, db);
    expect((await db.variations.get(ideaCopy))!.workplace).toBe(false);
  });

  it('deleting the original capture leaves what came from it as it was', async () => {
    const note = await createMediaNote(photo(), db);
    const component = await sortToNewComponent(note, 'Pickled shallot', db);
    await deleteNote(note, db);
    expect((await getVariationInUse(component, kitchenId, db))!.workplace).toBe(true);
  });
});

describe('media marks only get stricter on their own', () => {
  it('label photos and paper sheets are workplace; a plating photo follows its dish', async () => {
    const ingredient = await createIngredient('Mayonnaise', db);
    const product = await createProduct(ingredient, kitchenId, 'Hellmann’s', db);
    await setProductLabelPhoto(product, photo(), db);
    const label = (await db.products.get(product))!.labelPhotoId!;
    expect((await db.media.get(label))!.workplace).toBe(true);

    const sheet = await getOrCreateSheet(kitchenId, '2026-12-01', [], db);
    await setSheetPhoto(sheet, photo(), db);
    expect((await db.media.get((await db.sheets.get(sheet))!.photoId!))!.workplace).toBe(true);

    const house = await createDish('Burrata', kitchenId, db);
    await setDishPhoto(house, photo(), db);
    expect((await db.media.get((await db.dishes.get(house))!.platingPhotoId!))!.workplace).toBe(true);
    const own = await createDish('My crudo', null, db);
    await setDishPhoto(own, photo(), db);
    expect((await db.media.get((await db.dishes.get(own))!.platingPhotoId!))!.workplace).toBeNull();
  });

  it('marking a dish workplace makes its photo workplace; unmarking it, or Undo, never loosens the photo', async () => {
    const dish = await createDish('My crudo', null, db);
    await setDishPhoto(dish, photo(), db);
    const photoId = (await db.dishes.get(dish))!.platingPhotoId!;
    await updateDish(dish, { workplace: true }, db);
    expect((await db.media.get(photoId))!.workplace).toBe(true);
    await updateDish(dish, { workplace: false }, db);
    expect((await db.media.get(photoId))!.workplace).toBe(true);
    expect(await effectiveMediaWorkplace(photoId, db)).toBe(true);

    const other = await createDish('My tartare', null, db);
    await setDishPhoto(other, photo(), db);
    const otherPhoto = (await db.dishes.get(other))!.platingPhotoId!;
    await bulkUpdateDishes([other], { kind: 'workplace', workplace: true }, db);
    expect((await db.media.get(otherPhoto))!.workplace).toBe(true);
  });

  it('a photo’s restriction is the strictest of its own mark and everything using it', async () => {
    const note = await createMediaNote(photo(), db);
    const [mediaId] = (await db.notes.get(note))!.mediaIds;
    expect(await effectiveMediaWorkplace(mediaId!, db)).toBeNull();
    await setNoteWorkplace(note, true, db);
    expect(await effectiveMediaWorkplace(mediaId!, db)).toBe(true);
    // Only the chef loosens it, through the note.
    await setNoteWorkplace(note, false, db);
    expect((await db.media.get(mediaId!))!.workplace).toBe(false);
    expect(await effectiveMediaWorkplace(mediaId!, db)).toBe(false);
  });

  it('a technique photo starts not known', async () => {
    const technique = await createTechnique('Tourné', db);
    await addTechniqueMedia(technique, photo(), db);
    const [mediaId] = (await db.techniques.get(technique))!.mediaIds;
    expect((await db.media.get(mediaId!))!.workplace).toBeNull();
  });
});

describe('completing the correction: choosing whose it is', () => {
  it('a recipe sorted from a not-known note is restricted but unconfirmed, and listed for checking', async () => {
    await setPlace(NO_KITCHEN_ID, db);
    const note = await createTextNote('Shallot gel: 10% agar?', db);
    const component = await sortToNewComponent(note, 'Shallot gel', db);
    const variation = (await getVariationInUse(component, NO_KITCHEN_ID, db))!;
    expect(variation.workplace).toBe(true);
    expect(await isUnconfirmedWorkplace(variation.id, db)).toBe(true);
    expect((await db.notes.get(note))!.workplace).toBeNull();
    expect((await listWorkplaceReview(db)).map((item) => [item.componentName, item.reason])).toEqual([['Shallot gel', 'unknown-capture']]);
    // A note already marked as the kitchen's is confirmed, so nothing to check.
    const house = await createTextNote('House beurre blanc', db);
    await setNoteWorkplace(house, true, db);
    const blanc = await sortToNewComponent(house, 'Beurre blanc', db);
    expect(await isUnconfirmedWorkplace((await getVariationInUse(blanc, NO_KITCHEN_ID, db))!.id, db)).toBe(false);
  });

  it('choosing either way confirms the recipe and clears it from the list; the note keeps its own mark', async () => {
    await setPlace(NO_KITCHEN_ID, db);
    const note = await createTextNote('Pickling liquor 3-2-1', db);
    const component = await sortToNewComponent(note, 'Pickling liquor', db);
    const variation = (await getVariationInUse(component, NO_KITCHEN_ID, db))!;
    await chooseRecipeWorkplace(variation.id, false, db);
    expect((await db.variations.get(variation.id))!.workplace).toBe(false);
    expect(await isUnconfirmedWorkplace(variation.id, db)).toBe(false);
    expect(await listWorkplaceReview(db)).toEqual([]);
    expect((await db.notes.get(note))!.workplace).toBeNull();

    const other = await sortToNewComponent(await createTextNote('Brine 6%', db), 'Brine', db);
    const brine = (await getVariationInUse(other, NO_KITCHEN_ID, db))!;
    // The recipe page's switch goes through the same choice.
    await setVariationWorkplace(brine.id, true, db);
    expect(await isUnconfirmedWorkplace(brine.id, db)).toBe(false);
    expect((await db.variations.get(brine.id))!.workplace).toBe(true);
  });

  it('a photo can be marked explicitly; a workplace dish, label or sheet still restricts it', async () => {
    const technique = await createTechnique('Tourné', db);
    await addTechniqueMedia(technique, photo(), db);
    const [techniquePhoto] = (await db.techniques.get(technique))!.mediaIds;
    await setMediaWorkplace(techniquePhoto!, false, db);
    expect(await effectiveMediaWorkplace(techniquePhoto!, db)).toBe(false);
    await setMediaWorkplace(techniquePhoto!, true, db);
    expect(await effectiveMediaWorkplace(techniquePhoto!, db)).toBe(true);

    const house = await createDish('Burrata', kitchenId, db);
    await setDishPhoto(house, photo(), db);
    const plating = (await db.dishes.get(house))!.platingPhotoId!;
    await setMediaWorkplace(plating, false, db);
    expect((await db.media.get(plating))!.workplace).toBe(false);
    expect(await effectiveMediaWorkplace(plating, db)).toBe(true);

    const ingredient = await createIngredient('Mayonnaise', db);
    const product = await createProduct(ingredient, kitchenId, 'Hellmann’s', db);
    await setProductLabelPhoto(product, photo(), db);
    const label = (await db.products.get(product))!.labelPhotoId!;
    await setMediaWorkplace(label, false, db);
    expect(await effectiveMediaWorkplace(label, db)).toBe(true);
  });

  it('label and paper-sheet photos never store anything but workplace; inherited restrictions still allow a personal mark', async () => {
    const ingredient = await createIngredient('Crème fraîche', db);
    const product = await createProduct(ingredient, kitchenId, 'Isigny', db);
    await setProductLabelPhoto(product, photo(), db);
    const label = (await db.products.get(product))!.labelPhotoId!;
    for (const mark of [false, null] as const) {
      expect(await setMediaWorkplace(label, mark, db)).toBe(true);
      expect((await db.media.get(label))!.workplace).toBe(true);
    }

    const sheet = await getOrCreateSheet(kitchenId, '2026-12-02', [], db);
    await setSheetPhoto(sheet, photo(), db);
    const paper = (await db.sheets.get(sheet))!.photoId!;
    expect(await setMediaWorkplace(paper, false, db)).toBe(true);
    expect((await db.media.get(paper))!.workplace).toBe(true);
    expect(await isInherentlyWorkplace(paper, db)).toBe(true);

    // A plating photo only inherits: its own mark can be the chef's, the dish still restricts it.
    const house = await createDish('Burrata', kitchenId, db);
    await setDishPhoto(house, photo(), db);
    const plating = (await db.dishes.get(house))!.platingPhotoId!;
    expect(await isInherentlyWorkplace(plating, db)).toBe(false);
    expect(await setMediaWorkplace(plating, false, db)).toBe(false);
    expect(await effectiveMediaWorkplace(plating, db)).toBe(true);
  });

  it('a journal entry can be marked from its editor, and its photos follow', async () => {
    const entry = await createJournalEntry('observation', 'Our ice cream base split at 85 °C', [], db);
    expect((await db.notes.get(entry))!.workplace).toBeNull();
    await setNoteWorkplace(entry, false, db);
    expect((await db.notes.get(entry))!.workplace).toBe(false);
    await setNoteWorkplace(entry, null, db);
    expect((await db.notes.get(entry))!.workplace).toBeNull();
  });
});

describe('backups keep everything (DECISION 76)', () => {
  it('a backup round-trips every note and media mark, and the summary says when there’s material to warn about', async () => {
    const unknown = await createMediaNote(photo(), db);
    const mine = await createTextNote('Mine', db);
    await setNoteWorkplace(mine, false, db);
    const kitchens = await createTextNote('House rule', db);
    await setNoteWorkplace(kitchens, true, db);
    const summary = await workplaceSummary(db);
    expect(summary).toEqual({ workplaceNotes: 1, unknownNotes: 1, workplaceMedia: 0, unknownMedia: 1 });
    expect(holdsRestricted(summary)).toBe(true);

    const copy = new MepDatabase(`wp-copy-${newId()}`);
    await copy.open();
    await importData(await exportData(db), copy);
    for (const id of [unknown, mine, kitchens]) expect((await copy.notes.get(id))!.workplace).toEqual((await db.notes.get(id))!.workplace);
    const [mediaId] = (await db.notes.get(unknown))!.mediaIds;
    expect((await copy.media.get(mediaId!))!.workplace).toBeNull();
    await copy.delete();
  });
});

describe('schema v14 migration', () => {
  const row = <T extends object>(fields: T) => ({ createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-02-02T00:00:00.000Z', ...fields });
  const variation = (id: string, fields: object) =>
    row({ id, componentId: 'c', source: 'mine', kitchenId: null, sourceDetail: null, forkedFromId: null, status: 'draft', baseYield: null, note: '', suggestedToChef: null, currentVersionId: null, workplace: false, ...fields });
  const tables = {
    notes: [
      row({ id: 'inbox', kind: 'inbox', body: 'x', mediaIds: ['m-note'], kitchenId: 'dumbleton', sectionId: null, links: [], journal: null }),
      row({ id: 'kitchen', kind: 'kitchen', body: 'Chinois everything', mediaIds: [], kitchenId: 'dumbleton', sectionId: null, links: [], journal: null }),
      row({ id: 'attempt', kind: 'attempt', body: 'Too loose', mediaIds: [], kitchenId: 'none', sectionId: null, links: [], journal: null }),
    ],
    media: [
      row({ id: 'm-note', type: 'image/jpeg' }),
      row({ id: 'm-label', type: 'image/jpeg' }),
      row({ id: 'm-sheet', type: 'image/jpeg' }),
      row({ id: 'm-house-dish', type: 'image/jpeg' }),
      row({ id: 'm-own-dish', type: 'image/jpeg' }),
    ],
    products: [row({ id: 'p', ingredientId: 'i', kitchenId: 'dumbleton', labelPhotoId: 'm-label' })],
    sheets: [row({ id: 's', kitchenId: 'dumbleton', date: '2026-11-30', sectionIds: [], photoId: 'm-sheet' })],
    dishes: [
      row({ id: 'house', name: 'Burrata', kitchenId: 'dumbleton', workplace: true, description: '', platingPhotoId: 'm-house-dish', platingSpec: '', tagIds: [] }),
      row({ id: 'own', name: 'My crudo', kitchenId: null, workplace: false, description: '', platingPhotoId: 'm-own-dish', platingSpec: '', tagIds: [] }),
    ],
    variations: [
      variation('house', { source: 'house', kitchenId: 'dumbleton', workplace: true }),
      variation('copy', { forkedFromId: 'house' }),
      variation('copy-of-copy', { forkedFromId: 'copy' }),
      variation('own', {}),
      variation('copy-of-own', { forkedFromId: 'own' }),
    ],
  };
  const expected = {
    notes: { inbox: null, kitchen: null, attempt: null },
    media: { 'm-note': null, 'm-label': true, 'm-sheet': true, 'm-house-dish': true, 'm-own-dish': null },
    variations: { house: true, copy: true, 'copy-of-copy': true, own: false, 'copy-of-own': false },
  };

  it('the pure step: stricter only, copies of copies followed, safe to run twice', () => {
    const first = markWorkplaceV14(tables as never);
    expect(first.workplaceMedia.sort()).toEqual(['m-house-dish', 'm-label', 'm-sheet']);
    expect(first.restoredForks.sort()).toEqual(['copy', 'copy-of-copy']);
    const after = {
      ...tables,
      media: tables.media.map((m) => ({ ...m, workplace: first.workplaceMedia.includes(m.id) ? true : null })),
      variations: tables.variations.map((v) => ({ ...v, workplace: first.restoredForks.includes(v.id) ? true : v.workplace })),
    };
    expect(markWorkplaceV14(after as never)).toEqual({ workplaceMedia: [], restoredForks: [] });
  });

  it('on the phone and from a v13 export: conservative marks, nothing deleted, timestamps kept, copies listed for review', async () => {
    const name = `v13-${newId()}`;
    const old = new Dexie(name);
    old.version(13).stores({ ...SCHEMA_V1, dishes: DISHES_V8, dishComponents: DISH_LINES_V10, menuSectionAssignments: ASSIGNMENTS_V10, ...TABLES_ADDED });
    await old.open();
    for (const [table, rows] of Object.entries(tables)) {
      await old.table(table).bulkAdd(table === 'media' ? rows.map((r) => ({ ...r, blob: new Blob(['x'], { type: 'image/jpeg' }) })) : rows);
    }
    old.close();
    const upgraded = new MepDatabase(name);
    await upgraded.open();
    expect(upgraded.verno).toBe(SCHEMA_VERSION);

    const files: Record<string, Uint8Array> = {};
    const exportedMedia = tables.media.map((m) => {
      files[`media/${m.id}.jpg`] = strToU8('x');
      return { ...m, file: `media/${m.id}.jpg` };
    });
    const imported = new MepDatabase(`import-v13-${newId()}`);
    await imported.open();
    await importData(
      zipSync({ ...files, 'data.json': strToU8(JSON.stringify({ format: 'mep-export', formatVersion: 1, schemaVersion: 13, tables: { ...tables, media: exportedMedia } })) }),
      imported,
    );

    for (const database of [upgraded, imported]) {
      for (const [id, mark] of Object.entries(expected.notes)) expect((await database.notes.get(id))!.workplace).toBe(mark);
      for (const [id, mark] of Object.entries(expected.media)) expect((await database.media.get(id))!.workplace).toBe(mark);
      for (const [id, mark] of Object.entries(expected.variations)) expect((await database.variations.get(id))!.workplace).toBe(mark);
      expect(await database.notes.count()).toBe(3);
      expect(await database.media.count()).toBe(5);
      expect((await database.notes.get('kitchen'))!.updatedAt).toBe('2026-02-02T00:00:00.000Z');
      expect((await listWorkplaceReview(database)).map((item) => item.variation.id).sort()).toEqual(['copy', 'copy-of-copy']);
      await database.delete();
    }
  });
});

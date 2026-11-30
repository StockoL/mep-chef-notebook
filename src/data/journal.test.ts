import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { strToU8, zipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ASSIGNMENTS_V10, DISH_LINES_V10, DISHES_V8, MepDatabase, SCHEMA_V1, SCHEMA_VERSION, TABLES_ADDED } from './db';
import { exportData } from './exportData';
import { newId } from './ids';
import { importData } from './importData';
import {
  createJournalEntry,
  journalFor,
  linkJournal,
  listJournal,
  recentLessons,
  reopenHypothesis,
  resolveHypothesis,
  returnJournalToInbox,
  setJournalType,
  sortToJournal,
  unlinkJournal,
} from './journal';
import { createKitchen, setPlace } from './kitchens';
import { createComponent, createDish } from './library';
import { createTextNote } from './notes';
import { goalSuggestions } from './report';
import { freshDatabase } from './testing';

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

describe('the culinary journal (J1, J2; DECISIONS 64, 73)', () => {
  it('mackerel: an observation, a hypothesis tested and confirmed, then a lesson, all on the dish page', async () => {
    const dish = await createDish('Mackerel, rhubarb', kitchenId, db);
    const about = { kind: 'dish' as const, id: dish };
    const seen = await createJournalEntry('observation', 'Mackerel skin went soggy on table 4', [about], db);
    const guess = await createJournalEntry('hypothesis', 'Pan not hot enough?', [about], db);
    expect((await db.notes.get(guess))!.journal).toEqual({ type: 'hypothesis', status: 'open', outcome: '', history: [] });
    expect((await listJournal({ openOnly: true }, db)).map((n) => n.id)).toEqual([guess]);

    await resolveHypothesis(guess, 'confirmed', 'Smoking-hot pan: crisp every time', db);
    const tested = (await db.notes.get(guess))!.journal!;
    expect(tested).toMatchObject({ type: 'hypothesis', status: 'confirmed', outcome: 'Smoking-hot pan: crisp every time' });
    expect(tested.history.map((h) => h.what)).toEqual(['Confirmed: Smoking-hot pan: crisp every time']);
    expect(await listJournal({ openOnly: true }, db)).toEqual([]);

    const lesson = await createJournalEntry('lesson', 'Heat the pan 2 minutes before the fish goes in', [about], db);
    // The dish page: lesson first, then the confirmed hypothesis, then the rest.
    expect((await journalFor(about, db)).map((n) => n.id)).toEqual([lesson, guess, seen]);
    expect((await goalSuggestions(kitchenId, new Date(), db)).map((g) => g.text)).toContain('Heat the pan 2 minutes before the fish goes in');
    expect((await recentLessons(new Date(Date.now() + 30 * 86_400_000), 14, db)).length).toBe(0);
  });

  it('a hypothesis ruled out, then reopened; a type change is kept in the history', async () => {
    const guess = await createJournalEntry('hypothesis', 'Too much salt in the brine?', [], db);
    await resolveHypothesis(guess, 'ruled-out', '', db);
    await reopenHypothesis(guess, db);
    await setJournalType(guess, 'observation', db);
    const info = (await db.notes.get(guess))!.journal!;
    expect(info).toMatchObject({ type: 'observation', status: null });
    expect(info.history.map((h) => h.what)).toEqual(['Ruled out', 'Reopened', 'Was: hypothesis']);
    await expect(resolveHypothesis(guess, 'confirmed', '', db)).rejects.toThrow(/Only a hypothesis/);
  });

  it('sorts a captured note into the journal (and back), links and unlinks', async () => {
    const note = await createTextNote('Beurre blanc split at 9pm', db);
    await sortToJournal(note, 'observation', db);
    const sauce = await createComponent('Beurre blanc', kitchenId, db);
    await linkJournal(note, { kind: 'component', id: sauce }, db);
    await linkJournal(note, { kind: 'component', id: sauce }, db);
    expect((await db.notes.get(note))!.links).toEqual([{ kind: 'component', id: sauce }]);
    expect((await journalFor({ kind: 'component', id: sauce }, db)).map((n) => n.body)).toEqual(['Beurre blanc split at 9pm']);
    await unlinkJournal(note, { kind: 'component', id: sauce }, db);
    expect(await journalFor({ kind: 'component', id: sauce }, db)).toEqual([]);
    await returnJournalToInbox(note, db);
    expect(await db.notes.get(note)).toMatchObject({ kind: 'inbox', journal: null });
    await expect(createJournalEntry('lesson', '   ', [], db)).rejects.toThrow(/Write what happened/);
  });

  it('round-trips through export and import', async () => {
    const guess = await createJournalEntry('hypothesis', 'Pan not hot enough?', [], db);
    await resolveHypothesis(guess, 'confirmed', 'yes', db);
    const copy = new MepDatabase(`journal-copy-${newId()}`);
    await copy.open();
    await importData(await exportData(db), copy);
    expect(await copy.notes.get(guess)).toEqual(await db.notes.get(guess));
    await copy.delete();
  });
});

describe('schema v13', () => {
  it('every note gets journal: null, on the phone and from an older export, timestamps kept', async () => {
    const note = { id: 'n1', kind: 'inbox', body: 'x', mediaIds: [], kitchenId: 'k', sectionId: null, links: [], createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-02-02T00:00:00.000Z' };
    const name = `v12-${newId()}`;
    const old = new Dexie(name);
    old.version(12).stores({ ...SCHEMA_V1, dishes: DISHES_V8, dishComponents: DISH_LINES_V10, menuSectionAssignments: ASSIGNMENTS_V10, ...TABLES_ADDED });
    await old.open();
    await old.table('notes').add(note);
    old.close();
    const upgraded = new MepDatabase(name);
    await upgraded.open();
    expect(upgraded.verno).toBe(SCHEMA_VERSION);
    // v14 adds the workplace mark too (DECISION 76).
    expect(await upgraded.notes.get('n1')).toEqual({ ...note, journal: null, workplace: null });
    await upgraded.delete();

    const imported = new MepDatabase(`import-v12-${newId()}`);
    await imported.open();
    await importData(zipSync({ 'data.json': strToU8(JSON.stringify({ format: 'mep-export', formatVersion: 1, schemaVersion: 12, tables: { notes: [note] } })) }), imported);
    expect(await imported.notes.get('n1')).toEqual({ ...note, journal: null, workplace: null });
    await imported.delete();
  });
});

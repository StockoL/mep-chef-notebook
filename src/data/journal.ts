/**
 * The culinary journal (Phase 15, DECISIONS 64, 73): what happened on shift
 * and what it taught, kept apart from recipes. Each entry is a note
 * (kind 'journal') marked as an observation, a hypothesis, a finding or a
 * lesson, linked to the dishes, components, ingredients, techniques or sheet
 * items it's about.
 *
 * A hypothesis stays a guess until the chef confirms or rules it out; the
 * entry keeps its history, so a guess never quietly hardens into a rule.
 * Nothing here is ever asked for during service: entries are written when
 * the chef chooses, by sorting a captured note or after the shift.
 */

import { db as appDb, type MepDatabase } from './db';
import { nowTimestamp } from './ids';
import { getPlace } from './kitchens';
import { ListError } from './lists';
import type { Id, JournalInfo, JournalType, Note, NoteLink } from './types';

export const JOURNAL_TYPES: { value: JournalType; label: string; hint: string }[] = [
  { value: 'observation', label: 'Observation', hint: 'What you saw: “mackerel skin went soggy”.' },
  { value: 'hypothesis', label: 'Hypothesis', hint: 'Your guess at why, to test: “pan not hot enough?”.' },
  { value: 'finding', label: 'Finding', hint: 'What testing showed: “smoking-hot pan, skin crisp every time”.' },
  { value: 'lesson', label: 'Lesson', hint: 'What to do next time: “heat the pan for 2 minutes first”.' },
];

const TYPE_LABEL = Object.fromEntries(JOURNAL_TYPES.map((t) => [t.value, t.label])) as Record<JournalType, string>;

function freshInfo(type: JournalType): JournalInfo {
  return { type, status: type === 'hypothesis' ? 'open' : null, outcome: '', history: [] };
}

function journalOf(note: Note | undefined): JournalInfo {
  if (!note || note.kind !== 'journal' || !note.journal) throw new ListError('That journal entry no longer exists.');
  return note.journal;
}

/** A new entry, written after the shift (or any time). Returns its id. */
export async function createJournalEntry(type: JournalType, body: string, links: NoteLink[] = [], database: MepDatabase = appDb): Promise<Id> {
  if (!body.trim()) throw new ListError('Write what happened first.');
  const { kitchenId } = await getPlace(database);
  return database.notes.add({ kind: 'journal', journal: freshInfo(type), body: body.trim(), mediaIds: [], kitchenId, sectionId: null, links, workplace: null });
}

/** A captured note (inbox) becomes a journal entry, keeping its photo or voice note. */
export async function sortToJournal(noteId: Id, type: JournalType, database: MepDatabase = appDb): Promise<void> {
  const note = await database.notes.get(noteId);
  if (!note) throw new ListError('That note no longer exists.');
  await database.notes.update(noteId, { kind: 'journal', journal: freshInfo(type) });
}

/** Undo of sortToJournal: back to the inbox as it was. */
export async function returnJournalToInbox(noteId: Id, database: MepDatabase = appDb): Promise<void> {
  await database.notes.update(noteId, { kind: 'inbox', journal: null });
}

/** Changes what an entry is ("it was really a lesson"), noted in its history. */
export async function setJournalType(noteId: Id, type: JournalType, database: MepDatabase = appDb): Promise<void> {
  const note = await database.notes.get(noteId);
  const info = journalOf(note);
  if (info.type === type) return;
  await database.notes.update(noteId, {
    journal: {
      ...info,
      type,
      status: type === 'hypothesis' ? (info.status ?? 'open') : null,
      history: [...info.history, { at: nowTimestamp(), what: `Was: ${TYPE_LABEL[info.type].toLowerCase()}` }],
    },
  });
}

/**
 * A tested hypothesis: confirmed or ruled out, with what was found. The
 * entry stays a hypothesis (what was guessed) with its outcome and history.
 */
export async function resolveHypothesis(noteId: Id, status: 'confirmed' | 'ruled-out', outcome: string, database: MepDatabase = appDb): Promise<void> {
  const note = await database.notes.get(noteId);
  const info = journalOf(note);
  if (info.type !== 'hypothesis') throw new ListError('Only a hypothesis can be confirmed or ruled out.');
  const said = status === 'confirmed' ? 'Confirmed' : 'Ruled out';
  await database.notes.update(noteId, {
    journal: { ...info, status, outcome: outcome.trim(), history: [...info.history, { at: nowTimestamp(), what: outcome.trim() ? `${said}: ${outcome.trim()}` : said }] },
  });
}

/** A hypothesis back to open (tested again, or marked by mistake), noted in its history. */
export async function reopenHypothesis(noteId: Id, database: MepDatabase = appDb): Promise<void> {
  const note = await database.notes.get(noteId);
  const info = journalOf(note);
  if (info.type !== 'hypothesis' || info.status === 'open') return;
  await database.notes.update(noteId, { journal: { ...info, status: 'open', history: [...info.history, { at: nowTimestamp(), what: 'Reopened' }] } });
}

/** Links an entry to what it's about (once). */
export async function linkJournal(noteId: Id, link: NoteLink, database: MepDatabase = appDb): Promise<void> {
  const note = await database.notes.get(noteId);
  journalOf(note);
  if (note!.links.some((l) => l.kind === link.kind && l.id === link.id)) return;
  await database.notes.update(noteId, { links: [...note!.links, link] });
}

export async function unlinkJournal(noteId: Id, link: NoteLink, database: MepDatabase = appDb): Promise<void> {
  const note = await database.notes.get(noteId);
  journalOf(note);
  await database.notes.update(noteId, { links: note!.links.filter((l) => !(l.kind === link.kind && l.id === link.id)) });
}

export interface JournalFilter {
  type?: JournalType | null;
  /** Hypotheses still open. */
  openOnly?: boolean;
  about?: NoteLink | null;
}

/** Journal entries, newest first, filtered by type, open hypotheses or what they're about. */
export async function listJournal(filter: JournalFilter = {}, database: MepDatabase = appDb): Promise<Note[]> {
  const entries = await database.notes.where('kind').equals('journal').toArray();
  return entries
    .filter((n) => n.journal)
    .filter((n) => !filter.type || n.journal!.type === filter.type)
    .filter((n) => !filter.openOnly || (n.journal!.type === 'hypothesis' && n.journal!.status === 'open'))
    .filter((n) => !filter.about || n.links.some((l) => l.kind === filter.about!.kind && l.id === filter.about!.id))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** A library page's entries (J2): lessons and findings first, then the rest, newest first. */
export async function journalFor(about: NoteLink, database: MepDatabase = appDb): Promise<Note[]> {
  const rank = (n: Note) => (n.journal!.type === 'lesson' ? 0 : n.journal!.type === 'finding' || n.journal!.status === 'confirmed' ? 1 : 2);
  return (await listJournal({ about }, database)).sort((a, b) => rank(a) - rank(b));
}

/** Lessons from the last `days` days, for the weekly goal suggestions. */
export async function recentLessons(now = new Date(), days = 14, database: MepDatabase = appDb): Promise<Note[]> {
  const since = new Date(now.getTime() - days * 86_400_000).toISOString();
  return (await listJournal({ type: 'lesson' }, database)).filter((n) => n.createdAt >= since);
}

// ─── For the screens ──────────────────────────────────────────────────────

export interface LinkLabel {
  link: NoteLink;
  name: string;
  /** "Dish", "Component", "Task on Mon 30 Nov"… */
  what: string;
}

/** Names for an entry's links, in their order; links to things since deleted are left out. */
export async function describeLinks(links: NoteLink[], database: MepDatabase = appDb): Promise<LinkLabel[]> {
  const out: LinkLabel[] = [];
  for (const link of links) {
    if (link.kind === 'dish') {
      const row = await database.dishes.get(link.id);
      if (row) out.push({ link, name: row.name, what: 'Dish' });
    } else if (link.kind === 'component') {
      const row = await database.components.get(link.id);
      if (row) out.push({ link, name: row.name, what: 'Component' });
    } else if (link.kind === 'ingredient') {
      const row = await database.ingredients.get(link.id);
      if (row) out.push({ link, name: row.name, what: 'Ingredient' });
    } else if (link.kind === 'technique') {
      const row = await database.techniques.get(link.id);
      if (row) out.push({ link, name: row.name, what: 'Technique' });
    } else if (link.kind === 'sheet-item') {
      const item = await database.sheetItems.get(link.id);
      if (!item) continue;
      const sheet = await database.sheets.get(item.sheetId);
      const component = item.componentId ? await database.components.get(item.componentId) : undefined;
      const sectionItem = item.sectionItemId ? await database.sectionItems.get(item.sectionItemId) : undefined;
      const ingredient = sectionItem?.ingredientId ? await database.ingredients.get(sectionItem.ingredientId) : undefined;
      const name = component?.name ?? item.text ?? ingredient?.name ?? 'A task';
      out.push({ link, name, what: sheet ? `Task on ${new Date(`${sheet.date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}` : 'Task' });
    }
  }
  return out;
}

/** Today's sheet's items in this kitchen, to link an entry to a task ("the beurre blanc that split"). */
export async function todaysTasks(today: string, database: MepDatabase = appDb): Promise<LinkLabel[]> {
  const { kitchenId } = await getPlace(database);
  const sheets = await database.sheets.where('[kitchenId+date]').equals([kitchenId, today]).toArray();
  const items = (await database.sheetItems.where('sheetId').anyOf(sheets.map((s) => s.id)).toArray()).sort((a, b) => a.order - b.order);
  return describeLinks(items.map((i) => ({ kind: 'sheet-item' as const, id: i.id })), database);
}

/** Open hypotheses, for the menu's count. */
export async function countOpenHypotheses(database: MepDatabase = appDb): Promise<number> {
  return (await listJournal({ openOnly: true }, database)).length;
}

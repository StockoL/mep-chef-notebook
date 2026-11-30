/**
 * The culinary journal (Phase 15, J1–J2; DECISIONS 64, 73).
 *
 * - Journal (menu → Journal): every entry, newest first, filtered by what
 *   it is, or by open hypotheses still to test. "+ New entry" writes one.
 * - An entry's page: what it is, what was written, what it's about, and its
 *   history; a hypothesis is confirmed or ruled out from here, with what was
 *   found. Edit changes the type, the words and what it's about.
 * - JournalFor: a library page's entries (lessons first), so they're there
 *   the next time you make it.
 * Nothing here is asked for during service.
 */

import { setNoteWorkplace } from '../../data/workplace';
import { WhoseControl } from '../components/Whose';
import { useLocation } from 'preact-iso';
import { useState } from 'preact/hooks';
import { toCalendarDate } from '../../core/time/calendar';
import {
  createJournalEntry,
  describeLinks,
  journalFor,
  JOURNAL_TYPES,
  linkJournal,
  listJournal,
  reopenHypothesis,
  resolveHypothesis,
  setJournalType,
  todaysTasks,
  unlinkJournal,
  type LinkLabel,
} from '../../data/journal';
import { deleteNote, getNote, restoreNote, updateNoteBody } from '../../data/notes';
import { searchLibrary } from '../../data/search';
import type { JournalType, Note, NoteLink } from '../../data/types';
import { ChipChoice } from '../components/Controls';
import { TextAreaField } from '../components/LibraryEditors';
import { MediaView } from '../components/MediaView';
import { ScreenHeader } from '../components/ScreenHeader';
import { Sheet } from '../components/Sheet';
import { showMessage } from '../components/UndoBar';
import { errorText } from '../errorText';
import { formatWhen } from '../format';
import { useEditMode } from '../hooks/useEditMode';
import { useLiveQuery } from '../hooks/useLiveQuery';
import { Icon } from '../icons';
import { paths } from '../router';
import { trackSave } from '../saveStatus';

const TYPE_LABEL = Object.fromEntries(JOURNAL_TYPES.map((t) => [t.value, t.label])) as Record<JournalType, string>;
const BACK = { href: paths.journal, label: 'Journal' };
const PLURAL: Record<JournalType, string> = { observation: 'Observations', hypothesis: 'Hypotheses', finding: 'Findings', lesson: 'Lessons' };

/** "Hypothesis · confirmed", "Lesson". */
function typeLine(note: Note): string {
  const info = note.journal!;
  if (info.type !== 'hypothesis') return TYPE_LABEL[info.type];
  return `Hypothesis · ${info.status === 'confirmed' ? 'confirmed' : info.status === 'ruled-out' ? 'ruled out' : 'to test'}`;
}

function hrefFor(link: NoteLink): string {
  if (link.kind === 'dish') return paths.dish(link.id);
  if (link.kind === 'component') return paths.component(link.id);
  if (link.kind === 'ingredient') return paths.ingredient(link.id);
  if (link.kind === 'technique') return paths.technique(link.id);
  return paths.today;
}

// ─── The list ─────────────────────────────────────────────────────────────

type Show = JournalType | 'to-test' | 'all';

export function Journal() {
  const [show, setShow] = useState<Show>('all');
  const entries = useLiveQuery(
    () => listJournal(show === 'all' ? {} : show === 'to-test' ? { openOnly: true } : { type: show }),
    [show],
  );
  return (
    <section class="flow">
      <ScreenHeader title="Journal" />
      <p class="field__hint">What happened and what it taught: a guess stays a guess until you’ve tested it.</p>
      <a class="button" data-variant="primary" href={paths.journalNew()}>
        + New entry
      </a>
      <ChipChoice<Show>
        label="Show"
        choices={[{ value: 'all', label: 'All' }, { value: 'to-test', label: 'To test' }, ...JOURNAL_TYPES.map((t) => ({ value: t.value as Show, label: PLURAL[t.value] }))]}
        value={show}
        onChange={(v) => setShow(v ?? 'all')}
        reel
      />
      {entries?.length === 0 && (
        <div class="empty-state">
          <p>{show === 'all' ? 'Nothing yet. Sort a captured note into the journal, or write one after the shift.' : 'Nothing here.'}</p>
        </div>
      )}
      <EntryRows entries={entries ?? []} />
    </section>
  );
}

function EntryRows({ entries }: { entries: Note[] }) {
  return (
    <ul class="row-list" role="list">
      {entries.map((n) => (
        <li key={n.id}>
          <a class="list-row" href={paths.journalEntry(n.id)}>
            <span class="list-row__main">
              <span class="list-row__title note-text">{n.body.split('\n')[0] || (n.mediaIds.length ? 'Photo or voice note' : '…')}</span>
              <span class="list-row__meta">
                {typeLine(n)} · {formatWhen(n.createdAt)}
              </span>
            </span>
            <Icon name="chevron-right" />
          </a>
        </li>
      ))}
    </ul>
  );
}

// ─── A new entry ──────────────────────────────────────────────────────────

/** /journal/new, optionally `?about=dish:<id>` and `?type=lesson`. */
export function NewJournalEntry() {
  const { query, route } = useLocation();
  const [kind, id] = (query.about ?? '').split(':');
  const [type, setType] = useState<JournalType>((JOURNAL_TYPES.some((t) => t.value === query.type) ? query.type : 'observation') as JournalType);
  const [body, setBody] = useState('');
  const [links, setLinks] = useState<NoteLink[]>(kind && id ? [{ kind: kind as NoteLink['kind'], id }] : []);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState('');
  const labels = useLiveQuery(() => describeLinks(links), [links.map((l) => l.id).join(',')]);

  async function save(event: Event) {
    event.preventDefault();
    try {
      const entryId = await trackSave(createJournalEntry(type, body, links));
      route(paths.journalEntry(entryId), true);
      showMessage(`${TYPE_LABEL[type]} saved to your journal.`);
    } catch (e) {
      setError(errorText(e, 'Couldn’t save it.'));
    }
  }

  return (
    <form class="flow" onSubmit={save}>
      <ScreenHeader title="New journal entry" back={BACK} />
      <ChipChoice<JournalType> label="It’s" choices={JOURNAL_TYPES.map((t) => ({ value: t.value, label: t.label }))} value={type} onChange={(v) => v && setType(v)} />
      <p class="field__hint">{JOURNAL_TYPES.find((t) => t.value === type)!.hint}</p>
      <div class="field">
        <label class="label" for="journal-body">
          {type === 'hypothesis' ? 'Your guess' : type === 'lesson' ? 'Next time' : 'What happened'}
        </label>
        <textarea class="input" id="journal-body" rows={4} value={body} onInput={(e) => setBody(e.currentTarget.value)} />
        {error && <p class="field__error">{error}</p>}
      </div>
      <AboutList labels={labels ?? []} onRemove={(link) => setLinks(links.filter((l) => !(l.kind === link.kind && l.id === link.id)))} onAdd={() => setPicking(true)} />
      <button class="button" type="submit" data-variant="primary" disabled={!body.trim()}>
        Save
      </button>
      <Sheet open={picking} onClose={() => setPicking(false)} title="What’s it about?">
        {picking && (
          <LinkPicker
            onPick={(link) => {
              if (!links.some((l) => l.kind === link.kind && l.id === link.id)) setLinks([...links, link]);
              setPicking(false);
            }}
          />
        )}
      </Sheet>
    </form>
  );
}

/** What an entry is about, each removable, and "+ What it's about". Edit and new only. */
function AboutList({ labels, onRemove, onAdd }: { labels: LinkLabel[]; onRemove: (link: NoteLink) => void; onAdd: () => void }) {
  return (
    <div class="flow" style={{ '--flow-space': 'var(--space-2xs)' }}>
      <p class="label">About</p>
      {labels.length > 0 && (
        <ul class="row-list" role="list">
          {labels.map((l) => (
            <li key={l.link.kind + l.link.id}>
              <div class="list-row" data-static>
                <span class="list-row__main">
                  <span class="list-row__title">{l.name}</span>
                  <span class="list-row__meta">{l.what}</span>
                </span>
                <button class="button" type="button" data-variant="ghost" aria-label={`Take off ${l.name}`} onClick={() => onRemove(l.link)}>
                  <Icon name="bin" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <button class="button" type="button" onClick={onAdd}>
        + What it’s about
      </button>
    </div>
  );
}

/** Search the library, or pick a task on today's sheet. */
function LinkPicker({ onPick }: { onPick: (link: NoteLink) => void }) {
  const [query, setQuery] = useState('');
  const results = useLiveQuery(() => searchLibrary(query), [query]);
  const tasks = useLiveQuery(() => todaysTasks(toCalendarDate(new Date())));
  const groups: { label: string; rows: { link: NoteLink; name: string }[] }[] = results
    ? [
        { label: 'Dishes', rows: results.dishes.map((d) => ({ link: { kind: 'dish', id: d.id }, name: d.name })) },
        { label: 'Components', rows: results.components.map((c) => ({ link: { kind: 'component', id: c.id }, name: c.name })) },
        { label: 'Ingredients', rows: results.ingredients.map((i) => ({ link: { kind: 'ingredient', id: i.id }, name: i.name })) },
        { label: 'Techniques', rows: results.techniques.map((t) => ({ link: { kind: 'technique', id: t.id }, name: t.name })) },
      ]
    : [];
  if (!query.trim() && tasks?.length) groups.push({ label: 'On today’s sheet', rows: tasks.map((t) => ({ link: t.link, name: t.name })) });
  return (
    <div class="flow">
      <input class="input" type="search" aria-label="Search the library" placeholder="Search dishes, components, ingredients…" autocomplete="off" value={query} onInput={(e) => setQuery(e.currentTarget.value)} />
      {groups
        .filter((g) => g.rows.length > 0)
        .map((g) => (
          <div key={g.label} class="flow" style={{ '--flow-space': 'var(--space-2xs)' }}>
            <h3 class="section-label">{g.label}</h3>
            <ul class="row-list" role="list">
              {g.rows.slice(0, 12).map((r) => (
                <li key={r.link.kind + r.link.id}>
                  <button class="list-row" type="button" onClick={() => onPick(r.link)}>
                    <span class="list-row__main">
                      <span class="list-row__title">{r.name}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
    </div>
  );
}

// ─── An entry ─────────────────────────────────────────────────────────────

/** /journal/:id: read by default; Edit for the type, words and what it's about. */
export function JournalEntryPage({ id = '' }: { id?: string }) {
  const { route } = useLocation();
  const { editing, start, done } = useEditMode();
  const note = useLiveQuery(() => getNote(id), [id]);
  const labels = useLiveQuery(async () => (note ? describeLinks(note.links) : []), [note?.links.map((l) => l.kind + l.id).join(',')]);
  const [testing, setTesting] = useState<'confirmed' | 'ruled-out' | null>(null);
  const [picking, setPicking] = useState(false);

  if (note === undefined) return <ScreenHeader title="" back={BACK} />;
  if (!note || note.kind !== 'journal' || !note.journal) {
    return (
      <section class="flow">
        <ScreenHeader title="Not in the journal" back={BACK} />
        <p>This entry has been deleted or sorted elsewhere.</p>
      </section>
    );
  }
  const info = note.journal;
  const title = TYPE_LABEL[info.type];

  async function remove() {
    const deleted = await deleteNote(id);
    route(paths.journal);
    if (deleted) showMessage('Journal entry deleted.', () => restoreNote(deleted));
  }

  if (editing) {
    return (
      <section class="flow mode-swap" key={`${id}-edit`}>
        <ScreenHeader title={title} back={BACK} action={{ label: 'Done', onClick: done }} />
        <ChipChoice<JournalType>
          label="It’s"
          choices={JOURNAL_TYPES.map((t) => ({ value: t.value, label: t.label }))}
          value={info.type}
          onChange={(type) => type && trackSave(setJournalType(id, type))}
        />
        <TextAreaField id="journal-body" label="What you wrote" value={note.body} onSave={(body) => updateNoteBody(id, body)} />
        <WhoseControl mark={note.workplace} onChange={(mark) => void trackSave(setNoteWorkplace(id, mark))} />
        <AboutList labels={labels ?? []} onRemove={(link) => trackSave(unlinkJournal(id, link))} onAdd={() => setPicking(true)} />
        <button class="button" type="button" data-variant="danger" onClick={remove}>
          Delete entry
        </button>
        <Sheet open={picking} onClose={() => setPicking(false)} title="What’s it about?">
          {picking && (
            <LinkPicker
              onPick={async (link) => {
                await trackSave(linkJournal(id, link));
                setPicking(false);
              }}
            />
          )}
        </Sheet>
      </section>
    );
  }

  return (
    <section class="flow mode-swap" key={id}>
      <ScreenHeader title={title} back={BACK} action={{ label: 'Edit', onClick: start }} meta={info.type === 'hypothesis' && info.status === 'open' ? `To test · ${formatWhen(note.createdAt)}` : formatWhen(note.createdAt)} />
      {note.mediaIds.map((mediaId) => (
        <MediaView key={mediaId} id={mediaId} />
      ))}
      <p class="note-text journal-body">{note.body}</p>
      {info.type === 'hypothesis' && info.status !== 'open' && (
        <p class="journal-outcome" data-status={info.status}>
          <strong>{info.status === 'confirmed' ? 'Confirmed' : 'Ruled out'}</strong>
          {info.outcome ? `: ${info.outcome}` : ''}
        </p>
      )}
      {info.type === 'hypothesis' && (
        <div class="cluster" style={{ '--gutter': 'var(--space-2xs)' }}>
          {info.status === 'open' ? (
            <>
              <button class="button" type="button" onClick={() => setTesting('confirmed')}>
                Confirmed…
              </button>
              <button class="button" type="button" onClick={() => setTesting('ruled-out')}>
                Ruled out…
              </button>
            </>
          ) : (
            <button class="button" type="button" data-variant="ghost" onClick={() => trackSave(reopenHypothesis(id))}>
              Reopen
            </button>
          )}
        </div>
      )}
      {labels && labels.length > 0 && (
        <section class="flow" aria-labelledby="journal-about" style={{ '--flow-space': 'var(--space-2xs)' }}>
          <h2 class="section-label" id="journal-about">
            About
          </h2>
          <ul class="row-list" role="list">
            {labels.map((l) => (
              <li key={l.link.kind + l.link.id}>
                <a class="list-row" href={hrefFor(l.link)}>
                  <span class="list-row__main">
                    <span class="list-row__title">{l.name}</span>
                    <span class="list-row__meta">{l.what}</span>
                  </span>
                  <Icon name="chevron-right" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      {info.history.length > 0 && (
        <section class="flow" aria-labelledby="journal-history" style={{ '--flow-space': 'var(--space-2xs)' }}>
          <h2 class="section-label" id="journal-history">
            History
          </h2>
          <ul class="journal-history" role="list">
            <li>Written {formatWhen(note.createdAt)}</li>
            {info.history.map((h, i) => (
              <li key={i}>
                {h.what} · {formatWhen(h.at)}
              </li>
            ))}
          </ul>
        </section>
      )}
      <Sheet open={testing !== null} onClose={() => setTesting(null)} title={testing === 'confirmed' ? 'Confirmed: what did you find?' : 'Ruled out: what did you find?'}>
        {testing && (
          <ResolveForm
            onSave={async (outcome) => {
              await trackSave(resolveHypothesis(id, testing, outcome));
              setTesting(null);
              showMessage(testing === 'confirmed' ? 'Marked confirmed.' : 'Marked ruled out.', () => reopenHypothesis(id));
            }}
          />
        )}
      </Sheet>
    </section>
  );
}

function ResolveForm({ onSave }: { onSave: (outcome: string) => Promise<void> }) {
  const [outcome, setOutcome] = useState('');
  return (
    <form
      class="flow"
      onSubmit={(e) => {
        e.preventDefault();
        void onSave(outcome);
      }}
    >
      <div class="field">
        <label class="label" for="journal-outcome">
          What you found (optional)
        </label>
        <textarea class="input" id="journal-outcome" rows={3} value={outcome} onInput={(e) => setOutcome(e.currentTarget.value)} />
        <p class="field__hint">Kept with the guess, so you can see how you got there.</p>
      </div>
      <button class="button" type="submit" data-variant="primary">
        Save
      </button>
    </form>
  );
}

// ─── On a library page ────────────────────────────────────────────────────

/** A dish's, component's, ingredient's or technique's journal entries (J2): lessons first. Nothing to type into. */
export function JournalFor({ about, writeLink = true }: { about: NoteLink; writeLink?: boolean }) {
  const entries = useLiveQuery(() => journalFor(about), [about.kind, about.id]);
  if (!entries || entries.length === 0) return null;
  return (
    <section class="flow" aria-labelledby={`journal-${about.id}`} style={{ '--flow-space': 'var(--space-2xs)' }}>
      <h2 class="section-label" id={`journal-${about.id}`}>
        From your journal
      </h2>
      <EntryRows entries={entries} />
      {writeLink && (
        <a class="link-button" href={paths.journalNew(about)}>
          Write another
        </a>
      )}
    </section>
  );
}

/** "Write in the journal about this", for the folded part of a library page. */
export function WriteAbout({ about }: { about: NoteLink }) {
  return (
    <a class="link-button" href={paths.journalNew(about)}>
      Write in the journal about this
    </a>
  );
}

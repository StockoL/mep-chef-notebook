/**
 * Developing a formulation (S2; GUS §40, §45; GUS_ARCHITECTURE §4.3, §4.6).
 *
 * Reading stays the default: this is a separate screen, opened from the recipe
 * ("Edit", or a section's own "Edit"). Purpose-built section editors keep the
 * recipe's order: ingredients (rows, groups, bulk paste), method (steps, cues),
 * guidance, yield. A live preview shows the draft as it will read once adopted:
 * beside the editor on the desk, a tab away on narrow screens (both keep their
 * place and work, ParallelWorkspace).
 *
 * Three separate acts, always told apart:
 * - editing changes what's on screen;
 * - the draft is saved automatically (useDraft), and that never adopts;
 * - adopting is deliberate ("Adopt…"), with the chef's answer to "a correction
 *   or a revision?" (D128), in one transaction (src/app/formulations/adopt.ts).
 * Escape never discards: it closes a dialog at most. Discarding is its own
 * confirmed action, with Undo.
 *
 * Identity (§4.6): rows commit as the chef types; whether a line or step is the
 * same element is judged against the draft's base revision (editing.ts).
 *
 * Desk keys: Enter in an ingredient row moves to the next (a new row at the
 * end); ↑/↓ move between rows; Ctrl+S saves now; Ctrl+Enter opens Adopt.
 *
 * Tap counts (phone): recipe → Edit = 1; a small correction = type, then
 * Adopt = 1, choose correction = 1, confirm = 1 (4 taps besides typing).
 */

import { useRoute } from 'preact-iso';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { notebook } from '../../app/notebook';
import { AdoptionError, adoptDraft, type AdoptionRefusal } from '../../app/formulations/adopt';
import { createIngredient, loadCulinaryData } from '../../data/culinary';
import { editorView, targetName, type EditorView } from '../../data/development';
import { beginDraft, discardDraft, draftOf, rebaseDraft, undoDiscard } from '../../data/drafts';
import type { FormulationContent, FormulationRevision, IngredientLine, LineTarget, MethodStep, RevisionYield } from '../../domain/culinary/types';
import {
  addCue,
  addGroup,
  addGuidance,
  addLines,
  addStep,
  blankContent,
  editCue,
  editGuidance,
  editStep,
  moveLine,
  moveStep,
  newLine,
  newStep,
  removeCue,
  removeGroup,
  removeGuidance,
  removeLine,
  removeStep,
  renameGroup,
  splitStep,
  updateLine,
  type GuidanceSection,
  type LineFields,
} from '../../domain/formulations/editing';
import { readIngredientLine, readIngredientList, readStepParts, splitMethod, type Known } from '../../domain/formulations/reading';
import { culinaryData, walkFormulation } from '../../domain/formulations/walk';
import { composeLine, displayQuantity } from '../../domain/quantity/format';
import { readLine } from '../../domain/quantity/read';
import type { CueKind } from '../../domain/culinary/types';
import { ParallelWorkspace } from '../../ui/compositions/Compositions';
import { useLiveQuery } from '../../ui/hooks/useLiveQuery';
import { useStored } from '../../ui/hooks/useStored';
import { Icon } from '../../ui/primitives/Icon';
import { ConfirmDialog, Dialog } from '../../ui/primitives/Dialog';
import { Notice, PageHeading } from '../../ui/primitives/Page';
import { LineRows } from './PreparationPage';
import { GuidanceSections, MethodSteps } from './Reading';
import { useDraft, type SaveStatus, type Working } from './useDraft';
import { BASIS_TEXT, CUE_TEXT, SCALING_TEXT } from './words';

export function FormulationEditorScreen() {
  const { params } = useRoute();
  const id = params.id!;
  const view = useLiveQuery(() => editorView(notebook, id), [id]);
  if (view === undefined) return <p>Opening…</p>;
  if (view === null) return <Notice tone="warning">This formulation isn’t in the notebook.</Notice>;
  return <Editor key={id} view={view} />;
}

/** What the editor starts from: the draft, else the head, else nothing yet. */
function startingPoint(view: EditorView): Working & { baseRevisionId: string | null } {
  if (view.draft) return { content: view.draft.content, yield: view.draft.yield, baseRevisionId: view.draft.baseRevisionId };
  if (view.head) return { content: structuredClone(view.head.content), yield: view.head.yield ? structuredClone(view.head.yield) : null, baseRevisionId: view.head.id };
  return { content: blankContent(), yield: null, baseRevisionId: null };
}

const STATUS_TEXT: Record<SaveStatus, string> = {
  unchanged: 'No changes yet',
  saving: 'Saving…',
  saved: 'Draft saved · not adopted',
  failed: 'Save failed: your changes are still here',
  gone: 'This draft was adopted or discarded elsewhere',
};

function Editor({ view }: { view: EditorView }) {
  const [kitchenId] = useStored<string | null>('kitchen', null);
  const start = useMemo(() => startingPoint(view), []);
  const draft = useDraft(view.formulation.id, { content: start.content, yield: start.yield }, { baseRevisionId: start.baseRevisionId, hasDraft: Boolean(view.draft) });
  // The revision identity is judged against: the draft's base (or what the editor opened from).
  const [baseId, setBaseId] = useState(start.baseRevisionId);
  const base = view.draft ? view.base : baseId && view.head?.id === baseId ? view.head : null;
  const [adopting, setAdopting] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [message, setMessage] = useState<{ text: string; undo?: () => Promise<void>; href?: string } | null>(null);
  const [active, setActive] = useState('edit');

  const content = draft.working.content;
  const known: Known = { ingredients: view.ingredients, preparations: view.preparations };
  const change = (fn: (c: FormulationContent) => FormulationContent) => draft.update({ ...draft.latest.current, content: fn(draft.latest.current.content) });
  const recipeHref = `/library/preparation/${view.preparation.id}?f=${view.formulation.id}`;
  const baseMoved = Boolean(view.draft && (view.head?.id ?? null) !== view.draft.baseRevisionId);

  // Desk keys for the whole editor.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      if (event.key === 's') {
        event.preventDefault();
        void draft.flush();
      } else if (event.key === 'Enter') {
        event.preventDefault();
        setAdopting(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const afterAdopt = async (number: number) => {
    const head = (await editorView(notebook, view.formulation.id))?.head ?? null;
    if (head) draft.reset({ content: structuredClone(head.content), yield: head.yield }, { exists: false, baseRevisionId: head.id });
    setBaseId(head?.id ?? null);
    setAdopting(false);
    setMessage({ text: `Adopted as revision ${number}.`, href: recipeHref });
  };

  const discard = async () => {
    await draft.flush();
    await discardDraft(notebook, view.formulation.id);
    const head = view.head;
    draft.reset(head ? { content: structuredClone(head.content), yield: head.yield } : { content: blankContent(), yield: null }, { exists: false, baseRevisionId: head?.id ?? null });
    setBaseId(head?.id ?? null);
    setDiscarding(false);
    setMessage({
      text: 'Draft discarded. The recipe is as adopted.',
      undo: async () => {
        await undoDiscard(notebook, view.formulation.id);
        const back = await draftOf(notebook, view.formulation.id);
        if (back) {
          draft.reset({ content: back.content, yield: back.yield }, { exists: true, baseRevisionId: back.baseRevisionId });
          setBaseId(back.baseRevisionId);
        }
        setMessage({ text: 'Draft brought back.' });
      },
    });
  };

  const editor = (
    <div class="flow editor">
      {baseMoved && (
        <Notice tone="warning">
          <strong>The recipe changed since this draft began.</strong> Compare them before adopting; nothing will be merged.{' '}
          <a href={`/library/compare?a=f:${view.formulation.id}&b=d:${view.formulation.id}`}>Compare</a>{' '}
          <button
            type="button"
            class="button"
            data-variant="ghost"
            onClick={async () => {
              await draft.flush();
              await rebaseDraft(notebook, view.formulation.id);
              setMessage({ text: 'Your draft now builds on the current recipe. Nothing was merged.' });
            }}
          >
            Build on the current recipe
          </button>
        </Notice>
      )}
      <IngredientsEditor content={content} change={change} view={view} known={known} base={base} />
      <MethodEditor content={content} change={change} view={view} base={base} />
      <GuidanceEditor content={content} change={change} />
      <YieldEditor value={draft.working.yield} onChange={(y) => draft.update({ ...draft.latest.current, yield: y })} />
    </div>
  );

  const preview = <Preview view={view} working={draft.working} kitchenId={kitchenId} />;

  return (
    <div class="flow editor-screen">
      <p>
        <a class="button editor-screen__back" data-variant="ghost" href={recipeHref}>
          <Icon name="back" />
          <span>Back to the recipe</span>
        </a>
      </p>
      <header class="record__header">
        <p class="record__kind">Developing · {view.label}</p>
        <PageHeading title={`Editing ${view.preparation.name}`}>{view.preparation.name}</PageHeading>
      </header>
      {message && (
        <Notice tone="success">
          {message.text}{' '}
          {message.href && <a href={message.href}>Read the recipe</a>}
          {message.undo && (
            <button type="button" class="button" data-variant="ghost" onClick={() => void message.undo!()}>
              Undo
            </button>
          )}
        </Notice>
      )}
      <ParallelWorkspace
        name="develop"
        active={active}
        onActiveChange={setActive}
        minWidths={[30, 24]}
        regions={[
          { id: 'edit', label: 'Edit', content: editor },
          { id: 'preview', label: 'How it reads', content: preview },
        ]}
      />
      <div class="editor-bar" role="group" aria-label="Draft">
        <p class="editor-bar__status" role="status" data-status={draft.status}>
          {STATUS_TEXT[draft.status]}
          {draft.status === 'failed' && (
            <button type="button" class="button" data-variant="ghost" onClick={draft.retry}>
              Try again
            </button>
          )}
          {draft.status === 'gone' && (
            <button type="button" class="button" data-variant="ghost" onClick={() => draft.restart(view.head?.id ?? null)}>
              Keep these changes as a new draft
            </button>
          )}
        </p>
        <div class="editor-bar__actions cluster">
          {view.draft && (
            <button type="button" class="button" data-variant="ghost" onClick={() => setDiscarding(true)}>
              Discard…<span class="visually-hidden"> the draft</span>
            </button>
          )}
          {view.draft && view.draft.baseRevisionId && (
            <a class="button" href={`/library/compare?a=r:${view.draft.baseRevisionId}&b=d:${view.formulation.id}`}>
              Compare
            </a>
          )}
          <button type="button" class="button" data-variant="primary" disabled={draft.status === 'unchanged' && !view.draft && !(view.head && !view.formulation.adoptedRevisionId)} onClick={() => setAdopting(true)}>
            Adopt…
          </button>
        </div>
      </div>
      <AdoptDialog
        open={adopting}
        first={view.revisionCount === 0}
        onClose={() => setAdopting(false)}
        onAdopt={async (kind, note) => {
          await draft.flush();
          // Adopting as it stands (a Mep recipe with nothing adopted): the draft is what's shown.
          if (!(await draftOf(notebook, view.formulation.id))) await beginDraft(notebook, view.formulation.id, baseId, draft.latest.current.content, draft.latest.current.yield);
          const id = await adoptDraft(notebook, view.formulation.id, { kind, note });
          const number = (await notebook.formulationRevisions.get(id))?.number ?? 0;
          await afterAdopt(number);
        }}
        compareHref={`/library/compare?a=f:${view.formulation.id}&b=d:${view.formulation.id}`}
        onRebase={async () => {
          await rebaseDraft(notebook, view.formulation.id);
          setAdopting(false);
          setMessage({ text: 'Your draft now builds on the current recipe. Review it, then adopt.' });
        }}
      />
      <ConfirmDialog open={discarding} title="Discard this draft?" confirm="Discard draft" onClose={() => setDiscarding(false)} onConfirm={discard}>
        <p>Your changes since the recipe was last adopted will be removed. The adopted recipe doesn’t change. You can undo this straight afterwards.</p>
      </ConfirmDialog>
    </div>
  );
}

// ─── Ingredients ──────────────────────────────────────────────────────────

interface SectionProps {
  content: FormulationContent;
  change: (fn: (c: FormulationContent) => FormulationContent) => void;
  view: EditorView;
  base: FormulationRevision | null;
}

/** Each element's place in the base revision, for identity judgements. */
function baseIndex(base: FormulationRevision | null) {
  const lines = new Map<string, IngredientLine>();
  const steps = new Map<string, MethodStep>();
  for (const g of base?.content.groups ?? []) for (const l of g.lines) lines.set(l.id, l);
  for (const s of base?.content.steps ?? []) steps.set(s.id, s);
  return { lines, steps };
}

/** Stable keys for rows whose element id changes (a replaced line keeps its row, and focus). */
function useRowKeys() {
  const keys = useRef(new Map<string, string>());
  return {
    key: (id: string) => {
      if (!keys.current.has(id)) keys.current.set(id, id);
      return keys.current.get(id)!;
    },
    carry: (from: string, to: string) => {
      if (from !== to) keys.current.set(to, keys.current.get(from) ?? from);
    },
  };
}

function lineText(line: IngredientLine, names: Record<string, string>): string {
  const name = line.target.kind === 'unresolved' ? line.target.text : targetName(line.target, names);
  return composeLine({ name, state: line.state || null, basis: line.basis, quantity: line.quantity, reference: null, uncertainties: [] });
}

function IngredientsEditor({ content, change, view, known, base }: SectionProps & { known: Known }) {
  const rows = useRowKeys();
  const inputs = useRef(new Map<string, HTMLInputElement>());
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [paste, setPaste] = useState('');
  const index = baseIndex(base);
  const flat = content.groups.flatMap((g) => g.lines.map((l) => ({ group: g, line: l })));

  useEffect(() => {
    if (focusKey) inputs.current.get(focusKey)?.focus();
    setFocusKey(null);
  }, [focusKey]);

  const commit = (line: IngredientLine, text: string) => {
    const fields = readIngredientLine(text, known, view.preparation.id);
    const current = line.target;
    // The same record as now: keep its product or pin.
    const sameRecord =
      (current.kind === 'ingredient' && fields.target.kind === 'ingredient' && current.ingredientId === fields.target.ingredientId) ||
      (current.kind === 'preparation' && fields.target.kind === 'preparation' && current.preparationId === fields.target.preparationId);
    const changes: Partial<LineFields> = {
      target: sameRecord ? current : fields.target,
      quantity: fields.quantity,
      state: fields.state,
      uncertainties: fields.uncertainties,
      ...(fields.basis ? { basis: fields.basis } : {}),
    };
    const against: LineTarget | null = index.lines.get(line.id)?.target ?? null;
    change((c) => {
      const next = updateLine(c, line.id, changes, undefined, against);
      const position = flat.findIndex((f) => f.line.id === line.id);
      const after = next.groups.flatMap((g) => g.lines)[position];
      if (after) rows.carry(line.id, after.id);
      return next;
    });
  };

  const addEmpty = (groupId: string, at?: number) => {
    const line = newLine(readIngredientLine('', known));
    change((c) => addLines(c, groupId, [line], at));
    setFocusKey(rows.key(line.id));
  };

  const move = (from: number, to: number) => {
    const target = flat[to];
    const source = flat[from];
    if (!source || !target) return;
    const inGroup = target.group.lines.findIndex((l) => l.id === target.line.id);
    change((c) => moveLine(c, source.line.id, target.group.id, inGroup));
    setFocusKey(rows.key(source.line.id));
  };

  return (
    <section class="flow editor-section" id="ingredients" aria-labelledby="edit-ingredients">
      <h2 id="edit-ingredients" class="section-label">
        Ingredients
      </h2>
      {content.groups.map((group, groupIndex) => (
        <div key={group.id} class="flow editor-group">
          {(content.groups.length > 1 || group.name) && (
            <div class="editor-group__head cluster">
              <label class="visually-hidden" for={`group-${group.id}`}>
                Group name
              </label>
              <input
                id={`group-${group.id}`}
                class="input editor-group__name"
                value={group.name ?? ''}
                placeholder={groupIndex === 0 ? 'Main ingredients' : 'Group name, for example Filling'}
                onInput={(e) => {
                  const value = (e.currentTarget as HTMLInputElement).value;
                  change((c) => renameGroup(c, group.id, value));
                }}
              />
              {content.groups.length > 1 && (
                <button type="button" class="button" data-variant="ghost" onClick={() => change((c) => removeGroup(c, group.id))}>
                  Remove group<span class="visually-hidden"> {group.name ?? groupIndex + 1} (its lines stay)</span>
                </button>
              )}
            </div>
          )}
          <ul class="editor-lines" role="list">
            {group.lines.map((line) => {
              const position = flat.findIndex((f) => f.line.id === line.id);
              return (
                <LineEditor
                  key={rows.key(line.id)}
                  line={line}
                  text={lineText(line, view.names)}
                  view={view}
                  inputRef={(el) => void (el ? inputs.current.set(rows.key(line.id), el) : inputs.current.delete(rows.key(line.id)))}
                  onText={(text) => commit(line, text)}
                  onLeave={(text) => {
                    if (!text.trim()) change((c) => removeLine(c, line.id));
                  }}
                  onChange={(changes) => change((c) => updateLine(c, line.id, changes, undefined, index.lines.get(line.id)?.target ?? null))}
                  onEnter={() => {
                    const next = flat[position + 1];
                    if (next && next.group.id === group.id) setFocusKey(rows.key(next.line.id));
                    else addEmpty(group.id, group.lines.length);
                  }}
                  onArrow={(delta) => {
                    const next = flat[position + delta];
                    if (next) setFocusKey(rows.key(next.line.id));
                  }}
                  onMove={(delta) => move(position, position + delta)}
                  onRemove={() => change((c) => removeLine(c, line.id))}
                  canMoveUp={position > 0}
                  canMoveDown={position < flat.length - 1}
                  onCreateIngredient={async (name) => {
                    const id = await createIngredient(notebook, name);
                    change((c) => updateLine(c, line.id, { target: { kind: 'ingredient', ingredientId: id, productId: null } }, undefined, index.lines.get(line.id)?.target ?? null));
                  }}
                />
              );
            })}
          </ul>
          <p class="cluster">
            <button type="button" class="button" onClick={() => addEmpty(group.id)}>
              Add a line{content.groups.length > 1 && group.name ? ` to ${group.name}` : ''}
            </button>
          </p>
        </div>
      ))}
      <p class="cluster">
        <button type="button" class="button" data-variant="ghost" onClick={() => change((c) => addGroup(c, ''))}>
          Add a group
        </button>
      </p>
      <details class="editor-paste">
        <summary>Paste several lines</summary>
        <div class="flow">
          <label for="paste-lines">One ingredient per line, as written. Anything Gus can’t link stays as you wrote it.</label>
          <textarea id="paste-lines" class="input" rows={5} value={paste} onInput={(e) => setPaste((e.currentTarget as HTMLTextAreaElement).value)} />
          <p>
            <button
              type="button"
              class="button"
              disabled={!paste.trim()}
              onClick={() => {
                const lines = readIngredientList(paste, known, view.preparation.id).map((fields) => newLine(fields));
                change((c) => addLines(c, c.groups[c.groups.length - 1]!.id, lines));
                setPaste('');
              }}
            >
              Add these lines
            </button>
          </p>
        </div>
      </details>
    </section>
  );
}

function LineEditor(props: {
  line: IngredientLine;
  text: string;
  view: EditorView;
  inputRef: (el: HTMLInputElement | null) => void;
  onText: (text: string) => void;
  onLeave: (text: string) => void;
  onChange: (changes: Partial<LineFields>) => void;
  onEnter: () => void;
  onArrow: (delta: number) => void;
  onMove: (delta: number) => void;
  onRemove: () => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onCreateIngredient: (name: string) => Promise<void>;
}) {
  const { line, view } = props;
  // While the chef types, the row shows exactly what they typed; afterwards, Gus's tidy text.
  const [typing, setTyping] = useState<string | null>(null);
  const t = line.target;
  const id = `line-${line.id}`;
  const linked =
    t.kind === 'ingredient' ? (
      <>Ingredient: {targetName(t, view.names)}</>
    ) : t.kind === 'preparation' ? (
      <>
        Preparation: {targetName(t, view.names)} ·{' '}
        {t.formulationId ? `always ${view.formulationsByPreparation[t.preparationId]?.find((f) => f.id === t.formulationId)?.label ?? 'one formulation'}` : 'the one in force'}
      </>
    ) : t.text ? (
      <>Not linked to an ingredient yet</>
    ) : null;
  const quantity = displayQuantity({ name: '', state: null, basis: null, quantity: line.quantity, reference: null, uncertainties: [] });

  return (
    <li class="editor-line">
      <label class="visually-hidden" for={id}>
        Ingredient line
      </label>
      <input
        id={id}
        ref={props.inputRef}
        class="input editor-line__text"
        value={typing ?? props.text}
        placeholder="200g butter, diced"
        autocomplete="off"
        onFocus={() => setTyping(props.text)}
        onInput={(e) => {
          const value = (e.currentTarget as HTMLInputElement).value;
          setTyping(value);
          props.onText(value);
        }}
        onBlur={(e) => {
          setTyping(null);
          props.onLeave((e.currentTarget as HTMLInputElement).value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            props.onEnter();
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            props.onArrow(1);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            props.onArrow(-1);
          }
        }}
      />
      {linked && (
        <p class="editor-line__reading">
          {linked}
          {line.quantity.value.kind !== 'unknown' ? ` · ${quantity}` : ' · quantity not recorded'}
          {t.kind === 'unresolved' && t.text && (
            <button type="button" class="button editor-line__add" data-variant="ghost" onClick={() => void props.onCreateIngredient(t.text)}>
              Add “{t.text}” as an ingredient
            </button>
          )}
        </p>
      )}
      <details class="editor-line__more">
        <summary>
          More<span class="visually-hidden"> about this line</span>
        </summary>
        <div class="editor-line__options">
          <label>
            Scaling
            <select class="select" value={line.scaling ?? 'default'} onChange={(e) => props.onChange({ scaling: ((e.currentTarget as HTMLSelectElement).value === 'default' ? null : (e.currentTarget as HTMLSelectElement).value) as LineFields['scaling'] })}>
              {Object.entries(SCALING_TEXT).map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </select>
          </label>
          <label>
            Weighed
            <select class="select" value={line.basis ?? 'none'} onChange={(e) => props.onChange({ basis: ((e.currentTarget as HTMLSelectElement).value === 'none' ? null : (e.currentTarget as HTMLSelectElement).value) as LineFields['basis'] })}>
              {Object.entries(BASIS_TEXT).map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </select>
          </label>
          {t.kind === 'preparation' && (
            <label>
              Which formulation
              <select class="select" value={t.formulationId ?? ''} onChange={(e) => props.onChange({ target: { ...t, formulationId: (e.currentTarget as HTMLSelectElement).value || null } })}>
                <option value="">The one in force (follows the kitchen)</option>
                {(view.formulationsByPreparation[t.preparationId] ?? []).map((f) => (
                  <option key={f.id} value={f.id}>
                    Always {f.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div class="cluster">
            <button type="button" class="button" data-variant="ghost" disabled={!props.canMoveUp} onClick={() => props.onMove(-1)}>
              Up
            </button>
            <button type="button" class="button" data-variant="ghost" disabled={!props.canMoveDown} onClick={() => props.onMove(1)}>
              Down
            </button>
            <button type="button" class="button" data-variant="ghost" onClick={props.onRemove}>
              Remove line
            </button>
          </div>
        </div>
      </details>
    </li>
  );
}

// ─── Method ───────────────────────────────────────────────────────────────

/** What the step reader took from a step, in a few words. */
function readingText(step: MethodStep, names: Record<string, string>): string {
  const bits: string[] = [];
  for (const part of step.parts as Record<string, unknown>[]) {
    const minutes = part.minutes as { min: number; max: number } | null;
    if (minutes) bits.push(minutes.min === minutes.max ? `${minutes.min} min` : `${minutes.min}–${minutes.max} min`);
    if (part.setting) bits.push(String(part.setting));
    if (part.equipment) bits.push(String(part.equipment));
    for (const id of (part.dependsOnPreparationIds as string[] | undefined) ?? []) bits.push(`uses ${names[id] ?? 'a preparation'}`);
  }
  return [...new Set(bits)].join(' · ');
}

function MethodEditor({ content, change, view, base }: SectionProps) {
  const rows = useRowKeys();
  const [adding, setAdding] = useState('');
  const [paste, setPaste] = useState('');
  const index = baseIndex(base);

  const edit = (step: MethodStep, text: string) => {
    const against = index.steps.get(step.id)?.text ?? null;
    change((c) => {
      const position = c.steps.findIndex((s) => s.id === step.id);
      const next = editStep(c, step.id, text, readStepParts(text, view.preparations), undefined, against);
      const after = next.steps[position];
      if (after) rows.carry(step.id, after.id);
      return next;
    });
  };

  const add = (texts: string[]) => {
    change((c) => texts.reduce((acc, text) => addStep(acc, newStep(text, readStepParts(text, view.preparations))), c));
  };

  return (
    <section class="flow editor-section" id="method" aria-labelledby="edit-method">
      <h2 id="edit-method" class="section-label">
        Method
      </h2>
      <ol class="editor-steps" role="list">
        {content.steps.map((step, i) => (
          <StepEditor
            key={rows.key(step.id)}
            step={step}
            number={i + 1}
            reading={readingText(step, view.names)}
            onText={(text) => edit(step, text)}
            onSplit={(at) => {
              const first = step.text.slice(0, at).trim();
              const second = step.text.slice(at).trim();
              if (!first || !second) return;
              change((c) => splitStep(c, step.id, { text: first, parts: readStepParts(first, view.preparations) }, { text: second, parts: readStepParts(second, view.preparations) }));
            }}
            onMove={(delta) => change((c) => moveStep(c, step.id, i + delta))}
            onRemove={() => change((c) => removeStep(c, step.id))}
            canMoveUp={i > 0}
            canMoveDown={i < content.steps.length - 1}
            onAddCue={(kind, text) => change((c) => addCue(c, step.id, kind, text))}
            onEditCue={(cueId, changes) => change((c) => editCue(c, step.id, cueId, changes))}
            onRemoveCue={(cueId) => change((c) => removeCue(c, step.id, cueId))}
          />
        ))}
      </ol>
      <div class="flow editor-add-step">
        <label for="new-step">Add a step</label>
        <textarea
          id="new-step"
          class="input"
          rows={2}
          value={adding}
          placeholder="Roast the peppers at 220°C for 25 min, until blackened"
          onInput={(e) => setAdding((e.currentTarget as HTMLTextAreaElement).value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !(e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              if (adding.trim()) add([adding.trim()]);
              setAdding('');
            }
          }}
        />
        <p>
          <button
            type="button"
            class="button"
            disabled={!adding.trim()}
            onClick={() => {
              add([adding.trim()]);
              setAdding('');
            }}
          >
            Add step
          </button>
        </p>
      </div>
      <details class="editor-paste">
        <summary>Paste several steps</summary>
        <div class="flow">
          <label for="paste-steps">One step per line; numbering is removed.</label>
          <textarea id="paste-steps" class="input" rows={5} value={paste} onInput={(e) => setPaste((e.currentTarget as HTMLTextAreaElement).value)} />
          <p>
            <button
              type="button"
              class="button"
              disabled={!paste.trim()}
              onClick={() => {
                add(splitMethod(paste));
                setPaste('');
              }}
            >
              Add these steps
            </button>
          </p>
        </div>
      </details>
    </section>
  );
}

function StepEditor(props: {
  step: MethodStep;
  number: number;
  reading: string;
  onText: (text: string) => void;
  onSplit: (at: number) => void;
  onMove: (delta: number) => void;
  onRemove: () => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onAddCue: (kind: CueKind, text: string) => void;
  onEditCue: (cueId: string, changes: { kind?: CueKind; text?: string }) => void;
  onRemoveCue: (cueId: string) => void;
}) {
  const { step } = props;
  const area = useRef<HTMLTextAreaElement>(null);
  const [cueKind, setCueKind] = useState<CueKind>('ready');
  const [cueText, setCueText] = useState('');
  const id = `step-${step.id}`;
  return (
    <li class="editor-step flow">
      <label for={id} class="editor-step__number">
        Step {props.number}
      </label>
      <textarea id={id} ref={area} class="input" rows={2} value={step.text} onInput={(e) => props.onText((e.currentTarget as HTMLTextAreaElement).value)} />
      {props.reading && <p class="editor-line__reading">Read as: {props.reading}</p>}
      {(step.cues ?? []).map((cue) => (
        <div key={cue.id} class="editor-cue cluster">
          <label class="visually-hidden" for={`cue-kind-${cue.id}`}>
            Kind of cue
          </label>
          <select id={`cue-kind-${cue.id}`} class="select" value={cue.kind} onChange={(e) => props.onEditCue(cue.id, { kind: (e.currentTarget as HTMLSelectElement).value as CueKind })}>
            {(Object.keys(CUE_TEXT) as CueKind[]).map((k) => (
              <option key={k} value={k}>
                {CUE_TEXT[k]}
              </option>
            ))}
          </select>
          <label class="visually-hidden" for={`cue-${cue.id}`}>
            {CUE_TEXT[cue.kind]}
          </label>
          <input id={`cue-${cue.id}`} class="input" value={cue.text} onInput={(e) => props.onEditCue(cue.id, { text: (e.currentTarget as HTMLInputElement).value })} />
          <button type="button" class="button" data-variant="ghost" onClick={() => props.onRemoveCue(cue.id)}>
            Remove<span class="visually-hidden"> cue</span>
          </button>
        </div>
      ))}
      <details class="editor-line__more">
        <summary>
          Cues and more<span class="visually-hidden"> for step {props.number}</span>
        </summary>
        <div class="flow editor-line__options">
          <p class="text-muted">What to look for while doing it. Personal observations and hypotheses belong in the Journal.</p>
          <div class="editor-cue cluster">
            <label class="visually-hidden" for={`new-cue-kind-${step.id}`}>
              Kind of cue
            </label>
            <select id={`new-cue-kind-${step.id}`} class="select" value={cueKind} onChange={(e) => setCueKind((e.currentTarget as HTMLSelectElement).value as CueKind)}>
              {(Object.keys(CUE_TEXT) as CueKind[]).map((k) => (
                <option key={k} value={k}>
                  {CUE_TEXT[k]}
                </option>
              ))}
            </select>
            <label class="visually-hidden" for={`new-cue-${step.id}`}>
              The cue
            </label>
            <input id={`new-cue-${step.id}`} class="input" value={cueText} placeholder="Skins blistered all over" onInput={(e) => setCueText((e.currentTarget as HTMLInputElement).value)} />
            <button
              type="button"
              class="button"
              disabled={!cueText.trim()}
              onClick={() => {
                props.onAddCue(cueKind, cueText);
                setCueText('');
              }}
            >
              Add cue
            </button>
          </div>
          <div class="cluster">
            <button type="button" class="button" data-variant="ghost" disabled={!props.canMoveUp} onClick={() => props.onMove(-1)}>
              Up
            </button>
            <button type="button" class="button" data-variant="ghost" disabled={!props.canMoveDown} onClick={() => props.onMove(1)}>
              Down
            </button>
            <button type="button" class="button" data-variant="ghost" onClick={() => props.onSplit(area.current?.selectionStart ?? 0)}>
              Split at the cursor
            </button>
            <button type="button" class="button" data-variant="ghost" onClick={props.onRemove}>
              Remove step
            </button>
          </div>
        </div>
      </details>
    </li>
  );
}

// ─── Guidance and yield ───────────────────────────────────────────────────

function GuidanceEditor({ content, change }: Omit<SectionProps, 'view' | 'base'>) {
  const [adding, setAdding] = useState<Record<GuidanceSection, string>>({ doneWhen: '', storageAndUse: '' });
  const sections: [GuidanceSection, string, string][] = [
    ['doneWhen', 'Done when', 'Coats the back of a spoon'],
    ['storageAndUse', 'Storage and use', 'Keeps 3 days chilled, covered'],
  ];
  return (
    <section class="flow editor-section" id="guidance" aria-labelledby="edit-guidance">
      <h2 id="edit-guidance" class="section-label">
        Guidance
      </h2>
      {sections.map(([section, heading, example]) => (
        <div key={section} class="flow">
          <h3 class="recipe__label">{heading}</h3>
          {content[section].map((g, i) => (
            <div key={g.id} class="editor-cue cluster">
              <label class="visually-hidden" for={`g-${g.id}`}>
                {heading} {i + 1}
              </label>
              <input id={`g-${g.id}`} class="input" value={g.text} onInput={(e) => change((c) => editGuidance(c, section, g.id, (e.currentTarget as HTMLInputElement).value))} />
              <button type="button" class="button" data-variant="ghost" onClick={() => change((c) => removeGuidance(c, section, g.id))}>
                Remove<span class="visually-hidden"> {heading.toLowerCase()} {i + 1}</span>
              </button>
            </div>
          ))}
          <div class="editor-cue cluster">
            <label class="visually-hidden" for={`add-${section}`}>
              Add to {heading.toLowerCase()}
            </label>
            <input
              id={`add-${section}`}
              class="input"
              value={adding[section]}
              placeholder={example}
              onInput={(e) => setAdding({ ...adding, [section]: (e.currentTarget as HTMLInputElement).value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && adding[section].trim()) {
                  e.preventDefault();
                  change((c) => addGuidance(c, section, adding[section]));
                  setAdding({ ...adding, [section]: '' });
                }
              }}
            />
            <button
              type="button"
              class="button"
              disabled={!adding[section].trim()}
              onClick={() => {
                change((c) => addGuidance(c, section, adding[section]));
                setAdding({ ...adding, [section]: '' });
              }}
            >
              Add<span class="visually-hidden"> to {heading.toLowerCase()}</span>
            </button>
          </div>
        </div>
      ))}
    </section>
  );
}

function YieldEditor({ value, onChange }: { value: RevisionYield | null; onChange: (y: RevisionYield | null) => void }) {
  const shown = value ? displayQuantity({ name: '', state: null, basis: null, quantity: value.quantity, reference: null, uncertainties: [] }) : '';
  const [typing, setTyping] = useState<string | null>(null);
  const v = value?.quantity.value;
  return (
    <section class="flow editor-section" id="yield" aria-labelledby="edit-yield">
      <h2 id="edit-yield" class="section-label">
        Yield
      </h2>
      <label for="yield-input">Makes</label>
      <input
        id="yield-input"
        class="input editor-yield"
        value={typing ?? (value?.quantity.text || shown)}
        placeholder="2 l"
        onFocus={() => setTyping(value?.quantity.text || shown)}
        onBlur={() => setTyping(null)}
        onInput={(e) => {
          const text = (e.currentTarget as HTMLInputElement).value;
          setTyping(text);
          onChange(text.trim() ? { quantity: readLine(`yield ${text}`).quantity, provenance: 'chef', note: value?.note ?? '' } : null);
        }}
      />
      <p class="editor-line__reading">
        {!value
          ? 'Not recorded: nested working quantities will say “yield not recorded”.'
          : v && (v.kind === 'exact' || v.kind === 'approximate' || v.kind === 'range')
            ? `Read as ${shown}.`
            : 'Kept as written: Gus can’t calculate with it.'}
      </p>
    </section>
  );
}

// ─── Preview ──────────────────────────────────────────────────────────────

function Preview({ view, working, kitchenId }: { view: EditorView; working: Working; kitchenId: string | null }) {
  const data = useLiveQuery(() => loadCulinaryData(notebook), []);
  const walk = useMemo(() => {
    if (!data) return null;
    const preview = { ...(view.head ?? {}), id: 'draft-preview', formulationId: view.formulation.id, number: 0, parentRevisionId: null, changeKind: 'revision', changeNote: '', adoptedAt: '', adoptedBy: null, uncertainties: [], content: working.content, yield: working.yield } as FormulationRevision;
    const withPreview = culinaryData({
      preparations: [...data.preparations.values()],
      formulations: data.formulations,
      revisions: [...data.revisions.values(), preview],
      choices: data.choices,
      suggestions: data.suggestions,
      ingredients: [...data.ingredients.values()],
      products: data.products,
    });
    return walkFormulation(view.formulation.id, [kitchenId], withPreview, { revisionId: 'draft-preview' });
  }, [data, working, kitchenId]);
  const makes = working.yield ? displayQuantity({ name: '', state: null, basis: null, quantity: working.yield.quantity, reference: null, uncertainties: [] }) : null;
  return (
    <article class="flow record record--preview" aria-label="The draft as it will read">
      <p class="record__kind">Draft · not adopted</p>
      <h2 class="record__name">{view.preparation.name}</h2>
      {makes && <p class="record__summary">Makes {makes}</p>}
      <div class="recipe__body">
        <div class="recipe__ingredients">
          <h3 class="recipe__label">Ingredients</h3>
          {walk && walk.lines.length > 0 ? (
            <ul class="recipe-lines" role="list" aria-label="Ingredients">
              <LineRows lines={walk.lines} names={view.names} />
            </ul>
          ) : (
            <p>No ingredients yet.</p>
          )}
        </div>
        <div class="recipe__method">
          <h3 class="recipe__label">Method</h3>
          {working.content.steps.length > 0 ? <MethodSteps steps={working.content.steps} /> : <p>No steps yet.</p>}
          <GuidanceSections content={working.content} level={3} />
        </div>
      </div>
    </article>
  );
}

// ─── Dialogs ──────────────────────────────────────────────────────────────

function AdoptDialog(props: { open: boolean; first: boolean; onClose: () => void; onAdopt: (kind: 'correction' | 'revision', note: string) => Promise<void>; compareHref: string; onRebase: () => Promise<void> }) {
  const [kind, setKind] = useState<'correction' | 'revision' | null>(null);
  const [note, setNote] = useState('');
  const [refusal, setRefusal] = useState<{ refusal: AdoptionRefusal | null; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (props.open) {
      setKind(null);
      setRefusal(null);
    }
  }, [props.open]);
  const ready = props.first || kind !== null;
  return (
    <Dialog open={props.open} onClose={props.onClose} labelledBy="adopt-title">
      <h2 id="adopt-title">Adopt this draft?</h2>
      <p>Adopting makes the draft the recipe. The revisions before it stay in the history, unchanged.</p>
      {props.first ? (
        <p>This will be the first revision of this formulation.</p>
      ) : (
        <fieldset class="flow adopt-kind">
          <legend>What is this change?</legend>
          <label class="choice">
            <input type="radio" name="adopt-kind" checked={kind === 'correction'} onChange={() => setKind('correction')} />
            <span>
              <strong>A correction</strong>
              <span class="choice__hint">It was recorded wrongly, for example 50 g written instead of 500 g.</span>
            </span>
          </label>
          <label class="choice">
            <input type="radio" name="adopt-kind" checked={kind === 'revision'} onChange={() => setKind('revision')} />
            <span>
              <strong>A revision</strong>
              <span class="choice__hint">The recipe itself changes.</span>
            </span>
          </label>
        </fieldset>
      )}
      <label for="adopt-note">Note (optional)</label>
      <input id="adopt-note" class="input" value={note} placeholder="Less vinegar after tasting" onInput={(e) => setNote((e.currentTarget as HTMLInputElement).value)} />
      {refusal && (
        <Notice tone="warning">
          {refusal.text}
          {refusal.refusal?.reason === 'base-moved' && (
            <>
              {' '}
              <a href={props.compareHref}>Compare</a>{' '}
              <button type="button" class="button" data-variant="ghost" onClick={() => void props.onRebase()}>
                Build on the current recipe
              </button>
            </>
          )}
        </Notice>
      )}
      <div class="cluster">
        <button type="button" class="button" onClick={props.onClose}>
          Not now
        </button>
        <button
          type="button"
          class="button"
          data-variant="primary"
          disabled={!ready || busy}
          onClick={async () => {
            setBusy(true);
            try {
              await props.onAdopt(kind ?? 'revision', note);
              setNote('');
            } catch (e) {
              setRefusal(e instanceof AdoptionError ? { refusal: e.refusal, text: e.message } : { refusal: null, text: `Nothing was adopted: ${e instanceof Error ? e.message : String(e)}` });
            } finally {
              setBusy(false);
            }
          }}
        >
          Adopt
        </button>
      </div>
    </Dialog>
  );
}

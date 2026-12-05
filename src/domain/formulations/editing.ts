/**
 * Editing a formulation's content (S2; GUS_ARCHITECTURE §4.3, §4.6). Pure: each
 * function takes content and returns new content, never changing what it was
 * given, so a draft can be compared with its base at any moment.
 *
 * Element identity (§4.6, reports/S2.md §3):
 * - editing, reordering, moving between groups and resolving an unresolved line
 *   keep the id;
 * - changing a line's target to a *different* known ingredient or preparation is
 *   a materially distinct line: it gets a new id;
 * - a step keeps its id when edited, and gets a new one only when its text is
 *   replaced outright (no words in common with what it said);
 * - splitting a step keeps the id on the first part;
 * - a derived formulation gets new ids everywhere, with `derivedFromLineId`.
 * New ids come from `newId` (crypto.randomUUID by default; tests pass their own).
 */

import { normalizeName } from '../ingredients/names';
import type { Basis, LineScaling, Quantity } from '../quantity/types';
import type { CueKind, FormulationContent, Guidance, Id, IngredientGroup, IngredientLine, LineTarget, MethodStep, StepCue, StepPart, Uncertainty } from '../culinary/types';

export type NewId = () => Id;
const uuid: NewId = () => crypto.randomUUID();

/** A deep copy, so the result shares nothing with the original. */
export function copyContent(content: FormulationContent): FormulationContent {
  return structuredClone(content);
}

/** Content with nothing in it yet: one unnamed group (D101: incomplete knowledge is legitimate). */
export function blankContent(newId: NewId = uuid): FormulationContent {
  return { groups: [{ id: newId(), name: null, lines: [] }], steps: [], doneWhen: [], storageAndUse: [] };
}

/** Whether two contents say the same thing (order included). */
export function sameContent(a: FormulationContent, b: FormulationContent): boolean {
  return JSON.stringify(normalised(a)) === JSON.stringify(normalised(b));
}

/** Steps without cues and with an empty cue list mean the same. */
function normalised(content: FormulationContent): FormulationContent {
  return { ...content, steps: content.steps.map((s) => ({ ...s, cues: s.cues ?? [] })) };
}

// ─── Groups ───────────────────────────────────────────────────────────────

export function addGroup(content: FormulationContent, name: string, newId: NewId = uuid): FormulationContent {
  const next = copyContent(content);
  next.groups.push({ id: newId(), name: name.trim() || null, lines: [] });
  return next;
}

export function renameGroup(content: FormulationContent, groupId: Id, name: string): FormulationContent {
  const next = copyContent(content);
  const group = next.groups.find((g) => g.id === groupId);
  if (group) group.name = name.trim() || null;
  return next;
}

/**
 * Removes a group without losing anything: its lines join the group before it
 * (or after it, for the first). The last group can't be removed: content always
 * has at least one.
 */
export function removeGroup(content: FormulationContent, groupId: Id): FormulationContent {
  const next = copyContent(content);
  const index = next.groups.findIndex((g) => g.id === groupId);
  if (index < 0 || next.groups.length === 1) return next;
  const [removed] = next.groups.splice(index, 1);
  const neighbour = next.groups[Math.max(0, index - 1)]!;
  if (index === 0) neighbour.lines.unshift(...removed!.lines);
  else neighbour.lines.push(...removed!.lines);
  return next;
}

export function moveGroup(content: FormulationContent, groupId: Id, toIndex: number): FormulationContent {
  const next = copyContent(content);
  const index = next.groups.findIndex((g) => g.id === groupId);
  if (index < 0) return next;
  const [group] = next.groups.splice(index, 1);
  next.groups.splice(clamp(toIndex, 0, next.groups.length), 0, group!);
  return next;
}

// ─── Lines ────────────────────────────────────────────────────────────────

export interface LineFields {
  target: LineTarget;
  quantity: Quantity;
  state: string;
  basis: Basis;
  scaling: LineScaling;
  uncertainties: Uncertainty[];
  /** D132: qualifying text kept as written. */
  qualifier?: string;
  /** D131: the line as the chef wrote it. */
  written?: string | null;
  /** D134: the chef's original expression, kept after a structured edit replaced it. */
  writtenOriginal?: string | null;
}

/** A new line (a new element, so a new id). */
export function newLine(fields: LineFields, newId: NewId = uuid): IngredientLine {
  return { id: newId(), derivedFromLineId: null, sourceRefs: [], ...structuredClone(fields) };
}

function findLine(content: FormulationContent, lineId: Id): { group: IngredientGroup; index: number } | null {
  for (const group of content.groups) {
    const index = group.lines.findIndex((l) => l.id === lineId);
    if (index >= 0) return { group, index };
  }
  return null;
}

/** Adds lines to a group, at `index` (default: the end). */
export function addLines(content: FormulationContent, groupId: Id, lines: IngredientLine[], index?: number): FormulationContent {
  const next = copyContent(content);
  const group = next.groups.find((g) => g.id === groupId) ?? next.groups[0]!;
  group.lines.splice(index ?? group.lines.length, 0, ...structuredClone(lines));
  return next;
}

/** The record a target names, or null for unresolved text. */
function targetKey(target: LineTarget): string | null {
  if (target.kind === 'ingredient') return `ingredient:${target.ingredientId}`;
  if (target.kind === 'preparation') return `preparation:${target.preparationId}`;
  return null;
}

/**
 * Whether changing `from` to `to` makes a materially distinct line: both name
 * a known record and they're different records. Resolving unresolved text,
 * choosing a product or pinning a formulation of the same preparation keeps
 * the line's identity.
 */
export function isDifferentTarget(from: LineTarget, to: LineTarget): boolean {
  const a = targetKey(from);
  const b = targetKey(to);
  return a !== null && b !== null && a !== b;
}

/**
 * Changes a line. A different known target makes it a new element (new id, same place).
 * `against` is what identity is judged against: by default the line as it is, but an
 * editor that commits while the chef types passes the line's target in the draft's
 * base revision, so passing through unresolved text on the way from "butter" to
 * "salt" still counts as a different line; or null for a line that isn't in the
 * base (new in this draft), which keeps its id whatever it becomes.
 */
export function updateLine(content: FormulationContent, lineId: Id, changes: Partial<LineFields>, newId: NewId = uuid, against?: LineTarget | null): FormulationContent {
  const next = copyContent(content);
  const found = findLine(next, lineId);
  if (!found) return next;
  const line = found.group.lines[found.index]!;
  // Replaced: the target changes now, to a known record other than the one it is judged against.
  // `against: null`: the line is new in this draft, so there's no earlier identity to protect.
  const replaced = against !== null && changes.target !== undefined && targetKey(changes.target) !== targetKey(line.target) && isDifferentTarget(against ?? line.target, changes.target);
  const updated: IngredientLine = { ...line, ...structuredClone(changes) };
  // D131: a structured change to what the words say (quantity, preparation, qualifier),
  // made without new wording, makes the old wording stale: it's cleared, never shown as current.
  const expressive = (['quantity', 'state', 'qualifier'] as const).some((k) => k in changes && JSON.stringify(changes[k] ?? '') !== JSON.stringify(line[k] ?? ''));
  if (expressive && !('written' in changes)) {
    // D134: the wording being replaced is kept as the original expression (the first one only).
    if (line.written && !line.writtenOriginal) updated.writtenOriginal = line.written;
    updated.written = null;
  }
  if (replaced) {
    updated.id = newId();
    updated.derivedFromLineId = null;
    updated.sourceRefs = [];
    // A different ingredient is a new element: the earlier line's original wording doesn't describe it.
    updated.writtenOriginal = null;
  }
  found.group.lines[found.index] = updated;
  return next;
}

/** Moves a line within or between groups. Identity is kept. */
export function moveLine(content: FormulationContent, lineId: Id, toGroupId: Id, toIndex: number): FormulationContent {
  const next = copyContent(content);
  const found = findLine(next, lineId);
  const target = next.groups.find((g) => g.id === toGroupId);
  if (!found || !target) return next;
  const [line] = found.group.lines.splice(found.index, 1);
  target.lines.splice(clamp(toIndex, 0, target.lines.length), 0, line!);
  return next;
}

export function removeLine(content: FormulationContent, lineId: Id): FormulationContent {
  const next = copyContent(content);
  const found = findLine(next, lineId);
  if (found) found.group.lines.splice(found.index, 1);
  return next;
}

// ─── Steps ────────────────────────────────────────────────────────────────

const words = (text: string) => new Set(normalizeName(text).split(/\s+/).filter((w) => w.length > 1));

/**
 * A step's text replaced outright: both have words and they share none.
 * Rewording, correcting and adding to a step keep its identity.
 */
export function isReplacedOutright(before: string, after: string): boolean {
  const a = words(before);
  const b = words(after);
  if (a.size === 0 || b.size === 0) return false;
  for (const w of b) if (a.has(w)) return false;
  return true;
}

export function newStep(text: string, parts: StepPart[], newId: NewId = uuid): MethodStep {
  return { id: newId(), text, parts, confirmed: false, sourceRefs: [], uncertainties: [], cues: [] };
}

export function addStep(content: FormulationContent, step: MethodStep, index?: number): FormulationContent {
  const next = copyContent(content);
  next.steps.splice(index ?? next.steps.length, 0, structuredClone(step));
  return next;
}

/**
 * Changes a step's text (and the reader's parts for it). Replaced outright, it's
 * a new element: new id, and its cues and sources don't carry over.
 * A changed instruction is no longer confirmed. `against` is the text identity is
 * judged against (the base revision's, for an editor committing as the chef types),
 * or null for a step new in this draft, which keeps its id.
 */
export function editStep(content: FormulationContent, stepId: Id, text: string, parts: StepPart[], newId: NewId = uuid, against?: string | null): FormulationContent {
  const next = copyContent(content);
  const index = next.steps.findIndex((s) => s.id === stepId);
  if (index < 0) return next;
  const step = next.steps[index]!;
  if (step.text === text) return next;
  next.steps[index] = against !== null && isReplacedOutright(against ?? step.text, text)
    ? { ...newStep(text, parts, newId) }
    : { ...step, text, parts, confirmed: false };
  return next;
}

/** Splits a step in two: the first part keeps the id (and its cues), the second is new. */
export function splitStep(content: FormulationContent, stepId: Id, first: { text: string; parts: StepPart[] }, second: { text: string; parts: StepPart[] }, newId: NewId = uuid): FormulationContent {
  const next = copyContent(content);
  const index = next.steps.findIndex((s) => s.id === stepId);
  if (index < 0) return next;
  const step = next.steps[index]!;
  next.steps.splice(index, 1, { ...step, text: first.text, parts: first.parts, confirmed: false }, newStep(second.text, second.parts, newId));
  return next;
}

export function moveStep(content: FormulationContent, stepId: Id, toIndex: number): FormulationContent {
  const next = copyContent(content);
  const index = next.steps.findIndex((s) => s.id === stepId);
  if (index < 0) return next;
  const [step] = next.steps.splice(index, 1);
  next.steps.splice(clamp(toIndex, 0, next.steps.length), 0, step!);
  return next;
}

export function removeStep(content: FormulationContent, stepId: Id): FormulationContent {
  const next = copyContent(content);
  next.steps = next.steps.filter((s) => s.id !== stepId);
  return next;
}

// ─── Cues (D129) and guidance (DECISION 78) ───────────────────────────────

export function addCue(content: FormulationContent, stepId: Id, kind: CueKind, text: string, newId: NewId = uuid): FormulationContent {
  const next = copyContent(content);
  const step = next.steps.find((s) => s.id === stepId);
  if (!step || !text.trim()) return next;
  const cue: StepCue = { id: newId(), kind, text: text.trim(), sourceRefs: [], uncertainties: [] };
  step.cues = [...(step.cues ?? []), cue];
  return next;
}

export function editCue(content: FormulationContent, stepId: Id, cueId: Id, changes: { kind?: CueKind; text?: string }): FormulationContent {
  const next = copyContent(content);
  const cue = next.steps.find((s) => s.id === stepId)?.cues?.find((c) => c.id === cueId);
  if (cue) Object.assign(cue, changes);
  return next;
}

export function removeCue(content: FormulationContent, stepId: Id, cueId: Id): FormulationContent {
  const next = copyContent(content);
  const step = next.steps.find((s) => s.id === stepId);
  if (step) step.cues = (step.cues ?? []).filter((c) => c.id !== cueId);
  return next;
}

export type GuidanceSection = 'doneWhen' | 'storageAndUse';

export function addGuidance(content: FormulationContent, section: GuidanceSection, text: string, newId: NewId = uuid): FormulationContent {
  const next = copyContent(content);
  if (text.trim()) next[section].push({ id: newId(), text: text.trim() });
  return next;
}

export function editGuidance(content: FormulationContent, section: GuidanceSection, id: Id, text: string): FormulationContent {
  const next = copyContent(content);
  const item = next[section].find((g: Guidance) => g.id === id);
  if (item) item.text = text;
  return next;
}

export function removeGuidance(content: FormulationContent, section: GuidanceSection, id: Id): FormulationContent {
  const next = copyContent(content);
  next[section] = next[section].filter((g) => g.id !== id);
  return next;
}

// ─── Derivation ───────────────────────────────────────────────────────────

/**
 * Content for a derived formulation (§4.6): every element gets a new id, and
 * each line remembers the line it came from, so comparison can align them.
 * Evidential references and source references don't travel: they belong to
 * the original.
 */
export function deriveContent(content: FormulationContent, newId: NewId = uuid): FormulationContent {
  const next = copyContent(content);
  return {
    groups: next.groups.map((g) => ({ ...g, id: newId(), lines: g.lines.map((l) => ({ ...l, id: newId(), derivedFromLineId: l.id, sourceRefs: [] })) })),
    steps: next.steps.map((s) => ({ ...s, id: newId(), sourceRefs: [], cues: (s.cues ?? []).map((c) => ({ ...c, id: newId(), sourceRefs: [] })) })),
    doneWhen: next.doneWhen.map((g) => ({ ...g, id: newId() })),
    storageAndUse: next.storageAndUse.map((g) => ({ ...g, id: newId() })),
  };
}

// ─── Integrity of content on its own ──────────────────────────────────────

/** Problems that content has by itself (references are checked by the data layer). */
export function contentProblems(content: FormulationContent): string[] {
  const problems: string[] = [];
  if (content.groups.length === 0) problems.push('there must be at least one ingredient group');
  const seen = new Set<string>();
  const unique = (id: string, what: string) => {
    if (!id) problems.push(`a ${what} has no id`);
    else if (seen.has(id)) problems.push(`${what} id ${id} is used twice`);
    seen.add(id);
  };
  for (const g of content.groups) {
    unique(g.id, 'group');
    for (const l of g.lines) unique(l.id, 'line');
  }
  for (const s of content.steps) {
    unique(s.id, 'step');
    for (const c of s.cues ?? []) unique(c.id, 'cue');
  }
  for (const g of [...content.doneWhen, ...content.storageAndUse]) unique(g.id, 'guidance');
  return problems;
}

/** Every element id in content, for tests and identity checks. */
export function elementIds(content: FormulationContent): Id[] {
  return [
    ...content.groups.flatMap((g) => [g.id, ...g.lines.map((l) => l.id)]),
    ...content.steps.flatMap((s) => [s.id, ...(s.cues ?? []).map((c) => c.id)]),
    ...content.doneWhen.map((g) => g.id),
    ...content.storageAndUse.map((g) => g.id),
  ];
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

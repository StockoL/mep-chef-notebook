/**
 * A dish's lines (Phase 13, DECISIONS 66–67): prepared components and
 * ingredients used directly, in one written order.
 *
 * - DishLineRows: reading. A component opens its recipe (scaled to the
 *   dish's covers when set) and says "draft" if it is one; an ingredient
 *   shows its amount and prep note and opens the ingredient.
 * - DishLinesEditor: editing. Amounts, order and remove for both kinds; an
 *   ingredient line also has its prep note, product and "In prep?".
 * - AddToDishSheet: one search box for both kinds, reading shorthand
 *   ("watercress 5g, to finish").
 */

import { useState } from 'preact/hooks';
import { readDishLine } from '../../core/dishes/readLine';
import { suggestInPrep } from '../../core/dishes/inPrep';
import { findByName } from '../../core/ingredients/names';
import { formatAmount } from '../../core/scaling/rounding';
import { listComponents } from '../../data/components';
import { addDishLine, moveDishLine, removeDishLine, updateDishLine } from '../../data/dishLines';
import { createComponent, createIngredient, listIngredients, type DishLineView } from '../../data/library';
import { isConfirmed, listProducts } from '../../data/products';
import { getDishNeeds, getDishPortions } from '../../data/scaling';
import { restoreSnapshot } from '../../data/snapshot';
import type { DishLine, Id, KitchenId } from '../../data/types';
import { useLiveQuery } from '../hooks/useLiveQuery';
import { Icon } from '../icons';
import { paths } from '../router';
import { trackSave } from '../saveStatus';
import { PerPortionButton } from './Scaling';
import { Sheet } from './Sheet';
import { showMessage } from './UndoBar';

const lineName = (entry: DishLineView) => (entry.kind === 'component' ? entry.component.name : entry.ingredient.name);
const perPortion = (line: DishLine) => (line.quantityPerPortion ? `${formatAmount(line.quantityPerPortion.amount, line.quantityPerPortion.unit)} a portion` : 'amount not set');

// ─── Reading ──────────────────────────────────────────────────────────────

/** The dish as written: tap a component for its recipe, an ingredient for its page. */
export function DishLineRows({ dishId, kitchenId, lines }: { dishId: Id; kitchenId: KitchenId; lines: DishLineView[] }) {
  const portions = useLiveQuery(() => getDishPortions(dishId), [dishId]);
  // Always worked out (for "draft"); amounts for the covers only when they're set.
  const needs = useLiveQuery(() => getDishNeeds(dishId, kitchenId, portions ?? 1), [dishId, kitchenId, portions]);
  const from = `dish:${dishId}`;
  return (
    <section class="flow" aria-labelledby="dish-lines" style={{ '--flow-space': 'var(--space-2xs)' }}>
      <h2 id="dish-lines" class="section-label">
        On the dish{portions ? ` · for ${portions}` : ''}
      </h2>
      <ul class="row-list" role="list">
        {lines.map((entry) => {
          const need = needs?.find((n) => (n.kind === 'component' ? n.link.id : n.line.id) === entry.line.id);
          const amount = portions && need?.needed ? need.needed : perPortion(entry.line);
          if (entry.kind === 'component') {
            const scaled = portions && need?.kind === 'component' && need.amount !== null && need.unit;
            const href = scaled ? paths.componentMaking(entry.component.id, need.amount!, need.unit!, from) : paths.component(entry.component.id, from);
            const draft = need?.kind === 'component' && need.isDraft;
            return (
              <li key={entry.line.id}>
                <a class="list-row" href={href}>
                  <span class="list-row__main">
                    <span class="list-row__title">{entry.component.name}</span>
                    <span class="list-row__meta">{[amount, draft ? 'draft' : null].filter(Boolean).join(' · ')}</span>
                  </span>
                  <Icon name="chevron-right" />
                </a>
              </li>
            );
          }
          const estimate = portions && need?.kind === 'ingredient' ? need.estimate : null;
          return (
            <li key={entry.line.id}>
              <a class="list-row" href={paths.ingredient(entry.ingredient.id)}>
                <span class="list-row__main">
                  <span class="list-row__title">{entry.ingredient.name}</span>
                  <span class="list-row__meta">{[estimate ? `${amount} (${estimate})` : amount, entry.line.prepNote || null].filter(Boolean).join(' · ')}</span>
                </span>
                <Icon name="chevron-right" />
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ─── Editing ──────────────────────────────────────────────────────────────

/** The dish's lines to edit: amount, order and remove for both kinds; prep, product and In prep for ingredients. */
export function DishLinesEditor(props: { dishId: Id; dishName: string; kitchenId: KitchenId; lines: DishLineView[]; onAdd: () => void }) {
  const { dishId, dishName, kitchenId, lines, onAdd } = props;
  const [openLine, setOpenLine] = useState<Id | null>(null);
  const open = lines.find((l) => l.line.id === openLine && l.kind === 'ingredient');

  async function remove(entry: DishLineView) {
    const snapshot = await trackSave(removeDishLine(entry.line.id));
    showMessage(`Took ${lineName(entry)} off ${dishName}.`, () => restoreSnapshot(snapshot));
  }

  return (
    <section class="flow" aria-labelledby="dish-lines">
      <h2 class="section-label" id="dish-lines">On the dish</h2>
      {lines.length === 0 && <p class="field__hint">Add what goes on the plate: the purée and the sauce, the watercress and the salt.</p>}
      <ul class="row-list" role="list">
        {lines.map((entry, index) => {
          const name = lineName(entry);
          return (
            <li key={entry.line.id}>
              <div class="list-row" data-static>
                <span class="list-row__main">
                  <span class="list-row__title">{name}</span>
                  <span class="cluster" style={{ '--gutter': 'var(--space-3xs)' }}>
                    <PerPortionButton link={entry.line} name={name} />
                    {entry.kind === 'ingredient' && (
                      <button class="chip reading-chip" type="button" data-empty={!entry.line.prepNote} onClick={() => setOpenLine(entry.line.id)} aria-label={`Prep and product for ${name}`}>
                        {entry.line.prepNote || '+ prep'}
                      </button>
                    )}
                  </span>
                  {entry.kind === 'component' && <span class="list-row__meta">component</span>}
                  {entry.kind === 'ingredient' && entry.line.prepNote && <InPrepChoice line={entry.line} />}
                </span>
                <button class="button" type="button" data-variant="ghost" aria-label={`Move ${name} up`} disabled={index === 0} onClick={() => trackSave(moveDishLine(dishId, entry.line.id, -1))}>
                  ↑
                </button>
                <button class="button" type="button" data-variant="ghost" aria-label={`Move ${name} down`} disabled={index === lines.length - 1} onClick={() => trackSave(moveDishLine(dishId, entry.line.id, 1))}>
                  ↓
                </button>
                <button class="button" type="button" data-variant="ghost" aria-label={`Take ${name} off this dish`} onClick={() => remove(entry)}>
                  <Icon name="bin" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <button class="button" type="button" data-variant="primary" onClick={onAdd}>
        Add to the dish
      </button>
      <Sheet open={!!open} onClose={() => setOpenLine(null)} title={open ? lineName(open) : ''}>
        {open?.kind === 'ingredient' && <IngredientLineEditor key={open.line.id} entry={open} kitchenId={kitchenId} onDone={() => setOpenLine(null)} />}
      </Sheet>
    </section>
  );
}

/**
 * "In prep? Yes / No" (DECISIONS 67). Mep suggests from the prep note; the
 * line keeps the chef's answer, saved only when they tap one.
 */
function InPrepChoice({ line }: { line: DishLine }) {
  const suggested = line.inPrep === null ? suggestInPrep(line.prepNote) : null;
  const choose = (inPrep: boolean) => trackSave(updateDishLine(line.id, { inPrep: line.inPrep === inPrep ? null : inPrep }));
  return (
    <span class="cluster" role="group" aria-label="In prep?" style={{ '--gutter': 'var(--space-3xs)' }}>
      <span class="list-row__meta">
        In prep?{suggested !== null ? ` Looks like ${suggested ? 'yes' : 'no'}.` : ''}
      </span>
      <button class="chip reading-chip" type="button" aria-pressed={line.inPrep === true} data-cue={suggested === true} onClick={() => choose(true)}>
        Yes
      </button>
      <button class="chip reading-chip" type="button" aria-pressed={line.inPrep === false} data-cue={suggested === false} onClick={() => choose(false)}>
        No
      </button>
    </span>
  );
}

/** An ingredient line's prep note and, for a bought-in one, which product. */
function IngredientLineEditor({ entry, kitchenId, onDone }: { entry: Extract<DishLineView, { kind: 'ingredient' }>; kitchenId: KitchenId; onDone: () => void }) {
  const { line, ingredient } = entry;
  const [note, setNote] = useState(line.prepNote);
  const products = useLiveQuery(async () => (ingredient.kind === 'bought-in' ? listProducts(ingredient.id, kitchenId) : []), [ingredient.id, ingredient.kind, kitchenId]);
  const saveNote = () => {
    if (note.trim() !== line.prepNote) void trackSave(updateDishLine(line.id, { prepNote: note }));
  };
  return (
    <>
      <div class="field">
        <label class="label" for={`prep-${line.id}`}>
          Prep note
        </label>
        <input
          class="input"
          id={`prep-${line.id}`}
          value={note}
          placeholder="picked and washed, to finish"
          autocomplete="off"
          enterkeyhint="done"
          onInput={(e) => setNote(e.currentTarget.value)}
          onBlur={saveNote}
        />
      </div>
      {ingredient.kind === 'bought-in' && (
        <section class="flow" aria-labelledby={`product-${line.id}`} style={{ '--flow-space': 'var(--space-2xs)' }}>
          <h3 class="section-label" id={`product-${line.id}`}>
            Which product
          </h3>
          {products?.length === 0 && <p class="field__hint">No products for {ingredient.name.toLowerCase()} here yet. Add one on its page.</p>}
          <ul class="row-list" role="list">
            {products?.map((p) => (
              <li key={p.id}>
                <button class="list-row" type="button" aria-pressed={line.productId === p.id} onClick={() => trackSave(updateDishLine(line.id, { productId: line.productId === p.id ? null : p.id }))}>
                  <span class="list-row__main">
                    <span class="list-row__title">{p.brand}</span>
                    <span class="list-row__meta">{[line.productId === p.id ? 'Chosen for this dish' : null, isConfirmed(p) ? null : 'not confirmed'].filter(Boolean).join(' · ') || 'Tap to choose'}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <a class="button" href={paths.ingredient(ingredient.id)} onClick={onDone}>
        Open {ingredient.name.toLowerCase()}
      </a>
      <button
        class="button"
        type="button"
        data-variant="primary"
        onClick={() => {
          saveNote();
          onDone();
        }}
      >
        Done
      </button>
    </>
  );
}

// ─── Adding ───────────────────────────────────────────────────────────────

/**
 * Add to a dish: one search box for components and ingredients, labelled.
 * Shorthand sets the amount and prep note ("watercress 5g, to finish").
 * A name that matches neither offers New ingredient, then New component:
 * most new things on a dish are ingredients. 3 taps for a known one
 * (Add → type → pick), 3 for a new ingredient.
 */
export function AddToDishSheet(props: { open: boolean; onClose: () => void; dishId: Id; dishName: string; kitchenId: KitchenId; lines: DishLineView[] }) {
  const { open, onClose, dishId, dishName, kitchenId, lines } = props;
  const components = useLiveQuery(() => listComponents(), []);
  const ingredients = useLiveQuery(() => listIngredients(), []);
  const [query, setQuery] = useState('');
  const typed = readDishLine(query);
  const words = typed.name.trim().toLowerCase();
  const onDish = new Set(lines.flatMap((l) => (l.kind === 'component' ? [l.component.id] : [])));
  const found = words
    ? [
        ...(ingredients ?? []).filter((i) => [i.name, ...i.aliases].some((n) => n.toLowerCase().includes(words))).map((i) => ({ kind: 'ingredient' as const, id: i.id, name: i.name })),
        ...(components ?? []).filter((c) => !onDish.has(c.id) && [c.name, ...c.aliases].some((n) => n.toLowerCase().includes(words))).map((c) => ({ kind: 'component' as const, id: c.id, name: c.name })),
      ].sort((a, b) => Number(b.name.toLowerCase() === words) - Number(a.name.toLowerCase() === words) || a.name.localeCompare(b.name))
    : [];
  const exact = findByName([...(ingredients ?? []), ...(components ?? [])], typed.name);

  async function add(target: { kind: 'component' | 'ingredient'; id: Id }, name: string, isNew = false) {
    const quantityPerPortion = typed.quantity !== null ? { amount: typed.quantity, unit: typed.unit ?? 'each' } : null;
    const prepNote = target.kind === 'ingredient' ? typed.prepNote : '';
    await trackSave(addDishLine(dishId, target, { quantityPerPortion, prepNote }));
    setQuery('');
    onClose();
    if (isNew && target.kind === 'component') {
      showMessage(`New draft component: ${name}. Added to ${dishName}.`, { view: { label: 'Open', href: paths.component(target.id, `dish:${dishId}`) } });
    } else {
      showMessage(`Added ${name}${prepNote ? `, ${prepNote}` : ''} to ${dishName}.`);
    }
  }

  async function addNew(kind: 'component' | 'ingredient') {
    const name = typed.name.trim();
    const id = kind === 'ingredient' ? await createIngredient(name) : await createComponent(name, kitchenId);
    await add({ kind, id }, name, true);
  }

  return (
    <Sheet open={open} onClose={onClose} title="Add to the dish" position="top">
      <input
        class="input"
        type="search"
        aria-label="Find or name what goes on the dish"
        placeholder="watercress 5g, to finish"
        value={query}
        autocomplete="off"
        enterkeyhint="done"
        onInput={(e) => setQuery(e.currentTarget.value)}
      />
      {typed.quantity !== null || typed.prepNote ? (
        <p class="field__hint">
          {[typed.quantity !== null ? `${formatAmount(typed.quantity, typed.unit ?? 'each')} a portion` : null, typed.prepNote || null].filter(Boolean).join(' · ')}
        </p>
      ) : null}
      {words && !exact && (
        <div class="cluster">
          <button class="button" type="button" data-variant="primary" onClick={() => addNew('ingredient')}>
            New ingredient “{typed.name.trim()}”
          </button>
          <button class="button" type="button" onClick={() => addNew('component')}>
            New component
          </button>
        </div>
      )}
      <ul class="row-list" role="list">
        {found.map((item) => (
          <li key={`${item.kind}-${item.id}`}>
            <button class="list-row" type="button" onClick={() => add(item, item.name)}>
              <span class="list-row__main">
                <span class="list-row__title">{item.name}</span>
                <span class="list-row__meta">{item.kind}</span>
              </span>
              <Icon name="chevron-right" />
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

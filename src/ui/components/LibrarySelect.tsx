/**
 * Library management at a desk (Phase 14, DT2): "Select" turns the list's
 * rows into toggles; the bar above then changes them all at once (type,
 * tags, kitchen, workplace) or merges two duplicates. Every change has Undo.
 * Only offered on a wide screen: phone screens are unchanged.
 */

import { createContext } from 'preact';
import { errorText } from '../errorText';
import { useContext, useState } from 'preact/hooks';
import { bulkUpdateComponents, bulkUpdateDishes, type BulkChange } from '../../data/bulk';
import { getPlace, listKitchens } from '../../data/kitchens';
import { getListItems } from '../../data/lists';
import { mergeComponents, mergeIngredients } from '../../data/merge';
import { restoreSnapshot } from '../../data/snapshot';
import { ensureTag, listTags } from '../../data/tags';
import { useLiveQuery } from '../hooks/useLiveQuery';
import { trackSave } from '../saveStatus';
import { ChipChoice } from './Controls';
import { Sheet } from './Sheet';
import { showMessage } from './UndoBar';

export type SelectKind = 'dish' | 'component' | 'ingredient';

interface Selection {
  kind: SelectKind;
  selected: Map<string, string>;
  toggle: (id: string, name: string) => void;
}

/** Present while selecting; the lists read it to show toggles instead of links. */
export const SelectionContext = createContext<Selection | null>(null);

export function useSelection(): Selection | null {
  return useContext(SelectionContext);
}

export function useSelectionState(kind: SelectKind | null) {
  const [on, setOn] = useState(false);
  const [selected, setSelected] = useState<Map<string, string>>(new Map());
  const selection: Selection | null =
    on && kind
      ? {
          kind,
          selected,
          toggle: (id, name) =>
            setSelected((current) => {
              const next = new Map(current);
              if (next.has(id)) next.delete(id);
              else next.set(id, name);
              return next;
            }),
        }
      : null;
  return {
    selection,
    on,
    start: () => {
      setSelected(new Map());
      setOn(true);
    },
    stop: () => {
      setOn(false);
      setSelected(new Map());
    },
    clear: () => setSelected(new Map()),
  };
}

/** The bar above the list while selecting: how many, Change…, Merge…, Done. */
export function SelectBar({ selection, onDone, onChanged }: { selection: Selection; onDone: () => void; onChanged: () => void }) {
  const [sheet, setSheet] = useState<'change' | 'merge' | null>(null);
  const count = selection.selected.size;
  const canMerge = selection.kind !== 'dish' && count === 2;
  return (
    <div class="select-bar" role="toolbar" aria-label="Selected">
      <span class="select-bar__count">{count === 0 ? 'Tap rows to select' : `${count} selected`}</span>
      {selection.kind !== 'ingredient' && (
        <button class="button" type="button" disabled={count === 0} onClick={() => setSheet('change')}>
          Change…
        </button>
      )}
      {selection.kind !== 'dish' && (
        <button class="button" type="button" disabled={!canMerge} onClick={() => setSheet('merge')} title={canMerge ? undefined : 'Select the two to merge'}>
          Merge…
        </button>
      )}
      <button class="button" type="button" data-variant="ghost" onClick={onDone}>
        Done
      </button>
      <Sheet open={sheet === 'change'} onClose={() => setSheet(null)} title={`Change ${count} ${selection.kind === 'dish' ? (count === 1 ? 'dish' : 'dishes') : count === 1 ? 'component' : 'components'}`}>
        {sheet === 'change' && (
          <ChangeForm
            selection={selection}
            onDone={() => {
              setSheet(null);
              onChanged();
            }}
          />
        )}
      </Sheet>
      <Sheet open={sheet === 'merge'} onClose={() => setSheet(null)} title="Merge two into one">
        {sheet === 'merge' && (
          <MergeForm
            selection={selection}
            onDone={() => {
              setSheet(null);
              onChanged();
            }}
          />
        )}
      </Sheet>
    </div>
  );
}

function ChangeForm({ selection, onDone }: { selection: Selection; onDone: () => void }) {
  const place = useLiveQuery(() => getPlace());
  const tags = useLiveQuery(() => listTags());
  const types = useLiveQuery(() => getListItems({ kind: 'values', list: 'component-types', kitchenId: null }));
  const kitchens = useLiveQuery(() => listKitchens());
  const [newTag, setNewTag] = useState('');
  const ids = [...selection.selected.keys()];

  async function apply(change: BulkChange, said: string) {
    if (!place) return;
    const { snapshot, changed } = await trackSave(
      selection.kind === 'dish' ? bulkUpdateDishes(ids, change) : bulkUpdateComponents(ids, change, place.kitchenId),
    );
    showMessage(`${said}: ${changed} changed.`, () => restoreSnapshot(snapshot));
    onDone();
  }

  return (
    <div class="flow">
      {selection.kind === 'component' && types && (
        <ChipChoice
          label="Type"
          choices={types.filter((t) => !t.hidden).map((t) => ({ value: t.id, label: t.name }))}
          value={null}
          onChange={(typeId) => typeId && apply({ kind: 'type', typeId }, `Type set to ${types.find((t) => t.id === typeId)?.name}`)}
        />
      )}
      {tags && tags.length > 0 && (
        <>
          <ChipChoice
            label="Add a tag"
            choices={tags.map((t) => ({ value: t.id, label: t.name }))}
            value={null}
            onChange={(tagId) => tagId && apply({ kind: 'add-tag', tagId }, `Tagged “${tags.find((t) => t.id === tagId)?.name}”`)}
            reel
          />
          <ChipChoice
            label="Take a tag off"
            choices={tags.map((t) => ({ value: t.id, label: t.name }))}
            value={null}
            onChange={(tagId) => tagId && apply({ kind: 'remove-tag', tagId }, `“${tags.find((t) => t.id === tagId)?.name}” taken off`)}
            reel
          />
        </>
      )}
      <form
        class="cluster"
        style={{ '--gutter': 'var(--space-2xs)' }}
        onSubmit={async (e) => {
          e.preventDefault();
          if (!newTag.trim()) return;
          const tagId = await ensureTag(newTag);
          await apply({ kind: 'add-tag', tagId }, `Tagged “${newTag.trim()}”`);
        }}
      >
        <input class="input" aria-label="New tag" placeholder="New tag" autocomplete="off" value={newTag} onInput={(e) => setNewTag(e.currentTarget.value)} />
        <button class="button" type="submit" disabled={!newTag.trim()}>
          Add tag
        </button>
      </form>
      {selection.kind === 'dish' && kitchens && (
        <ChipChoice
          label="Kitchen"
          choices={[...kitchens.filter((k) => !k.builtIn && !k.archived).map((k) => ({ value: k.id, label: k.name })), { value: 'mine', label: 'My own' }]}
          value={null}
          onChange={(k) => k && apply({ kind: 'kitchen', kitchenId: k === 'mine' ? null : k }, `Kitchen set to ${k === 'mine' ? 'my own' : kitchens.find((x) => x.id === k)?.name}`)}
        />
      )}
      <ChipChoice
        label="Whose"
        choices={[
          { value: 'workplace', label: 'Workplace material' },
          { value: 'own', label: 'My own' },
        ]}
        value={null}
        onChange={(w) => w && apply({ kind: 'workplace', workplace: w === 'workplace' }, w === 'workplace' ? 'Marked as workplace material' : 'Marked as your own')}
      />
      {selection.kind === 'component' && <p class="field__hint">Workplace or own applies to the recipe in use in this kitchen.</p>}
    </div>
  );
}

function MergeForm({ selection, onDone }: { selection: Selection; onDone: () => void }) {
  const [a, b] = [...selection.selected];
  if (!a || !b) return null;
  async function keep(kept: [string, string], gone: [string, string]) {
    try {
      const result = await trackSave(selection.kind === 'component' ? mergeComponents(kept[0], gone[0]) : mergeIngredients(kept[0], gone[0]));
      showMessage(`Merged “${result.goneName}” into “${result.keptName}”.`, () => restoreSnapshot(result.snapshot));
      onDone();
    } catch (error) {
      showMessage(errorText(error, 'Those couldn’t be merged.'));
    }
  }
  return (
    <div class="flow">
      <p>
        Everything that uses one moves to the other: {selection.kind === 'component' ? 'its ways of making it, dishes, recipes, section lists, records and notes' : 'recipes, dishes, products, section lists and records'}. The name you don’t keep
        becomes an also-called name, so search still finds it.
      </p>
      <p class="label">Keep which name?</p>
      <div class="flow" style={{ '--flow-space': 'var(--space-2xs)' }}>
        <button class="button" type="button" onClick={() => keep(a, b)}>
          Keep “{a[1]}”
        </button>
        <button class="button" type="button" onClick={() => keep(b, a)}>
          Keep “{b[1]}”
        </button>
      </div>
    </div>
  );
}

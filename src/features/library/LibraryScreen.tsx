/**
 * The Library (S1): preparations, dishes and ingredients, beside the record
 * being read on the desk, one at a time on a phone (collection and detail).
 * The current kitchen is a device preference (gus.kitchen): it decides which
 * formulation is in force and which products apply.
 *
 * Tap counts: Library → a preparation = 2; switch list = +1.
 */

import { useLocation, useRoute } from 'preact-iso';
import { useMemo, useState } from 'preact/hooks';
import { notebook } from '../../app/notebook';
import { kitchensList, libraryIndex } from '../../data/library';
import { CollectionDetail } from '../../ui/compositions/Compositions';
import { useLiveQuery } from '../../ui/hooks/useLiveQuery';
import { useStored } from '../../ui/hooks/useStored';
import { refinedPresentation } from '../../ui/presentation';
import { Icon } from '../../ui/primitives/Icon';
import { EmptyState, PageHeading } from '../../ui/primitives/Page';
import { DishPage, IngredientPage } from './OtherPages';
import { PreparationPage } from './PreparationPage';
import { PreparationReader } from './PreparationReader';

type ListKind = 'preparations' | 'dishes' | 'ingredients';
const LIST_LABEL: Record<ListKind, string> = { preparations: 'Preparations', dishes: 'Dishes', ingredients: 'Ingredients' };
const KIND_OF: Record<string, ListKind> = { preparation: 'preparations', dish: 'dishes', ingredient: 'ingredients' };

export function LibraryScreen() {
  const { params } = useRoute();
  const location = useLocation();
  const kind = params.kind as 'preparation' | 'dish' | 'ingredient' | undefined;
  const id = params.id;
  const [list, setList] = useStored<ListKind>('library.list', 'preparations');
  const [kitchenId, setKitchenId] = useStored<string | null>('kitchen', null);
  const [filter, setFilter] = useState('');
  const index = useLiveQuery(() => libraryIndex(notebook), []);
  const kitchens = useLiveQuery(() => kitchensList(notebook), []);
  const kitchenName = kitchens?.find((k) => k.id === kitchenId)?.name ?? null;
  const shownList = kind ? (KIND_OF[kind] ?? list) : list;

  const items = useMemo(() => {
    const all = index ? index[shownList] : [];
    const words = filter.trim().toLowerCase();
    return words ? all.filter((i) => i.name.toLowerCase().includes(words)) : all;
  }, [index, shownList, filter]);

  const recordName = kind && id && index ? [...index.preparations, ...index.dishes, ...index.ingredients].find((r) => r.id === id)?.name : undefined;
  const empty = index && index.preparations.length + index.dishes.length + index.ingredients.length === 0;

  // Refined preview (S1.1): the kitchen sits beside the title, counts are set apart, search has its icon.
  const refined = refinedPresentation();
  const kitchenPicker = kitchens && kitchens.length > 0 && (
        <p class="library-list__kitchen">
          <label for="kitchen-choice">Kitchen</label>
          <select id="kitchen-choice" class="select" value={kitchenId ?? ''} onChange={(e) => setKitchenId((e.currentTarget as HTMLSelectElement).value || null)}>
            <option value="">No kitchen</option>
            {kitchens.map((k) => (
              <option key={k.id} value={k.id}>
                {k.name}
              </option>
            ))}
          </select>
        </p>
  );

  const collection = (
    <div class="flow library-list">
      {!refined && kitchenPicker}
      <div class="cluster library-list__lists" role="group" aria-label="Show">
        {(Object.keys(LIST_LABEL) as ListKind[]).map((k) => (
          <button key={k} type="button" class="button" aria-pressed={shownList === k ? 'true' : 'false'} onClick={() => setList(k)}>
            {refined ? (
              <>
                <span class="library-list__label">{LIST_LABEL[k]}</span>{' '}
                {index && <span class="library-list__count">{index[k].length}</span>}
              </>
            ) : (
              <>
                {LIST_LABEL[k]}
                {index ? ` (${index[k].length})` : ''}
              </>
            )}
          </button>
        ))}
      </div>
      <p class={refined ? 'library-search' : undefined}>
        <label class={refined ? 'visually-hidden' : 'label'} for="library-filter">
          Find in {LIST_LABEL[shownList].toLowerCase()}
        </label>
        {refined && <Icon name="search" />}
        <input
          id="library-filter"
          class="input"
          type="search"
          value={filter}
          placeholder={refined ? `Find in ${LIST_LABEL[shownList].toLowerCase()}` : undefined}
          onInput={(e) => setFilter((e.currentTarget as HTMLInputElement).value)}
          autocomplete="off"
        />
      </p>
      {index === undefined ? (
        <p>Opening…</p>
      ) : items.length === 0 ? (
        <p>{filter ? 'Nothing by that name.' : `No ${LIST_LABEL[shownList].toLowerCase()} yet.`}</p>
      ) : (
        <ul class="record-list" role="list" aria-label={LIST_LABEL[shownList]}>
          {items.map((item) => {
            const href = `/library/${shownList === 'preparations' ? 'preparation' : shownList === 'dishes' ? 'dish' : 'ingredient'}/${item.id}`;
            // Refined preview: say how many formulations only when there's a choice.
            const detail = 'formulations' in item ? (refined ? [item.formulations > 1 ? `${item.formulations} formulations` : null, item.type].filter(Boolean).join(' · ') : `${item.formulations} formulation${item.formulations === 1 ? '' : 's'}${item.type ? ` · ${item.type}` : ''}`) : 'lines' in item ? `${item.lines} line${item.lines === 1 ? '' : 's'}` : item.kind === 'bought-in' ? 'bought in' : '';
            return (
              <li key={item.id}>
                <a class="record-row" href={href} aria-current={item.id === id ? 'page' : undefined}>
                  <span class="record-row__name">{item.name}</span>
                  {detail && <span class="record-row__detail">{detail}</span>}
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );

  const detail = !kind || !id ? (
    <p class="text-muted">Choose something from the list.</p>
  ) : kind === 'preparation' ? (
    refined ? (
      <PreparationReader id={id} kitchenId={kitchenId} kitchenName={kitchenName} query={location.query} />
    ) : (
      <PreparationPage id={id} kitchenId={kitchenId} kitchenName={kitchenName} query={location.query} />
    )
  ) : kind === 'dish' ? (
    <DishPage id={id} kitchenId={kitchenId} kitchenName={kitchenName} />
  ) : (
    <IngredientPage id={id} />
  );

  return (
    <div class="flow">
      {refined ? (
        <div class="library-head">
          <PageHeading title={recordName ?? 'Library'}>{recordName ? <span class="visually-hidden">{recordName} · </span> : null}Library</PageHeading>
          {kitchenPicker}
        </div>
      ) : (
        <PageHeading title={recordName ?? 'Library'}>{recordName ? <span class="visually-hidden">{recordName} · </span> : null}Library</PageHeading>
      )}
      {empty ? (
        <EmptyState heading="Nothing here yet">
          <p>The Library holds preparations, their formulations, dishes and ingredients.</p>
          <p>
            Bring your Mep notebook across from <a href="/settings">Settings → Import from Mep</a>.
          </p>
        </EmptyState>
      ) : (
        <CollectionDetail
          name="library"
          active={id ? 'detail' : 'collection'}
          onActiveChange={(region) => {
            if (region === 'collection') location.route('/library');
          }}
          collection={{ id: 'collection', label: 'Library', content: collection }}
          detail={{ id: 'detail', label: recordName ?? 'Record', content: detail }}
        />
      )}
    </div>
  );
}

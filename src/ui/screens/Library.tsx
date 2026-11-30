import { componentWorkplace } from '../../data/variations';
import { errorText } from '../errorText';
import { SelectBar, SelectionContext, useSelection, useSelectionState, type SelectKind } from '../components/LibrarySelect';
import { useWide } from '../hooks/useWide';
import { useLocation } from 'preact-iso';
import { useEffect, useRef, useState } from 'preact/hooks';
import { componentOrigins, findSuffixedNames, MINE, originChoices, tidySuffixedNames, type Origin } from '../../data/dishOrigin';
import { restoreSnapshot } from '../../data/snapshot';
import { showMessage } from '../components/UndoBar';
import { trackSave } from '../saveStatus';
import { getPlace, listKitchens } from '../../data/kitchens';
import { getSetting, setSetting } from '../../data/settings';
import { createComponent, createDish, createIngredient, listComponentSummaries, listDishSummaries, listIngredients } from '../../data/library';
import { getListItems } from '../../data/lists';
import { getMenuView, listMenus } from '../../data/menus';
import { listRecent, searchLibrary } from '../../data/search';
import { listCollections, listTags } from '../../data/tags';
import { createTechnique, hasOwnNotes, listTechniques } from '../../data/techniques';
import type { Collection, Dish, Menu } from '../../data/types';
import { ChipChoice, Segmented } from '../components/Controls';
import { Sheet } from '../components/Sheet';
import { formatWhen } from '../format';
import { useLiveQuery } from '../hooks/useLiveQuery';
import { Icon } from '../icons';
import { paths } from '../router';
import { MenuCourses, SectionFilter, useServiceNames } from './Menus';
import { servedAt, servedLabel } from '../../core/menus/served';
import { isoDayOfWeek } from '../../core/time/calendar';
import { Hint } from '../components/Hint';

type Lens = 'dishes' | 'components' | 'ingredients' | 'techniques';
const LENSES: { value: Lens; label: string }[] = [
  { value: 'dishes', label: 'Dishes' },
  { value: 'components', label: 'Components' },
  { value: 'ingredients', label: 'Ingredients' },
  { value: 'techniques', label: 'Techniques' },
];
const LENS_KEY = 'mep.libraryLens';
const ORIGIN_KEY = 'mep.libraryOrigin';
/** The menu last looked at in the Dishes lens (a setting, so it's there next time). */
const MENU_KEY = 'library.menu';

/**
 * The library (R7, R2, UX → Navigation → Library): one search box, recently
 * opened items, and four ways in. Finding something: Library → tap it in
 * Recent or its lens (2 taps), or Library → search → tap a result (3).
 */
export function Library() {
  const { query, route } = useLocation();
  const [search, setSearch] = useState('');
  const [lens, setLensState] = useState<Lens>(() => (sessionStorage.getItem(LENS_KEY) as Lens | null) ?? 'dishes');
  // Recent shows while the search box is in use (FEEL_PASS 6): one less row of chips on the page.
  const [searching, setSearching] = useState(false);
  const [creating, setCreating] = useState(false);
  const [more, setMore] = useState(false);
  const searchField = useRef<HTMLInputElement>(null);
  // Selecting several to change or merge (Phase 14): at a desk only.
  const wide = useWide();
  const selectKind: SelectKind | null = lens === 'dishes' ? 'dish' : lens === 'components' ? 'component' : lens === 'ingredients' ? 'ingredient' : null;
  const select = useSelectionState(selectKind);

  // The top bar's search button opens the library with the box focused.
  useEffect(() => {
    if (query.search) searchField.current?.focus();
  }, [query.search]);
  // "n" on a keyboard (useShortcuts) opens New.
  useEffect(() => {
    if (query.new) setCreating(true);
  }, [query.new]);

  function setLens(next: Lens) {
    sessionStorage.setItem(LENS_KEY, next);
    setLensState(next);
    select.stop();
  }

  return (
    <section class="flow">
      <div class="library-head">
        <h1>Library</h1>
        <div class="cluster" style={{ '--gutter': 'var(--space-2xs)' }}>
          <button class="button" type="button" data-variant="primary" onClick={() => setCreating(true)}>
            + New
          </button>
          <button class="button" type="button" data-variant="ghost" aria-label="More library actions" onClick={() => setMore(true)}>
            <Icon name="more" />
          </button>
        </div>
      </div>
      <Sheet open={more} onClose={() => setMore(false)} title="Library">
        <ul class="row-list" role="list">
          <li>
            <a class="list-row" href={paths.tidyComponents} onClick={() => setMore(false)}>
              <span class="list-row__main">
                <span class="list-row__title">Tidy one-ingredient components</span>
                <span class="list-row__meta">“Basil” with no method: use basil directly on its dishes</span>
              </span>
              <Icon name="chevron-right" />
            </a>
          </li>
        </ul>
      </Sheet>

      <input
        ref={searchField}
        class="input"
        type="search"
        enterkeyhint="search"
        aria-label="Search the library"
        placeholder="Search"
        value={search}
        autocomplete="off"
        onInput={(e) => setSearch(e.currentTarget.value)}
        onFocus={() => setSearching(true)}
        // Late enough for a tap on a Recent chip to land first.
        onBlur={() => setTimeout(() => setSearching(false), 200)}
      />

      {search.trim() ? (
        <SearchResults query={search} />
      ) : (
        <>
          {searching && <Recent />}
          <TidyNames />
          <div class="library-lens">
            <Segmented label="Show" choices={LENSES} value={lens} onChange={setLens} />
          </div>
          {wide && selectKind && !select.on && (
            <button class="button library-select" type="button" data-variant="ghost" onClick={select.start}>
              Select several…
            </button>
          )}
          {select.selection && <SelectBar selection={select.selection} onDone={select.stop} onChanged={select.clear} />}
          <SelectionContext.Provider value={select.selection}>
            {lens === 'dishes' && <DishesLens />}
            {lens === 'components' && <ComponentsLens />}
            {lens === 'ingredients' && <IngredientsLens />}
            {lens === 'techniques' && <TechniquesLens />}
          </SelectionContext.Provider>
        </>
      )}

      <NewItemSheet
        open={creating}
        onClose={() => setCreating(false)}
        initialKind={lens === 'dishes' ? 'dish' : lens === 'ingredients' ? 'ingredient' : lens === 'techniques' ? 'technique' : 'component'}
        initialName={search}
        onCreated={(href) => {
          setCreating(false);
          route(href);
        }}
      />
    </section>
  );
}

// ─── Lenses ───────────────────────────────────────────────────────────────

/**
 * A one-off offer (DECISIONS 54): names written with where they're from,
 * "Cornish sea bass (Dumbleton, 2026)", tidied to "Cornish sea bass" with
 * the kitchen recorded instead. Shows only while there are such names.
 */
function TidyNames() {
  const found = useLiveQuery(() => findSuffixedNames());
  if (!found?.length) return null;
  async function tidy() {
    const { count, snapshot } = await trackSave(tidySuffixedNames());
    showMessage(`Tidied ${count} ${count === 1 ? 'name' : 'names'}. Where each is from now shows under its name.`, () => restoreSnapshot(snapshot));
  }
  const example = found[0]!;
  return (
    <div class="card">
      <div class="card__body flow">
        <p>
          {found.length === 1 ? 'One name ends' : `${found.length} names end`} with where it’s from, like “{example.name}”. Mep can show that under the name instead: “{example.tidied}”, from{' '}
          {example.kitchenName}.
        </p>
        <button class="button" type="button" onClick={tidy}>
          Tidy {found.length === 1 ? 'it' : `all ${found.length}`}
        </button>
      </div>
    </div>
  );
}

function Recent() {
  const recent = useLiveQuery(() => listRecent());
  if (!recent?.length) return null;
  const href = { dish: paths.dish, component: paths.component, ingredient: paths.ingredient };
  return (
    <section class="flow" aria-labelledby="recent" style={{ '--flow-space': 'var(--space-2xs)' }}>
      <h2 id="recent" class="section-label">
        Recent
      </h2>
      <div class="reel" role="region" aria-label="Recent" tabIndex={0}>
        {recent.map((item) => (
          <a key={`${item.kind}-${item.id}`} class="chip" href={href[item.kind](item.id)}>
            {item.name}
          </a>
        ))}
      </div>
    </section>
  );
}

/**
 * The library's filters behind one button (FEEL_PASS 6): where it's from,
 * a section (on a menu), tags and collections. The button shows how many
 * are on.
 */
function useFilters(
  kind: 'dish' | 'component',
  origin: ReturnType<typeof useOrigin>,
  section?: { kitchenId: string; value: string | null; onChange: (id: string | null) => void },
) {
  const tags = useLiveQuery(() => listTags());
  const collections = useLiveQuery(() => listCollections());
  const recipes = useLiveQuery(() => (kind === 'component' ? componentWorkplace() : Promise.resolve(undefined)), [kind]);
  // Workplace material or the chef's own (DECISION 72).
  const [whose, setWhose] = useState<'workplace' | 'own' | null>(null);
  const [tagId, setTagId] = useState<string | null>(null);
  const [collectionId, setCollectionId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const collection = collections?.find((c) => c.id === collectionId);

  const isWhose = (item: { id: string; workplace?: boolean }) => {
    if (!whose) return true;
    if (kind === 'dish') return whose === 'workplace' ? item.workplace === true : item.workplace === false;
    const r = recipes?.get(item.id);
    return whose === 'workplace' ? Boolean(r?.workplace) : Boolean(r?.own);
  };
  const matches = (item: { id: string; tagIds: string[]; workplace?: boolean }) =>
    (!tagId || item.tagIds.includes(tagId)) && (!collection || inCollection(collection, kind, item.id)) && isWhose(item);
  const count = [tagId, collectionId, origin?.value, section?.value, whose].filter(Boolean).length;
  const hasChoices = true;

  const button = hasChoices ? (
    <button class="button library-filter" type="button" data-variant="ghost" onClick={() => setOpen(true)} aria-pressed={count > 0}>
      Filter{count ? ` · ${count}` : ''}
    </button>
  ) : null;
  const sheet = (
    <Sheet open={open} onClose={() => setOpen(false)} title="Filter">
      {open && (
        <>
          {origin?.controls && (
            <div class="flow" style={{ '--flow-space': 'var(--space-2xs)' }}>
              <p class="label">Where it’s from</p>
              {origin.controls}
            </div>
          )}
          {section && (
            <div class="flow" style={{ '--flow-space': 'var(--space-2xs)' }}>
              <p class="label">Section</p>
              <SectionFilter kitchenId={section.kitchenId} value={section.value} onChange={section.onChange} />
            </div>
          )}
          <ChipChoice
            label="Whose"
            choices={[
              { value: 'workplace' as const, label: 'Workplace' },
              { value: 'own' as const, label: 'My own' },
            ]}
            value={whose}
            onChange={setWhose}
            allowNone
          />
          {tags && tags.length > 0 && <ChipChoice label="Tag" choices={tags.map((t) => ({ value: t.id, label: t.name }))} value={tagId} onChange={setTagId} allowNone reel />}
          {collections && collections.length > 0 && (
            <ChipChoice label="Collection" choices={collections.map((c) => ({ value: c.id, label: c.name }))} value={collectionId} onChange={setCollectionId} allowNone reel />
          )}
          <button class="button" type="button" data-variant="primary" onClick={() => setOpen(false)}>
            Done
          </button>
        </>
      )}
    </Sheet>
  );
  return { matches, origin, button, sheet };
}

/**
 * "Where it's from" (DECISIONS 54): chips for each kitchen with something in
 * the book, then Mine; All shows everything, with where each is from under
 * its name. Starts on the kitchen you're in; the choice is kept for the
 * session.
 */
function useOrigin() {
  const place = useLiveQuery(() => getPlace());
  const choices = useLiveQuery(async () => (place ? originChoices(place.kitchenId) : undefined), [place?.kitchenId]);
  const origins = useLiveQuery(() => componentOrigins());
  const [chosen, setChosen] = useState<string | null>(() => sessionStorage.getItem(ORIGIN_KEY));
  if (!choices || !origins || !place) return undefined;

  const stored = chosen === 'all' ? null : chosen;
  // Only one kitchen in the book: nothing to filter by.
  const fallback = choices.length > 1 && choices.some((c) => c.value === place.kitchenId) ? place.kitchenId : null;
  const value: Origin | null = chosen === null ? fallback : stored && choices.some((c) => c.value === stored) ? stored : null;
  const names = new Map(choices.map((c) => [c.value, c.label]));
  const showWhere = value === null && choices.length > 1;
  const choose = (next: Origin | null) => {
    setChosen(next ?? 'all');
    sessionStorage.setItem(ORIGIN_KEY, next ?? 'all');
  };
  const dishOrigin = (dish: Dish): Origin => dish.kitchenId ?? MINE;

  return {
    value,
    choose,
    matchesDish: (dish: Dish) => value === null || dishOrigin(dish) === value,
    matchesComponent: (id: string) => value === null || Boolean(origins.get(id)?.has(value)),
    /** Where it's from, for its row, when showing everything (always, with `always`). */
    dishWhere: (dish: Dish, always = false) => (showWhere || always ? names.get(dishOrigin(dish)) : undefined),
    componentWhere: (id: string, always = false) =>
      showWhere || always
        ? [...(origins.get(id) ?? [])]
            .map((o) => names.get(o))
            .filter(Boolean)
            .join(', ')
        : undefined,
    controls:
      choices.length < 2 ? null : (
        <div class="reel" role="region" aria-label="Where it’s from" tabIndex={0}>
          {choices.map((c) => (
            <button key={c.value} class="chip" type="button" aria-pressed={value === c.value} onClick={() => choose(c.value)}>
              {c.label}
            </button>
          ))}
          <button class="chip" type="button" aria-pressed={value === null} onClick={() => choose(null)}>
            All
          </button>
        </div>
      ),
  };
}

function inCollection(collection: Collection, kind: 'dish' | 'component', id: string) {
  return collection.members.some((m) => m.kind === kind && m.id === id);
}

/**
 * Dishes (R7, UX → Library; DECISIONS 58). One control says what's shown,
 * as a heading ("À la carte · every day ▾") that opens "Show": each
 * kitchen's menus and all its dishes (yours first, then kitchens you've
 * worked in), your own dishes, and everything. No separate "where it's
 * from" filter here: the choice of what to show already says it. Opens on
 * a current menu served today, unless you chose something else last.
 */
type Showing = { kind: 'menu'; id: string } | { kind: 'kitchen'; id: string } | { kind: 'mine' } | { kind: 'everything' };

const readShowing = (value: string | undefined): Showing | null => {
  if (!value) return null;
  if (value === 'everything' || value === 'all') return { kind: 'everything' };
  if (value === 'mine') return { kind: 'mine' };
  if (value.startsWith('kitchen:')) return { kind: 'kitchen', id: value.slice(8) };
  return { kind: 'menu', id: value };
};
const writeShowing = (showing: Showing): string =>
  showing.kind === 'menu' ? showing.id : showing.kind === 'kitchen' ? `kitchen:${showing.id}` : showing.kind;

function DishesLens() {
  const dishes = useLiveQuery(() => listDishSummaries());
  const place = useLiveQuery(() => getPlace());
  // Every kitchen with something in the book, the one you're in first; each with its current and coming-up menus.
  const kitchens = useLiveQuery(async () => {
    if (!place) return [];
    const all = (await listKitchens()).filter((k) => !k.builtIn);
    all.sort((a, b) => Number(b.id === place.kitchenId) - Number(a.id === place.kitchenId) || Number(a.archived) - Number(b.archived) || a.name.localeCompare(b.name));
    const out = [];
    for (const kitchen of all) out.push({ kitchen, menus: (await listMenus(kitchen.id)).filter((m) => m.status !== 'past') });
    return out;
  }, [place?.kitchenId]);
  const types = useLiveQuery(async () => (place ? getListItems({ kind: 'values', list: 'menu-types', kitchenId: place.kitchenId }) : []), [place?.kitchenId]);
  const last = useLiveQuery(() => getSetting<string>(MENU_KEY));
  const [chosen, setChosen] = useState<Showing | null>(null);
  const [picking, setPicking] = useState(false);
  const [sectionId, setSectionId] = useState<string | null>(null);
  const serviceNames = useServiceNames(place?.kitchenId);

  const allMenus = (kitchens ?? []).flatMap((k) => k.menus);
  const here = (kitchens ?? []).find((k) => k.kitchen.id === place?.kitchenId)?.menus ?? [];
  // Opens on a current menu served today (DECISIONS 57): the last choice if it still makes sense, else the à la carte, else the first.
  const fallback = (): Showing => {
    const today = isoDayOfWeek(new Date());
    const current = here.filter((m) => m.status === 'on-now');
    const servedToday = current.filter((m) => servedAt(m, today));
    const isCarte = (m: Menu) => /carte/i.test(types?.find((t) => t.id === m.typeId)?.name ?? m.name);
    const remembered = readShowing(last ?? undefined);
    if (remembered && remembered.kind !== 'menu') return remembered;
    const lastMenu = remembered ? allMenus.find((m) => m.id === remembered.id) : undefined;
    if (lastMenu && (lastMenu.kitchenId !== place?.kitchenId || lastMenu.status !== 'on-now' || servedAt(lastMenu, today))) return { kind: 'menu', id: lastMenu.id };
    const menu = servedToday.find(isCarte) ?? servedToday[0] ?? current.find(isCarte) ?? current[0] ?? here[0];
    return menu ? { kind: 'menu', id: menu.id } : place && place.kitchenId !== 'none' ? { kind: 'kitchen', id: place.kitchenId } : { kind: 'everything' };
  };
  const showing = chosen ?? fallback();
  const menuId = showing.kind === 'menu' ? showing.id : null;
  const view = useLiveQuery(async () => (menuId ? getMenuView(menuId, []) : undefined), [menuId]);
  const filters = useFilters('dish', undefined, view ? { kitchenId: view.menu.kitchenId, value: sectionId, onChange: setSectionId } : undefined);
  if (!dishes || !kitchens) return null;

  function choose(next: Showing) {
    setChosen(next);
    setSectionId(null);
    setPicking(false);
    void setSetting(MENU_KEY, writeShowing(next));
  }
  const is = (s: Showing) => writeShowing(s) === writeShowing(showing);
  const kitchenName = new Map(kitchens.map((k) => [k.kitchen.id, k.kitchen.name]));
  const menu = menuId ? allMenus.find((m) => m.id === menuId) : undefined;
  const menuOtherKitchen = menu && menu.kitchenId !== place?.kitchenId;

  const title =
    showing.kind === 'menu' && menu
      ? `${menu.name} · ${menuOtherKitchen ? kitchenName.get(menu.kitchenId) : menu.status === 'on-now' ? servedLabel(menu, serviceNames).toLowerCase() : 'coming up'}`
      : showing.kind === 'kitchen'
        ? `All ${kitchenName.get(showing.id) ?? ''} dishes`
        : showing.kind === 'mine'
          ? 'My own dishes'
          : 'Everything';
  const heading = (
    <div class="library-menu-head">
      <button class="library-menu" type="button" onClick={() => setPicking(true)} aria-haspopup="dialog">
        {title} <Icon name="chevron-down" size="s" />
      </button>
      {filters.button}
    </div>
  );

  const option = (key: string, target: Showing, label: string, meta?: string) => (
    <li key={key}>
      <button class="list-row" type="button" aria-pressed={is(target)} onClick={() => choose(target)}>
        <span class="list-row__main">
          <span class="list-row__title">{label}</span>
          {meta && <span class="list-row__meta">{meta}</span>}
        </span>
      </button>
    </li>
  );
  const picker = (
    <Sheet open={picking} onClose={() => setPicking(false)} title="Show">
      {picking && (
        <>
          {kitchens
            .filter(({ kitchen, menus }) => menus.length > 0 || dishes.some(({ dish }) => dish.kitchenId === kitchen.id))
            .map(({ kitchen, menus }) => (
              <section key={kitchen.id} class="flow" style={{ '--flow-space': 'var(--space-2xs)' }}>
                <h3 class="section-label">
                  {kitchen.name}
                  {kitchen.archived ? ' (left)' : ''}
                </h3>
                <ul class="row-list" role="list">
                  {menus.map((m) => option(m.id, { kind: 'menu', id: m.id }, m.name, [servedLabel(m, kitchen.id === place?.kitchenId ? serviceNames : new Map()), m.status === 'on-now' ? null : 'coming up'].filter(Boolean).join(' · ')))}
                  {option(`k-${kitchen.id}`, { kind: 'kitchen', id: kitchen.id }, `All ${kitchen.name} dishes`, 'On a menu or not')}
                </ul>
              </section>
            ))}
          <ul class="row-list" role="list">
            {dishes.some(({ dish }) => dish.kitchenId === null) && option('mine', { kind: 'mine' }, 'My own dishes', 'Not from a kitchen')}
            {option('everything', { kind: 'everything' }, 'Everything', 'Every dish in your book, from every kitchen')}
            <li>
              <a class="list-row" href={paths.menus}>
                <span class="list-row__main">
                  <span class="list-row__title">Menus</span>
                  <span class="list-row__meta">Add, copy or launch a menu; past menus</span>
                </span>
                <Icon name="chevron-right" />
              </a>
            </li>
          </ul>
        </>
      )}
    </Sheet>
  );

  if (menuId) {
    return (
      <>
        {heading}
        {picker}
        {filters.sheet}
        {view && <MenuCourses view={view} sectionId={sectionId} />}
        {/* The menu's own page: prices, the allergen matrix, and Edit to add dishes or change the menu. */}
        {view && (
          <ul class="row-list" role="list">
            <li>
              <a class="list-row" href={paths.menu(view.menu.id)}>
                <span class="list-row__main">
                  <span class="list-row__title">Open {view.menu.name}</span>
                  <span class="list-row__meta">Allergen matrix; Edit to add dishes, prices and courses</span>
                </span>
                <Icon name="chevron-right" />
              </a>
            </li>
          </ul>
        )}
      </>
    );
  }
  if (dishes.length === 0) {
    return (
      <>
        {heading}
        {picker}
        <Empty text="No dishes yet. A dish is anything served, made of components. Tap + New." />
      </>
    );
  }
  const inScope = (dish: Dish) =>
    showing.kind === 'everything' || (showing.kind === 'mine' ? dish.kitchenId === null : showing.kind === 'kitchen' && dish.kitchenId === showing.id);
  const shown = dishes.filter(({ dish }) => inScope(dish) && filters.matches(dish));
  return (
    <>
      {heading}
      {picker}
      {filters.sheet}
      {shown.length === 0 && <Empty text="Nothing here yet." />}
      <RowList
        rows={shown.map(({ dish, componentCount, ingredientCount }) => ({
          id: dish.id,
          href: paths.dish(dish.id),
          title: dish.name,
          // Under Everything, say where each is from: two dishes can share a name.
          meta: [
            showing.kind === 'everything' ? (dish.kitchenId ? kitchenName.get(dish.kitchenId) : 'Mine') : null,
            dish.description || lineCounts(componentCount, ingredientCount),
          ]
            .filter(Boolean)
            .join(' · '),
        }))}
      />
    </>
  );
}

/** Components grouped by type (the chef's own list), expandable in place. */
function ComponentsLens() {
  const place = useLiveQuery(() => getPlace());
  const kitchenId = place?.kitchenId;
  const summaries = useLiveQuery(async () => (kitchenId ? listComponentSummaries(kitchenId) : undefined), [kitchenId]);
  const types = useLiveQuery(() => getListItems({ kind: 'values', list: 'component-types', kitchenId: null }));
  const origin = useOrigin();
  const filters = useFilters('component', origin);
  if (!summaries || !types || !origin) return null;
  if (summaries.length === 0) return <Empty text="No components yet. A component is a recipe for one part: a stock, a sauce, a garnish. Tap + New." />;

  const shown = summaries.filter(({ component }) => filters.matches(component) && origin.matchesComponent(component.id));
  const knownType = (typeId: string | null) => typeId !== null && types.some((t) => t.id === typeId);
  const groups = [
    ...types.map((t) => ({ key: t.id, name: t.name, items: shown.filter((s) => s.component.typeId === t.id) })),
    { key: 'none', name: 'No type yet', items: shown.filter((s) => !knownType(s.component.typeId)) },
  ].filter((group) => group.items.length > 0);

  return (
    <>
      {filters.button && <div class="library-menu-head">{filters.button}</div>}
      {filters.sheet}
      {groups.length === 0 && <Empty text="Nothing matches. Change the filter." />}
      {groups.map((group) => (
        // One group: open. Several: closed, so the types read as a list (wireframe Library → Components).
        <details key={group.key} class="library-group" open={groups.length === 1}>
          <summary class="library-group__summary">
            {group.name} <span class="list-row__meta">{group.items.length}</span>
          </summary>
          <RowList
            rows={group.items.map(({ component, dishCount, status }) => ({
              id: component.id,
              href: paths.component(component.id),
              title: component.name,
              marker: status === 'draft' ? 'Draft' : undefined,
              // "in 1 dish" on every row says nothing: only the unusual is worth a line.
              meta: [origin.componentWhere(component.id), dishCount === 0 ? 'not on a dish' : dishCount > 1 ? `in ${dishCount} dishes` : '']
                .filter(Boolean)
                .join(' · '),
            }))}
          />
        </details>
      ))}
    </>
  );
}

/** Ingredients A–Z. */
function IngredientsLens() {
  const ingredients = useLiveQuery(() => listIngredients());
  if (!ingredients) return null;
  if (ingredients.length === 0) return <Empty text="Ingredients appear here as you write components. Look one up to see everything that uses it." />;
  const byLetter = new Map<string, typeof ingredients>();
  for (const ingredient of ingredients) {
    const letter = ingredient.name.charAt(0).toUpperCase();
    byLetter.set(letter, [...(byLetter.get(letter) ?? []), ingredient]);
  }
  return (
    <>
      {[...byLetter].map(([letter, items]) => (
        <section key={letter} class="flow" style={{ '--flow-space': 'var(--space-2xs)' }}>
          <h2 class="section-label">{letter}</h2>
          <RowList rows={items.map((i) => ({ id: i.id, href: paths.ingredient(i.id), title: i.name, meta: i.aliases.join(', ') }))} />
        </section>
      ))}
    </>
  );
}

/**
 * Techniques grouped by category (UX → Library): filled ones have your own
 * notes; outlined ones are a name only, waiting for them.
 */
function TechniquesLens() {
  const techniques = useLiveQuery(() => listTechniques());
  const categories = useLiveQuery(() => getListItems({ kind: 'values', list: 'technique-categories', kitchenId: null }));
  if (!techniques || !categories) return null;
  if (techniques.length === 0) return <Empty text="No techniques yet. Tap + New to add one." />;
  const known = (id: string | null) => id !== null && categories.some((c) => c.id === id);
  const groups = [
    ...categories.map((c) => ({ key: c.id, name: c.name, items: techniques.filter((t) => t.categoryId === c.id) })),
    { key: 'none', name: 'No category yet', items: techniques.filter((t) => !known(t.categoryId)) },
  ].filter((g) => g.items.length > 0);
  return (
    <>
      <Hint name="techniques-legend">Filled: your own notes. Outlined: waiting for your notes.</Hint>
      {groups.map((group) => (
        <details key={group.key} class="library-group" open>
          <summary class="library-group__summary">
            {group.name} <span class="list-row__meta">{group.items.length}</span>
          </summary>
          <div class="cluster" style={{ '--gutter': 'var(--space-2xs)' }}>
            {group.items.map((t) => (
              <a key={t.id} class="chip" href={paths.technique(t.id)} data-filled={hasOwnNotes(t)}>
                {t.name}
              </a>
            ))}
          </div>
        </details>
      ))}
    </>
  );
}

// ─── Search ───────────────────────────────────────────────────────────────

function SearchResults({ query }: { query: string }) {
  const results = useLiveQuery(() => searchLibrary(query), [query]);
  const origin = useOrigin();
  if (!results || !origin) return null;
  // Where each is from, so two dishes called "Steak" can be told apart.
  const groups = [
    { label: 'Dishes', rows: results.dishes.map((d) => ({ href: paths.dish(d.id), title: d.name, meta: origin.dishWhere(d, true) })) },
    {
      label: 'Components',
      rows: results.components.map((c) => ({
        href: paths.component(c.id),
        title: c.name,
        meta: [origin.componentWhere(c.id, true), c.aliases.join(', ')].filter(Boolean).join(' · '),
      })),
    },
    { label: 'Ingredients', rows: results.ingredients.map((i) => ({ href: paths.ingredient(i.id), title: i.name, meta: i.aliases.join(', ') })) },
    { label: 'Techniques', rows: results.techniques.map((t) => ({ href: paths.technique(t.id), title: t.name, meta: t.aliases.join(', ') })) },
    {
      label: 'Notes',
      rows: results.notes.map((n) => {
        const component = n.links.find((l) => l.kind === 'component');
        const technique = n.links.find((l) => l.kind === 'technique');
        if (n.kind === 'journal') return { href: paths.journalEntry(n.id), title: n.body, meta: `Journal · ${formatWhen(n.createdAt)}` };
        return {
          href: component ? paths.component(component.id) : technique ? paths.technique(technique.id) : paths.notesFor(n.kitchenId),
          title: n.body,
          meta: `${component ? 'Component note' : technique ? 'Technique note' : 'Kitchen note'} · ${formatWhen(n.createdAt)}`,
        };
      }),
    },
  ].filter((g) => g.rows.length > 0);

  if (groups.length === 0) return <Empty text={`Nothing matches “${query.trim()}”. Tap + New to add it.`} />;
  return (
    <>
      {groups.map((group) => (
        <section key={group.label} class="flow" style={{ '--flow-space': 'var(--space-2xs)' }}>
          <h2 class="section-label">{group.label}</h2>
          <RowList rows={group.rows} />
        </section>
      ))}
    </>
  );
}

// ─── New item ─────────────────────────────────────────────────────────────

type NewKind = 'component' | 'dish' | 'ingredient' | 'technique';

interface NewItemProps {
  open: boolean;
  onClose: () => void;
  initialKind: NewKind;
  initialName: string;
  onCreated: (href: string) => void;
}

function NewItemSheet(props: NewItemProps) {
  return (
    <Sheet open={props.open} onClose={props.onClose} title="New" position="top">
      <NewItemForm key={`${props.initialKind}-${props.initialName}`} {...props} />
    </Sheet>
  );
}

function NewItemForm({ initialKind, initialName, onCreated }: NewItemProps) {
  const [kind, setKind] = useState<NewKind>(initialKind);
  const [name, setName] = useState(initialName.trim());
  const [error, setError] = useState('');
  const place = useLiveQuery(() => getPlace());

  async function submit(event: Event) {
    event.preventDefault();
    try {
      if (kind === 'component') onCreated(paths.component(await createComponent(name, place!.kitchenId)));
      if (kind === 'dish') onCreated(`${paths.dish(await createDish(name, place!.kitchenId))}?edit=1`);
      if (kind === 'ingredient') onCreated(paths.ingredient(await createIngredient(name)));
      if (kind === 'technique') onCreated(`${paths.technique(await createTechnique(name))}?edit=1`);
    } catch (e) {
      setError(errorText(e, 'Couldn’t create it.'));
    }
  }

  return (
    <form class="flow" onSubmit={submit}>
      <Segmented
        label="Kind"
        choices={[
          { value: 'component', label: 'Component' },
          { value: 'dish', label: 'Dish' },
          { value: 'ingredient', label: 'Ingredient' },
          { value: 'technique', label: 'Technique' },
        ]}
        value={kind}
        onChange={setKind}
      />
      <div class="field">
        <label class="label" for="new-name">
          Name
        </label>
        <input class="input" id="new-name" value={name} autocomplete="off" onInput={(e) => setName(e.currentTarget.value)} />
        {error && <p class="field__error">{error}</p>}
      </div>
      <button class="button" type="submit" data-variant="primary" disabled={!name.trim() || !place}>
        Create
      </button>
      <p class="field__hint">
        {kind === 'component' && 'A recipe for one part: a stock, a sauce, a garnish. Starts as a draft.'}
        {kind === 'dish' && 'Anything served, made of components.'}
        {kind === 'ingredient' && 'Something you don’t make. Usually added for you as you write components.'}
        {kind === 'technique' && 'A way of doing something: quenelle, brunoise, beurre blanc. Your notes, in your words.'}
      </p>
    </form>
  );
}

// ─── Small pieces ─────────────────────────────────────────────────────────

function RowList({ rows }: { rows: { href: string; title: string; meta?: string; marker?: string; id?: string }[] }) {
  const selection = useSelection();
  return (
    <ul class="row-list" role="list">
      {rows.map((row) => (
        <li key={row.href + row.title}>
          {selection && row.id ? (
            // Selecting (Phase 14): the row is a toggle, not a link.
            <button class="list-row" type="button" aria-pressed={selection.selected.has(row.id)} onClick={() => selection.toggle(row.id!, row.title)}>
              <span class="select-tick" aria-hidden="true">
                {selection.selected.has(row.id) && <Icon name="tick" />}
              </span>
              <span class="list-row__main">
                <span class="list-row__title note-text">{row.title}</span>
                {row.meta && <span class="list-row__meta">{row.meta}</span>}
              </span>
            </button>
          ) : (
          <a class="list-row" href={row.href}>
            <span class="list-row__main">
              <span class="list-row__title note-text">
                {row.title}
                {row.marker && <span class="row-marker"> {row.marker}</span>}
              </span>
              {row.meta && <span class="list-row__meta">{row.meta}</span>}
            </span>
            <Icon name="chevron-right" />
          </a>
          )}
        </li>
      ))}
    </ul>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div class="empty-state">
      <p>{text}</p>
    </div>
  );
}

/** "2 components, 3 ingredients"; "Nothing on it yet". */
function lineCounts(components: number, ingredients: number): string {
  const parts = [
    components ? `${components} ${components === 1 ? 'component' : 'components'}` : null,
    ingredients ? `${ingredients} ${ingredients === 1 ? 'ingredient' : 'ingredients'}` : null,
  ].filter(Boolean);
  return parts.join(', ') || 'Nothing on it yet';
}

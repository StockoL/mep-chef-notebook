import { useLocation } from 'preact-iso';
import { isUnconfirmedWorkplace } from '../../data/workplace';
import { MediaWhose } from '../components/Whose';
import { JournalFor, WriteAbout } from './Journal';
import { errorText } from '../errorText';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { setDishKitchen } from '../../data/dishOrigin';
import { UNIT_CHOICES, type Unit } from '../../core/units/units';
import { getPlace } from '../../data/kitchens';
import {
  deleteComponent,
  deleteDish,
  deleteIngredient,
  getComponentDetails,
  getDishDetails,
  getIngredientDetails,
  setBaseYield,
  setDishPhoto,
  updateComponent,
  updateDish,
  updateIngredient,
  setVariationOrigin,
  type VariationOrigin,
} from '../../data/library';
import { createKitchen, getKitchen, listKitchens, setKitchenArchived } from '../../data/kitchens';
import { getListItems } from '../../data/lists';
import { listComponentNotes } from '../../data/notes';
import { addDishToMenu, getMenuView, listMenus, menusForComponent, menusForDish, removeDishFromMenu, tagSuggestions } from '../../data/menus';
import { addDishToSheet } from '../../data/dishes';
import { componentAllergens, dishAllergens } from '../../data/allergens';
import { AllergenPicker, AllergenSummaryView, MadeButton, ProductsSection } from '../components/FoodSafety';
import { getDishPortions } from '../../data/scaling';
import { getScaleChoice, setScaleChoice } from '../../data/scaling';
import { recordView } from '../../data/search';
import { restoreSnapshot } from '../../data/snapshot';
import type { Step, Variation } from '../../data/types';
import { ChipChoice, Segmented, Switch } from '../components/Controls';
import { Split } from '../components/Split';
import { useWide } from '../hooks/useWide';
import { setVariationWorkplace } from '../../data/variations';
import {
  AliasesField,
  CollectionToggles,
  LinesEditor,
  NameField,
  TagEditor,
  TextAreaField,
} from '../components/LibraryEditors';
import { MediaView } from '../components/MediaView';
import { MethodEditor, MethodSteps } from '../components/MethodEditor';
import { useEditMode } from '../hooks/useEditMode';
import { useBackLink } from '../hooks/useBackLink';
import { whatsMissing } from '../../core/parser/readiness';
import { tagNames } from '../../data/tags';
import { techniquesForIngredient } from '../../data/techniques';
import { menuLabel } from './Menus';
import { AttemptLog, IdeaFields, VariationActions, VariationChips } from '../components/Variations';
import { IngredientRows, IngredientWeights, PortionsPanel, ScaleControl } from '../components/Scaling';
import { NoteEditor } from '../components/NoteEditor';
import { AddToDishSheet, DishLineRows, DishLinesEditor } from '../components/DishLines';
import { ScreenHeader } from '../components/ScreenHeader';
import { Sheet } from '../components/Sheet';
import { showMessage } from '../components/UndoBar';
import { useLiveQuery } from '../hooks/useLiveQuery';
import { Icon } from '../icons';
import { shrinkPhoto } from '../media';
import { paths } from '../router';
import { trackSave } from '../saveStatus';
import { Hint } from '../components/Hint';

const BACK = { href: paths.library, label: 'Library' };
const COMPONENT_TYPES = { kind: 'values', list: 'component-types', kitchenId: null } as const;

// ─── Component ────────────────────────────────────────────────────────────

/**
 * A component's page (UX → Component): /library/component/:id
 *
 * Read by default (FEEL_PASS 2): the scale, the ingredients and the method
 * to cook from, and nothing to type into. Edit (top right, `?edit=1`) turns
 * the page into the editor in place; Done returns. A component with nothing
 * written yet opens straight in edit mode.
 */
export function ComponentPage({ id = '', preview = false }: { id?: string; preview?: boolean }) {
  const place = useLiveQuery(() => getPlace());
  const kitchenId = place?.kitchenId;
  const { route, query } = useLocation();
  const mode = useEditMode();
  // The preview beside the editor on a wide screen (Phase 14) is always the reading view.
  const editing = mode.editing && !preview;
  const { start, done } = mode;
  const wide = useWide();
  const back = useBackLink(BACK);
  // Another way of making it, when the chef taps its chip (V4); otherwise the one in use here.
  const shownId = query.v ?? null;
  const details = useLiveQuery(async () => (kitchenId ? getComponentDetails(id, kitchenId, undefined, shownId) : undefined), [id, kitchenId, shownId]);
  const types = useLiveQuery(() => getListItems(COMPONENT_TYPES));
  const notes = useLiveQuery(() => listComponentNotes(id), [id]);
  const choice = useLiveQuery(() => getScaleChoice(id), [id]);
  const menus = useLiveQuery(() => menusForComponent(id), [id]);
  const tagHints = useLiveQuery(() => tagSuggestions({ kind: 'component', id }), [id]);
  const tags = useLiveQuery(async () => {
    const names = await tagNames();
    return (details?.component.tagIds ?? []).map((t) => names.get(t)).filter((n): n is string => Boolean(n));
  }, [details?.component.tagIds.join(',')]);
  // Opened empty once already: don't send the chef back into edit mode after Done.
  const openedEmpty = useRef<string | null>(null);

  useEffect(() => void recordView({ kind: 'component', id }), [id]);
  // Opened "to make" an amount (from a dish, a sheet item or a recipe that uses it): scale to it.
  useEffect(() => {
    const amount = Number(query.make);
    if (query.make && Number.isFinite(amount) && amount > 0 && query.unit) {
      void setScaleChoice(id, { by: 'yield', amount, unit: query.unit });
    }
  }, [id, query.make, query.unit]);
  const empty = details ? details.lines.length === 0 && details.steps.length === 0 : false;
  useEffect(() => {
    if (!preview && details && empty && !editing && openedEmpty.current !== id) {
      openedEmpty.current = id;
      start();
    }
    if (details && !empty) openedEmpty.current = id;
  }, [id, Boolean(details), empty]);

  if (!details) return <ScreenHeader title="" back={back} />;
  const { component, variation, lines, steps, dishes, usedInComponents } = details;

  async function remove() {
    try {
      const snapshot = await deleteComponent(id);
      route(paths.library);
      showMessage(`Deleted “${component.name}”.`, () => restoreSnapshot(snapshot));
    } catch (e) {
      showMessage(errorText(e, 'Couldn’t delete it.'));
    }
  }

  const typeName = types?.find((t) => t.id === component.typeId)?.name;
  const meta = [
    typeName,
    dishes.length ? `in ${dishes.slice(0, 2).map((d) => d.name).join(', ')}${dishes.length > 2 ? ` and ${dishes.length - 2} more` : ''}` : null,
    tags?.length ? `tags: ${tags.join(', ')}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  if (editing) {
    const editor = (
      <section class="flow mode-swap" key={`${id}-edit`}>
        <ScreenHeader title={component.name} back={back} action={{ label: 'Done', onClick: done }} />
        {empty && <p class="field__hint">Nothing written yet: add the ingredients and method.</p>}
        <NameField value={component.name} onSave={(name) => updateComponent(id, { name })} />
        {variation && <VariationLine variation={variation} editable />}
        {variation && (
          <div>
            <Switch checked={variation.workplace} onChange={(workplace) => trackSave(setVariationWorkplace(variation.id, workplace))}>
              Workplace material: this kitchen’s, not my own
            </Switch>
            <UnconfirmedHint variationId={variation.id} workplace={variation.workplace} />
          </div>
        )}
        {variation && kitchenId && <VariationChips componentId={id} kitchenId={kitchenId} shown={variation} />}
        {variation?.source === 'idea' && <IdeaFields key={variation.id} variation={variation} />}
        {variation && <YieldField key={variation.id} variation={variation} />}
        {variation && <LinesEditor key={`lines-${variation.id}`} variationId={variation.id} componentId={id} lines={lines} />}
        {/* Its own lines are typed just above, so no "what goes in it?" box for itself. */}
        {variation && kitchenId && <ComponentAllergens componentId={id} kitchenId={kitchenId} variationId={variation.id} skipQuick={id} />}
        {variation && <MethodEditor key={`steps-${variation.id}`} variation={variation} steps={steps} componentName={component.name} />}
        <ChipChoice
          label="Type"
          choices={(types ?? []).filter((t) => !t.hidden || t.id === component.typeId).map((t) => ({ value: t.id, label: t.name }))}
          value={component.typeId}
          onChange={(typeId) => trackSave(updateComponent(id, { typeId }))}
          allowNone
        />
        <TagEditor tagIds={component.tagIds} onChange={(tagIds) => updateComponent(id, { tagIds })} suggested={tagHints ?? []} />
        <AliasesField aliases={component.aliases} onSave={(aliases) => updateComponent(id, { aliases })} />
        <CollectionToggles member={{ kind: 'component', id }} />
        <button class="button" type="button" data-variant="danger" onClick={remove}>
          Delete component
        </button>
      </section>
    );
    // On a wide screen, what it will read like sits beside the editor.
    return wide ? (
      <Split side={<ComponentPage id={id} preview />} sideLabel="How it reads">
        {editor}
      </Split>
    ) : (
      editor
    );
  }

  return (
    <section class="flow mode-swap" key={id}>
      <ScreenHeader title={component.name} back={back} action={preview ? undefined : { label: 'Edit', onClick: start }} meta={meta || undefined} />
      {variation && <VariationLine variation={variation} steps={steps} onEdit={start} />}
      {variation && kitchenId && <VariationChips componentId={id} kitchenId={kitchenId} shown={variation} hideWhenSingle />}
      {empty ? (
        <p class="field__hint">
          Nothing written yet.{' '}
          <button class="link-button" type="button" onClick={start}>
            Add the ingredients and method
          </button>
        </p>
      ) : (
        <>
          {kitchenId && choice !== undefined && <ScaleControl componentId={id} kitchenId={kitchenId} choice={choice} variationId={variation?.id ?? null} />}
          {kitchenId && choice !== undefined && <IngredientRows componentId={id} kitchenId={kitchenId} choice={choice} variationId={variation?.id ?? null} />}
        </>
      )}
      {/* Allergens on the page itself, never folded away: what a guest asks about. */}
      {variation && kitchenId && <ComponentAllergens componentId={id} kitchenId={kitchenId} variationId={variation.id} />}
      {!empty && variation && <MethodSteps variation={variation} steps={steps} onEdit={start} />}
      {/* Past lessons are there the next time you make it (J2). */}
      <JournalFor about={{ kind: 'component', id }} />

      {/* Everything else about the recipe, folded away (DECISIONS 54): the page opens on what you cook from. */}
      <MoreAbout storageKey="more.component" title="More about this recipe">
        <MadeButton componentId={id} label="Made a batch: label it" />
        <WriteAbout about={{ kind: 'component', id }} />
        <UsedIn
          groups={[
            { label: 'In dishes', items: dishes.map((d) => ({ href: paths.dish(d.id), name: d.name })) },
            { label: 'Used in components', items: usedInComponents.map((c) => ({ href: paths.component(c.id), name: c.name })) },
            { label: 'On menus', items: (menus ?? []).map((m) => ({ href: paths.menu(m.id), name: m.status === 'on-now' ? m.name : `${m.name} (${m.status === 'past' ? 'past' : 'coming up'})` })) },
          ]}
          empty="Not on any dish yet."
        />

        <section class="flow" aria-labelledby="component-notes">
          <h2 class="section-label" id="component-notes">Notes and attempts</h2>
          {variation && kitchenId && <AttemptLog componentId={id} variationId={variation.id} kitchenId={kitchenId} />}
          {notes?.map((note) => (
            <div key={note.id} class="card">
              <div class="card__body">
                <p class="field__hint">{new Date(note.createdAt).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</p>
                <NoteEditor note={note} />
              </div>
            </div>
          ))}
        </section>

        {variation && kitchenId && <VariationActions componentId={id} kitchenId={kitchenId} shown={variation} />}
      </MoreAbout>
    </section>
  );
}

/**
 * "House recipe · Dumbleton Hall · Draft: step 3: no time": whose version
 * this is (V4) and, for a draft, the first thing missing. In the reading view
 * the missing item opens edit mode; in edit mode the line opens "Where's
 * this recipe from?": a kitchen's house recipe (including kitchens you've
 * left), your own, a book or another chef, or an idea.
 */
function VariationLine({ variation, editable = false, steps = [], onEdit }: { variation: Variation; editable?: boolean; steps?: Step[]; onEdit?: () => void }) {
  const kitchen = useLiveQuery(async () => (variation.kitchenId ? getKitchen(variation.kitchenId) : undefined), [variation.kitchenId]);
  const [open, setOpen] = useState(false);
  const source = { house: 'House recipe', mine: 'Your own', book: 'From', idea: 'An idea' }[variation.source];
  const where = variation.source === 'house' ? kitchen?.name : variation.source === 'book' ? (variation.sourceDetail ?? 'a book or chef') : variation.sourceDetail;
  const label = [variation.source === 'book' ? `${source} ${where}` : source, variation.source === 'book' ? null : where, variation.workplace ? 'Workplace' : null, variation.status === 'draft' ? 'Draft' : 'Ready']
    .filter(Boolean)
    .join(' · ');
  if (!editable) {
    const first = variation.status === 'draft' ? whatsMissing(steps.map((s) => ({ ...s, parts: s.parts.map((p) => ({ ...p, equipment: p.equipmentTypeId })) })))[0] : undefined;
    return (
      <p class="variation-line">
        {label}
        {first && (
          <>
            {': '}
            <button class="link-button" type="button" onClick={onEdit}>
              {first.text.charAt(0).toLowerCase() + first.text.slice(1)}
            </button>
          </>
        )}
      </p>
    );
  }
  return (
    <>
      <button class="variation-line" type="button" onClick={() => setOpen(true)} aria-label="Where this recipe is from">
        {label}
        <Icon name="chevron-right" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Where’s this recipe from?">
        {open && <OriginEditor variation={variation} onDone={() => setOpen(false)} />}
      </Sheet>
    </>
  );
}

function OriginEditor({ variation, onDone }: { variation: Variation; onDone: () => void }) {
  const kitchens = useLiveQuery(() => listKitchens());
  const [source, setSource] = useState<Variation['source']>(variation.source);
  const [detail, setDetail] = useState(variation.sourceDetail ?? '');
  const [newKitchen, setNewKitchen] = useState('');
  const [error, setError] = useState('');
  const real = (kitchens ?? []).filter((k) => !k.builtIn);

  const save = (origin: VariationOrigin) => trackSave(setVariationOrigin(variation.id, origin));

  async function addKitchen(event: Event) {
    event.preventDefault();
    try {
      const id = await createKitchen(newKitchen);
      await setKitchenArchived(id, true);
      await save({ source: 'house', kitchenId: id });
      showMessage(`${newKitchen.trim()} added to your kitchens as one you’ve left. Its recipes stay in your book.`);
      setNewKitchen('');
      onDone();
    } catch (e) {
      setError(errorText(e, 'Couldn’t add it.'));
    }
  }

  return (
    <>
      <ChipChoice
        label="It’s…"
        choices={[
          { value: 'house', label: 'A kitchen’s house recipe' },
          { value: 'mine', label: 'My own' },
          { value: 'book', label: 'From a book or another chef' },
          { value: 'idea', label: 'An idea' },
        ]}
        value={source}
        onChange={(next) => {
          if (!next) return;
          setSource(next);
          if (next === 'mine' || next === 'idea') void save({ source: next, sourceDetail: detail.trim() || null });
        }}
      />

      {source === 'house' && (
        <>
          <ChipChoice
            label="Which kitchen?"
            choices={real.map((k) => ({ value: k.id, label: k.archived ? `${k.name} (left)` : k.name }))}
            value={variation.source === 'house' ? variation.kitchenId : null}
            onChange={async (kitchenId) => {
              if (!kitchenId) return;
              await save({ source: 'house', kitchenId });
              onDone();
            }}
          />
          <form class="input-group" onSubmit={addKitchen}>
            <input
              class="input"
              aria-label="Another kitchen"
              placeholder="A kitchen you’ve worked in"
              autocomplete="off"
              value={newKitchen}
              onInput={(e) => setNewKitchen(e.currentTarget.value)}
            />
            <button class="button" type="submit" disabled={!newKitchen.trim()}>
              Add
            </button>
          </form>
          {error && <p class="field__error">{error}</p>}
        </>
      )}

      {source !== 'house' && (
        <div class="field">
          <label class="label" for="origin-detail">
            {source === 'book' ? 'Which book or chef?' : 'Note (optional)'}
          </label>
          <input
            class="input"
            id="origin-detail"
            autocomplete="off"
            placeholder={source === 'book' ? 'Leiths, Chef Tom…' : ''}
            value={detail}
            onInput={(e) => setDetail(e.currentTarget.value)}
            onBlur={() => save(source === 'book' ? { source: 'book', sourceDetail: detail.trim() || null } : { source, sourceDetail: detail.trim() || null })}
          />
        </div>
      )}
      <Hint name="origin">A house recipe uses that kitchen’s equipment and shows first when you’re there.</Hint>
      <button class="button" type="button" data-variant="primary" onClick={onDone}>
        Done
      </button>
    </>
  );
}

/** Base yield: how much the recipe as written makes. Scaling (Phase 5) works from it. */
function YieldField({ variation }: { variation: Variation }) {
  const [amount, setAmount] = useState(variation.baseYield ? String(variation.baseYield.amount) : '');
  const [unit, setUnit] = useState<Unit>((variation.baseYield?.unit as Unit | undefined) ?? 'l');
  const save = (nextAmount: string, nextUnit: Unit) => {
    const number = Number(nextAmount.replace(',', '.'));
    const value = nextAmount.trim() && Number.isFinite(number) ? { amount: number, unit: nextUnit } : null;
    void trackSave(setBaseYield(variation.id, value));
  };
  return (
    <div class="flow" style={{ '--flow-space': 'var(--space-2xs)' }}>
      <div class="field">
        <label class="label" for="yield">
          Makes
        </label>
        <input
          class="input"
          id="yield"
          inputMode="decimal"
          value={amount}
          placeholder="e.g. 3"
          onInput={(e) => setAmount(e.currentTarget.value)}
          onBlur={() => save(amount, unit)}
        />
      </div>
      <ChipChoice
        label="Yield unit"
        choices={UNIT_CHOICES.map((u) => ({ value: u, label: u === 'portion' ? 'portions' : u }))}
        value={unit}
        onChange={(u) => {
          if (!u) return;
          setUnit(u);
          if (amount.trim()) save(amount, u);
        }}
      />
    </div>
  );
}

// ─── Dish ─────────────────────────────────────────────────────────────────

/**
 * A dish's page (UX → Dish): /library/dish/:id
 *
 * Read by default (FEEL_PASS 2): the plating, its components (each opening
 * its recipe, scaled to the dish's covers when set), allergens, and one
 * action: add it to today's sheet. Edit (top right) for everything else.
 */
export function DishPage({ id = '', preview = false }: { id?: string; preview?: boolean }) {
  const details = useLiveQuery(() => getDishDetails(id), [id]);
  const place = useLiveQuery(() => getPlace());
  const dishTagHints = useLiveQuery(() => tagSuggestions({ kind: 'dish', id }), [id]);
  const kitchens = useLiveQuery(() => listKitchens());
  const [picking, setPicking] = useState(false);
  const photoInput = useRef<HTMLInputElement>(null);
  const { route } = useLocation();
  const mode = useEditMode();
  // The preview beside the editor on a wide screen (Phase 14) is always the reading view.
  const editing = mode.editing && !preview;
  const { start, done } = mode;
  const wide = useWide();
  const back = useBackLink(BACK);

  useEffect(() => void recordView({ kind: 'dish', id }), [id]);

  if (!details) return <ScreenHeader title="" back={back} />;
  const { dish, lines } = details;

  async function onPhoto(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) await trackSave(setDishPhoto(id, await shrinkPhoto(file)));
  }

  async function remove() {
    const snapshot = await deleteDish(id);
    route(paths.library);
    showMessage(`Deleted “${dish.name}”.`, () => restoreSnapshot(snapshot));
  }

  if (editing) {
    const editor = (
      <section class="flow mode-swap" key={`${id}-edit`}>
        <ScreenHeader title={dish.name} back={back} action={{ label: 'Done', onClick: done }} />
        <NameField value={dish.name} onSave={(name) => updateDish(id, { name })} />
        <DishOriginLine dishId={id} kitchenId={dish.kitchenId} />
        <div>
          <Switch checked={dish.workplace} onChange={(workplace) => trackSave(updateDish(id, { workplace }))}>
            Workplace material: this kitchen’s, not my own
          </Switch>
        </div>
        <TextAreaField
          id="dish-description"
          label="Description"
          value={dish.description}
          placeholder="As it reads on the menu"
          onSave={(description) => updateDish(id, { description })}
        />
        {place && <DishLinesEditor dishId={id} dishName={dish.name} kitchenId={dish.kitchenId ?? place.kitchenId} lines={lines} onAdd={() => setPicking(true)} />}
        {lines.length > 0 && place && <PortionsPanel dishId={id} kitchenId={place.kitchenId} />}

        <section class="flow" aria-labelledby="plating">
          <h2 class="section-label" id="plating">Plating</h2>
          {dish.platingPhotoId && <MediaView id={dish.platingPhotoId} />}
          {dish.platingPhotoId && (
            <MediaWhose mediaId={dish.platingPhotoId} restrictedBy={dish.workplace ? 'The dish is workplace material, so its photo stays restricted with it.' : undefined} />
          )}
          <div class="cluster">
            <button class="button" type="button" onClick={() => photoInput.current?.click()}>
              <Icon name="camera" /> {dish.platingPhotoId ? 'Replace photo' : 'Add a plating photo'}
            </button>
            {dish.platingPhotoId && (
              <button class="button" type="button" data-variant="ghost" onClick={() => trackSave(setDishPhoto(id, null))}>
                Remove photo
              </button>
            )}
          </div>
          <input ref={photoInput} class="visually-hidden" type="file" accept="image/*" tabIndex={-1} aria-hidden="true" onChange={onPhoto} />
          <TextAreaField
            id="plating-spec"
            label="Plating spec"
            value={dish.platingSpec}
            placeholder="Gel swoosh left, three quenelles, cress on top"
            onSave={(platingSpec) => updateDish(id, { platingSpec })}
          />
        </section>

        <TagEditor tagIds={dish.tagIds} onChange={(tagIds) => updateDish(id, { tagIds })} suggested={dishTagHints ?? []} />
        <CollectionToggles member={{ kind: 'dish', id }} />
        <button class="button" type="button" data-variant="danger" onClick={remove}>
          Delete dish
        </button>

        {place && <AddToDishSheet open={picking} onClose={() => setPicking(false)} dishId={id} dishName={dish.name} kitchenId={place.kitchenId} lines={lines} />}
      </section>
    );
    // On a wide screen, what it will read like sits beside the editor.
    return wide ? (
      <Split side={<DishPage id={id} preview />} sideLabel="How it reads">
        {editor}
      </Split>
    ) : (
      editor
    );
  }

  const kitchenName = (kitchens ?? []).find((k) => k.id === dish.kitchenId)?.name ?? 'Your own';
  const workplaceMark = dish.workplace ? 'Workplace' : null;
  return (
    <section class="flow mode-swap" key={id}>
      <ScreenHeader title={dish.name} back={back} action={preview ? undefined : { label: 'Edit', onClick: start }} meta={[kitchenName, workplaceMark, dish.description || null].filter(Boolean).join(' · ')} />
      {dish.platingPhotoId && <MediaView id={dish.platingPhotoId} />}
      {dish.platingSpec && <p class="dish-spec">{dish.platingSpec}</p>}

      {lines.length === 0 ? (
        <p class="field__hint">
          Nothing on it yet.{' '}
          <button class="link-button" type="button" onClick={start}>
            Add the purée, the sauce, the watercress
          </button>
        </p>
      ) : (
        place && <DishLineRows dishId={id} kitchenId={place.kitchenId} lines={lines} />
      )}

      {lines.length > 0 && place && <DishAtWork dishId={id} kitchenId={place.kitchenId} />}
      {place && <DishMenus dishId={id} dishName={dish.name} kitchenId={dish.kitchenId ?? place.kitchenId} />}
      <JournalFor about={{ kind: 'dish', id }} writeLink={false} />
      {!preview && <WriteAbout about={{ kind: 'dish', id }} />}
    </section>
  );
}

/**
 * Which menus a dish is on, as links, and "Add to a menu": pick one of this
 * kitchen's menus (on now or coming up), then its course. 3 taps, with Undo.
 * Price and who makes what are set on the menu (its edit mode).
 */
function DishMenus({ dishId, dishName, kitchenId }: { dishId: string; dishName: string; kitchenId: string }) {
  const onMenus = useLiveQuery(() => menusForDish(dishId), [dishId]);
  const menus = useLiveQuery(async () => (await listMenus(kitchenId)).filter((m) => m.status !== 'past'), [kitchenId]);
  const [open, setOpen] = useState(false);
  const [menuId, setMenuId] = useState<string | null>(null);
  const chosen = menus?.find((m) => m.id === menuId);
  // The kitchen's course list is shared by all its menus: offer the ones this menu uses first.
  const courses = useLiveQuery(async () => {
    if (!chosen) return { used: [], others: [] };
    const all = (await getListItems({ kind: 'values', list: 'courses', kitchenId: chosen.kitchenId })).filter((c) => !c.hidden);
    const usedIds = new Set((await getMenuView(chosen.id, []))?.courses.map((c) => c.courseId));
    const used = all.filter((c) => usedIds.has(c.id));
    return used.length ? { used, others: all.filter((c) => !usedIds.has(c.id)) } : { used: all, others: [] };
  }, [chosen?.id]);
  const [moreCourses, setMoreCourses] = useState(false);
  if (!onMenus || !menus) return null;
  const already = new Set(onMenus.map(({ menu }) => menu.id));
  const available = menus.filter((m) => !already.has(m.id));

  function close() {
    setOpen(false);
    setMenuId(null);
    setMoreCourses(false);
  }
  async function add(courseId: string | null) {
    if (!chosen) return;
    const placeId = await trackSave(addDishToMenu(chosen.id, dishId, courseId));
    const name = chosen.name;
    const menuHref = paths.menu(chosen.id);
    close();
    showMessage(`Added ${dishName} to ${name}.`, { undo: async () => void (await removeDishFromMenu(placeId)), view: { label: 'View', href: menuHref } });
  }

  return (
    <>
      <p class="field__hint">
        {onMenus.length === 0 ? (
          'Not on a menu yet. '
        ) : (
          <>
            On{' '}
            {onMenus.map(({ menu }, i) => (
              <span key={menu.id}>
                {i > 0 && ', '}
                <a href={paths.menu(menu.id)}>{menuLabel(menu)}</a>
              </span>
            ))}
            .{' '}
          </>
        )}
        <button class="link-button" type="button" onClick={() => setOpen(true)}>
          {onMenus.length === 0 ? 'Add to a menu' : 'Add to another menu'}
        </button>
      </p>
      <Sheet open={open} onClose={close} title={chosen ? `Which course on ${chosen.name}?` : 'Add to a menu'}>
        {open && !chosen && (
          <>
            {available.length === 0 ? (
              <p class="field__hint">{menus.length === 0 ? 'This kitchen has no menus yet.' : 'It’s on every current and coming-up menu.'}</p>
            ) : (
              <ul class="row-list" role="list">
                {available.map((m) => (
                  <li key={m.id}>
                    <button class="list-row" type="button" onClick={() => setMenuId(m.id)}>
                      <span class="list-row__main">
                        <span class="list-row__title">{m.name}</span>
                        <span class="list-row__meta">{m.status === 'on-now' ? 'Current' : 'Coming up'}</span>
                      </span>
                      <Icon name="chevron-right" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <a class="button" href={paths.menusFor(kitchenId)}>
              Menus…
            </a>
          </>
        )}
        {open && chosen && (
          <>
            <ul class="row-list" role="list">
              {[...(courses?.used ?? []), ...(moreCourses ? (courses?.others ?? []) : [])].map((c) => (
                <li key={c.id}>
                  <button class="list-row" type="button" onClick={() => add(c.id)}>
                    <span class="list-row__main">
                      <span class="list-row__title">{c.name}</span>
                    </span>
                  </button>
                </li>
              ))}
              <li>
                <button class="list-row" type="button" onClick={() => add(null)}>
                  <span class="list-row__main">
                    <span class="list-row__title">No course</span>
                  </span>
                </button>
              </li>
            </ul>
            <div class="cluster">
              {!moreCourses && (courses?.others.length ?? 0) > 0 && (
                <button class="button" type="button" data-variant="ghost" onClick={() => setMoreCourses(true)}>
                  Other courses
                </button>
              )}
              <button class="button" type="button" data-variant="ghost" onClick={() => setMenuId(null)}>
                Another menu
              </button>
            </div>
          </>
        )}
      </Sheet>
    </>
  );
}

// ─── Ingredient ───────────────────────────────────────────────────────────

/** An ingredient's page (I1, UX → Ingredient): /library/ingredient/:id */
export function IngredientPage({ id = '' }: { id?: string }) {
  const details = useLiveQuery(() => getIngredientDetails(id), [id]);
  const applied = useLiveQuery(() => techniquesForIngredient(id), [id]);
  const { route } = useLocation();

  useEffect(() => void recordView({ kind: 'ingredient', id }), [id]);

  if (!details) return <ScreenHeader title="" back={BACK} />;
  const { ingredient, components, dishes, onDish } = details;

  async function remove() {
    try {
      const deleted = await deleteIngredient(id);
      route(paths.library);
      if (deleted) showMessage(`Deleted “${deleted.name}”.`, () => restoreSnapshot({ ingredients: [deleted] }));
    } catch (e) {
      showMessage(errorText(e, 'Couldn’t delete it.'));
    }
  }

  return (
    <section class="flow mode-swap" key={id}>
      <ScreenHeader title={ingredient.name} back={BACK} />

      <UsedIn
        groups={[
          { label: 'In dishes', items: dishes.map((d) => ({ href: paths.dish(d.id), name: d.name, meta: onDish.has(d.id) ? 'on the dish' : undefined })) },
          { label: 'In components', items: components.map((c) => ({ href: paths.component(c.id), name: c.name })) },
        ]}
        empty="Nothing in your book uses it yet."
      />

      {applied && applied.length > 0 && (
        <section class="flow" aria-labelledby="applied-title">
          <h2 class="section-label" id="applied-title">Techniques applied</h2>
          <ul class="row-list" role="list">
            {applied.map(({ technique, components, dishes: onDishes }) => (
              <li key={technique.id}>
                <a class="list-row" href={paths.technique(technique.id)}>
                  <span class="list-row__main">
                    <span class="list-row__title">{technique.name}</span>
                    <span class="list-row__meta">{[...components.map((c) => c.name), ...onDishes.map((d) => `${d.name} (on the dish)`)].join(', ')}</span>
                  </span>
                  <Icon name="chevron-right" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <NameField value={ingredient.name} onSave={(name) => updateIngredient(id, { name })} />
      <AliasesField aliases={ingredient.aliases} onSave={(aliases) => updateIngredient(id, { aliases })} />
      <div class="flow" style={{ '--flow-space': 'var(--space-2xs)' }}>
        <p class="label">Kind</p>
        <Segmented
          label="Kind"
          choices={[
            { value: 'basic', label: 'Basic' },
            { value: 'bought-in', label: 'Bought-in' },
          ]}
          value={ingredient.kind}
          onChange={(kind) => trackSave(updateIngredient(id, { kind }))}
        />
      </div>

      {ingredient.kind === 'basic' ? (
        <div class="flow" style={{ '--flow-space': 'var(--space-2xs)' }}>
          <AllergenPicker
            label="Allergens"
            value={ingredient.allergens ?? []}
            onChange={(allergens) => trackSave(updateIngredient(id, { allergens }))}
            noneChosen={ingredient.allergens?.length === 0}
            onNone={() => trackSave(updateIngredient(id, { allergens: [] }))}
          />
          {ingredient.allergens === null && (
            <p class="field__hint">Not recorded yet: anything using it won’t read as complete until you pick its allergens or “None of the 14”.</p>
          )}
          <Hint name="allergen-picker">Every recipe using it gathers these.</Hint>
        </div>
      ) : (
        <ProductsSection key={`products-${ingredient.id}`} ingredientId={ingredient.id} ingredientName={ingredient.name} />
      )}

      <IngredientWeights key={ingredient.id} ingredient={ingredient} />

      <JournalFor about={{ kind: 'ingredient', id: ingredient.id }} writeLink={false} />
      <WriteAbout about={{ kind: 'ingredient', id: ingredient.id }} />

      <button class="button" type="button" data-variant="danger" onClick={remove}>
        Delete ingredient
      </button>
    </section>
  );
}

// ─── Shared ───────────────────────────────────────────────────────────────

/**
 * "More about this recipe": the setup and reference parts of a page, folded
 * away so it opens on what you cook from. Remembers whether it was left
 * open (per kind of page, for this session).
 */
function MoreAbout({ storageKey, title, children }: { storageKey: string; title: string; children: ComponentChildren }) {
  const [open, setOpen] = useState(() => sessionStorage.getItem(storageKey) === 'open');
  return (
    <details
      class="more-about"
      open={open}
      onToggle={(e) => {
        const next = e.currentTarget.open;
        setOpen(next);
        sessionStorage.setItem(storageKey, next ? 'open' : 'closed');
      }}
    >
      <summary class="more-about__summary">{title}</summary>
      {open && <div class="flow more-about__body">{children}</div>}
    </details>
  );
}

/**
 * Where a dish is from (DECISIONS 54): "Dumbleton Hall · on À la carte".
 * Tap it to change the kitchen, or make it your own.
 */
function DishOriginLine({ dishId, kitchenId }: { dishId: string; kitchenId: string | null }) {
  const kitchens = useLiveQuery(() => listKitchens());
  const dishMenus = useLiveQuery(() => menusForDish(dishId), [dishId]);
  const [open, setOpen] = useState(false);
  const real = (kitchens ?? []).filter((k) => !k.builtIn);
  const kitchen = real.find((k) => k.id === kitchenId);
  const onMenus = (dishMenus ?? []).filter(({ menu }) => menu.kitchenId === kitchenId).map(({ menu }) => menuLabel(menu));
  const label = [kitchen ? kitchen.name : 'Your own', onMenus.length ? `on ${onMenus.join(', ')}` : null].filter(Boolean).join(' · ');
  return (
    <>
      <button class="variation-line" type="button" onClick={() => setOpen(true)} aria-label="Where this dish is from">
        {label}
        <Icon name="chevron-right" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Where’s this dish from?">
        {open && (
          <>
            <ChipChoice
              label="Kitchen"
              choices={[...real.map((k) => ({ value: k.id, label: k.archived ? `${k.name} (left)` : k.name })), { value: 'mine', label: 'My own' }]}
              value={kitchenId ?? 'mine'}
              onChange={async (next) => {
                if (!next) return;
                await trackSave(setDishKitchen(dishId, next === 'mine' ? null : next));
                setOpen(false);
              }}
            />
            <Hint name="dish-origin">Shown under the name, so the name can stay as the menu writes it.</Hint>
            <button class="button" type="button" data-variant="primary" onClick={() => setOpen(false)}>
              Done
            </button>
          </>
        )}
      </Sheet>
    </>
  );
}

/** "Used in" lists, built automatically (UX → Editing rule 8: shown, never asked for). */
function UsedIn({ groups, empty }: { groups: { label: string; items: { href: string; name: string; meta?: string }[] }[]; empty: string }) {
  const any = groups.some((g) => g.items.length > 0);
  return (
    <section class="flow" aria-label="Used in">
      {!any && <p class="field__hint">{empty}</p>}
      {groups
        .filter((g) => g.items.length > 0)
        .map((group) => (
          <div key={group.label} class="flow" style={{ '--flow-space': 'var(--space-2xs)' }}>
            <h2 class="section-label">{group.label}</h2>
            <ul class="row-list" role="list">
              {group.items.map((item) => (
                <li key={item.href}>
                  <a class="list-row" href={item.href}>
                    <span class="list-row__main">
                      <span class="list-row__title">{item.name}</span>
                      {item.meta && <span class="list-row__meta">{item.meta}</span>}
                    </span>
                    <Icon name="chevron-right" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
    </section>
  );
}

/**
 * A dish at work (MS2): its allergens gathered from every component, and
 * one tap to put its components on today's sheet (with amounts, when a
 * number of covers is set above).
 */
function DishAtWork({ dishId, kitchenId }: { dishId: string; kitchenId: string }) {
  const allergens = useLiveQuery(() => dishAllergens(dishId, kitchenId), [dishId, kitchenId]);
  const portions = useLiveQuery(() => getDishPortions(dishId), [dishId]);

  async function addToSheet() {
    const { added } = await trackSave(addDishToSheet(dishId, portions ?? null));
    showMessage(`Put ${added} ${added === 1 ? 'item' : 'items'} on today’s sheet${portions ? ` for ${portions}` : ''}.`, { view: { label: 'View', href: paths.today } });
  }

  return (
    <section class="flow">
      {allergens && <AllergenSummaryView allergens={allergens} kitchenId={kitchenId} />}
      <button class="button" type="button" data-variant="primary" onClick={addToSheet}>
        Add to today’s sheet{portions ? ` for ${portions}` : ''}
      </button>
    </section>
  );
}

/** A component's allergens, through every component it uses (FS1), for the variation shown. */
function ComponentAllergens({ componentId, kitchenId, variationId, skipQuick }: { componentId: string; kitchenId: string; variationId: string; skipQuick?: string }) {
  const allergens = useLiveQuery(() => componentAllergens(componentId, kitchenId, variationId), [componentId, kitchenId, variationId]);
  return allergens ? <AllergenSummaryView allergens={allergens} kitchenId={kitchenId} skipQuick={skipQuick} /> : null;
}

/**
 * A recipe made from a capture whose owner isn't known is treated as
 * workplace, not confirmed as the kitchen's (DECISION 76). Flipping the
 * switch either way is the chef's choice and clears this.
 */
function UnconfirmedHint({ variationId, workplace }: { variationId: string; workplace: boolean }) {
  const unconfirmed = useLiveQuery(() => isUnconfirmedWorkplace(variationId), [variationId]);
  if (!unconfirmed || !workplace) return null;
  return <p class="field__hint">Treated as workplace because the note it came from isn’t marked yet. Choose either way to confirm.</p>;
}

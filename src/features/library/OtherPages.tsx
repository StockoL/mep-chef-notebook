/** A dish and an ingredient, read (S1). No costs on reading pages (DECISION 54). */

import { notebook } from '../../app/notebook';
import { dishView, ingredientView } from '../../data/library';
import { allergenLabel } from '../../domain/allergens/allergens';
import { displayQuantity } from '../../domain/quantity/format';
import { useLiveQuery } from '../../ui/hooks/useLiveQuery';
import { Notice } from '../../ui/primitives/Page';
import { AllergenSummary } from './AllergenSummary';
import { RESTRICTION_TEXT } from './words';

const qty = (q: Parameters<typeof displayQuantity>[0]['quantity'] | null) =>
  q ? displayQuantity({ name: '', state: null, basis: null, quantity: q, reference: null, uncertainties: [] }) : '—';

export function DishPage({ id, kitchenId, kitchenName }: { id: string; kitchenId: string | null; kitchenName: string | null }) {
  const view = useLiveQuery(() => dishView(notebook, id, kitchenId), [id, kitchenId]);
  if (view === undefined) return <p>Opening…</p>;
  if (view === null) return <Notice tone="warning">This dish isn’t in the notebook.</Notice>;
  return (
    <article class="flow record" aria-labelledby="record-name">
      <header class="record__header">
        <p class="record__kind">Dish{view.kitchenName ? ` · ${view.kitchenName}` : ''} · {RESTRICTION_TEXT[view.dish.restriction]}</p>
        <h2 id="record-name" class="record__name">
          {view.dish.name}
        </h2>
        {view.dish.description && <p>{view.dish.description}</p>}
      </header>
      <section class="flow" aria-labelledby="dish-lines">
        <h3 id="dish-lines" class="section-label">
          Per portion
        </h3>
        {view.lines.length === 0 ? (
          <p>Nothing recorded on this dish yet.</p>
        ) : (
          <ul class="recipe-lines" role="list">
            {view.lines.map((l) => (
              <li key={l.id} class="recipe-line">
                <span class="recipe-line__quantity">{qty(l.quantityPerPortion)}</span>
                <span class="recipe-line__what">
                  <a href={l.target.kind === 'ingredient' ? `/library/ingredient/${l.target.ingredientId}` : `/library/preparation/${l.target.preparationId}`}>{l.name}</a>
                  {l.state && <span class="recipe-line__state">, {l.state}</span>}
                  {l.inPrep !== null && <span class="recipe-line__note">{l.inPrep ? 'prepped ahead' : 'added to order'}</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      {view.dish.platingSpec && (
        <section class="flow" aria-labelledby="plating">
          <h3 id="plating" class="section-label">
            Plating
          </h3>
          <p>{view.dish.platingSpec}</p>
        </section>
      )}
      <section class="flow" aria-labelledby="allergens">
        <h3 id="allergens" class="section-label">
          Allergens{kitchenName ? ` in ${kitchenName}` : ''}
        </h3>
        <AllergenSummary allergens={view.allergens} />
      </section>
    </article>
  );
}

export function IngredientPage({ id }: { id: string }) {
  const view = useLiveQuery(() => ingredientView(notebook, id), [id]);
  if (view === undefined) return <p>Opening…</p>;
  if (view === null) return <Notice tone="warning">This ingredient isn’t in the notebook.</Notice>;
  const i = view.ingredient;
  return (
    <article class="flow record" aria-labelledby="record-name">
      <header class="record__header">
        <p class="record__kind">Ingredient · {i.kind === 'bought-in' ? 'bought in' : 'basic'}</p>
        <h2 id="record-name" class="record__name">
          {i.name}
        </h2>
        {i.aliases.length > 0 && <p class="text-muted">Also called {i.aliases.join(', ')}</p>}
      </header>
      <section class="flow" aria-labelledby="allergens">
        <h3 id="allergens" class="section-label">
          Allergens
        </h3>
        {i.kind === 'bought-in' ? (
          <p>Bought in: its allergens come from the product used (below).</p>
        ) : i.allergens === null ? (
          <Notice tone="warning">Not recorded yet. Anything using it can’t be called complete.</Notice>
        ) : i.allergens.length === 0 ? (
          <p>None of the 14.</p>
        ) : (
          <p>{i.allergens.map(allergenLabel).join(', ')}</p>
        )}
      </section>
      {(i.density !== null || Object.keys(i.unitWeights).length > 0 || i.yieldLossPercent !== null) && (
        <section class="flow" aria-labelledby="weights">
          <h3 id="weights" class="section-label">
            Weights
          </h3>
          <ul role="list">
            {i.density !== null && <li>Density: {i.density} g per ml</li>}
            {Object.entries(i.unitWeights).map(([unit, grams]) => (
              <li key={unit}>
                One {unit}: {grams} g
              </li>
            ))}
            {i.yieldLossPercent !== null && <li>Lost in preparation: {i.yieldLossPercent}%</li>}
          </ul>
        </section>
      )}
      {view.products.length > 0 && (
        <section class="flow" aria-labelledby="products">
          <h3 id="products" class="section-label">
            Products
          </h3>
          <ul class="flow" role="list">
            {view.products.map((p) => (
              <li key={p.id}>
                <strong>{p.brand || 'Unbranded'}</strong>
                {p.kitchenName ? ` · ${p.kitchenName}` : ''}
                {p.pack ? ` · ${p.pack.amount}${['g', 'kg', 'ml', 'l'].includes(p.pack.unit) ? '' : ' '}${p.pack.unit}` : ''}
                <br />
                <span class="text-muted">
                  {p.contains.length ? `Contains ${p.contains.map(allergenLabel).join(', ')}` : 'Contains none of the 14'}
                  {p.mayContain.length ? `; may contain ${p.mayContain.map(allergenLabel).join(', ')}` : ''}
                  {p.checkedOn ? '; label checked' : '; label not checked'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {view.usedIn.length > 0 && (
        <section class="flow" aria-labelledby="used-in">
          <h3 id="used-in" class="section-label">
            Used in
          </h3>
          <ul class="link-list" role="list">
            {view.usedIn.map((u) => (
              <li key={`${u.kind}-${u.id}`}>
                <a href={u.kind === 'dish' ? `/library/dish/${u.id}` : `/library/preparation/${u.preparationId}`}>{u.name}</a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}

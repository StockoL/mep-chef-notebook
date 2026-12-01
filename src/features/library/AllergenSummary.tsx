/**
 * Allergens in words (DECISIONS 52, 70): what it contains and may contain,
 * where each comes from, and, when it's not complete, exactly why. Never
 * "contains nothing" while anything is unknown.
 */

import type { RecipeAllergens } from '../../domain/allergens/recipeAllergens';

export function AllergenSummary({ allergens }: { allergens: RecipeAllergens }) {
  if (allergens.empty && allergens.unrecorded.length === 0) return <p>Nothing recorded yet, so its allergens aren’t known.</p>;
  return (
    <div class="flow">
      {allergens.contains.length > 0 ? (
        <ul class="allergen-list" role="list" aria-label="Contains">
          {allergens.contains.map((a) => (
            <li key={a.allergen}>
              <strong>{a.label}</strong>
              {a.subTypes.length ? ` (${a.subTypes.join(', ')})` : ''} <span class="text-muted">from {a.from.join(', ')}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p>{allergens.complete ? 'None of the 14.' : 'None found in what’s recorded.'}</p>
      )}
      {allergens.mayContain.length > 0 && (
        <p>
          May contain: {allergens.mayContain.map((a) => a.label).join(', ')}.
        </p>
      )}
      {!allergens.complete && (
        <div class="alert" data-variant="warning" role="status">
          <p>
            <strong>Not complete.</strong> Check before telling a guest.
          </p>
          <ul role="list">
            {allergens.notRecorded.length > 0 && <li>Allergens not recorded: {allergens.notRecorded.join(', ')}.</li>}
            {allergens.unconfirmed.length > 0 && <li>Product not confirmed: {allergens.unconfirmed.join(', ')}.</li>}
            {allergens.unrecorded.length > 0 && <li>Not known: {allergens.unrecorded.join(', ')}.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}

# Phase 13: Direct ingredients in dishes

Phase specification, 30 Nov 2026. Starts after the feel pass. Implements DECISIONS 61 and story R8; Louis's answers to the open questions are recorded as DECISIONS 66–68 and built into this spec. Everything else in SPEC, DECISIONS and CLAUDE.md stands.

## Why

A dish can only point at components today (`DishComponent.componentId`). So a dish that finishes with watercress, Maldon salt or a spoon of crème fraîche needs a component for each, and the Dumbleton seed turned every word on the menu into one: 129 untyped drafts, including "Apple", "Basil" and "Olive oil". Those empty components clutter the Library, read as "0/5 ready" on menus, and carry no method.

After this phase, a dish is made of components and ingredients used directly, in the order the chef writes them. A one-ingredient component stays a component when it's a real preparation ("pickled shallot", "preserved lemon", "brown butter"). Nothing is converted without the chef choosing it.

## Scope

In:
- data shape and migration (schema v10)
- dish page and editor
- scaling
- costing and GP
- allergens
- ingredient usage
- also used elsewhere
- section assignments, section lists, counts and draft orders
- adding a dish to today's sheet
- export/import
- a review tool for artificial components
- the seed

Out:
- merging duplicate ingredients (Phase 14)
- desktop layouts (Phase 14)
- the journal (Phase 15)
- any change to how components, lines or variations work

## 1. Data shape (agreed: DECISION 66)

A dish is one ordered composition of elements: prepared components and ingredients used directly. It follows the pattern of a component's `Line`, which already points at either an ingredient or a component. For example, roast chicken:

| Element | Kind | Per portion | Prep note | In prep |
| --- | --- | --- | --- | --- |
| Roast chicken | component | 180 g | | |
| Potato purée | component | 120 g | | |
| Chicken jus | component | 40 ml | | |
| Watercress | ingredient | 10 g | picked and washed | yes |
| Lemon | ingredient | ¼ each | cut into wedges | yes |
| Maldon salt | ingredient | 1 pinch | to finish | no |

### The rows

```ts
// Table name stays `dishComponents` (storage and export stay stable). In code it's a dish line.
export interface DishLine extends Row {
  dishId: Id;
  componentId: Id | null;     // exactly one of componentId / ingredientId is set
  ingredientId: Id | null;    // new in v10
  productId: Id | null;       // new: a bought-in ingredient's product for this dish; must be a product of that ingredient
  quantityPerPortion: Quantity | null;
  prepNote: string;           // new: "picked and washed", "to finish"; '' when none
  inPrep: boolean | null;     // new: ingredient lines only. true = goes on the sheet as a to-do; false = never; null = not decided yet
  order: number;              // one order across both kinds
}

export interface MenuSectionAssignment extends Row {
  menuDishId: Id;
  dishLineId: Id | null;      // new in v10: the dish line this assignment is for
  componentId: Id | null;     // kept: set for component lines, as now
  ingredientId: Id | null;    // new: set for ingredient lines
  sectionId: Id;
}
```

### Rules the data layer enforces

Each is checked in `src/data/` on every write, and on import (a breaking row refuses the import with a message saying which):

1. A dish line references exactly one ingredient or one component, never both or neither.
2. A dish line's `productId`, when set, belongs to its ingredient (`product.ingredientId === line.ingredientId`). Changing a line's ingredient clears its product. A component line has no product.
3. `inPrep` is null on component lines.
4. Assignments never point at something that no longer exists:
   - removing a dish line removes its assignments on every menu
   - removing a dish from a menu removes that menu dish's assignments (as now)
   - deleting a component or ingredient is refused while a dish line uses it (as `deleteIngredient` already does for recipe lines)
   - an assignment's `componentId` / `ingredientId` always matches its dish line's
5. The same ingredient may appear on more than one line of a dish ("lemon, zest" and "lemon, wedges"). That's why assignments point at the dish line, not only at the ingredient.

### In code

- Rename the type `DishComponent` to `DishLine`, and functions that mean "a dish's elements" accordingly (`addComponentToDish` → `addDishLine`, `menuComponentsForSection` → `menuItemsForSection`). Keep a deprecated `DishComponent` alias only until the phase ends.
- Making `componentId` nullable will surface every place that assumes a component as a type error; that list is the work list.
- A data-layer helper `dishLineTarget(line)` returns `{ kind: 'component', id } | { kind: 'ingredient', id }` and throws on a row breaking rule 1.
- No separate table for dish ingredients, and no table rename (see the alternatives below).

### Alternatives considered

- A separate `dishIngredients` table. Rejected: one order across two tables, and two code paths in every reader.
- Renaming the table to `dishLines`. Cleaner, but Dexie has no rename: it means a copy-and-delete migration on the chef's only copy, plus mapping the old name on import. Not worth the risk for a name; the type name carries the meaning in code.

## 2. Migration (schema v10)

- Additive only. Every existing `dishComponents` row gets `ingredientId: null`, `productId: null`, `prepNote: ''`, `inPrep: null`. Every `menuSectionAssignments` row gets `ingredientId: null` and `dishLineId`: the dish line on that menu dish's dish with the same `componentId` (the first by order if there are several). An assignment with no matching line is left with `dishLineId: null`, reported in the upgrade log, and ignored by readers; it's never deleted by the migration. No row is deleted, reordered or rewritten in any other way.
- Indexes: `ingredientId` on `dishComponents`; `dishLineId` and `ingredientId` on `menuSectionAssignments`.
- The fixes go in `migrations.ts` under version 10, so the database upgrade and import of an older export use the same code.
- Tests (`migrations.test.ts`, `db.test.ts`):
  - a v9 database with dishes, menus and assignments upgrades, and every dish reads, costs and scales exactly as before
  - a v9 export imports into v10 with the same result
  - rows breaking any rule in section 1 are refused on import with a clear message
  - an orphaned assignment (no matching line) survives the upgrade, is logged and is ignored
- Before deploying: Louis exports a backup on his phone. Then run the upgrade test against a copy of that real export (kept out of git) as well as the fixtures.
- Rollback: IndexedDB can't go back a version, and a v9 app refuses a v10 export. So the plan for a problem is to fix forward from the backup, not to roll back. Keep the migration additive so a fix-forward is always possible.
- `SCHEMA_VERSION` becomes 10; `formatVersion` in the export stays 1 (new fields, same layout).

## 3. Dish page and editor

Follows the feel pass's reading/editing split (DECISIONS 55).

Reading view:
- One list in the written order. A component row opens its recipe and shows "draft" if it is one. An ingredient row shows its name, amount per portion and prep note, and opens the ingredient page.
- Scaled amounts follow the portions control, as now.

Edit mode:
- "Add" offers both kinds from one search box: components and ingredients, labelled. Typing a name that matches neither offers "New ingredient" and "New component", in that order. Most new things on a dish are ingredients, and a component starts as a draft recipe.
- The shorthand reader from component lines (`src/core/ingredients/`) works here too: "watercress 5g, to finish" sets amount, unit and prep note.
- For a bought-in ingredient, choose the product as on a component line, from that ingredient's products only; unconfirmed shows "not confirmed".
- An ingredient line with a prep note shows an "In prep" control (section 10).
- Reorder, change amount and remove work the same for both kinds.

Readiness: "0/5 ready" on menus and the Library counts components only. Ingredients have no method, so they're never "not ready". A dish of only direct ingredients (a cheese board, olives) is a complete, valid dish and shows no readiness count.

Missing amounts: a line with no amount per portion shows "amount not set" and is never given one.

## 4. Scaling

- `getDishNeeds` returns both kinds. Ingredient need = amount per portion × portions, rounded by DECISIONS 42 and with rough amounts estimated by DECISIONS 41, as for component lines.
- Units are never combined across kinds of measure without the ingredient's density or unit weights (DECISIONS 41). Otherwise the amount shows as written, with "can't convert" where a total was wanted.
- An ingredient row has no "open scaled": there's no recipe to open.
- A line with no amount scales to "amount not set", never to a guessed figure.
- Tests: mixed dish at 1 and 40 portions; an ingredient with no amount; a count unit with and without unit weights.

## 5. Costing and GP

- `dishCost` adds each direct ingredient: amount per portion × the product's price per unit (the line's product, else the kitchen's chosen or only product, else the first with a price; same rule as DECISIONS 53), with the ingredient's yield loss. Reuse `lineCost` in `src/core/costing/`; no new maths.
- Missing prices or amounts go into `missing` with the ingredient's name, as for components.
- `menuGps`, the Money screen and the weekly report get this through `dishCost`; `money.ts` lists direct ingredients with no price under "prices to add".
- Costs are still never stored (DECISIONS 53) and still not shown on recipe, dish or menu pages (DECISIONS 54).
- An ingredient used both directly and inside one of the dish's components counts twice, once for each use: they're different amounts used in different places.
- Costs are worked out on read, so changing a direct ingredient's product changes the dish's cost at once.
- Tests:
  - a dish's cost before and after migration is identical
  - adding a priced ingredient adds exactly its cost
  - an unpriced or amount-less one appears in `missing` and doesn't count as zero
  - butter used directly and inside the dish's sauce: both amounts are costed
  - changing a direct ingredient's product changes the cost
  - a dish of only bought-in ingredients (a cheese board) costs correctly

## 6. Allergens

Safety-critical; build and test this before the UI.

- `dishAllergens` walks direct ingredients as well as components:
  - a basic ingredient contributes its own allergens
  - a bought-in ingredient contributes its product's contains and may-contain
  - a bought-in ingredient with no confirmed product goes into `toConfirm`, with the same "fix" action as component lines
- Sources read "from watercress (on the dish)", so the chef can tell a direct ingredient from one inside a component.
- A dish with direct ingredients and no components is not empty. A dish with neither is empty and says "not known yet" (the feel pass's item 1).
- The allergen matrix and CSV include direct ingredients through `dishAllergens`.
- Tests:
  - a basic and a bought-in direct ingredient
  - an unconfirmed product (the dish is incomplete)
  - may-contain
  - sub-types
  - a dish whose only allergen comes from a direct ingredient
  - a mixed dish where a component is empty and the ingredient is complete (must be incomplete)
  - changing a direct ingredient's product updates the dish's allergens
  - a dish of only bought-in ingredients
  - an ingredient added "to order" (not in prep) still counts

## 7. Ingredient usage

- `getIngredientDetails` (the ingredient page, I1) lists dishes that use the ingredient directly, marked "on the dish", as well as through components.
- Library search finds dishes by a direct ingredient's name and aliases.
- Techniques for an ingredient (`techniques.ts`) read technique words in dish-line prep notes too ("julienne" on "carrot, julienne").
- `deleteIngredient` counts dish lines and assignments among its uses and refuses while any exist, with the same message.
- Tag suggestions and search snapshots (undo) include the new fields.

## 8. Also used elsewhere

- `alsoUsedElsewhere` matches a component's ingredients against other dishes' direct ingredients as well as their components' ingredients.
- A direct ingredient can be the subject too. Ticking or adding a lot of "watercress" on the sheet notes other dishes that use it directly or in a component.
- The 13 overlaps in the seed stay as test cases; update the expected results once the seed split (section 11) lands, since some overlaps move from components to direct ingredients.

## 9. Section assignments, lists, counts and orders

- "Who makes what" on a menu dish lists every line: each component line and each ingredient line can be assigned to a section, or left unassigned. Assignments are saved against the dish line (`dishLineId`), with `componentId` or `ingredientId` copied from it. Assigning an ingredient means "this section looks after it" (picks the watercress, keeps the Maldon).
- `menuComponentsForSection` (rename to `menuItemsForSection`) returns assigned ingredients alongside components.
- A section's list shows assigned direct ingredients from current menus, alongside standing items (which can already be ingredients). Pars, counts, below-par, stock value and draft orders work for them through `SectionItem.ingredientId`, as standing ingredient items already do.
- Copying or launching a menu copies ingredient assignments too.
- Tests: assign, copy a menu, count, draft order by supplier.

## 10. Adding a dish to today's sheet (agreed: DECISION 67)

Not every prep note is a prep job. "Picked and washed" is mise en place; "to finish", "drizzle over", "freshly ground" and "torn to order" are plating or service. So the chef decides, and Mep only suggests.

- Each ingredient line has `inPrep`: in prep, not in prep, or not decided (null).
- When a prep note is typed and `inPrep` is null, Mep suggests a value:
  - not in prep when the note has a service or plating cue: the step reader's service words ("to order", "à la minute") and plating words ("to finish", "to serve", "drizzle", "over", "freshly ground", "to taste")
  - in prep when the note has a preparation verb from the word list ("picked", "washed", "chopped", "cut", "segmented", "softened", "julienne")
  - otherwise no suggestion

  The suggestion is shown on the line ("In prep? Yes / No") and saved only when the chef taps one. The answer is remembered on that line.
- Adding a dish to today's sheet adds its components as now, and each ingredient line with `inPrep: true` as a plain to-do with its scaled amount: "Watercress, picked and washed: 200 g". Lines with `inPrep` false or null aren't added.
- These to-dos are never planned automatically: they have no confirmed steps (DECISIONS 5). They sit beside the plan, like drafts.
- Combining: when two dishes added to the same sheet need the same ingredient with the same prep (same ingredient and the same prep note, ignoring case, spaces and punctuation), they become one to-do with the amounts added, provided the units can be added (DECISIONS 41). Otherwise they stay as separate items. The to-do says which dishes it's for.
- The "Added n items" message counts both kinds.
- Tests:
  - two dishes needing "watercress, picked" give one combined to-do
  - "watercress, picked" and "watercress, to finish" never combine
  - "basil, torn to order" is suggested not-in-prep and never reaches the sheet unless the chef says so
  - a remembered choice survives export/import

## 11. Artificial components: review, not automatic

### Eligibility, not classification (DECISION 68)

These checks decide only whether a component may be *offered* for conversion. They don't define what a component is. An "Apple" component with one line and no method may be a preparation the chef means to develop; an artificial one may have picked up history from a spelling fix. When in doubt, a component is left alone: a few redundant components are better than lost culinary knowledge.

Any of these makes a component ineligible, and it is never offered:
- it has a method (any step)
- it has a template applied
- it has more than one line, or one line plus a prep note that is a technique ("julienne", "pickled")
- ~~it's used inside another component~~ (allowed since DECISION 69: those recipe lines are converted too)
- it has history beyond creation: versions with edits (renames included), variations, attempts, ideas, batches or labels, timings, partRuns, sheet items, waste entries
- it has a house rule (shelf life) or a section-list par of its own
- its name says it's a preparation: a word in the step reader's verb list or a known preparation word (pickled, cured, confit, roasted, brown, purée, gel, crumb, oil, butter as a made thing, sorbet, ice cream, sauce, dressing, dough). This list is in `src/core/` and testable.

It's offered for conversion only when none of those hold and it is:
- empty (no lines, no method), or
- one line naming an ingredient with the same or nearly the same name ("Basil" → basil) and nothing else.

Since DECISION 69:
- a name that is an ingredient plus a cut ("Chopped parsley", "Parsley chopped", "Shallot dice", "Shallot (thinly sliced)") is offered as that ingredient, with the cut as the prep note ("parsley, chopped"); a cut is knife work or picking, never cooking (`splitCutName`);
- an empty component whose name says it's a preparation is listed apart, under "Sounds made here: check these", with "It's bought in: use as an ingredient" and "Keep as a component".

### The review list

- Library → ••• → "Tidy one-ingredient components" lists candidates with the reason ("no method, one ingredient: basil, on 2 dishes").
- Each row offers "Use basil directly" and "Keep as a component" ("keep" is remembered in settings and hides it from the list).
- "Use basil directly":
  - every dish line pointing at the component becomes an ingredient line with the same amount, order and prep note, and `inPrep: null`, so the chef decides later
  - its section assignments move to the new lines
  - then, by what's left:

| Situation after converting the dish lines | What happens |
| --- | --- |
| Nothing else refers to the component | It's removed from the Library, with undo |
| Something else still refers to it (a section-list item, a recipe line in another component) | It stays, and the row says what still uses it |
| It turns out to have a method, history or records | It isn't offered in the first place |

- Undo uses the existing snapshot mechanism (`snapshot.ts`): one undo restores the component, its lines and its assignments exactly. No new archive or bin. The list suggests exporting a backup before a tidying session.
- One tap per component; there's no "convert all".
- Tests:
  - conversion keeps order, amounts, prep notes and assignments
  - dish cost and allergens are unchanged by converting a component that held only that ingredient
  - undo restores exactly
  - a component with a method, any history or another reference is never offered or never removed
  - a component still referenced elsewhere stays after its dish lines are converted

### The seed

- Louis checks `seed/proposed-split.json` (its "unsure" entries first: cucumber on the mackerel, hazelnut on the burrata, bread and butter).
- Then `seed/dumbleton-hall.json` moves to the split format. Done 30 Nov 2026, as one ordered list per dish so the menu's order is kept: `lines: [{ component, type } | { ingredient }]`; the two new types (Pastry and desserts, Ices and sorbets) are added by `loadSeed`; `proposed-split.json` is removed. `loadSeed` reads it, creating typed components and direct ingredients; the old format is no longer read (the seed is test data, not a chef's notebook).
- Update tests that rely on seed counts and overlaps.
- Louis's own notebook isn't reseeded: anything he loaded from the old seed is tidied through the review list.

## 12. Export and import

- Rows go out exactly as stored, with the new fields; `schemaVersion` 10.
- A v9 export imports through the v10 fixes (section 2).
- The round-trip test adds a dish with a component, a basic direct ingredient with a prep note and `inPrep: true`, a bought-in direct ingredient with a product, the same ingredient on two lines, and section assignments for each line. Everything comes back identical.
- `docs/EXPORT_FORMAT.md`: document dish lines (exactly one of `componentId` / `ingredientId`; `productId` belongs to the ingredient), `prepNote`, `inPrep`, and assignments by `dishLineId`.

## 13. SPEC to reconcile in this phase

Update these passages as the work lands (CLAUDE.md: reconcile superseded passages when working on them):
- Menus and dishes: the dish page bullet ("its components…") and the section-lists bullet.
- Ingredients: the ingredient page lists dishes that use it directly.
- Section admin: "Also used elsewhere" includes direct ingredients.
- Data model: `DishComponent` → `DishLine` with the new fields; `MenuSectionAssignment` with `ingredientId`.

## Acceptance scenarios

Beyond the tests in each section, these must pass end to end (data layer, and the dish page where it shows them):

| Scenario | Expected |
| --- | --- |
| Roast chicken: three components and three direct ingredients | One ordered list; costs, allergens, scaling and assignments cover all six |
| Two dishes need picked watercress | One combined to-do on the sheet when units allow |
| The same ingredient used directly and inside a component | Both amounts count towards the dish's costing and its needs |
| A direct bought-in ingredient changes product | Allergens and cost change accordingly |
| A direct ingredient has no amount | "Amount not set"; listed as missing in costing; never a made-up figure |
| An ingredient used directly on two dishes with different prep | Each dish keeps its own prep note and in-prep choice |
| A dish of only direct ingredients (a cheese board) | Valid, costed, allergens shown, no readiness count, nothing forced to be a recipe |
| An ingredient used to order ("basil, torn to order") | Counts in costing and allergens; creates no prep task |
| The same ingredient twice on one dish (lemon zest, lemon wedges) | Two lines, each with its own assignment and prep choice |
| Removing a dish line | Its assignments on every menu go too; no orphans |
| A product from another ingredient | Refused on save and on import |

## Done when

- A dish can list "watercress 5 g, to finish" with no component. Its allergens, cost, scaled amounts, section list, count and draft order all include it.
- Every existing dish reads, costs, scales and shows allergens exactly as before the upgrade, checked on a copy of Louis's real export.
- The review list offers "Basil" and never "Pickled shallot", anything with a method or history, or anything still used elsewhere.
- Every acceptance scenario above passes.
- Export → import round-trips a mixed dish.
- Tests pass. Tap counts are stated for:
  - add a direct ingredient to a dish
  - convert an artificial component
- The phase summary lists changed SPEC passages, the changelog and the LEARNING entry.

## Answered (30 Nov 2026)

The three questions this spec asked were answered by Louis and are recorded as DECISIONS 66 (data shape and integrity rules), 67 (direct ingredients on the sheet) and 68 (conversion of artificial components). Nothing is left to decide before starting.

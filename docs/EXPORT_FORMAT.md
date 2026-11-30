# Export format

Mep's export is open and documented so a chef's notebook is never locked in (DECISIONS 2, 14). The code is in `src/data/exportFormat.ts`, `exportData.ts` and `importData.ts`; keep this file in step with them.

## The file

`mep-export-YYYY-MM-DD.zip` (the date is local), containing:

```
data.json            everything except photos and voice notes
media/<id>.<ext>     one file per photo or voice note
```

## data.json

```json
{
  "format": "mep-export",
  "formatVersion": 1,
  "schemaVersion": 1,
  "exportedAt": "2026-11-24T18:30:00.000Z",
  "appVersion": "0.0.0",
  "tables": {
    "kitchens": [ { "id": "none", "name": "No kitchen", "...": "..." } ],
    "notes": [ ],
    "media": [ { "id": "…", "type": "image/jpeg", "workplace": null, "file": "media/….jpg", "createdAt": "…", "updatedAt": "…" } ],
    "settings": [ { "key": "theme", "value": "dark" } ]
  }
}
```

- `format` is always `"mep-export"`.
- `formatVersion` changes only if the file's layout changes (not for new tables or fields).
- `schemaVersion` is the database schema the rows follow (`SCHEMA_VERSION` in `src/data/db.ts`). An older one is migrated on import; a newer one is refused with "update the app first".
- `tables` holds every table by name, each an array of its rows exactly as stored. The tables and their fields are defined in `src/data/types.ts` (SPEC → Data model). A table with no rows may be an empty array or left out.
- In `media`, each row's `blob` is replaced by `file`, the path of its file in the zip.
- Notes and media have `workplace` (schema v14, DECISION 76): `true` = the kitchen's, `false` = the chef's own, `null` = not known yet. In an export from before v14, every note and media row gets `null`, then label photos, paper-sheet photos and plating photos of workplace dishes become `true`, and copies of workplace recipes become workplace again (listed under the setting `workplace.review`).

## Conventions in the rows

From `src/data/types.ts`:

- Every row has `id` (a UUID string), `createdAt` and `updatedAt` (ISO timestamps in UTC). `settings` rows have `key` and `value` instead.
- Calendar dates are `"YYYY-MM-DD"`; times of day `"HH:MM"`; days of the week 1–7 from Monday.
- Money is whole pence.
- Fields ending in `Id` point at another row by id. Editable-list fields point at a `listValues` row.
- `kitchenId: "none"` means "No kitchen". `kitchenId: null` means "not tied to any kitchen" (the chef's own).
- Allergens (an ingredient's `allergens`, a product's `contains` and `mayContain`) are the 14 ids (`"mustard"`) or an id with a legal sub-type (`"tree-nuts:hazelnut"`, `"cereals-gluten:oats"`). An ingredient's `allergens` is `null` when not recorded yet and `[]` when the chef chose "none" (schema v11); in an export from before v11, `[]` is read as not recorded.
- A step (`steps`) is a method line as written (`text`) with the step reader's `parts`: one object per piece of work, each with its own mode, minutes, equipment and flags (schema v4). The chef's corrections to the reader are in `wordListEntries`.
- An ingredient's `unitWeights` holds the chef's own weights in grams per one of a count unit, e.g. `{ "handful": 40, "each": 55 }` (schema v5). Prep mode's records of steps started and done are in `partRuns` (schema v6), and the timings learned from them in `timings`. The last scaling choices are in `settings` (`scale.<componentId>`, `portions.<dishId>`).
- Stock counts are in `stockCounts` (one row per section and day, `counts` by section-list item). Opening and closing checklists are in `checklists`, each day's ticks in `checklistRuns` (schema v7). Prices are on `products` (`price` in pence for the `pack`); costs and GP are never stored.
- A menu's `days` (1–7 from Monday) and `serviceIds` say when it's served; empty means every day / every service (schema v9).
- A dish's `kitchenId` (schema v8) is the kitchen it's from, or `null` for the chef's own. An older export without it is filled in on import from the dish's menus or its components' house recipes.
- A dish's lines are in `dishComponents` (the table keeps its first name; in code it's a dish line, schema v10). Each line has exactly one of `componentId` (a prepared component) or `ingredientId` (an ingredient used directly), never both or neither, plus `quantityPerPortion`, `order` (one order across both kinds), `prepNote` (`""` when none), `inPrep` (ingredient lines: `true` goes on the sheet as a to-do, `false` never, `null` not decided; always `null` on component lines) and `productId` (a bought-in ingredient's product for this dish; always one of that ingredient's products; `null` on component lines).
- A section assignment (`menuSectionAssignments`) is for a dish line: `dishLineId`, with that line's `componentId` or `ingredientId` copied from it. An assignment from before v10 is matched to its line on import (the first line on the dish with the same component); one with no matching line keeps `dishLineId: null` and is ignored.

- A variation's, dish's and menu's `workplace` (schema v12) is `true` for workplace material (DECISION 72). In an export from before v12 it's worked out on import: a house variation or one with a kitchen, a dish with a kitchen, and every menu are workplace material.
- A note's `journal` (schema v13) is `null` except on journal entries (`kind: "journal"`), where it holds `type` (`observation`, `hypothesis`, `finding`, `lesson`), `status` (hypotheses: `open`, `confirmed`, `ruled-out`; otherwise `null`), `outcome` and `history` (`[{ at, what }]`). A note link can be a `sheet-item`. In an export from before v13, every note gets `journal: null`.
- The handover lock (DECISION 71) is kept on the device, not in the notebook, so it's never in an export.

## Import

Import checks the whole file before changing anything. A file that isn't a Mep export, is damaged, comes from a newer Mep, names a table Mep doesn't know, has a row without an id, is missing a media file, or has a dish line or section assignment breaking the rules above (a line with both or neither of component and ingredient, a product from another ingredient, an in-prep choice or product on a component line, an assignment to a missing line or not matching its line) is refused with a message saying which, and the notebook is left as it was.

In this version, import replaces everything in one step. Merging an export into an existing notebook comes later.

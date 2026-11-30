# Workplace marking for captures and media

Implementation spec, 30 Nov 2026. A correction to DECISIONS 63 and 72, separate from the knowledge architecture. Policy: DECISION 76. **Built 30 Nov 2026** (schema v14); both questions answered, see the end.

## The defect

DECISION 72 marks recipes (variations), dishes and menus as workplace material. Captures (notes) and media (photos, voice notes) carry no marking at all. So a photo of a house recipe sitting in the inbox, a technique photo, or chef's paper sheet is unmarked, and nothing stops it travelling with something that's later shared.

Investigation found two more ways a marking is weakened silently today:
- `forkVariation` (`src/data/variations.ts`) always sets `workplace: false` on a copy, even when copying a house recipe. Copying must not drop a restriction.
- `createDraftComponent` (`src/data/components.ts`), used when sorting a capture into a new recipe, sets `workplace` from the kitchen. A capture taken under "No kitchen" becomes an unmarked recipe, although the photo may be a house recipe (an agency shift).

## What exists today

### Media and what uses it

| Owner | Field | Created by |
| --- | --- | --- |
| Note (inbox, kitchen, attempt, journal) | `mediaIds` | `createMediaNote` (capture bar) |
| Technique | `mediaIds` | `addTechniqueMedia` |
| Dish | `platingPhotoId` | `setPlatingPhoto` |
| Product | `labelPhotoId` | product label photo |
| Sheet | `photoId` | chef's paper sheet (SH2) |

Each media row belongs to exactly one owner today; deleting the owner deletes the media (with undo where the owner has undo).

### Ways information leaves the device

| Path | Code | What it carries | Destination |
| --- | --- | --- | --- |
| Backup | `exportData` → `saveFile` (share sheet) | Everything, media included | Chosen in the share sheet: could be Files, iCloud, or a message to anyone |
| Move notebook to another device | `exportForHandover` (DECISION 71) | Everything | Meant for the chef's own device; same share sheet |
| Share today's or tomorrow's sheet | `shareText` (Sheets) | Item names, amounts, notes on items | Usually the next shift, same kitchen |
| Draft order | `shareText` (Section admin) | Products, amounts, supplier | Supplier or chef, same kitchen |
| Allergen matrix | CSV via `saveFile`, or print | Dish names, allergens | Head chef, same kitchen |
| Weekly report | print | Section figures | Head chef, same kitchen |
| Clipboard fallback | `shareText` | As above | Anywhere |

No path sends a note's text or any media except the full backup and the handover file. Recipe and dish sharing (Phase 12), sync and AI don't exist yet.

## Design

### 1. Notes are tri-state

`Note.workplace: true | false | null` (schema v14). `null` means "not known yet" and is treated as workplace for anything leaving the device (DECISION 76).

- Every new capture is `null`, in every kitchen and under "No kitchen". Nothing is asked at capture.
- New journal entries and attempts written in the app are `null` too: they may describe house practice. The chef can mark any note "Mine" or "Workplace" from its page or editor, in one tap.
- Records keep the boolean of DECISION 72. Only notes can be unknown.

### 2. Media carries its own mark, and it only gets stricter

Deriving a photo's restriction only from whatever uses it now would let the restriction vanish when a reference is removed. So:

- `Media.workplace: true | false | null` (schema v14), set when the media is made, from its owner: a capture is `null`, a product label `true`, a paper sheet `true`, a plating photo the dish's flag, a technique photo `null`.
- **Effective restriction** of a media row = the strictest of its own mark and every current owner's mark (true over null over false). Computed by one function in `src/data/workplace.ts`, used by every disclosure path.
- A media row's own mark only moves towards strictness automatically: when an owner is marked workplace, its media's own marks become `true` too. Nothing automatic ever moves a mark towards `false`.
- Only an explicit chef action on that photo or its note ("This is mine") can loosen it. Loosening shows one line: "Marking it yours doesn't change who owns what's in it."

### 3. Organising never weakens

- **Sorting a capture into a new recipe** asks nothing: "not known" is a legitimate answer and sorting doesn't force it. The new recipe is workplace unless the chef has already marked the capture "Mine", whatever the kitchen (a capture under "No kitchen" may still be a house recipe). The sort sheet says so in one line. The capture keeps its own mark. Recipes stay true/false (DECISION 72), so an unknown capture gives a restricted recipe the chef can mark as theirs.
- **Sorting into a kitchen note, technique or journal** keeps the note's own mark; nothing is asked.
- **Copying a variation (`forkVariation`)** keeps the source's `workplace`. The copy says "From the house recipe" and can be marked "Mine" explicitly, like any recipe.
- **Merging, bulk changes and menu copies** already carry or set the flag explicitly; no change.
- **Deleting original evidence** (a capture, a photo) never changes the marks of what was derived from it.
- **Unlinking** (returning a note to the inbox, removing a technique photo) leaves the media's own mark as it was.

### 4. Disclosure paths

| Path | Rule now |
| --- | --- |
| Backup | Unchanged: everything, nothing silently left out, private to the chef (DECISION 76). Settings says, when there's any workplace or not-known material: "The file includes workplace material and notes not yet marked as yours. Keep it on your own devices or storage; it isn't for sharing." |
| Move notebook to another device | Unchanged: DECISION 71's handover is between the chef's own devices; same message |
| Sheet, order, matrix, report | Allowed as now, with no prompt: operational outputs meant for the kitchen they came from. Gus can't verify where the share sheet sends them; the rule is about intended use, not a guarantee |
| Recipe and dish sharing, sync, AI | Not built. When they are, they use the effective-restriction function: workplace and unknown are left out or need the chef's explicit choice and permission |

### 5. Migration (schema v14)

Conservative and additive. No row is deleted, and no content changes.

- Every existing note: `workplace: null`, whatever its kind or kitchen.
- Every existing media row:
  - owned by a product or a sheet: `true`
  - owned by a dish: `true` if the dish is workplace, otherwise `null` (the v12 flag was set automatically, not chosen)
  - owned by a note or technique: `null`
- Existing forked variations: those whose `forkedFromId` points at a workplace variation and which the chef hasn't changed since forking are set back to `workplace: true`. Ones edited since keep their flag; they're listed in the upgrade summary so the chef can check them.
- The same fixes run on import of an older export (`migrations.ts`).

### 6. Archiving a kitchen

Not part of this correction: the retention review on archive belongs to the knowledge architecture (DECISION 79). This correction only makes sure the marks it will need are there.

## Tests

- New captures (text, photo, voice) are `null` in a kitchen and under "No kitchen"; no extra tap at capture.
- Sort a `null` photo into a new recipe under "No kitchen": asked "Whose is it?", defaulting to the kitchen's; the recipe is workplace unless "Mine" is chosen.
- Fork a house variation: the copy is workplace. Fork an own variation: the copy isn't.
- Mark a dish workplace: its plating photo's own mark becomes `true`. Then mark the dish not workplace: the photo stays `true`.
- Remove a technique photo reference, return a note to the inbox, delete the original capture: no mark anywhere becomes less strict.
- Effective restriction: strictest of own mark and every owner's.
- Migration from a v13 database and from a v13 export: the values in section 5; no row deleted; round trip of a v14 export unchanged.
- Backup and handover still include everything; the warning shows when workplace or unknown material is present.

## Answered (30 Nov 2026)

1. **Sharing back to the same kitchen**: sheets, draft orders, the allergen matrix and the weekly report stay shareable through their existing flows with no prompt. Intended use isn't a verified destination.
2. **Backups**: complete backups and moves between the chef's own devices stay complete, with the warning above. A share-safe export is deferred until sharing and portability are explored, including how restricted and unrestricted records relate.

Also settled: "not known" is a legitimate classification and sorting never forces it; copying or adapting a house recipe never removes its restriction; media restrictions persist independently of what uses them; marking something "mine" is the chef's assertion, not proof of ownership or permission; no data deleted.

## As built

- `src/data/workplace.ts`: `strictest`, `isRestricted`, `effectiveMediaWorkplace`, `setNoteWorkplace` and `setMediaWorkplace` (the only loosening paths, both explicit chef choices; neither stores anything but workplace on a product-label or paper-sheet photo, `isInherentlyWorkplace`), `chooseRecipeWorkplace`, `isUnconfirmedWorkplace`, `workplaceSummary`, `listWorkplaceReview`.
- Schema v14 (`db.ts → upgradeToV14`, `migrations.ts → ROW_FIXES[14]` and `markWorkplaceV14`, also run on import of older exports). Copies of workplace recipes restored by the upgrade are listed under the setting `workplace.review`. Recipes sorted from a not-known note are listed under `workplace.unconfirmed`: restricted, but not confirmed as the kitchen's. No schema change; `Variation.workplace` stays a boolean.
- Copying keeps the mark (`forkVariation`); marking a dish workplace (single or bulk) makes its photo workplace; label and paper-sheet photos are workplace when taken; captures, journal entries, attempts and technique photos start not known.
- UI: "Whose is it? Not known / Mine / The kitchen's" (`components/Whose.tsx`) on every note and journal entry, and on technique photos and a dish's plating photo in edit mode. A workplace dish keeps its photo restricted whatever the photo's own mark (the control says so); label and paper-sheet photos have no control and are always workplace. The recipe switch shows "Treated as workplace because the note it came from isn't marked yet" while unconfirmed. App settings → "Whose is it: recipes to check" lists restored copies and unconfirmed recipes with Mine / The kitchen's (one tap each); Today's Needs you links there for restored copies only. Also the sort sheet's line and the backup and move warning.
- Tests: `workplaceCaptures.test.ts` (19 tests), plus updated v12, v13, export and DECISION 72 tests. 525 tests pass; typecheck and build pass.

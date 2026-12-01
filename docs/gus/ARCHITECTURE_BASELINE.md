# Architecture baseline: Mep as it stands

Historical assessment of Mep at `03ff6a5`, 1 Dec 2026. Part of the approved Gus architecture documents (`docs/gus/README.md`). This file records what Mep *was* when reconstruction was approved. It isn't updated to match the target architecture (directive §76), and nothing here proposes a change. The approved target is in `GUS_ARCHITECTURE.md`.

Reconciled with the approval directive on 1 Dec 2026. Facts are unchanged. Only verdicts the directive settled were updated in §9 (sync, literature, handover).

Labels: **Verified** (checked in code, or by running it on 1 Dec 2026), **Documented** (in Mep's docs, not necessarily built), **Proposal** (an earlier design, not built).

## 1. Repository state (Verified)

| Item | State |
| --- | --- |
| Branch | `main`, level with `origin/main` (`https://github.com/StockoL/mep-chef-notebook`) |
| Commit | `03ff6a5` "Add the Topic 4 assessment of importing culinary literature" |
| Uncommitted | Edits to `.gitignore` (adds `docs/GUS.md`), `DECISIONS.md` (92–96), `SPEC.md`, `BUILD_ORDER.md`, `LIBRARY_RETRIEVAL.md`, `LITERATURE_IMPORT.md`. Untracked: `docs/AI_INTEGRATION.md`, `docs/UI_AUDIT.md`, `docs/ui-audit/`. Git-ignored: `docs/GUS.md`, `CLAUDE.md`, `docs/LEARNING.md`, `docs/PHASE0_KICKOFF.md` |
| App version | `package.json` `0.0.0`, injected as `__APP_VERSION__` |
| Schema | v14 (`src/data/db.ts → SCHEMA_VERSION`), 43 tables including `settings` |
| Export format | `mep-export`, `formatVersion 1` (`src/data/exportFormat.ts`) |
| LooseLeaf | `looseleaf-ui` 2.5.1 (`node_modules/looseleaf-ui/package.json`) |
| Tests | 53 files, **525 passing**, type check clean (`tsc`, `vitest run`, 1 Dec 2026) |
| Deployment | GitHub Pages at `https://stockol.github.io/mep-chef-notebook/`. Deploys on push to `main` after `npm test` and `npm run build` (`.github/workflows/deploy.yml`) |

## 2. Stack (Verified)

- **Runtime dependencies**: `preact` ^11.2, `preact-iso` ^2.12, `dexie` ^4.4.7, `fflate` ^0.8.3, `looseleaf-ui` ^2.5.1.
- **Development dependencies**: `vite` ^8.3, `@preact/preset-vite`, `vite-plugin-pwa` ^2.0 with `@vite-pwa/assets-generator`, `typescript` ^7.0 (strict), `vitest` ^5.1, `fake-indexeddb`, `@types/node`.
- **`vite.config.ts`**: `base: '/mep-chef-notebook/'` (also in dev). An `inlineThemeScript()` plugin reads `looseleaf-ui/dist/theme.js` from disk and inlines it in the page head. PWA uses `registerType: 'prompt'`, a manifest named "Mep: chef's notebook and prep planner" / "Mep", and Workbox precache with an `index.html` fallback. Tests run in Node with `fake-indexeddb/auto`.

## 3. Source tree (Verified)

| Folder | Files | Responsibility |
| --- | --- | --- |
| `src/core` | 56 | Pure logic, no DOM or database: allergens, costing, dishes, foodSafety, ingredients (shorthand, names), lists, menus, money, names, parser (step reader), prep, scaling, scheduler, services, sheet, stock, techniques, time, timings, units |
| `src/data` | 81 | Dexie schema and upgrades, data functions per area, migrations, export/import, workplace rules, handover lock |
| `src/ui` | 76 | Shell (`app.tsx`), 32 components, 24 screens, 8 hooks, router |
| `src/styles` | 33 | LooseLeaf import, compiled tokens, 29 CUBE blocks |

**Tests by area**: `src/core` 26 files (about 188 tests), `src/data` 26 (about 231), `src/ui` 1 (`platform.test.ts`). The UI is effectively untested by automation.

End-to-end checks exist, but **outside the repository**: headless Chrome driven over the DevTools protocol from scripts in a scratchpad. They are not reproducible from the repo.

## 4. Data model (Verified)

Every row has `id` (a UUID, DECISION 28), `createdAt` and `updatedAt`, set by hooks in `MepDatabase.addRowHooks`. References between tables are plain id fields. Nothing in the database enforces them.

**Culinary core**
- **Component**: name, type, tags, aliases.
- **Variation**: `source` (`house | mine | book | idea`), `sourceDetail` (free text), `kitchenId`, `forkedFromId`, `status` (`draft | ready`), `baseYield`, `note`, `workplace`, `currentVersionId`.
- **Version**: `variationId`, `parentId`, `changeNote`.
- **Line**: `versionId`, `ingredientId | componentId`, `productId`, `quantity: number | null`, `unit: string | null`, `prepNote`, `order`.
- **Step**: `versionId`, `text`, `parts: StepPart[]`, `confirmed`.

**Dishes**: `Dish` (with `kitchenId`, `workplace`, plating photo and spec) and `DishLine` (table `dishComponents`). Each dish line has exactly one of `componentId` / `ingredientId` (DECISIONS 66–67).

**Knowledge**: `Ingredient` (`allergens: null` = not recorded, DECISION 70; `density`, `unitWeights`, `yieldLossPercent`), `Product`, `Supplier`, `Technique` (+ variants, kitchen notes, `MethodTemplate`), `Collection` (static members), `ListValue` (all editable lists, DECISION 16).

**Notes and media**
- `Note`: `kind` is `inbox | kitchen | attempt | journal`, plus `journal` info, `links: NoteLink[]` (polymorphic, **not indexed**) and `workplace` (`true | false | null`).
- `Media`: a Blob, plus `workplace`.

**Operations**: kitchens, sections, services, shift patterns, events, equipment, house rules, menus (`workplace`, `days`, `serviceIds`), menu dishes, section assignments, section items with pars, sheets and sheet items, partRuns, timings, batches, stock counts, order drafts, waste, weekly goals, checklists and their runs, word-list entries, settings.

**Settings keys in use**: `place`, `backup`, `hints.seen`, `library.recent`, `storage.persistence`, `storage.marker`, `tidy.kept`, `workplace.review`, `workplace.unconfirmed`, plus scale choices (`scale.<id>`, `portions.<id>`).

## 5. Behaviour worth knowing (Verified)

**Formulation-like behaviour**
- `src/data/versions.ts → versionForEditing`: each 30-minute editing session (`WRITE_SESSION_MINUTES`) is one version. Edits save and become the recipe at once; there is no separate draft.
- `restoreVersion` and `undoRestore` restore a version and undo the restore.
- `src/data/library.ts → getVariationInUse` *works out* which recipe is in use (DECISION 46): this kitchen's house variation, then the chef's own, then the oldest. It is never chosen.
- `forkVariation` keeps the workplace mark and leaves steps unconfirmed.
- `compareVariations` aligns ingredient lines by what they point at.

**Quantities**
- A recipe line has a number and a unit. `Quantity { amount, unit }` is used elsewhere: dish lines, yields, pars, packs.
- Unknown amounts stay `null` and are never set to 0. Scaling, costing and dish needs show them as written or list them as missing.
- `src/core/scaling` covers factors, conversions via density and unit weights, estimates for rough measures (DECISION 41) and kitchen rounding (`roundForKitchen`, `formatAmount`).
- **There is no range, approximation, qualitative amount or original text.**

**Shorthand reader** (`src/core/ingredients/shorthand.ts → parseItem`)

| Typed | Result | Assessment |
| --- | --- | --- |
| `bones 2kg` | `bones`, 2 kg | Correct |
| `2kg bones` | `bones`, 2 kg | Correct |
| `1,5kg potatoes` | 1.5 kg | Correct |
| `5cl brandy` | 50 ml | Correct |
| `½ lemon` | 0.5 each | Correct |
| `a pinch of salt` | 1 pinch | Correct |
| `shallots 200g (brunoise)` | prep note "brunoise" | Correct |
| `salt to taste` | name "salt to taste", no amount | The data layer then **creates an ingredient called "Salt to taste"** |
| `2–3 cloves garlic` | the whole text is the name | Range lost |
| `2 - 3 shallots` | 2 each of "3 shallots" | Wrong amount and name |
| `2 x 400g tins tomatoes` | 2 each of "400g tins tomatoes" | Pack size lost |
| `half a lemon` | the whole text is the name | Amount lost |
| `approx 100ml cream` | the whole text is the name | Amount lost |
| `cream approx 100ml` | 100 ml of "cream approx" | Approximation folded into the name |
| `oil, enough to cover` | split at the comma: "enough to cover" becomes a separate ingredient | Wrong structure |

**Step reader** (`src/core/parser`)
- Rules-based. Reads mode, minutes, equipment, holds, settings and relative timing.
- Scored against `tests/fixtures/step-parser-test-set.json` (`npm run parser:score`).
- Readiness (`readiness.ts → whatsMissing`) decides draft or ready (DECISION 39).

**Operations**
- The plan (`src/data/plan.ts`) feeds `greedyScheduler` through the `Scheduler` interface (`src/core/scheduler/scheduler.ts`).
- Prep mode stores starts and finishes in `partRuns`. Learned durations come from `src/core/timings/learn.ts → learnedMinutes`, keyed by `stepKeyFor(componentId, text, part)`.
- Countdowns are recalculated from stored start times. **There is no background alert, no Notification API and no sound.** A wake lock is the only aid.

**Allergens and costing**
- `src/data/allergens.ts` walks recipes recursively with a `seen` set. Allergens are never complete while anything is unconfirmed, not recorded or empty (DECISIONS 52, 70).
- `src/data/costing.ts → componentCost` lists what is missing rather than assuming 0.

**Workplace protection** (`src/data/workplace.ts`)
- `strictest` and `effectiveMediaWorkplace`.
- `isInherentlyWorkplace`: label and sheet photos are always workplace.
- Marks only loosen through `setNoteWorkplace`, `setMediaWorkplace` or `chooseRecipeWorkplace`.
- v14 upgrade and import: `markWorkplaceV14` (DECISION 76).

**Journal** (`src/data/journal.ts`): notes with a `journal` part (DECISION 73). Hypotheses can be resolved, with their history kept.

**Backup** (`src/data/exportData.ts`, `importData.ts`)
- One `.zip` (DECISION 14) holding `data.json` plus `media/`, built in memory.
- Import checks the whole file first and refuses anything from a newer schema.
- It upgrades older rows through `migrations.ts → upgradeRow` and `ROW_FIXES`, the same fixes used by the on-device upgrade. It then checks dish lines (`findDishLineProblem`) and replaces everything in one transaction.

**Handover** (`src/data/handover.ts`, DECISION 71): a read-only lock in `localStorage` (`mep.handover`). `db.readOnly` plus row hooks refuse writes.

**Search** (`src/data/search.ts → searchLibrary`): reads every candidate table into memory and does substring matching on normalised names and aliases. No index, ranking or explanation of matches.

**Shell** (`src/ui/app.tsx`, `router.ts`)
- Four tabs: Today, Library, Plan, Section. A ••• menu holds Inbox, Sheets, Menus, Kitchen notes, Journal, Waste, Goal, Kitchens and Settings.
- A capture bar sits above the tabs on four screens (DECISION 56).
- At 900 px and wider, the library list sits beside library pages (`components/Split.tsx`).

**State**
- `hooks/useLiveQuery.ts` wraps Dexie `liveQuery`.
- `useAutosave` saves on pause, blur, hide, page hide and unmount, through `trackSave`.
- `useEditMode` reads `?edit=1` from the URL.
- `UndoBar → showMessage` shows messages with Undo.

## 6. Storage and origin facts (Verified, with one inference marked)

- **Shared database name**: the database is called `'mep'` (`new MepDatabase()`).
- **Shared storage keys**:
  - localStorage: `theme` (LooseLeaf's generic key), `mep.handover`.
  - sessionStorage: `mep.installHintDismissed`, `mep.libraryLens`, `mep.libraryOrigin`, `library.menu`, `more.component`.
- **One origin for every project site**: all of `stockol.github.io` is a single origin. **Inference**: any other app or preview under that host shares IndexedDB, localStorage, storage quota, the persistent-storage grant and the browser's "clear site data". A preview with a newer Dexie schema opening `'mep'` would upgrade the real notebook. After that, the production code could no longer open it. Service-worker scopes are per path and do not protect storage.
- **Storage persistence**: `src/data/storage.ts` requests persistent storage and records the answer.
- **Photos**: shrunk to a 2000 px long edge as JPEG quality 0.82 (`src/ui/media.ts → shrinkPhoto`).
- **Voice notes**: recorded with `MediaRecorder`. No transcription.

## 7. LooseLeaf integration (Verified)

- `src/styles/main.css` declares the layer order `reset, global, compositions, blocks, motion, utilities`. It then imports `looseleaf-ui/css`, then the compiled tokens wrapped in `layer(global)`, then 29 block files in `layer(blocks)`.
- **Tokens**:
  - `design/design-tokens.json` (Configurator format `$version 2.5.1`) is the source.
  - `design/looseleaf-tokens.css` and `src/styles/looseleaf-tokens.css` are identical, and copied **by hand**.
  - LooseLeaf ships a CLI (`npx looseleaf-ui compile <json> --out <dir>`, `scripts/cli.js`). It writes the tokens wrapped in `@layer global`. Mep doesn't use it.
- **Web fonts**: the compiler (`scripts/tokens-core.mjs → fontImports`) adds a **Google Fonts `@import`** when a font token is `'<Family>', <preset stack>` and the stack is one of its built-in presets.
  - The Gus v0.4 tokens use custom fallback stacks, so as things stand they would *not* trigger it. That is by accident rather than by design.
  - The import would also request weights 400–700, which Instrument Serif doesn't have.
- **Fonts today**: system fonts only. `html { font: -apple-system-body }` lets text size follow the phone (DECISION 26).
- **Known framework-level issues** (UI_AUDIT #3, #5, #6):
  - `:where(.prose, .flow) :where(p, li, …) { max-inline-size: var(--measure) }` caps list rows at 60ch on a desk.
  - Segmented labels break mid-word.
  - `hyphens: auto` breaks recipe words.
- **Gus v0.4 tokens** (provided 1 Dec 2026, not yet in the repo):
  - DM Sans for body text and Instrument Serif for headings; radii 6 px (controls) and 8 px (surfaces); forest-green action (hue 155).
  - **`color.action-hover` equals `color.action`** in both themes (light action.600, dark action.400). Hover therefore gives no colour change, as GUS.md §83 suspected.

## 8. Limitations (Verified unless marked)

1. **One origin for everything** (§6). This is the most serious risk to the real notebook.
2. **Implicit foreign keys.** Integrity relies on application code, such as `findDishLineProblem` on import.
3. **Unindexed polymorphic links** (`NoteLink`). Link lookups scan the whole table.
4. **Full-table scans** in search, several reads, and upgrades.
5. **Edits are adoptions.** A 30-minute session is a version. Nothing separates a draft from the adopted recipe.
6. **`source` packs three meanings into one field**: ownership (house/mine), provenance (book) and maturity (idea). `sourceDetail` is free text.
7. **Recipe lines are flat** (no groups) and point at components, never at a specific variation or version. Historical reproducibility of nested recipes isn't recorded.
8. **Quantities can't express culinary meaning** (§5 table). Typing "to taste" or "enough to cover" creates junk ingredients.
9. **Operational records are keyed by component**: learned timings, batches, shelf life, sheet items, section items. Two formulations of one preparation share learned timings.
10. **Backups are built and read entirely in memory.** *Inference*: this is risky on phones with many photos.
11. **Import replaces, never merges.** The handover lock is a localStorage flag, so clearing site data removes it.
12. **No background timer alerts** on any platform.
13. **The UI has no automated tests.** End-to-end scripts live outside the repository.
14. **Tokens are copied by hand**, and the compiler can introduce a network font import.
15. **No sync.** Each device holds its own copy (DECISION 71 handover only).

## 9. Responsibility assessment

Key: **Retain** (keep the behaviour and most of the code), **Refactor** (keep the behaviour, restructure the code), **Extend**, **Replace**, **Introduce**, **Defer**, **Uncertain**.

| Responsibility | Verdict | Evidence and reasoning |
| --- | --- | --- |
| TypeScript strict, Vite, Preact + preact-iso | **Retain** | Small, fast, working. Nothing in the brief needs a heavier framework. Approved in principle. |
| Dexie / IndexedDB | **Retain** | Transactions, live queries, migrations and fake-indexeddb testing are all proven. See GUS_ARCHITECTURE §8 for the alternatives considered. |
| vite-plugin-pwa, offline precache, update prompt (`src/pwa.ts`) | **Retain** | Works. The update flow avoids interrupting work. |
| fflate zip backup | **Retain the format idea, refactor the code** | A complete, self-describing backup is a contract worth keeping (DECISIONS 14, 95). Needs streaming and checksums. |
| Step reader `src/core/parser` + fixtures + `parser:score` | **Retain** | Mature rules-based reader with a scored corpus. Its readings become step parts in formulation revisions. |
| Shorthand reader `src/core/ingredients/shorthand.ts` | **Replace** (keep its tests as fixtures) | Can't produce qualitative quantities, ranges or original text (§5 table). Rebuild on the new `Quantity` model; keep every currently-correct case as a regression fixture. |
| Units, scaling, rounding `src/core/units`, `src/core/scaling` | **Refactor** | The maths and rounding are well tested. They need to take the new `Quantity` kinds and keep calculation, display rounding and interpretation separate (GUS §23). |
| Scheduler `src/core/scheduler` + `Scheduler` interface | **Retain** | Knows nothing about recipes; the interface swaps cleanly. It becomes advisory only (GUS §56). |
| Prep progress, learned timings `src/core/prep`, `src/core/timings` | **Refactor** | Keys must move from component to formulation (or revision), and support several timers at once. |
| Allergen walk + `summariseAllergens` | **Retain the behaviour, refactor the walk** | "Never complete while anything is unknown" is a safety contract. The recursion must follow the new references and record cycles. |
| Costing `src/core/costing`, `src/data/costing.ts` | **Refactor** | Correct, and lists what's missing. Needs the new quantity kinds and references. |
| Stock, orders, pars, waste, checklists, labels, batches, house rules, food safety | **Refactor** | Behaviour is valued (GUS §4, §60). Moves under Kitchen and gets new keys. |
| Component / Variation / Version / Line / Step | **Replace** | Becomes Preparation / Formulation / FormulationRevision (embedded content) / FormulationDraft. Approved in principle. |
| `getVariationInUse` ranking | **Replace** (port as fallback) | Replaced by an explicit formulation in force per context (GUS_ARCHITECTURE §4.4). |
| Dish lines (`src/data/dishLines.ts`, five rules) | **Retain the rules, refactor** | The rules match GUS §13. The references change. |
| Workplace marks `src/data/workplace.ts` | **Retain the rules, refactor** | GUS §70–71 call it an established contract. Becomes `restriction` on more record types. |
| Notes (`inbox`, `kitchen`, `attempt`, `journal`) | **Replace** | Split into Capture and JournalEntry (approved in principle). Attempts become unclassified journal entries (DECISION 75). |
| `NoteLink` | **Replace** | Typed references plus an indexed `associations` table. |
| Journal (`src/data/journal.ts`) | **Refactor** | The behaviour (four kinds, history, hypothesis resolution) carries over to its own table. |
| Techniques, variants, kitchen notes, templates | **Refactor / Extend** | Kept. Gains concepts, sources and signs it's working (DECISION 78). Template steps become formulation steps. |
| Collections, tags, editable lists | **Extend** | Smart collections and subjects are added (DECISIONS 90–91). |
| Search `src/data/search.ts` | **Replace** | A regenerable index with ranking and match reasons (DECISION 87, GUS §33). |
| Handover lock | **Retain as a fallback** | Gus doesn't need a temporary handover workflow during reconstruction. Manual handover stays as a recovery and continuity fallback once seamless continuity exists (D110). |
| Shell, router, four tabs | **Replace** | Five destinations, desk sidebar, four layout compositions (GUS §75–78). |
| UI screens and components | **Replace, borrowing patterns** | Patterns worth keeping: reading by default (DECISION 55), autosave with a visible save state, Undo messages, sheets as native `<dialog>`, `Split`. |
| LooseLeaf integration | **Refactor** | Use the CLI, Gus tokens, self-hosted fonts, a guard against network imports, and upstream fixes (GUS_ARCHITECTURE §10). |
| Hosting at `stockol.github.io/mep-chef-notebook/` | **Retain for Mep; Gus elsewhere** | A separate origin is required for Gus (approved in principle). |
| End-to-end checks outside the repo | **Replace** | In-repo interaction and accessibility tests (GUS_ROADMAP §6). |
| Concepts, sources, reference notes, workplace practices, investigations, subjects | **Introduce** | Documented only (DECISIONS 77–79, 86–91). |
| Literature import | **Introduce** (S8, initial release) | DECISIONS 92–95 set the direction; the directive §28 makes literature consultation an initial-release requirement (D115). Nothing is built in Mep. |
| AI | **Defer** (beyond initial release) | DECISION 96 and D107. Only proportionate extension boundaries are defined. |
| Sync | **Introduce** (S9, initial release) | Seamless, explicitly enabled, end-to-end encrypted continuity is an initial-release requirement (D116). Mechanism and provider are open until the S0 feasibility investigation and the decision before S9. |

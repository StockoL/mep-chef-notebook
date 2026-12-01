# Build order

Phases are built in order, and several can follow one another in a session. Each phase ends usable: Louis tests it on his phone, on a real shift where he can, and the next phase can start straight away; anything found in use goes into the next phase's work. Getting the app into use quickly matters most (DECISIONS 31).

Pure logic (`src/core/`) is built and tested before the UI that uses it. Names follow SPEC → The building blocks: dish, component, ingredient, technique, kitchen.

---

## Phase 0: Scaffold

Goal: an installable, offline, empty app with the foundations in place.

- Vite + TypeScript + Preact project (DECISIONS 13–14)
- PWA manifest (`short_name` "Mep", `name` "Mep: chef's notebook and prep planner", DECISIONS 22) and service worker; installs on Android and iOS; loads in airplane mode
- LooseLeaf-UI installed from npm: `looseleaf.css` and `theme.js` only (DECISIONS 23); `design/looseleaf-tokens.css` copied to `src/styles/` and loaded after it; system fonts (docs/DESIGN.md)
- `src/styles/` and `src/ui/` laid out as in docs/DESIGN.md; first blocks: top bar, tab bar, capture bar, icon sheet; base layout: top bar (kitchen switcher placeholder), main area, bottom tabs (Today, Library, Plan, Section) with a capture bar above them (docs/UX.md, Navigation)
- Dexie database with the whole v1 schema from SPEC → Data model, including tables whose screens come later (DECISIONS 20)
- iPhone install: detect Safari-not-installed and show the "Add to Home Screen" step (docs/UX.md, First run); icons and splash screens for iOS and Android
- Updates: a new service worker version installs without touching IndexedDB; test an update over existing data
- Storage: call `navigator.storage.persist()` on first run and record the result; test on an iPhone that the installed app keeps its data after a few days unused
- Export/import skeleton: export an empty database to `.zip`, import it back
- Vitest running with one passing test per `src/core/` stub
- `.gitignore`, README commands updated, `docs/CHANGELOG.md` started

Done when: installs from the dev server onto a phone, opens offline, an empty export round-trips, tests pass, and the persistence result is noted in the log.

## Phase 1: Capture and kitchens

Goal: replace the paper notebook for quick notes.

- First run: name a kitchen or choose "no kitchen", optionally pick a usual section; skippable (docs/UX.md)
- Today screen and the capture bar; capture text, photo and voice note, saved instantly, tagged with kitchen, section and time
- Inbox list, newest first; sort an item into a kitchen note or a new draft component, or delete (dishes, techniques arrive later)
- Editable lists: the shared rename / reorder / merge / hide behaviour, used by sections, services and waste reasons from here on (DECISIONS 16)
- Kitchen settings: rename, sections (add, reorder, rename, usual, hide), usual services and shift, links to equipment, suppliers and house rules (empty screens until their phase)
- Kitchens: create, switch from the top bar, archive; "no kitchen"; app reopens where it was
- Today shows the next service you're on (K5)
- App settings: export, import, backup reminder, dark mode; text size follows the phone (DECISIONS 26), tested at the largest accessibility size
- Waste log from capture: item, quantity, reason; no costs yet (A4)
- Weekly goal: one line, shown quietly on Today, end-of-week check-in, history (G1)

Done when: a text note takes 2 taps from opening the app; photos survive export → import.

## Phase 2: Library

Goal: components and dishes in the app are easier to find than in the notebook.

- Components: name, type, tags, aliases; one variation to start (house for the current kitchen, or mine); base yield + unit
- Lines in shorthand ("bones 2kg"); quantity and unit read as you type; new ingredients created as you go
- Lines can point at another component
- Steps as plain text, one per line (no parsing yet); every variation is a draft
- Dishes: name, description, plating photo and spec, components
- Ingredients: basic ingredients with allergens (data only); the ingredient page lists every dish and component that uses it
- Library tab with the four lenses (Dishes, Components, Ingredients, Techniques as an empty lens) and one search box
- Tags suggested from what's typed and where things are used; collections

Done when: 10 real components and 3 dishes entered on a phone, each found again in under 3 taps; looking up an ingredient lists everything that uses it.

## Phase 3: Shift sheet

Goal: run a real shift from the app's sheet.

- Section item lists (components and ingredients) per section
- Switch section from the top bar; cover two sections with one sheet (MS3)
- Events: one-off services and time changes with their own times and covers (K6)
- Today's sheet: items with quantity or top-up target, optional service, tick to settle; draft items marked
- Enter a sheet from a photo (photo pinned while typing) or from the section list
- Write tomorrow's sheet at end of shift (unfinished items carried over); share as text (SH1–SH3)

Done when: a real shift run from the app's sheet, and the next shift's sheet written in under 3 minutes.

## Phase 4: Step parser

Goal: read kitchen shorthand into step data.

- `src/core/parser/`: tokeniser, word lists (verbs → mode/equipment), duration/temperature/unit parsing (gas mark and °F), multi-step splitting, flags
- `npm run parser:score` runs every case in `tests/fixtures/step-parser-test-set.json` and prints a score and the misses
- Chip UI under each step: readings shown as chips, tap to correct, empty chips for missing fields
- Personal word list: corrections saved and applied next time; exported with data
- Draft → ready computed per variation from step completeness, with "what's missing" text

Done when: the parser scores at least 80% of fixture cases fully correct (report the number), and status logic matches SPEC → Draft or ready.

## Phase 5: Scaling and units

- `src/core/units/` and `src/core/scaling/`: convert, scale by yield, by portions/headcount, by anchor ingredient; sensible rounding
- Components scale by yield or anchor; dishes by portions
- Scaled view never overwrites the stored variation
- Rough amounts (pinch, dash, splash, glug, dollop, smidgen) show a ≈ spoon or ml estimate when scaled (DECISIONS 41); an ingredient can hold the chef's own weight for a knob or handful

Done when: scaling tests cover all three methods and rounding; anchor scaling works in 2 taps from a component.

## Phase 6: Menus, variations and versions

- Variations: house per kitchen (default), mine, book/chef, ideas; chips under the title, swap and side-by-side compare; "suggested to chef" on ideas (V1–V5)
- Every save creates a version; history; restore; attempt notes
- Menus: type, status, dates; dishes by course with price and target GP%; which section makes each component; menu view filterable to "mine" (MS1, MS2)
- Changeover: copy current menu, coming-up menus with readiness, past menus kept; section item lists built from menus on now plus standing items (MS4)
- Tag suggestions from menus and courses

## Phase 7: Techniques and method templates

- Technique entries: name, aliases, category, notes, variants, photos/video, kitchen notes; built-in names and aliases
- Auto-linking in steps and prep notes via the parser; tap to open, back to return; automatic "used in"
- Ingredient page gains "techniques applied" from steps and prep notes
- Sort an inbox note into a technique; add an unknown technique word from a step chip
- Method templates for common techniques (stocks, braises, sauces, pickles, purées, doughs), with typical steps and times; apply, then edit; save your own

Done when: tapping a technique word opens its entry in one tap and back returns to the same place; a shorthand ingredient list plus a template gives a ready variation with only corrections needed.

## Phase 8: Prep scheduler v1

- `src/core/scheduler/` behind `Scheduler.plan(input) → Plan`; greedy baseline from SPEC
- Respects modes, dependencies, equipment clashes, holds, multi-day prep
- Several ready-by times in one shift (lunch, dinner, event service times)
- Blocks around service windows; pausable jobs preferred inside windows (a cost, not a hard rule); others placed there flagged "needs cover" with the reason (PS5)
- Plan tab: today's sheet in time order; drafts as manual to-dos beside it
- Unit tests with hand-checked plans

Done when: a real afternoon's sheet produces a plan Louis would follow.

## Phase 9: Prep mode, live timers, learned durations

- Prep mode: current task large, countdown into negative time, one "done" tap starts the next
- Re-sequence unstarted tasks only when a ready-by time or equipment slot is affected; otherwise "X min behind"
- Inside a service window: order kept, countdown dropped
- Record timings (service-window timings kept apart); median with recency weighting; "interrupted" tap; chef-owned active times, kitchen-owned equipment times
- Screen wake lock while prep mode is open

## Phase 10: Food safety

- Allergens through components, per variation, with where each comes from
- Products for bought-in ingredients: supplier, brand, contains / may contain, label photo, date checked; "not confirmed"; re-check on product change (FS5)
- Shelf life as kitchen house rules; "made" creates a batch and shows a day-dot label
- Critical points marked on steps with the kitchen's targets

## Phase 11: Section admin

- Product prices; yield loss; cost per batch and portion through components; GP% per menu dish; warnings
- Pars on section items; stock count screen; below-par list and stock value
- Tomorrow's sheet pre-filled from the count against pars and long-hold items
- Draft orders by supplier with cut-offs
- Waste costs; waste feeds GP, par suggestions and over-prep notes
- Goal suggestions from patterns
- "Also used elsewhere" note, with at most a prompt to tell someone (A9); test with the overlaps in `seed/dumbleton-hall.json`
- Allergen matrix export with sources and "working copy" marking
- Opening/closing checklists
- Weekly section report (PDF)

Done when: a real count of one section takes under 5 minutes and produces a draft order; a dish's GP updates when a price changes; the weekly report generates from a week of real use.

## Now: feel pass

`docs/FEEL_PASS.md`. No new features until it's done.

## Order after the feel pass (30 Nov 2026)

Phase 13, then 14, then 15. Phase 12 waits: its file-sharing half can be picked up any time, but sync waits for the DECISION 1 review (DECISIONS 65). Nothing in Phases 13–15 needs a server.

## Done: workplace marking for captures and media (30 Nov 2026)

`docs/WORKPLACE_CAPTURES.md` (DECISION 76). A correction, not a feature: tri-state marking on notes, media marks that only get stricter, no weakening by sorting or copying, conservative v14 migration. Built: schema v14, 520 tests passing. Follow-up exercise: a review screen for `workplace.review` (LEARNING.md).

## Knowledge architecture and acquisition: approved design, not scheduled

DECISIONS 75, 77–95, SPEC → Culinary knowledge (including Topic 3 organisation and retrieval, and Topic 4 literature). Not to be built until its screens and order are agreed after the remaining design topics.

## Phase 12: Sharing and sync (sync on hold)

- Share a component or dish via the share sheet, link or QR code; import one
- Reminder in the share flow to share only what's yours
- First optional sync option (decide first)

## Phase 13: Direct ingredients in dishes

Goal: a dish holds the ingredients it uses directly (watercress, butter, finishing salt) as well as its components (DECISIONS 61).

- Start by proposing the data shape for Louis to agree (CLAUDE.md: don't guess on data shape). Expected: a dish line points at either a component or an ingredient, with amount, unit, prep note and order. Compare extending `dishComponents` with adding a table, and say which keeps migration and export simplest.
- Migration: a new schema version; every existing dish–component link survives with its amount and order; older exports still import. Back up before the upgrade runs, and test the upgrade on a copy of a real export.
- Everything that walks a dish includes direct ingredients:
  - allergens (with products and "not confirmed")
  - costing and GP
  - scaling by portions
  - the dish page and editor, in the order written
  - "also used elsewhere"
  - section lists, counts and draft orders, where a direct ingredient is something the section keeps
- Adding a dish to today's sheet still adds its components; whether direct ingredients appear as "check you have" items is decided in the proposal.
- Nothing converts one-ingredient components automatically. Optionally, a review list shows one-ingredient components so the chef can turn artificial ones (e.g. "Basil" from the seed) into direct ingredients, one at a time, with undo. The seed now uses the split Louis checked (dish `lines`, components typed).
- Tests: migration, export round trip, and allergens, costing and scaling for dishes that mix both.

Done when: a dish can list "watercress, to finish" without a component, its allergens, cost and scaled amounts include it, and every existing dish looks and costs exactly as before.

## Phase 14: Desktop editing and library management

Goal: editing and tidying the library is comfortable at a desk (DECISIONS 62).

- Before building, agree how desktop and phone share data until sync exists. Each browser holds its own notebook (DECISIONS 27), so without sync the desktop is a second copy. Options: wait for the DECISION 1 review; a deliberate "move my notebook to this device" export/import with a guard against editing two copies; or something else. Also decide how workplace material is marked (DECISIONS 63).
- Wider layouts above about 900 px: library list and page side by side; edit mode beside the reading view; keyboard shortcuts for search, new, edit and save.
- Library management: change type, tags, kitchen or origin for several items at once; merge duplicate components or ingredients, moving references across; compare two variations side by side.
- Tokens: the fluid range stops at 1024 px (DECISIONS 24); add desktop layout rules without changing phone sizes.
- Phone screens are unchanged.

## Phase 15: Culinary journal

Goal: record what happened on shift and what it taught, kept apart from recipes (DECISIONS 64).

- Start by proposing the shape: probably a new note kind with a field for observation, hypothesis, confirmed finding or lesson, and links to library entries and sheet items.
- Quick entry by sorting a captured note into the journal; fuller entries after the shift.
- A hypothesis can later be marked confirmed or ruled out, keeping its history ("mackerel skin soggy: pan not hot enough?" → confirmed after testing).
- Each library page shows its journal entries; a journal list filters by kind and by what it links to.
- Lessons can feed the weekly goal suggestions.
- No required entries, nothing during service.

## Later

- Curated knowledge collections (techniques, base components) to make an empty library useful from day one. Original or licensed content only; no marketplace.
- AI: deferred by choice (DECISION 96), not in the build order. Literature importing with conventional processing (DECISIONS 92–95) isn't affected.


Home batch-cooking (multi-meal planning, freezer labels), label printing.

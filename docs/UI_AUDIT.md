# UI and UX audit (before the desktop topic)

30 Nov 2026. An assessment of the app as built (schema v14), not a redesign. Nothing here selects colours, type, navigation patterns or a component framework, and no change is authorised. Screenshots are in `docs/ui-audit/`.

Each finding is labelled:

- **Defect**: observably wrong (broken layout, misleading figure, text that breaks mid-word).
- **Friction**: works, but costs a chef taps, decisions or reading that a working chef wouldn't expect to spend.
- **Preference**: a design judgement others could reasonably disagree with.

## 1. How the screenshots were made

- The app was run from the current source (identical to the folder on your PC) in headless Chrome.
- Data: **synthetic**. The kitchen is the fictional "Example Kitchen". Its menus are adapted from the public menus in `seed/dumbleton-hall.json`, with the real workplace name replaced wherever it appears (kitchen, dish and component names). On top of those: four recipes written for the audit (pickled onion, romesco, crumpet, mushroom velouté), three inbox notes, three journal entries, a sheet of six items and a weekly goal. None of it is a real kitchen's recipe, note or record; the "House recipe · Example Kitchen" labels describe invented recipes. Nothing confidential.
- Phone: 390 × 844 CSS px (iPhone 14/15 size), drawn at 2× and stored as 780 × 1688 images. Desk: 1440 × 900 at 1×.
- Taken with the clock set to 15:30 on Monday 30 Nov 2026, so the plan shows a shift that started at 10:00.
- Regenerated on 1 Dec 2026 with the fictional kitchen name, from the same source (`03ff6a5`, schema v14). The findings below are unchanged; figures that depend on the exact minute ("330 min behind") can differ by a minute from the first set.
- Not covered: Safari on a real iPhone, larger text sizes, dark theme, VoiceOver. These need checking on your phone.

## 2. Visual inventory

| File | Route | Viewport | State |
|---|---|---|---|
| `m01-today.png` | `/` | 390×844 | Today, top: date, next service, Needs you, goal, next prep job, sheet |
| `m02-today-lower.png` | `/` | 390×844 | Today scrolled: the rest of the sheet and its five actions |
| `m03-today-needs-you.png` | `/` | 390×844 | Needs you opened as a sheet |
| `m04-capture-note.png` | `/` | 390×844 | Capture bar: typing a note |
| `m05-inbox.png` | `/inbox` | 390×844 | Inbox with four notes |
| `m06-inbox-sort.png` | `/inbox` | 390×844 | Sort sheet open on a note |
| `m07-library-dishes.png` | `/library` | 390×844 | Library, Dishes lens |
| `m08-library-components.png` | `/library` | 390×844 | Library, Components lens after tapping it |
| `m09-library-search.png` | `/library?search=1` | 390×844 | Search for "romesco" |
| `m10-dish.png` | `/library/dish/:id` | 390×844 | Dish page: Burrata |
| `m11-component.png` | `/library/component/:id` | 390×844 | Recipe reading view: Romesco sauce (ready) |
| `m12-component-lower.png` | same | 390×844 | Romesco scrolled: allergen panel |
| `m13-component-method.png` | same | 390×844 | Romesco scrolled further: method, journal |
| `m14-component-edit.png` | same | 390×844 | Romesco in edit mode |
| `m15-component-edit-lower.png` | same | 390×844 | Edit mode scrolled: ingredient preview and allergens |
| `m16-component-draft.png` | `/library/component/:id` | 390×844 | Recipe reading view: Crumpet (draft) |
| `m17-ingredient.png` | `/library/ingredient/:id` | 390×844 | Ingredient page: Red onions |
| `m18-technique.png` | `/library/technique/:id` | 390×844 | Technique page: Blanch (no notes yet) |
| `m19-plan.png` | `/plan` | 390×844 | Plan before lunch |
| `m19b-plan-beside.png` | `/plan` | 390×844 | Plan scrolled: Beside the plan, drafts as default links |
| `m20-prep.png` | `/plan/prep` | 390×844 | Prep mode |
| `m21-section.png` | `/section` | 390×844 | Section tab |
| `m22-section-list.png` | `/section/list` | 390×844 | Section list |
| `m23-menu.png` | `/menu/:id` | 390×844 | Menu: À la carte |
| `m24-journal.png` | `/journal` | 390×844 | Journal |
| `m25-journal-entry.png` | `/journal/:id` | 390×844 | Journal entry |
| `m26-settings.png` | `/settings` | 390×844 | App settings |
| `m27-more-menu.png` | `/` | 390×844 | Top bar "…" menu open |
| `m28-kitchen-picker.png` | `/` | 390×844 | After tapping the kitchen name in the top bar: nothing happens |
| `m29-sheet-add.png` | `/` | 390×844 | Add to the sheet |
| `m30-money.png` | `/section/money` | 390×844 | Money, with no prices entered |
| `d01-today.png` | `/` | 1440×900 | Today at desk width |
| `d02-library.png` | `/library` | 1440×900 | Library, nothing selected |
| `d03-library-split.png` | `/library/component/:id` | 1440×900 | Library list beside Romesco |
| `d04-component-edit.png` | same | 1440×900 | Edit mode with the reading view beside it |
| `d05-plan.png` | `/plan` | 1440×900 | Plan |
| `d06-menu.png` | `/menu/:id` | 1440×900 | Menu |
| `d07-journal.png` | `/journal` | 1440×900 | Journal |
| `d08-section.png` | `/section` | 1440×900 | Section |
| `d09-settings.png` | `/settings` | 1440×900 | Settings |

## 3. The experience as it stands

**What works.** The foundations are sound. Today gives one screen for the shift: next service, one Needs you line, the next prep job and the sheet (m01). Capture is one tap from almost anywhere and saves as you type (m04). The recipe reading view leads with yield and a clean two-column ingredient table (m11). Prep mode is large, single-purpose and readable at arm's length (m20). Undo is used instead of confirmations. The type scale, warm neutral background and single accent colour are calm. Touch targets in the main controls meet 48 px.

**What makes it feel clunky.** Mostly not styling. Four patterns account for most of it:

1. **Navigation is split three ways.** The four tabs, the "…" menu and the Section hub overlap: the waste log and weekly goal appear in both the menu and Section; Inbox appears in the menu, on Today and in Needs you; the journal and menus are reachable only from "…" (m21, m27). A chef has to remember where things live rather than see it.
2. **Pages show everything at once, in a fixed order.** The romesco page puts a long allergen-housekeeping panel between the ingredients and the method (m12), so the method starts on the third screen. The dish page opens with "amount not set" five times and an allergen warning before anything about the dish (m10).
3. **Reading and editing aren't consistently separated.** Recipes, dishes, techniques and journal entries have a reading view and Edit; ingredients, settings, the inbox sort sheet and section lists are always editable forms (m06, m17). Edit mode on a recipe repeats the reading view's ingredient table and allergen panel below the editor (m15).
4. **Desk width is the phone layout stretched.** Bottom tabs and the capture bar span 1440 px; list rows stop at about half the card's width (d01, d05, d06); Today is one long column (d01). Only library pages use the space (d03, d04).

## 4. Workflows

### Quick consultation during a shift

| Task | Path today | Taps | Where it costs |
|---|---|---|---|
| How much sherry vinegar in the romesco? | Library → search "rom" → result → read | 3 + typing | Fine. Search doesn't appear on Today; the top-bar search icon works from anywhere |
| What's step 4 of the romesco? | as above, then scroll past ingredients and allergens | 3 + two screens of scrolling | The allergen panel sits between ingredients and method (m12, m13) |
| Is the burrata dish safe for a nut allergy? | Library → Burrata → scroll | 2 + scroll | The answer is correct (not complete, never read as free of allergens) but phrased as housekeeping ("record its allergens") rather than an answer (m10) |
| What's next on my prep? | Today → Start | 1 | Good (m01) |
| Tick something off the sheet | Today → tap the circle | 1 | Good. "Draft" badges on sheet items add noise during service (m02) |
| Jot something chef said | Tap "Jot a note…" → type → Done | 2 + typing | Good. The note sheet opens from the top on a phone, far from the thumb (m04) |

### Considered organisation, off shift

| Task | Path today | Where it costs |
|---|---|---|
| Sort the inbox | Today → Needs you → Inbox → note → choose | Each note opens a sheet with its text box, the ownership control and five destination buttons, plus Delete, in one column (m06). Four notes take four round trips; no batch sorting |
| Write up a recipe | Library → + New → Components → name → Edit | The editor is one long form; the parsed preview and allergen panel repeat underneath (m14, m15). At desk width the preview sits beside it, which helps (d04) |
| Study the menu | Menu (via "…") → dish → component | The menu page and the Library's Dishes lens are near-identical lists (m07, m23); "4 to finish" doesn't say what finishing means |
| Review the journal | "…" → Journal | Entries are titled by type ("Observation") not content (m25); filter chips overflow off screen (m24) |
| Check section money | Section → Money | With no prices, every dish shows "100%" GP and "costs £0.00*" (m30) |

Approved future functionality (Library home, concepts, sources, literature, investigations) isn't assessed as missing here; section 8 shows where it will need room.

## 5. Prioritised findings

| # | Finding | Kind | Evidence | Likely cause |
|---|---|---|---|---|
| 1 | Navigation overlaps: tabs, "…" menu and the Section hub duplicate routes; Journal and Menus hidden in "…" | Friction | m21, m27 | Information architecture |
| 2 | Recipe page order: allergen housekeeping before the method; method on the third screen | Friction | m11–m13 | Page composition |
| 3 | At desk width, list rows stop at about 60 characters while their cards fill the width | Defect | d01, d05, d06 | LooseLeaf caps `li` inside `.flow` at `--measure` (60ch) for running text; Mep's list rows are `li` inside `.flow` |
| 4 | Desk width reuses the phone shell: full-width bottom tabs and capture bar, one long column | Friction | d01–d09 | No desk layout outside library pages (Phase 14 scope) |
| 5 | Segmented control labels break mid-word ("Compone nts", "Ingredient s") and a native radio dot shows after tapping | Defect | m07, m08 | Equal-width segments with too little room; input not fully hidden in one state |
| 6 | Body text hyphenates ("gar-lic", "sea-son", "re-corded") | Defect for a recipe; Preference elsewhere | m12, m13, m25 | `hyphens: auto` in `global/root.css` |
| 7 | Money shows 100% GP and £0.00 costs when no prices exist | Defect (misleading figure) | m30 | Missing data shown as a number instead of "no prices yet" |
| 8 | Reading and editing inconsistent: ingredients, inbox sort and settings are always forms; recipe edit repeats the reading view | Friction | m06, m14, m15, m17 | Screen-by-screen decisions |
| 9 | Dish page leads with five "amount not set" rows and an allergen warning; no description or photo prompt | Friction | m10 | Page composition; unfinished data shown as rows |
| 10 | Sort sheet packs editing, ownership, five destinations and Delete into one column | Friction | m06 | Sheet used as a mini-page |
| 11 | Repetition of context: the kitchen name ("Example Kitchen") in the top bar, the date line, every search result, every page's meta line | Preference leaning Friction | m01, m09, m11 | Provenance shown everywhere rather than only when it differs |
| 12 | Tapping the kitchen name does nothing; switching kitchen is inside "…" | Friction | m27, m28 | Top bar design |
| 13 | Plan opened mid-afternoon still schedules from 10:00; prep says "330 min behind" | Friction (wording and timing) | m19, m20 | DECISION 50 plans from shift start; behind-time shown raw |
| 14 | Section labels sit tight against buttons above them ("ON SHIFT" under Log waste; "USED IN" under the technique hint) | Defect (spacing) | m18, m21 | Missing flow space between a button and the next label |
| 15 | Sheets (bottom sheets) open from the top on a phone | Preference | m03, m04, m06 | `Sheet` block positioning |
| 16 | Journal entries titled by type rather than content | Friction | m24, m25 | Title choice |
| 17 | Filter chips and section chips scroll off the right edge with no cue | Friction | m22–m24, m29 | Reel without an affordance |
| 18 | Some links render as default blue underlined text (plan's draft items) | Defect (style) | m19b | Unstyled anchor in Plan |
| 19 | Library at desk width: "Select several…" and Filter float apart; empty right pane says only "Pick a dish…" | Friction | d02 | Mobile controls placed in a narrow column |
| 20 | Icon set is minimal (15 icons); most actions are text buttons, so similar actions look different across screens | Preference | m02, m21 | Small hand-drawn set in `icons.tsx` |

Findings 3, 5, 6 and 14 are CSS. The rest are layout, information architecture and content decisions that a different CSS toolkit wouldn't fix by itself.

## 6. Reusable foundations

**LooseLeaf-UI (installed, CSS and `theme.js` only).** Cascade layers (reset, global, compositions, blocks, motion, utilities); tokens compiled from `design/` into `looseleaf-tokens.css`; compositions (flow, cluster, reel, sidebar, switcher, grid, center, wrapper, frame, region, bento); blocks (button, card, field, input, textarea, select, choice, badge, alert, tabs, modal, offcanvas, table, prose, accordion, toast and more). Mep uses flow, cluster, reel, button, card, field, input and textarea heavily; it barely uses sidebar, switcher, grid, tabs, table, prose or alert, which are the ones a desk layout and long reading need.

**Mep's own CSS.** 29 block files, about 2,500 lines in all; the largest are `library.css` (310), `admin.css` (158), `sheet-list.css` (146), `method.css` (145) and `today.css` (141). 61 inline `style={{…}}` uses, mostly flow spacing tweaks.

**Mep's components** (`src/ui/components/`, 32 files). Shared and worth keeping: `Sheet`, `ScreenHeader`, `TopBar`, `TabBar`, `CaptureBar`, `UndoBar`, `SaveIndicator`, `Split`, `Controls` (`ChipChoice`, `ChipToggles`, `Segmented`, `Switch`), `Whose`, `MediaView`, `Hint`. Feature components that carry their own layout: `MethodEditor` (25 KB), `FoodSafety` (28 KB), `Scaling` (20 KB), `DishLines` (16 KB), `LibraryEditors`, `LibrarySelect`, `Variations`, `Techniques`. The patterns that recur without a shared component: the list row (`list-row`, `row-list`, ~80 uses), the reading-page header (title, meta line, back link, Edit), the section label, the empty state, and the "card of rows".

**Hooks.** `useLiveQuery`, `useAutosave`, `useEditMode`, `useWide` (900 px), `useShortcuts` (`/`, `n`, `e`, finish), `useBackLink`, `useWakeLock`. These are interaction foundations, independent of styling.

**Screens.** 24 files; `LibraryPages.tsx` (921 lines) and `Library.tsx` (810) carry most of the reading and editing UI.

## 7. Architectural alternatives

| Option | What it means | Effort | Risk | Fits Preact and local-first? |
|---|---|---|---|---|
| A. Keep LooseLeaf as is | Fix the defects; change layouts and IA within current blocks | Low | Leaves desk layout and reading patterns to app CSS | Yes |
| B. Extend LooseLeaf with Gus patterns | Add Gus-level blocks and compositions (reading page, list row, record header, panel layout, toolbar), either in Mep or upstream in LooseLeaf | Moderate | Two places to maintain if upstream | Yes |
| C. Supplement with specialist components | Keep LooseLeaf for layout and tokens; add focused, unstyled libraries where hand-building is costly (accessible menus and popovers, virtualised long lists, a document viewer later) | Moderate per component | Dependency weight; styling foreign markup | Mostly; choose Preact-compatible or framework-free ones |
| D. Selectively replace | Replace specific Mep components (Segmented, Sheet, chips) with better-built ones, own or third-party | Moderate | Inconsistency during transition | Yes |
| E. A separate design system | Adopt an established system and restyle around it | High: every screen | Most React-first systems need `preact/compat`; heavier bundles; harder for you to read and change; doesn't address findings 1, 2, 8–13 | Possible, poor fit |

**Assessment.** The evidence points at B, with C where a component is genuinely hard (menus, popovers, list virtualisation, document rendering) and D for the controls that misbehave. LooseLeaf already has the compositions a desk layout needs (sidebar, switcher, grid); Mep hasn't used them. E would cost the most and leave the information-architecture problems in place. None of this needs deciding before the design exploration; it should follow it.

## 8. Room the approved direction will need

Library home with six kinds of record (86); search results with match explanations (87); concept and source pages (77, 88); document content beside records (92–94); investigations (89); a desk sidebar (86). These all need: a consistent record header, a list row that can carry an explanation line, a reading layout with a side panel, and a predictable place for contextual actions. The current page-by-page composition doesn't yet have these as shared patterns.

## 9. Questions for design decisions

1. Should the bottom tabs stay at four, and which four? Today, Library and Plan are clear; Section is half hub, half admin. Where should Journal, Menus and Inbox live?
2. Should the kitchen name in the top bar switch kitchens, show the current place, or go?
3. On a recipe, what order do you want when consulting during service: ingredients, method, then everything else (allergens, journal, more) folded?
4. Should allergen gaps on a recipe read as an answer first ("Contains: tree nuts. Not complete: 6 ingredients unrecorded") with the housekeeping a tap away?
5. Should every record open in a reading view, including ingredients and techniques, with editing always behind Edit?
6. Do bottom sheets belong at the bottom on a phone (thumb reach), or is the top position deliberate?
7. Hyphenation: off everywhere, or kept only for narrow prose?
8. How visible should provenance be: always, or only when it differs from the current kitchen (as approved for search, 87)?
9. Should Gus grow its own icon set, or adopt an open-licence set?

## 10. Screens to prototype next

Chosen to cover the patterns, not every screen:

1. **Today** (phone): the shift at a glance, Needs you, sheet. Tests density and hierarchy.
2. **Recipe reading view** (phone and desk): Romesco. Tests reading order, layered disclosure, allergens as an answer.
3. **Recipe editing** (desk): Romesco beside its reading view. Tests the edit pattern without duplication.
4. **Library home and search results** (phone and desk): tests navigation, six kinds and match explanations.
5. **Inbox sorting** (phone and desk): tests a fast organising flow and batch work.
6. **Concept page** (desk): Emulsification, with recipes, sources and journal. Tests the knowledge layout before it's built.
7. **Navigation shell** (phone and desk): tabs, top bar, menu, desk sidebar together.

## 11. Fixes that don't need design decisions

If you want them done before the exploration, these are small and safe: findings 3 (list width at desk), 5 (segmented labels), 7 (money with no prices), 14 (spacing) and 18 (unstyled link). Hyphenation (6) needs your answer to question 7. None is authorised by this brief.

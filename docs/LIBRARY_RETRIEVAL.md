# Library organisation, retrieval and investigations (Topic 3)

Discussion document, 30 Nov 2026. Decisions from this topic are in DECISIONS 86–91 and SPEC → Culinary knowledge → Organisation and retrieval. Everything below marked **Proposed** or **New** is for discussion, not a build order. No Topic 3 implementation is authorised.

## Outcome (30 Nov 2026)

- Library home approved (86), replacing the four-lens row when a phase is authorised. Concepts and sources never go in an overflow menu. Changed from the proposal below: the last library location is kept predictably on and off shift, with an obvious way back home, rather than behaving differently on shift.
- Search approved as proposed (87): one ranked list, explanations, kind filters, explicit filters respected, provenance labelled, workplace restrictions respected.
- Investigations: a dedicated lightweight record approved in principle (89); statuses open, paused, concluded, with reopening; a workplace mark on its own question and conclusion. Schema and timing open.
- Culinary framework (90): a modest, editable starter framework of subjects, Gus's own, with stable identifiers. The headings in F are illustrative only.
- Collections (91): personal and smart collections in one area, clearly marked; derived views aren't saved unless the chef chooses.
- Study (88): continuity, not progress. Assess Recent and navigation state before storing reading history.
- Still open: framework detail, final interaction design, investigation schema, kitchen boost size, sequencing.

Labels used throughout:

- **Built**: in the app today (schema v14).
- **Approved**: agreed architecture (DECISIONS 77–85), not built.
- **Proposed**: an interaction change suggested here.
- **New**: a requirement this topic adds that nothing approved yet covers.

Examples use the Dumbleton à la carte from `seed/dumbleton-hall.json`. Its components are drafts and its sections are guesses, so the recipe content in the examples is illustrative.

## What exists today

- Library: one search box, Recent while the box is in use, and four lenses (Dishes, Components, Ingredients, Techniques) in a segmented row. Dishes is by menu and course with a menu heading that opens Show (kitchens, menus, the chef's own, everything; left kitchens marked). Filter: section, tags, collections, whose. Desktop: list beside the page, select and merge, shortcuts. **Built**
- Search (`data/search.ts`): matches names and aliases, dish descriptions, direct dish ingredients, and kitchen, attempt and journal note text. Results are grouped by kind and alphabetical, with no reason given. It doesn't read ingredient lines, steps, technique notes, variation notes or `sourceDetail`. **Built**
- Menus screen and `getMenuView` (courses, dishes, section assignments), `menuComponentsForSection`. **Built**
- Techniques: pages, variants, kitchen notes, media, "used in", mentions found in step text (`core/techniques/mentions.ts`). **Built**
- Journal: entries typed observation, hypothesis, finding, lesson; links to recipes and other records; "To test" filter. **Built**
- Collections: a filter and membership on components. **Built**
- Sources with locators, concepts, reference notes with aspects, evidence links, house practices, Done when, Storage and use. **Approved** (77–80)

## Navigation: giving concepts and sources a front door

Concepts and sources are primary entry points, so the four-lens row can't simply stay as it is. Three ways to do it:

1. **Six lenses in the segmented row.** Cheapest change. On a phone six segments don't fit at 48 px; the row scrolls and the last two (the new ones) are the ones hidden. Treats concepts and sources as equals in name only.
2. **Two groups** ("Working": dishes, components, ingredients; "Knowledge": techniques, concepts, sources). Tidy, but it builds in the split between working records and knowledge that the architecture deliberately avoids: a recipe is knowledge too.
3. **A Library home.** Search box first; under it the current menu, the six ways in as a list of large rows (each with a count), collections, open investigations, then Recent. Choosing a way in opens that list; Back returns home. One tap more to reach a list than today, none more to search.

**Proposed: 3** (approved, DECISION 86). It's the only one with room for the menu study view and investigations without another row of chips, and it keeps search as the default. The last library location is kept, with an obvious way back to home. On desktop the six ways in become a permanent left rail, giving three columns: ways in, list, page.

## A. Menu-centred exploration

Louis has just started on starters and garnish and wants to understand the whole à la carte.

**Mobile**

1. Today shows the next service. Library home shows "À la carte · on now" at the top. One tap opens the **menu study view**. **Proposed** (derived view, DECISION 84 **Approved**)
2. The view lists courses and dishes as on the menu card (**Built**: `getMenuView`). Under each dish, its components in one line: *Smoked mackerel crumpet: smoked mackerel, crumpet, horseradish, cucumber, dill*. Your section's dishes are marked, not filtered: a mark beside "Burrata", nothing hidden. **Proposed**
3. Each component shows its state in words, not scores: "no recipe yet", "draft", "photo only", "2 pending". **Built** for draft/ready; pending is **Approved** (82); photo-only is **Proposed** (82).
4. A second tab on the same view, "Across the menu", turns it round: the techniques, concepts and ingredients the menu relies on, each with the dishes that use them. Brown butter appears under *Brown butter gnocchi* and wherever else it's used; emulsification under the romesco and the crémeux. Techniques come from step mentions (**Built**); concepts from explicit links (**Approved** 77); nothing inferred from dish names. **New**
5. "Where you left off" at the top: the last thing opened from this view, and "New since you last looked" after a menu change (dishes added at changeover). No ticks, percentages or streaks. **New** (DECISION 88)
6. After the menu changes the view still opens from Menus → the old menu (**Built**: menus are kept); study notes live on the records, not on the menu, so nothing is lost.

**Desktop**: the same view in the list column with the page beside it; "Across the menu" can sit as a third column while there's width.

Taps, common path: Library → menu → dish → component (3).

## B. Concept-centred exploration: emulsification

Louis wants to understand emulsions properly, having watched a beurre blanc split.

**Mobile**

1. Library home → Concepts → Emulsification, or type "emuls" in search. **Proposed** route; concept records **Approved** (77).
2. The concept page opens on **your understanding**: a reference note with aspects the chef chooses and can rename (what it is, why it holds, what breaks it, how to rescue it). Empty aspects don't show. **Approved** (77)
3. Then **where it matters in your library**: recipes linked to it, grouped by kitchen with the current one first (romesco, crémeux, a beurre blanc from Ellenborough marked "(left)"), techniques linked to it (mounting with butter, mayonnaise method), journal entries and investigations about it. **Approved** links; grouping and order **Proposed**.
4. **Possibly related**, kept apart and clearly labelled: recipes whose steps mention a linked technique but which aren't linked themselves. One tap "Link" or "Not this". Never linked automatically. **New**
5. **Sources**: what you've cited for it (McGee, *On Food and Cooking*, with the page if you gave one). **Approved** (77)
6. Concept from a recipe: the recipe's "More about" fold lists its concepts. **Proposed**

**Desktop**: concept page in the page column; selecting a linked recipe opens it beside the concept rather than replacing it (a fourth pane is too many; the concept moves to the list column).

## C. Source-centred: McGee, *On Food and Cooking*

**Mobile**

1. Library home → Sources → McGee. **Proposed**; source records with editions and locators **Approved** (77).
2. The source page: author, title, edition, the format you hold (print, ebook), and a free-text "where I'm up to" (e.g. "ch. 11, sauces"). One optional field, not progress tracking. **New**
3. **What cites it**, ordered by locator: p. 580 → concept Emulsification (reference note); p. 612 → beurre blanc step 4 (a line credited to it). Each entry opens the record at that point. **Approved** data; the locator-ordered view **Proposed**.
4. **Your reading notes on the book itself**: journal entries linked to the source. **Built** (journal links) plus source as a link target, **Approved**.
5. Superseded by Topic 4 (DECISION 92): where the chef has imported the book, the source page also gives access to its document and content in their private library; without an import, it shows only the chef's own words and locators.

**Desktop**: the citing records list in the list column, each opening beside it, so reading along with the book is practical.

## D. Contextual search

At Dumbleton, Louis types four things in turn. The scope line under the box is always visible: *Everything · Dumbleton first*. Tapping it changes scope for this search only (temporary); the Show control on lists stays the deliberate setting. **Proposed**

Results are one ranked list with a kind label on each row and a one-line reason under it. Kind chips above the list narrow it without re-ranking. **Proposed** (replaces grouped, alphabetical results, **Built**)

| Query | First results (illustrative) | Reason shown |
|---|---|---|
| `romesco` (known house prep) | Romesco sauce · component · Dumbleton | Name |
| | Greens, romesco sauce · dish · Dumbleton | Name |
| | Note, 2 Dec · Dumbleton | "…romesco needs more sherry vinegar…" |
| `pickled shallot` (previous kitchen) | Pickled shallots · component · Ellenborough (left) | Name, plural matched |
| | Pickled onion · component · Dumbleton | Ingredient line: "banana shallots" |
| `emulsion` (concept) | Emulsification · concept | Alias "emulsion" |
| | Romesco sauce · component · Dumbleton | Linked to Emulsification |
| | Beurre blanc · component · Ellenborough (left) | Step 4: "…whisk in the butter to emulsify…" |
| `coats the back of a spoon` (method phrase) | Crème anglaise · component | Done when: "coats the back of a spoon" |
| | Mushroom velouté · component · Dumbleton | Step 3: "…until it coats the back of a spoon" |

How ranking works (deterministic, local, explainable):

- Each hit scores by **where** it matched: exact name, then name start, then alias, then a linked concept or technique, then ingredient lines, then step and Done when text, then notes and journal text. A phrase matched whole beats the same words scattered.
- The **current kitchen** adds a small boost that only reorders hits of similar strength. A name match from a left kitchen still beats a step mention at Dumbleton (the shallots above). **Settled** in the brief; the size of the boost is **Proposed**.
- Text is folded before matching: case, accents (purée/puree), simple plurals, and the chef's own aliases on concepts, techniques and ingredients. No guessed synonyms. **Proposed**
- Ties fall back to most recently opened, then A–Z.

Coverage to add: ingredient lines, steps, technique notes, variation notes, Done when and Storage and use, source names and locators, concept names and aliases. **New** (search reads them; no schema change). A library of a few hundred recipes can be searched live in memory on a phone; an index table is only worth it if that proves slow.

**Desktop**: the same list; arrow keys move through results and the page opens beside it; `/` focuses search (shortcut exists, **Built**).

## E. A named investigation

"Why does our beurre blanc split on the pass after 20 minutes?" (diagnosis).

**Mobile**

1. From a journal entry ("Split again at 7.40, held on the stove edge"), "Start an investigation from this" asks for the question only. Or Journal → Investigations → +. **Proposed**
2. The investigation page: the question; a kind the chef may pick (diagnosis, understanding, optimisation, creative development, exploration; optional, **Approved** as the brief's direction); status (open, paused, concluded); what it's about (beurre blanc, Emulsification, McGee p. 580). **Proposed**
3. **The thread**: journal entries in date order. Each stays a normal entry: it shows in the journal, on the recipe and in search on its own, and can belong to more than one investigation. **Approved** (entries usable independently)
4. **Conclusion**: written when the chef chooses; it can become a lesson entry and, if the chef says so, a change to the recipe through the normal edit (never applied automatically). **Proposed**
5. Open investigations show on Library home and on the pages they're about ("Open question: why it splits"). Nothing nags. **Proposed**

What it needs that the journal doesn't already have: a question, a status and a conclusion that belong to the whole thread, not to any single entry. See trade-offs.

**Desktop**: thread in the list column, the recipe or concept beside it; a natural place to compare attempts.

## F. Hybrid classification

Sauce vierge, as one example of a record classified five ways at once, none required:

- **Established classification**: Sauces → Warm sauces and dressings, from a chosen reference hierarchy. **New**: whether it's seeded, and from where, is an open question (DECISION 16: nothing the chef can edit is hard-coded).
- **Structural**: component type Sauce (**Built**), ingredients (**Built**), techniques from steps (**Built**), concepts (**Approved**), dishes using it (**Built**).
- **Professional context**: kitchen, section, menu, house practice (**Built**, practices **Approved** 79).
- **Personal**: tags "summer", "needs work" (**Built**).
- **Collections**: "Before chef de partie" (curated, **Built**); "Uses tomato concassé" (derived, saved search **New**).

Where each shows: structural and context on the page itself; tags and collections in "More about"; an established classification as a breadcrumb under the title ("Sauces › Warm sauces") that opens the branch. Browsing by classification is a way in from Library home only if the chef has set one up. **Proposed**

A derived collection is a saved search or filter: it updates itself and can't be edited item by item. A curated collection is a list the chef keeps. Both show the same way; the derived one says what it's made from. **Approved** in principle (brief), interaction **Proposed**.

## Trade-offs

- **One ranked list or grouped results.** Ranked is better for mixed queries (a phrase that hits steps, notes and concepts at once) and lets match reasons carry the weight. Grouped is quicker when you know the kind. Kind chips give the second without losing the first.
- **Kitchen boost size.** Too strong and previous kitchens vanish from view; too weak and Dumbleton's own romesco sits below Ellenborough's. A boost that only reorders within one match strength avoids both and is easy to explain.
- **Library home costs a tap** to reach a list. Remembering the last list during a session recovers it for service use.
- **Investigations as a record or as a collection of entries.** A collection with a name could carry the thread, but status and conclusion would have nowhere to live, and collections are meant for recipes. A small record (question, kind, status, conclusion, links) keeps entries independent and adds one table and one export entry. The journal-only alternative (a "question" entry type that others link to) needs no new table but puts a status on an entry type that doesn't otherwise have one.
- **Seeded classifications** help a new library feel organised but impose one tradition's categories; an empty hierarchy the chef builds is honest but slow. A one-off optional import of a starter hierarchy, fully editable, sits between.
- **"Possibly related" suggestions** help discovery but risk clutter; keeping them in their own labelled block on concept pages only limits the risk.

## What this asks of the data (none authorised)

- Search coverage and ranking: no schema change.
- Menu study view, "Across the menu", "where you left off": derived; "last looked" is a setting.
- Concepts and sources: already in the approved preliminary schema (77).
- Investigations: one new table if chosen.
- Derived collections: a saved query on the existing collection record.
- Established classification: a hierarchy, likely an editable list with parents (`ListValue` has no parent today).

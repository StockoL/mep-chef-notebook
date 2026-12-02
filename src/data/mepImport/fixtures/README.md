# Historical Mep backup fixtures

Synthetic Mep backups (`mep-export` format 1), one for each Mep database schema version from 1 to 14. They're the input for Gus's Mep import (GUS_MIGRATION) and its compatibility tests. Made at C0, 1 Dec 2026.

**Everything here is synthetic.** The kitchen is the fictional "Example Kitchen" (docs/gus/DEVELOPMENT.md §6). No real notebook, workplace or person is in these files. Real backups never go in the repository.

## How they were made

Each fixture was written by **the Mep code of its own schema version**, not by relabelling a current backup.

1. For schema version *n*, take the **last commit at that version**. That's the parent of the first commit at *n*+1; for v14 it's the tag `mep-baseline-2026-12`.
2. Check it out in a temporary detached worktree.
3. Run [`tests/mep-fixtures/generate-fixture.ts`](../../../../tests/mep-fixtures/generate-fixture.ts) as a test there:
   - It builds a small notebook through **that version's own data functions**, using an in-memory database.
   - It then calls that version's own `exportData`.
4. Features that version didn't have are skipped and recorded, never faked.

Regenerate with [`tests/mep-fixtures/generate.ps1`](../../../../tests/mep-fixtures/generate.ps1), from PowerShell. Regenerating changes ids and timestamps, so the bytes change too.

**Exception: schema v1.** Phase 1 had the database and backup layer but no data functions. So the v1 fixture writes rows in the exact v1 shape, taken from `types.ts` at that commit, through the v1 database:

- a kitchen;
- a section;
- a service with its single time window stored on the row;
- a service with no times.

Those are the rows the v2 upgrade rewrites.

Each `*.manifest.json` records the following:

| Field | What it holds |
| --- | --- |
| `schemaVersion` | The schema version |
| `sourceCommit` | The source commit |
| `exercised` | What was exercised |
| `notAvailableAtThisVersion` | What was skipped, with the reason |
| `counts` | Row counts per table |

## Provenance and coverage

The generator attempts 26 features. The counts below are features exercised out of those 26.

| File | Schema | Source commit | Exercised | Upgrade fixes the file contains rows for |
| --- | --- | --- | --- | --- |
| `mep-v01-synthetic.zip` | 1 | `f33f988` | 1 / 26 (v1-shaped rows) | v2 services (single window and no times), kitchens, sections |
| `mep-v02-synthetic.zip` | 2 | `8ee8847` | 13 | v4 steps (including one with readings on the step), v5, v10, v11, v12, v13, v14 |
| `mep-v03-synthetic.zip` | 3 | `a81adc8` | 15 | As v2, plus a sheet with a paper photo (v14) |
| `mep-v04-synthetic.zip` | 4 | `326697c` | 15 | v5, v10–v14 |
| `mep-v05-synthetic.zip` | 5 | `f3316e9` | 21 | v9 menus, v10 assignment linking, v12, v14 fork restore |
| `mep-v06-synthetic.zip` | 6 | `8e325a4` | 22 | As v5, plus a product label photo (v14) |
| `mep-v07-synthetic.zip` | 7 | `33d77c6` | 22 | As v6 |
| `mep-v08-synthetic.zip` | 8 | `a425e3d` | 22 | As v6 |
| `mep-v09-synthetic.zip` | 9 | `6628cff` | 22 | v10–v14 |
| `mep-v10-synthetic.zip` | 10 | `7ddfcb8` | 23 | v11 (`[]` becomes not recorded), v12–v14 |
| `mep-v11-synthetic.zip` | 11 | `c30a81b` | 23 | v12–v14 |
| `mep-v12-synthetic.zip` | 12 | `35f1179` | 23 | v13, v14 |
| `mep-v13-synthetic.zip` | 13 | `eef7723` | 24 | v14 |
| `mep-v14-synthetic.zip` | 14 | `a99a7c5` (tag `mep-baseline-2026-12`) | 24 | Current shape |

**Structural cases** (from v5 onwards unless stated otherwise):

- Preparations and formulations:
  - components with lines, steps and a base yield;
  - a component used inside another (stock in romesco);
  - "salt to taste" as an unquantified line.
- Ingredients:
  - an ingredient with count weights;
  - allergens recorded as `['milk']`, and as `[]`.
- Dishes:
  - a dish with component lines;
  - an ingredient used directly on a dish (v10+);
  - an own dish with no kitchen;
  - a dish plating photo.
- Menus and sections:
  - a priced menu with days;
  - a section assignment;
  - an **orphan** assignment: its component isn't on the dish, so it has no dish line from v10.
- Notes:
  - inbox, kitchen and attempt notes;
  - a photo note;
  - a resolved journal hypothesis (v13+).
- Sheets:
  - a sheet with one item done;
  - a sheet entered from a paper photo (v3+).
- Products: a product with a label photo (v6+).
- Variations:
  - a fork of a house recipe;
  - a book variation with a source;
  - an idea variation.
- A weekly goal.

**Not covered yet.** Add these before Gus's import claims full compatibility:

- Operational tables:
  - waste;
  - stock counts and order drafts;
  - checklist runs;
  - events;
  - timings and part runs;
  - batches.
- Library extras:
  - technique variants and kitchen notes;
  - word-list entries;
  - collections.
- Media and sections:
  - voice (audio) media;
  - merged or hidden sections.
- Workplace review: notes already marked under v14 rules.
- Real-world scale: these files are about 1–13 KB. A real backup is around 2.3 MB.

All timestamps are from the generation date, not the historical period.

## Status

| | State |
| --- | --- |
| **Generated** | 14 of 14, each with its own version's code |
| **Verified with Mep** | 14 of 14. [`tests/mep-fixtures/verify-with-mep.ts`](../../../../tests/mep-fixtures/verify-with-mep.ts) imported each file into a fresh in-memory database with Mep at the baseline (schema v14). Results are in [`verified-with-mep-v14.json`](verified-with-mep-v14.json), 51–65 checks per file. |
| **Gus compatibility tests** | **Not implemented.** Gus's Mep import doesn't exist yet. Its tests (GUS_MIGRATION) consume these files from the import slice onwards. |

The Mep verification checked the following for each file:

- **Archive**: the format; the schema version; every media file present and non-empty; no stray files.
- **Import**: every original row kept by id. The only additions were built-ins, which are expected: built-in techniques, method templates and list values seeded once when importing a notebook from before techniques existed.
- **Upgrade fixes**: each fix that applies did its job. In order:
  - v2 service windows;
  - v4 step parts, including readings moved into a part;
  - v5 unit weights;
  - v9 menu days;
  - v10 dish-line fields, assignment linking, and the orphan kept with no line;
  - v11 `[]` becomes not recorded before v11 and stays "none" after;
  - v12 workplace booleans;
  - v13 and v14 note fields;
  - v14: older notes "not known", label and paper-sheet photos workplace, and forks of workplace recipes workplace again.
- **Media**: blobs restored at their original sizes.
- **Round trip**: today's export, then import again, gives the same data.

## The states fixture (`mep-v14-states-synthetic.zip`)

It is derived from `mep-v14-synthetic.zip` by [`tests/mep-fixtures/make-states-fixture.ts`](../../../../tests/mep-fixtures/make-states-fixture.ts) (`node tests/mep-fixtures/make-states-fixture.ts`). The generator is deterministic: fixed ids, timestamps and zip dates. It adds three recipes, in Mep v14's exact row shapes, in states real Mep data can hold but the Mep-made fixture doesn't:
- **Pickled shallots**: a house recipe with no versions;
- **Brown butter**: two versions and no current version recorded;
- **Smoked tomato**: recorded as an idea, with a current version.

Unlike the others, it was **not written by Mep's own code**. It's used by the fixture pipeline test, `inForceImport.test.ts` and `e2e/library-states.spec.ts` (D122).

## The showcase fixture (`mep-v14-showcase-synthetic.zip`)

Substantial synthetic recipes for the S1.1 design review, derived from `mep-v14-synthetic.zip` by [`tests/mep-fixtures/make-showcase-fixture.ts`](../../../../tests/mep-fixtures/make-showcase-fixture.ts). The generator is deterministic. It's "Example Kitchen" only, with no real recipe, workplace or person. It covers:
- long methods;
- nested preparations (jus on stock, short rib on jus, glaze on dashi);
- hollandaise in two formulations (house, and "Mine" with no kitchen);
- a recipe without a yield, lines without quantities, and an ingredient with allergens not recorded.

Like the states fixture, it was **not written by Mep's own code**. It runs through the fixture pipeline test.

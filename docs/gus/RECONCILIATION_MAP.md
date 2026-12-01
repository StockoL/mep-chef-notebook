# Gus: documentation reconciliation map

**Status**: prepared 1 Dec 2026; C0 authorised the same day. What C0 applied is marked **Applied at C0**. The `gus` branch items (§3, §4, §6 steps 7–10) were **applied on `gus` at C0**; `main` doesn't carry them.

This map lists what needs to change outside `docs/gus/` so that the canonical documentation is consistent with the approved Gus architecture. It also says **where** each change belongs:

| Where | Meaning |
| --- | --- |
| **main** | Safe for the working Mep app; changes nothing in its rules |
| **gus** | Applied only on the reconstruction branch, so Gus rules are never imposed on Mep |
| **local** | Files that are git-ignored and live per worktree |

Mep's active development instructions on `main` aren't rewritten (directive §76).

## 1. `docs/GUS.md` (product requirements)

Approach: GUS.md stays the record of product intent. The directive amends some of its statements. Rather than rewrite the brief, add a status block and short notes where the directive changed or sharpened a requirement.

| Where | Prepared change |
| --- | --- |
| Top (after the title) | Status block: "Approved product requirements, 1 Dec 2026, as amended by `docs/gus/GUS_ARCHITECTURAL_APPROVAL.md`. Architecture: `docs/gus/`." |
| §6 Branching | Note: "Approved: D108, D109. Separate origin mandatory; C0 sequence in GUS_ROADMAP §3." |
| §23 Scaling | Note: "Amended: lines may depart from proportional scaling (fixed, adjust, not scalable); no classification required (D102)." |
| §37, §42 Voice and evidence | Note: "Amended: originals kept by default; optimised derivatives for display (D114)." |
| §45 Drafts | Note: "Amended: drafts take part in cross-device continuity; sync never adopts (D101)." |
| §64–66 Literature | Note: "Initial-release capabilities: D115." |
| §74, §113 Continuity | Note: "Amended: seamless, explicitly enabled, end-to-end encrypted continuity is an initial-release requirement (D116); encrypted continuity is a separate permission from other disclosure (D112)." |
| §116–119 Roadmap and release | Note: "Initial release = complete agreed scope, not an MVP (D108). Professional trial and promotion: D120." |
| §120–123 Planning task | Note: "Completed 1 Dec 2026; outputs in `docs/gus/`." |

**Where**: main *or* gus. These are documentation notes that impose no rule on Mep. Recommended for **main**, in the same commit that starts tracking GUS.md at C0 (§5).

## 2. Mep canonical documents on `main`

These are left as they are on `main`, apart from optional fixes to stale lines that are wrong for **Mep itself**:

| Document | Optional fix on main | Reason |
| --- | --- | --- |
| `SPEC.md` → Kitchens | Remove "Where are you today?", the usual section and covering two sections | Superseded by DECISION 48 |
| `SPEC.md` → Capture inbox | The capture bar shows on Today, Plan, Section and Inbox only; waste isn't captured there | DECISIONS 48, 56 |
| `SPEC.md` → Data model | "No kitchen" is a built-in record, not `null` | DECISION 30 |

The spec title "Mep: Product Spec" stays on main: Mep is still the product there.

## 3. Development instructions: `docs/gus/DEVELOPMENT.md` (tracked) and the worktree's `CLAUDE.md` (local)

C0 authorisation §3 requires the approved development governance to be version-controlled. This project keeps every `CLAUDE.md` git-ignored (your rule "No Claude files in git").

**Chosen arrangement** (the simpler one to maintain):
- **`docs/gus/DEVELOPMENT.md`, tracked**, is the canonical Gus development instructions. **Applied at C0.**
- The `gus` worktree's local `CLAUDE.md` is a short pointer to it, plus machine-local notes. It's created at C0 and stays ignored.
- If the two ever disagree, `DEVELOPMENT.md` wins.
- `main`'s `CLAUDE.md` (Mep's instructions) is unchanged.

## 4. `docs/DECISIONS.md`

**main**: unchanged. Mep's decisions stay authoritative for Mep.

**gus** (**applied at C0** on the branch): keep every Mep decision and add explicit supersession notes **without rewriting history**:

1. Under `## Settled`, add a short note: "From 1 Dec 2026, decisions for Gus are recorded in `docs/gus/GUS_DECISIONS.md` (D97–D120). Mep decisions below are kept as history; where a Gus decision supersedes or amends one, it's noted on that row."
2. Append to the affected rows only, in the existing style ("**Amended by 74:** …"):

| Rows | Note to append |
| --- | --- |
| 1, 65 | "**Superseded for Gus by D97, D116.**" |
| 17, 18 | "**Replaced for Gus by D99.**" |
| 20, 31 | "**Amended for Gus by D108.**" |
| 22, 74 | "**Amended for Gus by D98.**" |
| 24 | "**Replaced for Gus by D103.**" |
| 27 | "**Amended for Gus by D109: Mep's address unchanged; Gus on its own origin.**" |
| 34, 41, 42 | "**Extended for Gus by D102.**" |
| 46 | "**Replaced for Gus by D100.**" |
| 5, 39, 45 | "**Amended for Gus by D101.**" |
| 48, 56, 58, 86 | "**Navigation replaced or amended for Gus by D104.**" |
| 50, 51 | "**Amended for Gus by D105.**" |
| 63, 72, 76 | "**Extended for Gus by D112** (76's note model: D111)." |
| 71 | "**For Gus: D110.**" |
| 73, 75, 89 | "**Amended for Gus by D106.**" |
| 92–95 | "**Initial-release capabilities for Gus: D115.**" |
| 96 | "**Narrowly amended for Gus by D107.**" |

3. Under `## Open`, close the items that GUS_DECISIONS §4 and §5 now settle or reassign, and point to them (each item keeps its text, with a "For Gus:" note):
   - "How workplace material is marked";
   - the sync review under 65;
   - "Product name";
   - "Knowledge architecture: final schema…";
   - the Topic 3 and Topic 4 items.

**Why not copy D97–D120 into DECISIONS.md**: one register per product avoids two diverging copies. The pointer and the per-row notes make supersession explicit (directive §73).

## 5. Tracking and ignore rules (P-17; applied at C0)

| File | Prepared change | When |
| --- | --- | --- |
| `.gitignore` | Remove the pending line `docs/GUS.md`, so GUS.md is tracked once reviewed (§7) | C0, on main |
| `.gitignore` | Add `mep-export-*.zip` and `**/real-backups/` so real notebook backups can't be committed (directive §43) | C0, on main |
| `docs/GUS.md` | Track it, with the §1 status block and notes. **Applied at C0** | C0, on main |
| `docs/gus/*` (including `GUS_ARCHITECTURAL_APPROVAL.md` and this file) | Track them | C0, on main |
| `docs/AI_INTEGRATION.md`, `docs/UI_AUDIT.md`, `docs/ui-audit/` | Track them after review (§7) | C0, on main |

## 6. Proposed C0 execution sequence

Each step waits for C0 authorisation. Commits are grouped by topic. No Claude attribution, per CLAUDE.md.

1. **Read-only check**: `git status`. Confirm that only the expected pending changes exist (§8 of the completion report).
2. **Privacy review sign-off** (§7). You decide on the UI-audit screenshot caveat.
3. **Commit pending Mep design documents on main, in groups**:
   1. Topic 4 and Topic 5 decisions: `DECISIONS.md` (92–96) with the matching `SPEC.md`, `BUILD_ORDER.md`, `LIBRARY_RETRIEVAL.md` and `LITERATURE_IMPORT.md` edits, plus `docs/AI_INTEGRATION.md`. If the hunks separate cleanly, split them into Topic 4 and Topic 5.
   2. The UI audit: `docs/UI_AUDIT.md` and `docs/ui-audit/`.
   3. The Gus brief and architecture: `.gitignore` (§5), `docs/GUS.md` (with its status block), `docs/gus/`.
   4. Optional: the stale-line fixes to `SPEC.md` (§2).
4. **Verify**: `npm test`, `npm run typecheck`, `npm run build` on main. Record the results.
5. **Notebook backup**: export from Mep on the live device, then re-open the backup and check it (Mep's importer on a scratch profile, or the rehearsal script). Store it outside the repository. Keep it separate from the Git tag (directive §53).
6. **Tag** `mep-baseline-2026-12` on the main commit from step 3 (**local at C0; pushing waits for approval**). Push `main` only if you choose to; pushing deploys Mep's docs-only changes, which is harmless.
7. **Fixtures**: generate Mep backups for schema versions 1–14, each with that version's own code, as synthetic data, committed on `gus` (`src/data/mepImport/fixtures/`).
8. **Hosting**: evaluate the options (GUS_ARCHITECTURE §2) and present them for approval (`HOSTING_OPTIONS.md`). **No service is set up yet.**
9. **Branch and worktree**: `git branch gus mep-baseline-2026-12`, then `git worktree add ../mep-chef-notebook-gus gus`.
10. **On `gus`**: apply §4 (DECISIONS.md notes), create the worktree's local `CLAUDE.md` (§3), and commit the fixtures from step 7.
11. **Stop.** Report C0 and propose S0.

## 7. Privacy review summary (1 Dec 2026)

| Item | Finding | Recommendation |
| --- | --- | --- |
| `docs/GUS.md` | No workplace material or contact details. The personal purchase wording in §66 was **generalised at C0** (the technical requirement is kept) | Tracked at C0 |
| `docs/gus/*` | No names or content from the real notebook; generic examples only ("Chef Tom" is the placeholder from Mep's code comments). Mentions one real backup's size (2.3 MB, 3 photos) | Fine to track |
| `docs/UI_AUDIT.md` | States that the data is the public Dumbleton seed plus four recipes invented for the audit; nothing confidential | Fine to track |
| `docs/ui-audit/` (40 screenshots) | **Regenerated at C0** with the fictional "Example Kitchen". The real workplace name was replaced everywhere it appeared (kitchen, dish and component names), and every screenshot was checked to contain no real workplace name. UI_AUDIT.md marks the data as synthetic | Tracked at C0 |
| `docs/AI_INTEGRATION.md` | Design discussion; no workplace material found by a name scan | Fine to track after your read-through |
| Real backups | One real backup copy exists **outside the repository** (scratchpad), never committed | Add the ignore rules in §5 |
| Migration reports | None exist yet | Real-data reports stay local (GUS_MIGRATION §12) |

## 8. Contradictions and points needing your attention

1. **Testing versus production database at promotion**: *resolved by C0 authorisation §1.*
   - The trial runs at the **intended production origin** with the `gus` database. That origin is resolved before S10c.
   - `gus-test` is for disposable engineering testing and rehearsals.
   - `gus-preview` is for ephemeral previews.
   - Applied in GUS_ARCHITECTURE §2, GUS_MIGRATION §13, GUS_ROADMAP S10c and S11, and GUS_DECISIONS (D109, D120, O-1).
2. **CLAUDE.md is per worktree and untracked**: *resolved* by `DEVELOPMENT.md` (§3).
3. **"One filled action per screen"**: Mep's rule still governs `main`. D103 relaxes it for Gus only.
4. **The audit screenshot caveat**: *resolved by C0 authorisation §2.* The screenshots were regenerated with the fictional "Example Kitchen", and UI_AUDIT.md marks the data as synthetic.
5. **No contradiction found** between the directive and GUS.md's product requirements.


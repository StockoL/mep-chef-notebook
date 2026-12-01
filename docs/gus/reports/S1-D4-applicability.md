# S1 D-4: Personal practice, distinct from disclosure restriction

**Status**: *Approved 1 Dec 2026 and implemented* as **D123** (schema v3). The interim reading `restriction === 'personal'` is removed. Deviations from this proposal are listed in §8.

## 1. The question

Tier 4 of D100 needs to know whether a formulation is part of the chef's **personal culinary practice**: the one they use wherever no current-kitchen formulation applies. Today that is read from `restriction`, which says what may be **disclosed**. The two differ in both directions:
- A formulation can be the chef's own practice and still carry a workplace restriction inherited from its sources. Example: the chef's version of a house sauce, derived from the workplace recipe.
- A formulation can be unrestricted and not be the chef's practice. Examples: a classical reference kept for study, or a published recipe.

Gus doesn't establish legal ownership. Neither field may be described as ownership.

## 2. Can existing fields express it?

| Field | What it says | Can it say "personal practice"? |
| --- | --- | --- |
| `kitchenId` | Kitchen association and historical context | **No.** `null` covers both "the chef's own, used anywhere" and "not recorded", as with a reference, a published recipe or Mep's "No kitchen". A formulation the chef uses as their own *and* associates with a kitchen can't be expressed |
| `sourceRefs`, `derivedFrom` | Provenance and derivation: where it came from | **No.** Where something came from says nothing about whether the chef uses it as their practice. A personal formulation can derive from a workplace one (D-4's own example) |
| `labelIds` | Descriptive only | **Not allowed.** Labels never decide anything (D99) |
| `development` | Established or experimental | **No.** It's an independent dimension: an established reference isn't personal practice |
| `restriction` | Disclosure | **Not allowed** by the D-4 decision |

**Conclusion**: a separate dimension is needed.

## 3. Proposed representation

The simplest that keeps the distinction: one field on `Formulation`.

```ts
/** Part of the chef's personal culinary practice: used where no current-kitchen formulation applies (D100 tier 4).
 *  true = recorded as personal practice; false = recorded as not (a reference, a study, another's); null = not recorded.
 *  Not ownership, not a disclosure rule, not a rights statement. */
personalPractice: boolean | null;
```

- **Tier 4** reads `personalPractice === true`, plus the eligibility rules. `restriction` is no longer read by resolution at all.
- **`restriction` is unchanged**: same values (`workplace | personal | unknown`), same propagation, same `canDisclose` gates. Its documented meaning narrows to **disclosure restriction**. Its value `personal` keeps its stored spelling (no data migration), but the interface calls it "Not workplace material" instead of "Your own".
- **Kitchen association is unchanged**: `kitchenId` remains tier 2's applicability to a kitchen.
- **Independence rules** (added to D99):
  - Setting `personalPractice` never changes `restriction`, never authorises transferring workplace material, and never alters `sourceRefs` or `derivedFrom`.
  - Copies and derivations inherit restriction as now. `personalPractice` is set by the chef, and a copy made "as my own" sets it explicitly, keeping the strictest restriction.
- **Published-source rights stay separate**:
  - `restriction` says nothing about a publisher's rights, and nor does `personalPractice`.
  - Rights belong to the `Source` (a future `Source.rights`, with literature in S7 and S8). Nothing is proposed for it now.
  - Neither field may be used as a proxy for rights.

## 4. Migration consequences

| Area | Consequence |
| --- | --- |
| Schema | **v3**: `personalPractice` on formulations, not indexed. The upgrade sets `null` on existing rows; nothing is inferred. A shared row fix (`fixRowsV3`) is used by the Dexie upgrade and by restoring a v2 backup, which `restoreBackup` currently restores as-is |
| Backup format | Tables stay generic; format version unchanged. Restoring a backup from schema 2 applies the v3 row fix |
| Mep import | Mep's `source: 'mine'` → `personalPractice: true`: the chef recorded it in Mep as "Mine", a statement about their practice, not about disclosure or rights. `house`, `book`, `idea` and unrecorded → `null`: Mep didn't establish it, so nothing is invented. Mep's `workplace` mark keeps mapping only to `restriction`, exactly as now |
| Restrictions | No change to any restriction value, rule or check. `verifyRestrictions` is unchanged. A new test asserts that `personalPractice` never loosens anything |
| Your rehearsal | The one recipe recorded as "Mine" keeps resolving through tier 4 in both kitchens. **No change in resolution.** If you prefer that `mine` not be mapped (all `null`), it becomes unresolved in both kitchens, with Mep's pick as the suggestion (2 resolutions change) |
| Interface | The formulation card shows "Your own practice" when `true`. Restriction wording drops ownership language: "Your own" → "Not workplace material"; "Whose it is isn't known yet" → "Workplace status not known yet"; the import flags "Check whose recipe this is" → "Check whether this is workplace material". Setting the field is an S2 editing control, and S1 shows it read-only |

## 5. Decisions affected

- **D99**: the dimensions become
  - disclosure restriction;
  - personal practice;
  - kitchen association and historical context;
  - provenance;
  - derivation;
  - development state;
  - descriptive labels.

  "Ownership" is removed, and the statement that Gus does not establish legal ownership or publication rights is added.
- **D100**: tier 4 reads `personalPractice === true`, and the interim reading is removed.
- **D112**: restriction is disclosure only. Personal practice never loosens or overrides it, and neither authorises workplace transfers.
- **GUS_ARCHITECTURE**: §4.1 (field table: `restriction` "Ownership and disclosure" → "Disclosure restriction"; add `personalPractice`); §4.2 (fix the contradictory rows "A personal formulation is restricted" → "A formulation of personal practice is workplace-restricted: allowed"; add rights row); §4.4 (tier 4); §7.4 (meaning of `personal` as a restriction value).
- **GUS_MIGRATION**: §4.2 (the `mine` mapping), §5 (restriction unchanged), §10 (report wording).
- **The approval's** P-2 item "Ownership and disclosure restriction" is superseded by "Disclosure restriction" and "Personal practice".

## 6. Future implications

- **S2 editors**: one control, "Part of my own practice", with three states. It needs no confirmation of entitlement, because it asserts nothing about disclosure.
- **Contexts beyond the kitchen** (O-7): personal practice is the context-free fallback. Menu, section or service contexts slot in before tier 2 without touching it.
- **Sync** (D121): an ordinary field under the record's version vector. A merge conflict is reported, never resolved by restriction.
- **Sharing and publishing**: unchanged. They read `restriction` and, later, `Source.rights`; never `personalPractice`.
- **Alternative considered**: a richer `applicability: { personal, kitchens[] }`. It would duplicate `kitchenId` and is not needed now. If several kitchen associations are ever wanted, `kitchenId` can grow into such a list then.

## 7. Fixtures once approved

- A personal-practice formulation keeps an inherited workplace restriction and resolves in tier 4 (the `it.todo` in `inForce.test.ts`).
- An unrestricted reference (`personalPractice: false`) never resolves in tier 4.
- `null` never resolves in tier 4.
- Restriction is unchanged by every `personalPractice` value.
- Import: `mine` → `true`, others `null`, restrictions identical.
- Restore of a schema 2 backup.

## 8. As implemented (1 Dec 2026)

- **Field and resolution**: as proposed. Tier 4 reads `personalPractice === true` with D122's eligibility.
- **Row fix**: `src/data/rowFixes.ts → fixFormulationV3`, shared by the Dexie v3 upgrade and `restoreBackup` through `upgradeRows`. It's named per table, not `fixRowsV3`.
- **Editing**: `src/data/culinary.ts → setPersonalPractice`, an ordinary record update with no revision. There's no interface control until S2, as proposed.
- **Interface wording**:
  - the card shows "Your personal practice" or "Not your personal practice", and nothing when not recorded;
  - the card's fallback name is "Your practice", not "Your own";
  - the restriction reads "Not workplace material" or "Workplace status not known yet";
  - Mep's category reads "Recorded in Mep as “Mine”".
- **Not changed**: `canDisclose` (a test asserts that it never reads `personalPractice`); restriction values and propagation.
- **No other deviations.**

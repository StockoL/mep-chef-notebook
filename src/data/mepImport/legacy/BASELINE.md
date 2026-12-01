# Frozen Mep compatibility code

Copied from Mep at tag `mep-baseline-2026-12`, commit `a99a7c55f4e7951175aff87338319119330e53a1` (schema v14), as GUS_MIGRATION §2 requires:

| File | Mep source | Changed |
| --- | --- | --- |
| `migrations.ts` | `src/data/migrations.ts` (`ROW_FIXES`, `upgradeRow`, `linkAssignmentsToLines`, `markWorkplaceV14`) | Only the `TableName` type import |
| `dishKitchens.ts` | `src/data/dishKitchens.ts` (`inferDishKitchens`, used by Mep's v8 upgrade and import) | Only the type imports |
| `readMepExport.ts` | Mep's `importData.ts → readExport` checks, and the order it applies the fixes in | Rewritten for Gus: same checks and order, returns rows instead of writing Mep's database |

**Never edit the fixes.** If Mep changes its schema or backup meaning in a maintenance fix, compatibility is updated deliberately: new fixtures, a new frozen copy and a new supported range (GUS_MIGRATION §2).

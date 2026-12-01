// Copied into a temporary worktree at mep-baseline-2026-12 (as src/zz-expectations.test.ts) and run
// with Mep's own code: imports a fixture backup into Mep's database (fake-indexeddb), then records
// what Mep says about it, for Gus's semantic verification (GUS_MIGRATION §9). Synthetic data only.
import 'fake-indexeddb/auto';
import { readFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';

type Fn = (...args: unknown[]) => unknown;

it('records Mep’s answers', { timeout: 60000 }, async () => {
  const { db } = (await import('./data/db')) as unknown as { db: { table: (n: string) => { toArray: () => Promise<Record<string, unknown>[]> } } };
  const { importData } = (await import('./data/importData')) as unknown as { importData: Fn };
  const library = (await import('./data/library')) as unknown as Record<string, Fn>;
  const allergens = (await import('./data/allergens')) as unknown as Record<string, Fn>;
  const costing = (await import('./data/costing')) as unknown as Record<string, Fn>;
  const scaling = (await import('./core/scaling/scaling')) as unknown as Record<string, Fn>;

  await importData(new Uint8Array(readFileSync(process.env.FX_IN!)));
  const kitchens = (await db.table('kitchens').toArray()).filter((k) => k.id !== 'none').map((k) => String(k.id));
  const components = await db.table('components').toArray();
  const dishes = await db.table('dishes').toArray();
  const lines = await db.table('lines').toArray();
  const summary = (a: Record<string, unknown>) => ({
    contains: (a.contains as { allergen: string }[]).map((c) => c.allergen),
    mayContain: (a.mayContain as { allergen: string }[]).map((c) => c.allergen),
    complete: a.complete,
    empty: a.empty,
    unconfirmed: (a.unconfirmed as string[]).length,
    notRecorded: (a.notRecorded as string[]).length,
  });

  const out: Record<string, unknown> = { kitchens, components: [] as unknown[], dishes: [] as unknown[] };
  for (const kitchenId of kitchens) {
    for (const c of components) {
      const inUse = (await library.getVariationInUse!(c.id, kitchenId)) as Record<string, unknown> | undefined;
      const a = (await allergens.componentAllergens!(c.id, kitchenId)) as Record<string, unknown>;
      const cost = (await costing.componentCost!(c.id, kitchenId)) as { batch: number; perUnit: number | null; missing: string[] };
      const versionLines = inUse?.currentVersionId ? lines.filter((l) => l.versionId === inUse.currentVersionId).sort((x, y) => Number(x.order) - Number(y.order)) : [];
      const scaled = versionLines.map((l) =>
        l.quantity === null ? null : ((scaling.scaleAmount!(l.quantity, l.unit ?? 'each', 2) as { amount: number; unit: string } | null) ?? null),
      );
      (out.components as unknown[]).push({
        kitchenId,
        componentId: c.id,
        variationInUse: inUse?.id ?? null,
        allergens: summary(a),
        cost: { batch: cost.batch, perUnit: cost.perUnit, missing: cost.missing.length },
        scaledTimes2: scaled.map((s) => (s ? { amount: s.amount, unit: s.unit } : null)),
      });
    }
    for (const d of dishes) {
      const a = (await allergens.dishAllergens!(d.id, kitchenId)) as Record<string, unknown>;
      const cost = (await costing.dishCost!(d.id, kitchenId)) as { perPortion: number; missing: string[] };
      (out.dishes as unknown[]).push({ kitchenId, dishId: d.id, allergens: summary(a), cost: { perPortion: cost.perPortion, missing: cost.missing.length } });
    }
  }
  writeFileSync(process.env.FX_OUT!, JSON.stringify(out, null, 2) + '\n');
});

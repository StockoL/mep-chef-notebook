/**
 * The 14 historical fixtures (schemas 1–14, each made by its own Mep version)
 * through read → normalise → map → verify restrictions → stage → verify
 * (GUS_MIGRATION §11, C3 rehearsal in CI). Expectations match the scope
 * implemented so far: every source row accounted for, implemented mappings
 * verified, unimplemented ones named as temporary legacy.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { readMepExport } from './legacy/readMepExport';
import { mapMepV14, MAPPED_IN_S1 } from './map';
import { verifyRestrictions } from './restrictions';
import { verifyCandidate, writeCandidate } from './stage';
import { ensureNotebook } from '../records';
import type { GusDatabase } from '../schema';
import { emptyDatabase, freshDatabase } from '../testing';

const dir = join(__dirname, 'fixtures');
const fixtures = readdirSync(dir).filter((f) => /^mep-v\d\d(-states|-showcase)?-synthetic\.zip$/.test(f)).sort();

const opened: GusDatabase[] = [];
afterEach(async () => {
  await Promise.all(opened.splice(0).map((db) => db.delete()));
});

describe.each(fixtures)('%s', (file) => {
  it('imports within S1’s scope: every row accounted for, nothing loosened, a sound candidate', async () => {
    const backup = await readMepExport(new Uint8Array(readFileSync(join(dir, file))));
    expect(backup.schemaVersion).toBe(Number(file.slice(5, 7)));
    const mapping = mapMepV14(backup);

    // Every source row falls into exactly one category (§7).
    for (const [table, rows] of Object.entries(backup.tables)) {
      const accounted = Object.values(mapping.accounting[table] ?? {}).reduce((a, b) => a + b, 0);
      expect(accounted, `${table} rows accounted for`).toBe(rows.length);
    }
    // Restrictions never loosen (§6, blocking).
    const restrictions = verifyRestrictions(backup, mapping);
    expect(restrictions.looser).toEqual([]);

    // Staged and checked (§8.2).
    const working = await freshDatabase();
    const staging = await emptyDatabase();
    opened.push(working, staging);
    await writeCandidate(staging, backup, mapping, await ensureNotebook(working), 'run-test');
    const check = await verifyCandidate(staging, mapping);
    expect(check).toEqual({ integrity: [], counts: [], media: [] });

    // Unimplemented mappings are named as temporary legacy.
    const temporaryTables = new Set(mapping.legacy.filter((l) => l.temporary).map((l) => l.sourceTable));
    for (const table of temporaryTables) expect(MAPPED_IN_S1 as readonly string[]).not.toContain(table);
  });

  it('is deterministic: the same backup gives the same records and ids', async () => {
    const bytes = new Uint8Array(readFileSync(join(dir, file)));
    const a = mapMepV14(await readMepExport(bytes));
    const b = mapMepV14(await readMepExport(bytes));
    expect(b).toEqual(a);
  });
});

describe('what the mapping produces (v14 fixture, made by Mep at the baseline)', () => {
  const load = async (v: string) => {
    const backup = await readMepExport(new Uint8Array(readFileSync(join(dir, `mep-v${v}-synthetic.zip`))));
    return { backup, mapping: mapMepV14(backup) };
  };

  it('maps the culinary core with its dimensions, nothing invented', async () => {
    const { mapping } = await load('14');
    const r = mapping.records;
    expect(r.preparations.map((p) => p.name).sort()).toEqual(['Chicken stock', 'Crumpet', 'Crumpet batter test', 'Romesco sauce']);
    const romesco = r.formulations.filter((f) => r.preparations.find((p) => p.id === f.preparationId)?.name === 'Romesco sauce');
    expect(romesco).toHaveLength(2);
    const [house, fork] = [romesco.find((f) => !f.derivedFrom)!, romesco.find((f) => f.derivedFrom)!];
    expect(house).toMatchObject({ restriction: 'workplace', development: null, legacy: { sourceCategory: 'house' } });
    expect(fork.derivedFrom).toEqual({ formulationId: house.id, revisionId: null, relation: 'copy', note: '' });
    expect(fork.restriction).toBe('workplace'); // Mep v14 made copies of workplace recipes workplace again
    const book = r.formulations.find((f) => f.legacy?.sourceCategory === 'book')!;
    expect(book.development).toBeNull();
    const source = r.sources.find((s) => s.id === book.sourceRefs[0]!.sourceId)!;
    expect(source).toMatchObject({ kind: 'unknown', title: 'Example cookbook' });
    expect(['unknown', 'workplace']).toContain(source.restriction);
  });

  it('keeps yield on the adopted revision only, with its provenance', async () => {
    const { mapping } = await load('14');
    const r = mapping.records;
    const house = r.formulations.find((f) => f.legacy?.sourceCategory === 'house' && r.preparations.find((p) => p.id === f.preparationId)?.name === 'Romesco sauce')!;
    const adopted = r.formulationRevisions.find((rev) => rev.id === house.adoptedRevisionId)!;
    expect(adopted.yield).toMatchObject({ provenance: 'mep-variation-level', quantity: { value: { kind: 'exact', amount: 1, unit: 'l' }, textOrigin: 'derived' } });
    expect(adopted.content.groups[0]!.lines.map((l) => l.quantity.text)).toContain('100g');
    const salt = adopted.content.groups[0]!.lines.find((l) => l.quantity.value.kind === 'unknown');
    expect(salt).toBeDefined(); // "salt to taste" had no amount in Mep: unknown, never zero
  });

  it('keeps an orphaned section assignment as legacy, and a label photo as workplace', async () => {
    const { mapping } = await load('14');
    expect(mapping.legacy.find((l) => l.sourceId === 'fixture-orphan-assignment')).toMatchObject({ reason: 'orphan', temporary: false });
    expect(mapping.media.filter((m) => m.inherentlyWorkplace).every((m) => m.restriction === 'workplace')).toBe(true);
    expect(mapping.media.some((m) => m.inherentlyWorkplace)).toBe(true);
  });

  it('allergens: [] is "none" from v11, and "not recorded" before (Mep’s v11 rule)', async () => {
    const salt = (m: Awaited<ReturnType<typeof load>>['mapping']) => m.records.ingredients.find((i) => /^salt/i.test(i.name))!;
    expect(salt((await load('14')).mapping).allergens).toEqual([]);
    expect(salt((await load('10')).mapping).allergens).toBeNull();
  });

  it('brings old steps and lines through Mep’s own fixes (v2: readings became step parts)', async () => {
    const { backup, mapping } = await load('02');
    expect(backup.transformations[0]).toMatch(/schema 2 to 14/);
    const parts = mapping.records.formulationRevisions.flatMap((r) => r.content.steps).find((s) => s.parts.length === 1);
    expect(parts?.parts[0]).toMatchObject({ minutesMin: 25 });
  });

  it('keeps v1’s rows as temporary legacy where S1 has no feature yet', async () => {
    const { mapping } = await load('01');
    expect(mapping.legacy.filter((l) => l.sourceTable === 'services').every((l) => l.temporary)).toBe(true);
    expect(mapping.records.kitchens.map((k) => k.name)).toEqual(['Example Kitchen']);
  });
});

describe('suggestions where Gus won’t assume (§4.2, §9)', () => {
  it('a kitchen with no formulation of its own gets Mep’s pick as a suggestion, never a choice', async () => {
    const backup = await readMepExport(new Uint8Array(readFileSync(join(dir, 'mep-v14-synthetic.zip'))));
    backup.tables.kitchens!.push({ id: 'kitchen-second', name: 'Example Bistro', archived: false, builtIn: false, createdAt: '2026-12-01T00:00:00.000Z' });
    const mapping = mapMepV14(backup);
    const stock = mapping.records.preparations.find((p) => p.name === 'Chicken stock')!;
    const suggestion = mapping.records.formulationChoiceSuggestions.find((s) => s.contextId === 'kitchen-second' && s.preparationId === stock.id);
    // Mep fell back to the only recipe, from the other kitchen; Gus offers it, and resolves nothing by itself.
    expect(suggestion?.formulationId).toBe(mapping.records.formulations.find((f) => f.preparationId === stock.id)!.id);
    expect(mapping.review.choicesToReview.filter((c) => c.kitchenId === 'kitchen-second').length).toBeGreaterThan(0);
  });
});

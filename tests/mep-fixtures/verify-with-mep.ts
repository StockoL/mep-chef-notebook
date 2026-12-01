// Checks the historical fixtures against Mep's own importer (src/data/mepImport/fixtures/README.md).
// Not part of `npm test`. To run it on a Mep checkout (main or the baseline tag), from PowerShell:
//   Copy-Item tests/mep-fixtures/verify-with-mep.ts src/zz-verify.test.ts
//   $env:FX_DIR = '<folder with the mep-vNN-synthetic.zip files>'; npx vitest run src/zz-verify.test.ts
//   Remove-Item src\zz-verify.test.ts      (never leave it in src: it breaks the build)
// Imports each fixture into a fresh in-memory database and checks what each upgrade fix should have done.
// Writes verify-report.json into FX_DIR.
import 'fake-indexeddb/auto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { expect, it } from 'vitest';
import { MepDatabase, SCHEMA_VERSION, TABLE_NAMES } from './data/db';
import { exportData } from './data/exportData';
import { newId } from './data/ids';
import { importData } from './data/importData';

type R = Record<string, any>;
const dir = process.env.FX_DIR!;
const files = readdirSync(dir).filter((f) => /^mep-v\d\d-synthetic\.zip$/.test(f)).sort();
const report: R[] = [];

async function snapshot(database: MepDatabase) {
  const out: R = {};
  for (const name of TABLE_NAMES) {
    const rows = await database.table(name).toArray();
    const key = name === 'settings' ? 'key' : 'id';
    rows.sort((a: R, b: R) => String(a[key]).localeCompare(String(b[key])));
    out[name] = await Promise.all(rows.map(async (r: R) => (r.blob instanceof Blob ? { ...r, blob: await r.blob.text() } : r)));
  }
  return out;
}

for (const file of files) {
  it(`imports ${file}`, async () => {
    const bytes = new Uint8Array(readFileSync(join(dir, file)));
    const zip = unzipSync(bytes);
    const data = JSON.parse(strFromU8(zip['data.json']!)) as R;
    const v = data.schemaVersion as number;
    const checks: string[] = [];
    const ok = (label: string, cond: boolean) => {
      expect(cond, `${file}: ${label}`).toBe(true);
      checks.push(label);
    };

    // Structure of the archive itself.
    ok('format mep-export v1', data.format === 'mep-export' && data.formatVersion === 1);
    ok(`schemaVersion ${v} matches the file name`, `mep-v${String(v).padStart(2, '0')}-synthetic.zip` === file);
    const media = (data.tables.media ?? []) as R[];
    ok('every media row has its file in the zip, non-empty', media.every((m) => zip[m.file] && zip[m.file]!.length > 0));
    ok('no stray files in the zip', Object.keys(zip).every((k) => k === 'data.json' || media.some((m) => m.file === k)));

    // Import with today's code.
    const db = new MepDatabase(`verify-${newId()}`);
    await db.open();
    await importData(bytes, db);
    const added: string[] = [];
    for (const t of Object.keys(data.tables)) {
      const key = t === 'settings' ? 'key' : 'id';
      const before = data.tables[t] as R[];
      const afterKeys = new Set(((await db.table(t).toArray()) as R[]).map((r) => r[key]));
      ok(`${t}: all ${before.length} rows kept by id`, before.every((r) => afterKeys.has(r[key])));
      if (afterKeys.size > before.length) added.push(`${t} +${afterKeys.size - before.length}`);
    }
    // Only built-ins may appear on import (ensureBuiltIns: techniques seeded once, settings).
    ok(`additions are built-ins only (${added.join(', ') || 'none'})`, added.every((a) => /^(techniques|settings|listValues|methodTemplates|equipment) /.test(a)));
    const all = async (t: string) => (await db.table(t).toArray()) as R[];

    // What each upgrade fix should have done.
    if (v < 2) {
      const svc = await all('services');
      const dinner = svc.find((s) => s.name === 'Dinner')!;
      ok('v2: single-window service became windows[1]', dinner.windows.length === 1 && dinner.windows[0].firstTickets === '18:00' && !('firstTickets' in dinner));
      ok('v2: service with no times became windows[]', svc.find((s) => s.name === 'Lunch')!.windows.length === 0);
      ok('v2: kitchen usualSectionId and section mergedIntoId added', (await all('kitchens')).every((k) => 'usualSectionId' in k) && (await all('sections')).every((s) => 'mergedIntoId' in s));
    }
    const steps = await all('steps');
    if (steps.length) ok('v4: every step has parts and no top-level readings', steps.every((s) => Array.isArray(s.parts) && !('mode' in s)));
    if (v < 4 && steps.length) ok('v4: step with readings became one part (25 min)', steps.some((s) => s.parts.length === 1 && s.parts[0].minutesMin === 25));
    const ings = await all('ingredients');
    if (ings.length) ok('v5: every ingredient has unitWeights', ings.every((i) => i.unitWeights && typeof i.unitWeights === 'object'));
    const salt = ings.find((i) => /^salt/i.test(i.name));
    const butter = ings.find((i) => i.name === 'Butter');
    if (salt && v < 11) ok('v11: allergens [] became null (not recorded)', salt.allergens === null);
    if (salt && v >= 11) ok('v11+: [] stays "none of the 14"', Array.isArray(salt.allergens) && salt.allergens.length === 0);
    if (butter) ok('allergen milk kept', butter.allergens?.includes('milk'));
    const menus = await all('menus');
    if (menus.length) ok('v9: menus have days and serviceIds', menus.every((m) => Array.isArray(m.days) && Array.isArray(m.serviceIds)));
    const lines = await all('dishComponents');
    if (lines.length) ok('v10: dish lines have ingredientId/prepNote', lines.every((l) => 'ingredientId' in l && 'prepNote' in l));
    const assigns = await all('menuSectionAssignments');
    if (assigns.length) {
      ok('v10: orphan assignment kept, with no dish line', assigns.some((a) => a.id === 'fixture-orphan-assignment' && a.dishLineId === null));
      const linked = assigns.filter((a) => a.id !== 'fixture-orphan-assignment');
      if (linked.length) ok('v10: real assignment linked to its dish line', linked.every((a) => lines.some((l) => l.id === a.dishLineId)));
    }
    const variations = await all('variations');
    if (variations.length) ok('v12: every variation has a workplace boolean', variations.every((x) => typeof x.workplace === 'boolean'));
    const forks = variations.filter((x) => x.forkedFromId);
    if (forks.length) ok('v14: fork of a workplace recipe is workplace', forks.every((f) => f.workplace === true));
    const notes = await all('notes');
    if (notes.length) ok('v13/v14: notes have journal and workplace fields', notes.every((n) => 'journal' in n && 'workplace' in n));
    if (notes.length && v < 14) ok('v14: older notes became "not known" (null)', notes.every((n) => n.workplace === null));
    const mediaRows = await all('media');
    const products = await all('products');
    const sheets = await all('sheets');
    const dishes = await all('dishes');
    const label = products.find((p) => p.labelPhotoId)?.labelPhotoId;
    if (label) ok('v14: label photo is workplace', mediaRows.find((m) => m.id === label)?.workplace === true);
    const paper = sheets.find((s) => s.photoId)?.photoId;
    if (paper) ok('v14: paper sheet photo is workplace', mediaRows.find((m) => m.id === paper)?.workplace === true);
    const plated = dishes.find((d) => d.platingPhotoId);
    if (plated) ok('v14: plating photo follows its dish', mediaRows.find((m) => m.id === plated.platingPhotoId)?.workplace === (plated.workplace ? true : mediaRows.find((m) => m.id === plated.platingPhotoId)?.workplace));
    ok('media blobs restored with original sizes', (await Promise.all(mediaRows.map(async (m) => m.blob instanceof Blob && m.blob.size === zip[media.find((x) => x.id === m.id)!.file]!.length))).every(Boolean));

    // After upgrading, today's export → import loses nothing.
    const again = new MepDatabase(`again-${newId()}`);
    await again.open();
    await importData(await exportData(db), again);
    expect(await snapshot(again)).toEqual(await snapshot(db));
    checks.push(`re-export at v${SCHEMA_VERSION} round-trips losslessly`);
    await Promise.all([db.delete(), again.delete()]);
    report.push({ file, schemaVersion: v, checks });
  });
}

it('writes the report', () => {
  writeFileSync(join(dir, 'verify-report.json'), JSON.stringify(report, null, 2));
});

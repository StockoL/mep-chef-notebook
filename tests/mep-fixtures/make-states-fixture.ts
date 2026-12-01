// Makes mep-v14-states-synthetic.zip: the Mep-made v14 fixture plus recipes in states
// Mep's data could hold but its fixture doesn't (D100, D122):
//   - "Pickled shallots": a house recipe with no versions (nothing recorded);
//   - "Brown butter": a house recipe with two versions and no current version recorded;
//   - "Smoked tomato": a recipe recorded in Mep as an idea, with a current version.
// Rows are written in Mep v14's exact shapes (types.ts at mep-baseline-2026-12). Synthetic:
// "Example Kitchen" only. Deterministic: fixed ids, timestamps and zip dates.
//
//   node tests/mep-fixtures/make-states-fixture.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

type Row = Record<string, unknown>;
const dir = new URL('../../src/data/mepImport/fixtures/', import.meta.url);
const files = unzipSync(new Uint8Array(readFileSync(new URL('mep-v14-synthetic.zip', dir))));
const data = JSON.parse(strFromU8(files['data.json']!)) as { exportedAt: string; tables: Record<string, Row[]> };
const t = data.tables;
const at = '2026-12-01T02:00:00.000Z';
const kitchenId = String(t.kitchens![0]!.id);
const ingredient = (name: string) => String(t.ingredients!.find((i) => i.name === name)!.id);
const stamp = (id: string, row: Row): Row => ({ ...row, id, createdAt: at, updatedAt: at });

function recipe(key: string, name: string, source: string, versions: { lines: [string, number, string][] }[], current: number | null) {
  t.components!.push(stamp(`fx-states-component-${key}`, { name, typeId: null, tagIds: [], aliases: [] }));
  const versionIds = versions.map((_, i) => `fx-states-version-${key}-${i + 1}`);
  t.variations!.push(
    stamp(`fx-states-variation-${key}`, {
      componentId: `fx-states-component-${key}`,
      source,
      sourceDetail: null,
      kitchenId,
      workplace: true,
      forkedFromId: null,
      status: 'draft',
      baseYield: null,
      note: '',
      suggestedToChef: null,
      currentVersionId: current === null ? null : versionIds[current]!,
    }),
  );
  versions.forEach((v, i) => {
    t.versions!.push(stamp(versionIds[i]!, { variationId: `fx-states-variation-${key}`, parentId: i ? versionIds[i - 1]! : null, changeNote: i ? 'More vinegar' : '' }));
    v.lines.forEach(([ingredientName, quantity, unit], order) =>
      t.lines!.push(stamp(`fx-states-line-${key}-${i + 1}-${order + 1}`, { versionId: versionIds[i]!, ingredientId: ingredient(ingredientName), componentId: null, productId: null, quantity, unit, prepNote: '', order: order + 1 })),
    );
  });
}

recipe('empty', 'Pickled shallots', 'house', [], null);
recipe('unadopted', 'Brown butter', 'house', [{ lines: [['Sherry vinegar', 20, 'ml']] }, { lines: [['Sherry vinegar', 30, 'ml']] }], null);
recipe('idea', 'Smoked tomato', 'idea', [{ lines: [['Sherry vinegar', 10, 'ml']] }], 0);
data.exportedAt = at;

const out: Record<string, Uint8Array> = { ...files, 'data.json': strToU8(JSON.stringify(data)) };
writeFileSync(new URL('mep-v14-states-synthetic.zip', dir), zipSync(out, { mtime: new Date(at) }));
writeFileSync(
  new URL('mep-v14-states-synthetic.zip.manifest.json', dir),
  `${JSON.stringify({ derivedFrom: 'mep-v14-synthetic.zip', madeBy: 'tests/mep-fixtures/make-states-fixture.ts', added: ['Pickled shallots: house, no versions', 'Brown butter: house, two versions, no current version', 'Smoked tomato: idea, current version'], synthetic: true }, null, 2)}\n`,
);
console.log('wrote mep-v14-states-synthetic.zip');

// Makes mep-v14-showcase-synthetic.zip: the Mep-made v14 fixture plus substantial, synthetic
// recipes for the S1.1 design review ("Example Kitchen" only; no real recipe, workplace or person):
// long methods, nested preparations (jus on stock, short rib on jus, glaze on dashi), a second
// formulation (hollandaise), a recipe without a yield and lines without quantities.
// Rows are written in Mep v14's exact shapes. Deterministic: fixed ids, timestamps and zip dates.
//
//   node tests/mep-fixtures/make-showcase-fixture.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

type Row = Record<string, unknown>;
const dir = new URL('../../src/data/mepImport/fixtures/', import.meta.url);
const files = unzipSync(new Uint8Array(readFileSync(new URL('mep-v14-synthetic.zip', dir))));
const data = JSON.parse(strFromU8(files['data.json']!)) as { exportedAt: string; tables: Record<string, Row[]> };
const t = data.tables;
const at = '2026-12-02T02:00:00.000Z';
const kitchenId = String(t.kitchens![0]!.id);
const stamp = (id: string, row: Row): Row => ({ ...row, id, createdAt: at, updatedAt: at });
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** An ingredient by name: the base fixture's if it has one, else a new one (allergens: null = not recorded). */
function ingredient(name: string, allergens: string[] | null = []): string {
  const found = t.ingredients!.find((i) => i.name === name);
  if (found) return String(found.id);
  const id = `fx-show-ingredient-${slug(name)}`;
  t.ingredients!.push(stamp(id, { name, aliases: [], kind: 'basic', allergens, density: null, yieldLossPercent: null, unitWeights: {} }));
  return id;
}
const component = (name: string) => String(t.components!.find((c) => c.name === name)!.id);

type Line = [what: string, quantity: number | null, unit: string | null, prepNote?: string, kind?: 'component'];
interface Recipe {
  name: string;
  source?: 'house' | 'mine' | 'book' | 'idea';
  kitchen?: boolean;
  workplace?: boolean | null;
  yield?: { amount: number; unit: string } | null;
  lines: Line[];
  steps: string[];
  note?: string;
}

function add(name: string, recipes: Recipe[]) {
  const componentId = `fx-show-component-${slug(name)}`;
  if (!t.components!.some((c) => c.id === componentId)) t.components!.push(stamp(componentId, { name, typeId: null, tagIds: [], aliases: [] }));
  recipes.forEach((r, index) => {
    const key = `${slug(name)}-${index + 1}`;
    const variationId = `fx-show-variation-${key}`;
    const versionId = `fx-show-version-${key}`;
    t.variations!.push(
      stamp(variationId, {
        componentId,
        source: r.source ?? 'house',
        sourceDetail: null,
        kitchenId: r.kitchen === false ? null : kitchenId,
        workplace: r.workplace === undefined ? true : r.workplace,
        forkedFromId: null,
        status: 'draft',
        baseYield: r.yield ?? null,
        note: r.note ?? '',
        suggestedToChef: null,
        currentVersionId: versionId,
      }),
    );
    t.versions!.push(stamp(versionId, { variationId, parentId: null, changeNote: '' }));
    r.lines.forEach(([what, quantity, unit, prepNote, kind], order) =>
      t.lines!.push(
        stamp(`fx-show-line-${key}-${order + 1}`, {
          versionId,
          ingredientId: kind === 'component' ? null : ingredient(what),
          componentId: kind === 'component' ? component(what) : null,
          productId: null,
          quantity,
          unit,
          prepNote: prepNote ?? '',
          order: order + 1,
        }),
      ),
    );
    r.steps.forEach((text, order) => t.steps!.push(stamp(`fx-show-step-${key}-${order + 1}`, { versionId, order: order + 1, text, parts: [] })));
  });
}

// Allergens recorded for the new ingredients (an empty list means "none of the 14").
ingredient('Chicken wings');
ingredient('Shallots');
ingredient('White wine', ['sulphites']);
ingredient('Thyme');
ingredient('Bay leaf');
ingredient('Double cream', ['milk']);
ingredient('White wine vinegar', ['sulphites']);
ingredient('Lemon juice');
ingredient('Egg yolks', ['eggs']);
ingredient('Eggs', ['eggs']);
ingredient('Ratte potatoes');
ingredient('Beef short rib');
ingredient('Red wine', ['sulphites']);
ingredient('Carrot');
ingredient('Celery', ['celery']);
ingredient('Tomato purée');
ingredient('Caster sugar');
ingredient('Fresh yeast');
ingredient('Kombu');
ingredient('Katsuobushi', ['fish']);
ingredient('White miso', ['soya']);
ingredient('Mirin');
ingredient('Sake');
ingredient('Flat-leaf parsley');
ingredient('Mint');
ingredient('Capers');
ingredient('Anchovy fillets', ['fish']);
ingredient('Dijon mustard', ['mustard']);
ingredient('Red wine vinegar', ['sulphites']);
ingredient('Fennel');
ingredient('Blood orange', null); // allergens not recorded: keeps allergen information incomplete

add('Brown chicken jus', [
  {
    yield: { amount: 1, unit: 'l' },
    lines: [
      ['Chicken wings', 2, 'kg', 'chopped'],
      ['Olive oil', 30, 'ml'],
      ['Shallots', 200, 'g', 'sliced'],
      ['Garlic', 1, 'each', 'halved across'],
      ['White wine', 300, 'ml'],
      ['Chicken stock', 4, 'l', '', 'component'],
      ['Thyme', 4, 'sprig'],
      ['Butter', 50, 'g', 'cold, diced'],
    ],
    steps: [
      'Roast the wings at 200°C until deep golden, 40 min, turning once',
      'Colour the shallots and garlic in the oil, 8 min',
      'Deglaze the tray and the pan with the wine; reduce by two thirds',
      'Add the wings and the stock; simmer gently, skimming, 2 hours',
      'Pass through a fine chinois without pressing',
      'Reduce to 1 l, add the thyme off the heat for 5 min, then strain',
      'Mount with the butter just before service',
    ],
  },
]);

add('Hollandaise', [
  {
    yield: { amount: 400, unit: 'ml' },
    lines: [
      ['White wine vinegar', 50, 'ml'],
      ['Shallots', 1, 'each', 'finely chopped'],
      ['Egg yolks', 4, 'each'],
      ['Butter', 250, 'g', 'clarified, warm'],
      ['Lemon juice', null, null, 'to taste'],
      ['Salt', null, null],
    ],
    steps: [
      'Reduce the vinegar with the shallot to a tablespoon; strain',
      'Whisk the yolks with the reduction and a splash of water over a bain-marie to a thick sabayon, 3 min',
      'Off the heat, whisk in the butter in a thin stream',
      'Season with lemon juice and salt; hold warm, not hot',
    ],
  },
  {
    source: 'mine',
    kitchen: false,
    workplace: false,
    yield: { amount: 300, unit: 'ml' },
    note: 'Blender method for busy services.',
    lines: [
      ['Egg yolks', 3, 'each'],
      ['Lemon juice', 15, 'ml'],
      ['Butter', 200, 'g', 'melted, very hot'],
      ['Salt', null, null],
    ],
    steps: ['Blend the yolks and lemon juice for 10 s', 'With the motor running, pour in the hot butter in a thin stream', 'Season; keep in a warm siphon or a vacuum flask'],
  },
]);

add('Pommes purée', [
  {
    yield: { amount: 1.2, unit: 'kg' },
    lines: [
      ['Ratte potatoes', 1, 'kg', 'washed, skin on'],
      ['Butter', 300, 'g', 'cold, diced'],
      ['Milk', 200, 'ml', 'hot'],
      ['Salt', null, null],
    ],
    steps: [
      'Simmer the potatoes from cold in salted water until a knife slides out, about 25 min',
      'Peel while hot and pass through a drum sieve',
      'Dry over a low heat, stirring, 2 min',
      'Beat in the butter a little at a time, then the milk',
      'Pass once more for service; season',
    ],
  },
]);

add('Braised short rib', [
  {
    yield: { amount: 2, unit: 'kg' },
    lines: [
      ['Beef short rib', 2.5, 'kg', 'on the bone, trimmed'],
      ['Salt', 25, 'g'],
      ['Olive oil', 40, 'ml'],
      ['Onion', 2, 'each', 'diced'],
      ['Carrot', 2, 'each', 'diced'],
      ['Celery', 2, 'each', 'sticks, diced'],
      ['Garlic', 1, 'each', 'head, halved'],
      ['Tomato purée', 2, 'tbsp'],
      ['Red wine', 750, 'ml'],
      ['Brown chicken jus', 500, 'ml', '', 'component'],
      ['Thyme', 6, 'sprig'],
      ['Bay leaf', 2, 'leaf'],
    ],
    steps: [
      'Salt the ribs and leave uncovered in the fridge overnight',
      'Sear the ribs hard on all sides; set aside',
      'Colour the vegetables and garlic in the same pan, 10 min',
      'Add the tomato purée and cook out, 2 min',
      'Deglaze with the wine; reduce by half',
      'Return the ribs, add the jus and herbs; bring to a bare simmer',
      'Cover with a cartouche and lid; braise at 140°C for 3½ hours',
      'Cool in the liquor; remove the bones and press between trays',
      'Strain and reduce the liquor to a glaze',
      'Portion at 200 g; reheat in the glaze to order',
    ],
  },
]);

add('Brioche', [
  {
    yield: { amount: 2, unit: 'each' },
    lines: [
      ['Strong white flour', 500, 'g'],
      ['Caster sugar', 50, 'g'],
      ['Salt', 10, 'g'],
      ['Fresh yeast', 20, 'g'],
      ['Eggs', 6, 'each', 'cold'],
      ['Milk', 60, 'ml', 'cold'],
      ['Butter', 300, 'g', 'soft but cool'],
    ],
    steps: [
      'Mix the flour, sugar, salt, yeast, eggs and milk with the dough hook on low, 5 min',
      'Increase to medium and knead until the dough leaves the bowl, 10 min',
      'Add the butter a quarter at a time, mixing in fully each time',
      'Knead until smooth and glossy, 5 min more',
      'Cover and prove at room temperature for 1 hour',
      'Knock back, cover and chill overnight',
      'Divide into 12 and shape into two tins',
      'Prove until almost doubled, 2–3 hours',
      'Egg-wash and bake at 180°C, 30 min, to 94°C in the centre',
    ],
  },
]);

add('Dashi', [
  {
    yield: { amount: 1, unit: 'l' },
    lines: [
      ['Water', 1.1, 'l'],
      ['Kombu', 20, 'g'],
      ['Katsuobushi', 30, 'g'],
    ],
    steps: ['Soak the kombu in the water for 30 min', 'Heat slowly to 60°C and hold for 1 hour; remove the kombu', 'Bring to 85°C, add the katsuobushi, steep 5 min', 'Strain through muslin without pressing'],
  },
]);

add('Miso glaze', [
  {
    yield: { amount: 400, unit: 'ml' },
    lines: [
      ['White miso', 200, 'g'],
      ['Mirin', 100, 'ml'],
      ['Sake', 50, 'ml'],
      ['Caster sugar', 50, 'g'],
      ['Dashi', 50, 'ml', '', 'component'],
    ],
    steps: ['Boil the mirin and sake for 30 s', 'Whisk in the miso and sugar over a low heat until glossy', 'Loosen with the dashi; cool and keep chilled'],
  },
]);

add('Salsa verde', [
  {
    yield: null,
    lines: [
      ['Flat-leaf parsley', 1, 'bunch', 'leaves only'],
      ['Mint', null, null, 'a small handful'],
      ['Capers', 30, 'g', 'rinsed'],
      ['Anchovy fillets', 4, 'each'],
      ['Dijon mustard', 1, 'tbsp'],
      ['Red wine vinegar', 20, 'ml'],
      ['Olive oil', 150, 'ml'],
    ],
    steps: ['Chop the herbs, capers and anchovies together by hand, not too fine', 'Stir in the mustard and vinegar, then the oil', 'Make no more than two hours ahead'],
  },
]);

add('Shaved fennel salad', [
  {
    source: 'idea',
    yield: null,
    lines: [
      ['Fennel', 2, 'each'],
      ['Blood orange', 2, 'each', 'segmented'],
      ['Olive oil', null, null],
      ['Salt', null, null],
    ],
    steps: ['Shave the fennel on a mandoline into iced water', 'Dress with the orange, its juice and oil at the pass'],
  },
]);

data.exportedAt = at;
writeFileSync(new URL('mep-v14-showcase-synthetic.zip', dir), zipSync({ ...files, 'data.json': strToU8(JSON.stringify(data)) }, { mtime: new Date(at) }));
writeFileSync(
  new URL('mep-v14-showcase-synthetic.zip.manifest.json', dir),
  `${JSON.stringify({ derivedFrom: 'mep-v14-synthetic.zip', madeBy: 'tests/mep-fixtures/make-showcase-fixture.ts', purpose: 'S1.1 design review: substantial synthetic recipes', synthetic: true }, null, 2)}\n`,
);
console.log('wrote mep-v14-showcase-synthetic.zip');

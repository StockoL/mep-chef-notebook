import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { openApp } from './helpers';

/**
 * S2.1 measurements of the ingredient editor (opt-in, like design-shots):
 *   $env:SHOTS='C:\…\out'; $env:SHOTS_TAG='before'; npx playwright test e2e/editor-density.spec.ts --project=desk-1400
 * Synthetic recipes only: a beurre blanc typed line by line from the keyboard,
 * and a 24-line recipe pasted at once. Writes screenshots and measurements.json.
 */
const OUT = process.env.SHOTS;
const TAG = process.env.SHOTS_TAG ?? 'run';

export const BEURRE_BLANC = [
  '50ml white wine vinegar',
  '50ml dry white wine',
  '2 large shallots, finely chopped',
  '1 tbsp double cream',
  ' salted butter, cubed and left to soften at room temperature 200g ',
  'salt and white pepper, to taste',
  'lemon juice, a squeeze',
];

export const LONG_RECIPE = [
  '500g dried haricot beans, soaked overnight',
  '2 onions, halved',
  '1 carrot, peeled',
  '1 celery stick',
  '1 head of garlic, halved',
  '2 bay leaves',
  '4 sprigs thyme',
  '300g smoked pork belly, in one piece',
  '4 duck legs, confit',
  '6 Toulouse sausages',
  '2 tbsp duck fat',
  '1 onion, finely diced',
  '4 garlic cloves, crushed',
  '2 tbsp tomato purée',
  '400g tin chopped tomatoes',
  '200ml dry white wine',
  '1l chicken stock',
  '1 tsp black peppercorns',
  '2 cloves',
  '100g fresh breadcrumbs',
  '20g flat-leaf parsley, chopped',
  '1 lemon, zested',
  'salt, to taste',
  'pepper, to taste',
];

async function newPreparation(page: Page, name: string) {
  await openApp(page, '/library');
  await page.getByRole('button', { name: 'New preparation…' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'New preparation' });
  await dialog.getByLabel('Name').fill(name);
  await dialog.getByRole('button', { name: 'Create and edit' }).click();
  await expect(page).toHaveURL(/\/library\/edit\//);
}

/** Rows wholly visible in the scrolling area, with the ingredients heading at the top. */
async function measure(page: Page) {
  await page.locator('#ingredients').evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await page.waitForTimeout(150);
  return page.evaluate(() => {
    const main = document.getElementById('main')!.getBoundingClientRect();
    const bar = document.querySelector('.editor-bar')?.getBoundingClientRect();
    const bottom = Math.min(main.bottom, bar ? bar.top : main.bottom);
    const rows = [...document.querySelectorAll<HTMLElement>('.editor-line')].map((el) => el.getBoundingClientRect());
    const heights = rows.map((r) => r.height);
    return {
      rows: rows.length,
      visible: rows.filter((r) => r.top >= main.top && r.bottom <= bottom).length,
      rowHeight: { min: Math.min(...heights), max: Math.max(...heights), mean: heights.reduce((a, b) => a + b, 0) / heights.length },
      ingredientsSectionHeight: document.getElementById('ingredients')!.getBoundingClientRect().height,
      unresolvedOffers: document.querySelectorAll('.editor-line__add').length,
    };
  });
}

test.describe('editor density (S2.1 measurement)', () => {
  test.skip(!OUT, 'set SHOTS to a folder to measure');
  test.skip(({ viewport }) => (viewport?.width ?? 0) !== 1400, 'desk measurement');

  test('beurre blanc by keyboard, and a 24-line paste', async ({ page }) => {
    test.setTimeout(180_000);
    mkdirSync(OUT!, { recursive: true });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const results: Record<string, unknown> = { tag: TAG, viewport: '1400×900', textSize: 'default' };

    // Keyboard-only: count keystrokes that aren't the text itself.
    await newPreparation(page, 'Beurre blanc');
    let extraKeys = 0;
    const addButton = page.getByRole('button', { name: /^Add (a line|ingredient)/ }).first();
    await addButton.focus();
    await page.keyboard.press('Enter');
    extraKeys += 1;
    for (const [i, line] of BEURRE_BLANC.entries()) {
      await page.keyboard.type(line);
      if (i < BEURRE_BLANC.length - 1) {
        await page.keyboard.press('Enter');
        extraKeys += 1;
      }
    }
    await page.keyboard.press('Tab');
    await expect(page.locator('.editor-bar__status')).toHaveText(/saved/i);
    results.beurreBlanc = { ...(await measure(page)), extraKeys, lines: await page.getByLabel(/Ingredient line|Ingredient/).evaluateAll((els) => els.filter((e) => e instanceof HTMLInputElement).map((e) => (e as HTMLInputElement).value)) };
    await page.screenshot({ path: join(OUT!, `${TAG}-beurre-blanc.png`) });

    await newPreparation(page, 'Cassoulet (synthetic)');
    await page.getByText('Paste several lines').click();
    await page.getByLabel(/One ingredient per line/).fill(LONG_RECIPE.join('\n'));
    await page.getByRole('button', { name: /^Add these/ }).click();
    await expect(page.locator('.editor-bar__status')).toHaveText(/saved/i);
    results.long = await measure(page);
    await page.screenshot({ path: join(OUT!, `${TAG}-long.png`) });
    writeFileSync(join(OUT!, `${TAG}-measurements.json`), JSON.stringify(results, null, 2));
  });
});

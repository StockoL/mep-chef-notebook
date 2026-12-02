import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { openApp } from './helpers';

/**
 * S1.1 design exploration: screenshots of the same synthetic screens in each
 * interface preview, light and dark, for side-by-side review. Opt-in only:
 *   $env:SHOTS='C:\…\shots'; npx playwright test e2e/preview-shots.spec.ts
 * Not part of the regular suite (it skips without SHOTS).
 */
const OUT = process.env.SHOTS;
const PREVIEWS = (process.env.SHOTS_PREVIEWS ?? 'current,a,b,c').split(',');
const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'mepImport', 'fixtures', 'mep-v14-synthetic.zip');

async function importFixture(page: Page) {
  await openApp(page, '/settings');
  await page.locator('section[aria-labelledby="mep-import"] input[type="file"]').setInputFiles(FIXTURE);
  await expect(page.getByRole('status').filter({ hasText: 'Imported:' })).toBeVisible({ timeout: 20_000 });
}

test.describe('interface preview screenshots', () => {
  test.skip(!OUT, 'set SHOTS to a folder to take screenshots');
  test.skip(({ viewport }) => (viewport?.width ?? 0) === 320, 'phone and desk widths are enough');

  test('the same screens in every preview', async ({ page }, info) => {
    test.setTimeout(240_000);
    const width = info.project.name;
    mkdirSync(OUT!, { recursive: true });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await importFixture(page);
    await openApp(page, '/library');
    const prepHref = (await page.getByRole('list', { name: 'Preparations' }).getByRole('link', { name: /Romesco sauce/ }).getAttribute('href'))!;
    const shot = async (name: string) => {
      await page.waitForTimeout(150);
      await page.screenshot({ path: join(OUT!, `${name}-${width}.png`) });
    };
    for (const preview of PREVIEWS) {
      await page.evaluate((p) => localStorage.setItem('gus.dev.preview', JSON.stringify(p)), preview);
      for (const scheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
        await openApp(page, '/library');
        await shot(`${preview}-${scheme}-1-library`);
        await openApp(page, prepHref);
        await shot(`${preview}-${scheme}-2-recipe`);
        await openApp(page, `${prepHref}?x=2`);
        await page.getByText('What goes in').first().click();
        await page.getByText('What goes in').first().scrollIntoViewIfNeeded();
        await shot(`${preview}-${scheme}-3-scaled-nested`);
        await openApp(page, prepHref);
        await page.locator('.formulation-card').filter({ hasNotText: 'In force' }).first().click();
        await page.getByRole('button', { name: /Use this one/ }).scrollIntoViewIfNeeded({ timeout: 5000 });
        await shot(`${preview}-${scheme}-4-formulations`);
      }
    }
  });
});

import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations, expectNoHorizontalOverflow, openApp, setTextSize } from './helpers';

/**
 * S1.1 interface previews (testing builds only): the selector, that "current"
 * changes nothing, that navigation with view transitions still works, and that
 * each treatment keeps the accessibility requirements on the Library screens.
 */
const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'mepImport', 'fixtures', 'mep-v14-synthetic.zip');

async function importFixture(page: Page) {
  await openApp(page, '/settings');
  await page.locator('section[aria-labelledby="mep-import"] input[type="file"]').setInputFiles(FIXTURE);
  await expect(page.getByRole('status').filter({ hasText: 'Imported:' })).toBeVisible({ timeout: 20_000 });
}

test.describe('interface previews (S1.1)', () => {
  test('the selector switches treatment; current loads no preview styles', async ({ page }) => {
    await openApp(page, '/dev/tools');
    await expect(page.locator('html')).not.toHaveAttribute('data-preview');
    await page.getByRole('radio', { name: /B · Precision instrument/ }).check();
    await expect(page.locator('html')).toHaveAttribute('data-preview', 'b');
    await expect(page.getByRole('radio', { name: /B · Precision instrument/ })).toBeChecked();
    await openApp(page, '/library?preview=current');
    await expect(page.locator('html')).not.toHaveAttribute('data-preview');
    expect(await page.evaluate(() => [...document.styleSheets].length)).toBeLessThanOrEqual(2);
    await openApp(page, '/library?preview=a');
    await expect(page.locator('html')).toHaveAttribute('data-preview', 'a');
    await expect(page).toHaveURL(/\/library$/);
  });

  test('records open and close through the view transitions, with focus on the new heading', async ({ page, viewport }) => {
    await importFixture(page);
    await openApp(page, '/library?preview=c');
    await page.getByRole('list', { name: 'Preparations' }).getByRole('link', { name: /Romesco sauce/ }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Romesco sauce' })).toBeVisible();
    await expect(page.locator('h1')).toBeFocused();
    await page.getByRole('link', { name: '×2' }).click();
    await expect(page.getByRole('list', { name: 'Ingredients' })).toContainText('200g');
    await expect(page).toHaveURL(/x=2/);
    if ((viewport?.width ?? 0) < 900) {
      await page.getByRole('button', { name: 'Back to library' }).click();
      await expect(page.getByRole('list', { name: 'Preparations' })).toBeVisible();
      await expect(page).toHaveURL(/\/library$/);
    }
  });

  for (const preview of ['a', 'b', 'c'] as const) {
    test(`treatment ${preview}: Library screens pass axe and reflow, light and dark, and at 200 % text`, async ({ page }) => {
      test.setTimeout(90_000);
      await importFixture(page);
      await openApp(page, `/library?preview=${preview}`);
      const prepHref = (await page.getByRole('list', { name: 'Preparations' }).getByRole('link', { name: /Romesco sauce/ }).getAttribute('href'))!;
      for (const scheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        for (const path of ['/library', prepHref, `${prepHref}?x=2`]) {
          await openApp(page, path);
          if (path.includes('x=2')) await page.getByText('What goes in').first().click();
          await expectNoAxeViolations(page, `${preview} ${path} ${scheme}`);
          await expectNoHorizontalOverflow(page, `${preview} ${path} ${scheme}`);
        }
      }
      await openApp(page, prepHref);
      await setTextSize(page, 200);
      await expectNoHorizontalOverflow(page, `${preview} ${prepHref} at 200%`);
    });
  }
});

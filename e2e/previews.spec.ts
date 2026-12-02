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

  test('records open and close with their entrance, focus moves to the new heading, and nothing is delayed', async ({ page, viewport }) => {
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

  /**
   * The S1.1 fault: about 4 s from tap to change (a view transition waiting for a frame
   * that never came) and taps lost while a transition played. Taps here are real
   * clicks at the control's position, with no waiting for movement to stop, and the
   * time is measured in the page from pointerdown to the new content.
   */
  test('every treatment answers taps at once, including a tap made while the record is still arriving', async ({ page }) => {
    test.setTimeout(90_000);
    await importFixture(page);
    await page.addInitScript(() => {
      const w = window as unknown as { __down: number; __until: (test: () => boolean) => Promise<number> };
      w.__down = 0;
      addEventListener('pointerdown', () => (w.__down = performance.now()), { capture: true });
      w.__until = (test) =>
        new Promise((resolve) => {
          const started = performance.now();
          const check = () => {
            if (w.__down && test()) return resolve(Math.round(performance.now() - w.__down));
            if (performance.now() - started > 5000) return resolve(-1);
            setTimeout(check, 4);
          };
          check();
        });
    });
    const tap = async (locator: import('@playwright/test').Locator, until: string) => {
      // Into view without waiting for any movement to stop (the point is to tap during it).
      await locator.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      const box = (await locator.boundingBox())!;
      await page.evaluate(() => ((window as unknown as { __down: number }).__down = 0));
      const measured = page.evaluate((src) => (window as unknown as { __until: (t: () => boolean) => Promise<number> }).__until(new Function(`return ${src}`) as () => boolean), until);
      await page.mouse.click(box.x + box.width / 2, box.y + Math.min(box.height / 2, 20));
      return measured;
    };
    for (const preview of ['current', 'a', 'a2', 'b', 'c']) {
      await openApp(page, `/library?preview=${preview}`);
      const open = await tap(page.getByRole('list', { name: 'Preparations' }).getByRole('link', { name: /Romesco sauce/ }), `document.querySelector('.record__name')?.textContent === 'Romesco sauce' && !!document.querySelector('.scale-control')`);
      // Straight away, while the record's entrance may still be playing.
      const scale = await tap(page.getByRole('link', { name: '×2' }), `!!document.querySelector('.recipe-lines')?.textContent?.includes('200g')`);
      expect(open, `${preview}: open`).toBeGreaterThanOrEqual(0);
      expect(open, `${preview}: open`).toBeLessThan(500);
      expect(scale, `${preview}: ×2 during the entrance`).toBeGreaterThanOrEqual(0);
      expect(scale, `${preview}: ×2 during the entrance`).toBeLessThan(500);
    }
  });

  for (const preview of ['a', 'a2', 'b', 'c'] as const) {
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

  test('A′ (refined editorial): its composition, on the showcase notebook, at phone, tablet and desk sizes', async ({ page, viewport }) => {
    test.setTimeout(120_000);
    const showcase = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'mepImport', 'fixtures', 'mep-v14-showcase-synthetic.zip');
    await openApp(page, '/settings');
    await page.locator('section[aria-labelledby="mep-import"] input[type="file"]').setInputFiles(showcase);
    await expect(page.getByRole('status').filter({ hasText: 'Imported:' })).toBeVisible({ timeout: 30_000 });
    await openApp(page, '/library?preview=a2');

    // The wordmark reads "gus." but is announced as "Gus"; the kitchen sits beside the title.
    await expect(page.locator('.shell__brand, .shell-nav__brand').filter({ visible: true }).first()).toContainText('gus.');
    await expect(page.locator('.library-head #kitchen-choice')).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Preparations 13' })).toBeVisible();
    await expect(page.getByRole('searchbox', { name: 'Find in preparations' })).toBeVisible();

    // Several formulations: the one in force carries a badge; the full metadata is in one place.
    await page.getByRole('list', { name: 'Preparations' }).getByRole('link', { name: /Hollandaise/ }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Hollandaise' })).toBeVisible();
    await expect(page.locator('.formulation-card__badge')).toHaveCount(1);
    await expect(page.locator('.record__summary')).toContainText('In force in Example Kitchen: its own formulation');
    await page.getByText('About this formulation').click();
    await expect(page.locator('.formulation-about__list')).toContainText('Workplace status');
    await page.locator('.formulation-card').filter({ hasText: 'Your practice' }).click();
    await page.getByRole('button', { name: 'Use this one in Example Kitchen' }).click();
    await expect(page.getByText('In force in Example Kitchen from now on.')).toBeVisible();
    await expect(page.locator('.formulation-card[aria-current="true"] .formulation-card__badge')).toBeVisible();

    // One formulation: nothing to choose, so no badge or marker; the summary says what's in force.
    await openApp(page, '/library');
    await page.getByRole('list', { name: 'Preparations' }).getByRole('link', { name: /Braised short rib/ }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Braised short rib' })).toBeVisible();
    await expect(page.locator('.formulation-card__badge')).toHaveCount(0);
    await expect(page.locator('.recipe-line__quantity').first()).toHaveText('2.5kg');

    // Ingredients and method side by side where the record is wide enough.
    // Compact tablets (responsive emulation, not device evidence): 8-inch Android at 600×960 and 960×600,
    // iPad mini at 744×1133 and 1133×744, and the desk. Side by side is expected only where the record
    // is at least 34 rem wide; on 8-inch Android it stacks (recorded in the S1.1 review, for decision).
    const sizes =
      (viewport?.width ?? 0) >= 900
        ? [
            { width: 600, height: 960, sideBySide: false },
            { width: 960, height: 600, sideBySide: false },
            { width: 744, height: 1133, sideBySide: true },
            { width: 1133, height: 744, sideBySide: true },
            { width: 1400, height: 900, sideBySide: true },
          ]
        : [];
    for (const { sideBySide, ...size } of sizes) {
      await page.setViewportSize(size);
      if (sideBySide) await expect
        .poll(async () => page.evaluate(() => {
          const [a, b] = [document.querySelector('.recipe__ingredients'), document.querySelector('.recipe__method')].map((el) => el!.getBoundingClientRect());
          return Math.abs(a!.top - b!.top) < 2 && a!.right <= b!.left;
        }), { message: `side by side at ${size.width}×${size.height}` })
        .toBe(true);
      for (const scheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        await expectNoAxeViolations(page, `A′ ${size.width}×${size.height} ${scheme}`);
        await expectNoHorizontalOverflow(page, `A′ ${size.width}×${size.height} ${scheme}`);
      }
    }
  });
});

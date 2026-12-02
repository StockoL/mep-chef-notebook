import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { openApp } from './helpers';

/**
 * S1.1 design review: screenshots of the same screens, on the same synthetic
 * showcase notebook, in each interface preview, on phone, compact tablet
 * (portrait and landscape) and desk, light and dark. Opt-in only:
 *   $env:SHOTS='C:\…\shots'; npx playwright test e2e/preview-shots.spec.ts --project=phone-390
 * SHOTS_PREVIEWS (default current,a,a2) and SHOTS_DEVICES (default all) narrow it; SHOTS_FORMAT=jpeg
 * writes compressed JPEGs at CSS pixel size (as committed in docs/gus/s1.1-review/).
 */
const OUT = process.env.SHOTS;
const PREVIEWS = (process.env.SHOTS_PREVIEWS ?? 'current,a,a2').split(',');
const DEVICES = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet-portrait', width: 744, height: 1133 },
  { name: 'tablet-landscape', width: 1133, height: 744 },
  { name: 'desk', width: 1400, height: 900 },
].filter((d) => !process.env.SHOTS_DEVICES || process.env.SHOTS_DEVICES.split(',').includes(d.name));
const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'mepImport', 'fixtures', 'mep-v14-showcase-synthetic.zip');

async function importFixture(page: Page) {
  await openApp(page, '/settings');
  await page.locator('section[aria-labelledby="mep-import"] input[type="file"]').setInputFiles(FIXTURE);
  await expect(page.getByRole('status').filter({ hasText: 'Imported:' })).toBeVisible({ timeout: 30_000 });
}

test.describe('interface preview screenshots', () => {
  test.skip(!OUT, 'set SHOTS to a folder to take screenshots');
  test.skip(({ viewport }) => (viewport?.width ?? 0) !== 390, 'sets its own viewports');

  test('the same screens in every preview, device and scheme', async ({ page }) => {
    test.setTimeout(900_000);
    mkdirSync(OUT!, { recursive: true });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await importFixture(page);
    await openApp(page, '/library');
    const href = async (name: RegExp) => (await page.getByRole('list', { name: 'Preparations' }).getByRole('link', { name }).getAttribute('href'))!;
    const rib = await href(/Braised short rib/);
    const hollandaise = await href(/Hollandaise/);
    const salad = await href(/Shaved fennel salad/);
    const shot = async (name: string) => {
      await page.waitForTimeout(120);
      const jpeg = process.env.SHOTS_FORMAT === 'jpeg';
      await page.screenshot({ path: join(OUT!, `${name}.${jpeg ? 'jpg' : 'png'}`), ...(jpeg ? { type: 'jpeg' as const, quality: 78, scale: 'css' as const } : {}) });
    };
    for (const device of DEVICES) {
      await page.setViewportSize({ width: device.width, height: device.height });
      for (const preview of PREVIEWS) {
        await page.evaluate((p) => localStorage.setItem('gus.dev.preview', JSON.stringify(p)), preview);
        for (const scheme of ['light', 'dark'] as const) {
          await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
          const tag = `${device.name}-${preview}-${scheme}`;
          await openApp(page, '/library');
          await shot(`${tag}-1-library`);
          await openApp(page, rib);
          await shot(`${tag}-2-recipe`);
          await openApp(page, `${rib}?x=2`);
          const nested = page.getByText(/^What goes in/).first();
          await nested.click();
          await nested.evaluate((el) => el.scrollIntoView({ block: 'start' }));
          await shot(`${tag}-3-scaled-nested`);
          await openApp(page, hollandaise);
          const about = page.getByText('About this formulation');
          if (await about.count()) await about.click();
          await shot(`${tag}-4-formulations`);
          await openApp(page, salad);
          await shot(`${tag}-5-incomplete`);
        }
      }
    }
  });
});

import { spawn, type ChildProcess } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';

/**
 * The storage-compatibility boundary (D136), against the ACTUAL earlier builds,
 * not a simulated version number. Opt-in:
 *   $env:COMPAT_DIR='C:\…\compat'   (holding dist-new, dist-7b7cc56, dist-ca5a11c)
 *   npx playwright test e2e/compat --project=desk-1400
 * Each earlier build runs in the same origin as this one (e2e/compat/server.mjs), with
 * service workers blocked so every tab really runs the build it was given.
 */
const DIR = process.env.COMPAT_DIR;
const PORT = 4231;
const ORIGIN = `http://localhost:${PORT}`;
const EARLIER = ['7b7cc56', 'ca5a11c'];
const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'data', 'mepImport', 'fixtures', 'mep-v14-synthetic.zip');

let server: ChildProcess | null = null;

test.describe('storage compatibility with earlier builds (D136)', () => {
  test.skip(!DIR, 'set COMPAT_DIR to a folder with dist-new and the earlier builds');
  test.skip(({ viewport }) => (viewport?.width ?? 0) !== 1400, 'desk only');

  test.beforeAll(async () => {
    server = spawn(process.execPath, [join(dirname(fileURLToPath(import.meta.url)), 'server.mjs'), String(PORT), `new=${join(DIR!, 'dist-new')}`, ...EARLIER.map((b) => `${b}=${join(DIR!, `dist-${b}`)}`)], { stdio: 'pipe' });
    await new Promise<void>((resolve) => server!.stdout!.once('data', () => resolve()));
  });
  test.afterAll(() => {
    server?.kill();
  });

  const use = async (build: string) => {
    const res = await fetch(`${ORIGIN}/__build/${build}`);
    expect(await res.text()).toBe(build);
  };
  const context = (browser: Browser) => browser.newContext({ serviceWorkers: 'block', acceptDownloads: true, viewport: { width: 1400, height: 900 } });
  const open = async (ctx: BrowserContext, path: string) => {
    const page = await ctx.newPage();
    await page.addInitScript(() => {
      delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker;
    });
    await page.goto(`${ORIGIN}${path}`);
    return page;
  };
  const ready = async (page: Page) => {
    await expect(page.locator('main#main h1')).toBeVisible();
    await expect(page.getByText('Opening…')).toHaveCount(0);
  };
  const importFixture = async (page: Page) => {
    await page.locator('section[aria-labelledby="mep-import"] input[type="file"]').setInputFiles(FIXTURE);
    await expect(page.getByRole('status').filter({ hasText: 'Imported:' })).toBeVisible({ timeout: 30_000 });
  };
  /** Every record in the working notebook, read straight from IndexedDB (no build's code involved). */
  const dump = (page: Page) =>
    page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open('gus-test');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const out: Record<string, unknown[]> = { __version: [db.version] };
      for (const name of [...db.objectStoreNames].filter((n) => !['ingredientUses', 'preparationUses', 'runs'].includes(n)).sort()) {
        out[name] = await new Promise<unknown[]>((resolve) => {
          const req = db.transaction(name).objectStore(name).getAll();
          req.onsuccess = () => resolve(req.result);
        });
      }
      db.close();
      return out;
    });
  const backUp = async (page: Page, path: string) => {
    const downloading = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Back up now' }).click();
    await (await downloading).saveAs(path);
  };

  for (const earlier of EARLIER) {
    test(`${earlier} refuses a schema 5 backup, and its own notebook is unchanged`, async ({ browser }, info) => {
      // A schema 5 backup, made by this build in its own browser profile.
      await use('new');
      const maker = await context(browser);
      const settings = await open(maker, '/settings');
      await ready(settings);
      await importFixture(settings);
      const backup = info.outputPath('schema5.zip');
      await backUp(settings, backup);
      await maker.close();

      // The earlier build, with a notebook of its own.
      await use(earlier);
      const ctx = await context(browser);
      const page = await open(ctx, '/settings');
      await ready(page);
      await importFixture(page);
      const before = await dump(page);
      await page.locator('section[aria-labelledby="backups"] input[type="file"]').setInputFiles(backup);
      const refusal = page.getByRole('alert').filter({ hasText: 'made by a newer version of Gus' });
      await expect(refusal).toBeVisible();
      info.annotations.push({ type: 'refusal', description: (await refusal.textContent()) ?? '' });
      expect(await dump(page)).toEqual(before);
      await ctx.close();
    });

    test(`${earlier}'s notebook and draft upgrade to schema 5 without loss; what ${earlier} then does is recorded`, async ({ browser }, info) => {
      await use(earlier);
      const ctx = await context(browser);
      const page = await open(ctx, '/settings');
      await ready(page);
      await importFixture(page);
      // A draft made by the earlier build itself.
      await page.goto(`${ORIGIN}/library`);
      await page.getByRole('list', { name: 'Preparations' }).getByRole('link', { name: /Romesco sauce/ }).click();
      await page.getByRole('link', { name: 'Edit', exact: true }).click();
      const row = page.locator('.editor-line__text').first();
      await row.fill(`${await row.inputValue()}, made by ${earlier}`);
      await row.press('Tab');
      await expect(page.locator('.editor-bar__status')).toHaveText(/Draft saved/);
      const before = await dump(page);
      expect(before.__version).toEqual([40]);
      await page.close();

      // This build opens it: schema 5, every record the same.
      await use('new');
      const upgraded = await open(ctx, '/library');
      await ready(upgraded);
      const after = await dump(upgraded);
      expect(after.__version).toEqual([50]);
      const { __version: _a, ...recordsBefore } = before;
      const { __version: _b, ...recordsAfter } = after;
      expect(recordsAfter).toEqual(recordsBefore);
      // The earlier build's draft opens in this editor as it was.
      await upgraded.getByRole('list', { name: 'Drafts not adopted' }).or(upgraded.locator('.library-drafts')).getByRole('link').first().click();
      await expect(upgraded.locator('.editor-line__text').first()).toHaveValue(new RegExp(`made by ${earlier}`));
      await upgraded.close();

      // What the earlier build does with the schema 5 notebook, recorded as found (D136, known limitation):
      // Dexie reopens at the installed version, so a build released before D136 opens it.
      await use(earlier);
      const reopened = await open(ctx, '/library');
      await expect(reopened.locator('main#main h1').or(reopened.locator('.start-error'))).toBeVisible();
      info.annotations.push({ type: 'earlier-build-opens-schema-5', description: (await reopened.locator('.start-error').count()) ? 'refused' : 'opens (known limitation)' });
      await ctx.close();
    });

    test(`a ${earlier} window left open while this build upgrades: the upgrade completes; what the old window does is recorded`, async ({ browser }, info) => {
      await use(earlier);
      const ctx = await context(browser);
      const old = await open(ctx, '/settings');
      await ready(old);
      await importFixture(old);
      await old.goto(`${ORIGIN}/library`);
      await old.getByRole('list', { name: 'Preparations' }).getByRole('link', { name: /Romesco sauce/ }).click();
      await old.getByRole('link', { name: 'Edit', exact: true }).click();
      await expect(old.locator('.editor-line__text').first()).toBeVisible();

      // This build opens in another tab while the old one is still open.
      await use('new');
      const fresh = await open(ctx, '/library');
      const blocked = fresh.locator('#storage-notice');
      // Either the old tab lets go at once (the upgrade goes ahead), or this tab says what to do.
      const outcome = await Promise.race([
        fresh.locator('main#main h1').waitFor().then(() => 'upgraded' as const),
        blocked.waitFor().then(() => 'blocked' as const),
      ]);
      info.annotations.push({ type: 'upgrade', description: outcome });
      if (outcome === 'blocked') {
        await expect(blocked).toContainText('Close Gus in your other windows or tabs');
        await old.close();
      }
      await ready(fresh);
      const upgraded = await dump(fresh);
      expect(upgraded.__version).toEqual([50]);

      if (!old.isClosed()) {
        // The old tab tries to save: it must fail visibly, never write into the schema 5 notebook.
        const row = old.locator('.editor-line__text').first();
        await row.fill(`${await row.inputValue()}, typed in the old tab`);
        await row.press('Tab');
        // Give its save every chance to finish (autosave pause, Dexie's reopen), then look.
        await old.waitForTimeout(4000);
        info.annotations.push({ type: 'old-tab-status', description: (await old.locator('.editor-bar__status').textContent()) ?? '' });
        const after = await dump(fresh);
        info.annotations.push({ type: 'old-tab-wrote', description: JSON.stringify(after) === JSON.stringify(upgraded) ? 'no' : 'yes' });
      }
      await ctx.close();
    });
  }

  test('this build refuses a notebook a newer build has upgraded, and says why (simulated next version)', async ({ browser }) => {
    await use('new');
    const ctx = await context(browser);
    const page = await open(ctx, '/library');
    await ready(page);
    const before = await dump(page);
    await page.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const req = indexedDB.open('gus-test', 60);
          req.onsuccess = () => (req.result.close(), resolve());
          req.onerror = () => reject(req.error);
        }),
    );
    const again = await open(ctx, '/library');
    await expect(again.locator('.start-error')).toContainText('last used by a newer version of Gus');
    await expect(again.locator('main#main')).toHaveCount(0);
    const { __version: _v, ...records } = await dump(again);
    const { __version: _w, ...recordsBefore } = before;
    expect(records).toEqual(recordsBefore);
    await ctx.close();
  });

  test('this build, left open, stops and asks to be reloaded when a newer one upgrades (simulated next version)', async ({ browser }) => {
    await use('new');
    const ctx = await context(browser);
    const page = await open(ctx, '/library');
    await ready(page);
    // A newer build arrives: it opens the notebook at a higher version.
    const other = await ctx.newPage();
    await other.goto(`${ORIGIN}/__build/new`);
    await other.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const req = indexedDB.open('gus-test', 60);
          req.onsuccess = () => (req.result.close(), resolve());
          req.onerror = () => reject(req.error);
        }),
    );
    await expect(page.locator('#storage-notice')).toContainText('Gus was updated in another window');
    await expect(page.getByRole('button', { name: 'Reload Gus' })).toBeVisible();
    await ctx.close();
  });
});

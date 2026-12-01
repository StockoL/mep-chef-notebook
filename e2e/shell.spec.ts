import { expect, test } from '@playwright/test';
import { expectNoAxeViolations, expectNoHorizontalOverflow, openApp, setTextSize } from './helpers';

const SCREENS = [
  { path: '/', heading: 'Today' },
  { path: '/library', heading: 'Library' },
  { path: '/journal', heading: 'Journal' },
  { path: '/kitchen', heading: 'Kitchen' },
  { path: '/settings', heading: 'Settings' },
  { path: '/dev/compositions', heading: 'Screen layouts' },
  { path: '/dev/tools', heading: 'Testing tools' },
];

test.describe('the shell', () => {
  test('has the five destinations, with Capture as the central action', async ({ page }) => {
    await openApp(page);
    const nav = page.getByRole('navigation', { name: 'Main' });
    for (const name of ['Today', 'Library', 'Journal', 'Kitchen']) await expect(nav.getByRole('link', { name })).toBeVisible();
    await expect(nav.getByRole('button', { name: 'Capture' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Settings' }).locator('visible=true')).toHaveCount(1);
  });

  test('moves between destinations, marks where you are, and announces the new screen', async ({ page }) => {
    await openApp(page);
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Library' }).click();
    await expect(page).toHaveURL(/\/library$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Library' })).toBeFocused();
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Library' })).toHaveAttribute('aria-current', 'page');
    await expect(page).toHaveTitle('Library · Gus');
  });

  test('Capture opens a dialog that Escape closes, returning focus to Capture', async ({ page }) => {
    await openApp(page);
    const capture = page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Capture' });
    await capture.click();
    await expect(page.getByRole('dialog', { name: 'Capture' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Capture' })).toBeHidden();
    await expect(capture).toBeFocused();
  });

  test('the skip link is the first stop and moves focus to the content', async ({ page }) => {
    await openApp(page);
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Skip to content' });
    await expect(skip).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('main#main')).toBeFocused();
  });

  test('everything in the shell can be reached and used from the keyboard', async ({ page }) => {
    await openApp(page);
    const reached = new Set<string>();
    for (let i = 0; i < 15; i++) {
      await page.keyboard.press('Tab');
      reached.add(await page.evaluate(() => (document.activeElement as HTMLElement | null)?.innerText?.trim() || document.activeElement?.getAttribute('aria-label') || ''));
    }
    for (const name of ['Today', 'Library', 'Capture', 'Journal', 'Kitchen', 'Settings']) expect([...reached].some((r) => r.includes(name)), name).toBe(true);
  });

  test('resumes where you left off', async ({ page }) => {
    await openApp(page, '/kitchen');
    await openApp(page, '/');
    await expect(page).toHaveURL(/\/kitchen$/);
  });

  test('an unknown address says so', async ({ page }) => {
    await openApp(page, '/nowhere');
    await expect(page.getByRole('heading', { level: 1, name: 'Nothing here' })).toBeVisible();
  });
});

test.describe('security policy', () => {
  test('every screen runs under the strict Content-Security-Policy with no errors', async ({ page }) => {
    const problems: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(message.text());
    });
    page.on('pageerror', (error) => problems.push(error.message));
    const response = await page.goto('/');
    expect(response?.headers()['content-security-policy']).toContain("connect-src 'self'");
    for (const screen of SCREENS) await openApp(page, screen.path);
    await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Capture' }).click();
    await page.keyboard.press('Escape');
    expect(problems).toEqual([]);
  });
});

test.describe('isolation from Mep', () => {
  test('this test build uses gus-test, says so, and stores only gus. keys and gus databases', async ({ page }) => {
    await openApp(page, '/settings');
    await expect(page.getByTestId('deployment')).toHaveText('test');
    await expect(page.getByTestId('database')).toHaveText('gus-test');
    await expect(page.getByRole('note')).toContainText('Testing build');
    await page.getByRole('button', { name: /Colour theme/ }).click();
    const keys = await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)]);
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) expect(key.startsWith('gus.'), key).toBe(true);
    const databases = await page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name ?? ''));
    expect(databases).toContain('gus-test');
    for (const name of databases) expect(name.startsWith('gus'), name).toBe(true);
    const cacheNames: string[] = await page.evaluate(async () => window.caches.keys());
    for (const name of cacheNames) expect(name.startsWith('gus'), name).toBe(true);
  });
});

test.describe('accessibility and responsive composition', () => {
  for (const scheme of ['light', 'dark'] as const) {
    test(`every screen passes axe and reflows, in ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      for (const screen of SCREENS) {
        await openApp(page, screen.path);
        await expect(page.getByRole('heading', { level: 1, name: screen.heading })).toBeVisible();
        await expectNoAxeViolations(page, `${screen.path} ${scheme}`);
        await expectNoHorizontalOverflow(page, `${screen.path} ${scheme}`);
      }
    });
  }

  test('every screen reflows at 200 % text', async ({ page }) => {
    for (const screen of SCREENS) {
      await openApp(page, screen.path);
      await setTextSize(page, 200);
      await expectNoHorizontalOverflow(page, `${screen.path} at 200%`);
      await expectNoAxeViolations(page, `${screen.path} at 200%`);
    }
  });

  test('touch targets in the shell are at least 48 px', async ({ page }) => {
    await openApp(page);
    const small = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('.shell a, .shell button')]
        .filter((el) => el.offsetParent !== null && !el.classList.contains('skip-link'))
        .map((el) => ({ name: el.innerText.trim() || el.getAttribute('aria-label'), box: el.getBoundingClientRect() }))
        .filter(({ box }) => box.width < 47.5 || box.height < 47.5)
        .map(({ name, box }) => `${name}: ${Math.round(box.width)}×${Math.round(box.height)}`),
    );
    expect(small).toEqual([]);
  });
});

test.describe('offline', () => {
  test('opens and navigates with no network after the first visit', async ({ page, context }) => {
    await openApp(page);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    // Reload once so the service worker controls the page, then go offline.
    await page.reload();
    await expect(page.locator('main#main h1')).toBeVisible();
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: /Today|Kitchen|Library|Journal|Settings/ })).toBeVisible();
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Journal' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Journal' })).toBeVisible();
    // The fonts come from the cache, not the network.
    const fontsLoaded = await page.evaluate(async () => {
      await document.fonts.ready;
      return document.fonts.check('16px "DM Sans"') && document.fonts.check('32px "Instrument Serif"');
    });
    expect(fontsLoaded).toBe(true);
    await context.setOffline(false);
  });
});

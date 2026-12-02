/**
 * Safe areas, SIMULATED (C1 corrective work). Chromium doesn't report real
 * insets, so these tests set LooseLeaf's --safe-* properties (which the shell
 * uses, and which LooseLeaf derives from env(safe-area-inset-*)) to iPhone-like
 * values and measure where content and controls land. This is not device
 * evidence: the real check is on the iPhone (DEVICE_CHECKS.md).
 */
import { expect, test, type Page } from '@playwright/test';
import { openApp } from './helpers';

type Insets = { top: number; right: number; bottom: number; left: number };

const PORTRAIT = { width: 393, height: 852, insets: { top: 59, right: 0, bottom: 34, left: 0 } };
const LANDSCAPE = { width: 852, height: 393, insets: { top: 0, right: 59, bottom: 21, left: 59 } };

/** Sets the inset properties on <html> through the CSSOM (allowed by the CSP, unlike an injected <style>). */
async function simulate(page: Page, insets: Insets) {
  await page.evaluate((i) => {
    for (const [side, px] of Object.entries(i)) document.documentElement.style.setProperty(`--safe-${side}`, `${px}px`);
  }, insets);
}

/** The box of an element's own text (not its padding), or of the element itself for controls. */
async function boxes(page: Page) {
  return page.evaluate(() => {
    const textBox = (el: Element | null) => {
      if (!el) return null;
      const range = document.createRange();
      range.selectNodeContents(el);
      const r = range.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    };
    const box = (el: Element | null) => {
      if (!el || (el as HTMLElement).offsetParent === null) return null;
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    };
    return {
      noticeText: textBox(document.querySelector('.shell__notice')),
      noticeBackground: box(document.querySelector('.shell__notice')),
      headerControls: [...document.querySelectorAll('.shell__header > *')].map(box).filter(Boolean),
      headerBackground: box(document.querySelector('.shell__header')),
      heading: textBox(document.querySelector('main h1')),
      navControls: [...document.querySelectorAll('.shell-nav__list a, .shell-nav__list button')].map(box).filter(Boolean),
      navBackground: box(document.querySelector('.shell-nav')),
    };
  });
}

test.describe('safe areas (simulated insets)', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) !== 390, 'sets its own viewport');

  test('portrait: the testing notice and header clear the status bar; the bar clears the home indicator; backgrounds reach the edges', async ({ page }) => {
    await page.setViewportSize(PORTRAIT);
    await openApp(page, '/settings');
    await simulate(page, PORTRAIT.insets);
    const b = await boxes(page);
    expect(b.noticeText!.top).toBeGreaterThanOrEqual(PORTRAIT.insets.top);
    expect(b.noticeBackground!.top).toBe(0);
    for (const control of b.headerControls) expect(control!.top).toBeGreaterThanOrEqual(PORTRAIT.insets.top);
    for (const control of b.navControls) expect(control!.bottom).toBeLessThanOrEqual(PORTRAIT.height - PORTRAIT.insets.bottom + 0.5);
    expect(b.navBackground!.bottom).toBeCloseTo(PORTRAIT.height, 0);
  });

  test('landscape: no content or control sits under the camera cut-out on either side; backgrounds reach the edges', async ({ page }) => {
    await page.setViewportSize(LANDSCAPE);
    for (const path of ['/', '/library', '/journal', '/kitchen', '/settings', '/dev/compositions', '/dev/tools']) {
      await openApp(page, path);
      await simulate(page, LANDSCAPE.insets);
      const b = await boxes(page);
      const inside = (r: { left: number; right: number } | null, what: string) => {
        expect(r!.left, `${what} left on ${path}`).toBeGreaterThanOrEqual(LANDSCAPE.insets.left - 0.5);
        expect(r!.right, `${what} right on ${path}`).toBeLessThanOrEqual(LANDSCAPE.width - LANDSCAPE.insets.right + 0.5);
      };
      inside(b.noticeText, 'notice text');
      inside(b.heading, 'page heading');
      b.headerControls.forEach((c) => inside(c, 'header control'));
      b.navControls.forEach((c) => inside(c, 'navigation control'));
      for (const [name, bg] of [['notice', b.noticeBackground], ['header', b.headerBackground], ['navigation', b.navBackground]] as const) {
        expect(bg!.left, `${name} background`).toBe(0);
        expect(bg!.right, `${name} background`).toBeCloseTo(LANDSCAPE.width, 0);
      }
    }
  });

  test('landscape: the Capture dialog stays clear of the cut-out', async ({ page }) => {
    await page.setViewportSize(LANDSCAPE);
    await openApp(page, '/');
    await simulate(page, LANDSCAPE.insets);
    await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Capture' }).click();
    const dialog = await page.getByRole('dialog', { name: 'Capture' }).boundingBox();
    expect(dialog!.x).toBeGreaterThanOrEqual(LANDSCAPE.insets.left);
    expect(dialog!.x + dialog!.width).toBeLessThanOrEqual(LANDSCAPE.width - LANDSCAPE.insets.right);
  });

  test('without insets nothing gains extra space: the usual spacing, once', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openApp(page, '/settings');
    await simulate(page, { top: 0, right: 0, bottom: 0, left: 0 });
    const spacing = await page.evaluate(() => {
      const probe = document.createElement('div');
      probe.style.inlineSize = 'var(--space-s)';
      document.body.append(probe);
      const s = probe.getBoundingClientRect().width;
      probe.remove();
      const main = getComputedStyle(document.getElementById('main')!);
      const header = getComputedStyle(document.querySelector('.shell__header')!);
      const notice = getComputedStyle(document.querySelector('.shell__notice')!);
      return { s, mainLeft: parseFloat(main.paddingLeft), mainRight: parseFloat(main.paddingRight), headerTop: parseFloat(header.paddingTop), noticeLeft: parseFloat(notice.paddingLeft) };
    });
    expect(spacing.mainLeft).toBeCloseTo(spacing.s, 1);
    expect(spacing.mainRight).toBeCloseTo(spacing.s, 1);
    expect(spacing.noticeLeft).toBeCloseTo(spacing.s, 1);
    expect(spacing.headerTop).toBe(0);
  });
});

test.describe('safe-area investigation experiments (testing builds only, opt-in)', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) !== 390, 'sets its own viewport');

  const rows = (page: Page) =>
    page.evaluate(() => {
      const r = (s: string) => {
        const b = document.querySelector(s)!.getBoundingClientRect();
        return { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right) };
      };
      return { notice: r('.shell__notice'), header: r('.shell__header'), main: r('.shell__main'), nav: r('.shell-nav'), position: getComputedStyle(document.querySelector('.shell__notice')!).position };
    });
  const choose = (page: Page, experiments: string[]) => page.evaluate((e) => localStorage.setItem('gus.dev.shellExperiments', JSON.stringify(e)), experiments);

  test('off by default; sticky-top changes nothing visible; banner-below puts the header first', async ({ page }) => {
    await page.setViewportSize(PORTRAIT);
    await openApp(page, '/settings');
    await expect(page.locator('html')).not.toHaveAttribute('data-shell-experiment');
    const plain = await rows(page);
    expect(plain.position).toBe('static');

    await choose(page, ['sticky-top']);
    await openApp(page, '/settings');
    const sticky = await rows(page);
    expect(sticky.position).toBe('sticky');
    expect({ ...sticky, position: '' }).toEqual({ ...plain, position: '' });

    await choose(page, ['banner-below']);
    await openApp(page, '/settings');
    await simulate(page, PORTRAIT.insets);
    const below = await rows(page);
    expect(below.header.top).toBe(0);
    expect(below.notice.top).toBe(below.header.bottom);
    const b = await boxes(page);
    for (const control of b.headerControls) expect(control!.top).toBeGreaterThanOrEqual(PORTRAIT.insets.top);
    await choose(page, []);
  });

  test('landscape is unchanged by sticky-top', async ({ page }) => {
    await page.setViewportSize(LANDSCAPE);
    await openApp(page, '/settings');
    const plain = await rows(page);
    await choose(page, ['sticky-top']);
    await openApp(page, '/settings');
    const sticky = await rows(page);
    expect({ ...sticky, position: '' }).toEqual({ ...plain, position: '' });
    await choose(page, []);
  });

  test('the diagnostics report the top-edge sample point and any sticky box', async ({ page }) => {
    await page.setViewportSize(PORTRAIT);
    await openApp(page, '/dev/tools');
    await page.getByRole('button', { name: 'Read the screen' }).click();
    const text = page.getByLabel('Screen diagnostics text');
    await expect(text).toContainText('Top-edge sample point (centre, 4 px down): p.shell__notice');
    await expect(text).toContainText('Nearest fixed or sticky box: none (no qualifying top element)');
    await expect(text).toContainText('Effects: notice: filter none');
    await choose(page, ['sticky-top']);
    await openApp(page, '/dev/tools');
    await page.getByRole('button', { name: 'Read the screen' }).click();
    await expect(text).toContainText('Nearest fixed or sticky box: p.shell__notice');
    await expect(text).toContainText('Shell experiments: sticky-top');
    await choose(page, []);
  });
});

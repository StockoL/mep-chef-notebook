#!/usr/bin/env node
/**
 * Measured foundations (GUS_ROADMAP S0 acceptance): bundle size, start-up
 * time, and backup and restore time and memory, on this desk computer with
 * the installed Chrome. Desk figures only: device figures are recorded in
 * docs/gus/DEVICE_CHECKS.md.
 *
 *   npm run build && npm run measure
 *
 * Writes docs/gus/feasibility/measurements-desk.json. Uses only synthetic data
 * in throwaway databases (gus-measure-*), never a notebook.
 */
import { spawn } from 'node:child_process';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { chromium } from '@playwright/test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const results = { measuredAt: new Date().toISOString(), machine: `${process.platform} ${process.arch}, Node ${process.version}`, browser: '', bundle: {}, startup: {}, backup: [] };

// ─── Bundle size ──────────────────────────────────────────────────────────
function bundleSize() {
  const assets = join(root, 'dist', 'assets');
  const files = readdirSync(assets).map((name) => {
    const bytes = readFileSync(join(assets, name));
    return { name, bytes: bytes.length, gzip: gzipSync(bytes).length };
  });
  const sum = (ext) => files.filter((f) => f.name.endsWith(ext)).reduce((a, f) => ({ bytes: a.bytes + f.bytes, gzip: a.gzip + f.gzip }), { bytes: 0, gzip: 0 });
  const fonts = readdirSync(join(root, 'dist', 'fonts')).filter((n) => n.endsWith('.woff2')).reduce((a, n) => a + statSync(join(root, 'dist', 'fonts', n)).size, 0);
  const sw = readFileSync(join(root, 'dist', 'sw.js'), 'utf8');
  return { js: sum('.js'), css: sum('.css'), fontsWoff2Bytes: fonts, precacheEntries: (sw.match(/url:"/g) ?? []).length };
}

/** Starts Vite (dev or preview) with Node directly, no shell. */
function serve(args, url) {
  const child = spawn(process.execPath, [join(root, 'node_modules', 'vite', 'bin', 'vite.js'), ...args], { cwd: root, stdio: 'ignore' });
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const poll = async () => {
      try {
        await fetch(url);
        resolve(child);
      } catch {
        if (Date.now() - started > 60_000) reject(new Error(`${url} didn't start`));
        else setTimeout(poll, 300);
      }
    };
    poll();
  });
}

const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

// ─── Start-up ─────────────────────────────────────────────────────────────
async function startup(browser) {
  const runs = { cold: [], warm: [], coldThrottled: [] };
  for (let i = 0; i < 5; i++) {
    for (const mode of ['cold', 'coldThrottled']) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await context.newPage();
      if (mode === 'coldThrottled') {
        const cdp = await context.newCDPSession(page);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      }
      await page.goto('http://localhost:4174/settings');
      await page.locator('main#main h1').waitFor();
      runs[mode].push(await page.evaluate(() => performance.now()));
      // Warm: the same context again, now with the service worker and caches.
      if (mode === 'cold') {
        await page.evaluate(async () => navigator.serviceWorker.ready);
        await page.goto('http://localhost:4174/settings');
        await page.locator('main#main h1').waitFor();
        runs.warm.push(await page.evaluate(() => performance.now()));
      }
      await context.close();
    }
  }
  return Object.fromEntries(Object.entries(runs).map(([k, v]) => [k, { medianMsToHeading: Math.round(median(v)), runs: v.map(Math.round) }]));
}

// ─── Backup and restore ───────────────────────────────────────────────────
async function backup(browser, count, sizeMb) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');
  await page.goto('http://localhost:5174/settings');
  await page.locator('main#main h1').waitFor();

  let peak = 0;
  let sampling = false;
  const sample = async () => {
    while (sampling) {
      const { metrics } = await cdp.send('Performance.getMetrics');
      peak = Math.max(peak, metrics.find((m) => m.name === 'JSHeapUsedSize').value);
      await new Promise((r) => setTimeout(r, 50));
    }
  };
  const heapNow = async () => (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'JSHeapUsedSize').value;
  const measure = async (label, fn) => {
    await cdp.send('HeapProfiler.collectGarbage');
    const before = await heapNow();
    peak = before;
    sampling = true;
    const sampler = sample();
    const ms = await page.evaluate(fn);
    sampling = false;
    await sampler;
    return { step: label, ms: Math.round(ms), heapBeforeMb: +(before / 1e6).toFixed(1), heapPeakMb: +(peak / 1e6).toFixed(1), heapRiseMb: +((peak - before) / 1e6).toFixed(1) };
  };

  // Fill a throwaway database with synthetic media.
  await page.evaluate(
    async ({ count, sizeMb }) => {
      const { GusDatabase } = await import('/src/data/schema.ts');
      const { ensureNotebook } = await import('/src/data/records.ts');
      const { addMedia } = await import('/src/data/mediaStore.ts');
      const db = new GusDatabase('gus-measure-source');
      await db.delete();
      await db.open();
      await ensureNotebook(db);
      for (let i = 0; i < count; i++) {
        const bytes = new Uint8Array(sizeMb * 1_000_000);
        for (let o = 0; o < bytes.length; o += 65536) crypto.getRandomValues(bytes.subarray(o, Math.min(o + 65536, bytes.length)));
        await addMedia(db, new Blob([bytes], { type: 'image/jpeg' }), { restriction: 'personal' });
      }
      db.close();
    },
    { count, sizeMb },
  );

  const steps = [];
  steps.push(
    await measure('backup streamed (chunks discarded, as to a file on the desk)', async () => {
      const { GusDatabase } = await import('/src/data/schema.ts');
      const { writeBackup } = await import('/src/data/backup/writeBackup.ts');
      const db = new GusDatabase('gus-measure-source');
      await db.open();
      const t = performance.now();
      let bytes = 0;
      await writeBackup(db, (chunk) => void (bytes += chunk.length), { appVersion: 'measure' });
      db.close();
      return performance.now() - t;
    }),
  );
  steps.push(
    await measure('backup collected into one Blob (the download path, as on iOS)', async () => {
      const { GusDatabase } = await import('/src/data/schema.ts');
      const { backupToBlob } = await import('/src/data/backup/writeBackup.ts');
      const db = new GusDatabase('gus-measure-source');
      await db.open();
      const t = performance.now();
      const { blob } = await backupToBlob(db, { appVersion: 'measure' });
      window.__gusMeasureBlob = blob;
      db.close();
      return performance.now() - t;
    }),
  );
  steps.push(
    await measure('restore from that Blob into a staging database, every hash checked', async () => {
      const { GusDatabase } = await import('/src/data/schema.ts');
      const { restoreBackup } = await import('/src/data/backup/restoreBackup.ts');
      const staging = new GusDatabase('gus-measure-staging');
      await staging.delete();
      await staging.open();
      const t = performance.now();
      await restoreBackup(staging, window.__gusMeasureBlob);
      const ms = performance.now() - t;
      staging.close();
      return ms;
    }),
  );
  await page.evaluate(async () => {
    const { GusDatabase } = await import('/src/data/schema.ts');
    await GusDatabase.delete('gus-measure-source');
    await GusDatabase.delete('gus-measure-staging');
    delete window.__gusMeasureBlob;
  });
  await context.close();
  return { media: `${count} × ${sizeMb} MB`, totalMb: count * sizeMb, steps };
}

const preview = await serve(['preview', '--port', '4174', '--strictPort'], 'http://localhost:4174');
const dev = await serve(['--port', '5174', '--strictPort'], 'http://localhost:5174');
const browser = await chromium.launch({ channel: 'chrome' });
results.browser = `Chrome ${browser.version()}`;
try {
  results.bundle = bundleSize();
  results.startup = await startup(browser);
  for (const [count, size] of [
    [25, 1],
    [100, 1],
    [20, 10],
  ]) {
    results.backup.push(await backup(browser, count, size));
    console.log(JSON.stringify(results.backup.at(-1)));
  }
} finally {
  await browser.close();
  for (const child of [preview, dev]) child.kill();
}
writeFileSync(join(root, 'docs', 'gus', 'feasibility', 'measurements-desk.json'), JSON.stringify(results, null, 2) + '\n');
console.log(JSON.stringify({ bundle: results.bundle, startup: results.startup }, null, 2));

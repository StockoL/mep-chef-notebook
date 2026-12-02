/**
 * Screen diagnostics for the portrait safe-area investigation (S1 device
 * checks, DEVICE_CHECKS.md §6). Temporary, testing builds only. It reports
 * what this installed copy is actually running and measuring, as text to copy:
 * nothing here changes the layout.
 *
 * Safe-area values are read by measuring probe elements, because a custom
 * property holding env(...) can't be read back resolved.
 */

import { DEPLOYMENT } from '../../config/deployment';
import { serviceWorkerStatus } from '../../platform/serviceWorker';
import { shellExperiments } from '../../ui/shell/shellExperiments';

type Lines = string[];
const px = (n: number) => `${Math.round(n * 10) / 10}`;

function rect(el: Element | null): string {
  if (!el) return 'not on this screen';
  const r = el.getBoundingClientRect();
  return `top ${px(r.top)}, bottom ${px(r.bottom)}, left ${px(r.left)}, right ${px(r.right)}, height ${px(r.height)}`;
}

function box(el: Element | null): string {
  if (!el) return 'not on this screen';
  const s = getComputedStyle(el);
  return `padding ${s.paddingTop} ${s.paddingRight} ${s.paddingBottom} ${s.paddingLeft}; margin-top ${s.marginTop}; position ${s.position}; height ${s.height}`;
}

/** Measures `value` as a padding on a hidden probe, so env() and var() come back resolved. */
function measure(values: Record<string, string>): Record<string, string> {
  const probe = document.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;inset:0 auto auto 0;';
  document.body.append(probe);
  const out: Record<string, string> = {};
  for (const [label, value] of Object.entries(values)) {
    probe.style.paddingTop = '0px';
    probe.style.paddingTop = value;
    out[label] = getComputedStyle(probe).paddingTop;
  }
  probe.remove();
  return out;
}

const meta = (name: string) => document.querySelector(`meta[name="${name}"]`)?.getAttribute('content') ?? 'absent';

export async function readScreenDiagnostics(): Promise<string> {
  const lines: Lines = [];
  const add = (label: string, value: unknown) => lines.push(`${label}: ${String(value)}`);

  add('Taken', new Date().toISOString());
  add('Build', `${__APP_VERSION__} · ${__GUS_BUILD__} · ${DEPLOYMENT}`);
  add('Device', navigator.userAgent);
  add(
    'Stylesheets',
    [...document.styleSheets].map((s) => (s.href ? new URL(s.href).pathname : 'inline')).join(', ') || 'none',
  );

  // Service worker and updates.
  const registration = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
  add('Service worker controls this page', 'serviceWorker' in navigator ? Boolean(navigator.serviceWorker.controller) : 'not supported');
  add('Registration', registration ? `scope ${new URL(registration.scope).pathname}; active ${registration.active?.state ?? 'none'}; waiting ${registration.waiting ? registration.waiting.state : 'none'}; installing ${registration.installing ? registration.installing.state : 'none'}` : 'none');
  add('Update waiting (this page)', serviceWorkerStatus.updateWaiting);
  add('Last update check', serviceWorkerStatus.lastUpdateCheck ?? 'none since opening');
  add('Caches', 'caches' in window ? (await caches.keys()).join(', ') || 'none' : 'not supported');

  // Display mode and status bar.
  add('Display mode standalone', matchMedia('(display-mode: standalone)').matches);
  add('navigator.standalone (iOS)', (navigator as Navigator & { standalone?: boolean }).standalone ?? 'not reported');
  add('Orientation', screen.orientation?.type ?? (matchMedia('(orientation: portrait)').matches ? 'portrait' : 'landscape'));
  add('meta viewport', meta('viewport'));
  add('meta apple-mobile-web-app-status-bar-style', meta('apple-mobile-web-app-status-bar-style'));
  add('meta apple-mobile-web-app-capable', meta('apple-mobile-web-app-capable'));
  add('meta mobile-web-app-capable', meta('mobile-web-app-capable'));
  add('meta theme-color', [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => `${m.getAttribute('content')}${m.getAttribute('media') ? ` (${m.getAttribute('media')})` : ''}`).join(', ') || 'absent');

  // Viewport.
  add('window inner', `${innerWidth} × ${innerHeight}`);
  add('documentElement client', `${document.documentElement.clientWidth} × ${document.documentElement.clientHeight}`);
  const vv = window.visualViewport;
  add('visualViewport', vv ? `${px(vv.width)} × ${px(vv.height)}, offsetTop ${px(vv.offsetTop)}, pageTop ${px(vv.pageTop)}, scale ${vv.scale}` : 'not supported');
  add('screen', `${screen.width} × ${screen.height}, devicePixelRatio ${devicePixelRatio}`);
  add('Scroll', `window.scrollY ${px(scrollY)}; scrollingElement.scrollTop ${px(document.scrollingElement?.scrollTop ?? 0)}; scrollHeight ${document.documentElement.scrollHeight}`);

  // Safe areas: the raw environment values and LooseLeaf's properties built from them.
  const safe = measure({
    'env top': 'env(safe-area-inset-top, 0px)',
    'env right': 'env(safe-area-inset-right, 0px)',
    'env bottom': 'env(safe-area-inset-bottom, 0px)',
    'env left': 'env(safe-area-inset-left, 0px)',
    '--safe-top': 'var(--safe-top, -1px)',
    '--safe-bottom': 'var(--safe-bottom, -1px)',
    '100dvh': '100dvh',
    '100svh': '100svh',
    '100lvh': '100lvh',
    '100vh': '100vh',
  });
  for (const [label, value] of Object.entries(safe)) add(`Measured ${label}`, value);

  // The shell's rows.
  const html = document.documentElement;
  add('html', `${rect(html)} | ${box(html)}`);
  add('body', `${rect(document.body)} | ${box(document.body)}`);
  for (const selector of ['.shell', '.shell__notice', '.shell__header', '.shell__main', '.shell-nav']) {
    const el = document.querySelector(selector);
    add(selector, `${rect(el)} | ${box(el)}`);
  }
  const notice = document.querySelector('.shell__notice');
  if (notice) {
    const text = document.createRange();
    text.selectNodeContents(notice);
    add('.shell__notice text', rect(text as unknown as Element));
  }

  // Compositing effects that could blur the banner (none is expected: shell.css sets none).
  const effects = (el: Element | null) => {
    if (!el) return 'not on this screen';
    const c = getComputedStyle(el) as CSSStyleDeclaration & { webkitBackdropFilter?: string; webkitMaskImage?: string };
    return [
      `filter ${c.filter}`,
      `backdrop-filter ${c.backdropFilter || c.webkitBackdropFilter || 'none'}`,
      `opacity ${c.opacity}`,
      `mask ${c.maskImage || c.webkitMaskImage || 'none'}`,
      `transform ${c.transform}`,
      `will-change ${c.willChange}`,
      `mix-blend-mode ${c.mixBlendMode}`,
      `isolation ${c.isolation}`,
      `position ${c.position}`,
      `z-index ${c.zIndex}`,
      `background ${c.backgroundColor}`,
    ].join('; ');
  };
  add('Effects: notice', effects(notice));
  add('Effects: shell', effects(document.querySelector('.shell')));
  add('Effects: body', effects(document.body));
  add('Effects: html', effects(html));
  if (notice) {
    const c = getComputedStyle(notice) as CSSStyleDeclaration & { webkitFontSmoothing?: string };
    add('Notice text', `font ${c.fontFamily.split(',')[0]} ${c.fontSize} ${c.fontWeight}; -webkit-font-smoothing ${c.webkitFontSmoothing ?? 'not reported'}; text-rendering ${c.textRendering}`);
  }

  // What iOS reportedly samples for its top edge (third-party reading of WebKit): the element
  // 4 px below the top centre, and the nearest fixed or sticky box around it.
  const hit = document.elementFromPoint(innerWidth / 2, 4);
  let candidate: Element | null = hit;
  while (candidate && !['fixed', 'sticky'].includes(getComputedStyle(candidate).position)) candidate = candidate.parentElement;
  const name = (el: Element | null) => (el ? `${el.tagName.toLowerCase()}${el.className ? `.${String(el.className).trim().split(/\s+/).join('.')}` : ''}` : 'none');
  add('Top-edge sample point (centre, 4 px down)', name(hit));
  add('Nearest fixed or sticky box', candidate ? `${name(candidate)} | ${rect(candidate)} | background ${getComputedStyle(candidate).backgroundColor}` : 'none (no qualifying top element)');
  add('Shell experiments', shellExperiments().join(', ') || 'none');
  return lines.join('\n');
}

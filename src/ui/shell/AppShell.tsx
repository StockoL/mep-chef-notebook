/**
 * The shell (GUS_ARCHITECTURE §11.1, D104): five destinations, with Capture
 * as the central action rather than a place.
 *   Mobile: bottom navigation; Settings in the header.
 *   Desk:   a sidebar; Settings at its foot.
 * The same links serve both; CSS chooses where they sit, so there's one
 * navigation landmark either way. Global search arrives with S4.
 */

import type { ComponentChildren } from 'preact';
import { refinedPresentation } from '../presentation';
import { Icon, type IconName } from '../primitives/Icon';

export interface Destination {
  href: string;
  label: string;
  icon: IconName;
}

interface AppShellProps {
  destinations: Destination[];
  /** The current path, to mark where the chef is. */
  path: string;
  onCapture: () => void;
  /** A permanent notice for non-production builds ("Preview: data here is temporary"). */
  notice: string | null;
  children: ComponentChildren;
}

/**
 * The wordmark. Refined preview (S1.1): the intended lowercase `gus.` (GUS §80, B-1),
 * read as "Gus" by screen readers rather than "gus dot".
 */
function Wordmark() {
  if (!refinedPresentation()) return <>Gus</>;
  return (
    <>
      <span aria-hidden="true">
        gus<span class="wordmark__stop">.</span>
      </span>
      <span class="visually-hidden">Gus</span>
    </>
  );
}

function isCurrent(href: string, path: string): boolean {
  return href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`);
}

export function AppShell({ destinations, path, onCapture, notice, children }: AppShellProps) {
  const [first, second, ...rest] = destinations;
  const link = (destination: Destination) => (
    <li key={destination.href} class="shell-nav__item">
      <a class="shell-nav__link" href={destination.href} aria-current={isCurrent(destination.href, path) ? 'page' : undefined}>
        <Icon name={destination.icon} />
        <span class="shell-nav__label">{destination.label}</span>
      </a>
    </li>
  );

  return (
    <div class="shell">
      <a class="skip-link" href="#main">
        Skip to content
      </a>
      {notice && (
        <p class="shell__notice" role="note">
          {notice}
        </p>
      )}
      <header class="shell__header">
        <span class="shell__brand">
          <Wordmark />
        </span>
        <a class="shell__settings" href="/settings" aria-current={isCurrent('/settings', path) ? 'page' : undefined}>
          <Icon name="settings" />
          <span class="shell-nav__label">Settings</span>
        </a>
      </header>
      <nav class="shell-nav" aria-label="Main">
        <span class="shell-nav__brand" aria-hidden="true">
          <Wordmark />
        </span>
        <ul class="shell-nav__list" role="list">
          {first && link(first)}
          {second && link(second)}
          <li class="shell-nav__item shell-nav__item--capture">
            <button type="button" class="shell-nav__capture" onClick={onCapture}>
              <Icon name="capture" />
              <span class="shell-nav__label">Capture</span>
            </button>
          </li>
          {rest.map(link)}
        </ul>
        <a class="shell-nav__link shell-nav__settings" href="/settings" aria-current={isCurrent('/settings', path) ? 'page' : undefined}>
          <Icon name="settings" />
          <span class="shell-nav__label">Settings</span>
        </a>
      </nav>
      <main id="main" class="shell__main" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}

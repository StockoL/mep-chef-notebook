/**
 * The four compositions (GUS_ARCHITECTURE §11.3, D104):
 *   Focused           one task, one column at a readable measure
 *   CollectionDetail  a list and the selected item
 *   ContentContext    a record and what surrounds it (sources, evidence, notes)
 *   ParallelWorkspace two pieces of work side by side (evidence and a draft)
 *
 * On the desk, regions sit side by side. On narrow screens one region shows
 * at a time, and switching keeps each region's selection, scroll position and
 * unsaved work (directive §30): every region stays mounted (only hidden), and
 * each region's scroll position is saved when it's left and restored when it's
 * shown again. No tabbed workspace or docking system beyond this.
 *
 * Content before surrounding interface (D124): a composition may give each region
 * a minimum width in rem. Regions sit side by side only when the composition's
 * own width can hold them all; otherwise it behaves as on a narrow screen, one
 * region at a time, even on a wide one. Measured in rem, so larger text folds
 * sooner. Never decided by device identity.
 */

import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useWide } from '../hooks/useWide';
import { markReturn } from '../scrollMemory';
import { Icon } from '../primitives/Icon';

/** The element the screen scrolls in: the shell's <main> (src/ui/shell/AppShell.tsx), or the page outside the shell. */
function scrollContainer(): HTMLElement {
  return document.getElementById('main') ?? (document.scrollingElement as HTMLElement) ?? document.documentElement;
}

export function Focused({ children }: { children: ComponentChildren }) {
  return <div class="composition-focused flow">{children}</div>;
}

export interface Region {
  id: string;
  /** Names the region for switching and for assistive technology. */
  label: string;
  content: ComponentChildren;
}

type Layout = 'collection-detail' | 'content-context' | 'parallel';

interface RegionsProps {
  /** Unique on the page: used for element ids. */
  name: string;
  layout: Layout;
  regions: Region[];
  /** The region shown on narrow screens. Controlled when given with `onActiveChange`. */
  active?: string;
  onActiveChange?: (id: string) => void;
  /** Minimum widths in rem, one per region, gaps included in the last; side by side only when they all fit. */
  minWidths?: number[];
}

/** Whether `ref`'s element is at least `rem` wide (when asked), following resizes and text size. */
function useFits(ref: { current: HTMLElement | null }, rem: number | null): boolean {
  const [fits, setFits] = useState(true);
  useLayoutEffect(() => {
    const el = ref.current;
    if (rem === null || !el) {
      setFits(true);
      return;
    }
    const measure = () => setFits(el.clientWidth >= rem * (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [rem]);
  return fits;
}

/** Shared by the three multi-region compositions. */
function Regions({ name, layout, regions, active: controlled, onActiveChange, minWidths }: RegionsProps) {
  const container = useRef<HTMLDivElement>(null);
  const wideScreen = useWide();
  const fits = useFits(container, wideScreen && minWidths ? minWidths.reduce((a, b) => a + b, 0) : null);
  const wide = wideScreen && fits;
  const [uncontrolled, setUncontrolled] = useState(regions[0]?.id ?? '');
  const active = controlled ?? uncontrolled;
  const scrollPositions = useRef(new Map<string, number>());
  const shown = useRef(active);
  const tabRefs = useRef(new Map<string, HTMLButtonElement>());

  const show = (id: string) => {
    if (id === active) return;
    if (onActiveChange) onActiveChange(id);
    else setUncontrolled(id);
  };

  // Record where the shown region is scrolled to, however the switch happens
  // (a tab, "Back to…", or the parent choosing an item).
  useEffect(() => {
    if (wide) return;
    const scroller = scrollContainer();
    const record = () => scrollPositions.current.set(shown.current, scroller.scrollTop);
    scroller.addEventListener('scroll', record, { passive: true });
    return () => scroller.removeEventListener('scroll', record);
  }, [wide]);

  // After switching, put the region now shown back where it was: at once, not animated.
  useLayoutEffect(() => {
    if (shown.current === active) return;
    shown.current = active;
    if (!wide) scrollContainer().scrollTo({ top: scrollPositions.current.get(active) ?? 0, behavior: 'instant' });
  }, [active, wide]);

  const onTabKey = (event: KeyboardEvent, index: number) => {
    const keys: Record<string, number> = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: regions.length - 1 };
    if (!(event.key in keys)) return;
    event.preventDefault();
    const next = regions[(keys[event.key]! + regions.length) % regions.length]!;
    show(next.id);
    tabRefs.current.get(next.id)?.focus();
  };

  const useTabs = !wide && layout !== 'collection-detail';
  const backTo = layout === 'collection-detail' && !wide && active !== regions[0]?.id ? regions[0] : null;

  return (
    <div class="regions" ref={container} data-layout={layout} data-wide={wide ? 'true' : 'false'}>
      {useTabs && (
        <div class="tabs__list regions__tabs" role="tablist" aria-label={`${regions.map((r) => r.label).join(' and ')}`}>
          {regions.map((region, index) => (
            <button
              key={region.id}
              ref={(el) => void (el ? tabRefs.current.set(region.id, el) : tabRefs.current.delete(region.id))}
              type="button"
              role="tab"
              class="tabs__tab"
              id={`${name}-tab-${region.id}`}
              aria-controls={`${name}-panel-${region.id}`}
              aria-selected={region.id === active ? 'true' : 'false'}
              tabIndex={region.id === active ? 0 : -1}
              onClick={() => show(region.id)}
              onKeyDown={(event) => onTabKey(event, index)}
            >
              {region.label}
            </button>
          ))}
        </div>
      )}
      {regions.map((region) => {
        const hidden = !wide && region.id !== active;
        return (
          <section
            key={region.id}
            class="regions__region"
            id={`${name}-panel-${region.id}`}
            data-region={region.id}
            hidden={hidden}
            role={useTabs ? 'tabpanel' : undefined}
            aria-labelledby={useTabs ? `${name}-tab-${region.id}` : undefined}
            aria-label={useTabs ? undefined : region.label}
            // On the desk each region scrolls on its own, so it must be reachable from the keyboard.
            tabIndex={wide ? 0 : undefined}
          >
            {backTo && region.id === active && (
              <button
                type="button"
                class="button regions__back"
                data-variant="ghost"
                onClick={() => {
                  // A return: if this changes the route, the shell restores the list's place (scrollMemory.ts).
                  markReturn();
                  show(backTo.id);
                }}
              >
                <Icon name="back" />
                <span>Back to {backTo.label.toLowerCase()}</span>
              </button>
            )}
            {region.content}
          </section>
        );
      })}
    </div>
  );
}

/**
 * A list and the selected item. On narrow screens the list shows first;
 * choosing an item shows the detail (call `onActiveChange('detail')`), and
 * "Back to …" returns to the list where it was.
 */
export function CollectionDetail(props: { name: string; collection: Region; detail: Region; active?: string; onActiveChange?: (id: string) => void; minWidths?: [number, number] }) {
  return <Regions name={props.name} layout="collection-detail" regions={[props.collection, props.detail]} active={props.active} onActiveChange={props.onActiveChange} minWidths={props.minWidths} />;
}

/** A record with its surroundings beside it (desk) or a tab away (narrow). */
export function ContentContext(props: { name: string; content: Region; context: Region; active?: string; onActiveChange?: (id: string) => void }) {
  return <Regions name={props.name} layout="content-context" regions={[props.content, props.context]} active={props.active} onActiveChange={props.onActiveChange} />;
}

/** Two pieces of work side by side (desk) or a tab apart (narrow). */
export function ParallelWorkspace(props: { name: string; regions: [Region, Region]; active?: string; onActiveChange?: (id: string) => void; minWidths?: [number, number] }) {
  return <Regions name={props.name} layout="parallel" regions={props.regions} active={props.active} onActiveChange={props.onActiveChange} minWidths={props.minWidths} />;
}

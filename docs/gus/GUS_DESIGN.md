# Gus design system

**Status**: *Canonical* (D125, 2 Dec 2026). Contemporary Editorial, as refined in S1.1 (A′) and approved on the iPhone, is the visual and compositional foundation of Gus. Compact tablets are a first-class target (D124). The exploration that led here is in `reports/S1.1-design-exploration.md` and `reports/S1.1-composition-review.md`. Screenshots: `s1.1-review/` (exploration) and `s1-final/` (as consolidated).

**Ambition**: quiet craftsmanship. The authority of a well-typeset culinary reference with the precision of a professional instrument. Personality comes from the quality of type, material and interaction, not from conspicuous style.

## 1. Three tiers

| Tier | What | Where |
| --- | --- | --- |
| Foundations | Compiled tokens (colour, type scale, space, radii, fonts); Gus extension tokens (type roles, structure colours, elevation, motion, quantity column) | `design/gus-tokens.json` → `src/styles/gus-tokens.css` (`npm run tokens`); `src/styles/global/foundation.css`; `src/styles/fonts.css` |
| Components | Buttons, segmented control, fields, grouped list, notices, dialogs; shell and navigation | `src/styles/blocks/controls.css`, `shell.css`, `regions.css`, `page.css` |
| Culinary patterns | Library, recipe identity, formulation chooser, operational status, quantities and units, recipe lines, nested preparations, method | `src/styles/blocks/library.css`; markup in `src/features/library/` |

Motion is its own layer (`blocks/motion.css`, `src/ui/motion/entrances.ts`). Blocks use semantic tokens only, never literal colours, except the documented foundation values.

## 2. LooseLeaf relationship and intentional departures

Gus builds on LooseLeaf 2.5.1: its layers, compositions, primitives and token compiler. Departures are recorded here, not silently replaced:

1. **Semantic colours are literal approved values** for both schemes, not ramp references. The neutral hue is warmed to 85, chroma 0.01, for anything still drawn from the ramp. `npm run tokens:check` keeps all 22 contrast pairs.
2. **Extension tokens LooseLeaf has none for** (`foundation.css`):
   - **Type roles**: `--font-reading`, `--font-ui` and `--reading-size`.
   - **Structure**: `--color-rule`, `--color-selected`, `--color-marker` and `--radius-group`.
   - **Elevation**: `--edge`, `--edge-highlight`, `--elevation-recessed`, `--elevation-raised` and `--elevation-floating`. LooseLeaf's `--shadow-*` tokens are unused; Gus needs recessed and edge-highlighted surfaces.
   - **Motion**: `--motion-quick`, `--motion-base`, `--motion-ease` and `--press`.
   - **Quantities**: `--quantity-column`.

   Colours use `light-dark()`.
3. **Touch target**: Gus sets `--target-min: var(--tap)` (48 px) on `:root`. LooseLeaf's own 2.75rem value on `:root` outranked the earlier `html` override, so buttons measured 46.75 px until 2 Dec 2026.
4. **Exceptions in LooseLeaf's utilities layer**: `blocks/exceptions.css` holds only icon sizes, because LooseLeaf sizes `.icon` in `utilities`, which outranks blocks.
5. **Fonts**: no web-font import (unchanged). The heading font is Newsreader, not LooseLeaf's default.
6. **Upstream candidates** (added to GUS_ARCHITECTURE §10): a recessed and edge elevation scale, and a segmented-control component.

## 3. Typography

| Role | Face | Use |
| --- | --- | --- |
| Reading | **Newsreader** (variable, optical sizes, 200–800, roman only) | Titles, record names, recipe lines, method, list names, the wordmark |
| Interface | **DM Sans** (variable) | Controls, labels, metadata, quantities, navigation, notices |

- **Page titles**: step 3, weight 450, tracking −0.015 em.
- **Record names**: step 4 (capped at 10 vw), weight 500, balanced wrapping.
- **Reading text**: step 0 × 1.08. In two-column recipes, step 0.
- **Section labels**: on pages, Newsreader step 1 at 500. Inside a record, DM Sans small capitals (step −1, 600, +0.06 em).
- **Names never hyphenate automatically** (`hyphens: manual` on headings, record and formulation names, ingredient names and the wordmark). Prose may.
- **No faked styles**: `font-synthesis: none`, and no italic is shipped for Newsreader.
- **Self-hosted and precached**:
  - Newsreader: Latin and Latin-extended files;
  - its metric-matched fallback is Georgia at `size-adjust` 92.65 %, ascent 79.33 %, descent 28.6 %, measured with fontTools;
  - licences are in `public/fonts/OFL-*.txt`.
- **Text size**: follows the device (DECISION 26). Everything is in rem.

## 4. Colour

| Role | Light | Dark |
| --- | --- | --- |
| `surface` | `#f6f3ec` | `#171614` |
| `surface-raised` | `#fffdf8` | `#201e1b` |
| `surface-sunken` | `#eee9df` | `#12110f` |
| `text` | `#211f1b` | `#ece7dd` |
| `text-muted` | `#665f54` | `#a7a094` |
| `border` / `border-strong` | `#e5dfd3` / `#a39c8f` | `#2f2c27` / `#6d675d` |
| `rule` (hairlines in groups) | `#ebe5da` | `#2a2723` |
| `selected` | `#f3eee4` | `#262420` |
| `action`, `link`, `marker` | `#2e5a43` | `#9cc8ad` |
| `action-hover` | `#234634` | `#b8dcc6` |
| `action-text` | `#ffffff` | `#12110f` |

Status colours are unchanged (ramp-derived). The action colour marks the one decisive action on a screen, the chosen state's marker, links in prose and the current place. Light mode is the reference for bright kitchens. Computed WCAG contrast ratios:

| Pair | Ratio |
| --- | --- |
| Text on the surface | 14.85:1 |
| Muted text on the surface | 5.69:1 |
| Action on the surface | 7.12:1 |
| White on the action colour | 7.9:1 |
| Dark mode, text | 14.67:1 |
| Dark mode, muted text | 6.97:1 |

## 5. Surfaces, elevation and shape

- **Three levels**:
  - **recessed**: tracks, fields, the nested well; a sunken tone and an inner shadow;
  - **page**: the surface;
  - **raised or floating**: controls and the chosen segment are raised; grouped lists, the record page beside a list and dialogs float.
- **Depth means structure or interactivity, never decoration.** No glass and no card per item.
- **Radii**: controls 8 px, surfaces 10 px, groups 10 px, pills fully round.
- **Grouped collections**: one floating surface with hairline dividers. The current row is tinted, with a 3 px marker bar.

## 6. Interaction and motion

- **States**:
  - **press**: 1 px in, with the shadow turning inward; segments scale to 0.97;
  - **hover**: a tone shift;
  - **focus**: always visible from the keyboard (3 px offset, rounded);
  - **selected**: a neutral tint plus a marker;
  - **primary**: the action colour (`data-variant="primary"`).
- **Motion is subordinate to interaction**:
  - transitions are 140 ms (state) and 240 ms (disclosure, entrance), easing `cubic-bezier(0.25, 0.1, 0.25, 1)`;
  - an **arriving record** fades in from 35 % with a 14 px slide (phone) or 6 px rise (beside the list), by Web Animations started before the first frame;
  - **never view transitions**, and nothing waits on or blocks an animation (the S1.1 fault: ~4 s stalls and lost taps);
  - changes inside a record (scale, formulation, revision) have no screen animation; their controls acknowledge them;
  - disclosures open smoothly where the browser supports animating `::details-content`;
  - a confirmation settles in place;
  - all motion is off with reduced motion.
- **Focus management**:
  - after navigation, focus moves to the new page heading, so screen readers announce it;
  - the ring is shown for keyboard users and hidden after a tap (`src/ui/inputModality.ts`).
- **Budgets** (regression-tested): a tap opens a record and changes the scale within 500 ms in the browser tests, including a tap made while a record is still arriving.

## 7. Composition and responsive behaviour

**Working contexts** (D124): phone, compact tablet and desktop, with the full feature set in each. Layouts respond to space, content and input, never to device identity.

**Shell**:
- **Phone**:
  - a compact header (wordmark, Settings) and a bottom bar of five equal places;
  - **Capture** is a raised round action at the bar's centre, in the action colour, inside the bar;
  - the current place takes the action colour;
  - at the largest text sizes, labels shorten with an ellipsis rather than widen the page.
- **900–1200 px** (at default text size): an **icon rail** with short labels.
- **Desk (from 1200 px)**: the sidebar with full labels, and Capture first.
- **Safe-area padding** comes from `env(safe-area-inset-*)` through LooseLeaf's `--safe-*`; the topmost row takes the top inset once.
- **The top rows are sticky** at the top (D126). There's no visual change; it gives iOS's installed-web-app top edge a solid colour instead of a blur over the top row.

**Collection and detail (the Library)**:
- The list and the open record sit side by side only when **both fit**: the list at least **15 rem**, the record at least **40 rem**. That's 34 rem of recipe, plus about 4.25 rem of record padding, plus about 1.6 rem of gap; 55 rem of composition width in all.
- Below that, even on a wide screen, the list **folds away** while a record is open. "Back to library" returns to it with its search, list, kitchen and scroll position intact.
- **Every return path** keeps the place: history back and forward (iOS swipe-back), and "Back to …". Positions are kept per screen and restored before paint, while going forward starts at the top (`src/ui/scrollMemory.ts`).
- Measured on the composition itself (`Compositions.tsx`, `minWidths`), in rem, so larger text folds sooner.
- At the default text size this means:
  - 960 × 600 landscape folds;
  - 1133 × 744 and the desk keep both.

**Recipe**:
- Ingredients and method sit **side by side when the record is at least 34 rem wide** (a container query on the record); otherwise they stack.
- Not lowered for compact tablets: 600 × 960 portrait stacks (33.2 rem), deliberately.

**Phone and narrow record header**: the page title steps back to a small label, and the kitchen chooser stays in view beside it. "Back to library" sits close above the record.

## 8. Culinary patterns

- **Recipe identity**: kind (small), then the name (Newsreader), then one summary line, for example "Makes 2 kg · In force in Example Kitchen", or with several formulations "… : its own formulation".
- **Formulation chooser**:
  - **Layout**: one grouped surface with a radio-like marker for the formulation **being read**. The name comes first; beneath it, smaller, only what tells it apart (kitchen, your practice, experimental, no adopted revision, a copy, or the Mep category).
  - **In force**: shown separately, as a badge with a check ("In force in Example Kitchen"), and in the summary line.
  - **One formulation**: no marker, no badge.
  - **Full metadata**: kitchen, workplace status, personal practice, development, source, labels, Mep category and derivation, in one "About this formulation" disclosure.
- **Operational status**:
  - **Notices are compact**: a coloured edge, step −1, the key fact first in bold.
  - **Unresolved**: "**Not in force in Example Kitchen.** More than one could be: choose one." (or "None can be used here automatically: choose one to use it here."; or "None has an adopted revision yet.").
  - **Mep's earlier pick**: always "a suggestion, not a choice".
  - **The decisive action**: "Use this one in Example Kitchen" is the primary button.
- **Quantities and units**:
  - the amount in DM Sans 600 with tabular figures, the unit smaller (0.82 em) and muted, 0.2 em apart, right-aligned in a 4.5 em column (3.9 em in two-column recipes);
  - presentation only: the text read aloud and copied is the stored expression ("2.5kg");
  - an unrecorded amount shows "—".
- **Recipe lines**: ingredient names as text with a faint underline (WCAG 1.4.1); the state muted; notes small.
- **Nested preparations**: "What goes in" opens across the whole line into a recessed well.
- **Method**: numbered steps with hanging Newsreader numerals in the action colour and hairline separators. The list keeps `role="list"` (Safari).
- **Wordmark**: lowercase **gus.** in Newsreader 500, the full stop in the action colour. Screen readers hear "Gus".

## 9. Accessibility rules

- **Touch targets**: every control is at least 48 px (`--tap`), regression-tested. Links inside a line of text are exempt (WCAG 2.5.8, inline).
- **Automated checks**: axe is clean (WCAG 2.2 A and AA rule sets) on phone, compact tablet and desk compositions, in light and dark. A clean run is not a conformance claim.
- **Reflow**: no horizontal scrolling at any tested size, or at 200 % text on a phone.
- **Colour**: words before colour (notices, badges, the in-force state).
- **Screen readers**: VoiceOver verified on the iPhone for navigation and the Library at S1 (DEVICE_CHECKS §5). The consolidated design needs re-checking on the device (DEVICE_CHECKS §9).

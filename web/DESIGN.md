---
name: Growth Intelligence
description: A field ledger for growth decisions — situation, evidence, next move.
colors:
  brand-deep: "#153b3a"
  brand-primary: "#167a73"
  brand-primary-hover: "#11645e"
  brand-accent: "#bfe66b"
  brand-mist: "#e5eae5"
  background: "#f4f5ef"
  surface: "#ffffff"
  surface-secondary: "#edf0e9"
  foreground: "#263432"
  muted-foreground: "#5b6a66"
  border: "#e0e6df"
  input-border: "#7f8d89"
  primary-soft: "#e3f0ed"
  primary-text: "#146d67"
  success: "#23865d"
  success-text: "#1d7350"
  warning: "#d99032"
  warning-text: "#8f5a10"
  critical: "#d84f55"
  critical-text: "#b3363c"
  critical-strong: "#c2414a"
  info: "#477fc5"
  info-text: "#2f65a8"
  dark-background: "#101d1c"
  dark-surface: "#172725"
  dark-foreground: "#f4f5ef"
  dark-primary-text: "#66b8aa"
typography:
  page-title:
    fontFamily: "Manrope Variable, IBM Plex Sans Arabic, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  section-title:
    fontFamily: "Manrope Variable, IBM Plex Sans Arabic, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.4
  card-title:
    fontFamily: "Manrope Variable, IBM Plex Sans Arabic, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.35
  body:
    fontFamily: "Inter Variable, IBM Plex Sans Arabic, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.55
    fontFeature: "\"cv11\", \"ss01\""
  label:
    fontFamily: "Inter Variable, IBM Plex Sans Arabic, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.4
  figure:
    fontFamily: "Manrope Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 700
    lineHeight: 1.1
    fontFeature: "\"tnum\""
rounded:
  sm: "6px"
  md: "8px"
  lg: "12px"
  xl: "16px"
spacing:
  gutter-mobile: "16px"
  gutter-tablet: "24px"
  gutter-desktop: "40px"
  card: "24px"
  stack: "24px"
components:
  button-primary:
    backgroundColor: "{colors.brand-primary}"
    textColor: "{colors.surface}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.brand-primary-hover}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "40px"
  button-growth:
    backgroundColor: "{colors.brand-accent}"
    textColor: "{colors.brand-deep}"
    rounded: "{rounded.md}"
    height: "40px"
  button-danger:
    backgroundColor: "{colors.critical-strong}"
    textColor: "{colors.surface}"
    rounded: "{rounded.md}"
    height: "40px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.md}"
    height: "40px"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "24px"
  nav:
    backgroundColor: "{colors.brand-deep}"
    textColor: "{colors.brand-mist}"
    width: "264px"
  nav-item-active:
    backgroundColor: "{colors.brand-primary}"
    textColor: "{colors.surface}"
    rounded: "{rounded.md}"
  badge-growth:
    backgroundColor: "{colors.brand-accent}"
    textColor: "{colors.brand-deep}"
    rounded: "{rounded.sm}"
---

# Design System: Growth Intelligence

<!-- Source of truth for brand values: docs/BRAND, DESIGN SYSTEM & UX IMPLEMENTATION.md. Tokens live in src/design-system/tokens.css; components in src/design-system/. The logo mark is PROVISIONAL. -->

## Overview

**Creative North Star: "The Field Ledger"**

Every screen reads like a page in a well-kept business ledger: what the situation is, the evidence behind it, and the next move. The product serves SME owners and managers who are not analysts, so the interface earns trust through plain words, visible sources and calm structure, not through spectacle. Numbers sit in tabular figures, every estimate says it is an estimate, and every consequential action shows exactly what will change before anyone approves it.

The look is deliberately not an "AI product". There are no glowing gradients, sparkles, chat-first layouts or robot iconography. Intelligence shows up as well-organised evidence. The dark Deep Teal navigation field anchors the product in both themes; content sits on warm off-white paper (light, the default) or deep green-black (dark). Lime is rare and means growth: a growth signal, the current step on the Growth Path, a text selection.

The same product will later serve shops and e-commerce editions with more, fewer or different sections; the system is edition-neutral and wording changes by edition, never structure.

**Key Characteristics:**
- Dark Deep Teal navigation field in both themes; light content canvas by default.
- Situation → evidence → next move on every decision surface.
- Plain-language status labels with icons; colour never carries meaning alone.
- Progressive disclosure: simple view by default, technical details behind "Show advanced details".
- Full Arabic right-to-left with IBM Plex Sans Arabic; layouts use logical properties only.

## Colors

A restrained teal ledger with one lime highlight; status colours speak only when something needs attention.

### Primary
- **Intelligent Teal** (#167a73): primary buttons, active navigation item, focus ring, first chart series. Hover deepens to #11645e.
- **Deep Teal** (#153b3a): the navigation field, logo ground, text on lime.
- **Teal Ink** (#146d67 light, #66b8aa dark): links and teal text on surfaces where #167a73 would fall short of AA.

### Secondary
- **Growth Lime** (#bfe66b): growth signals only — "Top opportunity" badges, the current Growth Path step, positive KPI chips in the nav, text selection.

### Neutral
- **Paper** (#f4f5ef): page background (light). **Surface** (#ffffff) for cards; **Surface Secondary** (#edf0e9) for wells, code-like readouts and change lists.
- **Ink** (#263432): body text. **Muted Ink** (#5b6a66): secondary text, kept at 4.5:1 or better.
- **Hairline** (#e0e6df): card and table borders. **Input Edge** (#7f8d89): form-control borders at 3:1.
- **Night Field** (#101d1c / #172725): dark-theme background and surface.

### Status
- **Success** (#23865d, text #1d7350), **Warning** (#d99032, text #8f5a10), **Critical** (#d84f55, text #b3363c, filled buttons #c2414a), **Info** (#477fc5, text #2f65a8). Each has a tint for backgrounds. Hues are for icons, borders and fills; the darker text variants are for words.

### Named Rules
**The Lime Is Earned Rule.** Lime appears only where growth is being signalled; it is never a decorative accent, a background wash or a button colour for routine actions.

**The Hue-Is-Not-Text Rule.** Status hues mark icons, borders and fills; any status word uses the matching `-text` token so it passes AA on its surface.

## Typography

**Display Font:** Manrope Variable (fallback IBM Plex Sans Arabic, system sans) — compact geometric headings with slight negative tracking.
**Body Font:** Inter Variable with `cv11` and `ss01` — neutral, highly legible at 15px for dense operational screens.
**Arabic:** IBM Plex Sans Arabic for all text under `lang="ar"`, line-height 1.7, no negative tracking.

### Hierarchy
- **Page title** (700, 1.75rem mobile / 2rem desktop, 1.2, −0.02em): one per page in the page header.
- **Section title** (600, 1.125rem): sections inside a page.
- **Card title** (600, 1rem): card headers.
- **Body** (400, 0.9375rem, 1.55): all running text; descriptions capped at 70ch.
- **Label** (500, 0.75rem): field hints, KPI captions, metadata.
- **Figure** (Manrope 700, 1.75rem, tabular figures): KPI values; every number in tables uses tabular numerals.

## Layout

A fixed navigation field (264px expanded, 72px collapsed, drawer on phones) beside a sticky 64px header and a content column capped at 1320px. Gutters are 16px on phones, 24px from 640px and 40px from 1024px, with 32–40px vertical page padding. Pages stack sections 32–40px apart; cards use 24px padding and 16–24px gaps. Decision pages use a 3:2 split (situation and evidence on the left, the decision card on the right) from 1024px, collapsing to one column. Grid items never set a minimum content width, so nothing scrolls sideways at 375px. Breakpoints follow Tailwind defaults (640, 768, 1024, 1280, 1536px).

## Elevation & Depth

Mostly flat with tonal layering: cards are white on paper with a hairline border and the faintest shadow. Raised layers (menus, drawers, dialogs) carry real shadow so they read as temporary.

**Shadow Vocabulary**
- `shadow-sm` (0 1px 2px rgb(16 29 28 / 0.06)): cards and list rows.
- `shadow-md` (0 4px 12px -2px rgb(16 29 28 / 0.08), 0 2px 4px -2px rgb(16 29 28 / 0.06)): popovers and menus.
- `shadow-lg` (0 16px 40px -12px rgb(16 29 28 / 0.22)): dialogs and drawers.

**The Border-First Rule.** Separation comes from hairline borders and surface tone; shadows never stand in for structure.

## Shapes

Gently rounded and consistent: 6px for badges and small controls, 8px for buttons and inputs, 12px for cards and list rows, 16px for dialogs. Status dots and step markers are full circles. The brand motif is a faint node-grid (rising path of nodes ending in lime) used sparingly on empty states and the sign-in panel.

## Components

**Buttons** — calm and explicit. 40px tall (32px small, 44px large), 8px radius, 16px horizontal padding, icon + verb label. Variants: primary (teal), secondary (white with border), ghost, subtle, growth (lime on deep teal, for "turn this into a plan" moments only), danger (filled #c2414a) and danger-outline, link. Hover darkens one step; focus shows a 2px teal ring offset 2px; loading shows a spinner and sets `aria-busy`; disabled drops to 50% opacity.

**Inputs** — 40px tall, 8px radius, Input Edge border, label above, hint below in Muted Ink, error below in Critical text with the field marked `aria-invalid`. Native selects keep a chevron; switches and checkboxes use Base UI with logical-direction thumbs.

**Cards** — white surface, hairline border, 12px radius, `shadow-sm`. Header carries title, optional description and actions; body pads 24px.

**Navigation** — Deep Teal field with grouped sections (Business, Intelligence, Execution, Management), Lucide icons, count badges in lime, active item filled teal. Collapses to icons; becomes a drawer from the inline-end edge on phones.

**Badges** — 6px radius, tint background with `-text` foreground and a leading icon; never colour alone.

**Data table** — TanStack Table: search, basic and "more" filters, column chooser, grouping, row selection with bulk actions, CSV export, server or client paging. State lives in the URL so views can be shared and survive reloads. Skeleton, error and empty states are built in.

**Signature: Growth Path** — six steps (Discover → Understand → Plan → Approve → Execute → Measure). Done steps fill teal with a check; the current step is lime with a soft ring and `aria-current="step"`.

**Signature: Approval Gate** — what will happen, what it affects, consequences, scope, and the exact changes in plain rows; high-risk actions need an explicit confirmation checkbox; the decision is bound to the content fingerprint shown in advanced view.

**Signature: File stages** — Uploading → Reading → Understanding → Organizing → Reviewing → Completed, driven by real processing status.

## Do's and Don'ts

### Do:
- **Do** use the semantic tokens in `src/design-system/tokens.css`; never write raw hex in components.
- **Do** label every estimate as an estimate and show the period and source behind every figure.
- **Do** pair every status colour with an icon or word.
- **Do** use logical properties (`ms-`, `pe-`, `start-`) and flip directional icons with `rtl:-scale-x-100`.
- **Do** keep technical details (IDs, hashes, provider names, raw parameters) behind "Show advanced details".
- **Do** give every icon-only control an accessible name.

### Don't:
- **Don't** use gradients, glows, sparkles or chat bubbles to signal intelligence — the product must not look like an "AI product".
- **Don't** use lime for routine actions or decoration.
- **Don't** show raw JSON, enum values or database terms to users; map them through `status.ts` and `ChangeList`.
- **Don't** hide or remove a capability to simplify a screen; move it behind progressive disclosure instead.
- **Don't** treat the current logo mark as final — it is provisional.

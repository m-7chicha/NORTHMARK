---
name: Northmark
description: Universal shop, e-commerce and SME Growth Intelligence Platform. Grow with clarity and evidence.
colors:
  navy: "#0B192C"          # primary brand: logo ground, headings, dark theme field
  teal: "#0D9488"          # growth / action: active marks, icons, positive figures, chart series 1
  teal-fill: "#0F766E"     # filled buttons and teal text (white on #0D9488 fails AA)
  sky: "#38BDF8"           # data highlights, secondary series
  slate: "#1E293B"         # body text
  canvas: "#F7F9FA"        # page background
  surface: "#FFFFFF"       # cards, nav, header
  surface-secondary: "#F1F5F9"
  muted: "#64748B"
  border: "#E2E8F0"
  border-strong: "#CBD5E1"
  input-border: "#8391A6"
  critical: "#DC2626"      # text #B91C1C, tint #FEF2F2
  warning: "#EA580C"       # text #C2410C, tint #FFF7ED
  success: "#16A34A"       # text #15803D, tint #F0FDF4
  info: "#0EA5E9"          # text #0369A1, tint #F0F9FF
  workspace-sme: "#0D9488"
  workspace-shop: "#475569"
  workspace-ecommerce: "#38BDF8"
  dark-background: "#0B192C"
  dark-surface: "#112238"
typography:
  heading: "Manrope Variable, SemiBold/Bold, -0.02em"
  wordmark: "Manrope Bold, all caps NORTHMARK, +0.04em"
  body: "Inter Variable, Regular/Medium, 14px"
  figures: "Inter/Manrope with tabular-nums"
ratio: "80% neutral, 15% navy, 5% teal/sky"
components: "Astryx (@astryxdesign/core) themed by src/design-system/theme.ts"
---

# Design System: Northmark

Brand source: *Northmark Brand Identity System*. Component library: **Astryx** (`@astryxdesign/core`, React 19), themed to Northmark in `src/design-system/theme.ts`. Tokens for the app's own Tailwind classes live in `src/design-system/tokens.css` and carry the same values.

## The one rule: read without reading

People take the state of the business in with their eyes before they read a word. Every screen is built so the eye lands, in order, on:

1. **Signals** — coloured counts at the top of the page (`SignalStrip`): red risks, orange things to check, green upside. Zero goes grey, so the eye skips it.
2. **Figures** — KPI cards: big tabular number, a green or red change chip. A KPI moving the wrong way gets a red inline-start edge.
3. **Lists** — every risk, finding, opportunity or attention item carries a 3px coloured edge on its inline-start side. A column of edges is scanned top to bottom without reading titles.
4. **Detail** — only then text, tables, charts.

### Colour = meaning, everywhere

| Colour | Means | Where |
|---|---|---|
| **Red** `#DC2626` | Risk, loss, overdue, failed | Solid badge (the only solid badge), red edge, red count, destructive buttons |
| **Orange** `#EA580C` | Needs attention, waiting on you | Soft badge, orange edge, orange count (approvals, files to review) |
| **Green** `#16A34A` | Healthy, done, upside | Soft badge, green edge (opportunities), positive change chips |
| **Teal** `#0D9488` | Brand action, "you are here" | Primary buttons, active nav mark, chart series 1 |
| **Sky** `#38BDF8` | Data highlight | Secondary chart series, E-commerce workspace dot |
| **Navy / Slate** | Structure and text | Headings, body, neutral counts |

Never use red, orange or green for decoration. Never use colour alone: badges carry an icon or word.

### No fluff

- Page, section and card **descriptions are hidden in the simple view** (default). They appear with "Show advanced details". Titles, figures and actions must stand on their own.
- Page titles say where you are (company name on overviews, area name elsewhere). No greetings, no "Here is how…".
- No AI personality: no "AI Business Assistant", sparkles, robots, chat-first layouts. The assistant is called "Assistant".
- Empty states: what is missing + the one action. Long explanations only in advanced view.

## Page anatomy (every page)

1. **Header** — title (where am I), one line of facts in `meta`, actions on the right: **one** primary button; other actions in a `Menu asButton` ("More", "Record", "Adjust stock").
2. **Signals** — `SignalStrip` when the page has states to watch. Tiles can be filters (`active`).
3. **Figures** — `KpiCard` grid on overviews; on detail pages a single `FigureRow` (one surface, dividers) instead of separate stat boxes. `Stat`/`KpiCard` inside a `Card` render flat automatically: boxes never nest.
4. **Work area** — the table or list the page exists for.
5. **Everything else** — one `Disclosure` (trend, methodology, limits, notes, assumptions).

Explanations use `Hint` (advanced view only). Header/section/card/disclosure descriptions are advanced-only too.

## Tables

Header row: 11px uppercase muted, no tint. Numeric columns `meta: { align: 'end' }` (tabular, right-aligned). Toolbar: search, basic filters, then quiet icon/ghost buttons (columns, export). Status = soft badge; only critical is solid.

## Shell (Meta Business Suite-style, lighter)

- **Sidebar**: white, hairline border, 248px (68px collapsed). Logo, company card with the workspace accent dot (SME teal, Shop slate, E-commerce sky), grouped links: daily work first (My shop / Operations / Company + Departments), then Insights (Risk Center first), Team, and **Settings pinned to the bottom**. Labels are one or two words. Active link: soft teal background, navy text, 3px teal bar, teal icon.
- **Nav counts are colour-coded**: Risk Center red, Approvals and file review orange, Opportunities green, tasks/notifications navy.
- **Header**: white, 56px: breadcrumb (group / page), search, primary "Add files", notifications, account.
- **Content**: canvas `#F7F9FA`, max 1320px, 24–32px gutters.

## Components

Astryx provides the interactive controls; `src/design-system/primitives.tsx` keeps the project's own props so pages did not change.

| Project component | Built on | Notes |
|---|---|---|
| `Button` | Astryx `Button` | variants: primary (teal fill), secondary, ghost, subtle, danger (red fill), danger-outline, growth (= primary), link |
| `Dialog` / `Drawer` | Astryx `Dialog` / `Drawer` + headers | footer present → form dismissal rules |
| `Menu` | Astryx `DropdownMenu` | `danger` items render destructive |
| `Tooltip`, `Tabs`, `Switch`, `Spinner`, `Progress` | Astryx `Tooltip`, `TabList`/`Tab`, `Switch`, `Spinner`, `ProgressBar` | |
| `Badge` | Astryx `Badge` | critical = solid red; all other tones soft tints |
| `Input`, `Textarea`, `Select`, `Checkbox` | native | kept native for react-hook-form `register()` |
| `Card` | own | `tone` prop adds the signal edge |
| `SignalStrip` | own (patterns) | the page's state in coloured counts |
| `Section` | own (patterns) | `tone` + `count` put a signal mark and count chip on the title |

## Reports

Header button **Report** (next to Add files) opens a dialog: *Whole business* (key points only) or *One section* (a module, or one of its tabs), and a period. The report page (`/reports`) is print-ready and always reads in this order: **Decisions for you** (critical first, each with its action) → **Key figures** → *By area* (whole business only) → **Going well / Watch** → **Audit trail** (decisions recorded with who and when, data coverage, data sources and freshness). Sections come from the workspace's own modules, so shops, e-commerce and SME never see each other's reports. Definitions: `src/app/report-defs.ts`.

## Typography

- Headings: Manrope SemiBold/Bold, −0.02em, navy. Page title 24px, section 16px, card 15px.
- Body/UI: Inter 14px, slate. Secondary text: 13px muted.
- Figures: tabular numerals everywhere (`num` utility).
- Arabic: IBM Plex Sans Arabic, line-height 1.7, no negative tracking. All layout uses logical properties.

## Logo

Geometric **N** inside a compass frame; the rising stroke ends at a teal north point, a sky node marks the start of the data path. Wordmark NORTHMARK, Manrope Bold, all caps, +0.04em. No robots, brains, lightbulbs or AI icons. Files: `src/design-system/logo.tsx`, `public/favicon.svg`.

## Do / Don't

- **Do** use tokens (`bg-surface`, `text-heading`, `border-s-critical`…); never raw hex in components.
- **Do** put the most severe thing first and give it its colour.
- **Do** label every estimate as an estimate.
- **Don't** add explanatory paragraphs to the simple view.
- **Don't** fill a badge with colour unless it is critical.
- **Don't** use more than one primary (teal-filled) button per region.

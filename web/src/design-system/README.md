# Design system

Northmark brand on the **Astryx** component library (`@astryxdesign/core`, React 19). The visual rules are in [`web/DESIGN.md`](../../DESIGN.md); this file is the developer guide. Look up any Astryx component with `npx astryx component <Name>`. Live examples of everything below are at `/design` (visible in the user menu when "Show advanced details" is on).

## Files

| File | What it holds |
|---|---|
| `tokens.css` | Every Northmark colour, shadow and chart colour as a semantic CSS variable, for `:root` (light, default) and `.dark`. Components never use raw hex. |
| `theme.ts` | Northmark theme for Astryx components (`defineTheme` extending the neutral theme), same values as `tokens.css`. Applied in `App.tsx`, following the `.dark` class. |
| `../index.css` | Cascade layers (Astryx reset < Tailwind < Astryx < utilities), Astryx CSS, Tailwind v4 `@theme inline` mapping of the tokens, fonts, radii, easing, base styles (Arabic font, focus ring, reduced motion), `num` utility for tabular figures. |
| `cn.ts` | `cn()` = `twMerge(clsx())`. |
| `primitives.tsx` | Button, Input, Textarea, Select, Field, Checkbox, Switch, Card, Badge, Alert, Skeleton, Spinner, Separator, Progress, Dialog, Drawer, Menu, Tooltip, Tabs, Disclosure, Kbd, Details. Interactive ones wrap Astryx; form fields stay native for react-hook-form. `useExplain()` = descriptions only in advanced view. |
| `patterns.tsx` | Page-level and product patterns: SignalStrip, PageHeader, Section, EmptyState, NodeGrid, KpiCard, GrowthPath, EvidenceList, FindingCard, ImpactRange, OpportunityCard, ApprovalGate, ChangeList, Stepper, FileStages, FileDropZone, StatusBadge. |
| `data-table.tsx` | `DataTable` (TanStack Table) with URL-persisted state, filters, grouping, selection, CSV export. |
| `charts.tsx` | `TrendChart`, `BarsChart` (Recharts). Import them lazily from pages — Recharts is a separate chunk. |
| `status.ts` | Plain-language labels and tones for every backend status (`status(kind, value)`), file stages, Growth Path stages. |
| `logo.tsx` | Northmark mark (N in a compass frame) and NORTHMARK wordmark. |

## Button variants

| Variant | Use |
|---|---|
| `primary` | The one main action in a region. |
| `secondary` (default) | Supporting actions. |
| `ghost` / `subtle` | Low-emphasis actions, toolbars, "Cancel". |
| `growth` | Same as primary (teal). Kept for compatibility. |
| `danger` / `danger-outline` | Destructive or irreversible actions. Always confirm first. |
| `link` | Inline navigation styled as a button. |

Sizes: `sm` 32px, `md` 40px (default), `lg` 44px, `icon`, `icon-sm`. Icon-only buttons need `aria-label`. `loading` shows a spinner and disables the button.

## Rules

- **Tokens only.** Use `bg-primary`, `text-muted-foreground`, `border-border`, `bg-warning-tint`, `text-critical-text` and so on. Status hues (`text-success`) are for icons and borders; words use the `-text` variant.
- **Signals.** Red = risk, orange = attention, green = upside. Use `Card tone`, `Section tone/count`, `SignalStrip`, `severityEdge()` (ops/kit) so lists are scanned by colour.
- **No explanations in the simple view.** Header descriptions render only when "Show advanced details" is on.
- **Never colour alone.** `Badge` and `StatusBadge` carry an icon; keep it.
- **Plain language.** Map backend values through `status.ts`; show payloads through `ChangeList`, never raw JSON. Technical details go behind `advanced` from `useSession()`.
- **RTL.** Use logical utilities (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`). Flip arrows with `rtl:-scale-x-100`.
- **Grids.** `.grid > *` has `min-width: 0` globally; responsive grids also start from `grid-cols-1`, so nothing overflows on phones.
- **Data tables.** Give each table a unique `stateKey`; its state lives in the URL as `<stateKey>.q`, `.page`, `.sort`, `.f.<filter>`. Memoise `columns`.
- **Data loading.** `useApi(path)` returns `data: null` and `loading: true` while the path changes, so a page never renders another page's response.
- **Dialogs with forms.** Render them conditionally (`{open && <Dialog open …/>}`) so form defaults reset each time.
- **Translations.** Every visible string goes through `t()` from `useT()`. Add new strings to `src/translations-app.ts` as `'English': ['Français', 'العربية']`. Business data is never translated.
- **Pages are lazy.** New pages are added with `lazy()` in `App.tsx`.

# Graph Report - src  (2026-12-18)

## Corpus Check
- 45 files · ~60,538 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 352 nodes · 2061 edges · 9 communities (8 shown, 1 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 5 edges (avg confidence: 0.95)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- api
- useSession
- primitives.tsx
- catalog.tsx
- Button
- App.tsx
- EmptyState
- shell.tsx
- translations.ts

## God Nodes (most connected - your core abstractions)
1. `api()` - 83 edges
2. `useSession()` - 76 edges
3. `cn()` - 73 edges
4. `Button` - 73 edges
5. `useApi()` - 58 edges
6. `Skeleton()` - 55 edges
7. `Alert()` - 51 edges
8. `EmptyState()` - 50 edges
9. `Card()` - 50 edges
10. `Badge()` - 50 edges

## Surprising Connections (you probably didn't know these)
- `Rules` --references--> `useSession()`  [INFERRED]
  design-system/README.md → app/session.tsx
- `run()` --calls--> `api()`  [EXTRACTED]
  pages/execution.tsx → api.ts
- `Files` --references--> `cn()`  [INFERRED]
  design-system/README.md → design-system/cn.ts
- `Files` --references--> `DataTable()`  [INFERRED]
  design-system/README.md → design-system/data-table.tsx
- `PageFallback()` --calls--> `Skeleton()`  [EXTRACTED]
  App.tsx → design-system/primitives.tsx

## Import Cycles
- None detected.

## Communities (9 total, 1 thin omitted)

### Community 0 - "api"
Cohesion: 0.06
Nodes (40): api(), ApiError, Data, Uploaded, useUpload(), upload(), csvCell(), DataTable() (+32 more)

### Community 1 - "useSession"
Cohesion: 0.20
Nodes (47): useApi(), useSession(), cn(), ImpactRange(), OpportunityCard(), PageHeader(), Section(), StatusBadge() (+39 more)

### Community 2 - "primitives.tsx"
Cohesion: 0.09
Nodes (33): ProcessingList(), DataTableProps, FilterDef, EvidenceList(), FileStages(), FindingCard(), SUPPORTED_FORMATS, ButtonProps (+25 more)

### Community 3 - "catalog.tsx"
Cohesion: 0.13
Nodes (22): KIND_LABEL, selectColumn(), Logo(), LogoMark(), ApprovalGate(), ChangeList(), Stepper(), Checkbox() (+14 more)

### Community 4 - "Button"
Cohesion: 0.13
Nodes (43): setCsrf(), PrepareDialog(), GrowthPath(), NodeGrid(), Alert(), Button, Dialog(), Field() (+35 more)

### Community 5 - "App.tsx"
Cohesion: 0.07
Nodes (40): Admin, AiJob, App(), Catalog, ErrorBoundary, Execution, FileReview, Integrations (+32 more)

### Community 6 - "EmptyState"
Cohesion: 0.17
Nodes (21): axis, BarsChart(), fmt(), TipBox(), TrendChart(), EmptyState(), KpiCard(), Button variants (+13 more)

### Community 7 - "shell.tsx"
Cohesion: 0.15
Nodes (17): ICON, LABEL, SearchDialog(), AppShell(), CompanySwitcher(), CONTEXT, MobileNav(), NAV (+9 more)

## Knowledge Gaps
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `api()` connect `api` to `useSession`, `primitives.tsx`, `catalog.tsx`, `Button`, `App.tsx`, `EmptyState`, `shell.tsx`?**
  _High betweenness centrality (0.110) - this node is a cross-community bridge._
- **Should `api` be split into smaller, more focused modules?**
  _Cohesion score 0.0647342995169082 - nodes in this community are weakly interconnected._
- **Why does `cn()` connect `useSession` to `api`, `primitives.tsx`, `catalog.tsx`, `Button`, `EmptyState`, `shell.tsx`?**
  _High betweenness centrality (0.069) - this node is a cross-community bridge._
- **Should `primitives.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.09148598625066102 - nodes in this community are weakly interconnected._
- **Why does `useSession()` connect `useSession` to `api`, `primitives.tsx`, `catalog.tsx`, `Button`, `App.tsx`, `EmptyState`, `shell.tsx`?**
  _High betweenness centrality (0.054) - this node is a cross-community bridge._
- **Should `catalog.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.12561576354679804 - nodes in this community are weakly interconnected._
- **Should `Button` be split into smaller, more focused modules?**
  _Cohesion score 0.13352685050798258 - nodes in this community are weakly interconnected._
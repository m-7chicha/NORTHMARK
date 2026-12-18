# Graph Report - src  (2026-12-18)

## Corpus Check
- 83 files · ~157,919 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 831 nodes · 4625 edges · 22 communities (18 shown, 4 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 11 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `66eda7d7`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- patterns.tsx
- primitives.tsx
- api
- App.tsx
- charts.tsx
- shell.tsx
- translations.ts
- settings.ts
- personas.ts
- useApi
- growth.ts
- index.ts
- ai.ts
- integrations.tsx
- AcceptInvite
- Home
- ErrorBoundary
- client-insight.ts
- resolve
- theme.ts
- useUrlState

## God Nodes (most connected - your core abstractions)
1. `useSession()` - 177 edges
2. `Button` - 153 edges
3. `api()` - 148 edges
4. `useApi()` - 126 edges
5. `Card()` - 101 edges
6. `Skeleton()` - 100 edges
7. `EmptyState()` - 98 edges
8. `Field()` - 96 edges
9. `PageHeader()` - 94 edges
10. `Badge()` - 92 edges

## Surprising Connections (you probably didn't know these)
- `Files` --references--> `cn()`  [INFERRED]
  web/src/design-system/README.md → design-system/cn.ts
- `Files` --references--> `BarsChart()`  [INFERRED]
  web/src/design-system/README.md → design-system/charts.tsx
- `Files` --references--> `TrendChart()`  [INFERRED]
  web/src/design-system/README.md → design-system/charts.tsx
- `Files` --references--> `DataTable()`  [INFERRED]
  web/src/design-system/README.md → web/src/design-system/data-table.tsx
- `Files` --references--> `useExplain()`  [INFERRED]
  web/src/design-system/README.md → web/src/design-system/primitives.tsx

## Import Cycles
- 2-file cycle: `web/src/app/reports.tsx -> web/src/app/shell.tsx -> web/src/app/reports.tsx`

## Communities (22 total, 4 thin omitted)

### Community 0 - "patterns.tsx"
Cohesion: 0.05
Nodes (68): Data, ProcessingList(), UploadDialog(), Uploaded, useUpload(), cn(), selectColumn(), Logo() (+60 more)

### Community 2 - "primitives.tsx"
Cohesion: 0.05
Nodes (81): ApiError, ICON, TONE, ICON, LABEL, Counters, CUR_AR, Me (+73 more)

### Community 3 - "api"
Cohesion: 0.07
Nodes (112): api(), setCsrf(), KIND_LABEL, PrepareDialog(), useSession(), upload(), renderFilter(), Button (+104 more)

### Community 5 - "App.tsx"
Cohesion: 0.08
Nodes (47): Admin, AiJob, Assistant, CampaignDetail, Catalog, Crm, CustomerDetail, Customers (+39 more)

### Community 6 - "charts.tsx"
Cohesion: 0.26
Nodes (9): axis, BarsChart(), fmt(), TipBox(), TrendChart(), Button variants, Design system, Files (+1 more)

### Community 7 - "shell.tsx"
Cohesion: 0.05
Nodes (56): NotificationBell(), useAgo(), arr(), Build, Ctx, Def, DEFS, Doc (+48 more)

### Community 8 - "translations.ts"
Cohesion: 0.36
Nodes (4): APP_UI, NICHE_UI, SETTINGS_UI, UI

### Community 9 - "settings.ts"
Cohesion: 0.08
Nodes (34): advance(), ADVICE, AI_MODULES, aiAdvice(), AUDIT, BRANCHES, buildFile(), BY (+26 more)

### Community 10 - "personas.ts"
Cohesion: 0.21
Nodes (21): ALL, customers(), ecom(), int(), MODULES, NAV, pick(), ProfileId (+13 more)

### Community 11 - "useApi"
Cohesion: 0.11
Nodes (95): useApi(), DataTable(), EmptyState(), EvidenceList(), FindingCard(), PageHeader(), Section(), StatusBadge() (+87 more)

### Community 12 - "growth.ts"
Cohesion: 0.11
Nodes (28): Action, addFinding(), addIdeas(), ECOM_OPPS(), ECOM_PLANS(), Ev, growth(), growthRaw() (+20 more)

### Community 13 - "index.ts"
Cohesion: 0.14
Nodes (12): CONTENT, Job, JOBS, mockApi(), MockError, NOTES, notes(), notFound() (+4 more)

### Community 16 - "ai.ts"
Cohesion: 0.24
Nodes (20): ask(), businessData(), clientAdvice(), content(), discover(), EVIDENCE, filesAdvice(), friendly() (+12 more)

### Community 17 - "integrations.tsx"
Cohesion: 0.09
Nodes (19): AiStatus(), ClientInsightDialog(), E, initials(), InsightBody(), N, Ring(), SEG (+11 more)

### Community 21 - "AcceptInvite"
Cohesion: 0.21
Nodes (11): App(), NorthmarkTheme(), Root(), applyTheme(), loadSession(), PrefsShell(), readLocalPrefs(), SessionProvider() (+3 more)

### Community 22 - "Home"
Cohesion: 0.40
Nodes (5): CommerceOverview, CompanyOverview, Home(), Overview, ShopOverview

### Community 24 - "client-insight.ts"
Cohesion: 0.24
Nodes (16): clientInsight(), fmtN(), h(), L(), lessonFor(), lng(), pickBy(), relation() (+8 more)

### Community 25 - "resolve"
Cohesion: 0.15
Nodes (23): byId(), resolve(), riskDashboard(), actions(), APPROVALS, approvals(), customerIntel(), ECOM_TEAM (+15 more)

## Knowledge Gaps
- **4 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `api()` connect `api` to `patterns.tsx`, `primitives.tsx`, `shell.tsx`, `useApi`, `index.ts`, `integrations.tsx`, `AcceptInvite`?**
  _High betweenness centrality (0.102) - this node is a cross-community bridge._
- **Should `patterns.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.05393258426966292 - nodes in this community are weakly interconnected._
- **Why does `useSession()` connect `api` to `patterns.tsx`, `primitives.tsx`, `App.tsx`, `charts.tsx`, `shell.tsx`, `useApi`, `integrations.tsx`, `Home`?**
  _High betweenness centrality (0.080) - this node is a cross-community bridge._
- **Should `primitives.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.05486814148231471 - nodes in this community are weakly interconnected._
- **Why does `Button` connect `api` to `patterns.tsx`, `primitives.tsx`, `App.tsx`, `shell.tsx`, `useApi`, `integrations.tsx`, `AcceptInvite`, `ErrorBoundary`?**
  _High betweenness centrality (0.072) - this node is a cross-community bridge._
- **Should `api` be split into smaller, more focused modules?**
  _Cohesion score 0.06590476190476191 - nodes in this community are weakly interconnected._
- **Should `App.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.08244680851063829 - nodes in this community are weakly interconnected._
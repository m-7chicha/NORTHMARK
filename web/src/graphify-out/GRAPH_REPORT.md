# Graph Report - src  (2026-12-18)

## Corpus Check
- 77 files · ~139,073 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 739 nodes · 3872 edges · 16 communities (15 shown, 1 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 7 edges (avg confidence: 0.92)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `9c36863b`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Skeleton
- Button
- primitives.tsx
- App.tsx
- charts.tsx
- cn
- translations.ts
- settings.ts
- personas.ts
- useSession
- growth.ts
- index.ts
- ai.ts
- InsightBody
- client-insight.ts
- useUrlState

## God Nodes (most connected - your core abstractions)
1. `useSession()` - 170 edges
2. `api()` - 146 edges
3. `useApi()` - 125 edges
4. `EmptyState()` - 95 edges
5. `PageHeader()` - 91 edges
6. `Button` - 88 edges
7. `cn()` - 78 edges
8. `Skeleton()` - 73 edges
9. `DataTable()` - 71 edges
10. `StatusBadge()` - 69 edges

## Surprising Connections (you probably didn't know these)
- `Rules` --references--> `useSession()`  [INFERRED]
  design-system/README.md → web/src/app/session.tsx
- `Files` --references--> `DataTable()`  [INFERRED]
  design-system/README.md → web/src/design-system/data-table.tsx
- `run()` --calls--> `api()`  [EXTRACTED]
  pages/execution.tsx → web/src/api.ts
- `run()` --calls--> `api()`  [EXTRACTED]
  pages/intelligence.tsx → web/src/api.ts
- `Files` --references--> `cn()`  [INFERRED]
  design-system/README.md → design-system/cn.ts

## Import Cycles
- None detected.

## Communities (16 total, 1 thin omitted)

### Community 0 - "Skeleton"
Cohesion: 0.12
Nodes (45): Card(), CardBody(), CardHeader(), Disclosure(), Skeleton(), Switch(), ACTION_NAMES, Admin() (+37 more)

### Community 1 - "Button"
Cohesion: 0.08
Nodes (68): setCsrf(), App(), KIND_LABEL, PrepareDialog(), Root(), loadSession(), renderFilter(), ApprovalGate() (+60 more)

### Community 2 - "primitives.tsx"
Cohesion: 0.05
Nodes (79): ApiError, AiStatus(), E, N, SEG, SEG_COLOR, ICON, TONE (+71 more)

### Community 5 - "App.tsx"
Cohesion: 0.05
Nodes (59): Admin, AiJob, Assistant, CampaignDetail, Catalog, CommerceOverview, CompanyOverview, Crm (+51 more)

### Community 6 - "charts.tsx"
Cohesion: 0.21
Nodes (11): axis, BarsChart(), fmt(), TipBox(), TrendChart(), Button variants, Design system, Files (+3 more)

### Community 7 - "cn"
Cohesion: 0.09
Nodes (42): NotificationBell(), useAgo(), SearchDialog(), AppShell(), CompanySwitcher(), CONTEXT, DETAIL, FALLBACK_NAV (+34 more)

### Community 8 - "translations.ts"
Cohesion: 0.47
Nodes (3): APP_UI, NICHE_UI, UI

### Community 9 - "settings.ts"
Cohesion: 0.08
Nodes (32): advance(), ADVICE, AI_MODULES, AUDIT, BRANCHES, BY, CONN, conns() (+24 more)

### Community 10 - "personas.ts"
Cohesion: 0.19
Nodes (24): riskDashboard(), ALL, customers(), ecom(), int(), iso(), MODULES, NAV (+16 more)

### Community 11 - "useSession"
Cohesion: 0.05
Nodes (142): api(), useApi(), useSession(), upload(), DataTable(), EmptyState(), PageHeader(), Section() (+134 more)

### Community 12 - "growth.ts"
Cohesion: 0.14
Nodes (19): Action, addFinding(), addIdeas(), Ev, growthRaw(), GROWTH_I18N, ideaTitles(), listView() (+11 more)

### Community 13 - "index.ts"
Cohesion: 0.12
Nodes (20): growth(), lang(), loc(), walk(), byId(), CONTENT, Job, JOBS (+12 more)

### Community 16 - "ai.ts"
Cohesion: 0.23
Nodes (21): ask(), businessData(), clientAdvice(), content(), discover(), EVIDENCE, filesAdvice(), friendly() (+13 more)

### Community 18 - "InsightBody"
Cohesion: 0.14
Nodes (9): ClientInsightDialog(), initials(), InsightBody(), Ring(), SelectionPanel(), SimilarCard(), SimilarityGraph(), move() (+1 more)

### Community 24 - "client-insight.ts"
Cohesion: 0.27
Nodes (13): clientInsight(), fmtN(), h(), lessonFor(), pickBy(), relation(), SECTOR, sectorOf() (+5 more)

## Knowledge Gaps
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `api()` connect `useSession` to `Skeleton`, `Button`, `primitives.tsx`, `App.tsx`, `cn`, `index.ts`?**
  _High betweenness centrality (0.126) - this node is a cross-community bridge._
- **Should `Skeleton` be split into smaller, more focused modules?**
  _Cohesion score 0.1191553544494721 - nodes in this community are weakly interconnected._
- **Why does `useSession()` connect `useSession` to `Skeleton`, `Button`, `primitives.tsx`, `App.tsx`, `charts.tsx`, `cn`, `InsightBody`?**
  _High betweenness centrality (0.109) - this node is a cross-community bridge._
- **Should `Button` be split into smaller, more focused modules?**
  _Cohesion score 0.076592082616179 - nodes in this community are weakly interconnected._
- **Why does `useApi()` connect `useSession` to `Skeleton`, `Button`, `primitives.tsx`, `cn`, `InsightBody`?**
  _High betweenness centrality (0.037) - this node is a cross-community bridge._
- **Should `primitives.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.05193152903076567 - nodes in this community are weakly interconnected._
- **Should `App.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.052429667519181586 - nodes in this community are weakly interconnected._
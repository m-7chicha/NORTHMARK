# Graph Report - src  (2026-12-18)

## Corpus Check
- 80 files · ~151,744 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 798 nodes · 4497 edges · 29 communities (25 shown, 4 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 9 edges (avg confidence: 0.93)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `dd71f3ff`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- data.tsx
- execution.tsx
- api.ts
- api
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
- session.tsx
- opportunities.tsx
- ai.ts
- client-insight.tsx
- SimilarityGraph
- patterns.tsx
- assistant.tsx
- AcceptInvite
- Home
- ErrorBoundary
- client-insight.ts
- resolve
- theme.ts
- useUrlState

## God Nodes (most connected - your core abstractions)
1. `useSession()` - 172 edges
2. `Button` - 149 edges
3. `api()` - 146 edges
4. `useApi()` - 126 edges
5. `Card()` - 98 edges
6. `Skeleton()` - 98 edges
7. `EmptyState()` - 96 edges
8. `Field()` - 94 edges
9. `PageHeader()` - 92 edges
10. `Badge()` - 92 edges

## Surprising Connections (you probably didn't know these)
- `Files` --references--> `cn()`  [INFERRED]
  web/src/design-system/README.md → design-system/cn.ts
- `Files` --references--> `BarsChart()`  [INFERRED]
  web/src/design-system/README.md → design-system/charts.tsx
- `Files` --references--> `TrendChart()`  [INFERRED]
  web/src/design-system/README.md → design-system/charts.tsx
- `upload()` --calls--> `api()`  [EXTRACTED]
  app/upload.tsx → web/src/api.ts
- `Rules` --references--> `useSession()`  [INFERRED]
  web/src/design-system/README.md → web/src/app/session.tsx

## Import Cycles
- None detected.

## Communities (29 total, 4 thin omitted)

### Community 0 - "data.tsx"
Cohesion: 0.15
Nodes (22): ProcessingList(), UploadDialog(), Uploaded, useUpload(), upload(), FileDropZone(), GrowthPath(), NodeGrid() (+14 more)

### Community 1 - "execution.tsx"
Cohesion: 0.23
Nodes (11): KIND_LABEL, ApprovalGate(), ChangeList(), Drawer(), ActionDrawer(), csv(), run(), Actions() (+3 more)

### Community 2 - "api.ts"
Cohesion: 0.12
Nodes (17): ApiError, ICON, TONE, ICON, LABEL, csvCell(), exportCsv(), DataTableProps (+9 more)

### Community 3 - "api"
Cohesion: 0.06
Nodes (133): api(), setCsrf(), initials(), InsightBody(), Ring(), SelectionPanel(), SimilarCard(), PrepareDialog() (+125 more)

### Community 4 - "primitives.tsx"
Cohesion: 0.14
Nodes (11): A_BADGE, A_VARIANT, ButtonProps, edge, InCard, MenuItem, Separator(), textOf() (+3 more)

### Community 5 - "App.tsx"
Cohesion: 0.07
Nodes (49): Admin, AiJob, Assistant, CampaignDetail, Catalog, Crm, CustomerDetail, Customers (+41 more)

### Community 6 - "charts.tsx"
Cohesion: 0.23
Nodes (10): axis, BarsChart(), fmt(), TipBox(), TrendChart(), Button variants, Design system, Files (+2 more)

### Community 7 - "cn"
Cohesion: 0.06
Nodes (42): NotificationBell(), useAgo(), SearchDialog(), AppShell(), BADGE_TONE, CompanySwitcher(), CONTEXT, DETAIL (+34 more)

### Community 8 - "translations.ts"
Cohesion: 0.36
Nodes (4): APP_UI, NICHE_UI, SETTINGS_UI, UI

### Community 9 - "settings.ts"
Cohesion: 0.08
Nodes (32): advance(), ADVICE, AI_MODULES, AUDIT, BRANCHES, BY, CONN, conns() (+24 more)

### Community 10 - "personas.ts"
Cohesion: 0.17
Nodes (26): riskDashboard(), findings(), ALL, context(), customers(), DATA, ecom(), int() (+18 more)

### Community 11 - "useSession"
Cohesion: 0.10
Nodes (106): useApi(), ClientInsightDialog(), DataTable(), EmptyState(), KpiCard(), PageHeader(), Section(), SignalStrip() (+98 more)

### Community 12 - "growth.ts"
Cohesion: 0.11
Nodes (28): Action, addFinding(), addIdeas(), ECOM_OPPS(), ECOM_PLANS(), Ev, growth(), growthRaw() (+20 more)

### Community 13 - "index.ts"
Cohesion: 0.14
Nodes (12): byId(), CONTENT, Job, JOBS, mockApi(), MockError, NOTES, notes() (+4 more)

### Community 14 - "session.tsx"
Cohesion: 0.20
Nodes (6): Counters, CUR_AR, Prefs, SessionContext, SessionValue, WorkspaceConfig

### Community 15 - "opportunities.tsx"
Cohesion: 0.20
Nodes (10): ImpactRange(), OpportunityCard(), Empty(), Opportunities(), find(), Big(), Icon, JOB (+2 more)

### Community 16 - "ai.ts"
Cohesion: 0.23
Nodes (21): ask(), businessData(), clientAdvice(), content(), discover(), EVIDENCE, filesAdvice(), friendly() (+13 more)

### Community 17 - "client-insight.tsx"
Cohesion: 0.15
Nodes (10): AiStatus(), E, N, SEG, SEG_COLOR, BLURB, CATS, DATA (+2 more)

### Community 18 - "SimilarityGraph"
Cohesion: 0.29
Nodes (3): SimilarityGraph(), move(), toSvg()

### Community 19 - "patterns.tsx"
Cohesion: 0.16
Nodes (18): EvidenceList(), FileStages(), FindingCard(), Signal, SIGNAL_BG, SIGNAL_CHIP, StagePath(), SUPPORTED_FORMATS (+10 more)

### Community 20 - "assistant.tsx"
Cohesion: 0.31
Nodes (9): Spinner(), Assistant(), ask(), INTRO, JobAnswer(), TITLE, Turn, AnswerView() (+1 more)

### Community 21 - "AcceptInvite"
Cohesion: 0.18
Nodes (14): App(), NorthmarkTheme(), Root(), applyTheme(), loadSession(), PrefsShell(), readLocalPrefs(), SessionProvider() (+6 more)

### Community 22 - "Home"
Cohesion: 0.40
Nodes (5): CommerceOverview, CompanyOverview, Home(), Overview, ShopOverview

### Community 24 - "client-insight.ts"
Cohesion: 0.24
Nodes (16): clientInsight(), fmtN(), h(), L(), lessonFor(), lng(), pickBy(), relation() (+8 more)

### Community 25 - "resolve"
Cohesion: 0.16
Nodes (19): resolve(), actions(), APPROVALS, approvals(), customerIntel(), ECOM_TEAM, F, FINDINGS (+11 more)

## Knowledge Gaps
- **4 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `api()` connect `api` to `data.tsx`, `execution.tsx`, `api.ts`, `cn`, `useSession`, `index.ts`, `session.tsx`, `opportunities.tsx`, `client-insight.tsx`, `patterns.tsx`, `assistant.tsx`, `AcceptInvite`?**
  _High betweenness centrality (0.107) - this node is a cross-community bridge._
- **Should `data.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.14814814814814814 - nodes in this community are weakly interconnected._
- **Why does `useSession()` connect `api` to `data.tsx`, `execution.tsx`, `api.ts`, `primitives.tsx`, `App.tsx`, `charts.tsx`, `cn`, `useSession`, `session.tsx`, `opportunities.tsx`, `client-insight.tsx`, `patterns.tsx`, `assistant.tsx`, `Home`?**
  _High betweenness centrality (0.076) - this node is a cross-community bridge._
- **Should `api.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.12435897435897436 - nodes in this community are weakly interconnected._
- **Why does `Button` connect `api` to `data.tsx`, `execution.tsx`, `api.ts`, `primitives.tsx`, `App.tsx`, `cn`, `useSession`, `opportunities.tsx`, `client-insight.tsx`, `SimilarityGraph`, `patterns.tsx`, `assistant.tsx`, `AcceptInvite`, `ErrorBoundary`?**
  _High betweenness centrality (0.068) - this node is a cross-community bridge._
- **Should `api` be split into smaller, more focused modules?**
  _Cohesion score 0.06169107227208313 - nodes in this community are weakly interconnected._
- **Should `primitives.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.14285714285714285 - nodes in this community are weakly interconnected._
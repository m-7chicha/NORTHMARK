# Graph Report - src  (2026-12-18)

## Corpus Check
- 78 files · ~145,716 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 744 nodes · 3885 edges · 28 communities (23 shown, 5 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 7 edges (avg confidence: 0.92)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `995e3a15`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- patterns.tsx
- Button
- api.ts
- auth.tsx
- primitives.tsx
- App.tsx
- charts.tsx
- shell.tsx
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
- data.tsx
- assistant.tsx
- App
- Home
- ErrorBoundary
- client-insight.ts
- selectColumn
- ApiError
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
- `renderFilter()` --calls--> `Select`  [EXTRACTED]
  web/src/design-system/data-table.tsx → design-system/primitives.tsx
- `run()` --calls--> `api()`  [EXTRACTED]
  pages/execution.tsx → web/src/api.ts
- `upload()` --calls--> `api()`  [EXTRACTED]
  app/upload.tsx → web/src/api.ts

## Import Cycles
- None detected.

## Communities (28 total, 5 thin omitted)

### Community 0 - "patterns.tsx"
Cohesion: 0.14
Nodes (21): ProcessingList(), UploadDialog(), Uploaded, useUpload(), upload(), SUPPORTED_FORMATS, Tone, FILE_PROCESSING (+13 more)

### Community 1 - "Button"
Cohesion: 0.07
Nodes (120): KIND_LABEL, PrepareDialog(), cn(), Logo(), LogoMark(), ApprovalGate(), ChangeList(), FileDropZone() (+112 more)

### Community 2 - "api.ts"
Cohesion: 0.15
Nodes (12): csvCell(), exportCsv(), DataTableProps, FilterDef, TASK, METRICS, EXAMPLES, TONE (+4 more)

### Community 3 - "auth.tsx"
Cohesion: 0.16
Nodes (14): setCsrf(), Root(), loadSession(), NodeGrid(), accountSchema, AuthScreen(), Brand(), companySchema (+6 more)

### Community 4 - "primitives.tsx"
Cohesion: 0.13
Nodes (10): ICON, TONE, ICON, LABEL, ButtonProps, MenuItem, Separator(), Spinner() (+2 more)

### Community 5 - "App.tsx"
Cohesion: 0.08
Nodes (46): Admin, AiJob, Assistant, CampaignDetail, Catalog, Crm, CustomerDetail, Customers (+38 more)

### Community 6 - "charts.tsx"
Cohesion: 0.26
Nodes (9): axis, BarsChart(), fmt(), TipBox(), TrendChart(), Button variants, Design system, Files (+1 more)

### Community 7 - "shell.tsx"
Cohesion: 0.15
Nodes (19): NotificationBell(), useAgo(), SearchDialog(), AppShell(), CompanySwitcher(), CONTEXT, DETAIL, FALLBACK_NAV (+11 more)

### Community 8 - "translations.ts"
Cohesion: 0.36
Nodes (4): APP_UI, NICHE_UI, SETTINGS_UI, UI

### Community 9 - "settings.ts"
Cohesion: 0.08
Nodes (32): advance(), ADVICE, AI_MODULES, AUDIT, BRANCHES, BY, CONN, conns() (+24 more)

### Community 10 - "personas.ts"
Cohesion: 0.17
Nodes (26): SHOP_FINDINGS(), riskDashboard(), ALL, COMPANIES, customers(), DATA, ecom(), int() (+18 more)

### Community 11 - "useSession"
Cohesion: 0.05
Nodes (138): api(), useApi(), ClientInsightDialog(), useSession(), DataTable(), renderFilter(), EmptyState(), EvidenceList() (+130 more)

### Community 12 - "growth.ts"
Cohesion: 0.12
Nodes (23): Action, addFinding(), addIdeas(), Ev, growth(), growthRaw(), GROWTH_I18N, ideaTitles() (+15 more)

### Community 13 - "index.ts"
Cohesion: 0.15
Nodes (18): UserMenu(), byId(), CONTENT, Job, JOBS, ls(), mockApi(), MockError (+10 more)

### Community 14 - "session.tsx"
Cohesion: 0.15
Nodes (13): applyTheme(), Counters, CUR_AR, Me, Prefs, PrefsShell(), readLocalPrefs(), SessionContext (+5 more)

### Community 15 - "opportunities.tsx"
Cohesion: 0.20
Nodes (10): ImpactRange(), OpportunityCard(), Empty(), Opportunities(), find(), Big(), Icon, JOB (+2 more)

### Community 16 - "ai.ts"
Cohesion: 0.23
Nodes (21): ask(), businessData(), clientAdvice(), content(), discover(), EVIDENCE, filesAdvice(), friendly() (+13 more)

### Community 17 - "client-insight.tsx"
Cohesion: 0.27
Nodes (10): AiStatus(), E, initials(), InsightBody(), N, Ring(), SEG, SEG_COLOR (+2 more)

### Community 18 - "SimilarityGraph"
Cohesion: 0.29
Nodes (3): SimilarityGraph(), move(), toSvg()

### Community 19 - "data.tsx"
Cohesion: 0.25
Nodes (8): Data, Tabs(), DataPage(), ENTITIES, ENTITY_COLS, Insights(), Records(), Uploads()

### Community 20 - "assistant.tsx"
Cohesion: 0.33
Nodes (8): Assistant(), ask(), INTRO, JobAnswer(), TITLE, Turn, AnswerView(), EvidenceTag()

### Community 22 - "Home"
Cohesion: 0.40
Nodes (5): CommerceOverview, CompanyOverview, Home(), Overview, ShopOverview

### Community 24 - "client-insight.ts"
Cohesion: 0.24
Nodes (16): clientInsight(), fmtN(), h(), L(), lessonFor(), lng(), pickBy(), relation() (+8 more)

## Knowledge Gaps
- **5 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `api()` connect `useSession` to `patterns.tsx`, `Button`, `api.ts`, `auth.tsx`, `primitives.tsx`, `shell.tsx`, `index.ts`, `session.tsx`, `opportunities.tsx`, `data.tsx`, `assistant.tsx`, `ApiError`?**
  _High betweenness centrality (0.127) - this node is a cross-community bridge._
- **Should `patterns.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.14153846153846153 - nodes in this community are weakly interconnected._
- **Why does `useSession()` connect `useSession` to `patterns.tsx`, `Button`, `api.ts`, `primitives.tsx`, `App.tsx`, `charts.tsx`, `shell.tsx`, `index.ts`, `session.tsx`, `opportunities.tsx`, `client-insight.tsx`, `data.tsx`, `assistant.tsx`, `Home`?**
  _High betweenness centrality (0.109) - this node is a cross-community bridge._
- **Should `Button` be split into smaller, more focused modules?**
  _Cohesion score 0.07264957264957266 - nodes in this community are weakly interconnected._
- **Why does `useApi()` connect `useSession` to `patterns.tsx`, `Button`, `api.ts`, `primitives.tsx`, `shell.tsx`, `opportunities.tsx`, `client-insight.tsx`, `data.tsx`?**
  _High betweenness centrality (0.038) - this node is a cross-community bridge._
- **Should `primitives.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.13450292397660818 - nodes in this community are weakly interconnected._
- **Should `App.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.0841813135985199 - nodes in this community are weakly interconnected._
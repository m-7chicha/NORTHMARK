# Graph Report - src  (2026-12-18)

## Corpus Check
- 79 files · ~147,399 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 765 nodes · 4022 edges · 28 communities (24 shown, 4 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 9 edges (avg confidence: 0.93)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `4a24187e`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- patterns.tsx
- Skeleton
- i18n
- api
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
- patterns.tsx
- assistant.tsx
- App
- Home
- ErrorBoundary
- client-insight.ts
- theme.ts
- useUrlState

## God Nodes (most connected - your core abstractions)
1. `useSession()` - 172 edges
2. `api()` - 146 edges
3. `useApi()` - 125 edges
4. `Button` - 102 edges
5. `EmptyState()` - 96 edges
6. `PageHeader()` - 92 edges
7. `Skeleton()` - 80 edges
8. `cn()` - 78 edges
9. `Card()` - 75 edges
10. `Badge()` - 75 edges

## Surprising Connections (you probably didn't know these)
- `Files` --references--> `cn()`  [INFERRED]
  web/src/design-system/README.md → design-system/cn.ts
- `Files` --references--> `BarsChart()`  [INFERRED]
  web/src/design-system/README.md → design-system/charts.tsx
- `Files` --references--> `TrendChart()`  [INFERRED]
  web/src/design-system/README.md → design-system/charts.tsx
- `Files` --references--> `useExplain()`  [INFERRED]
  web/src/design-system/README.md → web/src/design-system/primitives.tsx
- `Separator()` --calls--> `cn()`  [EXTRACTED]
  web/src/design-system/primitives.tsx → design-system/cn.ts

## Import Cycles
- None detected.

## Communities (28 total, 4 thin omitted)

### Community 0 - "patterns.tsx"
Cohesion: 0.16
Nodes (18): ProcessingList(), UploadDialog(), Uploaded, useUpload(), FileDropZone(), buttonVariants, DataPage(), ENTITIES (+10 more)

### Community 1 - "Skeleton"
Cohesion: 0.11
Nodes (65): cn(), FindingCard(), KpiCard(), Section(), StatusBadge(), Badge(), Card(), CardBody() (+57 more)

### Community 2 - "i18n"
Cohesion: 0.24
Nodes (7): csvCell(), exportCsv(), DataTableProps, FilterDef, DOMAIN_LABEL, ENTITY_LABEL, kpiName()

### Community 3 - "api"
Cohesion: 0.06
Nodes (88): api(), ApiError, setCsrf(), KIND_LABEL, PrepareDialog(), upload(), renderFilter(), ApprovalGate() (+80 more)

### Community 4 - "primitives.tsx"
Cohesion: 0.11
Nodes (15): ICON, TONE, ICON, LABEL, SearchDialog(), A_BADGE, A_VARIANT, ButtonProps (+7 more)

### Community 5 - "App.tsx"
Cohesion: 0.08
Nodes (47): Admin, AiJob, Assistant, CampaignDetail, Catalog, Crm, CustomerDetail, Customers (+39 more)

### Community 6 - "charts.tsx"
Cohesion: 0.23
Nodes (10): axis, BarsChart(), fmt(), TipBox(), TrendChart(), Button variants, Design system, Files (+2 more)

### Community 7 - "shell.tsx"
Cohesion: 0.10
Nodes (32): NotificationBell(), useAgo(), AppShell(), BADGE_TONE, CompanySwitcher(), CONTEXT, DETAIL, DOT_TONE (+24 more)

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
Cohesion: 0.07
Nodes (104): useApi(), ClientInsightDialog(), useSession(), DataTable(), EmptyState(), PageHeader(), SignalStrip(), useExplain() (+96 more)

### Community 12 - "growth.ts"
Cohesion: 0.12
Nodes (23): Action, addFinding(), addIdeas(), Ev, growth(), growthRaw(), GROWTH_I18N, ideaTitles() (+15 more)

### Community 13 - "index.ts"
Cohesion: 0.15
Nodes (18): UserMenu(), byId(), CONTENT, Job, JOBS, ls(), mockApi(), MockError (+10 more)

### Community 14 - "session.tsx"
Cohesion: 0.14
Nodes (15): Root(), applyTheme(), Counters, CUR_AR, loadSession(), Me, Prefs, PrefsShell() (+7 more)

### Community 15 - "opportunities.tsx"
Cohesion: 0.18
Nodes (11): ImpactRange(), OpportunityCard(), EXAMPLES, Empty(), Opportunities(), find(), Big(), Icon (+3 more)

### Community 16 - "ai.ts"
Cohesion: 0.23
Nodes (21): ask(), businessData(), clientAdvice(), content(), discover(), EVIDENCE, filesAdvice(), friendly() (+13 more)

### Community 17 - "client-insight.tsx"
Cohesion: 0.14
Nodes (15): AiStatus(), E, initials(), InsightBody(), N, Ring(), SEG, SEG_COLOR (+7 more)

### Community 18 - "SimilarityGraph"
Cohesion: 0.29
Nodes (3): SimilarityGraph(), move(), toSvg()

### Community 19 - "patterns.tsx"
Cohesion: 0.15
Nodes (19): EvidenceList(), FileStages(), GrowthPath(), NodeGrid(), Signal, SIGNAL_BG, SIGNAL_CHIP, SUPPORTED_FORMATS (+11 more)

### Community 20 - "assistant.tsx"
Cohesion: 0.33
Nodes (8): Assistant(), ask(), INTRO, JobAnswer(), TITLE, Turn, AnswerView(), EvidenceTag()

### Community 21 - "App"
Cohesion: 0.18
Nodes (4): App(), NorthmarkTheme(), TooltipProvider(), VerifyEmail()

### Community 22 - "Home"
Cohesion: 0.40
Nodes (5): CommerceOverview, CompanyOverview, Home(), Overview, ShopOverview

### Community 24 - "client-insight.ts"
Cohesion: 0.24
Nodes (16): clientInsight(), fmtN(), h(), L(), lessonFor(), lng(), pickBy(), relation() (+8 more)

## Knowledge Gaps
- **4 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `api()` connect `api` to `patterns.tsx`, `Skeleton`, `i18n`, `primitives.tsx`, `shell.tsx`, `useSession`, `index.ts`, `session.tsx`, `opportunities.tsx`, `client-insight.tsx`, `patterns.tsx`, `assistant.tsx`, `App`, `api.ts`?**
  _High betweenness centrality (0.119) - this node is a cross-community bridge._
- **Should `Skeleton` be split into smaller, more focused modules?**
  _Cohesion score 0.11100292112950341 - nodes in this community are weakly interconnected._
- **Why does `useSession()` connect `useSession` to `patterns.tsx`, `Skeleton`, `i18n`, `api`, `primitives.tsx`, `App.tsx`, `charts.tsx`, `shell.tsx`, `index.ts`, `session.tsx`, `opportunities.tsx`, `client-insight.tsx`, `patterns.tsx`, `assistant.tsx`, `Home`?**
  _High betweenness centrality (0.102) - this node is a cross-community bridge._
- **Should `api` be split into smaller, more focused modules?**
  _Cohesion score 0.061721611721611724 - nodes in this community are weakly interconnected._
- **Why does `Button` connect `api` to `patterns.tsx`, `Skeleton`, `i18n`, `primitives.tsx`, `App.tsx`, `shell.tsx`, `useSession`, `opportunities.tsx`, `client-insight.tsx`, `SimilarityGraph`, `patterns.tsx`, `assistant.tsx`?**
  _High betweenness centrality (0.043) - this node is a cross-community bridge._
- **Should `primitives.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.10822510822510822 - nodes in this community are weakly interconnected._
- **Should `App.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.08156028368794327 - nodes in this community are weakly interconnected._
# Graph Report - src  (2026-12-18)

## Corpus Check
- 79 files · ~146,573 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 770 nodes · 4411 edges · 27 communities (24 shown, 3 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 9 edges (avg confidence: 0.93)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `e227ac3a`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- api.ts
- execution.tsx
- i18n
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
- App
- Home
- ErrorBoundary
- client-insight.ts
- theme.ts
- useUrlState

## God Nodes (most connected - your core abstractions)
1. `useSession()` - 172 edges
2. `Button` - 149 edges
3. `api()` - 146 edges
4. `useApi()` - 125 edges
5. `Card()` - 98 edges
6. `Skeleton()` - 98 edges
7. `EmptyState()` - 96 edges
8. `Field()` - 94 edges
9. `PageHeader()` - 92 edges
10. `CardBody()` - 92 edges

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
- None detected.

## Communities (27 total, 3 thin omitted)

### Community 0 - "api.ts"
Cohesion: 0.15
Nodes (9): Uploaded, ENTITIES, ENTITY_COLS, CHANNELS, GOALS, HINTS, KEYS, MODELS (+1 more)

### Community 1 - "execution.tsx"
Cohesion: 0.23
Nodes (11): KIND_LABEL, ApprovalGate(), ChangeList(), Drawer(), ActionDrawer(), csv(), run(), Actions() (+3 more)

### Community 2 - "i18n"
Cohesion: 0.19
Nodes (11): csvCell(), exportCsv(), DataTableProps, FilterDef, SEGMENT, AREAS, TONE, TYPES (+3 more)

### Community 3 - "api"
Cohesion: 0.07
Nodes (99): api(), ApiError, setCsrf(), PrepareDialog(), renderFilter(), Button, Dialog(), Field() (+91 more)

### Community 4 - "primitives.tsx"
Cohesion: 0.12
Nodes (13): ICON, TONE, A_BADGE, A_VARIANT, ButtonProps, edge, InCard, MenuItem (+5 more)

### Community 5 - "App.tsx"
Cohesion: 0.08
Nodes (47): Admin, AiJob, Assistant, CampaignDetail, Catalog, Crm, CustomerDetail, Customers (+39 more)

### Community 6 - "charts.tsx"
Cohesion: 0.21
Nodes (11): axis, BarsChart(), fmt(), TipBox(), TrendChart(), Button variants, Design system, Files (+3 more)

### Community 7 - "cn"
Cohesion: 0.05
Nodes (63): NotificationBell(), useAgo(), AppShell(), BADGE_TONE, CompanySwitcher(), CONTEXT, DETAIL, DOT_TONE (+55 more)

### Community 8 - "translations.ts"
Cohesion: 0.36
Nodes (4): APP_UI, NICHE_UI, SETTINGS_UI, UI

### Community 9 - "settings.ts"
Cohesion: 0.08
Nodes (32): advance(), ADVICE, AI_MODULES, AUDIT, BRANCHES, BY, CONN, conns() (+24 more)

### Community 10 - "personas.ts"
Cohesion: 0.16
Nodes (27): riskDashboard(), ALL, COMPANIES, context(), customers(), DATA, ecom(), int() (+19 more)

### Community 11 - "useSession"
Cohesion: 0.10
Nodes (123): useApi(), useSession(), DataTable(), EmptyState(), KpiCard(), PageHeader(), Section(), SignalStrip() (+115 more)

### Community 12 - "growth.ts"
Cohesion: 0.13
Nodes (24): Action, addFinding(), addIdeas(), Ev, growth(), growthRaw(), GROWTH_I18N, ideaTitles() (+16 more)

### Community 13 - "index.ts"
Cohesion: 0.13
Nodes (17): UserMenu(), byId(), CONTENT, Job, JOBS, ls(), mockApi(), MockError (+9 more)

### Community 14 - "session.tsx"
Cohesion: 0.15
Nodes (13): applyTheme(), Counters, CUR_AR, Me, Prefs, PrefsShell(), readLocalPrefs(), SessionContext (+5 more)

### Community 15 - "opportunities.tsx"
Cohesion: 0.16
Nodes (9): EXAMPLES, Big(), Icon, JOB, Section, SectionGuide(), ProfileForm, KPIS (+1 more)

### Community 16 - "ai.ts"
Cohesion: 0.23
Nodes (21): ask(), businessData(), clientAdvice(), content(), discover(), EVIDENCE, filesAdvice(), friendly() (+13 more)

### Community 17 - "client-insight.tsx"
Cohesion: 0.12
Nodes (16): AiStatus(), ClientInsightDialog(), E, initials(), InsightBody(), N, Ring(), SEG (+8 more)

### Community 18 - "SimilarityGraph"
Cohesion: 0.29
Nodes (3): SimilarityGraph(), move(), toSvg()

### Community 19 - "patterns.tsx"
Cohesion: 0.15
Nodes (17): EvidenceList(), FindingCard(), Signal, SIGNAL_BG, SIGNAL_CHIP, SUPPORTED_FORMATS, Tone, FILE_PROCESSING (+9 more)

### Community 20 - "assistant.tsx"
Cohesion: 0.18
Nodes (13): ICON, LABEL, SearchDialog(), buttonVariants, Spinner(), Assistant(), ask(), INTRO (+5 more)

### Community 21 - "App"
Cohesion: 0.15
Nodes (6): App(), NorthmarkTheme(), Root(), loadSession(), TooltipProvider(), AuthScreen()

### Community 22 - "Home"
Cohesion: 0.40
Nodes (5): CommerceOverview, CompanyOverview, Home(), Overview, ShopOverview

### Community 24 - "client-insight.ts"
Cohesion: 0.24
Nodes (16): clientInsight(), fmtN(), h(), L(), lessonFor(), lng(), pickBy(), relation() (+8 more)

## Knowledge Gaps
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `api()` connect `api` to `api.ts`, `execution.tsx`, `i18n`, `primitives.tsx`, `cn`, `useSession`, `index.ts`, `session.tsx`, `opportunities.tsx`, `client-insight.tsx`, `patterns.tsx`, `assistant.tsx`?**
  _High betweenness centrality (0.106) - this node is a cross-community bridge._
- **Should `api.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.14705882352941177 - nodes in this community are weakly interconnected._
- **Why does `useSession()` connect `useSession` to `api.ts`, `execution.tsx`, `i18n`, `api`, `primitives.tsx`, `App.tsx`, `cn`, `index.ts`, `session.tsx`, `opportunities.tsx`, `client-insight.tsx`, `patterns.tsx`, `assistant.tsx`, `Home`?**
  _High betweenness centrality (0.079) - this node is a cross-community bridge._
- **Should `api` be split into smaller, more focused modules?**
  _Cohesion score 0.07349505840071878 - nodes in this community are weakly interconnected._
- **Why does `Button` connect `api` to `api.ts`, `execution.tsx`, `i18n`, `primitives.tsx`, `App.tsx`, `cn`, `useSession`, `opportunities.tsx`, `client-insight.tsx`, `SimilarityGraph`, `patterns.tsx`, `assistant.tsx`, `ErrorBoundary`?**
  _High betweenness centrality (0.069) - this node is a cross-community bridge._
- **Should `primitives.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.11764705882352941 - nodes in this community are weakly interconnected._
- **Should `App.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.08156028368794327 - nodes in this community are weakly interconnected._
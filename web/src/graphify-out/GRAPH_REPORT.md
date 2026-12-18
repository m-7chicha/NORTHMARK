# Graph Report - src  (2026-12-18)

## Corpus Check
- 77 files · ~138,937 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 735 nodes · 3868 edges · 35 communities (31 shown, 4 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 7 edges (avg confidence: 0.92)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `58b1025d`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- api
- Button
- api.ts
- selectColumn
- auth.tsx
- App.tsx
- charts.tsx
- shell.tsx
- translations.ts
- settings.ts
- personas.ts
- EmptyState
- growth.ts
- index.ts
- risks.tsx
- patterns.tsx
- ai.ts
- primitives.tsx
- customers.tsx
- useSession
- ref_react_router_dom
- expenses.tsx
- useMoney
- marketing.tsx
- client-insight.ts
- kit.tsx
- useApi
- session.tsx
- SimilarityGraph
- delivery.tsx
- Home
- SessionProvider
- ErrorBoundary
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
- `Files` --references--> `cn()`  [INFERRED]
  design-system/README.md → design-system/cn.ts
- `PageFallback()` --calls--> `Skeleton()`  [EXTRACTED]
  web/src/App.tsx → design-system/primitives.tsx

## Import Cycles
- None detected.

## Communities (35 total, 4 thin omitted)

### Community 0 - "api"
Cohesion: 0.08
Nodes (28): api(), ApiError, upload(), grantFor(), toggle(), save(), CustomerDialog(), Customers() (+20 more)

### Community 1 - "Button"
Cohesion: 0.08
Nodes (119): KIND_LABEL, PrepareDialog(), ProcessingList(), UploadDialog(), useUpload(), cn(), Logo(), LogoMark() (+111 more)

### Community 2 - "api.ts"
Cohesion: 0.16
Nodes (11): TASK, chg(), METRICS, EXAMPLES, Icon, JOB, Section, AttentionList() (+3 more)

### Community 4 - "auth.tsx"
Cohesion: 0.15
Nodes (20): setCsrf(), App(), Root(), loadSession(), UserMenu(), NodeGrid(), TooltipProvider, mockOn() (+12 more)

### Community 5 - "App.tsx"
Cohesion: 0.07
Nodes (49): Admin, AiJob, Assistant, CampaignDetail, Catalog, Crm, CustomerDetail, Customers (+41 more)

### Community 6 - "charts.tsx"
Cohesion: 0.21
Nodes (11): axis, BarsChart(), fmt(), TipBox(), TrendChart(), Button variants, Design system, Files (+3 more)

### Community 7 - "shell.tsx"
Cohesion: 0.15
Nodes (19): NotificationBell(), useAgo(), SearchDialog(), AppShell(), CompanySwitcher(), CONTEXT, DETAIL, FALLBACK_NAV (+11 more)

### Community 8 - "translations.ts"
Cohesion: 0.47
Nodes (3): APP_UI, NICHE_UI, UI

### Community 9 - "settings.ts"
Cohesion: 0.08
Nodes (32): advance(), ADVICE, AI_MODULES, AUDIT, BRANCHES, BY, CONN, conns() (+24 more)

### Community 10 - "personas.ts"
Cohesion: 0.17
Nodes (26): riskDashboard(), ALL, COMPANIES, customers(), DATA, ecom(), int(), iso() (+18 more)

### Community 11 - "EmptyState"
Cohesion: 0.21
Nodes (24): EmptyState(), PageHeader(), CommerceOverview(), CustomerDetail(), Hr(), CampaignDetail(), Campaigns(), Flags() (+16 more)

### Community 12 - "growth.ts"
Cohesion: 0.14
Nodes (19): Action, addFinding(), addIdeas(), Ev, growthRaw(), GROWTH_I18N, ideaTitles(), listView() (+11 more)

### Community 13 - "index.ts"
Cohesion: 0.13
Nodes (19): growth(), lang(), loc(), walk(), byId(), CONTENT, Job, JOBS (+11 more)

### Community 14 - "risks.tsx"
Cohesion: 0.12
Nodes (19): Assistant(), ask(), Empty(), Opportunities(), find(), Big(), SectionGuide(), SeverityBadge() (+11 more)

### Community 15 - "patterns.tsx"
Cohesion: 0.13
Nodes (17): Uploaded, SUPPORTED_FORMATS, Tone, FILE_PROCESSING, FILE_STAGES, fileStageIndex(), GROWTH_STAGES, humanize() (+9 more)

### Community 16 - "ai.ts"
Cohesion: 0.26
Nodes (19): ask(), businessData(), clientAdvice(), content(), discover(), EVIDENCE, filesAdvice(), gemini() (+11 more)

### Community 17 - "primitives.tsx"
Cohesion: 0.13
Nodes (10): ICON, TONE, ICON, LABEL, ButtonProps, MenuItem, Separator(), Spinner() (+2 more)

### Community 18 - "customers.tsx"
Cohesion: 0.16
Nodes (13): AiStatus(), ClientInsightDialog(), E, initials(), InsightBody(), N, Ring(), SEG (+5 more)

### Community 19 - "useSession"
Cohesion: 0.24
Nodes (14): useSession(), DataTable(), renderFilter(), Audit(), DataPage(), History(), Records(), Days() (+6 more)

### Community 20 - "ref_react_router_dom"
Cohesion: 0.15
Nodes (10): csvCell(), exportCsv(), DataTableProps, FilterDef, Tabs(), STAGES, TONE, TYPES (+2 more)

### Community 21 - "expenses.tsx"
Cohesion: 0.20
Nodes (13): CashDialog(), CAT, CATS, ExpenseDialog(), Expenses(), KIND, AGING, InvoiceDialog() (+5 more)

### Community 22 - "useMoney"
Cohesion: 0.23
Nodes (15): useMoney(), CollectDialog(), NewOrder(), OrderDetail(), go(), Orders(), PAY, ReasonDialog() (+7 more)

### Community 23 - "marketing.tsx"
Cohesion: 0.17
Nodes (14): CalendarDialog(), KINDS, LANG, Marketing(), Organic(), PlanDialog(), Plans(), setStage() (+6 more)

### Community 24 - "client-insight.ts"
Cohesion: 0.27
Nodes (13): clientInsight(), fmtN(), h(), lessonFor(), pickBy(), relation(), SECTOR, sectorOf() (+5 more)

### Community 25 - "kit.tsx"
Cohesion: 0.20
Nodes (11): INTRO, JobAnswer(), TITLE, Turn, AnswerView(), CLASS, Density, EvidenceTag() (+3 more)

### Community 26 - "useApi"
Cohesion: 0.27
Nodes (12): useApi(), CompanyOverview(), ObjectiveDialog(), ContractDialog(), Crm(), move(), InteractionDialog(), LeadDialog() (+4 more)

### Community 27 - "session.tsx"
Cohesion: 0.20
Nodes (6): Counters, CUR_AR, Prefs, SessionContext, SessionValue, WorkspaceConfig

### Community 28 - "SimilarityGraph"
Cohesion: 0.29
Nodes (3): SimilarityGraph(), move(), toSvg()

### Community 30 - "delivery.tsx"
Cohesion: 0.53
Nodes (4): ConfirmDialog(), Delivery(), ProviderDialog(), SettleDialog()

### Community 31 - "Home"
Cohesion: 0.40
Nodes (5): CommerceOverview, CompanyOverview, Home(), Overview, ShopOverview

### Community 32 - "SessionProvider"
Cohesion: 0.60
Nodes (5): applyTheme(), PrefsShell(), readLocalPrefs(), SessionProvider(), writeLocalPrefs()

## Knowledge Gaps
- **4 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `api()` connect `api` to `Button`, `api.ts`, `auth.tsx`, `shell.tsx`, `EmptyState`, `index.ts`, `risks.tsx`, `patterns.tsx`, `primitives.tsx`, `customers.tsx`, `useSession`, `ref_react_router_dom`, `expenses.tsx`, `useMoney`, `marketing.tsx`, `kit.tsx`, `useApi`, `session.tsx`, `delivery.tsx`, `SessionProvider`?**
  _High betweenness centrality (0.125) - this node is a cross-community bridge._
- **Should `api` be split into smaller, more focused modules?**
  _Cohesion score 0.07635467980295567 - nodes in this community are weakly interconnected._
- **Why does `useSession()` connect `useSession` to `api`, `Button`, `api.ts`, `auth.tsx`, `App.tsx`, `charts.tsx`, `shell.tsx`, `EmptyState`, `risks.tsx`, `patterns.tsx`, `primitives.tsx`, `customers.tsx`, `ref_react_router_dom`, `expenses.tsx`, `useMoney`, `marketing.tsx`, `kit.tsx`, `useApi`, `session.tsx`, `delivery.tsx`, `Home`?**
  _High betweenness centrality (0.114) - this node is a cross-community bridge._
- **Should `Button` be split into smaller, more focused modules?**
  _Cohesion score 0.07830197971043042 - nodes in this community are weakly interconnected._
- **Why does `ProfileId` connect `personas.ts` to `auth.tsx`, `shell.tsx`, `settings.ts`, `growth.ts`, `index.ts`, `ai.ts`, `client-insight.ts`?**
  _High betweenness centrality (0.043) - this node is a cross-community bridge._
- **Should `auth.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.14624505928853754 - nodes in this community are weakly interconnected._
- **Should `App.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.07450980392156863 - nodes in this community are weakly interconnected._
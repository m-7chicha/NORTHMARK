# Graph Report - src  (2026-12-18)

## Corpus Check
- 87 files · ~116,704 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 521 nodes · 1573 edges · 10 communities
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 33 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `58b1025d`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- auth.ts
- sme.ts
- specialists.ts
- engine.ts
- detectors.ts
- index.ts
- orchestrator.ts
- modules/commerce.ts
- service.ts
- sandbox.ts

## God Nodes (most connected - your core abstractions)
1. `res()` - 26 edges
2. `ConnectorDef` - 20 edges
3. `companyRoutes()` - 19 edges
4. `notify()` - 17 edges
5. `evaluateRisks()` - 17 edges
6. `calc()` - 16 edges
7. `rec()` - 16 edges
8. `getEdition()` - 15 edges
9. `commerceRoutes()` - 15 edges
10. `registerModules()` - 15 edges

## Surprising Connections (you probably didn't know these)
- `registerModules()` --calls--> `intelligenceRoutes()`  [EXTRACTED]
  server/src/modules/index.ts → modules/intelligence.ts
- `buildContext()` --calls--> `getEdition()`  [EXTRACTED]
  server/src/ai/orchestrator.ts → server/src/core/registry.ts
- `createAiJob()` --calls--> `getEdition()`  [EXTRACTED]
  server/src/ai/orchestrator.ts → server/src/core/registry.ts
- `teamRoutes()` --calls--> `createAiJob()`  [EXTRACTED]
  server/src/modules/team.ts → server/src/ai/orchestrator.ts
- `finish()` --calls--> `notify()`  [EXTRACTED]
  server/src/ai/orchestrator.ts → server/src/core/notify.ts

## Import Cycles
- 3-file cycle: `server/src/modules/suppliers-money.ts -> server/src/risk/engine.ts -> server/src/ops/company.ts -> server/src/modules/suppliers-money.ts`
- 3-file cycle: `server/src/modules/suppliers-money.ts -> server/src/risk/engine.ts -> server/src/risk/detectors.ts -> server/src/modules/suppliers-money.ts`
- 4-file cycle: `server/src/modules/stock-sales.ts -> server/src/risk/engine.ts -> server/src/ops/company.ts -> server/src/modules/suppliers-money.ts -> server/src/modules/stock-sales.ts`
- 4-file cycle: `server/src/modules/suppliers-money.ts -> server/src/risk/engine.ts -> server/src/risk/detectors.ts -> server/src/ops/company.ts -> server/src/modules/suppliers-money.ts`
- 4-file cycle: `server/src/modules/stock-sales.ts -> server/src/risk/engine.ts -> server/src/risk/detectors.ts -> server/src/modules/suppliers-money.ts -> server/src/modules/stock-sales.ts`
- 5-file cycle: `server/src/modules/stock-sales.ts -> server/src/risk/engine.ts -> server/src/risk/detectors.ts -> server/src/ops/company.ts -> server/src/modules/suppliers-money.ts -> server/src/modules/stock-sales.ts`

## Communities (10 total, 0 thin omitted)

### Community 0 - "auth.ts"
Cohesion: 0.08
Nodes (10): ALL_PERMISSIONS, EDITIONS, authRoutes(), companySchema, registerSchema, branchSchema, deptSchema, empCols (+2 more)

### Community 1 - "sme.ts"
Cohesion: 0.07
Nodes (48): addMember(), api(), Api, DAY, daysAgo(), inTenant(), iso(), prng() (+40 more)

### Community 2 - "specialists.ts"
Cohesion: 0.10
Nodes (53): allowed(), analyze_finance(), analyze_marketing(), analyze_operations(), analyze_stock(), analyze_suppliers(), Answer, calc() (+45 more)

### Community 3 - "engine.ts"
Cohesion: 0.06
Nodes (46): EvidenceInput, analyze_risks(), AI_LEVELS, AiLevel, BASE_AI_DEFAULTS, BASE_ROLES, CORE_KPIS, DEFAULT_TENANT_SETTINGS (+38 more)

### Community 4 - "detectors.ts"
Cohesion: 0.14
Nodes (43): companyRoutes(), contractRenewals(), customerConcentration(), departmentPerformance(), keyPersonDependencies(), KEYWORDS, MONTHS, objectivesProgress() (+35 more)

### Community 5 - "index.ts"
Cohesion: 0.09
Nodes (16): notify(), decideApproval(), adminRoutes(), customerRoutes(), growthRoutes(), registerModules(), empty(), intelligenceRoutes() (+8 more)

### Community 6 - "orchestrator.ts"
Cohesion: 0.07
Nodes (21): AiJobRequest, BASE_HANDLERS, buildContext(), classifyRequest(), createAiJob(), FindingInput, finish(), Handler (+13 more)

### Community 7 - "modules/commerce.ts"
Cohesion: 0.06
Nodes (55): ApprovalRequest, APPROVER_PERM, settingsSchema, date, money, NewOrder, NEXT, ORDER_STATUSES (+47 more)

### Community 8 - "service.ts"
Cohesion: 0.05
Nodes (26): NotificationType, NotifyInput, recipientsWith(), ActionResult, CanonicalBatch, ConnectorAuthError, ConnectorCredentials, SyncResult (+18 more)

### Community 9 - "sandbox.ts"
Cohesion: 0.06
Nodes (15): ConnectorDef, adsSync(), base(), day(), daysSince(), ECOM, NativeSyncStats, rng() (+7 more)

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `ConnectorDef` connect `sandbox.ts` to `service.ts`?**
  _High betweenness centrality (0.064) - this node is a cross-community bridge._
- **Should `auth.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08172043010752689 - nodes in this community are weakly interconnected._
- **Why does `notify()` connect `index.ts` to `sme.ts`, `specialists.ts`, `engine.ts`, `orchestrator.ts`, `modules/commerce.ts`, `service.ts`?**
  _High betweenness centrality (0.014) - this node is a cross-community bridge._
- **Should `sme.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06947996589940324 - nodes in this community are weakly interconnected._
- **Should `specialists.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09994155464640561 - nodes in this community are weakly interconnected._
- **Should `engine.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05782312925170068 - nodes in this community are weakly interconnected._
- **Should `detectors.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.13816425120772946 - nodes in this community are weakly interconnected._
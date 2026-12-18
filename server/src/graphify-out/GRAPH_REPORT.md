# Graph Report - src  (2026-12-18)

## Corpus Check
- 65 files · ~58,457 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 93 nodes · 151 edges · 6 communities (4 shown, 2 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- auth.ts
- registerModules
- workspace.ts
- intelligence.ts
- org.ts

## God Nodes (most connected - your core abstractions)
1. `intelligenceRoutes()` - 5 edges
2. `registerModules()` - 4 edges
3. `orgRoutes()` - 4 edges
4. `authRoutes()` - 3 edges
5. `workspaceRoutes()` - 3 edges
6. `empty()` - 2 edges
7. `period()` - 2 edges
8. `companySchema` - 1 edges
9. `registerSchema` - 1 edges
10. `branchSchema` - 1 edges

## Surprising Connections (you probably didn't know these)
- `registerModules()` --calls--> `intelligenceRoutes()`  [EXTRACTED]
  modules/index.ts → modules/intelligence.ts
- `registerModules()` --calls--> `orgRoutes()`  [EXTRACTED]
  modules/index.ts → modules/org.ts
- `registerModules()` --calls--> `workspaceRoutes()`  [EXTRACTED]
  modules/index.ts → modules/workspace.ts

## Import Cycles
- None detected.

## Communities (6 total, 2 thin omitted)

### Community 0 - "auth.ts"
Cohesion: 0.10
Nodes (3): authRoutes(), companySchema, registerSchema

### Community 1 - "registerModules"
Cohesion: 0.50
Nodes (3): registerModules(), orgRoutes(), workspaceRoutes()

### Community 8 - "intelligence.ts"
Cohesion: 0.10
Nodes (4): empty(), intelligenceRoutes(), period(), periodQ

### Community 14 - "org.ts"
Cohesion: 0.14
Nodes (5): branchSchema, deptSchema, empCols, employeeSchema, profileSchema

## Knowledge Gaps
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `orgRoutes()` connect `registerModules` to `index.ts`, `org.ts`?**
  _High betweenness centrality (0.025) - this node is a cross-community bridge._
- **Should `auth.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.1 - nodes in this community are weakly interconnected._
- **Why does `intelligenceRoutes()` connect `intelligence.ts` to `registerModules`, `index.ts`?**
  _High betweenness centrality (0.009) - this node is a cross-community bridge._
- **Should `index.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.1 - nodes in this community are weakly interconnected._
- **Should `workspace.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.14285714285714285 - nodes in this community are weakly interconnected._
- **Should `intelligence.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.10476190476190476 - nodes in this community are weakly interconnected._
- **Should `org.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.14285714285714285 - nodes in this community are weakly interconnected._
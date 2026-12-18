# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Three equal primary personas, each with its own workspace type, sidebar and words (full detail: docs/UX_AUDIT.md):
- Shop owner (Samir, Demo Corner Market): neighbourhood shop, mostly cash, low tech comfort, phone-first. Jobs: record the day, know what to reorder, spot losses.
- E-commerce owner (Lina, Demo Nova Store): social-media store, couriers, cash on delivery. Jobs: move orders to delivered and collected, collect COD from couriers, keep only profitable ads.
- SME director (Karim, Demo Atlas Services): services company with departments. Jobs: avoid a cash gap, keep projects on margin and time, keep key clients, reduce key-person and single-supplier dependence.
None of them knows analytics, integration or AI terminology. Secondary: department managers and employees with narrower permissions.

## Product Purpose
A growth-intelligence layer over a company's own records and tools: it reads uploaded files and connected platforms, organises them into trustworthy business data, finds evidence-backed growth opportunities, turns them into approved strategies and tasks, and measures the results against baselines. Success: a non-technical owner understands the business situation, acts on one opportunity, and later sees measured results, without ever needing technical vocabulary.

## Positioning
Not an ERP, CRM, accounting tool, chatbot or passive dashboard. Every recommendation is linked to the evidence it came from, separates facts from estimates, and runs through a visible path: Discover → Understand → Plan → Approve → Execute → Measure. AI acts only within explicit, granular permissions and never acts against employees.

## Operating Context
Used at a desk during the working day (desktop/laptop primary), and on a phone for quick reviews: approving actions, managing tasks, reading alerts, uploading a photo or document. Inputs are everyday business files (sales exports, invoices, expense sheets, contracts, scans) and connected platforms (Shopify, Square, Meta Ads). Languages: English, French, Arabic (full RTL).

## Capabilities and Constraints
Existing, working functionality that must remain reachable (red line: no lost features): Growth Overview, Business Profile (versioned), Universal AI Intake (drop any file; detection, extraction, classification, review, correction, import, lineage, rollback), Business Data (customers, products, transactions, expenses, suppliers, inventory, documents, import history, data quality), Business/Customer/Product intelligence, Market research, AI findings and AI jobs, Opportunities, Strategies with action plans, central Approvals, Execution Center (prepare/submit/execute/rollback), Performance & evidence (baselines, evaluations, KPI observations), Tasks with lifecycle, Team and employees, Accountability warnings (orange/red), Notifications with preferences, Connected Platforms, Administration (company settings, accountability rules, approval policy, retention, branches, departments, members, roles, invitations, edition and modules, subscription and payments, audit log with chain verification, background jobs), AI permission grants and full access, company facts.
Permissions and enabled modules decide visibility; the server enforces every check. Business terms per edition come from the edition registry.

## Brand Commitments
Binding source: `../docs/BRAND, DESIGN SYSTEM & UX IMPLEMENTATION.md` ("Intelligent Teal": Deep Teal #153B3A, Growth Teal #167A73, Signal Lime #BFE66B reserved for growth signals, Warm Canvas #F4F5EF; Manrope headings, Inter UI/data, IBM Plex Sans Arabic; light default with a fully designed dark theme; dark Deep Teal sidebar). Personality: intelligent, decisive, grounded, ambitious, trustworthy, accessible. Red line from the owner: it must not look like an "AI product" (no sparkles, robots, glowing gradients, chat-bubble framing). No finalised logo exists: a provisional geometric mark is allowed and must be labelled provisional.

## Evidence on Hand
Real local data: demo companies seeded through the real pipeline (`npm run demo:seed`) and the owner's test workspace. No customer testimonials, benchmarks or pricing claims exist beyond the plan table; none may be invented.

## Product Principles
1. Simplify the interaction, never the capability: three levels of depth (everyday, guided, advanced) over the same functions.
2. Evidence before recommendation; facts, calculations, estimates and hypotheses are always distinguishable.
3. Every screen answers: where am I, what is this, why it matters, what can I do next, what happens if I do.
4. Plain business language first; technical detail lives behind "Advanced".
5. Nothing fabricated: no fake progress, no AI results that did not run.

## Accessibility & Inclusion
WCAG 2.2 AA contrast, keyboard operation with visible focus, screen-reader labels, 44px touch targets, reduced-motion support, never colour alone for status, full Arabic RTL layouts.

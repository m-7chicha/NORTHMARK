# IGNITE 3 — Three-Niche Workspace Testing Accounts
## Physical Shop · E-commerce · General SME

**Purpose:** Create three isolated, realistic development/testing accounts to validate that the Universal SME Growth Intelligence Platform provides genuinely different business experiences for its three onboarding profiles.

**Product status:** The shared base product is complete. These accounts are for testing the niche-specific product experiences, not for presenting three copies of the existing base workspace.

**Source-of-truth documents:**
- `Pasted text.txt` — Detailed Product Scope: Physical Shop Workspace & E-commerce Workspace.
- `Pasted text (2).txt` — Risk Management, Risk Analysis & Intelligent Alert System.
- `sme_growth_intelligence_core_spec.md` — Shared platform architecture and core capabilities.

If a requirement in these niche specifications conflicts with an implementation shortcut, follow the product specifications. Do not invent unsupported live integrations or claim that seeded test data is real.

---

# 1. Non-negotiable product architecture

Build and seed **three independent tenant/company workspaces** using the same platform, authentication, database architecture, permissions framework, data-processing infrastructure, subscription system and central AI orchestration engine.

| Account | Selected profile | Product experience |
|---|---|---|
| `shop.owner@ignite3.test` | Physical Shop | Manual-first traditional retail |
| `ecom.owner@ignite3.test` | E-commerce | Connected online commerce operations |
| `sme.owner@ignite3.test` | General SME | Cross-department business management |

These are three different customer experiences, not three themes applied to the same dashboard.

## Shared platform capabilities

All three accounts must retain the shared capabilities where relevant:
- Company identity, profile and settings.
- Authentication, users, roles and permissions.
- Universal file upload and AI document intake.
- Shared AI orchestration and specialist infrastructure.
- Business intelligence and evidence lineage.
- Opportunities and growth strategies.
- Tasks, approvals and notifications.
- Risk analysis, Risk Center and risk register.
- Connected platforms/integration management.
- Performance measurement and audit history.
- Subscription, usage and storage controls.

**Shared does not mean identical.** Each workspace must configure its navigation, enabled modules, default views, terminology, KPIs, workflows, AI specialist activation and risk categories according to its business profile.

Do not show irrelevant modules simply because they exist in the shared codebase. Do not delete capabilities from the platform; make them available according to the workspace configuration and permissions.

---

# 2. Test account creation and safety

Create the accounts only in the local/development or explicitly designated staging environment.

Suggested test credentials:

| Profile | Login email | Password |
|---|---|---|
| Physical Shop | `shop.owner@ignite3.test` | `TestOnly-Shop-2026!` |
| E-commerce | `ecom.owner@ignite3.test` | `TestOnly-Ecom-2026!` |
| General SME | `sme.owner@ignite3.test` | `TestOnly-SME-2026!` |

Requirements:
1. Use the application's actual authentication and tenant-provisioning flow.
2. If automated account creation is required, use a development-only seed script or approved admin provisioning path.
3. Never hardcode these credentials into production code or production seed jobs.
4. Mark all generated records as synthetic/demo data.
5. Use separate tenant IDs and enforce tenant isolation.
6. Do not share customers, employees, orders, documents, transactions, or AI memory between accounts.
7. Give each account an owner role and a realistic set of additional users where relevant.
8. Ensure each account can be reset independently and repeatably.
9. Do not connect real external accounts. Use clearly labelled mock/sandbox connectors unless actual credentials and authorization are explicitly provided.
10. If the current application cannot create accounts through its existing flow, implement a development-only seed mechanism rather than bypassing authentication in the product.

---

# 3. Account A — Physical Shop

## 3.1 Business identity

| Field | Seed value |
|---|---|
| Company | Demo Corner Market |
| Profile | Physical Shop |
| Business type | Independent neighborhood grocery / convenience shop |
| Location | Algiers, Algeria |
| Currency | DZD |
| Language | French default; Arabic available |
| Owner | Samir B. |
| Employees | 3 |
| Sales model | Mostly walk-in, cash-first |
| Data collection | Manual entry, spreadsheet import, invoices, receipts |
| Digital maturity | Low |
| Primary objective | Improve stock decisions, protect margins and increase repeat purchases |

This is a traditional shop. Do not turn it into an e-commerce store or require POS integration.

## 3.2 Navigation and modules

### Primary shop navigation

1. **Shop Overview**
   - Today / week / month selector.
   - Recorded sales and transaction count.
   - Recorded expenses and purchases.
   - Estimated gross margin where costs exist.
   - Best-selling products.
   - Low-stock and slow-moving product alerts.
   - Simple trend explanations.
   - A short “What needs your attention?” panel.

2. **Sales**
   - Quick daily sales entry.
   - Optional individual transaction entry.
   - Quantity, product, selling price, discount and payment method.
   - Daily sales history.
   - Bulk CSV/XLSX import.
   - Clear distinction between recorded sales and estimated revenue.

3. **Products & Stock**
   - Product catalogue and categories.
   - Purchase cost and selling price.
   - Current quantity and minimum stock.
   - Incoming/outgoing stock movements.
   - Manual stock count and adjustment.
   - Slow-moving and best-selling products.
   - Expiration dates only for products where relevant.

4. **Customers**
   - Optional basic customer records.
   - Purchase history when captured.
   - Repeat-customer patterns.
   - Do not force customer registration for every walk-in sale.

5. **Suppliers & Purchases**
   - Supplier profiles and contacts.
   - Purchase records, products, quantities and unit costs.
   - Payment status and expected delivery.
   - Supplier price history and comparison.

6. **Expenses & Finance**
   - Rent, utilities, wages, purchases and other operating expenses.
   - Cash movements where recorded.
   - Revenue, costs and estimated gross margin.
   - Do not present a complete accounting system or unsupported net profit.

7. **AI Shop Assistant**
   - Natural-language questions about the shop.
   - Answers grounded in the shop's own records.
   - File upload and explanations.
   - Suggested next actions in plain language.
   - Example: “Which products should I reorder this week?”

8. **Opportunities & Growth**
   - Product bundles.
   - Margin improvement.
   - Replenishment priorities.
   - Repeat customer opportunities.
   - Local demand and market research when sources exist.

9. **Risk Center**
   - Shop-specific risk categories listed in section 3.5.

10. **Tasks & Notifications**
    - Shop owner and employee tasks.
    - Due dates, status and evidence.
    - Clear operational reminders.

11. **Business Profile & Settings**
    - Shop information, opening days/hours, currency, staff and preferences.

### Shop-specific experience rules

- Manual-first is mandatory.
- Make the quick-entry flow the easiest path in the product.
- Do not require structured digital records before the shop can begin.
- Let the owner upload invoices, receipts, photos/scans, PDFs and spreadsheets.
- AI extraction must be reviewed before uncertain information is committed.
- Keep terminology simple. Avoid forcing the shopkeeper to understand accounting or analytics concepts.
- POS integration is optional/future-facing; do not make it a prerequisite.

## 3.3 Seed data

Create a coherent synthetic dataset covering the most recent 90 days.

### Products

Create at least 18 products across categories such as beverages, dairy, pantry, snacks and household essentials.

Include:
- Product name and SKU.
- Category.
- Purchase cost.
- Selling price.
- Current stock.
- Minimum stock.
- Units sold over the period.
- Last movement date.
- Supplier.
- Optional expiration date.

Seed deliberate, explainable scenarios:
- 3 high-velocity products approaching minimum stock.
- 2 slow-moving products with capital tied up.
- 2 products with gross margin below 15%.
- 1 product whose supplier purchase cost increased.
- 1 product with a stock-count discrepancy awaiting manual verification.
- 2 complementary products frequently bought together, based on seeded transaction-level data.

### Sales

Create daily sales records for 90 days, with a plausible weekly pattern and modest variation.

Include:
- Date/time.
- Product or transaction line items.
- Quantity.
- Unit selling price.
- Discount if applicable.
- Payment method.
- Recorded total.
- Source: manual entry or import.

Use a mix of cash and other recorded payment methods. Cash should be the dominant method.

### Expenses and purchases

Create:
- Monthly rent.
- Utilities.
- Wages.
- Supplier purchases.
- Small operating expenses.
- Supplier payment obligations.

Ensure purchase costs and sales records reconcile sufficiently for useful margin analysis. Do not fabricate missing cost information.

### Suppliers

Create 4 suppliers:
- One reliable primary supplier.
- One supplier with a recent price increase.
- One supplier with occasional delivery delays.
- One alternative supplier with a comparable product offer.

### Customers

Create 12 optional customer profiles with varied purchase frequency. Most shop transactions should remain anonymous/unlinked to a customer.

## 3.4 Shop AI scenarios to validate

The assistant and specialist engine should be able to identify, when supported by the seeded data:
- Which products sell fastest.
- Which items need replenishment.
- Which products are slow-moving.
- Which products have weak margins.
- Which supplier price changes affect profitability.
- Which products are frequently bought together.
- Whether recorded sales or expenses have changed unusually.

The AI must cite the records and date range behind its conclusions. It must not invent a reason for a sales change.

## 3.5 Shop Risk Center

Configure these risk dimensions:
- Financial and cash-flow.
- Inventory and stock.
- Sales and demand.
- Supplier.
- Fraud/loss/stock discrepancy (flag for verification; never accuse).
- Product quality and expiration.
- Customer and reputation.
- Operational continuity.

Seed these cases:
1. **High — Low stock:** a fast-selling essential product is approaching minimum stock.
2. **Moderate — Slow-moving inventory:** stock has remained unsold unusually long.
3. **High — Supplier price increase:** a key product's purchase cost rose and margin narrowed.
4. **Moderate — Stock discrepancy:** recorded stock differs from a physical count; requires human review.
5. **Moderate — Expiration warning:** a small batch has an approaching expiry date.

Risk scoring must use the shared configurable likelihood × impact model (1–5 each). Do not force a score when evidence is insufficient.

---

# 4. Account B — E-commerce

## 4.1 Business identity

| Field | Seed value |
|---|---|
| Company | Demo Nova Store |
| Profile | E-commerce |
| Business type | Online consumer products retailer |
| Location | Algiers, Algeria |
| Currency | DZD |
| Language | French default; Arabic available |
| Owner | Lina K. |
| Employees | 6 |
| Sales model | Online orders, delivery and cash on delivery |
| Channels | Demo online store, Meta Ads, Instagram, TikTok |
| Data collection | Mock connectors, imports, manual records |
| Digital maturity | Medium |
| Primary objective | Improve contribution profitability, order quality and marketing efficiency |

This business already sells through external online channels. The platform is not its store builder and must not attempt to replace its storefront.

## 4.2 Navigation and modules

### Primary e-commerce navigation

1. **E-commerce Overview**
   - Total orders.
   - Gross order revenue.
   - Delivered orders.
   - Cancelled and returned orders.
   - Average order value.
   - Estimated contribution/profitability where costs exist.
   - Advertising spend.
   - Delivery performance.
   - COD collections outstanding.
   - High-priority business alerts.

2. **Orders**
   - Centralized orders from available channels.
   - Manual order registration.
   - Order lifecycle: new, confirmation, preparation, shipped, delivered, cancelled, returned.
   - Customer and product details.
   - Payment method and payment status.
   - Order history and filters.

3. **Products & Inventory**
   - Product catalogue, images, variants and categories.
   - Purchase cost and selling price.
   - Available stock and stock movements.
   - Replenishment.
   - Slow-moving and best-selling products.
   - Product-level profitability where data supports it.

4. **Customers**
   - Profiles and order history.
   - Purchase frequency and average spend.
   - Segments and repeat purchase behavior.
   - Refunds and complaints where recorded.

5. **Suppliers & Procurement**
   - Suppliers and sourced products.
   - Purchase orders.
   - Purchase costs and history.
   - Expected deliveries and payment obligations.
   - Supplier comparisons.

6. **Delivery & Logistics**
   - Delivery providers.
   - Shipment and tracking records.
   - Delivery status and region.
   - Shipping costs.
   - Failed delivery and return rates.
   - COD collection records and delays.

7. **Finance & Profitability**
   - Orders versus delivered sales.
   - Collected payments versus outstanding amounts.
   - Product costs.
   - Advertising expenditure.
   - Delivery costs.
   - Refunds and returns.
   - Contribution margin and estimated profitability with explicit assumptions.

8. **Marketing Intelligence**
   - Authorized/mock Meta account insights.
   - Authorized/mock Meta Ads reporting.
   - Authorized/mock TikTok advertising reports.
   - Organic content performance where supported.
   - Campaign, ad set and creative comparisons.
   - CTR, CPC, CPM, CPA, ROAS and conversion rate only when required source data exists.
   - Connect marketing performance to confirmed orders, delivered orders, collections and estimated profit.
   - Public competitor and trend research with source references.
   - Content ideas, scripts, hooks, captions and calendars.
   - Campaign planning and performance evaluation.
   - No unsupported claim about competitor private spend, sales or conversions.

9. **AI Marketing & Growth Assistant**
   - Coordinated Marketing, Finance, Customer, Product, Operations, Supplier and Market Research specialists.
   - Cross-functional explanations.
   - Recommendations grounded in available business data.
   - Human approval before publishing content or changing live advertising.

10. **Opportunities & Growth Strategies**
    - Improve order confirmation.
    - Reduce delivery failures.
    - Improve campaign profitability.
    - Improve product mix.
    - Reduce COD collection delays.
    - Diversify channel dependency.

11. **Risk Center**
    - E-commerce-specific risk categories listed in section 4.5.

12. **Connected Platforms**
    - Mock store platform.
    - Mock Meta / Instagram.
    - Mock Meta Ads.
    - Mock TikTok Ads.
    - Mock delivery provider.
    - Import and sync history.

13. **Tasks, Team & Notifications**
    - Assign order, marketing, delivery and operational tasks.
    - Track ownership, deadlines and completion evidence.

14. **Business Profile & Settings**

### E-commerce-specific experience rules

- Do not show the shop's manual-first daily sales workflow as the primary experience.
- Orders and their lifecycle are central.
- Distinguish orders placed, confirmed, shipped, delivered, cancelled, returned and paid.
- Distinguish platform-reported advertising conversions from store orders and delivered/collected revenue.
- Never treat ROAS as profit.
- Marketing Intelligence must connect to operational and financial performance.
- No live ad spend, publishing or campaign changes without explicit authorization and approval.

## 4.3 Seed data

Create a coherent synthetic dataset covering 90 days.

### Products

At least 12 products with:
- SKU, title, category and variant.
- Selling price and purchase cost.
- Stock on hand.
- Product status.
- Supplier.
- Units sold.
- Return/refund rate.
- Product-level contribution estimate when possible.

Include:
- 2 best sellers.
- 2 products with low stock.
- 2 products with weak contribution margin.
- 1 product with elevated returns/complaints.
- 1 slow-moving product.

### Orders

Create at least 180 synthetic orders across 90 days.

Include:
- Order ID and channel.
- Date.
- Customer.
- Line items, quantity and discounts.
- Order status.
- Payment method.
- Payment status.
- Delivery provider and region.
- Shipping cost.
- COD expected amount and actual collected amount where applicable.
- Cancellation/return reason where applicable.

Seed realistic statuses and ensure related totals reconcile.

### Delivery

Create at least 2 delivery providers and multiple delivery regions.

Include:
- One provider with normal performance.
- One provider with elevated failed deliveries in one region.
- Some delayed shipments.
- Some returned shipments.
- Some COD amounts awaiting reconciliation.

### Marketing

Create synthetic reporting records for:
- Meta Ads: at least 3 campaigns, with ad sets and creatives.
- Instagram organic content: at least 8 posts/Reels.
- TikTok Ads: at least 2 campaigns.

Include spend, impressions, clicks, available conversions, reported revenue where provided, and date ranges.

Make one campaign generate many clicks but weak delivered-order profitability. Make another campaign smaller but more profitable after product and delivery costs. Clearly label every record as synthetic platform data.

### Finance

Create:
- Product costs.
- Ad spend.
- Delivery costs.
- Refunds.
- Supplier purchases.
- Operating expenses.
- Expected COD collections.
- Actual COD collections.
- Payment settlement dates.

Make it possible to demonstrate why order revenue, delivered revenue, collected cash and estimated contribution are different.

### Customers and suppliers

Create at least 50 customer records and 4 suppliers with order histories, repeat-purchase patterns and varied performance.

## 4.4 E-commerce AI scenarios to validate

The system should be able to identify, when supported:
- A campaign with high spend but weak delivered-order contribution.
- A campaign that generates stronger profitability despite lower volume.
- A delivery provider/region with elevated failures.
- COD collections that do not reconcile with delivered orders.
- Products likely to run out of stock.
- A product with rising complaints/refunds.
- Supplier cost changes affecting product margin.
- Dependence on one advertising channel.

## 4.5 E-commerce Risk Center

Configure:
- Financial and profitability.
- Order management.
- Inventory and stock.
- Delivery and logistics.
- COD and payment reconciliation.
- Marketing and advertising.
- Customer and reputation.
- Supplier and procurement.
- Fraud/transaction anomaly review.
- Digital and cybersecurity.
- Platform and integration.
- Legal, regulatory and privacy review.

Seed these cases:
1. **High — Advertising profitability:** spend increases while delivered-order contribution declines.
2. **High — Delivery failure:** one region/provider has a higher failure rate than the business baseline.
3. **High — COD reconciliation:** delivered orders do not match recorded cash collections.
4. **Moderate — Stock shortage:** sales velocity indicates potential stockout before replenishment.
5. **Moderate — Customer complaints:** returns/complaints cluster around one product.
6. **Moderate — Integration health:** a mock integration has stopped syncing and data is stale.
7. **Moderate — Channel dependency:** a large share of orders relies on one acquisition channel.

Do not call a customer fraudulent because of an anomaly. Flag transactions for review only.

---

# 5. Account C — General SME

## 5.1 Business identity

| Field | Seed value |
|---|---|
| Company | Demo Atlas Services |
| Profile | General SME |
| Business type | B2B technical services and maintenance company |
| Location | Algiers, Algeria |
| Currency | DZD |
| Language | French default; Arabic available |
| Owner / CEO | Karim A. |
| Employees | 18 |
| Departments | Management, Sales, Operations, Finance, HR, Procurement |
| Sales model | B2B contracts, service projects and recurring clients |
| Data collection | Uploaded documents, spreadsheets, manual records |
| Digital maturity | Medium |
| Primary objective | Improve operating margin, project delivery, cash collection and sustainable growth |

This account represents a multi-department SME, not a shop and not an online retailer.

## 5.2 Navigation and modules

The General SME workspace is the universal business-management foundation. It should be more configurable and cross-functional than the other two profiles.

### Primary SME navigation

1. **Growth Overview**
   - Revenue and collected cash where recorded.
   - Expenses and estimated operating performance.
   - Customer and contract activity.
   - Project delivery health.
   - Department performance.
   - Active growth opportunities.
   - Strategic objectives.
   - Important risks and pending decisions.

2. **Business Profile**
   - Company identity and legal/business details.
   - Business model and services.
   - Target markets and customer types.
   - Branches and locations.
   - Departments and objectives.
   - Existing systems and uploaded company documents.

3. **Business Data**
   - Transactions and financial records.
   - Customers and contracts.
   - Services and projects.
   - Expenses and suppliers.
   - Documents and import history.
   - Data quality and lineage.

4. **CRM & Clients**
   - Business customers.
   - Contacts and relationship history.
   - Leads and opportunities.
   - Contracts and renewal dates.
   - Customer concentration and retention.

5. **Projects & Operations**
   - Projects and milestones.
   - Tasks and owners.
   - Delivery dates and blockers.
   - Workload and resource dependencies.
   - Project cost and performance where available.

6. **Finance & Invoicing**
   - Revenue and invoices.
   - Payment status and overdue receivables.
   - Expenses and supplier obligations.
   - Cash-flow visibility where data exists.
   - Service/project margin estimates.

7. **Services & Revenue**
   - Service catalogue.
   - Pricing and cost structure.
   - Revenue by service.
   - Customer and project contribution.
   - New service/revenue-line opportunities.

8. **Suppliers & Procurement**
   - Supplier records.
   - Purchase history and costs.
   - Contract and delivery obligations.
   - Supplier dependency and reliability.

9. **HR & Team**
   - Employee profiles and departments.
   - Roles and permissions.
   - Skills and key-person dependencies.
   - Workload and team structure.
   - Payroll is out of scope unless a separately approved requirement exists.

10. **Marketing & Market Intelligence**
    - Business positioning and target markets.
    - Public competitor research.
    - Lead-generation and channel opportunities.
    - Marketing activity and outcomes where recorded.
    - Do not copy the full e-commerce ad-management suite by default.

11. **Business Intelligence**
    - Financial and operational indicators.
    - Revenue by customer/service/project.
    - Margin and cost trends.
    - Project delivery and utilization indicators where data supports them.
    - Customer concentration and retention.

12. **Opportunities & Growth Strategies**
    - New market opportunities.
    - New services or revenue lines.
    - Margin improvement.
    - Customer acquisition and retention.
    - Operational efficiency that supports growth.
    - Strategic planning and measurable objectives.

13. **Risk Center**
    - General SME risk categories listed in section 5.5.

14. **Tasks & Accountability**
    - Cross-department task assignment.
    - Assignee, assigner, priority, due date and expected outcome.
    - Completion evidence, blockers and delay reasons.
    - Employee history and manager review.
    - Missed-task escalation according to the shared product specification.

15. **Connected Platforms**
    - Accounting/finance exports.
    - Document storage.
    - CRM or project tools where available.
    - Mock connectors and import options for this test account.

16. **Team, Notifications & Administration**
    - Roles, departments, approvals, audit history and company settings.

### General SME-specific experience rules

- Present a company-wide view first, then allow drill-down by department, project, customer and service.
- Cross-functional intelligence is central: finance, sales, operations, suppliers and people context must be connected when permissions permit.
- Avoid retail stock and e-commerce order terminology unless the company actually uses those concepts.
- Department views must respect role-based access.
- The CEO should see a strategic overview; department managers should see their authorized operational context.
- Do not treat raw activity volume as employee productivity.
- Never allow AI to autonomously punish, suspend or terminate an employee.

## 5.3 Team and role fixtures

Create 18 employees, including:
- CEO / Owner.
- Finance Manager and one finance employee.
- Sales Manager and three sales employees.
- Operations Manager and six operations/project employees.
- HR/Administration Manager.
- Procurement Officer.
- Two cross-functional specialists.

Create roles and test permissions:
- Owner: company-wide administration.
- Finance Manager: finance and authorized company-level reporting.
- Sales Manager: CRM, sales and assigned commercial tasks.
- Operations Manager: projects, operations and assigned staff tasks.
- Employee: own tasks and permitted records only.

Test both allowed and denied access. Hiding a navigation item is not a substitute for backend authorization.

## 5.4 Seed business data

Create a coherent synthetic dataset covering 6 months.

### Customers and contracts
- At least 20 B2B customers.
- 8 active service contracts/projects.
- 3 recurring contracts.
- 2 customers representing a significant share of revenue.
- A few overdue invoices and renewal dates.

### Services and projects
Create at least 6 service types with differing prices and cost structures.

Create 8 projects with:
- Customer.
- Service.
- Contract value.
- Estimated cost.
- Actual cost where available.
- Project manager.
- Start/end dates.
- Milestones.
- Status.
- Delays or blockers.
- Completion evidence.

Include:
- One project with margin erosion.
- One delayed project due to supplier dependency.
- One high-margin service line.
- One service with rising demand.
- One customer renewal opportunity.

### Finance and suppliers
Create:
- Revenue and invoice records.
- Payment due dates and actual payment dates.
- Operating expenses.
- Supplier purchase records.
- Supplier payment obligations.
- A supplier price increase.
- A cash-flow pressure scenario caused by slower customer payments and upcoming expenses.

Keep the distinction between invoiced revenue, collected payments, expected payments and estimates.

### Tasks and accountability
Create realistic assigned tasks across departments, including:
- Completed on time.
- In progress.
- Blocked with a recorded reason.
- Overdue.
- Reassigned with event history.
- Cancelled tasks.

Seed missed-task patterns that allow testing the existing warning rules:
- 1–2 missed tasks: no escalation.
- 3–4 missed tasks within the configured rolling 30-day window: orange in-platform warning to the appropriate owner/manager.
- 5+ missed tasks: red alert and task performance report for human review.

Do not count cancelled tasks. Do not create duplicate warning events when tasks reopen. Employees must be able to see their own history and provide an explanation. AI may summarize and suggest, but cannot impose punishment.

## 5.5 General SME Risk Center

Configure:
- Financial.
- Operational.
- Commercial and market.
- Supplier and procurement.
- Strategic.
- Human resources.
- Legal and regulatory.
- Digital and cybersecurity.

Seed these cases:
1. **High — Liquidity pressure:** customer payments are slowing while upcoming obligations remain due.
2. **High — Project margin erosion:** actual/updated project costs threaten the expected margin.
3. **Moderate — Customer concentration:** a small number of customers represent a large share of revenue.
4. **Moderate — Supplier dependency:** a critical service depends on one supplier.
5. **Moderate — Key-person dependency:** a critical process depends on one employee.
6. **Moderate — Strategic deviation:** actual performance is below a defined strategic objective.
7. **Review required — Contract deadline:** an uploaded contract contains an approaching date that needs human verification.

Legal and cybersecurity alerts must be grounded in actual supplied records or authorized security integrations. Do not invent a breach, vulnerability or legal violation.

---

# 6. Shared Risk Management behavior across all accounts

Use one central Risk Analysis Engine with workspace-specific risk profiles.

Shared pipeline:
1. Collect authorized business information.
2. Validate completeness, consistency, freshness and reliability.
3. Identify patterns, unusual changes and dependencies.
4. Assess likelihood and potential impact.
5. Prioritize.
6. Generate an explainable alert.
7. Recommend preventive/corrective action.
8. Monitor changes and follow-up.
9. Produce risk reports.

Shared risk scoring:
- Likelihood: 1–5.
- Impact: 1–5.
- Initial score: likelihood × impact.
- 1–4 Low.
- 5–9 Moderate.
- 10–16 High.
- 17–25 Critical.

These thresholds are configurable initial defaults, not universal standards. Risk assessments must account for data quality and confidence. Mark preliminary/low-confidence assessments when information is insufficient.

Each risk record should include:
- Title and description.
- Workspace-specific category.
- Detection date.
- Severity.
- Likelihood and impact.
- Score and methodology.
- Supporting records and date range.
- Potential business impact.
- Confidence and limitations.
- Recommended action.
- Owner, where relevant.
- Status: New, Under Review, Action Required, Monitoring, Resolved, Dismissed.
- Review and action history.

Do not spam duplicate alerts. Update an existing risk when the same underlying issue evolves; escalate only when severity or urgency genuinely changes.

Human review is mandatory for consequential decisions. An anomaly is not proof of fraud, misconduct or non-compliance.

---

# 7. Shared AI engine, workspace-specific configuration

All accounts use the same central orchestration engine, but activate and configure specialists by business profile.

## Physical Shop specialists
- Finance Analyst.
- Product Analyst.
- Customer Analyst.
- Supplier Analyst.
- Operations Analyst.
- Market Researcher.
- Strategy Architect.
- Risk analysis capability.

## E-commerce specialists
- Finance Analyst.
- Marketing Analyst.
- Market Researcher.
- Customer Analyst.
- Product Analyst.
- Operations Analyst.
- Supplier Analyst.
- Strategy Architect.
- Risk analysis capability.

## General SME specialists
- Finance Analyst.
- Customer/CRM Analyst.
- Operations Analyst.
- Supplier Analyst.
- Market Researcher.
- Strategy Architect.
- Team/Workforce analysis capability.
- Risk analysis capability.

Specialist availability is not permission to access all records. Every operation must enforce tenant, user, role, module, record and action permissions.

AI output must distinguish:
- Verified internal fact.
- External sourced information.
- Calculated result.
- Estimate.
- Hypothesis.
- Unknown/missing information.

Every important finding should retain evidence, source, date range, calculation/method summary, confidence and limitations.

AI can prepare actions. It must not execute external/high-impact actions without the required permissions and approval.

---

# 8. Shared data intake — different guidance by niche

All three workspaces use the same universal file-intake engine. The experience and examples should adapt to the account.

| Capability | Physical Shop | E-commerce | General SME |
|---|---|---|---|
| Universal upload | Yes | Yes | Yes |
| CSV/XLSX | Sales, stock, products, expenses | Orders, products, ads, delivery, finance | Finance, CRM, projects, HR/admin records |
| PDF | Receipts, invoices, supplier documents | Supplier invoices, settlement and delivery reports | Contracts, invoices, project and company documents |
| Image/scans | Receipts, invoices, stock-count evidence | Product/delivery evidence, invoices | Signed documents and scanned records |
| Manual entry | Primary | Secondary/fallback | Supported |
| Review before save | Yes | Yes | Yes |
| Preserve source and lineage | Yes | Yes | Yes |

Do not ask users to understand canonical schemas or classify files before upload. Detect, classify, extract, validate, deduplicate and route information; request review when confidence is low or records conflict.

---

# 9. Cross-account acceptance tests

The work is not complete when the three accounts can log in. Validate the product differences.

## Test 1 — Workspace identity
- Each account lands on the correct profile-specific dashboard.
- Navigation and modules differ appropriately.
- Shared features remain available where relevant.
- No irrelevant niche-specific sections are forced into another workspace.

## Test 2 — Data isolation
- Each account sees only its own data.
- AI answers never use another tenant's records.
- Documents, tasks, notifications, risks and audit events are tenant-isolated.
- Direct API access to another tenant's records is denied.

## Test 3 — Niche-specific workflows
- Shop: record a sale, receive stock, record an expense, inspect low-stock risk.
- E-commerce: process an order through delivery, reconcile COD, inspect campaign profitability.
- SME: review a project, invoice a customer, assign a task, inspect cash-flow/project risk.

## Test 4 — AI intelligence
- Ask each account a question relevant to its business.
- AI uses only relevant authorized records.
- Findings contain evidence and date ranges.
- Missing data is stated explicitly.
- Cross-functional findings are coordinated where relevant.

## Test 5 — Risk management
- Each workspace sees its own risk categories and examples.
- The shared risk methodology works consistently.
- Risk evidence is inspectable.
- Status changes and actions are audited.
- Duplicate alert suppression and escalation work.

## Test 6 — Permissions
- Owner can access authorized company-wide views.
- Department users see only permitted data.
- Unauthorized actions fail server-side.
- Revoked permissions apply to subsequent and background operations.

## Test 7 — UX and accessibility
- Shop owner can complete everyday workflows without technical terminology.
- E-commerce operator can understand orders, delivery and profitability without confusing revenue with collected cash.
- SME CEO can understand company-wide performance and drill down into departments.
- Forms, tables and alerts are responsive and accessible.
- Arabic RTL is tested.

---

# 10. Implementation instructions

1. Inspect the existing product and the three source specifications before changing anything.
2. Map current modules to the three profiles.
3. Identify which modules are shared, specialized, optional or unavailable.
4. Implement profile configuration rather than duplicating the application.
5. Create repeatable development-only seed scripts for all three tenants.
6. Populate realistic, internally consistent synthetic data.
7. Configure profile-specific navigation, KPIs, specialists, risk taxonomy and workflows.
8. Verify tenant isolation and permissions.
9. Run the cross-account acceptance tests.
10. Produce a short implementation report listing:
   - Accounts created and how to access them.
   - Modules shared across all profiles.
   - Modules unique or specialized per profile.
   - Seeded data volumes.
   - Tested workflows.
   - Known gaps and mock integrations.
   - Any specification items not implemented, with reasons.

## Final instruction

Do not merely create three user records that all open the same dashboard.

Create three convincing, independent business testing environments that demonstrate the actual product vision:

- A traditional shopkeeper can digitize and improve a physical shop without complex software.
- An e-commerce operator can connect orders, delivery, marketing and financial performance to understand real profitability.
- An SME leader can understand and coordinate a multi-department business through shared intelligence, strategy, execution and risk monitoring.

**One platform. One shared intelligence engine. Three genuinely different business experiences.**

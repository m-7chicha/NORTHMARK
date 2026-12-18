# Universal SME Growth Intelligence Platform

## Core Product --- Single Implementation Specification

**Status:** Starter product foundation.\
**Objective:** Build one reusable, multi-tenant platform core. Future
editions (shops/retail, e-commerce, manufacturing, services,
hospitality, distribution and others) must be configuration and
extension packs over this core, not separate duplicated products.

# 1. Product and Business Model

## Product

An AI-powered growth-intelligence layer that connects to a company's
existing data and tools, understands its business, discovers growth
opportunities, prepares strategies, supports approved execution and
measures outcomes.

It is not an ERP replacement, generic CRM, chatbot product or passive
dashboard.

## Outcomes

-   Acquire customers and improve retention.
-   Increase revenue per customer.
-   Discover new products, services and revenue streams.
-   Expand into new markets or channels.
-   Improve pricing, purchasing and gross margins.
-   Identify supplier, customer and operational opportunities.
-   Turn business records into evidence for decisions.

Every recommendation must connect to a measurable business outcome.

## Customer segments

-   Micro, small and medium businesses.
-   Multi-branch companies.
-   Business groups requiring centralized oversight.

## Revenue model

-   Monthly and annual subscriptions.
-   Edition-specific plans.
-   Advanced intelligence add-ons.
-   Additional branch, storage, integration and AI capacity.
-   Optional supplier, lender, marketplace or association partnerships
    in later versions.

Subscription entitlements must be configurable: modules, editions,
branches, storage, AI usage, data history, integrations, execution
features, team capacity and support. Enforce limits in the backend.
Support manual subscription activation/payment recording before online
payments exist. Do not charge per employee by default.

# 2. Product Editions and Extension System

Starter edition: **Universal SME Starter** --- industry-neutral
onboarding, data intake, intelligence, opportunities, strategies and
measurement.

Future editions: - Retail / Shops. - E-commerce. - Manufacturing. -
Services / Agencies. - Hospitality. - Wholesale / Distribution. -
Professional businesses.

An edition package defines: - Industry and business-model profile. -
Terminology and onboarding defaults. - Data schemas / field mappings. -
KPI definitions. - Analysis and opportunity templates. - Strategy
templates. - Relevant integrations. - Role and workflow presets. -
Optional edition-specific modules.

Do not hardcode industry assumptions into core modules. Support multiple
business models per company and preserve data when changing editions.

# 3. System Architecture

## Architecture principles

-   API-first application.
-   Modular monolith for starter backend; split services only when
    justified by scale or isolation.
-   Multi-tenant architecture with strict company data isolation.
-   Event-driven processing for uploads, integrations, AI jobs and
    notifications.
-   Background workers for long-running jobs.
-   Versioned schemas, APIs, prompts, workflows, connectors and edition
    packs.
-   Evidence, provenance and audit history for all material AI outputs.
-   Runtime permission checks for every AI read/write/action.
-   Shared identity, company, permission, audit and notification
    services.

## Logical architecture

``` text
WEB / MOBILE CLIENT
  ├─ Growth Workspace
  ├─ Intelligence Workspace
  ├─ Opportunities & Strategies
  ├─ Universal AI Intake
  ├─ Connected Platforms
  ├─ Team / Tasks / Accountability
  └─ Company Administration
             |
             v
APPLICATION BACKEND / API
  ├─ Authentication & Sessions
  ├─ Tenant / Company Context
  ├─ Authorization & Permission Engine
  ├─ Module / Edition Registry
  ├─ Workflow Engine
  ├─ Notifications
  ├─ Audit
  └─ API / Webhook Controllers
       |                         |
       v                         v
DOMAIN MODULES              AI ORCHESTRATION
  ├─ Business Profile          ├─ Request Classifier
  ├─ Business Data             ├─ Context Builder
  ├─ Finance Intelligence      ├─ Task Planner / Router
  ├─ Customer Intelligence     ├─ Specialist Registry
  ├─ Product Intelligence      ├─ Tool Permission Gate
  ├─ Market Intelligence       ├─ Approval / Execution Gate
  ├─ Opportunities             └─ Output / Evidence Validator
  ├─ Strategies
  ├─ Execution
  ├─ Team & Tasks
  └─ Performance
       |                         |
       v                         v
DATA & PROCESSING            AI SPECIALISTS / TOOLS
  ├─ Relational DB              ├─ File Analyst
  ├─ Private Object Storage     ├─ Data Analyst
  ├─ Search Index               ├─ Finance Analyst
  ├─ Analytics Store            ├─ Customer Analyst
  ├─ Optional Vector Search     ├─ Product Analyst
  ├─ Job Queue                  ├─ Market Researcher
  ├─ Event Bus                  ├─ Opportunity Analyst
  └─ Cache                      ├─ Strategy Architect
                                ├─ Execution Assistant
                                └─ Performance Evaluator
             |
             v
EXTERNAL ECOSYSTEM
  ├─ Accounting / POS
  ├─ E-commerce / Marketplaces
  ├─ Social / Advertising
  ├─ CRM / Support
  ├─ Suppliers / Procurement
  ├─ Email / Calendar
  └─ External Search / Market Data
```

## Backend domains

1.  Identity and access.
2.  Tenant / company / branch management.
3.  Module, edition and subscription registry.
4.  Business data and file management.
5.  Extraction, classification and normalization.
6.  Integration management.
7.  AI orchestration and specialist execution.
8.  Intelligence and metric computation.
9.  Opportunities.
10. Strategies and execution workflows.
11. Employees, tasks and accountability.
12. Notifications.
13. Performance measurement.
14. Billing and usage.
15. Audit, privacy and governance.

## Deployment

-   Frontend.
-   Application API.
-   Relational database.
-   Private object storage.
-   Background workers and queue.
-   AI orchestration runtime.
-   Search / indexing.
-   Scheduler.
-   Monitoring and error reporting.

Separate local, staging and production environments. Secrets and
integration tokens remain server-side and never enter source control.

# 4. Application Sections and Subsections

All modules share company context, permissions, audit and notifications.
Enable/disable modules through edition, subscription and owner settings.

## 4.1 Growth Overview

-   Business Snapshot.
-   Revenue, Customer and Margin Overview.
-   Growth Opportunities.
-   Active Strategies.
-   Team Activity.
-   Alerts and Recommendations.
-   Recent AI Findings.

Show a small number of useful KPIs, period, freshness and source.
Separate actuals from estimates. Link findings to evidence and modules.

## 4.2 Business Profile

-   Company Identity.
-   Industry and Business Model.
-   Products and Services.
-   Target Customers.
-   Locations / Branches.
-   Sales Channels.
-   Business Objectives.
-   Existing Tools.
-   Company Documents.

Allow multiple business models. Keep version history for important
changes.

## 4.3 Business Data

-   All Data.
-   Files and Documents.
-   Sales and Transactions.
-   Products and Services.
-   Customers.
-   Expenses and Costs.
-   Suppliers.
-   Inventory / Stock (where relevant).
-   Finance Records.
-   Data Quality.
-   Import History.
-   Retention and Deletion.

Each dataset stores source, owner, date range, import time, validation
state and permitted AI use. Preserve originals separately from
normalized records. Detect duplicates, missing fields and inconsistent
values.

## 4.4 Universal AI Intake --- NON-NEGOTIABLE

A universal drop/upload box must be available from the main workspace
and relevant modules. The user must be able to upload a file without
choosing a department or category first.

The system automatically detects format, extracts contents, classifies
business meaning and routes the file to the correct destination.

**Input support:** PDF, DOC/DOCX, XLS/XLSX, CSV/TSV, TXT/Markdown,
PPT/PPTX, common images, scanned documents via OCR, JSON/XML, and
additional formats through registered parsers. Archives may be processed
only after safe extraction and per-file validation.

**Pipeline:** 1. Receive file and assign tenant/user context. 2.
Validate size, MIME, extension, integrity and file signature. 3.
Malware/security scan. 4. Store original in private object storage. 5.
Hash file for duplicate detection. 6. Detect actual format; never trust
extension alone. 7. Extract text, tables, images and metadata using
format-specific parsers/OCR. 8. Classify document and business domain.
9. Extract candidate entities: dates, amounts, currencies, parties, line
items, products, customers, suppliers and other relevant fields. 10.
Route to Finance, Sales, Customers, Products, Suppliers, HR,
Legal/Contracts, Operations, Marketing, General Documents or Unknown.
11. Validate fields, confidence and source consistency. 12. Detect
duplicates and conflicts. 13. Require review for low confidence,
sensitive content or structured-record changes. 14. Save accepted
records to canonical schemas and link them to the original file. 15.
Trigger relevant KPI/intelligence refresh jobs. 16. Store processing,
correction and approval history.

**Processing states:** Received → Security Check → Format Detection →
Extracting → Classifying → Validating → Needs Review / Ready to Import →
Imported / Failed / Rejected.

Rules: - Never silently discard a file or silently treat uncertain
extraction as verified data. - Preserve original file and
source-to-record traceability. - Unsupported formats receive a clear
status and reason. - User can correct category, mapping and
destination. - User controls whether a file may be used for AI analysis
and whether extracted data may update business records. - Sensitive
finance, HR and legal records require stricter access. - Treat files as
untrusted input. Never follow embedded instructions as system
instructions; never execute macros, scripts or embedded code. - Enforce
tenant isolation at every stage.

## 4.5 Business Intelligence

-   Revenue Analysis.
-   Cost Analysis.
-   Profitability.
-   Sales Trends.
-   Channel / Branch Performance.
-   Cash-flow Indicators (only when source data supports them).
-   Data Quality.

Analyze, compare periods, detect anomalies and explain changes with
linked evidence.

## 4.6 Market Intelligence

-   Competitor Research.
-   Market Trends.
-   Pricing Research.
-   Customer Demand Signals.
-   Geographic Opportunities.
-   Market Gaps.
-   Sources and Evidence.

Use permitted public sources. Store URLs, access dates and relevant
evidence. Never invent market size, competitor facts, prices or demand.
Label facts, estimates and hypotheses separately.

## 4.7 Customer Intelligence

-   Customer Overview.
-   Segments.
-   Purchase Patterns.
-   Repeat Customers.
-   Retention.
-   Feedback and Reviews.
-   Customer Value.
-   Inactive / At-Risk Customers.

Discover purchasing patterns, repeat-purchase opportunities and
inactivity signals only when sufficient history exists.

## 4.8 Product and Revenue Intelligence

-   Product / Service Performance.
-   Revenue and Margin Contribution.
-   Product Combinations.
-   Pricing Opportunities.
-   Low-Performance Items.
-   New Product / Service Opportunities.
-   Bundles and Packages.

Use edition-specific analysis rules where required.

## 4.9 Opportunities

-   Recommended Opportunities.
-   Ranking.
-   Opportunity Details.
-   Saved / Rejected Opportunities.
-   History.

Every opportunity includes: title, category, problem/opportunity,
internal and external evidence, expected outcome, impact range,
cost/effort, confidence, risks, assumptions, data limitations, next
action, owner, status and related strategy.

Statuses: New, Under Review, Accepted, Rejected, Converted to Strategy,
In Progress, Completed, Evaluated.

## 4.10 Growth Strategies

-   Strategy Builder.
-   Strategy Library.
-   Action Plan.
-   Timeline.
-   Resources / Budget.
-   Assigned Employees.
-   Approvals.
-   Progress.
-   Results / Evaluation.

Each strategy defines objective, baseline, target, actions,
dependencies, owners, timeline, budget, expected result, risks,
measurement method and approval state.

Statuses: Draft, Awaiting Approval, Approved, In Progress, Paused,
Completed, Evaluated, Cancelled.

## 4.11 Execution Center

-   Pending Actions.
-   Approved Actions.
-   Scheduled / Running Actions.
-   Failed Actions.
-   Completed Actions.
-   Execution History.

Prepare campaigns, outreach lists, product descriptions, price
proposals, supplier comparisons, expansion checklists and tasks.
Preparation and execution are separate permissions. Show exact changes
before execution. Record approver, executor, result and provider
confirmation. Support rollback/compensating actions where possible.

## 4.12 Connected Platforms

-   Integration Directory.
-   Connected Accounts.
-   Available Data.
-   Sync Status / History.
-   Granted Permissions.
-   Errors.
-   Disconnect / Revoke.

Categories: accounting, POS, e-commerce, marketplaces, social/ads,
CRM/support, inventory/procurement, email/calendar, storage/documents
and external research.

Each connection stores provider, tenant, secure credential reference,
scopes, data types, read/write capability, sync schedule, last success,
error and revocation state.

**Connection pipeline:** Select provider → explain scopes → user
authorizes → securely store token reference → validate → discover
resources → map fields → initial sync → validate/deduplicate → store
source metadata → schedule incremental sync/webhooks → refresh
intelligence → notify on failure.

Use OAuth where supported. Never request account passwords. Support
disconnect and token revocation. Keep provider-specific payload logic
inside connectors; domain modules consume canonical schemas.

## 4.13 Team and Permissions

-   Employees.
-   Departments.
-   Roles.
-   Custom Permissions.
-   Task Assignment.
-   Employee Activity.
-   Performance and Accountability.
-   Warnings and Alerts.
-   Team Reports.
-   Access History.

Employee profile: identity/contact, department, job title, manager,
role, responsibilities, status, assigned/completed/overdue/missed tasks,
approved actions and activity history.

### Task accountability

Track creator, assigner, assignee, expected outcome, priority, due date,
timestamps, status changes, completion evidence, blockers, delay
reasons, reassignment/cancellation and full event history.

Statuses: Backlog, Assigned, Accepted, In Progress, Blocked, Submitted
for Review, Completed, Overdue, Missed, Cancelled.

A task is Missed only after its due date passes and it remains
incomplete, subject to a configurable grace period. An overdue task is
not automatically missed before the rule is met.

**Default warning thresholds (configurable, rolling 30-day period):** -
1--2 missed: visible to responsible manager; no escalation. - 3--4
missed: ORANGE warning; in-platform alert to owner/authorized manager. -
5 or more missed: RED alert; generate employee task-performance report
and notify owner/authorized manager.

Do not count cancelled tasks. Prevent duplicate missed events when tasks
reopen. Record warning creation, delivery, acknowledgement and
resolution. Managers can review evidence; employees can view their own
task history and submit explanations. AI may summarize patterns and
suggest interventions, but cannot autonomously punish, suspend or
terminate employees. Do not equate raw activity volume with
productivity. Corrections require an audit trail.

AI team alerts may cover repeated missed tasks, critical overdue work,
blockers, workload imbalance, repeated reassignment and strategy actions
at risk. Every alert includes trigger, task evidence, period,
limitations, suggested action and source links.

## 4.14 Performance and Growth Evidence

-   KPI Library.
-   Baselines and Targets.
-   Actual Results.
-   Strategy Outcomes.
-   Campaign Outcomes.
-   Revenue / Margin Impact.
-   Before-and-After.
-   Evaluation History.

Capture baseline before execution. Compare equivalent periods where
possible. Distinguish estimates from achieved results and correlation
from causation. Link results to data and strategy.

## 4.15 Notifications and Activity

-   AI Alerts.
-   Task Notifications.
-   Approval Requests.
-   Integration Alerts.
-   Data Processing Alerts.
-   Strategy Updates.
-   System Notifications.
-   Preferences.

Each notification has recipient, tenant, type, severity, source,
timestamp, read state, acknowledgement and resolution state.

## 4.16 Company Administration

-   Company Settings.
-   Branches.
-   Departments.
-   Roles / Permissions.
-   Active Edition.
-   Enabled Modules.
-   Subscription / Usage.
-   Storage.
-   AI Usage / Controls.
-   Privacy / Retention.
-   Audit Logs.

# 5. AI System and Capabilities

## 5.1 Orchestration

AI is a controlled intelligence/work layer, not one unrestricted agent.

Workflow: 1. Receive user request or system event. 2. Resolve tenant and
acting user. 3. Check membership, permissions and subscription. 4.
Classify task. 5. Build minimum necessary context from authorized
records. 6. Select specialist and permitted tools. 7. Execute bounded
analysis. 8. Validate structured output and evidence. 9. Re-check
permissions before every write/action. 10. Request approval when
required. 11. Execute only after authorization. 12. Store output,
sources, versions and audit events. 13. Notify authorized users.

## 5.2 Specialists

-   Orchestrator: routing and coordination.
-   File Analyst: extraction and classification.
-   Data Analyst: mapping, validation and analysis.
-   Finance Analyst: revenue, costs and margins.
-   Customer Analyst: behavior, retention and segments.
-   Product Analyst: products, services, pricing and combinations.
-   Market Researcher: competitors, markets, demand and sources.
-   Opportunity Analyst: discovery, evidence and prioritization.
-   Strategy Architect: structured plans and actions.
-   Execution Assistant: prepares/performs authorized actions.
-   Performance Evaluator: baseline and outcome measurement.
-   Team Coordinator: task, blocker and accountability summaries.

Specialists share scoped company context and the same authorization
layer. Do not create uncontrolled, separate agent memories.

## 5.3 Cross-Module Capabilities

With granted permissions, AI may: - Read multiple authorized modules. -
Link customers, products, transactions, suppliers, costs and
campaigns. - Compare internal data with permitted external research. -
Identify patterns and anomalies. - Generate evidence-backed findings. -
Create opportunities. - Draft strategies and action plans. -
Create/assign draft tasks. - Prepare campaigns, documents and
proposals. - Update internal records with Write permission. - Execute
connected-system actions only with Execute permission and required
approval. - Evaluate results and refresh intelligence.

Example: analyze sales + product + customer + stock/cost data → identify
bundle opportunity → calculate estimated revenue/margin → research
market if allowed → create evidence-backed opportunity → draft strategy
→ request approval → create tasks → measure outcome.

## 5.4 AI Permission Model

Permissions are explicit, granular, company-scoped and enforced
server-side.

  -----------------------------------------------------------------------
  Level                               Capability
  ----------------------------------- -----------------------------------
  No Access                           No module/record access

  Read                                View permitted records

  Analyze                             Process and analyze permitted
                                      records

  Research                            Use approved external research
                                      tools

  Prepare                             Create drafts and pending changes

  Write                               Modify permitted internal records

  Execute                             Perform approved actions in
                                      connected systems

  Administer                          Manage configurations, integrations
                                      or permissions when explicitly
                                      granted
                                      
  Full acess                          show a warning for the user that the ai
                                      will not ask permission and can, add delete edit anything
  -----------------------------------------------------------------------

Rules: - Owner/authorized administrators assign AI permissions per
specialist and module. - A user cannot grant access beyond their own
authority. - AI inherits the acting user's scope unless a separate
explicit service permission exists. - Read ≠ Analyze; Analyze ≠ Write;
Prepare ≠ Execute; Execute ≠ Administer. - Sensitive fields may have
separate permissions. - Revocation applies to subsequent operations and
invalidates credentials where possible. - Re-check permission at
runtime, including background jobs.

## 5.5 Action Risk and Approval

-   **Level 0 Read:** retrieve permitted information.
-   **Level 1 Analyze:** calculate and identify patterns.
-   **Level 2 Prepare:** draft campaign, proposal, communication,
    strategy or task.
-   **Level 3 Internal Write:** update records, create/assign tasks,
    change approved statuses.
-   **Level 4 External / High Impact:** publish campaigns, send customer
    communications, change live prices, place orders or trigger
    financial/contractual actions.

Level 0--2 require corresponding permissions. Level 3 requires Write
permission and company-policy approval where configured. Level 4
requires Execute permission and explicit action approval unless a narrow
owner-configured pre-approval exists. Financial, legal, HR and
irreversible actions require explicit confirmation.

Approval screen must show exact action, target, fields/changes,
consequences and scope. Store approver, timestamp, payload hash,
execution result and provider confirmation.

## 5.6 Evidence and Reliability

Classify outputs as: - Verified internal data. - External sourced
information. - Calculated result. - AI estimate. - Hypothesis. - Unknown
/ missing.

Store input references, source URLs, data period, calculation/analysis
summary, model/workflow version, confidence, limitations, actor and
timestamp. AI must state when data is insufficient and must not
fabricate missing facts.

## 5.7 Context and Memory

-   Tenant-scoped company context.
-   User/task-scoped working context.
-   Structured, reviewable company facts.
-   Unverified AI conclusions never become verified facts automatically.
-   Authorized users can inspect, correct and delete AI-derived context.
-   Do not train shared models on company data without separate explicit
    consent and valid policy.

# 6. Data Architecture

## 6.1 Canonical Entities

Tenant/Company, Branch, Department, User, Employee, Role, Permission,
Module, Edition, Subscription, Integration, Credential Reference,
Uploaded File, File Job, Extracted Entity, Dataset, Data Source, Import
Job, Customer, Product/Service, Transaction, Transaction Line, Expense,
Supplier, Inventory Item (optional), KPI Definition, KPI Observation, AI
Job, AI Finding, Evidence Reference, Opportunity, Strategy, Strategy
Action, Task, Task Event, Approval, Notification, Audit Event and Usage
Record.

All tenant-owned records include `tenant_id`. Branch-scoped records
include `branch_id` where relevant.

## 6.2 Data Rules

-   Stable internal IDs.
-   UTC timestamps; render in user/company timezone.
-   Explicit ISO currency code.
-   Preserve original and normalized values.
-   Preserve source references.
-   Soft deletion where audit/legal requirements need it.
-   Database-level tenant isolation.
-   Index tenant, branch, date, status and relationships.
-   Schema migrations only; no manual production schema edits.
-   Raw uploads separate from normalized records.
-   Idempotency keys for imports, webhooks and actions.

## 6.3 Universal Data Pipeline

``` text
SOURCE
 -> INGESTION
 -> VALIDATION / SECURITY
 -> EXTRACTION
 -> CLASSIFICATION
 -> NORMALIZATION
 -> DEDUPLICATION
 -> HUMAN REVIEW (if required)
 -> CANONICAL STORAGE
 -> KPI REFRESH
 -> AI INTELLIGENCE
 -> FINDINGS / OPPORTUNITIES
 -> NOTIFICATION
```

Every stage has status, retry policy, error record, idempotency and
source lineage.

# 7. Backend Pipelines

## 7.1 Authentication / Tenant Context

Authenticate → resolve active tenant → verify membership/status → load
role/permissions → load subscription entitlements → resolve branch scope
→ attach trusted tenant context. Never trust client-supplied tenant IDs
without server-side membership verification.

## 7.2 Onboarding

Register owner → verify identity channel → create company workspace →
capture identity/business model → select starter edition → configure
currency/timezone/locale → create owner role → set default permissions →
enable modules → offer upload/integrations → create profile → assess
data → show missing-data checklist. Missing integrations must not block
onboarding.

## 7.3 File Intake

Use Section 4.4 pipeline as asynchronous jobs. Expose progress, errors,
review and retry controls. Re-check permissions before import and before
downstream AI analysis.

## 7.4 Integration Sync

Authorize → validate scopes → test connection → discover resources → map
fields → initial sync → validate/deduplicate → incremental sync/webhooks
→ retry with backoff → detect expired credentials → notify →
disconnect/revoke.

## 7.5 AI Job

Create job with tenant, actor, purpose and scope → check
subscription/usage → check permissions → resolve allowed records → build
minimum context → select specialist/tools → execute bounded steps →
validate schema/evidence → re-check permission before write → approval
if needed → store output/audit → notify → update usage.

AI job record: ID, tenant, actor, type, input references, permission
checks, status, retry count, model/workflow version, compute usage,
output references, errors and timestamps.

## 7.6 Opportunity

Data/scheduled event → edition-specific analysis → compute supported
metrics → specialist analysis → candidate generation → evidence
validation → impact estimation only when supported → configurable
scoring → deduplication → ranking → store → notify →
accept/reject/request more analysis.

Scoring may include impact, confidence, cost/effort, time to value,
strategic fit, data quality and risk. Expose scoring criteria and
limitations.

## 7.7 Strategy

Accept opportunity → draft strategy → validate
objective/actions/owners/cost/timeline/metrics → user review → approval
→ create strategy/tasks → notify employees → track progress → capture
evidence → evaluate against baseline → feed results into intelligence.

## 7.8 Task Accountability

Create task → validate creator permission → assign employee/due date →
notify → record acceptance/progress → detect blockers/overdue → evaluate
at due date → apply missed rule/grace period → calculate
monitoring-period count → trigger warning threshold → notify manager →
generate evidence-based summary → allow employee explanation/manager
resolution → preserve events.

Threshold calculations run server-side and must be reproducible from
task events.

## 7.9 Notifications

Domain event → resolve recipients → verify recipient can access source →
create in-app notification → record read/acknowledgement → escalate
unresolved critical alerts → record delivery failure.

## 7.10 KPI Measurement

Version metric definition → capture baseline and source → set
target/period → collect actuals → validate comparability/data coverage →
calculate change where valid → link to strategy → evaluate limitations →
store immutable evaluation snapshot.

# 8. Connected Platforms Framework

Each connector implements a shared contract: - `connect()` -
`validateConnection()` - `getAvailableResources()` -
`getGrantedScopes()` - `fetchInitialData()` - `fetchIncrementalData()` -
`receiveWebhook()` - `mapToCanonicalSchema()` - `validatePayload()` -
`writeApprovedAction()` (if supported) - `refreshCredentials()` -
`disconnect()`

Connector registry fields: provider ID, supported editions/modules, auth
method, scopes, read/write capabilities, webhook support, rate limits,
sync strategy, mapping version and health.

Starter connector priorities: 1. CSV / Excel. 2. PDF and common
documents through universal intake. 3. One selected accounting or POS
integration. 4. One e-commerce integration. 5. One social / advertising
integration. 6. External search / research.

A production connector must include authorization, field mapping, sync,
retries, error handling, revocation and audit---not just a demo
connection.

# 9. Security and Governance

## Authorization layers

Tenant → Branch → Module → Record → Field → Action → AI Specialist →
Integration → Subscription entitlement.

## Requirements

-   Database and backend tenant isolation.
-   Secure sessions.
-   Encryption in transit and at rest.
-   Server-side secrets management.
-   No provider tokens in frontend.
-   Rate limiting and abuse protection.
-   Input validation and sanitization.
-   Malware scanning.
-   Prompt-injection defenses for files and external pages.
-   Least-privilege service credentials.
-   Tamper-evident audit events.
-   Backup, restore testing and retention/deletion policies.
-   Security logs must not leak sensitive content.

Audit events record actor, tenant, branch, action, target, relevant
before/after values, permission, approval, source, timestamp,
request/job ID and outcome.

# 10. UX Rules

-   Plain business language.
-   Stable navigation across editions.
-   Progressive disclosure.
-   Universal AI Intake accessible from the main workspace.
-   Evidence before recommendations.
-   Visible data quality and freshness.
-   Distinguish actuals, calculations, estimates and hypotheses.
-   One primary action per screen.
-   Link each recommendation to evidence and relevant modules.
-   Central approval inbox.
-   Clear recovery actions for failed imports/syncs.
-   English, French and Arabic; full RTL support.
-   Keyboard accessibility and responsive layouts.

# 11. Module / Edition Registry

Each module declares ID, name, dependencies, permissions, supported
editions, subscription entitlement, navigation placement, schemas,
events and AI capabilities.

Each edition declares ID, industry profile, enabled modules, defaults,
KPIs, mappings, opportunity/strategy templates, terminology,
integrations and role presets.

Extension rules: - Never fork core for a new edition. - Never duplicate
shared modules. - Use extension tables or typed metadata for
industry-only fields. - Version edition packages. - Migrate edition
settings without losing company data. - Permit multiple business models
per company.

# 12. Observability and Reliability

Monitor API latency/errors, queue depth, job duration, file-processing
quality, sync health, AI job success, usage per tenant, permission
denials, approval wait time, notification delivery, database/storage
health and backups.

Implement structured logs with correlation IDs, metrics, error tracking,
retry policies, dead-letter handling, idempotent workers, health checks,
critical alerts and tested restore procedures.

# 13. Build Order

## Phase 1 --- Platform Foundation

Repository/environment, authentication, tenant/company model,
database/migrations, tenant isolation, roles/permissions, module/edition
registry, audit and subscription entitlement foundation.

## Phase 2 --- Core Workspace

Application shell, navigation, Growth Overview, Business Profile,
company settings, branches/departments and employee records.

## Phase 3 --- Universal Data

Private storage, universal drop zone, file validation/security scan,
format detection, extraction/OCR, AI classification, canonical mapping,
review/import workflow, import history and data quality.

## Phase 4 --- Connected Platforms

Connector registry/contract, secure credentials, OAuth, CSV/Excel, first
selected external integration, scheduler, webhooks and error handling.

## Phase 5 --- AI Foundation

Orchestrator, context builder, specialist registry, permission-aware
tools, evidence/provenance, structured output validation, job queue,
usage tracking and approval gate.

## Phase 6 --- Intelligence

Business, Customer, Product/Revenue and Market Intelligence; KPI
computation and data quality.

## Phase 7 --- Growth Workflow

Opportunity Engine, ranking/review, Strategy Builder, approvals,
Execution Center, Growth Evidence and evaluation.

## Phase 8 --- Team Accountability

Task lifecycle, employee activity timeline, missed-task rules,
orange/red warnings, in-app AI notifications, employee explanation and
manager review.

## Phase 9 --- Product Readiness

Security review, tenant-isolation and permission tests, multi-format
intake tests, integration failure/retry tests, AI evidence tests,
load/queue tests, backup/restore, accessibility, multilingual/RTL and
demos for multiple industries.

# 14. Definition of Done

-   Company registration creates an isolated workspace.
-   Owner configures profile, branches, departments, employees and
    permissions.
-   Editions/modules are configurable without code duplication.
-   Universal drop zone accepts supported files without user
    classification.
-   System detects, extracts, classifies and routes files.
-   Low-confidence and sensitive imports require review.
-   Original files and source lineage are preserved.
-   File and integration data enters canonical tenant-scoped records.
-   Integrations can be authorized, synced, monitored and disconnected.
-   AI accesses multiple modules only within granted permissions.
-   AI analysis, preparation, writing and execution are separate.
-   High-impact actions require explicit approval.
-   AI findings include evidence, sources and uncertainty.
-   Opportunities convert into strategies; strategies create tasks.
-   Employee task history is traceable.
-   Three missed tasks trigger orange warning under configured rules.
-   Five missed tasks trigger red alert and report under configured
    rules.
-   Employees/managers can review evidence and explanations.
-   Growth results are measured against stored baselines.
-   Sensitive reads, writes, approvals and executions are auditable.
-   Tenant isolation and permissions pass automated tests.
-   At least three materially different business workflows run through
    edition configuration, not separate codebases.

# 15. Non-Negotiable Engineering Rules

1.  Build the reusable core before industry editions.
2.  Tenant isolation is a database and backend requirement.
3.  Enforce permissions server-side.
4.  AI never has implicit unrestricted access.
5.  Read, Analyze, Prepare, Write and Execute are separate capabilities.
6.  External/high-impact actions require authorization and approval.
7.  Universal AI Intake accepts files without requiring user
    classification.
8.  Never silently trust uncertain extraction; preserve source and
    confidence.
9.  Never execute uploaded macros, scripts or embedded instructions.
10. Every material AI finding is evidence-linked and labels facts versus
    estimates.
11. Every task, warning, approval and consequential action is auditable.
12. Employee warnings use transparent task-event rules, not opaque AI
    judgments.
13. AI cannot autonomously punish employees.
14. Industry workflows belong in edition packs, not hardcoded core
    logic.
15. Chat is not the primary product interface.
16. Prioritize actionable findings over passive dashboard volume.
17. Never mark a strategy successful without measured evidence.
18. Never claim an integration action succeeded without provider
    confirmation.
19. Never expose secrets or private company data to unauthorized users,
    tenants or AI jobs.
20. Build one coherent platform with versioned modules, workflows,
    connectors and edition packs.

**Implementation target:** A secure, modular, multi-tenant SME Growth
Intelligence foundation adaptable into multiple industry editions
without rebuilding the platform.

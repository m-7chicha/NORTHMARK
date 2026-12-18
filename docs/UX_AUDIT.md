# UX audit and redesign plan — three personas

⚠️ DEGRADED: single-context. The critique ran inline, not with two separate review agents, to keep token use low. The automated detector scan was not run. All findings come from walking the app in the browser (1280×800) in mock mode, logged in as each persona, on 2026-12-18.

## 1. Personas and goals

| | **Samir — Shop owner** | **Lina — E-commerce owner** | **Karim — SME director** |
|---|---|---|---|
| Business | Demo Corner Market: a neighbourhood grocery in Alger with 3 employees and mostly cash sales | Demo Nova Store: sells online through Meta and TikTok ads, delivers by courier, ~87% cash on delivery | Demo Atlas Services: HVAC and electrical services with 18 people, project contracts and monthly maintenance contracts |
| Tech comfort | Low. Uses the phone more than a computer. Writes in French or Darija | Medium. Uses ad managers every day but is not an analyst | Medium. Uses Excel, delegates to department heads |
| When he/she opens the app | Evening, after closing: "how did today go, what do I reorder" | Morning: "which orders are stuck, which courier owes me money, is my ad spend still profitable" | Weekly review: "do we have the cash, which project is slipping, which client renews" |
| Top 3 jobs | 1. Record today's sales and expenses in under a minute. 2. Know what to reorder. 3. Spot losses (price rises, missing stock, products that don't sell) | 1. Push orders from placed to delivered and collected. 2. Collect COD money from couriers. 3. Keep only the ads that make profit after delivery | 1. Avoid a cash gap. 2. Keep projects on margin and on time. 3. Keep key clients and reduce reliance on one person or supplier |
| Words they use | sales, stock, supplier, cash, credit | orders, courier, COD, returns, ads, ROAS | clients, projects, invoices, cash, team, contracts |
| Words that lose them | "intelligence", "strategies", "evidence", "modules", "contribution", "audit log" | "contribution after costs", "baseline" | "accountability notices", "pre-approved action types" |

**Success**, as judges would test it: a first-time owner signs in, understands the situation in 10 seconds, finds and does the main job in at most 2 clicks, and never has to wonder "where is this setting?"

## 2. Journey walk — findings

Severity goes from P0 (breaks the journey) to P3 (polish).

### Sign-in and first run
- **F1 P1:** The sign-in page doesn't say who each demo workspace is for. The three cards only give a name and a type. Fix: say each persona's job in one line.
- **F2 P0:** "Create a workspace" step 2 still offers the old business types ("Small or medium business / Shop or chain / Services or agency"). It doesn't offer Shop / E-commerce / SME, so the user's first choice doesn't match the product. Fix: use the three personas, each described in plain words.
- **F3 P2:** The marketing panel's copy is generic ("See beyond the numbers") and doesn't name the three kinds of business.

### Navigation (all personas)
- **F4 P0:** There are too many navigation items:
  - Shop has 19, E-commerce 22 and SME 25.
  - That breaks the working-memory rule (about 4 visible choices per decision, about 7 per group).
  - A shop owner sees "Performance & Evidence", "Growth Strategies", "Connected Platforms" and "Administration" next to "Sales".
- **F5 P0:** Settings are scattered across 6 places. Business Profile, Business Data, Connected Platforms, Notifications and Administration (8 tabs) are each separate nav entries, plus the user menu holds theme and language. For SME, Profile and Data are even at the top, under "Company". A non-technical user can't predict where a setting lives.
- **F6 P1:** The growth engine is split over 5 pages: Opportunities → Strategies → Approvals → Tasks → Performance. This is the product's core idea (discover → plan → act → measure), but as 5 sibling pages the path isn't visible. Fix: one "Grow" hub with steps.
- **F7 P1:** Labels carry jargon and get cut off:
  - "AI Marketing & Growth Assistant" is truncated in the sidebar.
  - "Marketing & Market Intelligence", "Business Intelligence", "Performance & Evidence" and "Finance & Profitability" use analyst words.
- **F8 P2:** Two money pages for e-commerce ("Finance & Profitability" vs "Expenses") and a "Business Intelligence" page for SME repeat the home page.

### Pages
- **F9 P1:** Market research examples are about another business entirely ("Competitors for specialty coffee shops in Lyon") for an Algerian grocery, online store and services firm. Fix: examples per persona.
- **F10 P1:** The SME home "Cash for the next 60 days" chart draws no bars. Percentage heights are inside an auto-height column. This is the SME persona's #1 question.
- **F11 P2:** E-commerce home: "Contribution after costs" means nothing to Lina. Say "Profit after all costs (estimate)".
- **F12 P2:** Admin shows technical tabs ("Audit log", "Background work", "Edition & modules") at the same level as "Company". They belong under an Advanced group.
- **F13 P2:** Business Data has 11 tabs in one row (files, records, history, quality + 7 record types).
- **F14 P3:** Empty states on the growth pages explain the system ("baseline captured before work began") rather than what to do next in the owner's words.

### What works (keep)
- The Shop home has its 4 main actions ("Record today's sales…") at the top. This is the best pattern in the app; extend it to the other personas.
- "What needs your attention" puts plain-sentence risks with a recommended action right on the home page.
- Estimates are labelled ("Estimate" badge), and placed vs delivered vs collected money are kept apart. This builds trust.

### Heuristic scores (before)

| # | Heuristic | Score | Main issue |
|---|---|---|---|
| 1 | System status | 3 | Badges and estimate labels are good |
| 2 | Match with the real world | 2 | Jargon (F7, F11) and wrong-persona examples (F9) |
| 3 | User control | 3 | Detail pages have back links |
| 4 | Consistency | 2 | Settings in 6 places (F5); the sign-up types don't match the editions (F2) |
| 5 | Error prevention | 3 | |
| 6 | Recognition over recall | 1 | 19–25 nav items; the growth path is invisible (F4, F6) |
| 7 | Flexibility | 3 | Search, quick actions |
| 8 | Minimalist design | 2 | Navigation noise; 11 data tabs |
| 9 | Error recovery | 3 | |
| 10 | Help | 2 | Empty states describe the system, not the next step |
| | **Total** | **24/40** | Acceptable, but navigation and information architecture hold it back |

## 3. Decision (revised 2026-12-18): keep every section, change how much each persona sees at once

The first attempt merged and hid sidebar sections (Settings hub, Grow hub, renamed labels). That was **reverted**: every persona keeps all of its original sections, names and routes.

The fix is a **detail level per persona**, applied *inside* each section:

| Persona | Detail level | What it means |
|---|---|---|
| Samir — Shop | **simple** | Essentials first: one headline figure, at most 3 things to do, short tables (4–5 columns). Everything else behind "More details" or "Choose columns" |
| Lina — E-commerce | **standard** | The key numbers stay visible, but long lists are cut to the top 4. Rarely used columns are hidden by default |
| Karim — SME | **full** | The complete view, as before |

- "Show advanced details" in the account menu always switches to the full view.
- When a person chooses columns themselves, that choice is remembered and wins over the default.
- Code: `useDensity()` in `web/src/pages/ops/kit.tsx`; `defaultHidden` prop on `DataTable`.

## 4. What changed per section

| Section | Shop (simple) | E-com (standard) | SME (full) |
|---|---|---|---|
| Home | Shows one card with sales and the change, money spent in one line, then "Do this first" (top 3) and "Order soon". Margin, expenses, purchases, the trend chart, best sellers and slow sellers sit under "More about your shop". The 4 quick-record buttons stay, with one primary | Same sections; "Needs attention" is limited to 4 | Unchanged |
| Products & Stock | 3 plain filter tiles ("Running low", "Not selling", "Earn too little") instead of 5. Columns: Product, In stock, Days left, Status | Supplier column hidden | Unchanged |
| Customers | Columns: Customer, Purchases, Total spent, Last purchase | "Average" column hidden | Unchanged |
| Suppliers | "Share" and "Products" columns hidden; the purchases "Reference" column hidden | Unchanged | Unchanged |
| Sales | "How it was recorded" column hidden | — | — |
| Risk Center | 3 counters (Open problems, Serious, Money at risk) and the attention list. All 11 counters, the categories, the trend and the scoring method sit under "More details". Register: 4 columns | Counters and categories visible; trend and scoring method folded away | Unchanged |
| Orders, Delivery | — | Channel, tracking number and shipped date hidden | Unchanged |
| Marketing, Profitability | — | Clicks, CPM, delivery share and complaints hidden | Unchanged |

Kept from the first attempt (bug fixes only, nothing removed):
- The business-name field no longer shows the person's name.
- The `bg-chart-*` colours are registered, so the bars on 6 pages are visible.
- The SME cash chart draws.
- A Settings tab no longer stays on an error screen after another tab fails.
- Mock data fills every Admin tab.
- Market and onboarding examples now fit each persona.

## 5. Next candidates (not done)

- Shop: Expenses & Finance (Summary tab: 3 sections) and the Sales "All sales" tab.
- Shop: shorter page descriptions (some run to 2 lines of method wording).
- E-commerce: on the Delivery and COD tabs, put a "what to do" line above the tables.
- SME: no density change needed. Review the CRM and Projects tabs for wording only.

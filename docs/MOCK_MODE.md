# Frontend mock mode

The web app runs entirely on synthetic data, with no server. This is on by default.

- **Turn it off** (go back to the real API): in the browser console, run `localStorage.mock = '0'`.
- **Pick a persona:** use the sign-in screen, or **Switch to…** in the user menu.
- **Where the code lives:**
  - `web/src/mock/personas.ts` holds the three companies and their data.
  - `web/src/mock/index.ts` turns an API path into mock data. `api()` in `web/src/api.ts` sends every request there while mock mode is on.
- **Writes** (forms, approvals) return success but change nothing. Reloading the page restores the data.
- **AI (Gemini, key in `web/.env.local`, called through `web/gemini-proxy.ts`: the dev server route in `web/vite.config.ts`, and `web/api/gemini.ts` on Vercel):** assistant, market research, idea discovery, and AI advice in the client window, Files & Imports insights and Connected Platforms recommendations (`/ai/advice/*` in `mock/settings.ts`, prompts in `mock/ai.ts`). Advice is cached per session; while the AI works, or when it is busy, the built-in suggestions show with a label saying so. The fast model `gemini-flash-lite-latest` is tried first.

## Personas

| Profile | Company | Owner | Modules |
|---|---|---|---|
| shop | Demo Corner Market | Samir B. | Sales, Stock, Customers, Suppliers, Expenses |
| ecommerce | Demo Nova Store | Lina K. | Orders, Stock, Customers, Suppliers, Delivery & COD, Profitability, Marketing |
| sme | Demo Atlas Services | Karim A. | CRM, Projects, Invoicing, Services, Suppliers, HR |

All three also get the shared pages: Risk Center, Assistant, Market, Opportunities, Strategies, Tasks, Data, Approvals, Integrations, Performance, Notifications, Profile and Admin.

## Page status

Each page below was opened in the browser for its persona on 2026-12-18. It rendered with content and with no console errors.

| Page | Shop | E-com | SME | Mock data |
|---|---|---|---|---|
| Home overview | ✅ | ✅ | ✅ | Shop overview by range; commerce funnel / COD / ads; company cash, objectives, projects |
| Sales | ✅ | — | — | 90 days of totals, 60 itemised sales |
| Products & Stock + detail | ✅ | ✅ | — | Low, slow, weak-margin and expiring stock, a stock-count difference, a supplier price change |
| Customers + detail | ✅ | ✅ | ✅ | People (shop, e-com) or business clients (SME) |
| Suppliers + detail | ✅ | ✅ | ✅ | Spend share, late deliveries, money owed |
| Expenses & Finance | ✅ | — | — | Money summary, cash book, upcoming payments |
| Orders + detail | — | ✅ | — | 160 orders across all statuses, COD, campaigns |
| Delivery & COD | — | ✅ | — | Provider and region failure rates, COD reconciliation, settlements |
| Profitability | — | ✅ | — | Waterfall, cost lines, product contribution |
| Marketing + campaign detail | — | ✅ | — | 5 campaigns (platform ROAS vs delivered ROAS), organic posts, plan, content |
| CRM | — | — | ✅ | Pipeline, leads, client concentration, renewals, contracts |
| Projects + detail | — | — | ✅ | 8 projects: margin erosion, a blocked supplier, late milestones |
| Invoicing | — | — | ✅ | Receivables aging, 60-day cash forecast with its lowest point |
| Services | — | — | ✅ | 6 service lines, demand trend, margin |
| HR & Team | — | — | ✅ | Departments, 18 people, critical processes, single-person skills |
| Risk Center + detail | ✅ | ✅ | ✅ | 9–10 risks per persona, matching the spec cases |
| Assistant | ✅ | ✅ | ✅ | Persona example questions and a canned answer |
| Files & Imports (Business Data) | ✅ | ✅ | ✅ | `mock/settings.ts`: 8–9 files per persona in every state, records, import history, data quality, "what we learned" insights. Uploads move through the reading stages on a timer |
| Connected Platforms | ✅ | ✅ | ✅ | 22-platform directory (Algerian ones included), persona recommendations with reasons, live connections (one expired for e-com, one error for SME). Connect / update / disconnect change state for the session |
| Performance, Profile, Admin tabs | ✅ | ✅ | ✅ | Strategy results, KPI history, full profile, locations, team members, AI facts, audit log, background work |
| Client window (CRM → Clients, Customers list) | ✅ | ✅ | ✅ | `mock/client-insight.ts`: relationship to the business per persona, health score, next step, and a similarity graph built from shared traits |
| Shared pages (Market, Notifications, Intelligence…) | ✅ | ✅ | ✅ | Minimal shapes. Lists that have no fixture show their empty state |

## Not mocked yet

- Detail endpoints have no history: no movements on customer detail, and no tasks on project detail.
- Opportunities, Strategies, Tasks and Approvals show empty states.
- Intelligence → Customers / Products have no fixture shapes. They may show empty states or fail.

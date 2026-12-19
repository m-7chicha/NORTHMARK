<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/northmark-logo-dark.svg">
    <img src="docs/assets/northmark-logo-light.svg" alt="Northmark — Grow with clarity and evidence." width="460">
  </picture>
</p>

<p align="center"><b>Growth intelligence for shops, online stores and SMEs.</b><br>
Every figure from your own records. Risks in red, attention in orange, growth in green. Nothing runs without your approval.</p>

---

## About

Northmark turns a business's own records (sales, stock, orders, invoices, ads, delivery, team) into a clear picture of how it is doing, what needs attention, and what to do next. Every finding shows its evidence, every estimate is labelled, and every action that changes something waits for the owner's approval.

One platform, three workspaces, each with its own modules and reports:

| Workspace | For | Main modules |
|---|---|---|
| **Physical Shop** | Corner shops, supermarkets, retail | Sales, products & stock, customers, suppliers & purchases, expenses & cash |
| **E-commerce** | Online stores, COD delivery | Orders, delivery & cash on delivery, profitability, marketing & campaigns |
| **General SME** | Service companies, multi-department firms | Clients & pipeline, projects, invoicing & cash forecast, services, HR |

Shared across all three: Risk Center, opportunities, growth strategies, market research, approvals, tasks, data & files, connections, and the assistant.

## Highlights

- **Read without reading** — signal strips, coloured edges and one primary action per page: the state of the business is visible before any text.
- **Owner reports** — one click from the top bar: the whole business (key points only) or any single module or tab, with decisions, key figures, what is going well, what to watch, and an audit trail. Print-ready.
- **Evidence first** — findings carry their sources, period and confidence; estimates and hypotheses are always marked.
- **Approval gate** — price changes, purchases, campaign changes and messages are prepared, reviewed and approved before they run.
- **Universal intake** — drop any business file (spreadsheets, PDFs, scans); it is read, classified and reviewed before anything is added.
- **Three languages** — English, French and Arabic, with full right-to-left layout.

## Design

Brand: deep navy `#0B192C`, growth teal `#0D9488`, signal sky `#38BDF8`, slate `#1E293B`, soft canvas `#F7F9FA`. Headings in Manrope, interface in Inter, tabular figures everywhere.

Components are built on [Astryx](https://github.com/meta/astryx) and themed to Northmark (`web/src/design-system/theme.ts`). Visual rules and patterns: [`web/DESIGN.md`](web/DESIGN.md). Live component catalogue at `/design`.

## Stack

| Concern | Choice |
|---|---|
| Web | React 19, Vite, React Router 7, Tailwind CSS 4, Astryx, TanStack Table, Recharts |
| API | Node 22, TypeScript, Fastify (modular monolith, `server/src/modules/*`) |
| Database | PostgreSQL 17, plain SQL migrations, row-level security per tenant |
| Jobs | Postgres queue with backoff, dead-letter and idempotency keys |
| AI | Provider abstraction, specialist registry, permission gate, evidence store |

## Run the web app (demo mode)

The web app runs on its own with realistic demo data for the three workspaces — no database needed.

```bash
npm install
```

```bash
npm run dev:web
```

Open http://localhost:5173 and pick a workspace. Demo mode is the default; `localStorage.mock = '0'` switches the app to the real API.

## Deploy the demo to Vercel

1. Import the repository in Vercel and set **Root Directory** to `web`. Everything else comes from `web/vercel.json`.
2. Add the environment variable `GEMINI_API_KEY` (optional: `GEMINI_MODEL`) so the AI assistant works. Without it, every page still works on demo data.
3. Deploy. The AI requests go through the serverless function `web/api/gemini.ts`, so the key never reaches the browser.

## Run the full platform

Prerequisite: podman (or docker) for PostgreSQL.

```bash
npm run db:up
```

```bash
cp -n .env.example .env && sed -i "s/^ENCRYPTION_KEY=$/ENCRYPTION_KEY=$(openssl rand -hex 32)/" .env
```

```bash
npm run migrate
```

```bash
npm run dev
```

Tests (create and migrate a fresh `sgi_test` database):

```bash
npm test
```

### Optional configuration

| Variable | Enables |
|---|---|
| `AI_PROVIDER=anthropic`, `ANTHROPIC_API_KEY` | AI narratives, file analysis, summaries. Without it, calculated analysis still runs. |
| `BRAVE_SEARCH_API_KEY` | Market research from public sources |
| `SHOPIFY_*`, `SQUARE_*`, `META_*` | Store, POS and ads connections |
| `SMTP_URL`, `MAIL_FROM` | Email delivery for verification and invitations |
| `CLAMAV_HOST`/`CLAMAV_PORT`, `TESSERACT_BIN`, `LIBREOFFICE_BIN` | Malware scanning, OCR, legacy office files |

## Project structure

```
web/src/app            shell, navigation, search, uploads, reports
web/src/design-system  tokens, Astryx theme, primitives, patterns, tables, charts
web/src/pages          one lazy-loaded file per screen
web/src/mock           demo data for the three workspaces
server/src             core, intake, ai, intelligence, growth, team, integrations
docs/                  product specification, brand and design documents
```

## Status

The interface, design system and owner reports are complete in demo mode. The backend is implemented and is being connected to live providers.

## License

Copyright © 2026 Northmark. All rights reserved. This is a private project; external contributions are not accepted.

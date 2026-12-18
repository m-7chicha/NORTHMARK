# SME Growth Intelligence Platform

Implementation of `sme_growth_intelligence_core_spec.md`: one multi-tenant core, with industry editions as configuration packs.

## Stack (and why)

| Concern | Choice |
|---|---|
| API | Node 22 + TypeScript + Fastify (modular monolith, `server/src/modules/*`) |
| Database | PostgreSQL 17 with plain SQL migrations (`server/src/db/migrations`) |
| Tenant isolation | Row-level security on every tenant table, bound to `app.tenant_id` per transaction; runtime role `sgi_app` has no BYPASSRLS. The API also checks membership. |
| Jobs | Postgres queue (`core/queue.ts`): SKIP LOCKED, backoff, dead-letter, idempotency keys; scheduler in `worker.ts` |
| AI | Provider abstraction (`ai/provider.ts`, Anthropic SDK + structured outputs), specialist registry, permission gate, evidence store (`ai/orchestrator.ts`) |
| Web | React 18 + Vite + React Router 7, EN/FR/AR with RTL |

## Run locally

Prerequisite: podman (or docker) for PostgreSQL.

```bash
npm install
```

```bash
npm run db:up
```

```bash
cp -n .env.example .env && sed -i "s/^ENCRYPTION_KEY=$/ENCRYPTION_KEY=$(openssl rand -hex 32)/" .env
```

```bash
npm run migrate
```

Start the API, worker, and web app together:

```bash
npm run dev
```

Or run these three in separate terminals:

```bash
npm run dev:api
```

```bash
npm run dev:worker
```

```bash
npm run dev:web
```

Open http://localhost:5173 and create a company workspace.

Optional: three demo companies (Retail, Services, Universal) fed through the real intake pipeline. Logins are written to `DEV_ACCOUNTS.local.md` (git-ignored):

```bash
npm run demo:seed
```

Backup with a verified restore drill (database dump + original files, restored into a scratch database and compared table by table):

```bash
npm run backup
```

Tests (they create and migrate a fresh `sgi_test` database):

```bash
npm test
```

## Optional configuration (features say so in the UI when missing)

| Variable | Enables |
|---|---|
| `AI_PROVIDER=anthropic`, `ANTHROPIC_API_KEY` | AI narratives, AI File Analyst for low-confidence files, AI accountability summaries, research summaries. Without it, deterministic calculated analysis still runs and nothing AI-written is shown. |
| `BRAVE_SEARCH_API_KEY` | Market research (public web sources with URL + access date) |
| `SHOPIFY_CLIENT_ID`, `SHOPIFY_CLIENT_SECRET`, `PUBLIC_API_URL` | Shopify OAuth connection, sync and webhooks |
| `SQUARE_CLIENT_ID`, `SQUARE_CLIENT_SECRET`, `SQUARE_WEBHOOK_SIGNATURE_KEY`, `SQUARE_ENV` | Square POS connection (orders, catalog, customers, locations → branches) |
| `META_APP_ID`, `META_APP_SECRET`, `META_GRAPH_VERSION` | Meta Ads connection (daily campaign spend → advertising expenses) |
| `SMTP_URL`, `MAIL_FROM` | Email delivery for verification and invitations (without it, links are logged in development and invitations show a one-time link to the inviter) |
| `CLAMAV_HOST`/`CLAMAV_PORT` | Malware scanning via clamd (otherwise built-in heuristics only) |
| `TESSERACT_BIN` | System OCR binary (optional: a bundled OCR engine for English/French/Arabic is used otherwise; scanned PDFs also need `pdftoppm`) |
| `LIBREOFFICE_BIN` | Conversion of legacy .doc/.xls/.ppt files |

## Architecture map

- `server/src/core`: context and permissions, registry (modules, editions, KPIs), audit hash chain, notifications, queue, onboarding
- `server/src/intake`: storage, format detection, security scan, parser registry, classifier, canonical mapping, pipeline, importer
- `server/src/ai`: provider, permission gate, orchestrator and specialists, File Analyst, research
- `server/src/intelligence/metrics.ts`: deterministic metrics with period, coverage and limitations
- `server/src/growth`: opportunity engine, strategies, approvals, execution
- `server/src/team`: task lifecycle and accountability rules
- `server/src/integrations`: connector contract, Shopify connector, connection and sync service
- `web/src/app`: session, preferences, navigation shell, global search, uploads, prepare-action dialog
- `web/src/design-system`: Intelligent Teal tokens, primitives, product patterns, data table, charts (guide: `web/src/design-system/README.md`; visual rules: `web/DESIGN.md`; live catalogue at `/design`)
- `web/src/pages`: one lazy-loaded file per screen
- `web/src/translations.ts` + `translations-app.ts`: French and Arabic strings (English is the key)

Code graph (graphify): `server/src/graphify-out/GRAPH_REPORT.md`; refresh with `graphify update server/src`.

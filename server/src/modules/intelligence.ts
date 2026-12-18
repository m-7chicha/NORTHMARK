import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { type Db, many, one } from '../db/pool.js';
import { notFound } from '../lib/errors.js';
import { audit } from '../core/audit.js';
import { hasPerm } from '../core/context.js';
import { idParam, paging, route } from '../core/http.js';
import { enqueue, registerJob } from '../core/queue.js';
import { CORE_KPIS, getEdition } from '../core/registry.js';
import * as M from '../intelligence/metrics.js';
import { createAiJob, runAiJob } from '../ai/orchestrator.js';

const periodQ = z.object({ from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() });
async function period(db: Db, q: { from?: string; to?: string }) {
  if (q.from && q.to) return { from: q.from, to: q.to };
  return M.defaultPeriod(db);
}
const empty = (what: string) => ({ empty: true, message: `No ${what} data yet. Drop files into Universal AI Intake or connect a platform.` });

export function intelligenceRoutes(app: FastifyInstance) {
  // Growth Overview: a few KPIs with period, freshness and source; actuals separated from estimates.
  route(app, 'GET', '/api/overview', { perm: 'overview:read' }, async ({ ctx, db }) => {
    const ed = getEdition(ctx.editionId);
    const p = await M.defaultPeriod(db);
    const fresh = await M.freshness(db);
    let kpis: unknown[] = [];
    if (p) {
      const vals = await M.kpiSnapshot(db, p); const prev = await M.kpiSnapshot(db, M.priorPeriod(p));
      kpis = ed.kpis.map((k) => { const d = CORE_KPIS.find((x) => x.key === k)!; return { key: k, name: ed.terminology[k] ?? d.name, unit: d.unit, direction: d.direction, value: vals[k]?.value ?? null, prior: prev[k]?.value ?? null, kind: 'actual', coverage: vals[k]?.coverage, source: 'Canonical business records' }; });
    }
    const canFin = hasPerm(ctx, 'finance:read');
    return {
      period: p, freshness: fresh, currency: ctx.currency, terminology: ed.terminology,
      kpis: canFin ? kpis : (kpis as any[]).filter((k) => !['revenue', 'gross_margin_pct', 'expenses'].includes(k.key)),
      opportunities: hasPerm(ctx, 'opportunities:read') ? await many(db, `SELECT id, title, category, score, impact_low, impact_high, impact_currency, confidence, status FROM opportunities WHERE status IN ('new','under_review','accepted') ORDER BY score DESC LIMIT 5`) : [],
      strategies: hasPerm(ctx, 'strategies:read') ? await many(db, `SELECT s.id, s.title, s.status, s.end_date, (SELECT count(*) FILTER (WHERE status = 'done')::int FROM strategy_actions a WHERE a.strategy_id = s.id) AS done, (SELECT count(*)::int FROM strategy_actions a WHERE a.strategy_id = s.id) AS total FROM strategies s WHERE s.status IN ('approved','in_progress','awaiting_approval') ORDER BY s.updated_at DESC LIMIT 5`) : [],
      team: hasPerm(ctx, 'tasks:read') ? await one(db, `SELECT count(*) FILTER (WHERE status NOT IN ('completed','cancelled','missed'))::int AS open, count(*) FILTER (WHERE status = 'overdue')::int AS overdue, count(*) FILTER (WHERE status = 'blocked')::int AS blocked, count(*) FILTER (WHERE completed_at > now() - interval '7 days')::int AS completed_7d FROM tasks`) : null,
      warnings: hasPerm(ctx, 'tasks:manage') ? await many(db, `SELECT w.id, w.level, w.missed_count, e.full_name FROM accountability_warnings w JOIN employees e ON e.id = w.employee_id WHERE w.status <> 'resolved' ORDER BY (w.level = 'red') DESC, w.created_at DESC LIMIT 5`) : [],
      findings: await many(db, `SELECT id, module_id, title, severity, evidence_class, created_at FROM ai_findings WHERE status = 'active' AND module_id = ANY($1) ORDER BY created_at DESC LIMIT 8`, [[...ctx.enabledModules].filter((m) => hasPerm(ctx, `${m}:read`))]),
      intake: await many(db, `SELECT status, count(*)::int n FROM uploaded_files WHERE deleted_at IS NULL GROUP BY 1`),
      checklist: ed.onboardingChecklist,
    };
  });

  route(app, 'GET', '/api/intelligence/finance', { perm: 'finance:read', query: periodQ.extend({ branchId: z.string().uuid().optional() }) }, async ({ db, query }) => {
    const p = await period(db, query);
    if (!p) return empty('sales');
    const [revenue, costs] = await Promise.all([M.revenueSummary(db, p, query.branchId ?? null), M.costSummary(db, p)]);
    return { revenue, costs, branchId: query.branchId ?? null, evidenceClass: 'calculated' };
  });
  route(app, 'GET', '/api/intelligence/customers', { perm: 'customers:read', query: periodQ }, async ({ db, query }) => {
    const p = await period(db, query);
    if (!p) return empty('customer');
    return { ...(await M.customerMetrics(db, p)), evidenceClass: 'calculated' };
  });
  route(app, 'GET', '/api/intelligence/products', { perm: 'products:read', query: periodQ }, async ({ db, query }) => {
    const p = await period(db, query);
    if (!p) return empty('product sales');
    return { ...(await M.productMetrics(db, p)), evidenceClass: 'calculated' };
  });
  route(app, 'GET', '/api/intelligence/kpis', { perm: 'performance:read' }, async ({ db }) => ({
    definitions: CORE_KPIS, observations: await many(db, `SELECT kpi_key, kpi_version, period_start, period_end, value, is_estimate, coverage, computed_at FROM kpi_observations ORDER BY period_start DESC, kpi_key LIMIT 500`),
  }));

  route(app, 'GET', '/api/findings', { perm: null, query: paging.extend({ module: z.string().max(30).optional() }) }, async ({ ctx, db, query }) => {
    const mods = [...ctx.enabledModules].filter((m) => hasPerm(ctx, `${m}:read`));
    return many(db, `SELECT f.*, (SELECT json_agg(e.* ORDER BY e.created_at) FROM evidence_refs e WHERE e.owner_type = 'finding' AND e.owner_id = f.id) AS evidence
      FROM ai_findings f WHERE f.status = 'active' AND f.module_id = ANY($3) AND ($4::text IS NULL OR f.module_id = $4) ORDER BY f.created_at DESC LIMIT $1 OFFSET $2`, [query.limit, query.offset, mods, query.module ?? null]);
  });
  route(app, 'POST', '/api/findings/:id/dismiss', { perm: null }, async ({ ctx, db, params }) => {
    const f = await one(db, `SELECT * FROM ai_findings WHERE id = $1`, [idParam(params)]);
    if (!f || !hasPerm(ctx, `${f.module_id}:read`)) throw notFound('Finding');
    await db.query(`UPDATE ai_findings SET status = 'dismissed' WHERE id = $1`, [f.id]);
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'finding.dismissed', targetType: 'finding', targetId: f.id, requestId: ctx.requestId });
    return { dismissed: true };
  });
}

/** KPI refresh after imports/syncs, then system-triggered AI analysis (runs under the owner's AI grants only). */
export function registerIntelligenceJobs() {
  registerJob('intelligence.refresh', async (db, p, job) => {
    const per = await M.defaultPeriod(db);
    if (!per) return;
    await M.storeKpis(db, per);
    await M.storeKpis(db, M.priorPeriod(per));
    for (const taskType of ['assess_data_quality', 'analyze_finance', 'analyze_customers', 'analyze_products', 'discover_opportunities']) {
      const j = await createAiJob(db, null, job.tenantId!, { taskType, trigger: 'system', purpose: `Refresh after ${p.reason}` }).catch(() => null);
      if (j) await enqueue(db, 'ai.run', { aiJobId: j.id }, { tenantId: job.tenantId, idempotencyKey: `ai:${j.id}` });
    }
  });
  registerJob('ai.run', async (db, p) => { await runAiJob(db, p.aiJobId); });
  registerJob('ai.run:dead', async (db, p) => {
    await db.query(`UPDATE ai_jobs SET status = 'failed', error = $2, finished_at = now() WHERE id = $1 AND status IN ('queued','running')`, [p.aiJobId, String(p.error).slice(0, 500)]);
  });
}

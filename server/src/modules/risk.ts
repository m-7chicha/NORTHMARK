import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { many, one } from '../db/pool.js';
import { badRequest, notFound } from '../lib/errors.js';
import { getEdition } from '../core/registry.js';
import { idParam, route } from '../core/http.js';
import { createTask } from '../team/tasks.js';
import { evaluateRisks, riskReport } from '../risk/engine.js';
import { act } from './stock-sales.js';

const STATUSES = ['new', 'under_review', 'action_required', 'monitoring', 'resolved', 'dismissed'] as const;

export function riskRoutes(app: FastifyInstance) {
  route(app, 'GET', '/api/risks/dashboard', { perm: 'risk:read' }, async ({ ctx, db }) => {
    const ed = getEdition(ctx.editionId);
    const [counts, byCategory, trend, attention, lastRun, history] = await Promise.all([
      one(db, `SELECT count(*) FILTER (WHERE status NOT IN ('resolved','dismissed'))::int AS active,
          count(*) FILTER (WHERE status NOT IN ('resolved','dismissed') AND severity = 'critical')::int AS critical,
          count(*) FILTER (WHERE status NOT IN ('resolved','dismissed') AND severity = 'high')::int AS high,
          count(*) FILTER (WHERE status NOT IN ('resolved','dismissed') AND severity = 'moderate')::int AS moderate,
          count(*) FILTER (WHERE status NOT IN ('resolved','dismissed') AND severity = 'low')::int AS low,
          count(*) FILTER (WHERE status NOT IN ('resolved','dismissed') AND severity = 'review')::int AS review,
          count(*) FILTER (WHERE status = 'new')::int AS new,
          count(*) FILTER (WHERE status = 'action_required')::int AS awaiting_action,
          count(*) FILTER (WHERE status NOT IN ('resolved','dismissed') AND trend = 'increasing')::int AS increasing,
          count(*) FILTER (WHERE status NOT IN ('resolved','dismissed') AND trend = 'decreasing')::int AS decreasing,
          count(*) FILTER (WHERE status = 'resolved' AND resolved_at >= now() - interval '30 days')::int AS resolved_30d,
          coalesce(sum(exposure_amount) FILTER (WHERE status NOT IN ('resolved','dismissed')),0)::float AS exposure FROM risks`),
      many(db, `SELECT category, count(*)::int AS n, max(score)::int AS max_score FROM risks WHERE status NOT IN ('resolved','dismissed') GROUP BY 1`),
      many(db, `SELECT d::date AS day, (SELECT count(*)::int FROM risks r WHERE r.detected_at::date <= d AND (r.resolved_at IS NULL OR r.resolved_at::date > d) AND r.status <> 'dismissed') AS open
        FROM generate_series(current_date - 29, current_date, interval '1 day') d`),
      many(db, `SELECT id, title, category, severity, score, status, trend, recommended_action, detected_at FROM risks WHERE status NOT IN ('resolved','dismissed') AND severity IN ('critical','high','review') ORDER BY score DESC NULLS FIRST LIMIT 8`),
      one(db, `SELECT settings->'riskLastRun' AS r FROM tenants`),
      many(db, `SELECT e.type, e.created_at, e.note, r.title, r.id AS risk_id FROM risk_events e JOIN risks r ON r.id = e.risk_id ORDER BY e.id DESC LIMIT 15`),
    ]);
    const cats = ed.riskCategories.map((c) => ({ ...c, ...(byCategory.find((b) => b.category === c.key) ?? { n: 0, max_score: null }) }));
    return { counts, categories: cats, trend, attention, lastRun: lastRun?.r ?? null, recent: history, methodology: {
      formula: 'Risk score = likelihood (1–5) × impact (1–5)', thresholds: ctx.settings.risk.thresholds,
      bands: [{ band: 'Low', range: `1–${ctx.settings.risk.thresholds.moderate - 1}`, response: 'Monitor periodically' }, { band: 'Moderate', range: `${ctx.settings.risk.thresholds.moderate}–${ctx.settings.risk.thresholds.high - 1}`, response: 'Review and consider preventive action' },
        { band: 'High', range: `${ctx.settings.risk.thresholds.high}–${ctx.settings.risk.thresholds.critical - 1}`, response: 'Investigate and act' }, { band: 'Critical', range: `${ctx.settings.risk.thresholds.critical}–25`, response: 'Immediate review' }],
      note: 'When evidence is not enough to score, the risk is shown as "Review required" without a score.' } };
  });

  route(app, 'GET', '/api/risks', { perm: 'risk:read', query: z.object({ status: z.string().optional(), category: z.string().optional(), all: z.coerce.boolean().optional() }) }, async ({ db, query }) =>
    many(db, `SELECT r.id, r.title, r.category, r.severity, r.likelihood, r.impact, r.score, r.confidence, r.evidence_class, r.status, r.trend, r.detected_at, r.last_evaluated_at, r.exposure_amount::float AS exposure, r.module_id, r.recommended_action, u.full_name AS owner
      FROM risks r LEFT JOIN users u ON u.id = r.owner_user_id
     WHERE ($1::text IS NULL OR r.status = $1) AND ($2::text IS NULL OR r.category = $2) AND (coalesce($3, false) OR $1::text IS NOT NULL OR r.status NOT IN ('resolved','dismissed'))
     ORDER BY (r.status IN ('resolved','dismissed')), r.score DESC NULLS FIRST, r.detected_at DESC LIMIT 500`, [query.status ?? null, query.category ?? null, query.all ?? null]));

  route(app, 'GET', '/api/risks/:id', { perm: 'risk:read' }, async ({ db, params }) => {
    const id = idParam(params);
    const r = await one(db, `SELECT r.*, r.exposure_amount::float AS exposure, u.full_name AS owner, t.title AS task_title, t.status AS task_status FROM risks r LEFT JOIN users u ON u.id = r.owner_user_id LEFT JOIN tasks t ON t.id = r.task_id WHERE r.id = $1`, [id]);
    if (!r) throw notFound('Risk');
    const [evidence, events] = await Promise.all([
      many(db, `SELECT * FROM evidence_refs WHERE owner_type = 'risk' AND owner_id = $1 ORDER BY created_at`, [id]),
      many(db, `SELECT e.*, u.full_name AS by_name FROM risk_events e LEFT JOIN users u ON u.id = e.actor_user_id WHERE e.risk_id = $1 ORDER BY e.id DESC`, [id]),
    ]);
    return { risk: r, evidence, events };
  });

  route(app, 'POST', '/api/risks/:id/status', { perm: 'risk:write', body: z.object({ status: z.enum(STATUSES), note: z.string().max(1000).nullish() }) }, async ({ ctx, db, body: b, params }) => {
    const id = idParam(params);
    const r = await one(db, `SELECT * FROM risks WHERE id = $1 FOR UPDATE`, [id]);
    if (!r) throw notFound('Risk');
    if (['dismissed', 'resolved'].includes(b.status) && !b.note) throw badRequest('Say why (kept in the risk history)');
    await db.query(`UPDATE risks SET status = $2, resolved_at = CASE WHEN $2 IN ('resolved','dismissed') THEN now() ELSE NULL END WHERE id = $1`, [id, b.status]);
    await db.query(`INSERT INTO risk_events (tenant_id, risk_id, type, from_status, to_status, note, actor_type, actor_user_id) VALUES (app_tenant(), $1, 'status_changed', $2, $3, $4, 'user', $5)`, [id, r.status, b.status, b.note ?? null, ctx.userId]);
    await act(db, ctx, 'risk.status_changed', 'risk', id, { from: r.status, to: b.status, note: b.note }, 'risk:write');
    return { ok: true };
  });

  route(app, 'POST', '/api/risks/:id/owner', { perm: 'risk:write', body: z.object({ userId: z.string().uuid().nullable() }) }, async ({ ctx, db, body: b, params }) => {
    const id = idParam(params);
    if (b.userId && !(await one(db, `SELECT 1 FROM memberships WHERE user_id = $1 AND status = 'active'`, [b.userId]))) throw badRequest('This person is not an active member');
    const r = await one(db, `UPDATE risks SET owner_user_id = $2 WHERE id = $1 RETURNING id`, [id, b.userId]);
    if (!r) throw notFound('Risk');
    await db.query(`INSERT INTO risk_events (tenant_id, risk_id, type, note, actor_type, actor_user_id) VALUES (app_tenant(), $1, 'assigned', $2, 'user', $3)`, [id, b.userId ? 'Owner assigned' : 'Owner removed', ctx.userId]);
    await act(db, ctx, 'risk.owner', 'risk', id, b, 'risk:write');
    return { ok: true };
  });

  route(app, 'POST', '/api/risks/:id/notes', { perm: 'risk:write', body: z.object({ kind: z.enum(['note', 'action']), text: z.string().min(2).max(2000) }) }, async ({ ctx, db, body: b, params }) => {
    const id = idParam(params);
    const r = await one(db, `SELECT id, status FROM risks WHERE id = $1`, [id]);
    if (!r) throw notFound('Risk');
    await db.query(`INSERT INTO risk_events (tenant_id, risk_id, type, note, actor_type, actor_user_id) VALUES (app_tenant(), $1, $2, $3, 'user', $4)`, [id, b.kind, b.text, ctx.userId]);
    if (b.kind === 'action' && ['new', 'under_review', 'action_required'].includes(r.status)) {
      await db.query(`UPDATE risks SET status = 'monitoring' WHERE id = $1`, [id]);
      await db.query(`INSERT INTO risk_events (tenant_id, risk_id, type, from_status, to_status, note, actor_type, actor_user_id) VALUES (app_tenant(), $1, 'status_changed', $2, 'monitoring', 'Action recorded; the risk is now monitored', 'user', $3)`, [id, r.status, ctx.userId]);
    }
    await act(db, ctx, `risk.${b.kind}`, 'risk', id, b, 'risk:write');
    return { ok: true };
  });

  route(app, 'POST', '/api/risks/:id/task', { perm: ['risk:write', 'tasks:write'], body: z.object({ title: z.string().min(2).max(200), assigneeEmployeeId: z.string().uuid().nullish(), dueAt: z.string().datetime({ offset: true }).nullish(), priority: z.enum(['low', 'medium', 'high', 'critical']).default('high') }) },
    async ({ ctx, db, body: b, params }) => {
      const id = idParam(params);
      const r = await one(db, `SELECT * FROM risks WHERE id = $1`, [id]);
      if (!r) throw notFound('Risk');
      const t = await createTask(db, { title: b.title, description: `${r.title}\n\n${r.description}`, expectedOutcome: r.recommended_action, priority: b.priority, assigneeEmployeeId: b.assigneeEmployeeId ?? null, dueAt: b.dueAt ?? null, relatedType: 'risk', relatedId: id }, { userId: ctx.userId, aiJobId: null });
      await db.query(`UPDATE risks SET task_id = $2, status = CASE WHEN status IN ('new','under_review') THEN 'action_required' ELSE status END WHERE id = $1`, [id, t.id]);
      await db.query(`INSERT INTO risk_events (tenant_id, risk_id, type, note, actor_type, actor_user_id) VALUES (app_tenant(), $1, 'action', $2, 'user', $3)`, [id, `Follow-up task created: ${b.title}`, ctx.userId]);
      return t;
    });

  route(app, 'POST', '/api/risks/evaluate', { perm: 'risk:write' }, async ({ ctx, db }) => {
    const r = await evaluateRisks(db, ctx.userId);
    await act(db, ctx, 'risk.evaluated', 'tenant', ctx.tenantId, r.stats, 'risk:write');
    return r;
  });

  route(app, 'GET', '/api/risks-report', { perm: 'risk:read', query: z.object({ days: z.coerce.number().int().min(1).max(365).default(30) }) }, async ({ db, query }) => riskReport(db, query.days));

  route(app, 'PUT', '/api/risks-settings', { perm: 'risk:manage', body: z.object({
    thresholds: z.object({ moderate: z.number().int().min(2).max(24), high: z.number().int().min(3).max(24), critical: z.number().int().min(4).max(25) }).refine((t) => t.moderate < t.high && t.high < t.critical, 'Thresholds must increase'),
    notifyFrom: z.enum(['moderate', 'high', 'critical']), emailFrom: z.enum(['high', 'critical', 'never']), weeklySummary: z.boolean(),
    shop: z.object({ minStockDaysCover: z.number().int().min(1).max(60), slowMoverDays: z.number().int().min(7).max(365), expiryWarningDays: z.number().int().min(1).max(90) }).optional() }) },
    async ({ ctx, db, body: b }) => {
      const risk = { ...ctx.settings.risk, ...b, shop: { ...ctx.settings.risk.shop, ...(b.shop ?? {}) } };
      await db.query(`UPDATE tenants SET settings = jsonb_set(settings, '{risk}', $1::jsonb)`, [JSON.stringify(risk)]);
      await act(db, ctx, 'risk.settings_updated', 'tenant', ctx.tenantId, risk, 'risk:manage', ctx.settings.risk);
      return risk;
    });
}

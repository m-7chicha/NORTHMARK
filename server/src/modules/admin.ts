import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { many, one } from '../db/pool.js';
import { badRequest, forbidden, notFound } from '../lib/errors.js';
import { audit, verifyAuditChain } from '../core/audit.js';
import { idParam, paging, route } from '../core/http.js';
import { EDITIONS, getEdition, MODULES } from '../core/registry.js';

const settingsSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  currency: z.string().regex(/^[A-Z]{3}$/).optional(),
  timezone: z.string().max(64).optional(),
  locale: z.enum(['en', 'fr', 'ar']).optional(),
  accountability: z.object({
    periodDays: z.number().int().min(7).max(365), orangeAt: z.number().int().min(1).max(100),
    redAt: z.number().int().min(2).max(100), graceHours: z.number().int().min(0).max(24 * 14),
  }).refine((a) => a.redAt > a.orangeAt, 'Red threshold must be greater than orange threshold').optional(),
  approvals: z.object({
    internalWriteRequiresApproval: z.boolean(),
    preApprovals: z.array(z.object({ kind: z.string().max(60), maxRisk: z.number().int().min(0).max(4) })).max(20),
  }).optional(),
  retention: z.object({ deletedFileRetentionDays: z.number().int().min(1).max(3650) }).optional(),
});

export function adminRoutes(app: FastifyInstance) {
  // The signed-in user's effective context for the UI (the server still enforces every check).
  route(app, 'GET', '/api/me/context', { perm: null }, async ({ ctx }) => {
    const ed = getEdition(ctx.editionId);
    return { permissions: ctx.permissions, role: ctx.roleKey, employeeId: ctx.employeeId, modules: Object.fromEntries(MODULES.map((m) => [m.id, ctx.enabledModules.has(m.id)])),
      currency: ctx.currency, edition: { id: ed.id, name: ed.name, profile: ed.profile }, terminology: ed.terminology,
      workspace: { profile: ed.profile, nav: ed.nav, home: ed.home, kpis: ed.kpis, riskCategories: ed.riskCategories, specialists: ed.specialists,
        intakeGuidance: ed.intakeGuidance, assistantExamples: ed.assistantExamples, onboardingChecklist: ed.onboardingChecklist } };
  });

  route(app, 'GET', '/api/admin/settings', { perm: 'admin:read' }, async ({ ctx, db }) => {
    const t = await one(db, `SELECT id, name, slug, edition_id, edition_version, business_models, currency, timezone, locale, status, settings, created_at FROM tenants`);
    return { ...t, settings: ctx.settings };
  });
  route(app, 'PATCH', '/api/admin/settings', { perm: 'admin:manage', body: settingsSchema }, async ({ ctx, db, body }) => {
    const before = await one(db, `SELECT name, currency, timezone, locale, settings FROM tenants`);
    const settings = { ...ctx.settings, ...(body.accountability && { accountability: body.accountability }), ...(body.approvals && { approvals: body.approvals }), ...(body.retention && { retention: body.retention }) };
    const after = await one(db, `UPDATE tenants SET name = coalesce($1,name), currency = coalesce($2,currency), timezone = coalesce($3,timezone), locale = coalesce($4,locale), settings = $5 RETURNING name, currency, timezone, locale, settings`,
      [body.name, body.currency, body.timezone, body.locale, JSON.stringify(settings)]);
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'settings.updated', targetType: 'tenant', targetId: ctx.tenantId, before, after, permission: 'admin:manage', requestId: ctx.requestId });
    return after;
  });

  // ---------- modules & editions ----------
  route(app, 'GET', '/api/admin/modules', { perm: null }, async ({ ctx, db }) => {
    const rows = await many(db, `SELECT module_id, enabled FROM tenant_modules`);
    const ed = getEdition(ctx.editionId);
    return {
      edition: { id: ed.id, version: ed.version, name: ed.name, terminology: ed.terminology, kpis: ed.kpis, onboardingChecklist: ed.onboardingChecklist },
      editions: EDITIONS.filter((e) => e.selectable || e.id === ed.id).map((e) => ({ id: e.id, name: e.name, version: e.version, industry: e.industry, profile: e.profile, description: e.description })),
      modules: MODULES.map((m) => ({ ...m, enabled: ctx.enabledModules.has(m.id), stored: rows.find((r) => r.module_id === m.id)?.enabled ?? false,
        entitled: ctx.entitlements.modules === '*' || ctx.entitlements.modules.includes(m.id) })),
    };
  });
  route(app, 'PATCH', '/api/admin/modules/:moduleId', { perm: 'admin:manage', body: z.object({ enabled: z.boolean() }) }, async ({ ctx, db, body, params }) => {
    const m = MODULES.find((x) => x.id === params.moduleId);
    if (!m) throw notFound('Module');
    if (m.core && !body.enabled) throw badRequest('Core modules cannot be disabled');
    if (body.enabled) {
      if (ctx.entitlements.modules !== '*' && !ctx.entitlements.modules.includes(m.id)) throw forbidden('Module not included in your subscription');
      const missing = m.dependsOn.filter((d) => !ctx.enabledModules.has(d));
      if (missing.length) throw badRequest(`Enable required modules first: ${missing.join(', ')}`);
    } else {
      const dependants = MODULES.filter((x) => x.dependsOn.includes(m.id) && ctx.enabledModules.has(x.id));
      if (dependants.length) throw badRequest(`Disable dependent modules first: ${dependants.map((d) => d.id).join(', ')}`);
    }
    await db.query(`UPDATE tenant_modules SET enabled = $2, updated_at = now() WHERE module_id = $1`, [m.id, body.enabled]);
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: body.enabled ? 'module.enabled' : 'module.disabled', targetType: 'module', targetId: m.id, permission: 'admin:manage', requestId: ctx.requestId });
    return { moduleId: m.id, enabled: body.enabled };
  });
  // Changing edition swaps configuration only; company data is untouched.
  route(app, 'POST', '/api/admin/edition', { perm: 'admin:manage', body: z.object({ editionId: z.string() }) }, async ({ ctx, db, body }) => {
    const ed = EDITIONS.find((e) => e.id === body.editionId);
    if (!ed) throw notFound('Edition');
    const before = await one(db, `SELECT edition_id, edition_version FROM tenants`);
    await db.query(`UPDATE tenants SET edition_id = $1, edition_version = $2`, [ed.id, ed.version]);
    // Profile modules are switched on; nothing else is switched off, so no capability disappears silently.
    for (const mid of ed.modules) await db.query(`INSERT INTO tenant_modules (tenant_id, module_id, enabled) VALUES (app_tenant(), $1, true)
      ON CONFLICT (tenant_id, module_id) DO UPDATE SET enabled = true, updated_at = now()`, [mid]);
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'edition.changed', targetType: 'tenant', targetId: ctx.tenantId, before, after: { edition_id: ed.id, edition_version: ed.version }, permission: 'admin:manage', requestId: ctx.requestId });
    return { editionId: ed.id, version: ed.version };
  });

  // ---------- subscription & usage ----------
  route(app, 'GET', '/api/admin/subscription', { perm: 'admin:read' }, async ({ ctx, db }) => {
    const sub = await one(db, `SELECT s.*, p.name AS plan_name, p.price_monthly, p.price_annual, p.currency AS plan_currency FROM subscriptions s JOIN plans p ON p.id = s.plan_id WHERE s.status <> 'cancelled'`);
    const plans = await many(db, `SELECT * FROM plans ORDER BY price_monthly`);
    const payments = await many(db, `SELECT * FROM subscription_payments ORDER BY paid_at DESC LIMIT 50`);
    const usage = {
      branches: (await one(db, `SELECT count(*)::int n FROM branches WHERE active`)).n,
      storageBytes: (await one(db, `SELECT coalesce(sum(size_bytes),0)::bigint n FROM uploaded_files WHERE deleted_at IS NULL`)).n,
      aiJobsThisMonth: (await one(db, `SELECT count(*)::int n FROM ai_jobs WHERE created_at >= date_trunc('month', now())`)).n,
      integrations: (await one(db, `SELECT count(*)::int n FROM integration_connections WHERE status <> 'revoked'`)).n,
      users: (await one(db, `SELECT count(*)::int n FROM memberships WHERE status <> 'suspended' AND tenant_id = app_tenant()`)).n,
      aiTokensThisMonth: (await one(db, `SELECT coalesce(sum(quantity),0)::bigint n FROM usage_records WHERE metric = 'ai_tokens' AND occurred_at >= date_trunc('month', now())`)).n,
    };
    return { subscription: sub, entitlements: ctx.entitlements, plans, payments, usage };
  });
  // Manual activation / payment recording (before online payments exist). Billing permission is owner-only by default.
  route(app, 'POST', '/api/admin/subscription/payments', { perm: 'admin:billing', body: z.object({
    planId: z.string(), billingCycle: z.enum(['monthly', 'annual']), amount: z.number().nonnegative(), currency: z.string().regex(/^[A-Z]{3}$/),
    method: z.string().min(2).max(40), reference: z.string().max(120).optional(), paidAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  }) }, async ({ ctx, db, body, reply }) => {
    const plan = await one(db, `SELECT * FROM plans WHERE id = $1`, [body.planId]);
    if (!plan) throw notFound('Plan');
    const before = await one(db, `SELECT * FROM subscriptions WHERE status <> 'cancelled' FOR UPDATE`);
    const months = body.billingCycle === 'annual' ? 12 : 1;
    let sub;
    if (before && before.plan_id === plan.id && before.status === 'active') {
      sub = await one(db, `UPDATE subscriptions SET billing_cycle = $2, period_end = greatest(period_end, current_date) + make_interval(months => $3) WHERE id = $1 RETURNING *`, [before.id, body.billingCycle, months]);
    } else {
      if (before) await db.query(`UPDATE subscriptions SET status = 'cancelled' WHERE id = $1`, [before.id]);
      sub = await one(db, `INSERT INTO subscriptions (tenant_id, plan_id, status, billing_cycle, period_start, period_end) VALUES ($1,$2,'active',$3,$4::date,$4::date + make_interval(months => $5)) RETURNING *`,
        [ctx.tenantId, plan.id, body.billingCycle, body.paidAt, months]);
    }
    const pay = await one(db, `INSERT INTO subscription_payments (tenant_id, subscription_id, amount, currency, method, reference, paid_at, recorded_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [ctx.tenantId, sub.id, body.amount, body.currency, body.method, body.reference ?? null, body.paidAt, ctx.userId]);
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'subscription.payment_recorded', targetType: 'subscription', targetId: sub.id, before, after: { subscription: sub, payment: pay }, permission: 'admin:billing', requestId: ctx.requestId });
    reply.code(201); return { subscription: sub, payment: pay };
  });

  // ---------- audit ----------
  route(app, 'GET', '/api/admin/audit', { perm: 'admin:audit', query: paging.extend({ action: z.string().max(80).optional(), actorType: z.string().max(20).optional(), targetType: z.string().max(60).optional(), targetId: z.string().max(80).optional() }) }, async ({ db, query }) =>
    many(db, `SELECT a.id, a.actor_type, a.actor_user_id, u.full_name AS actor_name, a.ai_job_id, a.action, a.target_type, a.target_id, a.permission, a.approval_id, a.outcome, a.created_at, a.before, a.after
                FROM audit_events a LEFT JOIN users u ON u.id = a.actor_user_id
               WHERE ($3::text IS NULL OR a.action LIKE $3 || '%') AND ($4::text IS NULL OR a.actor_type = $4)
                 AND ($5::text IS NULL OR a.target_type = $5) AND ($6::text IS NULL OR a.target_id = $6)
               ORDER BY a.id DESC LIMIT $1 OFFSET $2`, [query.limit, query.offset, query.action ?? null, query.actorType ?? null, query.targetType ?? null, query.targetId ?? null]));
  route(app, 'GET', '/api/admin/audit/verify', { perm: 'admin:audit' }, async ({ ctx, db }) => verifyAuditChain(db, ctx.tenantId));

  // ---------- jobs & health (observability for this tenant) ----------
  route(app, 'GET', '/api/admin/jobs', { perm: 'admin:read', query: paging }, async ({ db, query }) => ({
    counts: await many(db, `SELECT type, status, count(*)::int AS n FROM jobs WHERE tenant_id = app_tenant() GROUP BY 1,2 ORDER BY 1,2`),
    recent: await many(db, `SELECT id, type, status, attempts, max_attempts, last_error, run_at, created_at, finished_at FROM jobs WHERE tenant_id = app_tenant() ORDER BY created_at DESC LIMIT $1 OFFSET $2`, [query.limit, query.offset]),
  }));
  route(app, 'POST', '/api/admin/jobs/:id/retry', { perm: 'admin:manage' }, async ({ ctx, db, params }) => {
    const r = await db.query(`UPDATE jobs SET status = 'queued', attempts = 0, run_at = now(), last_error = NULL WHERE id = $1 AND tenant_id = app_tenant() AND status IN ('dead','failed')`, [idParam(params)]);
    if (!r.rowCount) throw notFound('Failed job');
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'job.retried', targetType: 'job', targetId: params.id, requestId: ctx.requestId });
    return { requeued: true };
  });
}

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { many, one, tx } from '../db/pool.js';
import { AppError } from '../lib/errors.js';
import { audit } from '../core/audit.js';
import { hasPerm } from '../core/context.js';
import { parse, route } from '../core/http.js';

const prefsSchema = z.object({
  theme: z.enum(['light', 'dark', 'system']).optional(),
  locale: z.enum(['en', 'fr', 'ar']).optional(),
  detail: z.enum(['simple', 'advanced']).optional(),
  sidebarCollapsed: z.boolean().optional(),
});

export function workspaceRoutes(app: FastifyInstance) {
  // Preferences belong to the user (not to a company), so they live on the users row.
  app.put('/api/me/preferences', async (req) => {
    const s = req.session;
    if (!s) throw new AppError(401, 'unauthenticated', 'Sign in required');
    const b = parse(prefsSchema, req.body);
    const r = await tx({}, (db) => one(db, `UPDATE users SET preferences = preferences || $2, locale = coalesce($3, locale) WHERE id = $1 RETURNING preferences`, [s.userId, JSON.stringify(b), b.locale ?? null]));
    return r.preferences;
  });

  // Counters for navigation badges (only what the user may see).
  route(app, 'GET', '/api/me/counters', { perm: null }, async ({ ctx, db }) => {
    const approvalTypes = [hasPerm(ctx, 'strategies:approve') && 'strategy', hasPerm(ctx, 'execution:approve') && 'execution_action', hasPerm(ctx, 'marketing:approve') && 'campaign_plan'].filter(Boolean);
    const [unread, approvals, review, myTasks, opportunities, risks] = await Promise.all([
      one(db, `SELECT count(*)::int n FROM notifications WHERE recipient_user_id = $1 AND read_at IS NULL`, [ctx.userId]),
      approvalTypes.length ? one(db, `SELECT count(*)::int n FROM approvals WHERE status = 'pending' AND subject_type = ANY($1)`, [approvalTypes]) : { n: 0 },
      hasPerm(ctx, 'intake:read') ? one(db, `SELECT count(*)::int n FROM uploaded_files WHERE deleted_at IS NULL AND status = 'needs_review' AND ($1 OR NOT sensitive OR uploaded_by = app_user())`, [hasPerm(ctx, 'intake:review')]) : { n: 0 },
      ctx.employeeId ? one(db, `SELECT count(*)::int n FROM tasks WHERE assignee_employee_id = $1 AND status NOT IN ('completed','cancelled')`, [ctx.employeeId]) : { n: 0 },
      hasPerm(ctx, 'opportunities:read') ? one(db, `SELECT count(*)::int n FROM opportunities WHERE status = 'new'`) : { n: 0 },
      hasPerm(ctx, 'risk:read') && ctx.enabledModules.has('risk') ? one(db, `SELECT count(*)::int n FROM risks WHERE status IN ('new','action_required') AND severity IN ('high','critical','review')`) : { n: 0 },
    ]);
    return { unread: unread.n, approvals: approvals.n, review: review.n, myTasks: myTasks.n, opportunities: opportunities.n, risks: risks.n };
  });

  // Global search across authorised records and work items; each source is permission-filtered.
  route(app, 'GET', '/api/search', { perm: null, query: z.object({ q: z.string().trim().min(2).max(80) }) }, async ({ ctx, db, query }) => {
    const q = query.q;
    const wideTasks = hasPerm(ctx, 'tasks:manage') || hasPerm(ctx, 'team:read');
    const reviewer = hasPerm(ctx, 'intake:review');
    const sources: { perm: string; type: string; sql: string; params: unknown[]; href: (r: any) => string }[] = [
      { perm: 'data:read', type: 'customer', sql: `SELECT id, name AS title, coalesce(email, city, '') AS subtitle FROM customers WHERE deleted_at IS NULL AND (name ILIKE '%'||$1||'%' OR email ILIKE '%'||$1||'%') LIMIT 5`, params: [q], href: (r) => `/data?entity=customers&q=${encodeURIComponent(r.title)}` },
      { perm: 'data:read', type: 'product', sql: `SELECT id, name AS title, coalesce(sku, '') AS subtitle FROM products WHERE deleted_at IS NULL AND (name ILIKE '%'||$1||'%' OR sku ILIKE '%'||$1||'%') LIMIT 5`, params: [q], href: (r) => `/data?entity=products&q=${encodeURIComponent(r.title)}` },
      { perm: 'opportunities:read', type: 'opportunity', sql: `SELECT id, title, category AS subtitle FROM opportunities WHERE title ILIKE '%'||$1||'%' LIMIT 5`, params: [q], href: (r) => `/opportunities/${r.id}` },
      { perm: 'strategies:read', type: 'strategy', sql: `SELECT id, title, status AS subtitle FROM strategies WHERE title ILIKE '%'||$1||'%' LIMIT 5`, params: [q], href: (r) => `/strategies/${r.id}` },
      { perm: 'tasks:read', type: 'task', sql: `SELECT id, title, status AS subtitle FROM tasks WHERE title ILIKE '%'||$1||'%' AND ($2 OR assignee_employee_id = $3 OR creator_user_id = app_user()) LIMIT 5`, params: [q, wideTasks, ctx.employeeId], href: (r) => `/work/tasks/${r.id}` },
      { perm: 'intake:read', type: 'file', sql: `SELECT id, original_name AS title, coalesce(domain, status) AS subtitle FROM uploaded_files WHERE deleted_at IS NULL AND original_name ILIKE '%'||$1||'%' AND ($2 OR NOT sensitive OR uploaded_by = app_user()) LIMIT 5`, params: [q, reviewer], href: (r) => `/data/files/${r.id}` },
      { perm: 'team:read', type: 'employee', sql: `SELECT id, full_name AS title, coalesce(job_title, '') AS subtitle FROM employees WHERE deleted_at IS NULL AND full_name ILIKE '%'||$1||'%' LIMIT 5`, params: [q], href: (r) => `/work/people/${r.id}` },
    ];
    const allowed = sources.filter((s) => ctx.enabledModules.has(s.perm.split(':')[0]) && hasPerm(ctx, s.perm));
    const rows = await Promise.all(allowed.map((s) => many(db, s.sql, s.params)));
    return allowed.flatMap((s, i) => rows[i].map((r) => ({ type: s.type, id: r.id, title: r.title, subtitle: r.subtitle, href: s.href(r) })));
  });

  // Guided onboarding progress (company level): completed or skipped steps.
  route(app, 'GET', '/api/onboarding', { perm: null }, async ({ db }) => (await one(db, `SELECT settings->'onboarding' AS ob FROM tenants`))?.ob ?? { steps: {} });
  route(app, 'PUT', '/api/onboarding', { perm: 'profile:write', body: z.object({ step: z.string().max(40), status: z.enum(['done', 'skipped']), finished: z.boolean().optional() }) }, async ({ ctx, db, body }) => {
    const t = await one(db, `SELECT settings FROM tenants`);
    const ob = { steps: {} as Record<string, string>, ...(t.settings?.onboarding ?? {}) } as { steps: Record<string, string>; completedAt?: string };
    ob.steps = { ...ob.steps, [body.step]: body.status };
    if (body.finished) ob.completedAt = new Date().toISOString();
    await db.query(`UPDATE tenants SET settings = jsonb_set(settings, '{onboarding}', $1::jsonb)`, [JSON.stringify(ob)]);
    if (body.finished) await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'onboarding.completed', targetType: 'tenant', targetId: ctx.tenantId, after: ob });
    return ob;
  });
}

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { many, one } from '../db/pool.js';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { audit } from '../core/audit.js';
import { hasPerm } from '../core/context.js';
import { idParam, paging, route } from '../core/http.js';
import { enqueue } from '../core/queue.js';
import { createAiJob } from '../ai/orchestrator.js';
import { createTask, reassignTask, TASK_STATUSES, taskEvent, taskHistory, transitionTask } from '../team/tasks.js';
import { evaluateDeadlines, evaluateEmployee, warningEvidence } from '../team/accountability.js';

const taskBody = z.object({
  title: z.string().min(2).max(200), description: z.string().max(4000).nullable().optional(), expectedOutcome: z.string().max(2000).nullable().optional(),
  priority: z.enum(['low', 'medium', 'high', 'critical']).optional(), assigneeEmployeeId: z.string().uuid().nullable().optional(),
  dueAt: z.string().datetime({ offset: true }).nullable().optional(), branchId: z.string().uuid().nullable().optional(),
  projectId: z.string().uuid().nullable().optional(), relatedType: z.enum(['order', 'product', 'supplier', 'risk', 'campaign', 'customer', 'invoice', 'project']).nullable().optional(), relatedId: z.string().uuid().nullable().optional(),
});

export function teamRoutes(app: FastifyInstance) {
  route(app, 'GET', '/api/tasks', { perm: 'tasks:read', query: paging.extend({ status: z.string().max(30).optional(), assignee: z.string().uuid().optional(), mine: z.coerce.boolean().optional() }) }, async ({ ctx, db, query }) => {
    // Without tasks:manage/team:read users see their own tasks and tasks they created.
    const all = hasPerm(ctx, 'tasks:manage') || hasPerm(ctx, 'team:read');
    return many(db, `SELECT t.id, t.title, t.status, t.priority, t.due_at, t.is_draft, t.missed_at, t.completed_at, t.blocker, t.created_at, t.assignee_employee_id, e.full_name AS assignee, t.strategy_action_id
        FROM tasks t LEFT JOIN employees e ON e.id = t.assignee_employee_id
       WHERE ($3::text IS NULL OR t.status = $3) AND ($4::uuid IS NULL OR t.assignee_employee_id = $4)
         AND ((NOT $5 AND $6) OR t.assignee_employee_id = $7 OR t.creator_user_id = $8)
       ORDER BY (t.status IN ('completed','cancelled')), t.due_at NULLS LAST LIMIT $1 OFFSET $2`,
      [query.limit, query.offset, query.status ?? null, query.assignee ?? null, !!query.mine, all, ctx.employeeId, ctx.userId]);
  });
  route(app, 'POST', '/api/tasks', { perm: 'tasks:write', body: taskBody }, async ({ ctx, db, body, reply }) => {
    const t = await createTask(db, body, { userId: ctx.userId, aiJobId: null });
    reply.code(201); return t;
  });
  route(app, 'GET', '/api/tasks/:id', { perm: 'tasks:read' }, async ({ ctx, db, params }) => {
    const t = await one(db, `SELECT t.*, e.full_name AS assignee, c.full_name AS creator FROM tasks t LEFT JOIN employees e ON e.id = t.assignee_employee_id LEFT JOIN users c ON c.id = t.creator_user_id WHERE t.id = $1`, [idParam(params)]);
    if (!t) throw notFound('Task');
    if (!(hasPerm(ctx, 'tasks:manage') || hasPerm(ctx, 'team:read') || t.assignee_employee_id === ctx.employeeId || t.creator_user_id === ctx.userId)) throw notFound('Task');
    return { ...t, events: await taskHistory(db, t.id), explanations: await many(db, `SELECT x.*, u.full_name AS author FROM employee_explanations x JOIN users u ON u.id = x.author_user_id WHERE x.task_id = $1 ORDER BY x.created_at`, [t.id]) };
  });
  route(app, 'PATCH', '/api/tasks/:id', { perm: 'tasks:manage', body: taskBody.partial() }, async ({ ctx, db, params, body }) => {
    const t = await one(db, `SELECT * FROM tasks WHERE id = $1 FOR UPDATE`, [idParam(params)]);
    if (!t) throw notFound('Task');
    if (body.assigneeEmployeeId && body.assigneeEmployeeId !== t.assignee_employee_id) await reassignTask(db, ctx, t.id, { assigneeEmployeeId: body.assigneeEmployeeId, dueAt: body.dueAt });
    const u = await one(db, `UPDATE tasks SET title = coalesce($2,title), description = coalesce($3,description), expected_outcome = coalesce($4,expected_outcome), priority = coalesce($5,priority), due_at = coalesce($6,due_at), updated_at = now() WHERE id = $1 RETURNING *`,
      [t.id, body.title ?? null, body.description ?? null, body.expectedOutcome ?? null, body.priority ?? null, body.dueAt ?? null]);
    if (body.dueAt && body.dueAt !== t.due_at?.toISOString?.()) await taskEvent(db, t, 'due_date_changed', { userId: ctx.userId }, t.status, t.status, { from: t.due_at, to: body.dueAt });
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'task.updated', targetType: 'task', targetId: t.id, before: t, after: u, requestId: ctx.requestId });
    return u;
  });
  route(app, 'POST', '/api/tasks/:id/status', { perm: 'tasks:read', body: z.object({ status: z.enum(TASK_STATUSES), note: z.string().max(1000).optional(), evidence: z.string().max(4000).optional(), blocker: z.string().max(1000).optional(), delayReason: z.string().max(1000).optional() }) }, async ({ ctx, db, params, body }) =>
    transitionTask(db, ctx, idParam(params), body.status, body));
  route(app, 'POST', '/api/tasks/:id/assign', { perm: 'tasks:manage', body: z.object({ assigneeEmployeeId: z.string().uuid(), dueAt: z.string().datetime({ offset: true }).nullable().optional(), note: z.string().max(500).optional() }) }, async ({ ctx, db, params, body }) =>
    reassignTask(db, ctx, idParam(params), body));
  route(app, 'POST', '/api/tasks/:id/confirm', { perm: 'tasks:manage' }, async ({ ctx, db, params }) => {
    const t = await one(db, `UPDATE tasks SET is_draft = false, status = CASE WHEN assignee_employee_id IS NOT NULL THEN 'assigned' ELSE status END, updated_at = now() WHERE id = $1 AND is_draft RETURNING *`, [idParam(params)]);
    if (!t) throw conflict('Task is not a draft');
    await taskEvent(db, t, 'draft_confirmed', { userId: ctx.userId }, 'backlog', t.status);
    return t;
  });
  // Employee explanation on their own task (or a manager adding context).
  route(app, 'POST', '/api/tasks/:id/explanations', { perm: 'tasks:read', body: z.object({ body: z.string().min(3).max(4000) }) }, async ({ ctx, db, params, body, reply }) => {
    const t = await one(db, `SELECT * FROM tasks WHERE id = $1`, [idParam(params)]);
    if (!t) throw notFound('Task');
    if (t.assignee_employee_id !== ctx.employeeId && !hasPerm(ctx, 'tasks:manage')) throw forbidden('Only the assignee or a manager can add explanations');
    const x = await one(db, `INSERT INTO employee_explanations (tenant_id, employee_id, task_id, body, author_user_id) VALUES (app_tenant(), $1, $2, $3, $4) RETURNING *`, [t.assignee_employee_id, t.id, body.body, ctx.userId]);
    await taskEvent(db, t, 'explanation_added', { userId: ctx.userId }, t.status, t.status, { explanationId: x.id });
    reply.code(201); return x;
  });
  // Correction of a missed mark (e.g. due date was wrong): audited and excluded from threshold counts.
  route(app, 'POST', '/api/tasks/:id/correct-missed', { perm: 'tasks:manage', body: z.object({ reason: z.string().min(5).max(1000) }) }, async ({ ctx, db, params, body }) => {
    const t = await one(db, `SELECT * FROM tasks WHERE id = $1 FOR UPDATE`, [idParam(params)]);
    if (!t?.missed_at) throw conflict('Task was not marked missed');
    if (await one(db, `SELECT 1 FROM task_events WHERE task_id = $1 AND type = 'missed_corrected'`, [t.id])) throw conflict('Already corrected');
    await taskEvent(db, t, 'missed_corrected', { userId: ctx.userId }, t.status, t.status, { reason: body.reason });
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'task.missed_corrected', targetType: 'task', targetId: t.id, after: { reason: body.reason }, requestId: ctx.requestId });
    if (t.assignee_employee_id) await evaluateEmployee(db, t.assignee_employee_id);
    return { corrected: true };
  });

  // ---------- accountability warnings ----------
  route(app, 'GET', '/api/warnings', { perm: 'tasks:read', query: paging.extend({ status: z.string().max(20).optional() }) }, async ({ ctx, db, query }) => many(db,
    `SELECT w.id, w.level, w.missed_count, w.status, w.period_start, w.period_end, w.created_at, w.acknowledged_at, w.resolved_at, e.full_name, e.id AS employee_id
       FROM accountability_warnings w JOIN employees e ON e.id = w.employee_id
      WHERE ($3 OR w.employee_id = $4) AND ($5::text IS NULL OR w.status = $5) ORDER BY (w.status = 'resolved'), (w.level = 'red') DESC, w.created_at DESC LIMIT $1 OFFSET $2`,
    [query.limit, query.offset, hasPerm(ctx, 'tasks:manage'), ctx.employeeId, query.status ?? null]));
  const loadWarning = async (db: any, ctx: any, id: string) => {
    const w = await one(db, `SELECT * FROM accountability_warnings WHERE id = $1`, [id]);
    if (!w || (!hasPerm(ctx, 'tasks:manage') && w.employee_id !== ctx.employeeId)) throw notFound('Warning');
    return w;
  };
  route(app, 'GET', '/api/warnings/:id', { perm: 'tasks:read' }, async ({ ctx, db, params }) => {
    await loadWarning(db, ctx, idParam(params));
    return warningEvidence(db, params.id);
  });
  route(app, 'POST', '/api/warnings/:id/explanations', { perm: 'tasks:read', body: z.object({ body: z.string().min(3).max(4000) }) }, async ({ ctx, db, params, body, reply }) => {
    const w = await loadWarning(db, ctx, idParam(params));
    const x = await one(db, `INSERT INTO employee_explanations (tenant_id, employee_id, warning_id, body, author_user_id) VALUES (app_tenant(), $1, $2, $3, $4) RETURNING *`, [w.employee_id, w.id, body.body, ctx.userId]);
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'warning.explanation_added', targetType: 'accountability_warning', targetId: w.id, requestId: ctx.requestId });
    reply.code(201); return x;
  });
  route(app, 'POST', '/api/warnings/:id/acknowledge', { perm: 'tasks:manage' }, async ({ ctx, db, params }) => {
    const w = await one(db, `UPDATE accountability_warnings SET status = 'acknowledged', acknowledged_by = $2, acknowledged_at = now() WHERE id = $1 AND status = 'open' RETURNING *`, [idParam(params), ctx.userId]);
    if (!w) throw conflict('Warning is not open');
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'warning.acknowledged', targetType: 'accountability_warning', targetId: w.id, requestId: ctx.requestId });
    return w;
  });
  route(app, 'POST', '/api/warnings/:id/resolve', { perm: 'tasks:manage', body: z.object({ note: z.string().min(5).max(2000) }) }, async ({ ctx, db, params, body }) => {
    const w = await one(db, `UPDATE accountability_warnings SET status = 'resolved', resolved_by = $2, resolved_at = now(), resolution_note = $3 WHERE id = $1 AND status <> 'resolved' RETURNING *`, [idParam(params), ctx.userId, body.note]);
    if (!w) throw conflict('Warning already resolved');
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'warning.resolved', targetType: 'accountability_warning', targetId: w.id, after: { note: body.note }, requestId: ctx.requestId });
    return w;
  });
  route(app, 'POST', '/api/warnings/:id/ai-summary', { perm: ['tasks:manage', 'ai:run'] }, async ({ ctx, db, params, reply }) => {
    const w = await loadWarning(db, ctx, idParam(params));
    const job = await createAiJob(db, ctx, ctx.tenantId, { taskType: 'summarize_warning', input: { warningId: w.id } });
    await enqueue(db, 'ai.run', { aiJobId: job.id }, { tenantId: ctx.tenantId, idempotencyKey: `ai:${job.id}` });
    reply.code(202); return { aiJobId: job.id };
  });
  // Manual evaluation trigger (the scheduler also runs this every 10 minutes).
  route(app, 'POST', '/api/accountability/evaluate', { perm: 'tasks:manage' }, async ({ db }) => evaluateDeadlines(db));
}

export { badRequest };

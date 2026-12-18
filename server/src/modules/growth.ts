import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { many, one } from '../db/pool.js';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { audit } from '../core/audit.js';
import { hasPerm } from '../core/context.js';
import { idParam, paging, route } from '../core/http.js';
import { decideApproval, requestApproval } from '../growth/approvals.js';
import { draftStrategyFromOpportunity, evaluateStrategy, startStrategy, validateStrategy } from '../growth/strategies.js';
import { ACTION_KINDS, executeAction, onActionApprovalDecided, prepareAction, rollbackAction, submitAction } from '../growth/execution.js';
import { payloadHash } from '../lib/crypto.js';

const OPP_STATUS = ['new', 'under_review', 'accepted', 'rejected', 'converted_to_strategy', 'in_progress', 'completed', 'evaluated'] as const;
const OPP_FLOW: Record<string, string[]> = { new: ['under_review', 'accepted', 'rejected'], under_review: ['accepted', 'rejected'], accepted: ['rejected', 'under_review'], rejected: ['under_review'], in_progress: ['completed'], converted_to_strategy: [], completed: [], evaluated: [] };

const strategyBody = z.object({
  title: z.string().min(3).max(200), objective: z.string().min(3).max(2000), kpiKey: z.string().max(40).nullable().optional(),
  targetValue: z.number().nullable().optional(), budget: z.number().min(0).nullable().optional(), startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  expectedResult: z.string().max(2000).optional(), risks: z.array(z.string().max(300)).max(20).optional(), measurementMethod: z.string().max(1000).optional(),
});
const actionBody = z.object({ title: z.string().min(2).max(200), description: z.string().max(2000).optional(), ownerEmployeeId: z.string().uuid().nullable().optional(), dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional() });

export function growthRoutes(app: FastifyInstance) {
  // ---------- opportunities ----------
  route(app, 'GET', '/api/opportunities', { perm: 'opportunities:read', query: paging.extend({ status: z.string().max(30).optional(), saved: z.coerce.boolean().optional() }) }, async ({ db, query }) => many(db,
    `SELECT o.id, o.title, o.category, o.status, o.score, o.confidence, o.impact_low, o.impact_high, o.impact_currency, o.effort, o.saved, o.created_at, o.strategy_id, e.full_name AS owner_name
       FROM opportunities o LEFT JOIN employees e ON e.id = o.owner_employee_id WHERE ($3::text IS NULL OR o.status = $3) AND ($4::boolean IS NULL OR o.saved = $4) ORDER BY o.score DESC, o.created_at DESC LIMIT $1 OFFSET $2`,
    [query.limit, query.offset, query.status ?? null, query.saved ?? null]));
  route(app, 'GET', '/api/opportunities/:id', { perm: 'opportunities:read' }, async ({ db, params }) => {
    const o = await one(db, `SELECT o.*, e.full_name AS owner_name FROM opportunities o LEFT JOIN employees e ON e.id = o.owner_employee_id WHERE o.id = $1`, [idParam(params)]);
    if (!o) throw notFound('Opportunity');
    return { ...o, evidence: await many(db, `SELECT * FROM evidence_refs WHERE owner_type = 'opportunity' AND owner_id = $1 ORDER BY created_at`, [o.id]), history: await many(db, `SELECT ev.*, u.full_name AS actor_name FROM opportunity_events ev LEFT JOIN users u ON u.id = ev.actor_user_id WHERE ev.opportunity_id = $1 ORDER BY ev.id`, [o.id]) };
  });
  route(app, 'PATCH', '/api/opportunities/:id', { perm: 'opportunities:write', body: z.object({ status: z.enum(OPP_STATUS).optional(), ownerEmployeeId: z.string().uuid().nullable().optional(), saved: z.boolean().optional(), note: z.string().max(1000).optional() }) }, async ({ ctx, db, params, body }) => {
    const o = await one(db, `SELECT * FROM opportunities WHERE id = $1 FOR UPDATE`, [idParam(params)]);
    if (!o) throw notFound('Opportunity');
    if (body.status && body.status !== o.status && !OPP_FLOW[o.status].includes(body.status)) throw conflict(`Cannot move from ${o.status} to ${body.status}`);
    const u = await one(db, `UPDATE opportunities SET status = coalesce($2, status), owner_employee_id = CASE WHEN $4 THEN $3 ELSE owner_employee_id END, saved = coalesce($5, saved), updated_at = now() WHERE id = $1 RETURNING *`,
      [o.id, body.status ?? null, body.ownerEmployeeId ?? null, 'ownerEmployeeId' in body, body.saved ?? null]);
    if (body.status && body.status !== o.status) await db.query(`INSERT INTO opportunity_events (tenant_id, opportunity_id, from_status, to_status, actor_user_id, note) VALUES (app_tenant(), $1, $2, $3, $4, $5)`, [o.id, o.status, body.status, ctx.userId, body.note ?? null]);
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'opportunity.updated', targetType: 'opportunity', targetId: o.id, before: { status: o.status, owner: o.owner_employee_id }, after: body, requestId: ctx.requestId });
    return u;
  });
  route(app, 'POST', '/api/opportunities/:id/strategy', { perm: ['opportunities:write', 'strategies:write'] }, async ({ ctx, db, params, reply }) => {
    const s = await draftStrategyFromOpportunity(db, idParam(params), { userId: ctx.userId, aiJobId: null });
    reply.code(201); return s;
  });

  // ---------- strategies ----------
  route(app, 'GET', '/api/strategies', { perm: 'strategies:read', query: paging.extend({ status: z.string().max(30).optional() }) }, async ({ db, query }) => many(db,
    `SELECT s.id, s.title, s.status, s.kpi_key, s.baseline_value, s.target_value, s.start_date, s.end_date, s.budget, s.currency, s.updated_at,
       (SELECT count(*)::int FROM strategy_actions a WHERE a.strategy_id = s.id) AS actions, (SELECT count(*)::int FROM strategy_actions a WHERE a.strategy_id = s.id AND a.status = 'done') AS done
       FROM strategies s WHERE ($3::text IS NULL OR s.status = $3) ORDER BY s.updated_at DESC LIMIT $1 OFFSET $2`, [query.limit, query.offset, query.status ?? null]));
  route(app, 'POST', '/api/strategies', { perm: 'strategies:write', body: strategyBody }, async ({ ctx, db, body, reply }) => {
    const s = await one(db, `INSERT INTO strategies (tenant_id, title, objective, kpi_key, target_value, budget, currency, start_date, end_date, expected_result, risks, measurement_method, created_by)
      VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
      [body.title, body.objective, body.kpiKey ?? null, body.targetValue ?? null, body.budget ?? null, ctx.currency, body.startDate ?? null, body.endDate ?? null, body.expectedResult ?? null, body.risks ?? [], body.measurementMethod ?? null, ctx.userId]);
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'strategy.created', targetType: 'strategy', targetId: s.id, after: body, requestId: ctx.requestId });
    reply.code(201); return s;
  });
  route(app, 'GET', '/api/strategies/:id', { perm: 'strategies:read' }, async ({ db, params }) => {
    const { strategy, actions, problems } = await validateStrategy(db, idParam(params));
    const approval = strategy.approval_id ? await one(db, `SELECT a.*, u.full_name AS decided_by_name FROM approvals a LEFT JOIN users u ON u.id = a.decided_by WHERE a.id = $1`, [strategy.approval_id]) : null;
    const evaluations = await many(db, `SELECT * FROM strategy_evaluations WHERE strategy_id = $1 ORDER BY created_at DESC`, [strategy.id]);
    const tasks = await many(db, `SELECT t.id, t.title, t.status, t.due_at, e.full_name AS assignee FROM tasks t JOIN strategy_actions a ON a.task_id = t.id LEFT JOIN employees e ON e.id = t.assignee_employee_id WHERE a.strategy_id = $1`, [strategy.id]);
    const execution = await many(db, `SELECT id, kind, title, status, risk_level, created_at FROM execution_actions WHERE strategy_id = $1 ORDER BY created_at DESC`, [strategy.id]);
    const actionsWithOwners = await many(db, `SELECT a.*, e.full_name AS owner_name FROM strategy_actions a LEFT JOIN employees e ON e.id = a.owner_employee_id WHERE a.strategy_id = $1 ORDER BY position`, [strategy.id]);
    return { ...strategy, actions: actionsWithOwners.length ? actionsWithOwners : actions, problems, approval, evaluations, tasks, execution };
  });
  const editable = (s: any) => { if (!['draft', 'awaiting_approval'].includes(s.status)) throw conflict('Only draft strategies can be edited'); };
  route(app, 'PATCH', '/api/strategies/:id', { perm: 'strategies:write', body: strategyBody.partial() }, async ({ ctx, db, params, body }) => {
    const s = await one(db, `SELECT * FROM strategies WHERE id = $1 FOR UPDATE`, [idParam(params)]);
    if (!s) throw notFound('Strategy');
    editable(s);
    const cols: Record<string, string> = { title: 'title', objective: 'objective', kpiKey: 'kpi_key', targetValue: 'target_value', budget: 'budget', startDate: 'start_date', endDate: 'end_date', expectedResult: 'expected_result', risks: 'risks', measurementMethod: 'measurement_method' };
    const sets: string[] = []; const vals: unknown[] = [s.id];
    for (const [k, c] of Object.entries(cols)) if (k in body) { vals.push((body as any)[k] ?? null); sets.push(`${c} = $${vals.length}`); }
    // Editing after submission returns the strategy to draft and cancels the pending approval.
    if (s.status === 'awaiting_approval') { sets.push(`status = 'draft'`); await db.query(`UPDATE approvals SET status = 'cancelled' WHERE id = $1 AND status = 'pending'`, [s.approval_id]); }
    const u = sets.length ? await one(db, `UPDATE strategies SET ${sets.join(', ')}, updated_at = now() WHERE id = $1 RETURNING *`, vals) : s;
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'strategy.updated', targetType: 'strategy', targetId: s.id, before: s, after: u, requestId: ctx.requestId });
    return u;
  });
  route(app, 'POST', '/api/strategies/:id/actions', { perm: 'strategies:write', body: actionBody }, async ({ db, params, body, reply }) => {
    const s = await one(db, `SELECT * FROM strategies WHERE id = $1`, [idParam(params)]);
    if (!s) throw notFound('Strategy');
    editable(s);
    const pos = (await one(db, `SELECT coalesce(max(position) + 1, 0) AS p FROM strategy_actions WHERE strategy_id = $1`, [s.id])).p;
    reply.code(201);
    return one(db, `INSERT INTO strategy_actions (tenant_id, strategy_id, position, title, description, owner_employee_id, due_date) VALUES (app_tenant(), $1,$2,$3,$4,$5,$6) RETURNING *`, [s.id, pos, body.title, body.description ?? null, body.ownerEmployeeId ?? null, body.dueDate ?? null]);
  });
  route(app, 'PATCH', '/api/strategy-actions/:id', { perm: 'strategies:write', body: actionBody.partial() }, async ({ db, params, body }) => {
    const a = await one(db, `SELECT a.*, s.status AS s_status FROM strategy_actions a JOIN strategies s ON s.id = a.strategy_id WHERE a.id = $1`, [idParam(params)]);
    if (!a) throw notFound('Action');
    editable({ status: a.s_status });
    return one(db, `UPDATE strategy_actions SET title = coalesce($2,title), description = coalesce($3,description), owner_employee_id = CASE WHEN $5 THEN $4 ELSE owner_employee_id END, due_date = coalesce($6, due_date) WHERE id = $1 RETURNING *`,
      [a.id, body.title ?? null, body.description ?? null, body.ownerEmployeeId ?? null, 'ownerEmployeeId' in body, body.dueDate ?? null]);
  });
  route(app, 'DELETE', '/api/strategy-actions/:id', { perm: 'strategies:write' }, async ({ db, params }) => {
    const a = await one(db, `SELECT a.id, s.status FROM strategy_actions a JOIN strategies s ON s.id = a.strategy_id WHERE a.id = $1`, [idParam(params)]);
    if (!a) throw notFound('Action');
    editable(a);
    await db.query(`DELETE FROM strategy_actions WHERE id = $1`, [a.id]);
    return { deleted: true };
  });

  route(app, 'POST', '/api/strategies/:id/submit', { perm: 'strategies:write' }, async ({ ctx, db, params }) => {
    const { strategy: s, actions, problems } = await validateStrategy(db, idParam(params));
    if (s.status !== 'draft') throw conflict(`Strategy is ${s.status}`);
    if (problems.length) throw badRequest('Strategy is incomplete', problems);
    const payload = { strategy: { title: s.title, objective: s.objective, kpi: s.kpi_key, target: s.target_value, budget: s.budget, start: s.start_date, end: s.end_date }, actions: actions.map((a) => ({ title: a.title, owner: a.owner_employee_id, due: a.due_date })) };
    const ap = await requestApproval(db, ctx.tenantId, { subjectType: 'strategy', subjectId: s.id, action: 'approve_strategy', riskLevel: 3, summary: `Strategy: ${s.title}`, target: 'Growth strategy',
      changes: payload, consequences: `Creates ${actions.length} tasks and notifies assigned employees when started.${s.budget ? ` Budget ${s.budget} ${s.currency}.` : ''}`, scope: 'Internal plan, tasks and budget',
      payload, requiresExplicitConfirmation: !!s.budget && s.budget > 0, requestedByUserId: ctx.userId });
    await db.query(`UPDATE strategies SET status = 'awaiting_approval', approval_id = $2, updated_at = now() WHERE id = $1`, [s.id, ap.id]);
    return { status: 'awaiting_approval', approvalId: ap.id };
  });
  const setStatus = (from: string[], to: string, perm = 'strategies:write') => async ({ ctx, db, params }: any) => {
    if (!hasPerm(ctx, perm)) throw forbidden();
    const s = await one(db, `SELECT * FROM strategies WHERE id = $1 FOR UPDATE`, [idParam(params)]);
    if (!s) throw notFound('Strategy');
    if (!from.includes(s.status)) throw conflict(`Strategy is ${s.status}`);
    await db.query(`UPDATE strategies SET status = $2, updated_at = now() WHERE id = $1`, [s.id, to]);
    if (to === 'cancelled') await db.query(`UPDATE approvals SET status = 'cancelled' WHERE id = $1 AND status = 'pending'`, [s.approval_id]);
    if (to === 'completed' && s.opportunity_id) await db.query(`UPDATE opportunities SET status = 'completed', updated_at = now() WHERE id = $1`, [s.opportunity_id]);
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: `strategy.${to}`, targetType: 'strategy', targetId: s.id, before: { status: s.status }, after: { status: to }, requestId: ctx.requestId });
    return { status: to };
  };
  route(app, 'POST', '/api/strategies/:id/start', { perm: 'strategies:write' }, async ({ ctx, db, params }) => { await startStrategy(db, idParam(params), ctx.userId); return { status: 'in_progress' }; });
  route(app, 'POST', '/api/strategies/:id/pause', { perm: 'strategies:write' }, setStatus(['in_progress'], 'paused'));
  route(app, 'POST', '/api/strategies/:id/resume', { perm: 'strategies:write' }, setStatus(['paused'], 'in_progress'));
  route(app, 'POST', '/api/strategies/:id/complete', { perm: 'strategies:write' }, setStatus(['in_progress', 'paused'], 'completed'));
  route(app, 'POST', '/api/strategies/:id/cancel', { perm: 'strategies:write' }, setStatus(['draft', 'awaiting_approval', 'approved', 'in_progress', 'paused'], 'cancelled'));
  route(app, 'POST', '/api/strategies/:id/evaluate', { perm: ['strategies:read', 'performance:write'] }, async ({ ctx, db, params }) => evaluateStrategy(db, idParam(params), ctx.userId));

  // ---------- central approval inbox ----------
  route(app, 'GET', '/api/approvals', { perm: null, query: paging.extend({ status: z.string().max(20).optional() }) }, async ({ ctx, db, query }) => {
    const types = [hasPerm(ctx, 'strategies:approve') && 'strategy', hasPerm(ctx, 'execution:approve') && 'execution_action', hasPerm(ctx, 'marketing:approve') && 'campaign_plan'].filter(Boolean);
    return many(db, `SELECT a.*, u.full_name AS requested_by_name, d.full_name AS decided_by_name FROM approvals a LEFT JOIN users u ON u.id = a.requested_by_user_id LEFT JOIN users d ON d.id = a.decided_by
      WHERE (a.subject_type = ANY($3) OR a.requested_by_user_id = $4) AND ($5::text IS NULL OR a.status = $5) ORDER BY (a.status = 'pending') DESC, a.created_at DESC LIMIT $1 OFFSET $2`, [query.limit, query.offset, types, ctx.userId, query.status ?? null]);
  });
  route(app, 'POST', '/api/approvals/:id/decision', { perm: null, body: z.object({ decision: z.enum(['approve', 'reject']), note: z.string().max(1000).optional(), confirm: z.boolean().optional(), payloadHash: z.string().length(64).optional() }) }, async ({ ctx, db, params, body }) => {
    const a = await decideApproval(db, ctx, idParam(params), body);
    if (a.subject_type === 'strategy') await db.query(`UPDATE strategies SET status = $2, updated_at = now() WHERE id = $1 AND status = 'awaiting_approval'`, [a.subject_id, a.status === 'approved' ? 'approved' : 'draft']);
    if (a.subject_type === 'execution_action') await onActionApprovalDecided(db, a);
    return a;
  });

  // ---------- execution center ----------
  route(app, 'GET', '/api/execution/kinds', { perm: 'execution:read' }, async () => Object.entries(ACTION_KINDS).map(([k, v]) => ({ kind: k, risk: v.risk, category: v.category, irreversible: v.irreversible })));
  route(app, 'GET', '/api/execution/actions', { perm: 'execution:read', query: paging.extend({ status: z.string().max(30).optional() }) }, async ({ db, query }) => many(db,
    `SELECT x.id, x.kind, x.title, x.target, x.status, x.risk_level, x.category, x.irreversible, x.strategy_id, x.approval_id, x.error, x.created_at, x.executed_at, x.prepared_by_ai_job_id, u.full_name AS executed_by_name
       FROM execution_actions x LEFT JOIN users u ON u.id = x.executed_by WHERE ($3::text IS NULL OR x.status = $3) ORDER BY x.created_at DESC LIMIT $1 OFFSET $2`, [query.limit, query.offset, query.status ?? null]));
  route(app, 'GET', '/api/execution/actions/:id', { perm: 'execution:read' }, async ({ db, params }) => {
    const a = await one(db, `SELECT * FROM execution_actions WHERE id = $1`, [idParam(params)]);
    if (!a) throw notFound('Action');
    return { ...a, preview: ACTION_KINDS[a.kind].describe(a.payload), currentHash: payloadHash(a.payload) };
  });
  route(app, 'POST', '/api/execution/actions', { perm: 'execution:prepare', body: z.object({ kind: z.string().max(40), payload: z.unknown(), strategyId: z.string().uuid().nullable().optional() }) }, async ({ ctx, db, body, reply }) => {
    const a = await prepareAction(db, ctx, body, { userId: ctx.userId, aiJobId: null });
    reply.code(201); return a;
  });
  route(app, 'POST', '/api/execution/actions/:id/submit', { perm: 'execution:prepare' }, async ({ ctx, db, params }) => submitAction(db, ctx, idParam(params)));
  route(app, 'POST', '/api/execution/actions/:id/execute', { perm: 'execution:execute' }, async ({ ctx, db, params }) => executeAction(db, ctx, idParam(params)));
  route(app, 'POST', '/api/execution/actions/:id/rollback', { perm: 'execution:execute' }, async ({ ctx, db, params }) => rollbackAction(db, ctx, idParam(params)));
  route(app, 'POST', '/api/execution/actions/:id/cancel', { perm: 'execution:prepare' }, async ({ ctx, db, params }) => {
    const r = await one(db, `UPDATE execution_actions SET status = 'cancelled' WHERE id = $1 AND status IN ('prepared','pending_approval','approved') RETURNING id, approval_id`, [idParam(params)]);
    if (!r) throw conflict('Action cannot be cancelled now');
    if (r.approval_id) await db.query(`UPDATE approvals SET status = 'cancelled' WHERE id = $1 AND status = 'pending'`, [r.approval_id]);
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'execution.cancelled', targetType: 'execution_action', targetId: r.id, requestId: ctx.requestId });
    return { cancelled: true };
  });

  // ---------- performance & growth evidence ----------
  route(app, 'GET', '/api/performance', { perm: 'performance:read' }, async ({ db }) => ({
    evaluations: await many(db, `SELECT e.*, s.title FROM strategy_evaluations e JOIN strategies s ON s.id = e.strategy_id ORDER BY e.created_at DESC LIMIT 100`),
    strategies: await many(db, `SELECT id, title, status, kpi_key, baseline_value, baseline_period_start, baseline_period_end, target_value FROM strategies WHERE status IN ('in_progress','completed','evaluated','paused') ORDER BY updated_at DESC`),
  }));
}

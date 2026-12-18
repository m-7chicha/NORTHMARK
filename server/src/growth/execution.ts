import { z } from 'zod';
import { type Db, many, one } from '../db/pool.js';
import { payloadHash, randomToken } from '../lib/crypto.js';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { audit } from '../core/audit.js';
import { type Ctx, hasPerm } from '../core/context.js';
import { requestApproval } from './approvals.js';
import { createTask } from '../team/tasks.js';
import { getConnector, loadCredentials } from '../integrations/service.js';

/**
 * Execution Center. Preparation and execution are separate permissions. Every action has a risk level,
 * an exact payload (hashed), and runs only after authorisation; provider results are recorded verbatim.
 */
interface ActionKind {
  risk: 2 | 3 | 4;
  category: 'general' | 'financial' | 'legal' | 'hr' | 'customer_communication' | 'pricing';
  irreversible: boolean;
  schema: z.ZodType<any>;
  describe(p: any): { title: string; target: string; changes: unknown; consequences: string; scope: string };
  run(db: Db, ctx: Ctx, action: any): Promise<{ result: unknown; providerConfirmation?: unknown; rollback?: unknown }>;
}

export const ACTION_KINDS: Record<string, ActionKind> = {
  outreach_list: {
    risk: 2, category: 'general', irreversible: false,
    schema: z.object({ name: z.string().min(1).max(120), customerIds: z.array(z.string().uuid()).min(1).max(5000), purpose: z.string().max(500) }),
    describe: (p) => ({ title: `Prepare outreach list "${p.name}"`, target: `${p.customerIds.length} customers`, changes: { listName: p.name, customers: p.customerIds.length }, consequences: 'Creates an internal list; nobody is contacted.', scope: 'Internal' }),
    async run(db, _ctx, a) {
      const rows = await many(db, `SELECT id, name, email, phone FROM customers WHERE id = ANY($1) AND deleted_at IS NULL`, [a.payload.customerIds]);
      return { result: { list: a.payload.name, customers: rows.length, withEmail: rows.filter((r) => r.email).length, rows } };
    },
  },
  create_tasks: {
    risk: 3, category: 'general', irreversible: false,
    schema: z.object({ tasks: z.array(z.object({ title: z.string().min(1).max(200), description: z.string().max(2000).optional(), assigneeEmployeeId: z.string().uuid().nullable().optional(), dueAt: z.string().datetime().nullable().optional(), priority: z.enum(['low', 'medium', 'high', 'critical']).optional() })).min(1).max(50) }),
    describe: (p) => ({ title: `Create ${p.tasks.length} task(s)`, target: 'Tasks', changes: p.tasks, consequences: 'Assignees are notified.', scope: 'Internal records' }),
    async run(db, ctx, a) {
      const ids: string[] = [];
      for (const t of a.payload.tasks) ids.push((await createTask(db, t, { userId: ctx.userId, aiJobId: a.prepared_by_ai_job_id })).id);
      return { result: { taskIds: ids }, rollback: { cancelTasks: ids } };
    },
  },
  update_product_price: {
    risk: 3, category: 'pricing', irreversible: false,
    schema: z.object({ productId: z.string().uuid(), newPrice: z.number().positive().max(1e9), reason: z.string().max(500) }),
    describe: (p) => ({ title: 'Change internal product price', target: `product ${p.productId}`, changes: { unit_price: p.newPrice }, consequences: 'Updates the price stored in this platform only; connected sales channels are not changed.', scope: 'Internal product record' }),
    async run(db, _ctx, a) {
      const before = await one(db, `SELECT unit_price FROM products WHERE id = $1 FOR UPDATE`, [a.payload.productId]);
      if (!before) throw notFound('Product');
      await db.query(`UPDATE products SET unit_price = $2 WHERE id = $1`, [a.payload.productId, a.payload.newPrice]);
      return { result: { productId: a.payload.productId, from: before.unit_price, to: a.payload.newPrice }, rollback: { productId: a.payload.productId, unit_price: before.unit_price } };
    },
  },
  connector_action: {
    risk: 4, category: 'general', irreversible: true,
    schema: z.object({ connectionId: z.string().uuid(), kind: z.string().min(1).max(60), payload: z.record(z.string(), z.unknown()), category: z.enum(['general', 'financial', 'legal', 'hr', 'customer_communication', 'pricing']).default('general') }),
    describe: (p) => ({ title: `External action "${p.kind}"`, target: `connection ${p.connectionId}`, changes: p.payload, consequences: 'Changes data in an external system; it may not be reversible.', scope: 'External connected system' }),
    async run(db, _ctx, a) {
      const conn = await one(db, `SELECT * FROM integration_connections WHERE id = $1`, [a.payload.connectionId]);
      if (!conn || conn.status !== 'connected') throw conflict('Connection is not active');
      if (!conn.can_write) throw conflict('This connection was authorised read-only; no external write is possible');
      const c = getConnector(conn.provider_id);
      if (!c?.writeApprovedAction) throw conflict(`${c?.name ?? 'Connector'} does not support write actions`);
      const r = await c.writeApprovedAction(await loadCredentials(db, conn.credential_id), { kind: a.payload.kind, payload: a.payload.payload });
      if (!r.ok) throw new Error(r.error ?? 'Provider rejected the action');
      if (!r.providerConfirmation) throw new Error('Provider returned no confirmation; action not marked as succeeded');
      return { result: { ok: true }, providerConfirmation: r.providerConfirmation, rollback: r.rollback };
    },
  },
};

const SENSITIVE = new Set(['financial', 'legal', 'hr']);

export async function prepareAction(db: Db, ctx: Ctx | null, b: { kind: string; payload: unknown; strategyId?: string | null }, by: { userId: string | null; aiJobId: string | null }) {
  const k = ACTION_KINDS[b.kind];
  if (!k) throw badRequest(`Unknown action kind ${b.kind}`);
  const parsed = k.schema.safeParse(b.payload);
  if (!parsed.success) throw badRequest('Invalid action payload', parsed.error.issues);
  const d = k.describe(parsed.data);
  const category = b.kind === 'connector_action' ? parsed.data.category : k.category;
  const a = await one(db, `INSERT INTO execution_actions (tenant_id, strategy_id, kind, risk_level, category, irreversible, title, target, connection_id, payload, payload_hash, prepared_by_user_id, prepared_by_ai_job_id, idempotency_key)
    VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
    [b.strategyId ?? null, b.kind, k.risk, category, k.irreversible, d.title, d.target, parsed.data.connectionId ?? null, JSON.stringify(parsed.data), payloadHash(parsed.data), by.userId, by.aiJobId, randomToken(12)]);
  await audit(db, { tenantId: a.tenant_id, actorType: by.aiJobId ? 'ai' : 'user', actorUserId: by.userId, aiJobId: by.aiJobId, action: 'execution.prepared', targetType: 'execution_action', targetId: a.id, after: { kind: b.kind, risk: k.risk, hash: a.payload_hash }, requestId: ctx?.requestId });
  return a;
}

/** Submit for execution: decides whether an approval is needed (risk level, company policy, owner pre-approvals). */
export async function submitAction(db: Db, ctx: Ctx, id: string) {
  const a = await one(db, `SELECT * FROM execution_actions WHERE id = $1 FOR UPDATE`, [id]);
  if (!a) throw notFound('Action');
  if (a.status !== 'prepared') throw conflict(`Action is ${a.status}`);
  const k = ACTION_KINDS[a.kind];
  const sensitive = SENSITIVE.has(a.category) || a.irreversible;
  const pre = ctx.settings.approvals.preApprovals.find((p) => p.kind === a.kind && a.risk_level <= p.maxRisk);
  const full = !!ctx.settings.ai?.fullAccess && !!a.prepared_by_ai_job_id;
  let needsApproval = a.risk_level >= 4 || (a.risk_level === 3 && ctx.settings.approvals.internalWriteRequiresApproval);
  if (needsApproval && !sensitive && (pre || full)) needsApproval = false; // narrow owner-configured pre-approval / full access; never for sensitive or irreversible
  if (!needsApproval) {
    await db.query(`UPDATE execution_actions SET status = 'approved' WHERE id = $1`, [id]);
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'execution.auto_approved', targetType: 'execution_action', targetId: id, after: { reason: pre ? 'owner pre-approval' : full ? 'AI full access' : 'below approval threshold' } });
    return { status: 'approved' };
  }
  const d = k.describe(a.payload);
  const ap = await requestApproval(db, ctx.tenantId, { subjectType: 'execution_action', subjectId: id, action: a.kind, riskLevel: a.risk_level, summary: a.title, target: a.target, changes: d.changes, consequences: d.consequences, scope: d.scope, payload: a.payload, requiresExplicitConfirmation: sensitive, requestedByUserId: ctx.userId, requestedByAiJobId: a.prepared_by_ai_job_id });
  await db.query(`UPDATE execution_actions SET status = 'pending_approval', approval_id = $2 WHERE id = $1`, [id, ap.id]);
  return { status: 'pending_approval', approvalId: ap.id };
}

export async function onActionApprovalDecided(db: Db, approval: any) {
  await db.query(`UPDATE execution_actions SET status = $2 WHERE id = $1 AND status = 'pending_approval'`, [approval.subject_id, approval.status === 'approved' ? 'approved' : 'rejected']);
}

/** Execute: re-check permission, verify the approved payload hash, run once (idempotent), record the outcome. */
export async function executeAction(db: Db, ctx: Ctx, id: string) {
  if (!hasPerm(ctx, 'execution:execute')) throw forbidden('Missing permission execution:execute');
  const a = await one(db, `SELECT * FROM execution_actions WHERE id = $1 FOR UPDATE`, [id]);
  if (!a) throw notFound('Action');
  if (a.status === 'completed') return a;
  if (a.status !== 'approved') throw conflict(`Action is ${a.status}; it must be approved first`);
  if (!ctx.entitlements.execution && a.risk_level >= 4) throw forbidden('External execution is not included in your subscription');
  if (payloadHash(a.payload) !== a.payload_hash) throw conflict('Payload integrity check failed');
  if (a.approval_id) {
    const ap = await one(db, `SELECT status, payload_hash FROM approvals WHERE id = $1`, [a.approval_id]);
    if (ap?.status !== 'approved' || ap.payload_hash !== a.payload_hash) throw conflict('Approval does not match this exact action');
  }
  await db.query(`UPDATE execution_actions SET status = 'running', executed_by = $2 WHERE id = $1`, [id, ctx.userId]);
  await db.query('SAVEPOINT exec');
  try {
    const r = await ACTION_KINDS[a.kind].run(db, ctx, a);
    await db.query('RELEASE SAVEPOINT exec');
    const u = await one(db, `UPDATE execution_actions SET status = 'completed', result = $2, provider_confirmation = $3, rollback = $4, executed_at = now() WHERE id = $1 RETURNING *`,
      [id, JSON.stringify(r.result), r.providerConfirmation ? JSON.stringify(r.providerConfirmation) : null, r.rollback ? JSON.stringify(r.rollback) : null]);
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'execution.completed', targetType: 'execution_action', targetId: id, approvalId: a.approval_id, permission: 'execution:execute', after: { kind: a.kind, providerConfirmation: r.providerConfirmation ?? null }, requestId: ctx.requestId });
    return u;
  } catch (e) {
    await db.query('ROLLBACK TO SAVEPOINT exec');
    const u = await one(db, `UPDATE execution_actions SET status = 'failed', error = $2, executed_at = now() WHERE id = $1 RETURNING *`, [id, (e as Error).message.slice(0, 1000)]);
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'execution.failed', targetType: 'execution_action', targetId: id, approvalId: a.approval_id, outcome: 'failed', after: { error: (e as Error).message }, requestId: ctx.requestId });
    return u;
  }
}

/** Compensating action where the kind recorded a rollback. */
export async function rollbackAction(db: Db, ctx: Ctx, id: string) {
  if (!hasPerm(ctx, 'execution:execute')) throw forbidden('Missing permission execution:execute');
  const a = await one(db, `SELECT * FROM execution_actions WHERE id = $1 FOR UPDATE`, [id]);
  if (!a) throw notFound('Action');
  if (a.status !== 'completed' || !a.rollback) throw conflict('No rollback is available for this action');
  if (a.rollback.productId) await db.query(`UPDATE products SET unit_price = $2 WHERE id = $1`, [a.rollback.productId, a.rollback.unit_price]);
  else if (a.rollback.cancelTasks) {
    const { taskEvent } = await import('../team/tasks.js');
    for (const t of await many(db, `UPDATE tasks SET status = 'cancelled', cancelled_at = now() WHERE id = ANY($1) AND status NOT IN ('completed','cancelled') RETURNING id, assignee_employee_id`, [a.rollback.cancelTasks]))
      await taskEvent(db, t, 'status_changed', { userId: ctx.userId }, null, 'cancelled', { note: `Rolled back execution action ${id}` });
  }
  else throw conflict('Rollback for this action must be done in the external system');
  await db.query(`UPDATE execution_actions SET status = 'cancelled', result = result || '{"rolledBack": true}' WHERE id = $1`, [id]);
  await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'execution.rolled_back', targetType: 'execution_action', targetId: id, before: a.result, after: a.rollback, requestId: ctx.requestId });
  return { rolledBack: true };
}

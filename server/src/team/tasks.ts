import { type Db, many, one } from '../db/pool.js';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { audit } from '../core/audit.js';
import { type Ctx, hasPerm } from '../core/context.js';
import { notify } from '../core/notify.js';

export const TASK_STATUSES = ['backlog', 'assigned', 'accepted', 'in_progress', 'blocked', 'submitted_for_review', 'completed', 'overdue', 'missed', 'cancelled'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

const TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  backlog: ['assigned', 'cancelled'],
  assigned: ['accepted', 'in_progress', 'blocked', 'cancelled'],
  accepted: ['in_progress', 'blocked', 'cancelled'],
  in_progress: ['blocked', 'submitted_for_review', 'completed', 'cancelled'],
  blocked: ['in_progress', 'cancelled'],
  submitted_for_review: ['completed', 'in_progress', 'cancelled'],
  overdue: ['in_progress', 'blocked', 'submitted_for_review', 'completed', 'cancelled'],
  missed: ['in_progress', 'completed', 'cancelled', 'assigned'],
  completed: ['in_progress'],
  cancelled: ['backlog'],
};
// Transitions the assignee may perform on their own task; everything else needs tasks:manage.
const ASSIGNEE_ALLOWED = new Set<TaskStatus>(['accepted', 'in_progress', 'blocked', 'submitted_for_review', 'completed']);

export async function taskEvent(db: Db, task: { id: string; assignee_employee_id: string | null }, type: string, by: { userId: string | null; actorType?: string }, from: string | null, to: string | null, data: Record<string, unknown> = {}) {
  await db.query(`INSERT INTO task_events (tenant_id, task_id, type, from_status, to_status, actor_type, actor_user_id, assignee_employee_id, data) VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7,$8)`,
    [task.id, type, from, to, by.actorType ?? (by.userId ? 'user' : 'system'), by.userId, task.assignee_employee_id, JSON.stringify(data)]);
}

async function employeeUser(db: Db, employeeId: string | null) {
  if (!employeeId) return null;
  return (await one(db, `SELECT user_id FROM employees WHERE id = $1`, [employeeId]))?.user_id ?? null;
}

export interface NewTask { title: string; description?: string | null; expectedOutcome?: string | null; priority?: 'low' | 'medium' | 'high' | 'critical'; assigneeEmployeeId?: string | null; dueAt?: string | null; branchId?: string | null; strategyActionId?: string | null; isDraft?: boolean; projectId?: string | null; relatedType?: string | null; relatedId?: string | null }

export async function createTask(db: Db, t: NewTask, by: { userId: string | null; aiJobId: string | null }) {
  if (t.assigneeEmployeeId) {
    const e = await one(db, `SELECT id FROM employees WHERE id = $1 AND deleted_at IS NULL AND status <> 'inactive'`, [t.assigneeEmployeeId]);
    if (!e) throw badRequest('Assignee is not an active employee');
  }
  if (t.dueAt && isNaN(Date.parse(t.dueAt))) throw badRequest('Invalid due date');
  const status: TaskStatus = t.assigneeEmployeeId && !t.isDraft ? 'assigned' : 'backlog';
  const task = await one(db, `INSERT INTO tasks (tenant_id, branch_id, title, description, expected_outcome, priority, creator_user_id, created_by_ai_job_id, assigner_user_id, assignee_employee_id, due_at, status, is_draft, strategy_action_id)
    VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
    [t.branchId ?? null, t.title, t.description ?? null, t.expectedOutcome ?? null, t.priority ?? 'medium', by.userId, by.aiJobId, t.assigneeEmployeeId ? by.userId : null, t.assigneeEmployeeId ?? null, t.dueAt ?? null, status, !!t.isDraft, t.strategyActionId ?? null]);
  if (t.projectId || t.relatedType) { await db.query(`UPDATE tasks SET project_id = $2, related_type = $3, related_id = $4 WHERE id = $1`, [task.id, t.projectId ?? null, t.relatedType ?? null, t.relatedId ?? null]); Object.assign(task, { project_id: t.projectId ?? null, related_type: t.relatedType ?? null, related_id: t.relatedId ?? null }); }
  await taskEvent(db, task, 'created', { userId: by.userId, actorType: by.aiJobId ? 'ai' : undefined }, null, 'backlog', { aiJobId: by.aiJobId, draft: !!t.isDraft });
  if (status === 'assigned') {
    await taskEvent(db, task, 'assigned', { userId: by.userId }, 'backlog', 'assigned', { dueAt: t.dueAt });
    const uid = await employeeUser(db, t.assigneeEmployeeId!);
    if (uid) await notify(db, [uid], { tenantId: task.tenant_id, type: 'task', title: `New task: ${t.title}`, body: t.dueAt ? `Due ${t.dueAt.slice(0, 10)}` : undefined, sourceType: 'task', sourceId: task.id, link: `/tasks/${task.id}` });
  }
  await audit(db, { tenantId: task.tenant_id, actorType: by.aiJobId ? 'ai' : 'user', actorUserId: by.userId, aiJobId: by.aiJobId, action: 'task.created', targetType: 'task', targetId: task.id, after: { title: t.title, assignee: t.assigneeEmployeeId, dueAt: t.dueAt, draft: !!t.isDraft } });
  return task;
}

export async function transitionTask(db: Db, ctx: Ctx, id: string, to: TaskStatus, d: { note?: string; evidence?: string; blocker?: string; delayReason?: string }) {
  const t = await one(db, `SELECT * FROM tasks WHERE id = $1 FOR UPDATE`, [id]);
  if (!t) throw notFound('Task');
  const isAssignee = !!ctx.employeeId && t.assignee_employee_id === ctx.employeeId;
  const isManager = hasPerm(ctx, 'tasks:manage');
  if (!isManager && !(isAssignee && ASSIGNEE_ALLOWED.has(to)) && !(hasPerm(ctx, 'tasks:write') && t.creator_user_id === ctx.userId && to === 'cancelled')) throw forbidden('You cannot change this task to that status');
  if (!TRANSITIONS[t.status as TaskStatus].includes(to)) throw conflict(`Cannot move a task from ${t.status} to ${to}`);
  if (to === 'blocked' && !d.blocker) throw badRequest('Describe the blocker');
  if (to === 'completed' && !isManager && t.status !== 'submitted_for_review' && !d.evidence && t.expected_outcome) throw badRequest('Add completion evidence for the expected outcome');
  if (t.is_draft && to !== 'cancelled' && !isManager) throw conflict('Draft tasks must be confirmed by a manager first');
  const u = await one(db, `UPDATE tasks SET status = $2, updated_at = now(), blocker = CASE WHEN $2 = 'blocked' THEN $3 ELSE blocker END,
      completion_evidence = coalesce($4, completion_evidence), delay_reason = coalesce($5, delay_reason),
      completed_at = CASE WHEN $2 = 'completed' THEN now() WHEN $2 = 'in_progress' THEN NULL ELSE completed_at END,
      cancelled_at = CASE WHEN $2 = 'cancelled' THEN now() ELSE cancelled_at END WHERE id = $1 RETURNING *`,
    [id, to, d.blocker ?? null, d.evidence ?? null, d.delayReason ?? null]);
  await taskEvent(db, t, to === 'in_progress' && ['completed', 'missed', 'cancelled'].includes(t.status) ? 'reopened' : 'status_changed', { userId: ctx.userId }, t.status, to, { note: d.note, blocker: d.blocker, evidence: d.evidence, delayReason: d.delayReason });
  await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'task.status_changed', targetType: 'task', targetId: id, before: { status: t.status }, after: { status: to }, requestId: ctx.requestId });
  if (to === 'blocked' || to === 'submitted_for_review') {
    const mgr = await one(db, `SELECT m.user_id FROM employees e JOIN employees m ON m.id = e.manager_id WHERE e.id = $1`, [t.assignee_employee_id]);
    const to2 = [mgr?.user_id, t.assigner_user_id, t.creator_user_id].filter((x): x is string => !!x && x !== ctx.userId);
    await notify(db, to2, { tenantId: ctx.tenantId, type: 'task', severity: to === 'blocked' ? 'warning' : 'info', title: `${t.title}: ${to === 'blocked' ? 'blocked' : 'submitted for review'}`, body: d.blocker ?? d.evidence, sourceType: 'task', sourceId: id, link: `/tasks/${id}` });
  }
  if (to === 'completed' && t.strategy_action_id) await db.query(`UPDATE strategy_actions SET status = 'done' WHERE id = $1`, [t.strategy_action_id]);
  return u;
}

export async function reassignTask(db: Db, ctx: Ctx, id: string, b: { assigneeEmployeeId: string; dueAt?: string | null; note?: string }) {
  const t = await one(db, `SELECT * FROM tasks WHERE id = $1 FOR UPDATE`, [id]);
  if (!t) throw notFound('Task');
  if (['completed', 'cancelled'].includes(t.status)) throw conflict(`Task is ${t.status}`);
  const e = await one(db, `SELECT id FROM employees WHERE id = $1 AND deleted_at IS NULL AND status <> 'inactive'`, [b.assigneeEmployeeId]);
  if (!e) throw badRequest('Assignee is not an active employee');
  const next = t.status === 'backlog' || t.status === 'missed' ? 'assigned' : t.status;
  const u = await one(db, `UPDATE tasks SET assignee_employee_id = $2, assigner_user_id = $3, due_at = coalesce($4, due_at), status = $5, is_draft = false, updated_at = now() WHERE id = $1 RETURNING *`,
    [id, b.assigneeEmployeeId, ctx.userId, b.dueAt ?? null, next]);
  await taskEvent(db, u, t.assignee_employee_id ? 'reassigned' : 'assigned', { userId: ctx.userId }, t.status, next, { from: t.assignee_employee_id, to: b.assigneeEmployeeId, note: b.note, dueAt: b.dueAt });
  await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'task.assigned', targetType: 'task', targetId: id, before: { assignee: t.assignee_employee_id }, after: { assignee: b.assigneeEmployeeId }, requestId: ctx.requestId });
  const uid = await employeeUser(db, b.assigneeEmployeeId);
  if (uid) await notify(db, [uid], { tenantId: ctx.tenantId, type: 'task', title: `Task assigned: ${t.title}`, sourceType: 'task', sourceId: id, link: `/tasks/${id}` });
  return u;
}

export async function taskHistory(db: Db, id: string) {
  return many(db, `SELECT te.*, u.full_name AS actor_name FROM task_events te LEFT JOIN users u ON u.id = te.actor_user_id WHERE te.task_id = $1 ORDER BY te.id`, [id]);
}

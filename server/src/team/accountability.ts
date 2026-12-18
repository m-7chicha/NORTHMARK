import { type Db, many, one } from '../db/pool.js';
import { notFound } from '../lib/errors.js';
import { audit } from '../core/audit.js';
import { notify, recipientsWith } from '../core/notify.js';
import { DEFAULT_TENANT_SETTINGS } from '../core/registry.js';
import { taskEvent } from './tasks.js';

/**
 * Deadline evaluation and missed-task thresholds. Fully server-side and reproducible from task events:
 * the count is "distinct tasks with a `missed` event in the rolling window, minus corrected or cancelled".
 * AI never decides warnings; it may only summarise evidence afterwards.
 */
const OPEN = `status NOT IN ('completed','cancelled','missed','submitted_for_review')`;

export async function evaluateDeadlines(db: Db, now = new Date()) {
  const t = await one(db, `SELECT id, settings FROM tenants`);
  const rule = { ...DEFAULT_TENANT_SETTINGS.accountability, ...(t.settings?.accountability ?? {}) };
  const overdue = await many(db, `UPDATE tasks SET status = 'overdue', updated_at = now() WHERE due_at < $1 AND is_draft = false AND ${OPEN} AND status <> 'overdue' AND status <> 'backlog'
     RETURNING id, assignee_employee_id, title, priority`, [now]);
  for (const o of overdue) {
    await taskEvent(db, o, 'overdue', { userId: null }, null, 'overdue', { at: now.toISOString() });
    if (o.priority === 'critical') {
      const who = await recipientsWith(db, 'tasks:manage');
      await notify(db, who, { tenantId: t.id, type: 'task', severity: 'critical', title: `Critical task overdue: ${o.title}`, sourceType: 'task', sourceId: o.id, link: `/tasks/${o.id}`, dedupeKey: `overdue-critical:${o.id}` });
    }
  }
  // Missed only after the grace period; overdue alone is never "missed".
  const cutoff = new Date(now.getTime() - rule.graceHours * 3600000);
  const missed = await many(db, `SELECT id, assignee_employee_id, status, title FROM tasks WHERE due_at < $1 AND is_draft = false AND assignee_employee_id IS NOT NULL
      AND status NOT IN ('completed','cancelled','missed','backlog','submitted_for_review') FOR UPDATE`, [cutoff]);
  const affected = new Set<string>();
  for (const m of missed) {
    await db.query(`UPDATE tasks SET status = 'missed', missed_at = coalesce(missed_at, $2), updated_at = now() WHERE id = $1`, [m.id, now]);
    // Unique partial index guarantees one missed event per task, even after reopen.
    const r = await db.query(`INSERT INTO task_events (tenant_id, task_id, type, from_status, to_status, actor_type, assignee_employee_id, data)
      VALUES (app_tenant(), $1, 'missed', $2, 'missed', 'system', $3, $4) ON CONFLICT DO NOTHING`, [m.id, m.status, m.assignee_employee_id, JSON.stringify({ graceHours: rule.graceHours, at: now.toISOString() })]);
    if (!r.rowCount) await taskEvent(db, m, 'status_changed', { userId: null }, m.status, 'missed', { note: 'missed again; not counted twice' });
    affected.add(m.assignee_employee_id);
  }
  for (const e of affected) await evaluateEmployee(db, e, now);
  return { overdue: overdue.length, missed: missed.length, employeesEvaluated: affected.size };
}

export async function missedInWindow(db: Db, employeeId: string, rule: typeof DEFAULT_TENANT_SETTINGS.accountability, now = new Date()) {
  const from = new Date(now.getTime() - rule.periodDays * 86400000);
  const rows = await many(db, `SELECT DISTINCT te.task_id, te.created_at FROM task_events te JOIN tasks t ON t.id = te.task_id
     WHERE te.type = 'missed' AND te.assignee_employee_id = $1 AND te.created_at BETWEEN $2 AND greatest($3::timestamptz, clock_timestamp()) AND t.status <> 'cancelled'
       AND NOT EXISTS (SELECT 1 FROM task_events c WHERE c.task_id = te.task_id AND c.type = 'missed_corrected')
     ORDER BY te.created_at`, [employeeId, from, now]);
  return { from, to: now, taskIds: rows.map((r) => r.task_id as string) };
}

export async function evaluateEmployee(db: Db, employeeId: string, now = new Date()) {
  const t = await one(db, `SELECT id, settings FROM tenants`);
  const rule = { ...DEFAULT_TENANT_SETTINGS.accountability, ...(t.settings?.accountability ?? {}) };
  const w = await missedInWindow(db, employeeId, rule, now);
  const n = w.taskIds.length;
  const emp = await one(db, `SELECT e.full_name, e.user_id, m.user_id AS manager_user_id FROM employees e LEFT JOIN employees m ON m.id = e.manager_id WHERE e.id = $1`, [employeeId]);
  const managers = [...new Set([...(await recipientsWith(db, 'tasks:manage')), ...(emp.manager_user_id ? [emp.manager_user_id] : [])])].filter((u) => u !== emp.user_id);
  if (n >= 1 && n < rule.orangeAt && emp.manager_user_id) {
    // 1–2 missed: visible to the responsible manager only; no escalation.
    await notify(db, [emp.manager_user_id], { tenantId: t.id, type: 'accountability', severity: 'info', title: `${emp.full_name} missed ${n} task(s) in ${rule.periodDays} days`, sourceType: 'employee', sourceId: employeeId, link: `/team/${employeeId}`, dedupeKey: `missed-info:${employeeId}:${n}:${w.taskIds.at(-1)}` });
  }
  const level = n >= rule.redAt ? 'red' : n >= rule.orangeAt ? 'orange' : null;
  if (!level) return { count: n, level: null };
  const existing = await one(db, `SELECT * FROM accountability_warnings WHERE employee_id = $1 AND level = $2 AND status <> 'resolved'`, [employeeId, level]);
  if (existing) {
    await db.query(`UPDATE accountability_warnings SET missed_count = $2, task_ids = $3, period_end = $4 WHERE id = $1`, [existing.id, n, w.taskIds, w.to]);
    return { count: n, level, warningId: existing.id, created: false };
  }
  const report = level === 'red' ? await taskPerformanceReport(db, employeeId, w.from, w.to) : null;
  const warn = await one(db, `INSERT INTO accountability_warnings (tenant_id, employee_id, level, rule, period_start, period_end, missed_count, task_ids, report, delivered_at)
    VALUES (app_tenant(), $1, $2, $3, $4, $5, $6, $7, $8, now()) RETURNING *`, [employeeId, level, JSON.stringify(rule), w.from, w.to, n, w.taskIds, report ? JSON.stringify(report) : null]);
  if (level === 'red') await db.query(`UPDATE accountability_warnings SET status = 'resolved', resolved_at = now(), resolution_note = 'Escalated to red alert' WHERE employee_id = $1 AND level = 'orange' AND status <> 'resolved'`, [employeeId]);
  await audit(db, { tenantId: t.id, actorType: 'system', action: `accountability.${level}_warning`, targetType: 'employee', targetId: employeeId, after: { warningId: warn.id, missed: n, rule } });
  await notify(db, managers, { tenantId: t.id, type: 'accountability', severity: level, title: `${level === 'red' ? 'RED alert' : 'Orange warning'}: ${emp.full_name} missed ${n} tasks in ${rule.periodDays} days`,
    body: level === 'red' ? 'An employee task-performance report was generated. Review the evidence and the employee\'s explanations before any decision.' : 'Review the missed tasks and blockers with the employee.',
    sourceType: 'accountability_warning', sourceId: warn.id, link: `/team/warnings/${warn.id}`, dedupeKey: `warning:${warn.id}` });
  if (emp.user_id) await notify(db, [emp.user_id], { tenantId: t.id, type: 'accountability', severity: level, title: `You have ${n} missed tasks in the last ${rule.periodDays} days`, body: 'You can add an explanation to each task or to this notice.', sourceType: 'accountability_warning', sourceId: warn.id, link: `/team/warnings/${warn.id}`, dedupeKey: `warning-emp:${warn.id}` });
  return { count: n, level, warningId: warn.id, created: true };
}

/** Evidence-based report reproducible from tasks and task events. Activity volume is not used as a productivity measure. */
export async function taskPerformanceReport(db: Db, employeeId: string, from: Date, to: Date) {
  const s = await one(db, `SELECT count(*) FILTER (WHERE te.type IN ('assigned','reassigned') AND te.assignee_employee_id = $1)::int AS assigned_events FROM task_events te WHERE te.created_at BETWEEN $2 AND $3`, [employeeId, from, to]);
  const tasks = await many(db, `SELECT id, title, status, priority, due_at, completed_at, missed_at, blocker, delay_reason FROM tasks WHERE assignee_employee_id = $1 AND (due_at BETWEEN $2 AND $3 OR completed_at BETWEEN $2 AND $3 OR missed_at BETWEEN $2 AND $3)`, [employeeId, from, to]);
  const corrected = new Set((await many(db, `SELECT task_id FROM task_events WHERE type = 'missed_corrected' AND task_id = ANY($1)`, [tasks.map((t) => t.id)])).map((r) => r.task_id));
  const due = tasks.filter((t) => t.due_at && t.status !== 'cancelled');
  const completed = tasks.filter((t) => t.status === 'completed');
  const onTime = completed.filter((t) => t.due_at && t.completed_at <= t.due_at);
  const expl = await many(db, `SELECT task_id, warning_id, body, created_at FROM employee_explanations WHERE employee_id = $1 AND created_at BETWEEN $2 AND $3`, [employeeId, from, to]);
  return {
    period: { from, to }, generatedAt: new Date().toISOString(),
    tasksDueInPeriod: due.length, completed: completed.length, completedOnTime: onTime.length,
    onTimeRatePct: due.length ? Math.round((onTime.length / due.length) * 1000) / 10 : null,
    missed: tasks.filter((t) => t.missed_at && t.status !== 'cancelled' && !corrected.has(t.id)).map((t) => ({ id: t.id, title: t.title, dueAt: t.due_at, missedAt: t.missed_at, blocker: t.blocker, delayReason: t.delay_reason })),
    blocked: tasks.filter((t) => t.status === 'blocked').length, assignmentEvents: s.assigned_events, explanations: expl,
    note: 'Generated from task events under the configured rule. It is evidence for a manager review, not a judgment.',
  };
}

export async function warningEvidence(db: Db, warningId: string) {
  const w = await one(db, `SELECT w.*, e.full_name FROM accountability_warnings w JOIN employees e ON e.id = w.employee_id WHERE w.id = $1`, [warningId]);
  if (!w) throw notFound('Warning');
  const tasks = await many(db, `SELECT t.id, t.title, t.priority, t.due_at, t.missed_at, t.status, t.blocker, t.delay_reason,
      (SELECT json_agg(json_build_object('body', x.body, 'at', x.created_at)) FROM employee_explanations x WHERE x.task_id = t.id) AS explanations,
      (SELECT json_agg(json_build_object('type', te.type, 'from', te.from_status, 'to', te.to_status, 'at', te.created_at) ORDER BY te.id) FROM task_events te WHERE te.task_id = t.id) AS events
     FROM tasks t WHERE t.id = ANY($1) ORDER BY t.due_at`, [w.task_ids]);
  const explanations = await many(db, `SELECT body, created_at FROM employee_explanations WHERE warning_id = $1`, [warningId]);
  return { warning: w, tasks, explanations, limitations: ['Counts tasks under the configured rule; does not measure effort or task difficulty'] };
}

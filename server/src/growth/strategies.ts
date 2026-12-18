import { type Db, many, one } from '../db/pool.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { audit } from '../core/audit.js';
import * as M from '../intelligence/metrics.js';
import { createTask } from '../team/tasks.js';

/** Strategy templates keyed by opportunity template. Versioned with the opportunity engine. */
const ACTION_TEMPLATES: Record<string, { title: string; description: string; offset: number }[]> = {
  reactivate_inactive_customers: [
    { title: 'Review the at-risk customer list and remove contacts that must not be contacted', description: 'Check consent and contact details', offset: 3 },
    { title: 'Draft the re-engagement message and offer', description: 'Keep any discount within the approved budget', offset: 7 },
    { title: 'Send the outreach and log responses', description: 'Use the approved channel', offset: 14 },
    { title: 'Report reactivated customers after 30 days', description: 'Compare against baseline', offset: 45 },
  ],
  bundle_frequent_pairs: [
    { title: 'Define the bundle and price', description: 'Check margin after any bundle discount', offset: 5 },
    { title: 'Set up the bundle in all sales channels', description: 'Store, online shop, staff briefing', offset: 10 },
    { title: 'Review bundle uptake after 30 days', description: 'Compare average transaction value with baseline', offset: 40 },
  ],
  improve_low_margin_items: [
    { title: 'Collect supplier quotes for low-margin items', description: 'At least two alternatives per item', offset: 7 },
    { title: 'Prepare a price proposal for approval', description: 'Show old/new price and expected margin', offset: 10 },
    { title: 'Apply approved changes and monitor volume', description: 'Track weekly units', offset: 30 },
  ],
  grow_repeat_purchases: [
    { title: 'Design a post-purchase follow-up', description: 'Thank-you, usage tips, next-purchase incentive', offset: 7 },
    { title: 'Launch follow-up for new customers', description: '', offset: 14 },
    { title: 'Measure repeat rate after 60 days', description: '', offset: 75 },
  ],
  reduce_top_expense_category: [
    { title: 'Break down current spend in this category', description: 'Identify the largest line items', offset: 5 },
    { title: 'Request competing quotes', description: '', offset: 14 },
    { title: 'Decide on changes and document savings', description: '', offset: 30 },
  ],
  customer_concentration_risk: [
    { title: 'Profile the top customer segment', description: 'Industry, size, needs', offset: 7 },
    { title: 'List 20 similar prospects', description: '', offset: 21 },
    { title: 'Start outreach to prospects', description: '', offset: 35 },
  ],
};

export async function draftStrategyFromOpportunity(db: Db, opportunityId: string, by: { userId: string | null; aiJobId: string | null }) {
  const o = await one(db, `SELECT * FROM opportunities WHERE id = $1 FOR UPDATE`, [opportunityId]);
  if (!o) throw notFound('Opportunity');
  if (!['new', 'under_review', 'accepted'].includes(o.status)) throw conflict(`Opportunity is ${o.status}`);
  const t = await one(db, `SELECT currency FROM tenants`);
  const p = await M.defaultPeriod(db);
  const baseline = p && o.kpi_key ? (await M.kpiValues(db, p))[o.kpi_key]?.value ?? null : null;
  const start = new Date(); const startDate = start.toISOString().slice(0, 10);
  const actions = ACTION_TEMPLATES[o.template_key] ?? [{ title: o.next_action, description: '', offset: 14 }];
  const end = new Date(start.getTime() + Math.max(...actions.map((a) => a.offset)) * 86400000).toISOString().slice(0, 10);
  const s = await one(db, `INSERT INTO strategies (tenant_id, opportunity_id, title, objective, kpi_key, baseline_value, baseline_period_start, baseline_period_end, baseline_captured_at,
      target_value, currency, start_date, end_date, expected_result, risks, measurement_method, created_by, ai_job_id)
    VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7, CASE WHEN $5::numeric IS NULL THEN NULL ELSE now() END, NULL, $8, $9, $10, $11, $12, $13, $14, $15) RETURNING *`,
    [o.id, o.title, o.expected_outcome, o.kpi_key, baseline, p?.from ?? null, p?.to ?? null, t.currency, startDate, end,
      o.impact_high !== null ? `Estimated ${o.impact_low}–${o.impact_high} ${o.impact_currency} (${o.impact_basis}). This is an estimate, not a result.` : 'Impact not estimated',
      o.risks, `Compare ${o.kpi_key} for an equal-length period after start against the stored baseline; correlation only.`, by.userId, by.aiJobId]);
  let i = 0;
  for (const a of actions) {
    await db.query(`INSERT INTO strategy_actions (tenant_id, strategy_id, position, title, description, due_offset_days, due_date, owner_employee_id, depends_on)
      VALUES (app_tenant(), $1, $2, $3, $4, $5, $6, $7, $8)`, [s.id, i, a.title, a.description, a.offset, new Date(start.getTime() + a.offset * 86400000).toISOString().slice(0, 10), o.owner_employee_id, i ? [i - 1] : []]);
    i++;
  }
  await db.query(`UPDATE opportunities SET status = 'converted_to_strategy', strategy_id = $2, updated_at = now() WHERE id = $1`, [o.id, s.id]);
  await db.query(`INSERT INTO opportunity_events (tenant_id, opportunity_id, from_status, to_status, actor_user_id, note) VALUES (app_tenant(), $1, $2, 'converted_to_strategy', $3, 'Strategy drafted')`, [o.id, o.status, by.userId]);
  await audit(db, { tenantId: s.tenant_id, actorType: by.aiJobId ? 'ai' : 'user', actorUserId: by.userId, aiJobId: by.aiJobId, action: 'strategy.drafted', targetType: 'strategy', targetId: s.id, after: { title: s.title, opportunityId: o.id } });
  return s;
}

/** Validate before submission: objective, actions, owners, timeline and a measurement method. */
export async function validateStrategy(db: Db, id: string) {
  const s = await one(db, `SELECT * FROM strategies WHERE id = $1`, [id]);
  if (!s) throw notFound('Strategy');
  const actions = await many(db, `SELECT * FROM strategy_actions WHERE strategy_id = $1 ORDER BY position`, [id]);
  const problems: string[] = [];
  if (!s.objective) problems.push('Objective is missing');
  if (!actions.length) problems.push('At least one action is required');
  if (actions.some((a) => !a.owner_employee_id)) problems.push('Every action needs an owner');
  if (actions.some((a) => !a.due_date)) problems.push('Every action needs a due date');
  if (!s.kpi_key || !s.measurement_method) problems.push('A KPI and measurement method are required');
  if (s.start_date && s.end_date && s.end_date < s.start_date) problems.push('End date is before start date');
  if (s.budget !== null && s.budget < 0) problems.push('Budget cannot be negative');
  return { strategy: s, actions, problems };
}

/** Start: freeze the baseline (captured before execution), create tasks from actions and notify owners. */
export async function startStrategy(db: Db, id: string, userId: string) {
  const { strategy: s, actions } = await validateStrategy(db, id);
  if (s.status !== 'approved') throw conflict('Only approved strategies can start');
  const p = await M.defaultPeriod(db);
  if (s.kpi_key && p) {
    const v = (await M.kpiValues(db, p))[s.kpi_key]?.value ?? null;
    await db.query(`UPDATE strategies SET baseline_value = $2, baseline_period_start = $3, baseline_period_end = $4, baseline_captured_at = now() WHERE id = $1`, [id, v, p.from, p.to]);
  }
  for (const a of actions) {
    if (a.task_id) continue;
    const task = await createTask(db, { title: a.title, description: a.description, expectedOutcome: `Strategy: ${s.title}`, priority: 'medium', assigneeEmployeeId: a.owner_employee_id, dueAt: `${a.due_date}T17:00:00Z`, strategyActionId: a.id }, { userId, aiJobId: null });
    await db.query(`UPDATE strategy_actions SET task_id = $2, status = 'task_created' WHERE id = $1`, [a.id, task.id]);
  }
  await db.query(`UPDATE strategies SET status = 'in_progress', updated_at = now() WHERE id = $1`, [id]);
  if (s.opportunity_id) await db.query(`UPDATE opportunities SET status = 'in_progress', updated_at = now() WHERE id = $1`, [s.opportunity_id]);
  await audit(db, { tenantId: s.tenant_id, actorType: 'user', actorUserId: userId, action: 'strategy.started', targetType: 'strategy', targetId: id, after: { tasks: actions.length } });
}

/** Immutable evaluation snapshot vs stored baseline. Never declares success without measured evidence. */
export async function evaluateStrategy(db: Db, id: string, userId: string | null) {
  const s = await one(db, `SELECT * FROM strategies WHERE id = $1`, [id]);
  if (!s) throw notFound('Strategy');
  if (!s.kpi_key) throw badRequest('Strategy has no KPI to evaluate');
  if (!['in_progress', 'completed', 'evaluated', 'paused'].includes(s.status)) throw conflict('Strategy has not started');
  const limitations: string[] = [];
  const baseDays = s.baseline_period_start ? Math.round((Date.parse(s.baseline_period_end) - Date.parse(s.baseline_period_start)) / 86400000) + 1 : 90;
  const start = s.start_date;
  const endCandidate = new Date(Date.parse(start) + (baseDays - 1) * 86400000).toISOString().slice(0, 10);
  const last = (await one(db, `SELECT max(occurred_at)::date AS d FROM transactions WHERE deleted_at IS NULL`))?.d;
  const end = last && last < endCandidate ? last : endCandidate;
  const actualDays = Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1;
  let actual: number | null = null;
  if (actualDays > 0) actual = (await M.kpiValues(db, { from: start, to: end }))[s.kpi_key]?.value ?? null;
  if (s.baseline_value === null) limitations.push('No baseline was captured before execution');
  if (actual === null) limitations.push('No data yet for the post-start period');
  if (actualDays < baseDays) limitations.push(`Post-start period (${Math.max(0, actualDays)} days) is shorter than the baseline period (${baseDays} days)`);
  const comparable = s.baseline_value !== null && actual !== null && actualDays >= baseDays * 0.9;
  if (!comparable) limitations.push('Periods are not comparable; change is shown for information only');
  const changeAbs = s.baseline_value !== null && actual !== null ? Math.round((actual - s.baseline_value) * 100) / 100 : null;
  const changePct = changeAbs !== null && s.baseline_value ? Math.round((changeAbs / Math.abs(s.baseline_value)) * 1000) / 10 : null;
  const e = await one(db, `INSERT INTO strategy_evaluations (tenant_id, strategy_id, kpi_key, baseline_value, baseline_period_start, baseline_period_end, actual_value, actual_period_start, actual_period_end,
      change_abs, change_pct, comparable, limitations, evaluated_by) VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
    [id, s.kpi_key, s.baseline_value, s.baseline_period_start, s.baseline_period_end, actual, start, end, changeAbs, changePct, comparable, limitations, userId]);
  if (s.status === 'completed' && comparable) {
    await db.query(`UPDATE strategies SET status = 'evaluated', updated_at = now() WHERE id = $1`, [id]);
    if (s.opportunity_id) await db.query(`UPDATE opportunities SET status = 'evaluated', updated_at = now() WHERE id = $1`, [s.opportunity_id]);
  }
  await audit(db, { tenantId: s.tenant_id, actorType: userId ? 'user' : 'ai', actorUserId: userId, action: 'strategy.evaluated', targetType: 'strategy', targetId: id, after: { changePct, comparable } });
  return e;
}

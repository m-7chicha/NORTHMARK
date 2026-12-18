import { type Db, many, one } from '../db/pool.js';
import { cashPosition } from '../modules/suppliers-money.js';

/**
 * General SME calculations. Invoiced revenue, collected payments, expected payments and estimates
 * are kept apart. Forecasts are labelled as estimates with their assumptions.
 */
const r1 = (n: number | null) => (n === null || !Number.isFinite(n) ? null : Math.round(n * 10) / 10);
const r0 = (n: number) => Math.round(n);

export async function receivables(db: Db) {
  const rows = await many(db, `
    SELECT i.id, i.number, i.customer_id, c.name AS customer, i.issued_on, i.due_on, i.amount::float AS amount, i.paid_amount::float AS paid,
           (i.amount - i.paid_amount)::float AS open, (current_date - i.due_on) AS days_overdue, i.status, p.name AS project
      FROM invoices i JOIN customers c ON c.id = i.customer_id LEFT JOIN projects p ON p.id = i.project_id
     WHERE i.status IN ('issued','partially_paid') AND i.amount > i.paid_amount ORDER BY i.due_on`);
  const delays = await many(db, `
    SELECT i.customer_id, round(avg(GREATEST(x.last_paid - i.due_on, 0))::numeric, 1)::float AS avg_days_late, count(*)::int AS paid_invoices
      FROM invoices i JOIN LATERAL (SELECT max(paid_on) AS last_paid FROM invoice_payments p WHERE p.invoice_id = i.id) x ON true
     WHERE i.status = 'paid' AND x.last_paid IS NOT NULL GROUP BY i.customer_id`);
  const trend = await one(db, `
    SELECT round(avg(GREATEST(x.last_paid - i.due_on, 0)) FILTER (WHERE x.last_paid >= current_date - 90)::numeric, 1)::float AS recent_days_late,
           round(avg(GREATEST(x.last_paid - i.due_on, 0)) FILTER (WHERE x.last_paid < current_date - 90 AND x.last_paid >= current_date - 180)::numeric, 1)::float AS earlier_days_late
      FROM invoices i JOIN LATERAL (SELECT max(paid_on) AS last_paid FROM invoice_payments p WHERE p.invoice_id = i.id) x ON true WHERE i.status = 'paid'`);
  const bucket = (d: number) => (d <= 0 ? 'not_due' : d <= 30 ? '1_30' : d <= 60 ? '31_60' : d <= 90 ? '61_90' : 'over_90');
  const aging: Record<string, number> = { not_due: 0, '1_30': 0, '31_60': 0, '61_90': 0, over_90: 0 };
  for (const r of rows) aging[bucket(r.days_overdue)] += r.open;
  const overdue = rows.filter((r) => r.days_overdue > 0);
  return { open: rows, total: r0(rows.reduce((s, r) => s + r.open, 0)), overdueTotal: r0(overdue.reduce((s, r) => s + r.open, 0)), overdueCount: overdue.length,
    aging: Object.fromEntries(Object.entries(aging).map(([k, v]) => [k, r0(v)])), customerDelays: delays, paymentTrend: trend };
}

/**
 * Cash forecast (estimate) over `days`: today's recorded cash position, expected customer payments
 * (open invoices moved by each client's historical delay) and known obligations (unpaid expenses,
 * supplier balances and recurring monthly costs).
 */
export async function cashForecast(db: Db, days = 60) {
  const pos = await cashPosition(db);
  const rec = await receivables(db);
  const delay = new Map(rec.customerDelays.map((d) => [d.customer_id, d.avg_days_late]));
  const today = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');
  const horizon = new Date(today.getTime() + days * 86400000);
  const inflows = rec.open.map((r) => {
    const late = delay.get(r.customer_id) ?? 0;
    const expected = new Date(Math.max(new Date(r.due_on).getTime() + late * 86400000, today.getTime()));
    return { type: 'invoice', label: `${r.customer} · ${r.number}`, amount: r.open, date: expected.toISOString().slice(0, 10), basis: late ? `due ${String(r.due_on).slice(0, 10)} + ${late} days (client's average delay)` : 'due date' };
  }).filter((x) => new Date(x.date) <= horizon);
  const unpaid = await many(db, `
    SELECT 'expense' AS type, coalesce(description, category) AS label, amount::float AS amount, greatest(due_date, current_date)::text AS date FROM expenses WHERE deleted_at IS NULL AND paid_at IS NULL AND due_date IS NOT NULL AND due_date <= current_date + $1::int
    UNION ALL SELECT 'supplier', s.name, (pu.total - pu.paid_amount)::float, greatest(coalesce(pu.due_date, pu.ordered_at::date + coalesce(s.payment_terms_days,30)), current_date)::text
      FROM purchases pu JOIN suppliers s ON s.id = pu.supplier_id WHERE pu.status <> 'cancelled' AND pu.total > pu.paid_amount AND coalesce(pu.due_date, pu.ordered_at::date + coalesce(s.payment_terms_days,30)) <= current_date + $1::int`, [days]);
  // Recurring monthly costs: the latest occurrence of each recurring expense, repeated monthly unless an unpaid future entry already exists.
  const recurring = await many(db, `SELECT DISTINCT ON (category, coalesce(description,'')) category, description, amount::float AS amount, occurred_at::date AS last FROM expenses WHERE deleted_at IS NULL AND recurring = 'monthly' ORDER BY category, coalesce(description,''), occurred_at DESC`);
  const projected = [];
  for (const r of recurring) {
    let d = new Date(new Date(r.last).getTime());
    for (let i = 0; i < 4; i++) {
      d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, Math.min(d.getUTCDate(), 28)));
      if (d <= today) continue; if (d > horizon) break;
      const iso = d.toISOString().slice(0, 10);
      if (!unpaid.some((u) => u.label === (r.description ?? r.category) && Math.abs(new Date(u.date).getTime() - d.getTime()) < 10 * 86400000))
        projected.push({ type: 'recurring', label: r.description ?? r.category, amount: r.amount, date: iso });
    }
  }
  const outflows = [...unpaid, ...projected].sort((a, b) => a.date.localeCompare(b.date));
  const weeks = [];
  let balance = pos.amount; let lowest = { balance, date: today.toISOString().slice(0, 10) };
  for (let w = 0; w < Math.ceil(days / 7); w++) {
    const s = new Date(today.getTime() + w * 7 * 86400000), e = new Date(s.getTime() + 6 * 86400000);
    const inW = (x: { date: string }) => new Date(x.date) >= s && new Date(x.date) <= e;
    const i = inflows.filter(inW).reduce((a, x) => a + x.amount, 0), o = outflows.filter(inW).reduce((a, x) => a + x.amount, 0);
    balance += i - o;
    weeks.push({ from: s.toISOString().slice(0, 10), to: e.toISOString().slice(0, 10), inflow: r0(i), outflow: r0(o), balance: r0(balance) });
    if (balance < lowest.balance) lowest = { balance, date: e.toISOString().slice(0, 10) };
  }
  return { start: pos, horizonDays: days, inflows, outflows, weeks, lowest: { balance: r0(lowest.balance), date: lowest.date },
    totals: { inflow: r0(inflows.reduce((a, x) => a + x.amount, 0)), outflow: r0(outflows.reduce((a, x) => a + x.amount, 0)) },
    confidence: pos.confidence === 'low' ? 'low' : 'medium', label: 'estimate',
    assumptions: ['Starts from the last recorded cash balance plus recorded movements since.', 'Clients pay with their historical average delay; clients without history pay on the due date.', 'Monthly recurring costs repeat at the same amount.', 'New sales not yet invoiced are not included.'] };
}

export async function projectHealth(db: Db) {
  const rows = await many(db, `
    SELECT p.*, p.contract_value::float AS contract_value, p.estimated_cost::float AS estimated_cost, c.name AS customer, s.name AS service, e.full_name AS manager, d.name AS department, sup.name AS dependency_supplier,
      coalesce((SELECT sum(amount) FROM project_costs x WHERE x.project_id = p.id),0)::float + coalesce((SELECT sum(total) FROM purchases pu WHERE pu.project_id = p.id AND pu.status <> 'cancelled'),0)::float AS actual_cost,
      (SELECT count(*)::int FROM project_milestones m WHERE m.project_id = p.id) AS milestones,
      (SELECT count(*)::int FROM project_milestones m WHERE m.project_id = p.id AND m.completed_on IS NOT NULL) AS milestones_done,
      (SELECT count(*)::int FROM project_milestones m WHERE m.project_id = p.id AND m.completed_on IS NULL AND m.due_on < current_date) AS milestones_late,
      (SELECT min(m.due_on) FROM project_milestones m WHERE m.project_id = p.id AND m.completed_on IS NULL) AS next_milestone,
      (SELECT count(*)::int FROM tasks t WHERE t.project_id = p.id AND t.status NOT IN ('completed','cancelled')) AS open_tasks,
      (SELECT count(*)::int FROM tasks t WHERE t.project_id = p.id AND t.status IN ('overdue','missed','blocked')) AS problem_tasks,
      coalesce((SELECT sum(amount) FROM invoices i WHERE i.project_id = p.id AND i.status <> 'cancelled'),0)::float AS invoiced
    FROM projects p LEFT JOIN customers c ON c.id = p.customer_id LEFT JOIN products s ON s.id = p.service_id LEFT JOIN employees e ON e.id = p.manager_employee_id
    LEFT JOIN departments d ON d.id = p.department_id LEFT JOIN suppliers sup ON sup.id = p.dependency_supplier_id
    ORDER BY (p.status = 'active') DESC, p.due_on NULLS LAST`);
  return rows.map((p) => {
    const progress = p.milestones ? p.milestones_done / p.milestones : null;
    // Estimate at completion (standard earned-value form): cost so far + budgeted cost of the work not yet done
    // (estimate × (1 − milestone progress)); never below the original estimate.
    const forecastCost = p.status === 'completed' ? p.actual_cost || p.estimated_cost
      : progress !== null ? Math.max(p.estimated_cost, p.actual_cost + p.estimated_cost * (1 - progress)) : Math.max(p.estimated_cost, p.actual_cost);
    const plannedMargin = p.contract_value ? (p.contract_value - p.estimated_cost) / p.contract_value : null;
    const forecastMargin = p.contract_value ? (p.contract_value - forecastCost) / p.contract_value : null;
    const late = p.status !== 'completed' && p.status !== 'cancelled' && p.due_on && new Date(p.due_on) < new Date();
    const schedule = p.status === 'completed' ? 'done' : late || p.milestones_late ? 'late' : p.blocker ? 'blocked' : 'on_track';
    return { ...p, progressPct: progress === null ? null : Math.round(progress * 100), forecastCost: r0(forecastCost),
      plannedMarginPct: r1(plannedMargin === null ? null : plannedMargin * 100), forecastMarginPct: r1(forecastMargin === null ? null : forecastMargin * 100),
      marginErosionPts: plannedMargin !== null && forecastMargin !== null ? r1((plannedMargin - forecastMargin) * 100) : null, schedule };
  });
}

export async function customerConcentration(db: Db, months = 6) {
  const rows = await many(db, `SELECT c.id, c.name, sum(i.amount)::float AS revenue FROM invoices i JOIN customers c ON c.id = i.customer_id
     WHERE i.status <> 'cancelled' AND i.issued_on >= current_date - ($1::int * 30) GROUP BY c.id ORDER BY revenue DESC`, [months]);
  const total = rows.reduce((s, r) => s + r.revenue, 0);
  const shares = rows.map((r) => ({ ...r, sharePct: total ? r1((r.revenue / total) * 100) : null }));
  return { total: r0(total), customers: shares, top2SharePct: total ? r1(((shares[0]?.revenue ?? 0) + (shares[1]?.revenue ?? 0)) / total * 100) : null,
    hhi: total ? Math.round(rows.reduce((s, r) => s + (r.revenue / total * 100) ** 2, 0)) : null, months };
}

export async function serviceRevenue(db: Db) {
  return many(db, `
    WITH inv AS (SELECT coalesce(p.service_id, ct.service_id) AS service_id, i.amount::float AS amount, i.issued_on FROM invoices i LEFT JOIN projects p ON p.id = i.project_id LEFT JOIN contracts ct ON ct.id = i.contract_id WHERE i.status <> 'cancelled'),
         cost AS (SELECT p.service_id, sum(x.amount)::float AS cost FROM project_costs x JOIN projects p ON p.id = x.project_id GROUP BY 1),
         val AS (SELECT service_id, sum(contract_value)::float AS value FROM projects WHERE status <> 'cancelled' GROUP BY 1)
    SELECT s.id, s.name, s.category, s.unit_price::float AS price, s.unit_cost::float AS unit_cost,
      coalesce((SELECT sum(amount) FROM inv WHERE inv.service_id = s.id AND inv.issued_on >= current_date - 180),0)::float AS revenue_6m,
      coalesce((SELECT sum(amount) FROM inv WHERE inv.service_id = s.id AND inv.issued_on >= current_date - 90),0)::float AS revenue_90d,
      coalesce((SELECT sum(amount) FROM inv WHERE inv.service_id = s.id AND inv.issued_on < current_date - 90 AND inv.issued_on >= current_date - 180),0)::float AS revenue_prev_90d,
      (SELECT count(*)::int FROM leads l WHERE l.service_id = s.id AND l.created_at >= now() - interval '90 days') AS leads_90d,
      (SELECT count(*)::int FROM leads l WHERE l.service_id = s.id AND l.created_at < now() - interval '90 days' AND l.created_at >= now() - interval '180 days') AS leads_prev_90d,
      (SELECT count(*)::int FROM projects p WHERE p.service_id = s.id AND p.status IN ('planned','active')) AS active_projects,
      cost.cost AS project_costs, val.value AS project_value,
      CASE WHEN val.value > 0 AND cost.cost IS NOT NULL THEN round(((val.value - cost.cost) / val.value * 100)::numeric, 1)::float END AS margin_pct
    FROM products s LEFT JOIN cost ON cost.service_id = s.id LEFT JOIN val ON val.service_id = s.id
    WHERE s.kind = 'service' AND s.deleted_at IS NULL ORDER BY revenue_6m DESC`);
}

export async function contractRenewals(db: Db, horizonDays = 90) {
  return many(db, `SELECT ct.*, ct.value::float AS value, c.name AS customer, s.name AS service, coalesce(ct.renewal_on, ct.ends_on) AS key_date, (coalesce(ct.renewal_on, ct.ends_on) - current_date) AS days_left
      FROM contracts ct JOIN customers c ON c.id = ct.customer_id LEFT JOIN products s ON s.id = ct.service_id
     WHERE ct.status = 'active' AND coalesce(ct.renewal_on, ct.ends_on) IS NOT NULL AND coalesce(ct.renewal_on, ct.ends_on) <= current_date + $1::int ORDER BY key_date`, [horizonDays]);
}

export async function objectiveValue(db: Db, o: any): Promise<{ value: number | null; basis: string }> {
  const q = async (sql: string) => (await one(db, sql, [o.period_start, o.period_end]))?.v ?? null;
  switch (o.metric) {
    case 'revenue': return { value: await q(`SELECT coalesce(sum(amount),0)::float v FROM invoices WHERE status <> 'cancelled' AND issued_on BETWEEN $1 AND $2`), basis: 'Invoiced in the period' };
    case 'collected_cash': return { value: await q(`SELECT coalesce(sum(amount),0)::float v FROM invoice_payments WHERE paid_on BETWEEN $1 AND $2`), basis: 'Client payments received in the period' };
    case 'new_customers': return { value: await q(`SELECT count(*)::float v FROM leads WHERE stage = 'won' AND updated_at::date BETWEEN $1 AND $2`), basis: 'Leads won in the period' };
    case 'project_on_time_pct': return { value: await q(`SELECT round((count(*) FILTER (WHERE completed_on <= due_on)::numeric / nullif(count(*),0) * 100), 1)::float v FROM projects WHERE status = 'completed' AND completed_on BETWEEN $1 AND $2`), basis: 'Projects completed by their due date' };
    case 'gross_margin_pct': return { value: await q(`SELECT round(((sum(contract_value) - sum(estimated_cost)) / nullif(sum(contract_value),0) * 100)::numeric, 1)::float v FROM projects WHERE status <> 'cancelled' AND starts_on BETWEEN $1 AND $2`), basis: 'Planned project margin for projects started in the period' };
    case 'orders': return { value: await q(`SELECT count(*)::float v FROM orders WHERE ordered_at::date BETWEEN $1 AND $2`), basis: 'Orders placed' };
    case 'delivered_orders': return { value: await q(`SELECT count(*)::float v FROM orders WHERE status = 'delivered' AND delivered_at::date BETWEEN $1 AND $2`), basis: 'Orders delivered' };
    case 'repeat_rate': return { value: null, basis: 'See Customer Intelligence' };
    default: return { value: o.current_value === null ? null : Number(o.current_value), basis: 'Entered by a person' };
  }
}

export async function objectivesProgress(db: Db) {
  const rows = await many(db, `SELECT o.*, o.target_value::float AS target_value, o.baseline_value::float AS baseline_value, d.name AS department, e.full_name AS owner FROM objectives o LEFT JOIN departments d ON d.id = o.department_id LEFT JOIN employees e ON e.id = o.owner_employee_id WHERE o.status <> 'cancelled' ORDER BY o.period_end`);
  const out = [];
  for (const o of rows) {
    const { value, basis } = await objectiveValue(db, o);
    const start = new Date(o.period_start).getTime(), end = new Date(o.period_end).getTime(), now = Math.min(Date.now(), end);
    const elapsed = end > start ? Math.max(0, Math.min(1, (now - start) / (end - start))) : 1;
    const base = o.baseline_value ?? 0;
    const expectedNow = base + (o.target_value - base) * elapsed;
    const progressPct = value === null || o.target_value === base ? null : r1(((value - base) / (o.target_value - base)) * 100);
    const gapPct = value === null || !expectedNow ? null : r1(((value - expectedNow) / Math.abs(expectedNow)) * 100);
    out.push({ ...o, current: value, basis, elapsedPct: Math.round(elapsed * 100), expectedNow: r0(expectedNow), progressPct, gapVsPlanPct: gapPct,
      status_calc: value === null ? 'unknown' : gapPct !== null && gapPct < -15 ? 'behind' : gapPct !== null && gapPct < -5 ? 'at_risk' : 'on_track' });
  }
  return out;
}

export async function keyPersonDependencies(db: Db) {
  return many(db, `SELECT bp.id, bp.name, bp.criticality, d.name AS department, e.id AS owner_id, e.full_name AS owner, cardinality(bp.backup_employee_ids) AS backups, s.name AS supplier, bp.notes
      FROM business_processes bp LEFT JOIN departments d ON d.id = bp.department_id LEFT JOIN employees e ON e.id = bp.owner_employee_id LEFT JOIN suppliers s ON s.id = bp.supplier_id
     ORDER BY bp.criticality DESC, cardinality(bp.backup_employee_ids)`);
}

export async function departmentPerformance(db: Db) {
  return many(db, `
    SELECT d.id, d.name, m.full_name AS manager,
      (SELECT count(*)::int FROM employees e WHERE e.department_id = d.id AND e.deleted_at IS NULL AND e.status = 'active') AS people,
      (SELECT count(*)::int FROM tasks t JOIN employees e ON e.id = t.assignee_employee_id WHERE e.department_id = d.id AND t.status NOT IN ('completed','cancelled','missed')) AS open_tasks,
      (SELECT count(*)::int FROM tasks t JOIN employees e ON e.id = t.assignee_employee_id WHERE e.department_id = d.id AND t.status IN ('overdue','blocked')) AS stuck_tasks,
      (SELECT count(*)::int FROM tasks t JOIN employees e ON e.id = t.assignee_employee_id WHERE e.department_id = d.id AND t.status = 'completed' AND t.completed_at >= now() - interval '30 days') AS done_30d,
      (SELECT count(*)::int FROM projects p WHERE p.department_id = d.id AND p.status = 'active') AS active_projects,
      (SELECT count(*)::int FROM objectives o WHERE o.department_id = d.id AND o.status = 'active') AS objectives
    FROM departments d LEFT JOIN employees m ON m.id = d.manager_employee_id ORDER BY d.name`);
}

export async function pipeline(db: Db) {
  return many(db, `SELECT stage, count(*)::int AS leads, coalesce(sum(value),0)::float AS value FROM leads GROUP BY stage ORDER BY array_position(ARRAY['new','qualified','proposal','negotiation','won','lost'], stage)`);
}

/**
 * Find dated obligations in uploaded documents (contracts, licences, insurance) and record them as
 * "needs verification". A person must confirm the date before it is treated as fact.
 */
const MONTHS: Record<string, number> = { janvier: 1, january: 1, février: 2, fevrier: 2, february: 2, mars: 3, march: 3, avril: 4, april: 4, mai: 5, may: 5, juin: 6, june: 6, juillet: 7, july: 7, août: 8, aout: 8, august: 8, septembre: 9, september: 9, octobre: 10, october: 10, novembre: 11, november: 11, décembre: 12, decembre: 12, december: 12 };
const KEYWORDS: [RegExp, 'contract_end' | 'renewal' | 'notice_period' | 'licence_expiry' | 'insurance' | 'tax'][] = [
  [/renouvel|renewal|reconduction|renew/i, 'renewal'], [/préavis|preavis|notice/i, 'notice_period'], [/expir|échéance|echeance|fin du contrat|end date|terminat/i, 'contract_end'],
  [/licen|agrément|agrement|permit/i, 'licence_expiry'], [/assurance|insurance/i, 'insurance'], [/impôt|impot|tax|fiscal/i, 'tax'],
];
export function findDeadlines(text: string): { kind: (typeof KEYWORDS)[number][1]; date: string; excerpt: string }[] {
  const out: { kind: (typeof KEYWORDS)[number][1]; date: string; excerpt: string }[] = [];
  const re = /(\d{1,2})[\/.\-](\d{1,2})[\/.\-](20\d{2})|(\d{1,2})\s+(janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|septembre|octobre|novembre|décembre|decembre|january|february|march|april|may|june|july|august|september|october|november|december)\s+(20\d{2})|(20\d{2})-(\d{2})-(\d{2})/gi;
  for (const m of text.matchAll(re)) {
    const [d, mo, y] = m[1] ? [+m[1], +m[2], +m[3]] : m[4] ? [+m[4], MONTHS[m[5].toLowerCase()], +m[6]] : [+m[9], +m[8], +m[7]];
    if (!mo || mo > 12 || d < 1 || d > 31) continue;
    const ctx = text.slice(Math.max(0, m.index! - 120), m.index! + m[0].length + 40);
    const kw = KEYWORDS.find(([k]) => k.test(ctx));
    if (!kw) continue;
    out.push({ kind: kw[1], date: `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`, excerpt: ctx.replace(/\s+/g, ' ').trim() });
  }
  return out;
}
export async function extractDocumentDeadlines(db: Db) {
  const docs = await many(db, `SELECT d.id, d.title, x.text FROM documents d JOIN file_extractions x ON x.file_id = d.file_id
     WHERE x.text IS NOT NULL AND NOT EXISTS (SELECT 1 FROM document_deadlines dd WHERE dd.document_id = d.id)`);
  let n = 0;
  for (const d of docs) for (const f of findDeadlines(String(d.text).slice(0, 200000))) {
    if (new Date(f.date) < new Date(Date.now() - 30 * 86400000)) continue; // past dates are history, not deadlines
    await db.query(`INSERT INTO document_deadlines (tenant_id, document_id, kind, label, due_on, source, status) VALUES (app_tenant(), $1, $2, $3, $4, 'extracted', 'needs_verification')`,
      [d.id, f.kind, `${d.title}: ${f.kind.replace('_', ' ')} — "${f.excerpt.slice(0, 140)}"`, f.date]);
    n++;
  }
  return n;
}

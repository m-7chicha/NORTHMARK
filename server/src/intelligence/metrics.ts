import { type Db, many, one } from '../db/pool.js';

/**
 * Deterministic business metrics over canonical, tenant-scoped records. Every result carries
 * its period, coverage and limitations so callers can label it "calculated" and never overstate it.
 */
export interface Period { from: string; to: string } // inclusive dates YYYY-MM-DD

const round = (n: number | null | undefined, d = 2) => (n === null || n === undefined || !Number.isFinite(n) ? null : Math.round(n * 10 ** d) / 10 ** d);
const pct = (a: number | null, b: number | null) => (a === null || b === null || b === 0 ? null : round(((a - b) / Math.abs(b)) * 100, 1));

export function priorPeriod(p: Period): Period {
  const from = new Date(p.from + 'T00:00:00Z'); const to = new Date(p.to + 'T00:00:00Z');
  const days = Math.round((to.getTime() - from.getTime()) / 86400000) + 1;
  const pto = new Date(from.getTime() - 86400000); const pfrom = new Date(pto.getTime() - (days - 1) * 86400000);
  return { from: pfrom.toISOString().slice(0, 10), to: pto.toISOString().slice(0, 10) };
}

/** Default analysis window: the last 90 days ending at the latest transaction (not "today", so stale data is still analysable). */
export async function defaultPeriod(db: Db, days = 90): Promise<Period | null> {
  const r = await one(db, `SELECT max(occurred_at)::date AS last FROM transactions WHERE deleted_at IS NULL`);
  if (!r?.last) return null;
  const to = new Date(r.last + 'T00:00:00Z');
  return { from: new Date(to.getTime() - (days - 1) * 86400000).toISOString().slice(0, 10), to: r.last };
}

export async function freshness(db: Db) {
  return one(db, `SELECT (SELECT max(occurred_at) FROM transactions WHERE deleted_at IS NULL) AS last_transaction,
    (SELECT max(imported_at) FROM datasets) AS last_import, (SELECT max(last_success_at) FROM integration_connections) AS last_sync,
    (SELECT count(*)::int FROM transactions WHERE deleted_at IS NULL) AS transactions`);
}

export async function revenueSummary(db: Db, p: Period, branchId: string | null = null) {
  const q = (per: Period) => one(db,
    `SELECT coalesce(sum(total_amount),0)::float AS revenue, count(*)::int AS transactions, count(DISTINCT customer_id)::int AS customers,
            count(DISTINCT occurred_at::date)::int AS active_days, array_agg(DISTINCT currency) AS currencies
       FROM transactions WHERE deleted_at IS NULL AND occurred_at::date BETWEEN $1 AND $2 AND ($3::uuid IS NULL OR branch_id = $3)`, [per.from, per.to, branchId]);
  const cur = await q(p); const prev = await q(priorPeriod(p));
  const monthly = await many(db,
    `SELECT to_char(date_trunc('month', occurred_at), 'YYYY-MM') AS month, sum(total_amount)::float AS revenue, count(*)::int AS transactions
       FROM transactions WHERE deleted_at IS NULL AND ($1::uuid IS NULL OR branch_id = $1) GROUP BY 1 ORDER BY 1`, [branchId]);
  const byChannel = await many(db, `SELECT coalesce(channel,'unspecified') AS channel, sum(total_amount)::float AS revenue, count(*)::int AS transactions
       FROM transactions WHERE deleted_at IS NULL AND occurred_at::date BETWEEN $1 AND $2 GROUP BY 1 ORDER BY 2 DESC`, [p.from, p.to]);
  const byBranch = await many(db, `SELECT coalesce(b.name, 'unassigned') AS branch, sum(t.total_amount)::float AS revenue, count(*)::int AS transactions
       FROM transactions t LEFT JOIN branches b ON b.id = t.branch_id WHERE t.deleted_at IS NULL AND t.occurred_at::date BETWEEN $1 AND $2 GROUP BY 1 ORDER BY 2 DESC`, [p.from, p.to]);
  const limitations: string[] = [];
  if ((cur.currencies?.filter(Boolean).length ?? 0) > 1) limitations.push(`Mixed currencies (${cur.currencies.join(', ')}) summed without conversion`);
  if (!prev.transactions) limitations.push('No data in the prior period; change cannot be computed');
  return {
    period: p, prior: priorPeriod(p),
    revenue: round(cur.revenue), transactions: cur.transactions, customers: cur.customers, activeDays: cur.active_days,
    avgOrderValue: cur.transactions ? round(cur.revenue / cur.transactions) : null,
    priorRevenue: prev.transactions ? round(prev.revenue) : null,
    revenueChangePct: prev.transactions ? pct(cur.revenue, prev.revenue) : null,
    monthly, byChannel, byBranch, anomalies: monthlyAnomalies(monthly), limitations,
  };
}

/** Flag months deviating > 2σ from the trailing mean (needs ≥ 6 months of history). */
export function monthlyAnomalies(monthly: { month: string; revenue: number }[]) {
  const out: { month: string; revenue: number; expected: number; deviationPct: number }[] = [];
  for (let i = 6; i < monthly.length; i++) {
    const w = monthly.slice(i - 6, i).map((m) => m.revenue);
    const mean = w.reduce((a, b) => a + b, 0) / w.length;
    const sd = Math.sqrt(w.reduce((a, b) => a + (b - mean) ** 2, 0) / w.length);
    if (sd > 0 && Math.abs(monthly[i].revenue - mean) > 2 * sd) out.push({ month: monthly[i].month, revenue: round(monthly[i].revenue)!, expected: round(mean)!, deviationPct: pct(monthly[i].revenue, mean)! });
  }
  return out;
}

export async function costSummary(db: Db, p: Period) {
  const exp = await one(db, `SELECT coalesce(sum(amount),0)::float AS total, count(*)::int AS n FROM expenses WHERE deleted_at IS NULL AND occurred_at::date BETWEEN $1 AND $2`, [p.from, p.to]);
  const prev = priorPeriod(p);
  const expPrev = await one(db, `SELECT coalesce(sum(amount),0)::float AS total, count(*)::int AS n FROM expenses WHERE deleted_at IS NULL AND occurred_at::date BETWEEN $1 AND $2`, [prev.from, prev.to]);
  const byCategory = await many(db, `SELECT coalesce(category,'uncategorised') AS category, sum(amount)::float AS total, count(*)::int AS n
     FROM expenses WHERE deleted_at IS NULL AND occurred_at::date BETWEEN $1 AND $2 GROUP BY 1 ORDER BY 2 DESC`, [p.from, p.to]);
  // Gross margin only from lines with a known cost (line cost, else product cost).
  const gm = await one(db, `SELECT coalesce(sum(l.line_total),0)::float AS revenue_all,
      coalesce(sum(l.line_total) FILTER (WHERE coalesce(l.unit_cost, pr.unit_cost) IS NOT NULL),0)::float AS revenue_costed,
      coalesce(sum(coalesce(l.unit_cost, pr.unit_cost) * l.quantity) FILTER (WHERE coalesce(l.unit_cost, pr.unit_cost) IS NOT NULL),0)::float AS cogs
     FROM transaction_lines l JOIN transactions t ON t.id = l.transaction_id LEFT JOIN products pr ON pr.id = l.product_id
    WHERE t.deleted_at IS NULL AND t.occurred_at::date BETWEEN $1 AND $2`, [p.from, p.to]);
  const coverage = gm.revenue_all ? gm.revenue_costed / gm.revenue_all : 0;
  const limitations: string[] = [];
  if (coverage < 0.8) limitations.push(`Cost known for only ${Math.round(coverage * 100)}% of sales value; margin covers that subset`);
  if (!exp.n) limitations.push('No expense records in this period');
  return {
    period: p, expenses: round(exp.total), expenseCount: exp.n, priorExpenses: expPrev.n ? round(expPrev.total) : null,
    expenseChangePct: expPrev.n ? pct(exp.total, expPrev.total) : null, byCategory,
    grossMarginPct: gm.revenue_costed ? round(((gm.revenue_costed - gm.cogs) / gm.revenue_costed) * 100, 1) : null,
    grossProfit: gm.revenue_costed ? round(gm.revenue_costed - gm.cogs) : null,
    costCoveragePct: round(coverage * 100, 1), limitations,
  };
}

export async function customerMetrics(db: Db, p: Period, inactivityDays = 120) {
  const base = await one(db, `WITH c AS (SELECT customer_id, count(*) n, sum(total_amount) v FROM transactions
       WHERE deleted_at IS NULL AND customer_id IS NOT NULL AND occurred_at::date BETWEEN $1 AND $2 GROUP BY 1)
     SELECT count(*)::int AS active, count(*) FILTER (WHERE n > 1)::int AS repeat, coalesce(sum(v),0)::float AS revenue,
            (SELECT count(*)::int FROM transactions WHERE deleted_at IS NULL AND customer_id IS NULL AND occurred_at::date BETWEEN $1 AND $2) AS anonymous
       FROM c`, [p.from, p.to]);
  const top = await many(db, `SELECT c.id, c.name, sum(t.total_amount)::float AS revenue, count(*)::int AS transactions, max(t.occurred_at) AS last_purchase
     FROM transactions t JOIN customers c ON c.id = t.customer_id WHERE t.deleted_at IS NULL AND t.occurred_at::date BETWEEN $1 AND $2
     GROUP BY c.id ORDER BY 3 DESC LIMIT 10`, [p.from, p.to]);
  const atRisk = await many(db, `SELECT c.id, c.name, c.email, count(*)::int AS transactions, sum(t.total_amount)::float AS lifetime_value, max(t.occurred_at)::date AS last_purchase,
       ($1::date - max(t.occurred_at)::date) AS days_inactive
     FROM transactions t JOIN customers c ON c.id = t.customer_id WHERE t.deleted_at IS NULL AND c.deleted_at IS NULL
     GROUP BY c.id HAVING count(*) >= 2 AND max(t.occurred_at)::date < $1::date - $2::int ORDER BY sum(t.total_amount) DESC LIMIT 200`, [p.to, inactivityDays]);
  const segments = await many(db, `WITH c AS (SELECT customer_id, count(*) n, sum(total_amount) v, max(occurred_at)::date last FROM transactions
       WHERE deleted_at IS NULL AND customer_id IS NOT NULL GROUP BY 1)
     SELECT CASE WHEN last >= $1::date - 90 AND n >= 3 THEN 'loyal' WHEN last >= $1::date - 90 AND n < 3 THEN 'recent'
                 WHEN last < $1::date - $2::int AND n >= 2 THEN 'at_risk' WHEN last < $1::date - $2::int THEN 'lapsed' ELSE 'occasional' END AS segment,
            count(*)::int AS customers, sum(v)::float AS revenue FROM c GROUP BY 1 ORDER BY 2 DESC`, [p.to, inactivityDays]);
  const limitations: string[] = [];
  const total = base.revenue + 0;
  if (base.anonymous) limitations.push(`${base.anonymous} transactions have no identified customer and are excluded`);
  const history = await one(db, `SELECT (max(occurred_at)::date - min(occurred_at)::date) AS days FROM transactions WHERE deleted_at IS NULL`);
  const sufficient = (history?.days ?? 0) >= 60 && base.active >= 10;
  if (!sufficient) limitations.push('Less than 60 days of history or fewer than 10 identified customers — purchase patterns are not reliable');
  return {
    period: p, activeCustomers: base.active, repeatCustomers: base.repeat,
    repeatRatePct: base.active ? round((base.repeat / base.active) * 100, 1) : null,
    revenuePerCustomer: base.active ? round(total / base.active) : null,
    topCustomers: top, topCustomerSharePct: top.length && total ? round((top[0].revenue / total) * 100, 1) : null,
    top3SharePct: total ? round((top.slice(0, 3).reduce((s, c) => s + c.revenue, 0) / total) * 100, 1) : null,
    atRisk, segments, inactivityDays, sufficientHistory: sufficient, limitations,
  };
}

export async function productMetrics(db: Db, p: Period, minSupport = 3) {
  const perf = await many(db, `SELECT pr.id, pr.name, pr.sku, pr.category, pr.kind, sum(l.quantity)::float AS units, sum(l.line_total)::float AS revenue,
       count(DISTINCT l.transaction_id)::int AS orders,
       CASE WHEN bool_and(coalesce(l.unit_cost, pr.unit_cost) IS NOT NULL) THEN sum(l.line_total - coalesce(l.unit_cost, pr.unit_cost) * l.quantity)::float END AS gross_profit
     FROM transaction_lines l JOIN transactions t ON t.id = l.transaction_id JOIN products pr ON pr.id = l.product_id
    WHERE t.deleted_at IS NULL AND t.occurred_at::date BETWEEN $1 AND $2 GROUP BY pr.id ORDER BY revenue DESC`, [p.from, p.to]);
  const total = perf.reduce((s, r) => s + (r.revenue ?? 0), 0);
  for (const r of perf) {
    r.revenue_share_pct = total ? round((r.revenue / total) * 100, 1) : null;
    r.margin_pct = r.gross_profit !== null && r.revenue ? round((r.gross_profit / r.revenue) * 100, 1) : null;
  }
  // Co-occurrence of products in the same transaction, with per-product order counts computed once.
  const pairs = await many(db, `WITH pl AS (SELECT DISTINCT l.transaction_id, l.product_id FROM transaction_lines l JOIN transactions t ON t.id = l.transaction_id
        WHERE t.deleted_at IS NULL AND l.product_id IS NOT NULL AND t.occurred_at::date BETWEEN $1 AND $2),
      po AS (SELECT product_id, count(*)::int AS orders FROM pl GROUP BY 1),
      pr AS (SELECT a.product_id AS a_id, b.product_id AS b_id, count(*)::int AS together FROM pl a JOIN pl b ON a.transaction_id = b.transaction_id AND a.product_id < b.product_id GROUP BY 1, 2 HAVING count(*) >= $3)
    SELECT pr.a_id, pa.name AS a_name, pr.b_id, pb.name AS b_name, pr.together, oa.orders AS a_orders, ob.orders AS b_orders
      FROM pr JOIN products pa ON pa.id = pr.a_id JOIN products pb ON pb.id = pr.b_id JOIN po oa ON oa.product_id = pr.a_id JOIN po ob ON ob.product_id = pr.b_id
     ORDER BY pr.together DESC LIMIT 20`, [p.from, p.to, minSupport]);
  const multiLine = await one(db, `SELECT count(*) FILTER (WHERE n > 1)::int AS multi, count(*)::int AS all FROM (SELECT transaction_id, count(*) n FROM transaction_lines l JOIN transactions t ON t.id = l.transaction_id
    WHERE t.deleted_at IS NULL AND t.occurred_at::date BETWEEN $1 AND $2 GROUP BY 1) x`, [p.from, p.to]);
  const limitations: string[] = [];
  if (perf.some((r) => r.gross_profit === null)) limitations.push('Some items have no cost data; their margin is unknown');
  if (!multiLine.multi) limitations.push('No multi-item transactions; product combinations cannot be analysed');
  return { period: p, products: perf, totalRevenue: round(total), pairs, multiItemShare: multiLine.all ? round((multiLine.multi / multiLine.all) * 100, 1) : null, limitations };
}

export async function dataQuality(db: Db) {
  const q = async (sql: string) => (await one(db, sql)).n as number;
  const counts = {
    transactions: await q(`SELECT count(*)::int n FROM transactions WHERE deleted_at IS NULL`),
    customers: await q(`SELECT count(*)::int n FROM customers WHERE deleted_at IS NULL`),
    products: await q(`SELECT count(*)::int n FROM products WHERE deleted_at IS NULL`),
    expenses: await q(`SELECT count(*)::int n FROM expenses WHERE deleted_at IS NULL`),
    suppliers: await q(`SELECT count(*)::int n FROM suppliers WHERE deleted_at IS NULL`),
    documents: await q(`SELECT count(*)::int n FROM documents`),
  };
  const issues = [
    { key: 'tx_without_customer', label: 'Transactions without an identified customer', count: await q(`SELECT count(*)::int n FROM transactions WHERE deleted_at IS NULL AND customer_id IS NULL`), of: counts.transactions },
    { key: 'products_without_cost', label: 'Products without a unit cost', count: await q(`SELECT count(*)::int n FROM products WHERE deleted_at IS NULL AND unit_cost IS NULL`), of: counts.products },
    { key: 'customers_without_contact', label: 'Customers without email or phone', count: await q(`SELECT count(*)::int n FROM customers WHERE deleted_at IS NULL AND email IS NULL AND phone IS NULL`), of: counts.customers },
    { key: 'possible_duplicate_customers', label: 'Customers sharing the same name', count: await q(`SELECT coalesce(sum(n - 1),0)::int n FROM (SELECT lower(name), count(*) n FROM customers WHERE deleted_at IS NULL GROUP BY 1 HAVING count(*) > 1) x`), of: counts.customers },
    { key: 'uncategorised_expenses', label: 'Expenses without a category', count: await q(`SELECT count(*)::int n FROM expenses WHERE deleted_at IS NULL AND category IS NULL`), of: counts.expenses },
    { key: 'tx_unassigned_branch', label: 'Transactions not linked to a branch', count: await q(`SELECT count(*)::int n FROM transactions WHERE deleted_at IS NULL AND branch_id IS NULL AND EXISTS (SELECT 1 FROM branches)`), of: counts.transactions },
  ].map((i) => ({ ...i, pct: i.of ? round((i.count / i.of) * 100, 1) : null }));
  const unmatchedBranches = await many(db, `SELECT original->>'branch' AS name, count(*)::int AS n FROM transactions WHERE deleted_at IS NULL AND branch_id IS NULL AND original->>'branch' IS NOT NULL GROUP BY 1 ORDER BY 2 DESC LIMIT 20`);
  const intake = await many(db, `SELECT status, count(*)::int n FROM uploaded_files WHERE deleted_at IS NULL GROUP BY 1`);
  const fresh = await freshness(db);
  const filled = issues.filter((i) => i.of).map((i) => 1 - i.count / i.of);
  return { counts, issues, unmatchedBranches, intake, freshness: fresh, score: filled.length ? Math.round((filled.reduce((a, b) => a + b, 0) / filled.length) * 100) : null };
}

/** KPI values for a period. Values are null (not zero) when the data needed is absent. */
/** KPI values for a period with one aggregate query. Values are null (not zero) when the data needed is absent. */
export async function kpiValues(db: Db, p: Period): Promise<Record<string, { value: number | null; coverage: Record<string, unknown> }>> {
  const r = await one(db, `
    WITH t AS (SELECT id, customer_id, total_amount FROM transactions WHERE deleted_at IS NULL AND occurred_at::date BETWEEN $1 AND $2),
         c AS (SELECT customer_id, count(*) n FROM t WHERE customer_id IS NOT NULL GROUP BY 1),
         l AS (SELECT l.line_total, coalesce(l.unit_cost, pr.unit_cost) AS cost, l.quantity FROM transaction_lines l JOIN t ON t.id = l.transaction_id LEFT JOIN products pr ON pr.id = l.product_id)
    SELECT (SELECT count(*)::int FROM t) AS tx, (SELECT coalesce(sum(total_amount),0)::float FROM t) AS revenue,
           (SELECT count(*)::int FROM c) AS active, (SELECT count(*)::int FROM c WHERE n > 1) AS repeat,
           (SELECT coalesce(sum(line_total),0)::float FROM l) AS line_rev, (SELECT coalesce(sum(line_total) FILTER (WHERE cost IS NOT NULL),0)::float FROM l) AS costed_rev,
           (SELECT coalesce(sum(cost * quantity) FILTER (WHERE cost IS NOT NULL),0)::float FROM l) AS cogs,
           (SELECT count(*)::int FROM expenses WHERE deleted_at IS NULL AND occurred_at::date BETWEEN $1 AND $2) AS exp_n,
           (SELECT coalesce(sum(amount),0)::float FROM expenses WHERE deleted_at IS NULL AND occurred_at::date BETWEEN $1 AND $2) AS exp`, [p.from, p.to]);
  const coverage = r.line_rev ? r.costed_rev / r.line_rev : 0;
  return {
    revenue: { value: r.tx ? round(r.revenue) : null, coverage: { transactions: r.tx } },
    transactions: { value: r.tx || null, coverage: {} },
    avg_order_value: { value: r.tx ? round(r.revenue / r.tx) : null, coverage: { transactions: r.tx } },
    active_customers: { value: r.active || null, coverage: {} },
    repeat_rate: { value: r.active ? round((r.repeat / r.active) * 100, 1) : null, coverage: { activeCustomers: r.active } },
    gross_margin_pct: { value: r.costed_rev ? round(((r.costed_rev - r.cogs) / r.costed_rev) * 100, 1) : null, coverage: { costCoveragePct: round(coverage * 100, 1) } },
    expenses: { value: r.exp_n ? round(r.exp) : null, coverage: { records: r.exp_n } },
  };
}

/** Stored KPI snapshot for an exact period (written by the refresh job), or live values when none exists. */
export async function kpiSnapshot(db: Db, p: Period) {
  const rows = await many(db, `SELECT kpi_key, value, coverage FROM kpi_observations WHERE period_start = $1 AND period_end = $2 AND branch_id IS NULL AND computed_at > (SELECT coalesce(max(imported_at), 'epoch') FROM datasets)`, [p.from, p.to]);
  if (rows.length >= 7) return Object.fromEntries(rows.map((r) => [r.kpi_key, { value: r.value, coverage: r.coverage }])) as Awaited<ReturnType<typeof kpiValues>>;
  return kpiValues(db, p);
}

export async function storeKpis(db: Db, p: Period) {
  const vals = await kpiValues(db, p);
  for (const [key, v] of Object.entries(vals)) {
    await db.query(`INSERT INTO kpi_observations (tenant_id, kpi_key, kpi_version, period_start, period_end, value, coverage, computed_at)
      VALUES (app_tenant(), $1, 1, $2, $3, $4, $5, now())
      ON CONFLICT (tenant_id, kpi_key, kpi_version, period_start, period_end, coalesce(branch_id, '00000000-0000-0000-0000-000000000000'::uuid))
      DO UPDATE SET value = EXCLUDED.value, coverage = EXCLUDED.coverage, computed_at = now()`, [key, p.from, p.to, v.value, JSON.stringify(v.coverage)]);
  }
  return vals;
}

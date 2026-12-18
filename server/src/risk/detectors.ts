import { type Db, many, one } from '../db/pool.js';
import type { Profile } from '../core/registry.js';
import type { EvidenceInput } from '../ai/orchestrator.js';
import { expiringBatches, stockLevels, supplierPriceChanges, supplierScorecard } from '../ops/stock.js';
import { campaignTrend, codReconciliation, deliveryPerformance, lastDays, orderAnomalies, orderSources, productProfitability, profitability } from '../ops/commerce.js';
import { cashForecast, customerConcentration, keyPersonDependencies, objectivesProgress, projectHealth, receivables } from '../ops/company.js';
import { cashPosition, upcomingObligations } from '../modules/suppliers-money.js';
import type { DataCheck, Detection, DetectorFn, DetectorResult, RiskSettings } from './engine.js';

/**
 * Risk detectors. Each one: checks that its data exists (validation), looks for a pattern against the
 * business's own baseline (identification), sets likelihood and impact on the 1–5 scale with its reason
 * (assessment), and explains what to do. Detectors never accuse anyone: discrepancies and anomalies are
 * flagged for a person to verify.
 */
const fmt = (n: number, cur: string) => `${Math.round(n).toLocaleString('fr-FR')} ${cur}`;
const calc = (label: string, calculation: unknown, period?: { from: string; to: string }): EvidenceInput => ({ kind: 'calculation', evidenceClass: 'calculated', label, calculation, periodStart: period?.from, periodEnd: period?.to });
const rec = (label: string, refType: string, refId: string): EvidenceInput => ({ kind: 'record', evidenceClass: 'verified_internal', label, refType, refId });
const res = (detector: string, ran: boolean, detections: Detection[], checks: DataCheck[] = []): DetectorResult => ({ detector, ran, detections, checks });
const scale = (v: number, steps: [number, number][]) => { for (const [min, out] of steps) if (v >= min) return out; return 1; };

// ============================== shared ==============================

const stockRisks = (category: { low: string; slow: string }, leadDefault = 7): DetectorFn => async function stock(db, s) {
  const items = await stockLevels(db, { slowDays: s.shop.slowMoverDays, coverDays: s.shop.minStockDaysCover });
  const tracked = items.filter((i) => i.tracked);
  if (!tracked.length) return res('stock', false, [], [{ area: 'Stock', status: 'missing', note: 'No stock movements recorded yet, so stock risks cannot be assessed.' }]);
  const rev30 = tracked.reduce((a, i) => a + i.sold_30 * (i.price ?? 0), 0);
  const totalValue = tracked.reduce((a, i) => a + (i.stockValue ?? 0), 0);
  const suppliers = new Map((await supplierScorecard(db)).map((x) => [x.id, x]));
  const out: Detection[] = [];
  for (const i of tracked) {
    const lead = (i.supplier_id && suppliers.get(i.supplier_id)?.lead_time_days) || leadDefault;
    const share = rev30 > 0 ? (i.sold_30 * (i.price ?? 0)) / rev30 : 0;
    const shortBeforeRestock = i.daysCover !== null && i.daysCover < lead;
    if ((i.flags.includes('low_stock') || i.flags.includes('out_of_stock') || shortBeforeRestock) && i.sold_30 > 0) {
      // A shortfall is likely when it comes within a week and before the next delivery; with a week or more to act it is possible.
      const L = i.qty <= 0 ? 5 : i.daysCover !== null && i.daysCover < 3 ? 5 : i.daysCover !== null && i.daysCover < Math.min(lead, 7) ? 4 : 3;
      const I = scale(share, [[0.1, 4], [0.04, 3], [0, 2]]);
      out.push({ key: `stock_low:${i.id}`, detector: 'stock', category: category.low, module: 'stock',
        title: i.qty <= 0 ? `${i.name} is out of stock` : `${i.name} may run out in ${i.daysCover ?? '?'} days`,
        description: `${i.qty} left; about ${i.perDay} sold per day over the last 30 days${i.min_stock !== null ? ` (minimum set at ${i.min_stock})` : ''}. ${shortBeforeRestock ? `Restocking usually takes ${lead} days.` : ''}`.trim(),
        likelihood: L, impact: I, confidence: 'high', evidenceClass: i.qty <= 0 ? 'observed' : 'estimate',
        potentialImpact: `Lost sales of about ${fmt(i.perDay * (i.price ?? 0), s.currency)} per day without stock (${Math.round(share * 100)}% of product sales in 30 days).`,
        exposure: Math.round(i.perDay * (i.price ?? 0) * lead), recommendedAction: `Check the shelf and order about ${i.reorderQty ?? Math.ceil(i.perDay * 30)} units${i.supplier ? ` from ${i.supplier}` : ''}.`,
        limitations: ['Demand is the average of the last 30 days; seasonality is not modelled.'], ref: { type: 'product', id: i.id },
        data: { qty: i.qty, perDay: i.perDay, daysCover: i.daysCover, leadTime: lead, sharePct: Math.round(share * 1000) / 10 },
        evidence: [rec(`${i.name}: ${i.qty} in stock`, 'product', i.id), calc('Units sold in the last 30 days ÷ 30', { sold30: i.sold_30, perDay: i.perDay, daysCover: i.daysCover })] });
    }
    if (i.flags.includes('slow_moving') && (i.stockValue ?? 0) > 0) {
      const I = totalValue > 0 ? scale((i.stockValue ?? 0) / totalValue, [[0.1, 3], [0.03, 2], [0, 1]]) : 2;
      out.push({ key: `stock_slow:${i.id}`, detector: 'stock', category: category.slow, module: 'stock',
        title: `${i.name} has not sold for ${i.idleDays} days`, description: `${i.qty} units (${fmt(i.stockValue ?? 0, s.currency)} at cost) are sitting in stock.`,
        likelihood: 3, impact: I, confidence: 'high', evidenceClass: 'observed', potentialImpact: `${fmt(i.stockValue ?? 0, s.currency)} of cash tied up; risk of damage or expiry.`, exposure: i.stockValue,
        recommendedAction: 'Review the price or visibility, bundle it with a best-seller, and pause reordering.', ref: { type: 'product', id: i.id },
        evidence: [rec(`${i.name}: last sale ${i.last_sale_at ? String(i.last_sale_at).slice(0, 10) : 'never recorded'}`, 'product', i.id), calc('Quantity × purchase cost', { qty: i.qty, cost: i.cost })] });
    }
  }
  return res('stock', true, out, [{ area: 'Stock', status: tracked.some((i) => i.cost === null) ? 'partial' : 'ok', note: `${tracked.length} products tracked; ${tracked.filter((i) => i.cost === null).length} without purchase cost.` }]);
};

const supplierRisks = (category: string): DetectorFn => async function supplier(db, s) {
  const [changes, cards] = await Promise.all([supplierPriceChanges(db, 5), supplierScorecard(db)]);
  if (!cards.some((c) => c.purchases > 0)) return res('supplier', false, [], [{ area: 'Suppliers', status: 'missing', note: 'No purchases recorded, so supplier risks cannot be assessed.' }]);
  const out: Detection[] = [];
  for (const c of changes.filter((x) => x.change_pct > 0)) {
    const drop = (c.marginBefore ?? 0) - (c.marginAfter ?? 0);
    out.push({ key: `supplier_price:${c.product_id}:${c.supplier_id}`, detector: 'supplier', category, module: 'suppliers',
      title: `${c.supplier} raised the cost of ${c.product} by ${c.change_pct}%`, description: `Purchase cost went from ${fmt(c.prev_cost, s.currency)} to ${fmt(c.cost, s.currency)}. ${c.price ? `Margin at the current selling price falls from ${c.marginBefore}% to ${c.marginAfter}%.` : 'No selling price is set, so the margin effect is unknown.'}`,
      likelihood: 4, impact: c.price ? scale(drop, [[10, 4], [5, 3], [0, 2]]) : null, confidence: c.price ? 'high' : 'preliminary', evidenceClass: 'observed',
      potentialImpact: c.price ? `Margin down ${Math.round(drop * 10) / 10} points on every unit bought at the new cost.` : 'Unknown until a selling price is recorded.',
      recommendedAction: 'Compare offers from other suppliers, negotiate, or adjust the selling price.', ref: { type: 'product', id: c.product_id },
      evidence: [calc('Current purchase cost vs the cost before the change, same supplier', { before: c.prev_cost, beforeDate: c.prev_at, now: c.cost, changedOn: c.changed_at, latestPurchase: c.ordered_at, price: c.price })] });
  }
  const total = cards.reduce((a, c) => a + c.spend, 0);
  for (const c of cards) {
    if (c.spend_share_pct !== null && c.spend_share_pct >= 60 && cards.filter((x) => x.purchases > 0).length >= 1) out.push({ key: `supplier_dependency:${c.id}`, detector: 'supplier', category, module: 'suppliers',
      title: `${c.spend_share_pct}% of purchases come from ${c.name}`, description: `${c.name} supplies ${c.products} products. If they stop or delay deliveries, a large part of the range is affected.`,
      likelihood: 2, impact: 4, confidence: 'medium', evidenceClass: 'calculated', potentialImpact: 'Supply interruption for most of the range.', recommendedAction: 'Identify at least one alternative supplier for the most important products.',
      ref: { type: 'supplier', id: c.id }, evidence: [rec(c.name, 'supplier', c.id), calc('Supplier purchases ÷ all purchases, last 180 days', { supplier: c.spend, all: total })] });
    if (c.deliveries_with_date >= 3 && c.late_deliveries / c.deliveries_with_date >= 0.3) out.push({ key: `supplier_late:${c.id}`, detector: 'supplier', category, module: 'suppliers',
      title: `${c.name} delivered late ${c.late_deliveries} times out of ${c.deliveries_with_date}`, description: `Average delay ${c.avg_delay_days ?? 0} days after the expected date.`,
      likelihood: 3, impact: c.spend_share_pct !== null && c.spend_share_pct >= 25 ? 3 : 2, confidence: 'medium', evidenceClass: 'observed', potentialImpact: 'Stock gaps and lost sales while waiting for deliveries.',
      recommendedAction: 'Order earlier from this supplier or move urgent products to a more reliable one.', ref: { type: 'supplier', id: c.id },
      evidence: [rec(c.name, 'supplier', c.id), calc('Received date later than expected date', { late: c.late_deliveries, total: c.deliveries_with_date, avgDelay: c.avg_delay_days })] });
  }
  return res('supplier', true, out);
};

const complaintRisks = (category: string): DetectorFn => async function complaints(db) {
  const rows = await many(db, `SELECT f.product_id, p.name, count(*)::int AS n, array_agg(f.id) AS ids FROM customer_feedback f JOIN products p ON p.id = f.product_id
     WHERE f.kind IN ('complaint','refund','return') AND f.occurred_at >= now() - interval '45 days' GROUP BY 1,2 HAVING count(*) >= 3 ORDER BY 3 DESC`);
  const any = await one(db, `SELECT count(*)::int n FROM customer_feedback`);
  return res('complaints', any.n > 0, rows.map((r) => ({ key: `complaints:${r.product_id}`, detector: 'complaints', category, module: 'customers',
    title: `${r.n} complaints or returns about ${r.name} in 45 days`, description: 'Repeated issues recorded for the same product.',
    likelihood: scale(r.n, [[6, 4], [3, 3]]), impact: 3, confidence: 'medium', evidenceClass: 'observed', potentialImpact: 'Refunds, lost repeat customers and bad word of mouth.',
    recommendedAction: 'Check the product condition and description, and the supplier batch; contact the customers concerned.', ref: { type: 'product', id: r.product_id },
    evidence: r.ids.slice(0, 10).map((id: string) => rec('Customer feedback record', 'customer_feedback', id)) })),
    any.n ? [] : [{ area: 'Customer feedback', status: 'missing', note: 'No complaints or reviews recorded; reputation risks cannot be assessed.' }]);
};

// ============================== physical shop ==============================

const shopCash: DetectorFn = async function cash(db, s) {
  const [pos, due] = await Promise.all([cashPosition(db), upcomingObligations(db, 14)]);
  const anyCash = await one(db, `SELECT count(*)::int n FROM cash_entries`);
  if (!anyCash.n) return res('cash', false, [], [{ area: 'Cash', status: 'missing', note: 'No cash movements recorded.' }]);
  const out: Detection[] = [];
  if (due.total > 0 && pos.amount < due.total) out.push({ key: 'cash_shortfall', detector: 'cash', category: 'cash_flow', module: 'expenses',
    title: `Recorded cash may not cover ${fmt(due.total, s.currency)} due in the next 14 days`, description: `Cash position ${fmt(pos.amount, s.currency)} (${pos.basis}); ${due.items.length} payments due, ${due.overdue} already overdue.`,
    likelihood: pos.confidence === 'low' ? 3 : 4, impact: scale(due.total - pos.amount, [[due.total * 0.5, 4], [0, 3]]), confidence: pos.confidence === 'low' ? 'low' : 'medium', evidenceClass: 'estimate',
    potentialImpact: `Short by about ${fmt(due.total - pos.amount, s.currency)} if no more cash comes in.`, exposure: due.total - pos.amount,
    recommendedAction: 'Count the cash, list which payments can wait, and agree dates with suppliers before they fall due.', limitations: ['Only recorded cash and recorded obligations are included.', pos.basis],
    evidence: [calc('Cash position', pos), ...due.items.slice(0, 8).map((i) => rec(`${i.label}: ${fmt(i.amount, s.currency)} due ${String(i.due).slice(0, 10)}`, i.type, i.id))] });
  const exp = await one(db, `SELECT coalesce(sum(amount) FILTER (WHERE occurred_at >= current_date - 30),0)::float AS cur, coalesce(sum(amount) FILTER (WHERE occurred_at < current_date - 30 AND occurred_at >= current_date - 90),0)::float / 2 AS base
    FROM expenses WHERE deleted_at IS NULL AND category <> 'purchases' AND occurred_at <= now()`);
  if (exp.base > 0 && exp.cur > exp.base * 1.25) out.push({ key: 'expenses_rising', detector: 'cash', category: 'cash_flow', module: 'expenses',
    title: `Expenses up ${Math.round((exp.cur / exp.base - 1) * 100)}% this month`, description: `${fmt(exp.cur, s.currency)} in the last 30 days against a usual ${fmt(exp.base, s.currency)}.`,
    likelihood: 3, impact: 2, confidence: 'medium', evidenceClass: 'observed', potentialImpact: 'Lower profit if sales do not rise too.', recommendedAction: 'Look at the expense list for the new or larger items.',
    evidence: [calc('Operating expenses: last 30 days vs average of the 60 days before', exp)] });
  return res('cash', true, out);
};

const shopSales: DetectorFn = async function sales(db, s) {
  const w = await many(db, `SELECT gs::date AS d, coalesce((SELECT sum(total_amount) FROM transactions t WHERE t.deleted_at IS NULL AND t.occurred_at::date = gs::date),0)::float AS total FROM generate_series(current_date - 69, current_date - 1, interval '1 day') gs`);
  if (w.filter((x) => x.total > 0).length < 28) return res('sales', false, [], [{ area: 'Sales', status: 'missing', note: 'Fewer than 4 weeks of recorded sales: no baseline yet.' }]);
  const last14 = w.slice(-14).reduce((a, x) => a + x.total, 0);
  const prior = [0, 1, 2, 3].map((k) => w.slice(-14 * (k + 2), -14 * (k + 1)).reduce((a, x) => a + x.total, 0)).filter((x) => x > 0);
  const base = prior.reduce((a, x) => a + x, 0) / prior.length;
  const sd = Math.sqrt(prior.reduce((a, x) => a + (x - base) ** 2, 0) / prior.length);
  const out: Detection[] = [];
  const change = base > 0 ? (last14 - base) / base : 0;
  if (change < -0.2 && last14 < base - sd) out.push({ key: 'sales_decline', detector: 'sales', category: 'sales_demand', module: 'sales',
    title: `Sales down ${Math.round(-change * 100)}% over the last 2 weeks`, description: `${fmt(last14, s.currency)} recorded, against a usual ${fmt(base, s.currency)} per 2 weeks. The records do not show why.`,
    likelihood: 4, impact: scale(-change, [[0.4, 4], [0.2, 3]]), confidence: 'medium', evidenceClass: 'observed', potentialImpact: `About ${fmt(base - last14, s.currency)} less revenue than usual.`,
    recommendedAction: 'Check whether all sales were recorded, then look at prices, stock gaps and local competition.', limitations: ['Missing entries look the same as a real drop.'],
    period: { from: String(w[w.length - 14].d).slice(0, 10), to: String(w[w.length - 1].d).slice(0, 10) }, evidence: [calc('Last 14 days vs the four 14-day periods before', { last14, prior, base: Math.round(base), sd: Math.round(sd) })] });
  const cats = await many(db, `SELECT p.category, coalesce(sum(l.line_total) FILTER (WHERE t.occurred_at >= current_date - 30),0)::float AS cur, coalesce(sum(l.line_total) FILTER (WHERE t.occurred_at < current_date - 30 AND t.occurred_at >= current_date - 60),0)::float AS prev
    FROM transaction_lines l JOIN transactions t ON t.id = l.transaction_id JOIN products p ON p.id = l.product_id WHERE t.deleted_at IS NULL AND p.category IS NOT NULL GROUP BY 1`);
  for (const c of cats.filter((x) => x.prev > 0 && x.cur < x.prev * 0.75 && x.prev > last14 * 0.05)) out.push({ key: `category_decline:${c.category}`, detector: 'sales', category: 'sales_demand', module: 'sales',
    title: `${c.category} sales down ${Math.round((1 - c.cur / c.prev) * 100)}%`, description: `${fmt(c.cur, s.currency)} in the last 30 days against ${fmt(c.prev, s.currency)} the 30 days before.`,
    likelihood: 3, impact: 2, confidence: 'medium', evidenceClass: 'observed', potentialImpact: 'Lower demand for this category.', recommendedAction: 'Check prices against nearby shops, stock availability and shelf placement.',
    evidence: [calc('Category line revenue, last 30 vs previous 30 days', c)] });
  const top = await many(db, `SELECT l.description AS name, sum(l.line_total)::float AS rev FROM transaction_lines l JOIN transactions t ON t.id = l.transaction_id WHERE t.deleted_at IS NULL AND t.occurred_at >= current_date - 90 GROUP BY 1 ORDER BY 2 DESC`);
  const tot = top.reduce((a, x) => a + x.rev, 0);
  const top3 = top.slice(0, 3).reduce((a, x) => a + x.rev, 0);
  if (tot > 0 && top3 / tot >= 0.5) out.push({ key: 'product_dependency', detector: 'sales', category: 'sales_demand', module: 'sales',
    title: `3 products make ${Math.round((top3 / tot) * 100)}% of itemised sales`, description: `${top.slice(0, 3).map((x) => x.name).join(', ')}.`,
    likelihood: 2, impact: 3, confidence: 'medium', evidenceClass: 'calculated', potentialImpact: 'A supply problem or price change on these products hits most of the revenue.', recommendedAction: 'Keep these always in stock and grow a second tier of products.',
    evidence: [calc('Top-3 product revenue ÷ itemised revenue, 90 days', { top3, total: tot })] });
  return res('sales', true, out);
};

const shopDiscrepancy: DetectorFn = async function discrepancy(db, s) {
  const rows = await many(db, `SELECT c.id, c.product_id, p.name, c.counted_qty::float AS counted, c.recorded_qty::float AS recorded, c.difference::float AS diff, p.unit_cost::float AS cost, c.counted_at, c.status
    FROM stock_counts c JOIN products p ON p.id = c.product_id WHERE (c.status = 'pending_review') OR (c.status = 'confirmed' AND c.difference < 0 AND c.reviewed_at >= now() - interval '30 days')`);
  const counts = await one(db, `SELECT count(*)::int n FROM stock_counts`);
  return res('discrepancy', counts.n > 0, rows.filter((r) => r.diff !== 0).map((r) => ({
    key: `stock_count:${r.id}`, detector: 'discrepancy', category: 'loss_discrepancy', module: 'stock',
    title: r.status === 'pending_review' ? `Stock count for ${r.name} differs from the records (${r.diff > 0 ? '+' : ''}${r.diff})` : `${-r.diff} ${r.name} missing after a confirmed count`,
    description: `Counted ${r.counted}, records showed ${r.recorded}. This needs checking; it can come from unrecorded sales, damage, receiving errors or counting mistakes.`,
    likelihood: 3, impact: r.cost ? scale(Math.abs(r.diff) * r.cost, [[50000, 4], [10000, 3], [0, 2]]) : 2, confidence: 'medium', evidenceClass: 'observed',
    potentialImpact: r.cost ? `${fmt(Math.abs(r.diff) * r.cost, s.currency)} of stock unaccounted for.` : 'Value unknown (no purchase cost).', exposure: r.cost ? Math.abs(r.diff) * r.cost : null,
    recommendedAction: r.status === 'pending_review' ? 'Recount, check the recent sales and deliveries of this product, then confirm or reject the count.' : 'Review how this product is received, stored and sold. This alert does not suggest that anyone did something wrong.',
    ref: { type: 'product', id: r.product_id }, evidence: [rec(`Count of ${r.counted_at ? String(r.counted_at).slice(0, 10) : ''}`, 'stock_count', r.id)] })));
};

const shopExpiry: DetectorFn = async function expiry(db, s) {
  const b = await expiringBatches(db, s.shop.expiryWarningDays);
  const tracked = await one(db, `SELECT count(*)::int n FROM stock_movements WHERE expires_on IS NOT NULL`);
  return res('expiry', tracked.n > 0, b.map((x) => ({ key: `expiry:${x.id}`, detector: 'expiry', category: 'product_quality', module: 'stock',
    title: x.days_left < 0 ? `${x.name}: a batch expired ${-x.days_left} days ago` : `${x.name}: a batch expires in ${x.days_left} days`,
    description: `Up to ${x.possibly_left} units from this batch may still be on the shelf (expiry ${String(x.expires_on).slice(0, 10)}).`,
    likelihood: x.days_left <= 7 ? 4 : 3, impact: x.cost ? scale(x.possibly_left * x.cost, [[20000, 3], [0, 2]]) : 2, confidence: 'medium', evidenceClass: 'estimate',
    potentialImpact: x.cost ? `Up to ${fmt(x.possibly_left * x.cost, s.currency)} of stock to write off.` : 'Unsellable stock.', exposure: x.cost ? x.possibly_left * x.cost : null,
    recommendedAction: x.days_left < 0 ? 'Remove expired units from sale and record them as expired.' : 'Put these units at the front, consider a small discount, and check the batch.',
    limitations: ['The platform does not track which exact units were sold first; the remaining quantity is an upper estimate.'], ref: { type: 'product', id: x.product_id },
    evidence: [rec(`Receipt of ${x.received} units, expiry ${String(x.expires_on).slice(0, 10)}`, 'stock_movement', x.id)] })));
};

const shopOperational: DetectorFn = async function operational(db) {
  const rows = await many(db, `SELECT id, title, blocker FROM tasks WHERE status = 'blocked' AND updated_at < now() - interval '3 days'`);
  return res('operational', true, rows.map((t) => ({ key: `blocked_task:${t.id}`, detector: 'operational', category: 'operational', module: 'tasks',
    title: `Blocked for several days: ${t.title}`, description: t.blocker ? `Recorded blocker: ${t.blocker}` : 'No blocker reason recorded.', likelihood: 3, impact: 2, confidence: 'high', evidenceClass: 'observed',
    potentialImpact: 'Daily operations may be held up.', recommendedAction: 'Decide what is needed to unblock it, or reassign it.', ref: { type: 'task', id: t.id }, evidence: [rec(t.title, 'task', t.id)] })));
};

// ============================== e-commerce ==============================

const ecomAds: DetectorFn = async function advertising(db, s) {
  const p = await lastDays(db, 60);
  const rows = await campaignTrend(db, p);
  if (!rows.length) return res('advertising', false, [], [{ area: 'Advertising', status: 'missing', note: 'No ad spend or campaign-linked orders in the last 60 days.' }]);
  const out: Detection[] = [];
  const totalSpend = rows.reduce((a, r) => a + r.spend, 0);
  for (const c of rows) {
    const prev = c.previous;
    if (prev && c.spend > prev.spend * 1.15 && c.delivered > 0 && prev.delivered > 0 && (c.contributionPerOrder ?? 0) < (prev.contributionPerOrder ?? 0) - 1) {
      out.push({ key: `ad_profit:${c.id}`, detector: 'advertising', category: 'marketing', module: 'marketing',
        title: `${c.name}: spend up ${Math.round((c.spend / prev.spend - 1) * 100)}% while profit per delivered order fell`,
        description: `Contribution after ads per delivered order went from ${fmt(prev.contributionPerOrder ?? 0, s.currency)} to ${fmt(c.contributionPerOrder ?? 0, s.currency)}. ${c.delivered} of ${c.orders} orders were delivered; the platform reports ${c.reported_conversions ?? 'no'} conversions.`,
        likelihood: 4, impact: scale(c.spend / Math.max(totalSpend, 1), [[0.3, 4], [0.1, 3], [0, 2]]), confidence: 'medium', evidenceClass: 'calculated',
        potentialImpact: c.contribution < 0 ? `This campaign lost about ${fmt(-c.contribution, s.currency)} in the period after product, delivery and ad costs.` : 'More spend for less profit per order.',
        exposure: c.contribution < 0 ? -c.contribution : null, recommendedAction: 'Check order confirmation and delivery rates for this campaign, its audience and creative; consider moving budget to the more profitable campaign.',
        limitations: ['Attribution uses the campaign recorded on each order.', 'Platform-reported conversions are shown separately and are not store orders.'], ref: { type: 'campaign', id: c.id }, period: p,
        evidence: [calc('Campaign economics, first vs second half of the period', { first: { spend: prev.spend, delivered: prev.delivered, contributionPerOrder: prev.contributionPerOrder }, second: { spend: c.spend, delivered: c.delivered, contributionPerOrder: c.contributionPerOrder }, halves: c.halves }, p)] });
    } else if (c.spend > 0 && c.contribution < 0 && c.spend >= totalSpend * 0.15) {
      out.push({ key: `ad_profit:${c.id}`, detector: 'advertising', category: 'marketing', module: 'marketing',
        title: `${c.name} costs more than it earns after delivery and product costs`, description: `${fmt(c.spend, s.currency)} spent, ${c.clicks} clicks, ${c.orders} orders, ${c.delivered} delivered. Contribution after ads: ${fmt(c.contribution, s.currency)}.`,
        likelihood: 4, impact: scale(-c.contribution / Math.max(totalSpend, 1), [[0.2, 4], [0.05, 3], [0, 2]]), confidence: 'medium', evidenceClass: 'calculated',
        potentialImpact: `About ${fmt(-c.contribution, s.currency)} lost in the second half of the period.`, exposure: -c.contribution, recommendedAction: 'Reduce or pause the budget until order quality improves; test a new audience or offer.',
        ref: { type: 'campaign', id: c.id }, period: p, evidence: [calc('Delivered value − product cost − shipping − refunds − ad spend', { spend: c.spend, delivered: c.delivered_revenue, cogs: c.cogs, shipping: c.shipping, refunds: c.refunds })] });
    }
  }
  const src = await orderSources(db, p);
  const top = src.find((x) => x.source !== 'none');
  if (top && top.share_pct >= 60) out.push({ key: `channel_dependency:${top.source}`, detector: 'advertising', category: 'marketing', module: 'marketing',
    title: `${top.share_pct}% of orders depend on ${top.source} ads`, description: 'Most orders come from a single acquisition channel.', likelihood: 3, impact: 3, confidence: 'medium', evidenceClass: 'calculated',
    potentialImpact: 'An account restriction, price rise or algorithm change on this channel would cut most orders.', recommendedAction: 'Test a second channel (another ad platform, organic content, repeat-customer offers).', period: p,
    evidence: [calc('Orders by acquisition source', src, p)] });
  return res('advertising', true, out);
};

const ecomDelivery: DetectorFn = async function delivery(db, s) {
  const p = await lastDays(db, 60);
  const d = await deliveryPerformance(db, p);
  if (!d.overall?.shipments) return res('delivery', false, [], [{ area: 'Delivery', status: 'missing', note: 'No shipments in the last 60 days.' }]);
  const base = d.overall.failure_rate_pct ?? 0;
  const out: Detection[] = d.byRegion.filter((r) => r.shipments >= 10 && r.failure_rate_pct !== null && r.failure_rate_pct >= Math.max(base * 1.5, base + 10)).map((r) => ({
    key: `delivery_fail:${r.provider_id}:${r.region}`, detector: 'delivery', category: 'delivery', module: 'delivery',
    title: `${r.provider} fails ${r.failure_rate_pct}% of deliveries in ${r.region}`, description: `${r.failed} failed or returned out of ${r.shipments} shipments, against ${base}% across all deliveries.`,
    likelihood: 4, impact: scale(r.failed / Math.max(d.overall!.shipments, 1), [[0.08, 4], [0.03, 3], [0, 2]]), confidence: 'high', evidenceClass: 'observed',
    potentialImpact: `Each failed delivery costs the shipping fee and the product stays unsold (${r.failed} failures in 60 days).`, exposure: Math.round(r.shipping_cost * (r.failed / Math.max(r.shipments, 1))),
    recommendedAction: `Confirm ${r.region} orders by phone before shipping, and compare with another delivery company for this region.`, period: p, ref: { type: 'delivery_provider', id: r.provider_id },
    evidence: [calc('Failed or returned ÷ completed shipments, by company and region', { region: r, overall: d.overall }, p)] }));
  const late = d.byProvider.filter((x) => x.shipments >= 10 && x.late / x.shipments >= 0.25);
  for (const x of late) out.push({ key: `delivery_late:${x.provider_id}`, detector: 'delivery', category: 'delivery', module: 'delivery',
    title: `${x.provider}: ${x.late} late shipments out of ${x.shipments}`, description: `Average delivery time ${x.avg_days ?? '?'} days.`, likelihood: 3, impact: 2, confidence: 'medium', evidenceClass: 'observed',
    potentialImpact: 'Late deliveries raise refusals and complaints.', recommendedAction: 'Raise it with the delivery company and set customer expectations at confirmation.', period: p, ref: { type: 'delivery_provider', id: x.provider_id },
    evidence: [calc('Shipments delivered after (or still in transit past) the expected date', x, p)] });
  return res('delivery', true, out);
};

const ecomCod: DetectorFn = async function cod(db, s) {
  const r = await codReconciliation(db);
  if (!r.summary?.delivered_cod) return res('cod', false, [], [{ area: 'Cash on delivery', status: 'missing', note: 'No delivered cash-on-delivery orders.' }]);
  const monthly = (await one(db, `SELECT coalesce(sum(total),0)::float v FROM orders WHERE status = 'delivered' AND delivered_at >= now() - interval '30 days'`)).v;
  const gap = r.summary.overdue_amount + r.shortCollected.reduce((a, x) => a + x.gap, 0) + r.discrepancies.reduce((a, x) => a + Math.abs((x.amount_received ?? 0) - x.amount_reported), 0);
  const out: Detection[] = [];
  if (gap > 0) out.push({ key: 'cod_reconciliation', detector: 'cod', category: 'cod_payment', module: 'delivery',
    title: `${fmt(gap, s.currency)} of delivered COD orders not matched by collected cash`,
    description: `${r.summary.overdue_shipments} delivered orders are past the courier's settlement delay (${fmt(r.summary.overdue_amount, s.currency)}), ${r.shortCollected.length} were collected short and ${r.discrepancies.length} settlements do not match.`,
    likelihood: 4, impact: scale(gap / Math.max(monthly, 1), [[0.1, 4], [0.03, 3], [0, 2]]), confidence: 'high', evidenceClass: 'observed', potentialImpact: `Cash the business has earned but not received: ${fmt(gap, s.currency)}.`, exposure: gap,
    recommendedAction: 'Ask each delivery company for its settlement statement, record it in COD reconciliation and confirm the money received.',
    evidence: [...r.outstanding.filter((x) => x.overdue).slice(0, 15).map((x) => rec(`${x.external_ref} · ${x.provider} · ${fmt(x.expected, s.currency)} · delivered ${x.days_since_delivery} days ago`, 'order', x.order_id)), calc('COD reconciliation summary', r.summary)] });
  return res('cod', true, out);
};

const ecomOrders: DetectorFn = async function orders(db) {
  const r = await one(db, `SELECT count(*) FILTER (WHERE ordered_at >= now() - interval '14 days')::int AS n14, count(*) FILTER (WHERE ordered_at >= now() - interval '14 days' AND status = 'cancelled')::int AS c14,
      count(*) FILTER (WHERE ordered_at < now() - interval '14 days' AND ordered_at >= now() - interval '90 days')::int AS nb, count(*) FILTER (WHERE ordered_at < now() - interval '14 days' AND ordered_at >= now() - interval '90 days' AND status = 'cancelled')::int AS cb,
      count(*) FILTER (WHERE status = 'new' AND ordered_at < now() - interval '48 hours')::int AS stale FROM orders`);
  if (r.nb < 20) return res('orders', false, [], [{ area: 'Orders', status: 'missing', note: 'Not enough order history for a cancellation baseline.' }]);
  const out: Detection[] = [];
  const rate = r.n14 ? r.c14 / r.n14 : 0, base = r.cb / r.nb;
  if (r.n14 >= 10 && rate >= base * 1.5 && rate - base >= 0.05) out.push({ key: 'cancellations_up', detector: 'orders', category: 'orders', module: 'orders',
    title: `Cancellations at ${Math.round(rate * 100)}% in the last 2 weeks (usually ${Math.round(base * 100)}%)`, description: `${r.c14} of ${r.n14} recent orders were cancelled.`,
    likelihood: 4, impact: 3, confidence: 'medium', evidenceClass: 'observed', potentialImpact: 'Wasted ad spend and preparation time.', recommendedAction: 'Review the cancellation reasons and the confirmation call script.',
    evidence: [calc('Cancelled ÷ placed: last 14 days vs the 76 days before', r)] });
  if (r.stale >= 5) out.push({ key: 'unconfirmed_orders', detector: 'orders', category: 'orders', module: 'orders',
    title: `${r.stale} orders waiting more than 48 hours for confirmation`, description: 'Customers who are not called back quickly often cancel or refuse delivery.', likelihood: 3, impact: 2, confidence: 'high', evidenceClass: 'observed',
    potentialImpact: 'Lost orders.', recommendedAction: 'Call these customers today and assign confirmation calls to a team member.', evidence: [calc('Orders with status new older than 48 hours', { count: r.stale })] });
  return res('orders', true, out);
};

const ecomProfit: DetectorFn = async function profit(db, s) {
  const [cur, prev] = await Promise.all([profitability(db, await lastDays(db, 30)), (async () => { const p = await lastDays(db, 60); return profitability(db, { from: p.from, to: new Date(new Date(p.from).getTime() + 29 * 86400000).toISOString().slice(0, 10) }); })()]);
  if (!cur.funnel.delivered || !prev.funnel.delivered) return res('profitability', false, []);
  const out: Detection[] = [];
  if (cur.funnel.delivered_value >= prev.funnel.delivered_value * 0.95 && (cur.contribution.marginPct ?? 0) < (prev.contribution.marginPct ?? 0) - 5) out.push({ key: 'contribution_decline', detector: 'profitability', category: 'profitability', module: 'orders',
    title: `Sales holding but contribution margin fell from ${prev.contribution.marginPct}% to ${cur.contribution.marginPct}%`,
    description: `Delivered sales ${fmt(cur.funnel.delivered_value, s.currency)} vs ${fmt(prev.funnel.delivered_value, s.currency)}; advertising ${fmt(cur.costs.advertising, s.currency)} vs ${fmt(prev.costs.advertising, s.currency)}; shipping ${fmt(cur.costs.shipping, s.currency)} vs ${fmt(prev.costs.shipping, s.currency)}.`,
    likelihood: 4, impact: 4, confidence: cur.costCoveragePct !== null && cur.costCoveragePct >= 80 ? 'medium' : 'low', evidenceClass: 'calculated', potentialImpact: 'More work and spend for less money kept.',
    recommendedAction: 'Open Finance & Profitability to see which cost grew, then check the campaigns and delivery regions behind it.', limitations: cur.assumptions,
    evidence: [calc('Contribution = delivered sales − product cost − shipping − refunds − advertising; last 30 days vs the 30 before', { current: cur.costs, previous: prev.costs, currentMargin: cur.contribution, previousMargin: prev.contribution })] });
  const weak = (await productProfitability(db, await lastDays(db, 90))).filter((x) => x.units_delivered >= 5 && x.contributionPct !== null && x.contributionPct < 10);
  for (const w of weak) out.push({ key: `weak_product:${w.id}`, detector: 'profitability', category: 'profitability', module: 'stock',
    title: `${w.name} keeps only ${w.contributionPct}% after product and delivery costs`, description: `${w.units_delivered} units delivered for ${fmt(w.delivered_revenue, s.currency)}.`, likelihood: 3, impact: 3, confidence: w.costKnown ? 'medium' : 'low', evidenceClass: 'calculated',
    potentialImpact: 'Promoting it with paid ads likely loses money.', recommendedAction: 'Raise the price, bundle it, negotiate the cost, or stop advertising it.', ref: { type: 'product', id: w.id },
    evidence: [calc('Delivered revenue − product cost − allocated shipping, 90 days', w)] });
  return res('profitability', true, out);
};

const ecomIntegrations: DetectorFn = async function integrations(db) {
  const rows = await many(db, `SELECT id, provider_id, status, external_account, last_success_at, sync_interval_minutes, last_error FROM integration_connections WHERE status <> 'revoked'`);
  return res('integrations', rows.length > 0, rows.filter((c) => ['error', 'expired'].includes(c.status) || (c.last_success_at && Date.now() - new Date(c.last_success_at).getTime() > Math.max(2 * c.sync_interval_minutes, 24 * 60) * 60000)).map((c) => ({
    key: `integration_stale:${c.id}`, detector: 'integrations', category: 'integration', module: 'integrations',
    title: `${c.external_account ?? c.provider_id} has not updated since ${c.last_success_at ? String(c.last_success_at instanceof Date ? c.last_success_at.toISOString() : c.last_success_at).slice(0, 10) : 'it was connected'}`,
    description: c.last_error ? `Last error: ${c.last_error}` : 'The connection is not bringing in new data.', likelihood: 4, impact: 2, confidence: 'high', evidenceClass: 'observed',
    potentialImpact: 'Analysis, alerts and profitability may be based on incomplete data until it syncs again.', recommendedAction: 'Reconnect the account in Connected Platforms, or import a file in the meantime.',
    ref: { type: 'integration_connection', id: c.id }, evidence: [rec(`${c.provider_id} connection: ${c.status}`, 'integration_connection', c.id)] })),
    rows.length ? [] : [{ area: 'Connected platforms', status: 'missing', note: 'No platform connected.' }]);
};

const ecomFraud: DetectorFn = async function anomalies(db) {
  const a = await orderAnomalies(db);
  const out: Detection[] = [
    ...a.duplicates.map((d) => ({ key: `dup_orders:${d.customer_id}:${String(d.first_at instanceof Date ? d.first_at.toISOString() : d.first_at).slice(0, 10)}`, detector: 'anomalies', category: 'fraud_review', module: 'orders',
      title: `${d.orders} open orders from ${d.name} within 24 hours`, description: 'Possibly a duplicate order. This is not a judgement about the customer.', likelihood: null, impact: null, confidence: 'low' as const, evidenceClass: 'observed' as const,
      potentialImpact: 'Shipping the same order twice.', recommendedAction: 'Call the customer to confirm before shipping.', ref: { type: 'customer', id: d.customer_id },
      evidence: d.order_ids.slice(0, 5).map((id: string) => rec('Order', 'order', id)) })),
    ...a.refusals.map((d) => ({ key: `refusals:${d.customer_id}`, detector: 'anomalies', category: 'fraud_review', module: 'orders',
      title: `${d.failed_deliveries} of ${d.shipments} deliveries to ${d.name} failed in 90 days`, description: 'Repeated refusals or failed deliveries for the same customer. Review before shipping again; this is not a judgement about the customer.',
      likelihood: 3, impact: 1, confidence: 'medium' as const, evidenceClass: 'observed' as const, potentialImpact: 'Further shipping costs.', recommendedAction: 'Ask for prepayment or confirm by phone before the next shipment.',
      ref: { type: 'customer', id: d.customer_id }, evidence: d.order_ids.slice(0, 5).map((id: string) => rec('Order with a failed delivery', 'order', id)) })),
  ];
  return res('anomalies', true, out);
};

const noData = (detector: string, area: string, note: string): DetectorFn => async () => res(detector, false, [], [{ area, status: 'missing', note }]);

// ============================== general SME ==============================

const smeLiquidity: DetectorFn = async function liquidity(db, s) {
  const f = await cashForecast(db, 60);
  const rec2 = await receivables(db);
  if (!rec2.open.length && !f.outflows.length) return res('liquidity', false, [], [{ area: 'Cash', status: 'missing', note: 'No open invoices or obligations recorded.' }]);
  const out: Detection[] = [];
  const t = rec2.paymentTrend;
  const slower = t?.recent_days_late !== null && t?.earlier_days_late !== null && t!.recent_days_late > t!.earlier_days_late + 5;
  if (f.lowest.balance < 0) out.push({ key: 'liquidity_pressure', detector: 'liquidity', category: 'financial', module: 'invoicing',
    title: `Cash could fall to ${fmt(f.lowest.balance, s.currency)} around ${f.lowest.date}`,
    description: `Expected client payments ${fmt(f.totals.inflow, s.currency)} against ${fmt(f.totals.outflow, s.currency)} of obligations over 60 days.${slower ? ` Clients now pay on average ${t!.recent_days_late} days late, against ${t!.earlier_days_late} days before.` : ''}`,
    likelihood: f.confidence === 'low' ? 3 : 4, impact: scale(-f.lowest.balance / Math.max(f.totals.outflow, 1), [[0.3, 5], [0.1, 4], [0, 3]]), confidence: f.confidence === 'low' ? 'low' : 'medium', evidenceClass: 'estimate',
    potentialImpact: `A shortfall of up to ${fmt(-f.lowest.balance, s.currency)} before the end of the period.`, exposure: -f.lowest.balance,
    recommendedAction: 'Chase the overdue invoices, agree payment dates with the main clients, and move non-urgent payments after the low point.', limitations: f.assumptions,
    evidence: [calc('60-day cash forecast by week', { start: f.start, weeks: f.weeks, lowest: f.lowest }), ...rec2.open.filter((x) => x.days_overdue > 0).slice(0, 10).map((x) => rec(`${x.customer} · ${x.number} · ${fmt(x.open, s.currency)} · ${x.days_overdue} days overdue`, 'invoice', x.id))] });
  if (rec2.total > 0 && rec2.overdueTotal / rec2.total >= 0.3) out.push({ key: 'receivables_overdue', detector: 'liquidity', category: 'financial', module: 'invoicing',
    title: `${Math.round((rec2.overdueTotal / rec2.total) * 100)}% of money owed by clients is overdue`, description: `${rec2.overdueCount} invoices, ${fmt(rec2.overdueTotal, s.currency)} past their due date.`,
    likelihood: 4, impact: 3, confidence: 'high', evidenceClass: 'observed', potentialImpact: 'Less cash available and higher risk of unpaid invoices.', exposure: rec2.overdueTotal,
    recommendedAction: 'Send reminders this week, starting with the oldest and largest invoices.', evidence: [calc('Overdue ÷ open receivables', { overdue: rec2.overdueTotal, open: rec2.total, aging: rec2.aging })] });
  return res('liquidity', true, out);
};

const smeProjects: DetectorFn = async function projects(db, s) {
  const ps = (await projectHealth(db)).filter((p) => ['active', 'on_hold', 'planned'].includes(p.status));
  if (!ps.length) return res('projects', false, [], [{ area: 'Projects', status: 'missing', note: 'No active projects.' }]);
  const out: Detection[] = [];
  for (const p of ps) {
    if ((p.marginErosionPts ?? 0) >= 5) out.push({ key: `project_margin:${p.id}`, detector: 'projects', category: 'operational', module: 'projects',
      title: `${p.name}: margin heading from ${p.plannedMarginPct}% to ${p.forecastMarginPct}%`, description: `Costs so far ${fmt(p.actual_cost, s.currency)} at ${p.progressPct ?? '?'}% progress; forecast total cost ${fmt(p.forecastCost, s.currency)} against an estimate of ${fmt(p.estimated_cost, s.currency)}.`,
      likelihood: 4, impact: scale((p.forecastCost - p.estimated_cost) / Math.max(p.contract_value, 1), [[0.15, 4], [0.05, 3], [0, 2]]), confidence: p.progressPct !== null ? 'medium' : 'low', evidenceClass: 'estimate',
      potentialImpact: `About ${fmt(p.forecastCost - p.estimated_cost, s.currency)} less profit on this contract.`, exposure: p.forecastCost - p.estimated_cost,
      recommendedAction: 'Review the cost lines with the project manager, check for unbilled extra work, and agree a change order with the client if the scope grew.',
      limitations: ['Forecast = cost so far + the estimated cost of the milestones not yet done (estimate at completion).'], ref: { type: 'project', id: p.id },
      evidence: [rec(p.name, 'project', p.id), calc('Estimate at completion = cost so far + estimate × share of milestones not done', { contract: p.contract_value, estimated: p.estimated_cost, actual: p.actual_cost, progressPct: p.progressPct })] });
    if (p.schedule === 'late' || (p.blocker && p.dependency_supplier)) out.push({ key: `project_delay:${p.id}`, detector: 'projects', category: 'operational', module: 'projects',
      title: `${p.name} is ${p.schedule === 'late' ? 'behind schedule' : 'blocked'}${p.dependency_supplier ? ` (waiting on ${p.dependency_supplier})` : ''}`,
      description: `${p.milestones_late} milestones late${p.blocker ? `; blocker: ${p.blocker}` : ''}. Due ${p.due_on ? String(p.due_on instanceof Date ? p.due_on.toISOString() : p.due_on).slice(0, 10) : 'not set'}.`,
      likelihood: 4, impact: scale(p.contract_value, [[3_000_000, 4], [800_000, 3], [0, 2]]), confidence: 'high', evidenceClass: 'observed', potentialImpact: 'Late delivery, client dissatisfaction and delayed invoicing.',
      recommendedAction: p.dependency_supplier ? `Escalate with ${p.dependency_supplier} and line up an alternative source for the blocked items.` : 'Re-plan the remaining milestones with the team and inform the client.', ref: { type: 'project', id: p.id },
      evidence: [rec(p.name, 'project', p.id)] });
  }
  return res('projects', true, out);
};

const smeCommercial: DetectorFn = async function commercial(db, s) {
  const c = await customerConcentration(db);
  if (!c.total) return res('commercial', false, [], [{ area: 'Clients', status: 'missing', note: 'No invoices in the last 6 months.' }]);
  const out: Detection[] = [];
  if (c.top2SharePct !== null && c.top2SharePct >= 40) out.push({ key: 'customer_concentration', detector: 'commercial', category: 'commercial', module: 'crm',
    title: `2 clients bring ${c.top2SharePct}% of revenue`, description: `${c.customers.slice(0, 2).map((x) => `${x.name} (${x.sharePct}%)`).join(' and ')} over the last ${c.months} months.`,
    likelihood: 3, impact: c.top2SharePct >= 60 ? 4 : 3, confidence: 'high', evidenceClass: 'calculated', potentialImpact: `Losing one of them would remove up to ${fmt(c.customers[0].revenue, s.currency)} of revenue per ${c.months} months.`,
    recommendedAction: 'Secure renewals with these clients early and grow revenue from the next 5 clients.', evidence: [calc('Invoiced revenue by client, share of total', c.customers.slice(0, 6))] });
  const r = await one(db, `SELECT coalesce(sum(amount) FILTER (WHERE issued_on >= current_date - 90),0)::float AS cur, coalesce(sum(amount) FILTER (WHERE issued_on < current_date - 90 AND issued_on >= current_date - 180),0)::float AS prev FROM invoices WHERE status <> 'cancelled'`);
  if (r.prev > 0 && r.cur < r.prev * 0.85) out.push({ key: 'revenue_decline', detector: 'commercial', category: 'commercial', module: 'invoicing',
    title: `Invoiced revenue down ${Math.round((1 - r.cur / r.prev) * 100)}% on the previous quarter`, description: `${fmt(r.cur, s.currency)} vs ${fmt(r.prev, s.currency)}.`, likelihood: 3, impact: 3, confidence: 'medium', evidenceClass: 'observed',
    potentialImpact: 'Lower revenue next quarter if the pipeline does not compensate.', recommendedAction: 'Review the pipeline and lost leads; follow up quiet clients.', evidence: [calc('Invoices issued: last 90 days vs the 90 before', r)] });
  return res('commercial', true, out);
};

const smePeople: DetectorFn = async function people(db) {
  const ps = await keyPersonDependencies(db);
  if (!ps.length) return res('people', false, [], [{ area: 'Key processes', status: 'missing', note: 'No critical processes recorded in HR & Team.' }]);
  return res('people', true, ps.filter((p) => p.criticality >= 4 && p.backups === 0 && p.owner_id).map((p) => ({ key: `key_person:${p.id}`, detector: 'people', category: 'hr', module: 'team',
    title: `Only ${p.owner} can run "${p.name}"`, description: `A critical process (${p.criticality}/5) in ${p.department ?? 'the company'} with no trained backup.`, likelihood: 3, impact: p.criticality >= 5 ? 4 : 3, confidence: 'high', evidenceClass: 'observed',
    potentialImpact: 'Absence or departure would stop this process.', recommendedAction: `Train a backup and document how ${p.name} is done.`, ref: { type: 'business_process', id: p.id },
    evidence: [rec(`${p.name}: owner ${p.owner}, ${p.backups} backups`, 'business_process', p.id)] })));
};

const smeSupplier: DetectorFn = async function supplierDep(db, s) {
  const rows = await many(db, `SELECT bp.id, bp.name, bp.criticality, s.id AS supplier_id, s.name AS supplier,
      (SELECT count(*)::int FROM projects p WHERE p.dependency_supplier_id = s.id AND p.status IN ('active','on_hold') AND (p.blocker IS NOT NULL OR p.due_on < current_date)) AS delayed_projects
    FROM business_processes bp JOIN suppliers s ON s.id = bp.supplier_id WHERE bp.criticality >= 4`);
  const base = await supplierRisks('supplier')(db, s);
  const covered = new Set(rows.map((r) => `supplier_dependency:${r.supplier_id}`)); // the critical-process risk already explains this dependency
  const out = [...base.detections.filter((d) => !covered.has(d.key)), ...rows.map((r) => ({ key: `critical_supplier:${r.id}`, detector: 'supplier', category: 'supplier', module: 'suppliers',
    title: `"${r.name}" depends on a single supplier: ${r.supplier}`, description: `Critical service (${r.criticality}/5).${r.delayed_projects ? ` ${r.delayed_projects} project(s) are already delayed or blocked by this supplier.` : ''}`,
    likelihood: r.delayed_projects ? 3 : 2, impact: r.criticality >= 5 ? 4 : 3, confidence: 'medium' as const, evidenceClass: 'observed' as const, potentialImpact: 'Service interruption and project delays if the supplier fails.',
    recommendedAction: 'Qualify a second supplier and keep a small buffer of the critical items.', ref: { type: 'supplier', id: r.supplier_id }, evidence: [rec(`${r.name} → ${r.supplier}`, 'business_process', r.id)] }))];
  return res('supplier', base.ran || rows.length > 0, out, base.checks);
};

const smeStrategy: DetectorFn = async function strategy(db, s) {
  const os = await objectivesProgress(db);
  if (!os.length) return res('strategy', false, [], [{ area: 'Objectives', status: 'missing', note: 'No strategic objectives defined.' }]);
  return res('strategy', true, os.filter((o) => o.status === 'active' && o.status_calc === 'behind' && o.elapsedPct >= 20).map((o) => ({ key: `objective_behind:${o.id}`, detector: 'strategy', category: 'strategic', module: 'strategies',
    title: `"${o.title}" is ${Math.abs(o.gapVsPlanPct ?? 0)}% behind plan`, description: `${o.basis}: ${fmt(o.current ?? 0, o.metric.endsWith('pct') ? '%' : s.currency)} against an expected ${fmt(o.expectedNow, o.metric.endsWith('pct') ? '%' : s.currency)} at ${o.elapsedPct}% of the period (target ${fmt(o.target_value, o.metric.endsWith('pct') ? '%' : s.currency)}).`,
    likelihood: Math.abs(o.gapVsPlanPct ?? 0) >= 40 ? 4 : 3, impact: 3, confidence: 'medium', evidenceClass: 'calculated', potentialImpact: 'The objective will be missed at the current pace.',
    recommendedAction: 'Review the plan, resources and priorities behind this objective with its owner, or reset the target with a documented reason.', ref: { type: 'objective', id: o.id },
    evidence: [calc('Actual vs straight-line plan from baseline to target', { current: o.current, expectedNow: o.expectedNow, target: o.target_value, elapsedPct: o.elapsedPct })] })));
};

const smeLegal: DetectorFn = async function legal(db) {
  const rows = await many(db, `SELECT dd.*, (dd.due_on - current_date) AS days_left, d.title AS document, ct.title AS contract FROM document_deadlines dd LEFT JOIN documents d ON d.id = dd.document_id LEFT JOIN contracts ct ON ct.id = dd.contract_id
    WHERE dd.status IN ('needs_verification','confirmed') AND dd.due_on <= current_date + 60 AND dd.due_on >= current_date - 7`);
  const any = await one(db, `SELECT count(*)::int n FROM document_deadlines`);
  return res('legal', any.n > 0, rows.map((d) => ({ key: `deadline:${d.id}`, detector: 'legal', category: 'legal', module: 'data',
    title: d.status === 'needs_verification' ? `Check this date: ${d.label} (${d.days_left} days)` : `${d.label} in ${d.days_left} days`,
    description: d.status === 'needs_verification' ? `A date was found in ${d.document ?? d.contract ?? 'a document'} and has not been verified by a person. The platform does not judge legal compliance.` : `Confirmed deadline from ${d.document ?? d.contract ?? 'a record'}.`,
    likelihood: d.status === 'needs_verification' ? null : d.days_left <= 14 ? 4 : 3, impact: d.status === 'needs_verification' ? null : 3,
    confidence: d.status === 'needs_verification' ? 'preliminary' : 'high', evidenceClass: d.status === 'needs_verification' ? 'hypothesis' : 'observed',
    potentialImpact: 'Missing the date could mean an automatic renewal, a lost renewal or a penalty, depending on the contract terms.', recommendedAction: d.status === 'needs_verification' ? 'Open the document, confirm or correct the date, and decide who handles it.' : 'Assign someone to prepare the renewal or notice now.',
    limitations: ['Dates found in documents can be misread; a person must verify them.', 'Not legal advice.'], ref: { type: 'document_deadline', id: d.id },
    evidence: [rec(`${d.label}: ${String(d.due_on instanceof Date ? d.due_on.toISOString() : d.due_on).slice(0, 10)} (${d.source})`, 'document_deadline', d.id)] })));
};

const smeWorkload: DetectorFn = async function workload(db) {
  const rows = await many(db, `SELECT e.id, e.full_name, count(t.*)::int AS open FROM employees e JOIN tasks t ON t.assignee_employee_id = e.id AND t.status NOT IN ('completed','cancelled','missed') WHERE e.deleted_at IS NULL GROUP BY e.id`);
  if (rows.length < 3) return res('workload', false, []);
  const avg = rows.reduce((a, r) => a + r.open, 0) / rows.length;
  return res('workload', true, rows.filter((r) => avg >= 2 && r.open >= avg * 2.5).map((r) => ({ key: `workload:${r.id}`, detector: 'workload', category: 'hr', module: 'tasks',
    title: `${r.full_name} holds ${r.open} open tasks (team average ${avg.toFixed(1)})`, description: 'Workload is unevenly spread. Task counts do not measure effort or performance.', likelihood: 3, impact: 2, confidence: 'medium', evidenceClass: 'calculated',
    potentialImpact: 'Delays and burnout on the work this person carries.', recommendedAction: 'Rebalance assignments in the next team meeting.', ref: { type: 'employee', id: r.id },
    evidence: [calc('Open tasks per person vs team average', { person: r.open, average: avg })] })));
};

const smeCyber: DetectorFn = async function cyber(db) {
  const r = await one(db, `SELECT count(*) FILTER (WHERE r.key = 'owner')::int AS owners, count(*)::int AS members FROM memberships m JOIN roles r ON r.id = m.role_id WHERE m.status = 'active'`);
  const out: Detection[] = [];
  if (r.members >= 5 && r.owners / r.members > 0.4) out.push({ key: 'too_many_owners', detector: 'access', category: 'cybersecurity', module: 'admin',
    title: `${r.owners} of ${r.members} people have full owner access`, description: 'Owner access can change everything, including permissions and billing.', likelihood: 2, impact: 3, confidence: 'high', evidenceClass: 'observed',
    potentialImpact: 'Broader exposure if one account is compromised.', recommendedAction: 'Give people the narrowest role that fits their job in Administration › People & access.', evidence: [calc('Active owner memberships ÷ active memberships', r)] });
  return res('access', true, out, [{ area: 'Security', status: 'partial', note: 'Only access settings inside this platform are checked. No security integration is connected, so external threats are not analysed.' }]);
};

export const DETECTORS: Record<Profile, DetectorFn[]> = {
  shop: [stockRisks({ low: 'inventory', slow: 'inventory' }, 3), supplierRisks('supplier'), shopCash, shopSales, shopDiscrepancy, shopExpiry, complaintRisks('customer_reputation'), shopOperational],
  ecommerce: [stockRisks({ low: 'inventory', slow: 'inventory' }, 10), supplierRisks('supplier'), ecomAds, ecomDelivery, ecomCod, ecomOrders, ecomProfit, ecomIntegrations, ecomFraud, complaintRisks('customer_reputation'),
    noData('cybersecurity', 'Security', 'No authorised security integration connected: digital and cybersecurity risks are not analysed.'),
    noData('legal_privacy', 'Legal & privacy', 'No reliable legal or regulatory source configured: the platform does not assess compliance.')],
  sme: [smeLiquidity, smeProjects, smeCommercial, smePeople, smeSupplier, smeStrategy, smeLegal, smeWorkload, smeCyber],
};

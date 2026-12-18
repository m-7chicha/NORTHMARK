import { type Db, many, one } from '../db/pool.js';
import { getEdition } from '../core/registry.js';
import * as M from '../intelligence/metrics.js';
import { expiringBatches, stockLevels, supplierComparison, supplierPriceChanges, supplierScorecard } from '../ops/stock.js';
import { campaignPerformance, campaignTrend, codReconciliation, deliveryPerformance, lastDays, orderFunnel, orderSources, organicPerformance, productProfitability, profitability } from '../ops/commerce.js';
import { cashForecast, projectHealth, receivables } from '../ops/company.js';
import { cashPosition, upcomingObligations } from '../modules/suppliers-money.js';
import { evaluateRisks } from '../risk/engine.js';
import type { AiGate } from './permissions.js';
import type { EvidenceInput, FindingInput, Handler } from './orchestrator.js';

/**
 * Workspace specialists. They calculate from the company's own records and save evidence-linked findings.
 * Every handler also returns an `answer` the assistant shows: points labelled by evidence class, next
 * actions, and what is missing. Nothing here writes business records; recommendations are suggestions.
 */
type Refs = { type: string; id: string }[];
type Point = { text: string; evidenceClass: 'verified_internal' | 'calculated' | 'ai_estimate' | 'hypothesis' | 'unknown'; link?: string };
interface Answer { question?: string; headline: string; points: Point[]; nextActions: string[]; missing: string[]; period?: { from: string; to: string } | null; specialists: string[] }

const fmt = (n: number | null | undefined, cur = '') => (n === null || n === undefined ? '—' : `${Math.round(n).toLocaleString('fr-FR')}${cur ? ` ${cur}` : ''}`);
const calc = (label: string, calculation: unknown, p?: { from: string; to: string } | null): EvidenceInput => ({ kind: 'calculation', evidenceClass: 'calculated', label, calculation, periodStart: p?.from, periodEnd: p?.to });
const rec = (label: string, refType: string, refId: string): EvidenceInput => ({ kind: 'record', evidenceClass: 'verified_internal', label, refType, refId });

async function ctxInfo(db: Db) {
  const t = await one(db, `SELECT edition_id, currency FROM tenants`);
  return { profile: getEdition(t.edition_id).profile, currency: t.currency as string };
}
async function save(db: Db, jobId: string, refs: Refs, f: FindingInput) {
  const { saveFinding } = await import('./orchestrator.js');
  refs.push({ type: 'finding', id: await saveFinding(db, jobId, f) });
}
async function allowed(gate: AiGate, module: string, level: 'read' | 'analyze' = 'analyze', tool = `${module}.${level}`) {
  return (await gate.check(module, level, tool)).allowed;
}

// ---------------- Product Analyst: stock ----------------
const analyze_stock: Handler = async ({ db, gate, jobId, input }) => {
  await gate.require('stock', 'analyze', 'stock.levels');
  const { currency, profile } = await ctxInfo(db);
  const items = (await stockLevels(db, { slowDays: 45, coverDays: profile === 'shop' ? 7 : 14 })).filter((i) => i.tracked);
  const refs: Refs = []; const missing: string[] = [];
  if (!items.length) return { output: { answer: { headline: 'No stock records yet', points: [], nextActions: ['Add your products with their current quantity in Products & Stock.'], missing: ['Stock movements'], specialists: ['Product Analyst'] } }, refs };
  const reorder = items.filter((i) => i.flags.includes('low_stock') || i.flags.includes('out_of_stock')).sort((a, b) => (a.daysCover ?? 0) - (b.daysCover ?? 0));
  const fastest = [...items].sort((a, b) => b.sold_30 - a.sold_30).slice(0, 5);
  const slow = items.filter((i) => i.flags.includes('slow_moving')).sort((a, b) => (b.stockValue ?? 0) - (a.stockValue ?? 0));
  const weak = items.filter((i) => i.flags.includes('weak_margin'));
  const noCost = items.filter((i) => i.cost === null).length;
  if (noCost) missing.push(`${noCost} products have no purchase cost, so their margin is unknown.`);
  const p = await M.defaultPeriod(db, 90);
  const pairs = p ? (await M.productMetrics(db, p, 4)).pairs.slice(0, 3) : [];
  if (reorder.length) await save(db, jobId, refs, { module: 'stock', kind: 'reorder', title: `${reorder.length} products to reorder`, severity: 'warning', evidenceClass: 'calculated', confidence: 0.85,
    summary: reorder.slice(0, 8).map((i) => `${i.name}: ${i.qty} left (~${i.daysCover ?? 0} days), order ~${i.reorderQty ?? '?'}`).join('; '), dedupeKey: 'stock:reorder',
    limitations: ['Demand = average daily sales of the last 30 days.'], evidence: reorder.slice(0, 10).map((i) => rec(`${i.name}: ${i.qty} in stock, ${i.perDay}/day`, 'product', i.id)) });
  if (slow.length) await save(db, jobId, refs, { module: 'stock', kind: 'slow_moving', title: `${slow.length} slow-moving products hold ${fmt(slow.reduce((a, i) => a + (i.stockValue ?? 0), 0), currency)}`, severity: 'info', evidenceClass: 'calculated', confidence: 0.9,
    summary: slow.slice(0, 6).map((i) => `${i.name} (${i.idleDays} days without a sale)`).join('; '), dedupeKey: 'stock:slow', evidence: slow.slice(0, 10).map((i) => rec(i.name, 'product', i.id)) });
  if (weak.length) await save(db, jobId, refs, { module: 'stock', kind: 'weak_margin', title: `${weak.length} products earn less than 15% margin`, severity: 'warning', evidenceClass: 'calculated', confidence: 0.9,
    summary: weak.map((i) => `${i.name}: ${i.marginPct}%`).join('; '), dedupeKey: 'stock:weak', evidence: weak.map((i) => calc(`${i.name}: (price − cost) ÷ price`, { price: i.price, cost: i.cost })) });
  if (pairs.length) await save(db, jobId, refs, { module: 'products', kind: 'pairs', title: `${pairs[0].a_name} and ${pairs[0].b_name} are often bought together`, severity: 'positive', evidenceClass: 'calculated', confidence: 0.8,
    summary: pairs.map((x) => `${x.a_name} + ${x.b_name}: ${x.together} sales together`).join('; '), period: p, dedupeKey: 'products:pairs', evidence: [calc('Sales containing both products', pairs, p)] });
  const q = String(input?.question ?? '').toLowerCase();
  const points: Point[] = [];
  if (reorder.length) points.push(...reorder.slice(0, 6).map((i) => ({ text: `Reorder ${i.name}: ${i.qty} left, about ${i.perDay} sold per day (${i.daysCover ?? 0} days left). Suggested: ${i.reorderQty ?? '?'} units${i.supplier ? ` from ${i.supplier}` : ''}.`, evidenceClass: 'calculated' as const, link: `/stock/${i.id}` })));
  else points.push({ text: 'No product is below its minimum or about to run out based on the last 30 days of sales.', evidenceClass: 'calculated' });
  if (/best|fast|sell|vend/.test(q) || !/reorder|stock/.test(q)) points.push({ text: `Best sellers (30 days): ${fastest.map((i) => `${i.name} (${i.sold_30})`).join(', ')}.`, evidenceClass: 'verified_internal' });
  if (slow.length) points.push({ text: `Slow movers: ${slow.slice(0, 4).map((i) => `${i.name} — ${i.idleDays} days, ${fmt(i.stockValue, currency)} tied up`).join('; ')}.`, evidenceClass: 'calculated' });
  if (weak.length) points.push({ text: `Weak margins: ${weak.slice(0, 5).map((i) => `${i.name} ${i.marginPct}%`).join(', ')}.`, evidenceClass: 'calculated' });
  if (pairs.length) points.push({ text: `Often bought together: ${pairs.map((x) => `${x.a_name} + ${x.b_name} (${x.together}×)`).join('; ')} — a bundle or shelf placement idea.`, evidenceClass: 'calculated' });
  const exp = await expiringBatches(db, 14);
  if (exp.length) points.push({ text: `${exp.length} batches expire within 14 days: ${exp.slice(0, 3).map((x) => `${x.name} (${String(x.expires_on).slice(0, 10)})`).join(', ')}.`, evidenceClass: 'verified_internal' });
  return { output: { answer: { headline: reorder.length ? `${reorder.length} products need reordering` : 'Stock is covered for now', points, missing, specialists: ['Product Analyst'],
    nextActions: [reorder.length ? 'Create a purchase for the products to reorder in Suppliers & Purchases.' : 'Keep recording sales so demand stays accurate.', ...(slow.length ? ['Review the price or placement of slow movers.'] : [])] } satisfies Answer, reorder: reorder.slice(0, 20), slow: slow.slice(0, 20), weak }, refs };
};

// ---------------- Supplier Analyst ----------------
const analyze_suppliers: Handler = async ({ db, gate, jobId }) => {
  await gate.require('suppliers', 'analyze', 'suppliers.analyze');
  const { currency } = await ctxInfo(db);
  const [changes, comparison, cards] = await Promise.all([supplierPriceChanges(db, 3), supplierComparison(db), supplierScorecard(db)]);
  const refs: Refs = []; const points: Point[] = [];
  for (const c of changes.filter((x) => x.change_pct > 0)) {
    await save(db, jobId, refs, { module: 'suppliers', kind: 'price_increase', title: `${c.supplier}: ${c.product} cost +${c.change_pct}%`, severity: 'warning', evidenceClass: 'verified_internal', confidence: 1,
      summary: `From ${fmt(c.prev_cost, currency)} to ${fmt(c.cost, currency)}${c.price ? `; margin ${c.marginBefore}% → ${c.marginAfter}%` : ''}.`, dedupeKey: `suppliers:price:${c.product_id}:${c.supplier_id}`,
      evidence: [calc('Latest vs previous purchase cost', { prev: c.prev_cost, cost: c.cost, at: c.ordered_at })] });
    points.push({ text: `${c.supplier} raised ${c.product} by ${c.change_pct}% (${fmt(c.prev_cost)} → ${fmt(c.cost, currency)})${c.price ? `, cutting its margin from ${c.marginBefore}% to ${c.marginAfter}%` : ''}.`, evidenceClass: 'verified_internal' });
  }
  for (const c of comparison) {
    const [best, ...rest] = c.offers;
    const current = rest.find((o: any) => o.cost > best.cost);
    if (current) points.push({ text: `${c.product}: ${best.supplier} last sold it at ${fmt(best.cost, currency)}, ${current.supplier} at ${fmt(current.cost, currency)}.`, evidenceClass: 'verified_internal' });
  }
  const top = cards.filter((x) => x.purchases > 0);
  for (const c of top.filter((x) => x.deliveries_with_date >= 3 && x.late_deliveries / x.deliveries_with_date >= 0.3)) points.push({ text: `${c.name} delivered late ${c.late_deliveries} of ${c.deliveries_with_date} times (average ${c.avg_delay_days} days).`, evidenceClass: 'calculated' });
  const dep = top.find((x) => (x.spend_share_pct ?? 0) >= 50);
  if (dep) points.push({ text: `${dep.spend_share_pct}% of purchases go to ${dep.name}.`, evidenceClass: 'calculated' });
  const owed = top.filter((x) => x.outstanding > 0);
  if (owed.length) points.push({ text: `Still owed to suppliers: ${owed.map((x) => `${x.name} ${fmt(x.outstanding, currency)}${x.next_due ? ` (next due ${String(x.next_due).slice(0, 10)})` : ''}`).join('; ')}.`, evidenceClass: 'verified_internal' });
  return { output: { answer: { headline: changes.some((c) => c.change_pct > 0) ? 'Some supplier costs went up' : 'No supplier cost increase detected', points: points.length ? points : [{ text: 'No notable supplier changes in the purchase records.', evidenceClass: 'calculated' }],
    nextActions: ['Ask the alternative supplier for a quote on the products whose cost rose.', 'Check whether selling prices still cover the new costs.'], missing: top.length ? [] : ['No purchases recorded yet.'], specialists: ['Supplier Analyst'] } satisfies Answer }, refs };
};

// ---------------- Marketing Analyst ----------------
const analyze_marketing: Handler = async ({ db, gate, jobId }) => {
  await gate.require('marketing', 'analyze', 'marketing.campaigns');
  const canOrders = await allowed(gate, 'orders');
  const { currency } = await ctxInfo(db);
  const p = await lastDays(db, 90);
  const [camps, trend, organic, sources] = await Promise.all([campaignPerformance(db, p), campaignTrend(db, await lastDays(db, 60)), organicPerformance(db, p), canOrders ? orderSources(db, p) : Promise.resolve([])]);
  const refs: Refs = []; const points: Point[] = []; const missing: string[] = [];
  if (!camps.length) return { output: { answer: { headline: 'No campaign data yet', points: [], nextActions: ['Connect an ad account or import an ad report.'], missing: ['Ad spend and campaign-linked orders'], specialists: ['Marketing Analyst'] } }, refs };
  if (!canOrders) missing.push('The Marketing Analyst may not read orders, so delivered and profitable orders cannot be linked to campaigns.');
  const ranked = [...camps].sort((a, b) => (b.contributionPerOrder ?? -1e9) - (a.contributionPerOrder ?? -1e9));
  const best = ranked.find((c) => c.contribution > 0), worst = [...camps].sort((a, b) => a.contribution - b.contribution)[0];
  for (const c of camps) await save(db, jobId, refs, { module: 'marketing', kind: 'campaign_economics', title: `${c.name}: ${c.delivered} delivered orders, contribution after ads ${fmt(c.contribution, currency)}`,
    severity: c.contribution < 0 ? 'warning' : 'positive', evidenceClass: 'calculated', confidence: 0.8, period: p, dedupeKey: `marketing:campaign:${c.id}`,
    summary: `Spend ${fmt(c.spend, currency)}, ${c.clicks} clicks (CTR ${c.ctrPct ?? '—'}%), ${c.orders} store orders, ${c.delivered} delivered. Platform-reported ROAS ${c.platformRoas ?? '—'}; delivered ROAS ${c.deliveredRoas ?? '—'}.`,
    limitations: ['Attribution = campaign recorded on the order.', 'Platform-reported conversions use the platform’s own attribution and are not store orders.'],
    evidence: [calc('Campaign economics', { spend: c.spend, clicks: c.clicks, orders: c.orders, delivered: c.delivered, deliveredRevenue: c.delivered_revenue, cogs: c.cogs, shipping: c.shipping, refunds: c.refunds }, p)] });
  if (best) points.push({ text: `Most profitable: ${best.name} — ${fmt(best.contributionPerOrder, currency)} kept per delivered order after product, delivery and ad costs (${best.delivered} delivered, spend ${fmt(best.spend, currency)}).`, evidenceClass: 'calculated', link: `/marketing/campaigns/${best.id}` });
  if (worst && worst.contribution < 0) points.push({ text: `${worst.name} has ${worst.clicks} clicks and ${worst.orders} orders but only ${worst.delivered} delivered: it lost ${fmt(-worst.contribution, currency)} after costs. Its platform ROAS (${worst.platformRoas ?? '—'}) looks better than what was delivered (${worst.deliveredRoas ?? '—'}).`, evidenceClass: 'calculated', link: `/marketing/campaigns/${worst.id}` });
  for (const c of trend.filter((x) => x.previous && x.spend > x.previous.spend * 1.15 && (x.contributionPerOrder ?? 0) < (x.previous.contributionPerOrder ?? 0)))
    points.push({ text: `${c.name}: spend rose ${Math.round((c.spend / c.previous!.spend - 1) * 100)}% in the last 30 days while profit per delivered order fell from ${fmt(c.previous!.contributionPerOrder)} to ${fmt(c.contributionPerOrder, currency)}.`, evidenceClass: 'calculated' });
  const topFmt = organic.byFormat[0];
  if (topFmt) points.push({ text: `Organic: ${topFmt.format}s on ${topFmt.platform} get the best engagement (${topFmt.avg_engagement_pct}% of reach, ${topFmt.posts} posts).`, evidenceClass: 'calculated' });
  const dep = sources.find((x) => x.source !== 'none' && x.share_pct >= 60);
  if (dep) points.push({ text: `${dep.share_pct}% of orders come from ${dep.source} — a dependency on one channel.`, evidenceClass: 'calculated' });
  const next = [];
  if (worst && worst.contribution < 0 && best) next.push(`Move part of the budget from ${worst.name} to ${best.name}, then compare delivered profit after 2 weeks (suggestion only — budget changes are made in the ad platform by you).`);
  next.push('Improve confirmation calls for campaigns with many cancelled or refused orders.');
  return { output: { answer: { headline: best ? `${best.name} brings the most profit per delivered order` : 'No campaign is profitable after costs yet', points, nextActions: next, missing, period: p, specialists: ['Marketing Analyst', 'Finance Analyst'] } satisfies Answer, campaigns: camps }, refs };
};

// ---------------- Operations Analyst ----------------
const analyze_operations: Handler = async ({ db, gate, jobId }) => {
  const { profile, currency } = await ctxInfo(db);
  const refs: Refs = []; const points: Point[] = []; const next: string[] = [];
  if (profile === 'ecommerce') {
    await gate.require('delivery', 'analyze', 'delivery.performance');
    const p = await lastDays(db, 60);
    const [d, f] = await Promise.all([deliveryPerformance(db, p), orderFunnel(db, p)]);
    const base = d.overall?.failure_rate_pct ?? 0;
    for (const r of d.byRegion.filter((x) => x.shipments >= 10 && (x.failure_rate_pct ?? 0) >= base + 10)) {
      await save(db, jobId, refs, { module: 'delivery', kind: 'delivery_failure', title: `${r.provider} in ${r.region}: ${r.failure_rate_pct}% failed`, severity: 'warning', evidenceClass: 'calculated', confidence: 0.9, period: p, dedupeKey: `ops:delivery:${r.provider_id}:${r.region}`,
        summary: `${r.failed} of ${r.shipments} shipments failed or returned vs ${base}% overall.`, evidence: [calc('Failed ÷ completed shipments', r, p)] });
      points.push({ text: `${r.provider} fails ${r.failure_rate_pct}% of deliveries in ${r.region} (${r.failed}/${r.shipments}) vs ${base}% overall.`, evidenceClass: 'calculated', link: '/delivery' });
    }
    points.push(...d.byProvider.map((x) => ({ text: `${x.provider}: ${x.delivered} delivered, ${x.failed} failed, ${x.late} late, average ${x.avg_days ?? '—'} days, shipping ${fmt(x.shipping_cost, currency)}.`, evidenceClass: 'verified_internal' as const })));
    if (f.unconfirmed_over_48h) points.push({ text: `${f.unconfirmed_over_48h} orders have waited over 48 hours for confirmation.`, evidenceClass: 'verified_internal', link: '/orders?status=new' });
    points.push({ text: `Cancellation rate ${f.cancellationRatePct ?? '—'}%, return rate ${f.returnRatePct ?? '—'}% over 60 days.`, evidenceClass: 'calculated' });
    const reasons = await many(db, `SELECT coalesce(cancel_reason, return_reason, 'not recorded') AS reason, count(*)::int n FROM orders WHERE status IN ('cancelled','returned') AND ordered_at::date >= $1 GROUP BY 1 ORDER BY 2 DESC LIMIT 5`, [p.from]);
    if (reasons.length) points.push({ text: `Main reasons for cancelled or returned orders: ${reasons.map((r) => `${r.reason} (${r.n})`).join(', ')}.`, evidenceClass: 'verified_internal' });
    next.push('Confirm orders by phone before shipping to the regions with high failure rates.', 'Compare delivery companies on the worst region for two weeks.');
    const cod = await codReconciliation(db);
    if (cod.summary.overdue_amount) points.push({ text: `${fmt(cod.summary.overdue_amount, currency)} of delivered COD orders is past the settlement delay.`, evidenceClass: 'verified_internal', link: '/delivery?tab=cod' });
    return { output: { answer: { headline: points.length ? 'Delivery and order handling' : 'No operational data', points, nextActions: next, missing: [], period: p, specialists: ['Operations Analyst'] } satisfies Answer }, refs };
  }
  if (profile === 'sme') {
    await gate.require('projects', 'analyze', 'projects.health');
    const ps = (await projectHealth(db)).filter((x) => x.status === 'active' || x.status === 'on_hold');
    for (const pr of ps.filter((x) => x.schedule !== 'on_track' || (x.marginErosionPts ?? 0) >= 5)) {
      await save(db, jobId, refs, { module: 'projects', kind: 'project_health', title: `${pr.name}: ${pr.schedule === 'late' ? 'late' : pr.schedule === 'blocked' ? 'blocked' : 'margin eroding'}`, severity: 'warning', evidenceClass: 'calculated', confidence: 0.8, dedupeKey: `ops:project:${pr.id}`,
        summary: `Planned margin ${pr.plannedMarginPct}% → forecast ${pr.forecastMarginPct}%; ${pr.milestones_late} late milestones${pr.blocker ? `; blocker: ${pr.blocker}` : ''}.`, evidence: [rec(pr.name, 'project', pr.id)] });
      points.push({ text: `${pr.name} (${pr.customer ?? 'internal'}): ${pr.schedule === 'late' ? `${pr.milestones_late} milestones late` : pr.blocker ? `blocked — ${pr.blocker}` : 'on schedule'}; margin ${pr.plannedMarginPct}% planned → ${pr.forecastMarginPct}% forecast.`, evidenceClass: 'calculated', link: `/projects/${pr.id}` });
    }
    if (!points.length) points.push({ text: `All ${ps.length} active projects are on schedule and within cost estimates.`, evidenceClass: 'calculated' });
    return { output: { answer: { headline: `${ps.length} active projects reviewed`, points, nextActions: ['Review margin-eroding projects with their managers this week.'], missing: [], specialists: ['Operations Analyst'] } satisfies Answer }, refs };
  }
  await gate.require('tasks', 'analyze', 'tasks.operations');
  const blocked = await many(db, `SELECT id, title, blocker FROM tasks WHERE status = 'blocked'`);
  return { output: { answer: { headline: blocked.length ? `${blocked.length} blocked tasks` : 'Nothing blocked', points: blocked.map((t) => ({ text: `${t.title}${t.blocker ? `: ${t.blocker}` : ''}`, evidenceClass: 'verified_internal' as const })), nextActions: [], missing: [], specialists: ['Operations Analyst'] } satisfies Answer }, refs };
};

// ---------------- Risk Analyst ----------------
const analyze_risks: Handler = async ({ db, gate }) => {
  await gate.require('risk', 'analyze', 'risk.evaluate');
  const run = await evaluateRisks(db, gate.job.actor?.userId ?? null);
  const top = await many(db, `SELECT id, title, severity, score, recommended_action, confidence FROM risks WHERE status NOT IN ('resolved','dismissed') ORDER BY score DESC NULLS FIRST LIMIT 6`);
  return { output: { run, answer: { headline: top.length ? `${top.length} risks need attention` : 'No open risks', specialists: ['Risk Analyst'],
    points: top.map((r) => ({ text: `${r.severity === 'review' ? 'Review required' : `${r.severity} (score ${r.score})`}: ${r.title}. ${r.recommended_action}`, evidenceClass: r.confidence === 'preliminary' ? 'hypothesis' as const : 'calculated' as const, link: `/risks/${r.id}` })),
    nextActions: ['Open the Risk Center, assign an owner to each high risk and record what you decide.'], missing: run.checks.filter((c) => c.status !== 'ok').map((c) => `${c.area}: ${c.note}`) } satisfies Answer }, refs: top.map((r) => ({ type: 'risk', id: r.id })) };
};

// ---------------- Strategy Architect: cross-functional ----------------
const diagnose_profitability: Handler = async ({ db, gate, jobId }) => {
  await gate.require('strategies', 'read', 'strategy.cross_functional');
  const { currency } = await ctxInfo(db);
  const can = { mk: await allowed(gate, 'marketing', 'read'), fin: await allowed(gate, 'finance', 'read'), ops: await allowed(gate, 'delivery', 'read'), sup: await allowed(gate, 'suppliers', 'read') };
  const cur = await lastDays(db, 30); const prevTo = new Date(new Date(`${cur.from}T00:00:00Z`).getTime() - 86400000).toISOString().slice(0, 10);
  const prev = { from: new Date(new Date(`${prevTo}T00:00:00Z`).getTime() - 29 * 86400000).toISOString().slice(0, 10), to: prevTo };
  const [a, b] = await Promise.all([profitability(db, cur), profitability(db, prev)]);
  const per = (x: typeof a, k: keyof typeof a.costs) => (x.funnel.delivered ? x.costs[k] / x.funnel.delivered : 0);
  const refs: Refs = []; const points: Point[] = []; const plan: { action: string; owner: string; effect: number }[] = []; const missing: string[] = [];
  points.push({ text: `Finance: delivered orders ${b.funnel.delivered} → ${a.funnel.delivered}; contribution ${fmt(b.contribution.amount, currency)} → ${fmt(a.contribution.amount, currency)} (margin ${b.contribution.marginPct ?? '—'}% → ${a.contribution.marginPct ?? '—'}%).`, evidenceClass: 'calculated', link: '/profitability' });
  const deltas = (['advertising', 'shipping', 'productCosts', 'refunds'] as const).map((k) => ({ k, before: per(b, k), after: per(a, k), effect: (per(a, k) - per(b, k)) * a.funnel.delivered }));
  for (const d of deltas.filter((x) => x.effect > 0).sort((x, y) => y.effect - x.effect)) {
    const label = { advertising: 'Advertising', shipping: 'Shipping', productCosts: 'Product cost', refunds: 'Refunds' }[d.k];
    points.push({ text: `${label} per delivered order rose from ${fmt(d.before, currency)} to ${fmt(d.after, currency)}, costing about ${fmt(d.effect, currency)} this month.`, evidenceClass: 'calculated' });
  }
  if (can.mk) {
    const t = await campaignTrend(db, await lastDays(db, 60));
    const bad = t.filter((c) => c.previous && c.spend > c.previous.spend * 1.15 && (c.contributionPerOrder ?? 0) < (c.previous.contributionPerOrder ?? 0));
    for (const c of bad) { points.push({ text: `Marketing: ${c.name} spend up while profit per delivered order fell (${fmt(c.previous!.contributionPerOrder)} → ${fmt(c.contributionPerOrder, currency)}); ${c.orders - c.delivered} of its ${c.orders} orders were not delivered.`, evidenceClass: 'calculated', link: `/marketing/campaigns/${c.id}` });
      plan.push({ action: `Cap the budget of ${c.name} and tighten its confirmation calls`, owner: 'Marketing', effect: Math.max(0, -c.contribution) }); }
  } else missing.push('Marketing data is not available to the AI for this user.');
  if (can.ops) {
    const [d1, d0] = await Promise.all([deliveryPerformance(db, cur), deliveryPerformance(db, prev)]);
    if ((d1.overall?.failure_rate_pct ?? 0) > (d0.overall?.failure_rate_pct ?? 0) + 3) {
      const w = [...d1.byRegion].filter((r) => r.shipments >= 5).sort((x, y) => (y.failure_rate_pct ?? 0) - (x.failure_rate_pct ?? 0))[0];
      points.push({ text: `Operations: delivery failures rose from ${d0.overall?.failure_rate_pct}% to ${d1.overall?.failure_rate_pct}%${w ? `; worst is ${w.provider} in ${w.region} (${w.failure_rate_pct}%)` : ''}.`, evidenceClass: 'calculated', link: '/delivery' });
      plan.push({ action: w ? `Switch or renegotiate ${w.provider} for ${w.region}` : 'Review delivery partners', owner: 'Operations', effect: (d1.byRegion.reduce((s, r) => s + r.failed, 0)) * (a.funnel.delivered ? a.costs.shipping / Math.max(a.funnel.delivered, 1) : 0) });
    }
  } else missing.push('Delivery data is not available to the AI for this user.');
  if (can.sup) {
    const pc = (await supplierPriceChanges(db, 5)).filter((x) => x.change_pct > 0);
    if (pc.length) { points.push({ text: `Suppliers: ${pc.map((x) => `${x.product} +${x.change_pct}% (${x.supplier})`).join('; ')}.`, evidenceClass: 'verified_internal', link: '/suppliers' });
      plan.push({ action: `Get competing quotes for ${pc.map((x) => x.product).join(', ')}`, owner: 'Purchasing', effect: pc.reduce((s, x) => s + (x.cost - x.prev_cost) * 30, 0) }); }
  }
  plan.sort((x, y) => y.effect - x.effect);
  await save(db, jobId, refs, { module: 'strategies', kind: 'profitability_diagnosis', title: `Why profit is ${a.contribution.amount < b.contribution.amount ? 'falling' : 'not rising'}: ${plan.length} coordinated actions`, severity: 'warning', evidenceClass: 'calculated', confidence: 0.7, period: cur, dedupeKey: 'strategy:profit_diagnosis',
    summary: points.map((p) => p.text).join('\n'), limitations: [...a.assumptions, 'Causes are shown as what changed in the records; other factors may also play a role.'], evidence: [calc('Profitability: last 30 days vs the 30 before', { current: a.costs, previous: b.costs, contribution: [b.contribution, a.contribution] }, cur)] });
  return { output: { answer: { headline: 'Cross-functional profitability review', points, period: cur, specialists: ['Marketing Analyst', 'Finance Analyst', 'Operations Analyst', 'Supplier Analyst', 'Strategy Architect'],
    nextActions: plan.length ? plan.map((x, i) => `${i + 1}. ${x.action} (${x.owner}${x.effect ? `, about ${fmt(x.effect, currency)} at stake` : ''})`) : ['No single cost explains the change; review the campaign list and product margins.'], missing } satisfies Answer, plan }, refs };
};

const weekly_priorities: Handler = async ({ db, gate }) => {
  const { profile, currency } = await ctxInfo(db);
  const items: { text: string; weight: number; link?: string; cls: Point['evidenceClass'] }[] = [];
  const missing: string[] = [];
  if (await allowed(gate, 'risk', 'read')) for (const r of await many(db, `SELECT id, title, score, recommended_action FROM risks WHERE status NOT IN ('resolved','dismissed') AND score IS NOT NULL ORDER BY score DESC LIMIT 3`))
    items.push({ text: `${r.title} — ${r.recommended_action}`, weight: r.score * 4, link: `/risks/${r.id}`, cls: 'calculated' });
   {
    const low = (await stockLevels(db)).filter((i) => i.flags.includes('low_stock') || i.flags.includes('out_of_stock')).sort((a, b) => b.sold_30 - a.sold_30).slice(0, 3);
    if (low.length) items.push({ text: `Reorder ${low.map((i) => `${i.name} (${i.qty} left)`).join(', ')}.`, weight: 60, link: '/stock', cls: 'calculated' });
  }
  if (profile === 'sme' && await allowed(gate, 'invoicing', 'read')) { const r = await receivables(db); if (r.overdueCount) items.push({ text: `Chase ${r.overdueCount} overdue invoices (${fmt(r.overdueTotal, currency)}).`, weight: 55, link: '/invoicing', cls: 'verified_internal' }); }
  if (profile === 'ecommerce' && await allowed(gate, 'delivery', 'read')) { const c = await codReconciliation(db); if (c.summary.overdue_amount) items.push({ text: `Reconcile ${fmt(c.summary.overdue_amount, currency)} of delivered COD orders past their settlement delay.`, weight: 58, link: '/delivery?tab=cod', cls: 'verified_internal' }); }
  if (await allowed(gate, 'opportunities', 'read')) for (const o of await many(db, `SELECT id, title, score FROM opportunities WHERE status = 'new' ORDER BY score DESC LIMIT 2`))
    items.push({ text: `Opportunity: ${o.title}.`, weight: 30 + Number(o.score) * 10, link: `/opportunities/${o.id}`, cls: 'calculated' });
  if (await allowed(gate, 'tasks', 'read')) { const t = await one(db, `SELECT count(*)::int n FROM tasks WHERE status IN ('overdue','blocked')`); if (t.n) items.push({ text: `${t.n} tasks are overdue or blocked.`, weight: 40, link: '/work', cls: 'verified_internal' }); }
  if (profile === 'shop' && await allowed(gate, 'expenses', 'read')) { const [pos, due] = await Promise.all([cashPosition(db), upcomingObligations(db, 7)]); if (due.total) items.push({ text: `${fmt(due.total, currency)} to pay in the next 7 days; recorded cash ${fmt(pos.amount, currency)}.`, weight: pos.amount < due.total ? 70 : 20, link: '/expenses', cls: 'calculated' }); }
  items.sort((a, b) => b.weight - a.weight);
  if (!items.length) missing.push('Not enough recorded activity to set priorities yet.');
  return { output: { answer: { headline: 'Your priorities this week', points: items.slice(0, 6).map((i) => ({ text: i.text, evidenceClass: i.cls, link: i.link })), nextActions: ['Pick the first two, assign them as tasks, and check back next week.'], missing, specialists: ['Strategy Architect', 'Risk Analyst', 'Product Analyst', 'Finance Analyst'] } satisfies Answer }, refs: [] };
};

const explain_sales_change: Handler = async ({ db, gate, jobId }) => {
  await gate.require('finance', 'analyze', 'finance.sales_change');
  const { currency } = await ctxInfo(db);
  const r = await one(db, `SELECT coalesce(sum(total_amount) FILTER (WHERE occurred_at >= current_date - 14),0)::float AS cur, coalesce(sum(total_amount) FILTER (WHERE occurred_at < current_date - 14 AND occurred_at >= current_date - 28),0)::float AS prev,
      count(DISTINCT occurred_at::date) FILTER (WHERE occurred_at >= current_date - 14)::int AS days_cur, count(DISTINCT occurred_at::date) FILTER (WHERE occurred_at < current_date - 14 AND occurred_at >= current_date - 28)::int AS days_prev
    FROM transactions WHERE deleted_at IS NULL`);
  const cats = await many(db, `SELECT coalesce(p.category, 'No category') AS category, coalesce(sum(l.line_total) FILTER (WHERE t.occurred_at >= current_date - 14),0)::float AS cur, coalesce(sum(l.line_total) FILTER (WHERE t.occurred_at < current_date - 14 AND t.occurred_at >= current_date - 28),0)::float AS prev
    FROM transaction_lines l JOIN transactions t ON t.id = l.transaction_id LEFT JOIN products p ON p.id = l.product_id WHERE t.deleted_at IS NULL AND t.occurred_at >= current_date - 28 GROUP BY 1 ORDER BY (coalesce(sum(l.line_total) FILTER (WHERE t.occurred_at >= current_date - 14),0) - coalesce(sum(l.line_total) FILTER (WHERE t.occurred_at < current_date - 14),0))`);
  const stockouts = (await stockLevels(db)).filter((i) => i.tracked && i.qty <= 0 && i.sold_prev_30 > 0);
  const change = r.prev ? Math.round(((r.cur - r.prev) / r.prev) * 1000) / 10 : null;
  const points: Point[] = [{ text: `Recorded sales: ${fmt(r.prev, currency)} in the previous 14 days → ${fmt(r.cur, currency)} in the last 14 days (${change ?? '—'}%).`, evidenceClass: 'verified_internal' }];
  if (r.days_cur < r.days_prev) points.push({ text: `Sales were recorded on ${r.days_cur} days, against ${r.days_prev} before. Days without entries may be missing records rather than no sales.`, evidenceClass: 'verified_internal' });
  for (const c of cats.filter((x) => x.cur < x.prev).slice(0, 3)) points.push({ text: `${c.category}: ${fmt(c.prev)} → ${fmt(c.cur, currency)}.`, evidenceClass: 'verified_internal' });
  if (stockouts.length) points.push({ text: `Out of stock now, though they sold before: ${stockouts.slice(0, 5).map((i) => i.name).join(', ')}. Missing stock can explain part of a drop.`, evidenceClass: 'calculated' });
  points.push({ text: 'The records show where the change happened, not why. Local events, competition or weather are not recorded here.', evidenceClass: 'unknown' });
  const refs: Refs = [];
  await save(db, jobId, refs, { module: 'finance', kind: 'sales_change', title: `Sales ${change !== null && change < 0 ? 'down' : 'up'} ${Math.abs(change ?? 0)}% over 14 days`, severity: (change ?? 0) < -15 ? 'warning' : 'info', evidenceClass: 'calculated', confidence: 0.8, dedupeKey: 'finance:sales_change_14d',
    summary: points.map((p) => p.text).join('\n'), limitations: ['Cause not established from the data.'], evidence: [calc('Sales by category, last 14 vs previous 14 days', cats)] });
  return { output: { answer: { headline: change === null ? 'Not enough sales to compare' : `Sales ${change < 0 ? 'down' : 'up'} ${Math.abs(change)}% over the last 2 weeks`, points, nextActions: ['Check that every day’s sales were entered.', ...(stockouts.length ? ['Restock the products that ran out.'] : []), 'Compare prices with nearby shops for the categories that dropped.'], missing: [], specialists: ['Finance Analyst', 'Product Analyst'] } satisfies Answer }, refs };
};

/** Finance Analyst, extended per workspace on top of the shared revenue/cost analysis. */
const analyze_finance: Handler = async (args) => {
  const { BASE_HANDLERS } = await import('./orchestrator.js');
  const base = await BASE_HANDLERS.analyze_finance(args);
  const { db, gate, jobId } = args;
  const { profile, currency } = await ctxInfo(db);
  const refs: Refs = [...base.refs]; const points: Point[] = []; const missing: string[] = [];
  const o: any = base.output ?? {};
  if (o.revenue) points.push({ text: `Revenue ${fmt(o.revenue.revenue, currency)} from ${o.revenue.transactions} records (${o.period.from} → ${o.period.to})${o.revenue.revenueChangePct !== null ? `, ${o.revenue.revenueChangePct}% vs the previous period` : ''}.`, evidenceClass: 'calculated' });
  if (o.costs?.grossMarginPct !== null && o.costs?.grossMarginPct !== undefined) points.push({ text: `Gross margin ${o.costs.grossMarginPct}% on sales with a known cost (${o.costs.costCoveragePct}% of sales).`, evidenceClass: 'calculated' });
  if (profile === 'sme' && await allowed(gate, 'invoicing')) {
    const [r, f] = await Promise.all([receivables(db), cashForecast(db, 60)]);
    points.push({ text: `Clients owe ${fmt(r.total, currency)}, of which ${fmt(r.overdueTotal, currency)} is overdue (${r.overdueCount} invoices).`, evidenceClass: 'verified_internal', link: '/invoicing' });
    points.push({ text: `Cash forecast (estimate): lowest point ${fmt(f.lowest.balance, currency)} around ${f.lowest.date}, starting from ${fmt(f.start.amount, currency)}.`, evidenceClass: 'ai_estimate', link: '/invoicing?tab=cash' });
    if (r.paymentTrend?.recent_days_late !== null && r.paymentTrend?.earlier_days_late !== null) points.push({ text: `Clients pay on average ${r.paymentTrend.recent_days_late} days late recently, against ${r.paymentTrend.earlier_days_late} days before.`, evidenceClass: 'calculated' });
    await save(db, jobId, refs, { module: 'invoicing', kind: 'cash_forecast', title: `Cash forecast: lowest ${fmt(f.lowest.balance, currency)} around ${f.lowest.date}`, severity: f.lowest.balance < 0 ? 'critical' : 'info', evidenceClass: 'ai_estimate', confidence: f.confidence === 'low' ? 0.4 : 0.65, dedupeKey: 'finance:cash_forecast',
      summary: `Expected client payments ${fmt(f.totals.inflow, currency)}; obligations ${fmt(f.totals.outflow, currency)} over ${f.horizonDays} days.`, limitations: f.assumptions, evidence: [calc('Weekly cash forecast', f.weeks)] });
  }
  if (profile === 'ecommerce' && await allowed(gate, 'orders')) {
    const pr = await profitability(db, await lastDays(db, 30));
    points.push({ text: `Last 30 days: orders placed ${fmt(pr.funnel.placed_value, currency)}, delivered ${fmt(pr.funnel.delivered_value, currency)}, collected ${fmt(pr.funnel.collected, currency)}, still to collect ${fmt(pr.funnel.outstanding, currency)}.`, evidenceClass: 'calculated', link: '/profitability' });
    points.push({ text: `Contribution after product, delivery, refunds and ads: ${fmt(pr.contribution.amount, currency)} (${pr.contribution.marginPct ?? '—'}% of delivered sales).`, evidenceClass: 'calculated' });
    if ((pr.costCoveragePct ?? 0) < 90) missing.push(`Product cost known for ${pr.costCoveragePct ?? 0}% of delivered revenue.`);
  }
  if (profile === 'shop' && await allowed(gate, 'expenses')) {
    const [pos, due] = await Promise.all([cashPosition(db), upcomingObligations(db, 14)]);
    points.push({ text: `Recorded cash: ${fmt(pos.amount, currency)} (${pos.basis}). Due in 14 days: ${fmt(due.total, currency)}.`, evidenceClass: pos.confidence === 'low' ? 'ai_estimate' : 'calculated', link: '/expenses' });
  }
  return { output: { ...o, answer: { headline: 'Money: what came in, what went out', points, nextActions: [], missing, period: o.period ?? null, specialists: ['Finance Analyst'] } satisfies Answer }, refs };
};

export const EXTRA_HANDLERS: Record<string, Handler> = { analyze_stock, analyze_suppliers, analyze_marketing, analyze_operations, analyze_risks, diagnose_profitability, weekly_priorities, explain_sales_change, analyze_finance };

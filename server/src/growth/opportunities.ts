import { type Db, one } from '../db/pool.js';
import { audit } from '../core/audit.js';
import { getEdition } from '../core/registry.js';
import * as M from '../intelligence/metrics.js';
import type { AiGate } from '../ai/permissions.js';
import type { EvidenceInput } from '../ai/orchestrator.js';

/**
 * Opportunity engine: versioned, edition-parameterised templates over calculated metrics.
 * Impact ranges are produced only when the data supports them, with the basis and assumptions stated.
 */
interface Candidate {
  template: string; version: number; title: string; category: string; problem: string; expectedOutcome: string;
  impactLow: number | null; impactHigh: number | null; impactBasis: string | null;
  effort: 'low' | 'medium' | 'high'; timeToValue: number; costEstimate: string; confidence: number;
  risks: string[]; assumptions: string[]; limitations: string[]; nextAction: string; kpiKey: string;
  dedupeKey: string; evidence: EvidenceInput[]; data?: unknown;
}

export const SCORING = { version: 1, weights: { impact: 0.35, confidence: 0.25, effort: 0.15, timeToValue: 0.15, dataQuality: 0.1 } };

type Template = (db: Db, p: M.Period, params: Record<string, any>, ctx: { currency: string; revenue: number }) => Promise<Candidate[]>;
const r2 = (n: number) => Math.round(n * 100) / 100;
const calc = (label: string, p: M.Period, c: unknown): EvidenceInput => ({ kind: 'calculation', evidenceClass: 'calculated', label, periodStart: p.from, periodEnd: p.to, calculation: c });

export const TEMPLATES: Record<string, Template> = {
  async reactivate_inactive_customers(db, p, params) {
    const days = Number(params.inactivity_days ?? 120);
    const c = await M.customerMetrics(db, p, days);
    if (!c.sufficientHistory || c.atRisk.length < 5) return [];
    const aov = c.atRisk.reduce((s, x) => s + x.lifetime_value / x.transactions, 0) / c.atRisk.length;
    return [{
      template: 'reactivate_inactive_customers', version: 1, category: 'retention',
      title: `Win back ${c.atRisk.length} repeat customers inactive for ${days}+ days`,
      problem: `${c.atRisk.length} customers who bought at least twice have not purchased for more than ${days} days.`,
      expectedOutcome: 'Recover a share of lapsed repeat customers with a targeted re-engagement offer.',
      impactLow: r2(c.atRisk.length * 0.1 * aov), impactHigh: r2(c.atRisk.length * 0.25 * aov),
      impactBasis: `${c.atRisk.length} customers × 10–25% reactivation × one average order (${r2(aov)})`,
      effort: 'low', timeToValue: 0.9, costEstimate: 'Staff time plus any discount offered', confidence: 0.6,
      risks: ['Discounting can erode margin', 'Contact details may be missing or outdated'],
      assumptions: ['10–25% reactivation rate is an assumption, not observed data', 'Reactivated customers place at least one average order'],
      limitations: c.limitations, nextAction: 'Prepare an outreach list and a re-engagement message', kpiKey: 'active_customers',
      dedupeKey: `reactivate:${days}`, data: { customerIds: c.atRisk.map((x) => x.id) },
      evidence: [calc('Customers with ≥2 purchases and no purchase in the inactivity window', p, { count: c.atRisk.length, inactivityDays: days, avgOrder: r2(aov) }),
        ...c.atRisk.slice(0, 10).map((x) => ({ kind: 'record' as const, evidenceClass: 'verified_internal', label: `${x.name} — last purchase ${x.last_purchase}`, refType: 'customer', refId: x.id }))],
    }];
  },

  async bundle_frequent_pairs(db, p, params) {
    const m = await M.productMetrics(db, p, Number(params.min_support ?? 3));
    const top = m.pairs[0];
    if (!top) return [];
    const b = await one(db, `SELECT coalesce(avg(l.unit_price), avg(l.line_total / nullif(l.quantity,0)))::float AS price FROM transaction_lines l WHERE l.product_id = $1`, [top.b_id]);
    const aOnly = Math.max(0, top.a_orders - top.together);
    const price = b?.price ?? null;
    return [{
      template: 'bundle_frequent_pairs', version: 1, category: 'revenue_per_customer',
      title: `Bundle "${top.a_name}" with "${top.b_name}"`,
      problem: `These items were bought together in ${top.together} orders; ${aOnly} orders contained "${top.a_name}" without "${top.b_name}".`,
      expectedOutcome: 'Raise items per order by offering the pair as a bundle or cross-sell.',
      impactLow: price ? r2(aOnly * 0.05 * price) : null, impactHigh: price ? r2(aOnly * 0.15 * price) : null,
      impactBasis: price ? `${aOnly} orders with only "${top.a_name}" × 5–15% added attach rate × average price of "${top.b_name}" (${r2(price)})` : null,
      effort: 'low', timeToValue: 0.8, costEstimate: 'Bundle discount, if any', confidence: Math.min(0.85, 0.4 + top.together / 50),
      risks: ['Bundle discount may cannibalise full-price sales'], assumptions: ['5–15% uplift in attach rate is an assumption'],
      limitations: m.limitations, nextAction: 'Draft a bundle offer and test it for one month', kpiKey: 'avg_order_value',
      dedupeKey: `bundle:${top.a_id}:${top.b_id}`, data: { pair: top },
      evidence: [calc('Orders containing both products (co-occurrence count)', p, top),
        { kind: 'record', evidenceClass: 'verified_internal', label: top.a_name, refType: 'product', refId: top.a_id }, { kind: 'record', evidenceClass: 'verified_internal', label: top.b_name, refType: 'product', refId: top.b_id }],
    }];
  },

  async improve_low_margin_items(db, p, params) {
    const thr = Number(params.margin_threshold ?? 0.2) * 100;
    const m = await M.productMetrics(db, p);
    const low = m.products.filter((x) => x.margin_pct !== null && x.margin_pct < thr && (x.revenue_share_pct ?? 0) >= 2).slice(0, 5);
    if (!low.length) return [];
    const rev = low.reduce((s, x) => s + x.revenue, 0);
    return [{
      template: 'improve_low_margin_items', version: 1, category: 'pricing_margin',
      title: `Improve margin on ${low.length} item(s) below ${thr}% gross margin`,
      problem: `${low.map((x) => `${x.name} (${x.margin_pct}%)`).join(', ')} contribute ${r2(rev)} of revenue at low margin.`,
      expectedOutcome: 'Raise gross margin via price review, supplier renegotiation or cost reduction.',
      impactLow: r2(rev * 0.03), impactHigh: r2(rev * 0.05), impactBasis: `Revenue of these items (${r2(rev)}) × 3–5% price or cost improvement, volume unchanged`,
      effort: 'medium', timeToValue: 0.7, costEstimate: 'Review time; possible volume loss', confidence: 0.55,
      risks: ['Price increases may reduce volume', 'Competitor prices are not known'], assumptions: ['Volume stays constant after the change'],
      limitations: m.limitations, nextAction: 'Prepare a price proposal and compare supplier costs', kpiKey: 'gross_margin_pct',
      dedupeKey: `low_margin:${low.map((x) => x.id).sort().join(',')}`, data: { products: low.map((x) => ({ id: x.id, name: x.name, margin_pct: x.margin_pct })) },
      evidence: low.map((x) => ({ kind: 'record' as const, evidenceClass: 'calculated', label: `${x.name}: margin ${x.margin_pct}%, revenue ${x.revenue}`, refType: 'product', refId: x.id })),
    }];
  },

  async grow_repeat_purchases(db, p) {
    const c = await M.customerMetrics(db, p);
    if (!c.sufficientHistory || c.repeatRatePct === null || c.repeatRatePct >= 30 || c.activeCustomers < 20) return [];
    const oneTime = c.activeCustomers - c.repeatCustomers;
    const aov = c.revenuePerCustomer ?? 0;
    return [{
      template: 'grow_repeat_purchases', version: 1, category: 'retention',
      title: `Turn more first-time buyers into repeat customers (repeat rate ${c.repeatRatePct}%)`,
      problem: `${oneTime} of ${c.activeCustomers} customers bought only once in the period.`,
      expectedOutcome: 'Increase the repeat-purchase rate with follow-up, loyalty or subscription offers.',
      impactLow: r2(oneTime * 0.05 * aov), impactHigh: r2(oneTime * 0.1 * aov), impactBasis: `${oneTime} one-time customers × 5–10% conversion × revenue per customer (${r2(aov)})`,
      effort: 'medium', timeToValue: 0.5, costEstimate: 'Programme set-up and incentives', confidence: 0.5,
      risks: ['Loyalty incentives cost margin'], assumptions: ['5–10% conversion is an assumption'], limitations: c.limitations,
      nextAction: 'Draft a post-purchase follow-up sequence', kpiKey: 'repeat_rate', dedupeKey: 'repeat_rate',
      evidence: [calc('Repeat customers / active customers', p, { repeat: c.repeatCustomers, active: c.activeCustomers })],
    }];
  },

  async reduce_top_expense_category(db, p) {
    const c = await M.costSummary(db, p);
    const top = c.byCategory[0];
    if (!top || !c.expenses || top.total / c.expenses < 0.25 || top.category === 'uncategorised') return [];
    return [{
      template: 'reduce_top_expense_category', version: 1, category: 'cost',
      title: `Review "${top.category}" spending (${Math.round((top.total / c.expenses) * 100)}% of expenses)`,
      problem: `"${top.category}" totalled ${r2(top.total)} over ${top.n} records in the period.`,
      expectedOutcome: 'Lower operating costs through supplier comparison or usage review.',
      impactLow: r2(top.total * 0.05), impactHigh: r2(top.total * 0.1), impactBasis: `Category spend (${r2(top.total)}) × 5–10% reduction`,
      effort: 'medium', timeToValue: 0.6, costEstimate: 'Review time', confidence: 0.5,
      risks: ['Cheaper suppliers may reduce quality'], assumptions: ['A 5–10% saving is achievable — not verified'], limitations: c.limitations,
      nextAction: 'Prepare a supplier comparison for this category', kpiKey: 'expenses', dedupeKey: `expense:${top.category.toLowerCase()}`,
      evidence: [calc('Expenses by category', p, c.byCategory.slice(0, 5))],
    }];
  },

  async customer_concentration_risk(db, p, params) {
    const thr = Number(params.share_threshold ?? 0.3) * 100;
    const c = await M.customerMetrics(db, p);
    const top = c.topCustomers[0];
    if (!top || c.topCustomerSharePct === null || c.topCustomerSharePct < thr) return [];
    return [{
      template: 'customer_concentration_risk', version: 1, category: 'acquisition',
      title: `Reduce dependence on ${top.name} (${c.topCustomerSharePct}% of revenue)`,
      problem: `One customer accounts for ${c.topCustomerSharePct}% of identified revenue; losing it would materially affect the business.`,
      expectedOutcome: 'Diversify revenue by acquiring similar customers in the same segment.',
      impactLow: null, impactHigh: null, impactBasis: null,
      effort: 'high', timeToValue: 0.3, costEstimate: 'Sales and marketing effort', confidence: 0.8,
      risks: ['Acquisition costs are unknown'], assumptions: [], limitations: [...c.limitations, 'Impact not estimated: no data on acquisition rates'],
      nextAction: 'Research similar prospects and draft an acquisition plan', kpiKey: 'active_customers', dedupeKey: `concentration:${top.id}`,
      evidence: [{ kind: 'record', evidenceClass: 'verified_internal', label: `${top.name}: ${top.revenue} revenue`, refType: 'customer', refId: top.id }, calc('Top customer revenue / identified revenue', p, { share: c.topCustomerSharePct })],
    }];
  },
};

export function score(c: Candidate, ctx: { revenue: number; dataQuality: number }) {
  const w = SCORING.weights;
  const impact = c.impactHigh !== null && ctx.revenue > 0 ? Math.min(1, ((c.impactLow! + c.impactHigh) / 2 / ctx.revenue) * 10) : 0.2;
  const effort = { low: 1, medium: 0.6, high: 0.3 }[c.effort];
  const parts = { impact: r2(impact), confidence: c.confidence, effort, timeToValue: c.timeToValue, dataQuality: r2(ctx.dataQuality) };
  const total = r2(parts.impact * w.impact + parts.confidence * w.confidence + parts.effort * w.effort + parts.timeToValue * w.timeToValue + parts.dataQuality * w.dataQuality);
  return { total, breakdown: { ...parts, weights: w, scoringVersion: SCORING.version, note: c.impactHigh === null ? 'Impact not estimated; neutral impact score used' : 'Impact normalised to period revenue' } };
}

export async function discoverOpportunities(db: Db, gate: AiGate, jobId: string | null, editionId: string) {
  const ed = getEdition(editionId);
  const p = await M.defaultPeriod(db);
  if (!p) return { created: [], existing: 0, skipped: ['No sales data yet'], period: null };
  for (const m of ['customers', 'products', 'finance']) await gate.check(m, 'analyze', `opportunities.read_${m}`);
  const allowedModules = new Set(gate.checks.filter((c) => c.allowed && c.level === 'analyze').map((c) => c.module));
  const needs: Record<string, string> = { reactivate_inactive_customers: 'customers', bundle_frequent_pairs: 'products', improve_low_margin_items: 'products', grow_repeat_purchases: 'customers', reduce_top_expense_category: 'finance', customer_concentration_risk: 'customers' };
  const rev = await M.revenueSummary(db, p);
  const dq = (await M.dataQuality(db)).score ?? 50;
  const t = await one(db, `SELECT currency FROM tenants`);
  const created: string[] = []; const skipped: string[] = []; let existing = 0;
  for (const use of ed.opportunityTemplates) {
    if (!allowedModules.has(needs[use.key])) { skipped.push(`${use.key}: AI lacks Analyze on ${needs[use.key]}`); continue; }
    const cands = await TEMPLATES[use.key](db, p, use.params ?? {}, { currency: t.currency, revenue: rev.revenue ?? 0 });
    if (!cands.length) skipped.push(`${use.key}: conditions not met or insufficient data`);
    for (const c of cands) {
      if (!c.evidence.length) continue; // evidence validation: no evidence, no opportunity
      await gate.require('opportunities', 'prepare', 'opportunities.create', { template: c.template });
      const s = score(c, { revenue: rev.revenue ?? 0, dataQuality: dq / 100 });
      const r = await one(db, `INSERT INTO opportunities (tenant_id, template_key, template_version, title, category, problem, expected_outcome, impact_low, impact_high, impact_currency, impact_basis,
          effort, cost_estimate, confidence, risks, assumptions, data_limitations, next_action, kpi_key, score, score_breakdown, dedupe_key, ai_job_id, data)
        VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)
        ON CONFLICT (tenant_id, dedupe_key) WHERE status IN ('new','under_review','accepted') DO NOTHING RETURNING id`,
        [c.template, c.version, c.title, c.category, c.problem, c.expectedOutcome, c.impactLow, c.impactHigh, c.impactHigh !== null ? t.currency : null, c.impactBasis,
          c.effort, c.costEstimate, c.confidence, c.risks, c.assumptions, c.limitations, c.nextAction, c.kpiKey, s.total, JSON.stringify({ ...s.breakdown, period: p }), c.dedupeKey, jobId, JSON.stringify(c.data ?? {})]);
      if (!r) { existing++; continue; }
      const { saveEvidence } = await import('../ai/orchestrator.js');
      await saveEvidence(db, 'opportunity', r.id, c.evidence);
      await db.query(`INSERT INTO opportunity_events (tenant_id, opportunity_id, to_status, note) VALUES (app_tenant(), $1, 'new', 'Discovered by opportunity engine')`, [r.id]);
      await audit(db, { tenantId: gate.job.tenantId, actorType: 'ai', aiJobId: jobId, actorUserId: gate.job.actor?.userId, action: 'opportunity.created', targetType: 'opportunity', targetId: r.id, after: { title: c.title, score: s.total } });
      created.push(r.id);
    }
  }
  return { created, existing, skipped, period: p };
}

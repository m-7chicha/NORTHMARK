import { z } from 'zod';
import { type Db, one } from '../db/pool.js';
import { audit } from '../core/audit.js';
import { checkLimit, type Ctx, loadCtx, loadEntitlements } from '../core/context.js';
import { notify, recipientsWith } from '../core/notify.js';
import { DEFAULT_TENANT_SETTINGS, getEdition, type AiLevel } from '../core/registry.js';
import { badRequest } from '../lib/errors.js';
import * as M from '../intelligence/metrics.js';
import { AiGate, AiPermissionDenied } from './permissions.js';
import { AiUnavailableError, getProvider } from './provider.js';
import { discoverOpportunities } from '../growth/opportunities.js';
import { draftStrategyFromOpportunity, evaluateStrategy } from '../growth/strategies.js';
import { warningEvidence } from '../team/accountability.js';
import { webSearch } from './research.js';
import { EXTRA_HANDLERS } from './specialists.js';

export const WORKFLOW_VERSION = 'orchestrator@1.0';

// ---------------- specialist registry ----------------
export interface Specialist { id: string; name: string; description: string; modules: string[]; taskTypes: string[]; promptVersion: string }
export const SPECIALISTS: Specialist[] = [
  { id: 'orchestrator', name: 'Orchestrator', description: 'Routes requests to the right specialist', modules: [], taskTypes: ['ask'], promptVersion: '1' },
  { id: 'file_analyst', name: 'File Analyst', description: 'Extraction and classification of uploaded files', modules: ['intake'], taskTypes: ['classify_file'], promptVersion: '1' },
  { id: 'data_analyst', name: 'Data Analyst', description: 'Mapping, validation and data quality', modules: ['data'], taskTypes: ['assess_data_quality'], promptVersion: '1' },
  { id: 'finance_analyst', name: 'Finance Analyst', description: 'Revenue, costs and margins', modules: ['finance'], taskTypes: ['analyze_finance', 'explain_sales_change'], promptVersion: '1' },
  { id: 'customer_analyst', name: 'Customer Analyst', description: 'Behaviour, retention and segments', modules: ['customers'], taskTypes: ['analyze_customers'], promptVersion: '1' },
  { id: 'product_analyst', name: 'Product Analyst', description: 'Products, services, pricing and combinations', modules: ['products'], taskTypes: ['analyze_products', 'analyze_stock'], promptVersion: '1' },
  { id: 'market_researcher', name: 'Market Researcher', description: 'Competitors, markets, demand and sources', modules: ['market'], taskTypes: ['research_market'], promptVersion: '1' },
  { id: 'opportunity_analyst', name: 'Opportunity Analyst', description: 'Discovery, evidence and prioritisation', modules: ['opportunities', 'customers', 'products', 'finance'], taskTypes: ['discover_opportunities'], promptVersion: '1' },
  { id: 'strategy_architect', name: 'Strategy Architect', description: 'Structured plans and actions', modules: ['strategies', 'opportunities'], taskTypes: ['draft_strategy', 'diagnose_profitability', 'weekly_priorities'], promptVersion: '1' },
  { id: 'execution_assistant', name: 'Execution Assistant', description: 'Prepares authorised actions', modules: ['execution'], taskTypes: ['prepare_action'], promptVersion: '1' },
  { id: 'performance_evaluator', name: 'Performance Evaluator', description: 'Baseline and outcome measurement', modules: ['performance', 'strategies'], taskTypes: ['evaluate_strategy'], promptVersion: '1' },
  { id: 'marketing_analyst', name: 'Marketing Analyst', description: 'Campaigns, ad efficiency, content results and their effect on delivered, collected and profitable orders', modules: ['marketing', 'orders'], taskTypes: ['analyze_marketing'], promptVersion: '1' },
  { id: 'operations_analyst', name: 'Operations Analyst', description: 'Delivery, order processing, projects and recurring inefficiencies', modules: ['delivery', 'orders', 'projects', 'tasks'], taskTypes: ['analyze_operations'], promptVersion: '1' },
  { id: 'supplier_analyst', name: 'Supplier Analyst', description: 'Supplier prices, reliability, dependency and purchasing needs', modules: ['suppliers', 'stock'], taskTypes: ['analyze_suppliers'], promptVersion: '1' },
  { id: 'risk_analyst', name: 'Risk Analyst', description: 'Runs the risk engine and explains the main exposures', modules: ['risk'], taskTypes: ['analyze_risks'], promptVersion: '1' },
  { id: 'content_studio', name: 'Content Studio', description: 'Marketing copy grounded in the product catalogue', modules: ['marketing'], taskTypes: [], promptVersion: '1' },
  { id: 'team_coordinator', name: 'Team Coordinator', description: 'Task, blocker and accountability summaries', modules: ['tasks', 'team'], taskTypes: ['summarize_warning', 'summarize_team'], promptVersion: '1' },
];
export const specialistFor = (taskType: string) => SPECIALISTS.find((s) => s.taskTypes.includes(taskType));

/** Request classifier: maps a free-text request to a task type (transparent keyword routing). */
export function classifyRequest(text: string, profile: 'shop' | 'ecommerce' | 'sme' = 'sme'): { taskType: string; reason: string } {
  const t = text.toLowerCase();
  // Most specific intents first. French and Arabic keywords are included for the main questions.
  const rules: [RegExp, string, ('shop' | 'ecommerce' | 'sme')[]?][] = [
    [/why.*(sales|revenue).*(down|drop|decreas|fall)|pourquoi.*(vente|chiffre).*(baiss|diminu)|لماذا.*(المبيعات|انخفض)/, 'explain_sales_change'],
    [/what should (i|we) (improve|do|focus)|this week|priorit|que dois-je|cette semaine|أولويات|هذا الأسبوع/, 'weekly_priorities'],
    [/reorder|restock|run out|out of stock|low stock|slow.?mov|stock|inventor|réapprovision|rupture|recommander|مخزون|إعادة الطلب/, 'analyze_stock', ['shop', 'ecommerce']],
    [/weak margin|low margin|marge faible|best.?sell|sell (best|fastest)|bought together|bundle|se vend|meilleures ventes/, 'analyze_stock', ['shop', 'ecommerce']],
    [/supplier|purchase cost|price increase|procure|fournisseur|achat|مورد/, 'analyze_suppliers'],
    [/campaign|ad spend|ads\b|advertis|roas|cpa|marketing|content|reel|tiktok|instagram|campagne|publicit|إعلان|حملة/, 'analyze_marketing', ['ecommerce']],
    [/profit(ab)? .*(not|without|isn)|why.*profit|more orders.*(no|less) profit|rentabilit|ربح/, 'diagnose_profitability', ['ecommerce']],
    [/deliver|courier|cod|cash on delivery|failed|return|livraison|livreur|توصيل/, 'analyze_operations', ['ecommerce']],
    [/project|milestone|delay|blocked|projet|retard|مشروع/, 'analyze_operations', ['sme']],
    [/risk|danger|threat|exposure|risque|خطر|مخاطر/, 'analyze_risks'],
    [/cash|liquid|60 days|trésorerie|سيولة/, 'analyze_finance'],
    [/opportunit|grow|increase sales|ideas?\b|opportunité|croissance|فرص/, 'discover_opportunities'],
    [/competitor|market|trend|pricing research|demand|concurren|marché|منافس|سوق/, 'research_market'],
    [/customer|client|retention|churn|repeat|segment|renewal|fidél|عملاء|زبائن/, 'analyze_customers'],
    [/product|service|bundle|margin by item|produit/, 'analyze_products'],
    [/revenue|cost|expense|profit|margin|finance|dépense|chiffre|إيرادات|مصاريف/, 'analyze_finance'],
    [/data quality|missing|duplicate|clean/, 'assess_data_quality'],
    [/team|task|overdue|missed|blocker|workload|tâche|équipe|فريق|مهام/, 'summarize_team'],
  ];
  for (const [re, tt, only] of rules) if ((!only || only.includes(profile)) && re.test(t)) return { taskType: tt, reason: `matched ${re.source.slice(0, 60)} for the ${profile} workspace` };
  return { taskType: profile === 'sme' ? 'assess_data_quality' : 'weekly_priorities', reason: 'no specific intent detected' };
}

// ---------------- findings & evidence ----------------
export interface EvidenceInput { kind: 'record' | 'dataset' | 'file' | 'kpi' | 'url' | 'calculation' | 'task'; evidenceClass: string; label: string; refType?: string; refId?: string; url?: string; accessedAt?: string; excerpt?: string; periodStart?: string; periodEnd?: string; calculation?: unknown }

export async function saveEvidence(db: Db, ownerType: string, ownerId: string, items: EvidenceInput[]) {
  for (const e of items) {
    await db.query(`INSERT INTO evidence_refs (tenant_id, owner_type, owner_id, kind, evidence_class, ref_type, ref_id, url, accessed_at, label, excerpt, period_start, period_end, calculation)
      VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [ownerType, ownerId, e.kind, e.evidenceClass, e.refType ?? null, e.refId ?? null, e.url ?? null, e.accessedAt ?? null, e.label.slice(0, 500), e.excerpt?.slice(0, 2000) ?? null, e.periodStart ?? null, e.periodEnd ?? null, e.calculation ? JSON.stringify(e.calculation) : null]);
  }
}

export interface FindingInput { module: string; kind: string; title: string; summary: string; evidenceClass: 'verified_internal' | 'external_sourced' | 'calculated' | 'ai_estimate' | 'hypothesis' | 'unknown'; confidence?: number; limitations?: string[]; period?: M.Period | null; severity?: 'info' | 'positive' | 'warning' | 'critical'; data?: unknown; dedupeKey?: string; evidence: EvidenceInput[] }

export async function saveFinding(db: Db, jobId: string, f: FindingInput) {
  if (!f.evidence.length) throw new Error('Findings must be evidence-linked');
  if (f.dedupeKey) await db.query(`UPDATE ai_findings SET status = 'superseded' WHERE dedupe_key = $1 AND status = 'active'`, [f.dedupeKey]);
  const r = await one(db, `INSERT INTO ai_findings (tenant_id, ai_job_id, module_id, kind, title, summary, evidence_class, confidence, limitations, period_start, period_end, severity, data, dedupe_key)
    VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
    [jobId, f.module, f.kind, f.title, f.summary, f.evidenceClass, f.confidence ?? null, f.limitations ?? [], f.period?.from ?? null, f.period?.to ?? null, f.severity ?? 'info', JSON.stringify(f.data ?? {}), f.dedupeKey ?? null]);
  await saveEvidence(db, 'finding', r.id, f.evidence);
  return r.id as string;
}

/** Context builder: minimum company context — profile essentials, terminology and *verified* facts only. */
async function buildContext(db: Db, gate: AiGate) {
  const t = await one(db, `SELECT name, edition_id, currency, business_models FROM tenants`);
  const facts = await db.query(`SELECT key, value FROM company_facts WHERE verified ORDER BY created_at DESC LIMIT 30`);
  const profile = (await gate.check('profile', 'read', 'context.profile')).allowed ? (await one(db, `SELECT data FROM business_profiles`))?.data : null;
  return { company: t.name, currency: t.currency, businessModels: t.business_models, terminology: getEdition(t.edition_id).terminology, industry: profile?.industry ?? null, objectives: profile?.objectives ?? [], verifiedFacts: facts.rows };
}

/** Optional AI narrative over already-calculated metrics. Absent provider ⇒ no narrative (never fabricated). */
const Narrative = z.object({ headline: z.string().max(200), summary: z.string().max(1500), caveats: z.array(z.string().max(300)).max(5) });
export async function narrate(gate: AiGate, module: string, task: string, metrics: unknown, usage: { inputTokens: number; outputTokens: number }) {
  const p = getProvider();
  if (!p.available) return { narrative: null, note: p.unavailableReason };
  const ctx = await buildContext(gate.db, gate);
  try {
    const r = await p.generate({
      system: 'You are a business analyst for a small or medium company. Explain calculated metrics in plain business language. Use only the numbers provided; if data is insufficient say so. Never invent figures.',
      instruction: `Task: ${task}. Company context: ${JSON.stringify(ctx)}. Summarise the calculated metrics below for the owner.`,
      data: JSON.stringify(metrics).slice(0, 60_000), schema: Narrative, maxTokens: 2000, effort: 'low',
    });
    usage.inputTokens += r.usage.inputTokens; usage.outputTokens += r.usage.outputTokens;
    return { narrative: r.output, note: `${r.provider}:${r.model}` };
  } catch (e) {
    return { narrative: null, note: `AI narrative unavailable: ${(e as Error).message}` };
  }
}

// ---------------- specialist handlers ----------------
export type Handler = (a: { db: Db; gate: AiGate; jobId: string; input: any; usage: { inputTokens: number; outputTokens: number }; settings: typeof DEFAULT_TENANT_SETTINGS; editionId: string }) => Promise<{ output: unknown; refs: { type: string; id: string }[] }>;

export async function periodOrNull(db: Db, input: any): Promise<M.Period | null> {
  if (input?.from && input?.to) return { from: input.from, to: input.to };
  return M.defaultPeriod(db);
}

export const insufficient = async (db: Db, jobId: string, module: string, kind: string, what: string) => {
  const id = await saveFinding(db, jobId, { module, kind, title: `Not enough data for ${what}`, summary: `No ${what} records are available yet. Upload sales, product, customer or expense files through Universal Intake, or connect a platform.`,
    evidenceClass: 'unknown', severity: 'info', dedupeKey: `${kind}:insufficient`, evidence: [{ kind: 'calculation', evidenceClass: 'unknown', label: 'No canonical records found for this analysis' }] });
  return { output: { insufficientData: true }, refs: [{ type: 'finding', id }] };
};

const HANDLERS: Record<string, Handler> = {
  async analyze_finance({ db, gate, jobId, input, usage }) {
    await gate.require('finance', 'read', 'finance.read');
    await gate.require('finance', 'analyze', 'finance.revenue_cost_summary');
    const p = await periodOrNull(db, input);
    if (!p) return insufficient(db, jobId, 'finance', 'finance_summary', 'sales');
    const rev = await M.revenueSummary(db, p); const cost = await M.costSummary(db, p);
    const refs: { type: string; id: string }[] = [];
    const calcEv = (label: string, calc: unknown): EvidenceInput => ({ kind: 'calculation', evidenceClass: 'calculated', label, periodStart: p.from, periodEnd: p.to, calculation: calc });
    if (rev.revenueChangePct !== null) {
      refs.push({ type: 'finding', id: await saveFinding(db, jobId, { module: 'finance', kind: 'revenue_change', period: p, evidenceClass: 'calculated', confidence: 0.95,
        title: `Revenue ${rev.revenueChangePct >= 0 ? 'up' : 'down'} ${Math.abs(rev.revenueChangePct)}% vs prior period`,
        summary: `Revenue was ${rev.revenue} in ${p.from}–${p.to} compared with ${rev.priorRevenue} in the equivalent prior period (${rev.transactions} transactions).`,
        severity: rev.revenueChangePct < -10 ? 'warning' : rev.revenueChangePct > 10 ? 'positive' : 'info', limitations: rev.limitations, dedupeKey: 'finance:revenue_change', data: { revenue: rev.revenue, prior: rev.priorRevenue },
        evidence: [calcEv('Sum of transaction totals, current vs prior equal-length period', { current: rev.revenue, prior: rev.priorRevenue, prior_period: rev.prior })] }) });
    }
    for (const a of rev.anomalies) refs.push({ type: 'finding', id: await saveFinding(db, jobId, { module: 'finance', kind: 'revenue_anomaly', evidenceClass: 'calculated', confidence: 0.7, severity: 'warning',
      title: `Unusual revenue in ${a.month} (${a.deviationPct > 0 ? '+' : ''}${a.deviationPct}% vs 6-month average)`, summary: `Revenue of ${a.revenue} deviated more than two standard deviations from the trailing six-month mean of ${a.expected}.`,
      limitations: ['Statistical anomaly only; cause is not established'], dedupeKey: `finance:anomaly:${a.month}`, evidence: [calcEv('Monthly revenue vs trailing 6-month mean ± 2σ', a)] }) });
    if (cost.byCategory[0] && cost.expenses) refs.push({ type: 'finding', id: await saveFinding(db, jobId, { module: 'finance', kind: 'top_expense', period: p, evidenceClass: 'calculated', confidence: 0.9,
      title: `${cost.byCategory[0].category} is the largest expense (${Math.round((cost.byCategory[0].total / cost.expenses) * 100)}% of costs)`, summary: `Expenses totalled ${cost.expenses} across ${cost.expenseCount} records.`,
      limitations: cost.limitations, dedupeKey: 'finance:top_expense', evidence: [calcEv('Expenses grouped by category', cost.byCategory.slice(0, 5))] }) });
    if (cost.grossMarginPct !== null) refs.push({ type: 'finding', id: await saveFinding(db, jobId, { module: 'finance', kind: 'gross_margin', period: p, evidenceClass: 'calculated', confidence: cost.costCoveragePct! >= 80 ? 0.9 : 0.6,
      title: `Gross margin ${cost.grossMarginPct}%`, summary: `Gross profit of ${cost.grossProfit} on sales with known cost (${cost.costCoveragePct}% of sales value).`, limitations: cost.limitations, dedupeKey: 'finance:gross_margin',
      evidence: [calcEv('(Sales − cost of goods) / sales, for lines with known cost', { grossMarginPct: cost.grossMarginPct, coverage: cost.costCoveragePct })] }) });
    const n = await narrate(gate, 'finance', 'finance review', { rev: { ...rev, monthly: rev.monthly.slice(-12) }, cost }, usage);
    return { output: { period: p, revenue: rev, costs: cost, ...n }, refs };
  },

  async analyze_customers({ db, gate, jobId, input, usage, editionId }) {
    await gate.require('customers', 'analyze', 'customers.metrics');
    const p = await periodOrNull(db, input);
    if (!p) return insufficient(db, jobId, 'customers', 'customer_summary', 'customer purchase');
    const days = Number(getEdition(editionId).opportunityTemplates.find((t) => t.key === 'reactivate_inactive_customers')?.params?.inactivity_days ?? 120);
    const c = await M.customerMetrics(db, p, days);
    const refs: { type: string; id: string }[] = [];
    if (c.repeatRatePct !== null) refs.push({ type: 'finding', id: await saveFinding(db, jobId, { module: 'customers', kind: 'repeat_rate', period: p, evidenceClass: 'calculated', confidence: c.sufficientHistory ? 0.9 : 0.5,
      title: `${c.repeatRatePct}% of customers bought more than once`, summary: `${c.repeatCustomers} of ${c.activeCustomers} identified customers made repeat purchases in the period.`, limitations: c.limitations, dedupeKey: 'customers:repeat_rate',
      evidence: [{ kind: 'calculation', evidenceClass: 'calculated', label: 'Customers with >1 transaction / customers with ≥1 transaction', periodStart: p.from, periodEnd: p.to, calculation: { repeat: c.repeatCustomers, active: c.activeCustomers } }] }) });
    if (c.atRisk.length && c.sufficientHistory) refs.push({ type: 'finding', id: await saveFinding(db, jobId, { module: 'customers', kind: 'at_risk', evidenceClass: 'calculated', confidence: 0.75, severity: 'warning',
      title: `${c.atRisk.length} repeat customers inactive for over ${days} days`, summary: `These customers previously bought at least twice; combined lifetime value ${Math.round(c.atRisk.reduce((s, x) => s + x.lifetime_value, 0))}.`, limitations: c.limitations, dedupeKey: 'customers:at_risk',
      evidence: c.atRisk.slice(0, 20).map((x) => ({ kind: 'record' as const, evidenceClass: 'verified_internal', label: `${x.name}: last purchase ${x.last_purchase}, ${x.transactions} purchases`, refType: 'customer', refId: x.id })) }) });
    const n = await narrate(gate, 'customers', 'customer review', { ...c, atRisk: c.atRisk.length, topCustomers: c.topCustomers.map((x) => ({ revenue: x.revenue, transactions: x.transactions })) }, usage);
    return { output: { metrics: c, ...n }, refs };
  },

  async analyze_products({ db, gate, jobId, input, usage }) {
    await gate.require('products', 'analyze', 'products.metrics');
    const p = await periodOrNull(db, input);
    if (!p) return insufficient(db, jobId, 'products', 'product_summary', 'product sales');
    const m = await M.productMetrics(db, p);
    const refs: { type: string; id: string }[] = [];
    const top = m.products[0];
    if (top) refs.push({ type: 'finding', id: await saveFinding(db, jobId, { module: 'products', kind: 'top_product', period: p, evidenceClass: 'calculated', confidence: 0.95,
      title: `${top.name} generates ${top.revenue_share_pct}% of product revenue`, summary: `${top.units} units across ${top.orders} orders.`, limitations: m.limitations, dedupeKey: 'products:top',
      evidence: [{ kind: 'record', evidenceClass: 'verified_internal', label: top.name, refType: 'product', refId: top.id }, { kind: 'calculation', evidenceClass: 'calculated', label: 'Line revenue grouped by product', calculation: m.products.slice(0, 5).map((x) => ({ name: x.name, revenue: x.revenue })) }] }) });
    const n = await narrate(gate, 'products', 'product review', { ...m, products: m.products.slice(0, 25) }, usage);
    return { output: { metrics: { ...m, products: m.products.slice(0, 100) }, ...n }, refs };
  },

  async assess_data_quality({ db, gate, jobId }) {
    await gate.require('data', 'analyze', 'data.quality');
    const q = await M.dataQuality(db);
    const refs: { type: string; id: string }[] = [];
    for (const i of q.issues.filter((x) => x.count && x.pct! >= 10)) refs.push({ type: 'finding', id: await saveFinding(db, jobId, { module: 'data', kind: 'data_quality', evidenceClass: 'calculated', confidence: 1, severity: i.pct! >= 40 ? 'warning' : 'info',
      title: `${i.label}: ${i.count} (${i.pct}%)`, summary: 'Improving this field improves the accuracy of intelligence and opportunities.', dedupeKey: `data:${i.key}`,
      evidence: [{ kind: 'calculation', evidenceClass: 'calculated', label: i.label, calculation: i }] }) });
    return { output: q, refs };
  },

  async discover_opportunities({ db, gate, jobId, editionId }) {
    await gate.require('opportunities', 'analyze', 'opportunities.analyze');
    const r = await discoverOpportunities(db, gate, jobId, editionId);
    return { output: r, refs: r.created.map((id: string) => ({ type: 'opportunity', id })) };
  },

  async draft_strategy({ db, gate, jobId, input }) {
    await gate.require('opportunities', 'read', 'opportunities.read', input);
    await gate.require('strategies', 'prepare', 'strategies.draft', input);
    if (!input?.opportunityId) throw badRequest('opportunityId is required');
    const s = await draftStrategyFromOpportunity(db, input.opportunityId, { userId: gate.job.actor?.userId ?? null, aiJobId: jobId });
    return { output: s, refs: [{ type: 'strategy', id: s.id }] };
  },

  async evaluate_strategy({ db, gate, input }) {
    await gate.require('performance', 'analyze', 'performance.evaluate', input);
    await gate.require('strategies', 'read', 'strategies.read', input);
    const e = await evaluateStrategy(db, input.strategyId, gate.job.actor?.userId ?? null);
    return { output: e, refs: [{ type: 'strategy_evaluation', id: e.id }] };
  },

  async research_market({ db, gate, jobId, input, usage }) {
    await gate.require('market', 'research', 'market.web_search', { query: input?.query });
    if (!input?.query || String(input.query).length < 3) throw badRequest('A research query is required');
    const results = await webSearch(String(input.query).slice(0, 300));
    const accessedAt = new Date().toISOString();
    const evidence: EvidenceInput[] = results.map((r) => ({ kind: 'url', evidenceClass: 'external_sourced', label: r.title, url: r.url, accessedAt, excerpt: r.snippet }));
    let summary = `${results.length} public sources found. Facts below are quoted from sources; nothing was inferred.`;
    let evidenceClass: FindingInput['evidenceClass'] = 'external_sourced';
    const p = getProvider();
    let note = p.unavailableReason ?? null;
    if (p.available && results.length && (await gate.check('market', 'analyze', 'market.summarize')).allowed) {
      try {
        const r = await p.generate({
          system: 'You are a market researcher. Summarise only what the provided search results state. Separate facts (with source numbers) from hypotheses. Never invent market sizes, prices or competitor facts.',
          instruction: `Research question: ${input.query}`, data: JSON.stringify(results.map((x, i) => ({ n: i + 1, ...x }))),
          schema: z.object({ facts: z.array(z.object({ statement: z.string(), sources: z.array(z.number().int()) })).max(15), hypotheses: z.array(z.string()).max(8), gaps: z.array(z.string()).max(8) }), maxTokens: 4000,
        });
        usage.inputTokens += r.usage.inputTokens; usage.outputTokens += r.usage.outputTokens;
        summary = [...r.output.facts.map((f) => `• ${f.statement} [${f.sources.join(', ')}]`), ...r.output.hypotheses.map((h) => `• Hypothesis: ${h}`), ...r.output.gaps.map((g) => `• Unknown: ${g}`)].join('\n');
        note = `${r.provider}:${r.model}`;
      } catch (e) { note = (e as Error).message; evidenceClass = 'external_sourced'; }
    }
    if (!results.length) return { output: { query: input.query, results: [], note: 'No sources found' }, refs: [] };
    const id = await saveFinding(db, jobId, { module: 'market', kind: 'market_research', title: `Research: ${String(input.query).slice(0, 120)}`, summary, evidenceClass, confidence: 0.6,
      limitations: ['Public web sources; verify before acting', 'Search results reflect the access date only'], evidence });
    return { output: { query: input.query, results, note }, refs: [{ type: 'finding', id }] };
  },

  async summarize_warning({ db, gate, input, usage }) {
    await gate.require('tasks', 'analyze', 'tasks.accountability_evidence', input);
    const ev = await warningEvidence(db, input.warningId);
    const lines = ev.tasks.map((t: any) => `- "${t.title}" due ${String(t.due_at).slice(0, 10)}, missed ${String(t.missed_at).slice(0, 10)}${t.blocker ? `, blocker: ${t.blocker}` : ''}${t.explanations?.length ? `, explanation given` : ''}`);
    let summary = `${ev.warning.missed_count} tasks were missed between ${String(ev.warning.period_start).slice(0, 10)} and ${String(ev.warning.period_end).slice(0, 10)} under the rule "${ev.warning.level} at ${ev.warning.level === 'red' ? ev.warning.rule.redAt : ev.warning.rule.orangeAt} missed tasks in ${ev.warning.rule.periodDays} days".\n${lines.join('\n')}\nSuggested next step: a manager conversation to review blockers and workload. This summary is informational; any decision remains with authorised managers.`;
    const p = getProvider();
    let note = p.unavailableReason ?? 'deterministic summary';
    if (p.available) {
      try {
        const r = await p.generate({
          system: 'You summarise task-accountability evidence for a manager. Be factual and neutral. Suggest supportive interventions (workload review, clarifying priorities, removing blockers). Never recommend discipline, suspension or termination, and never judge the person.',
          instruction: 'Summarise the evidence and suggest up to three supportive interventions.', data: JSON.stringify(ev),
          schema: z.object({ summary: z.string().max(1500), patterns: z.array(z.string()).max(5), suggestedInterventions: z.array(z.string()).max(3), limitations: z.array(z.string()).max(5) }), maxTokens: 2000, effort: 'low',
        });
        usage.inputTokens += r.usage.inputTokens; usage.outputTokens += r.usage.outputTokens;
        summary = `${r.output.summary}\nPatterns: ${r.output.patterns.join('; ')}\nSuggested: ${r.output.suggestedInterventions.join('; ')}\nLimitations: ${r.output.limitations.join('; ')}\nAI suggestions only; decisions remain with authorised managers.`;
        note = `${r.provider}:${r.model}`;
      } catch (e) { note = (e as Error).message; }
    }
    // Writing the summary onto the warning record is an internal write → requires Write on tasks.
    if ((await gate.check('tasks', 'write', 'tasks.attach_summary', { warningId: input.warningId })).allowed) {
      await db.query(`UPDATE accountability_warnings SET ai_summary = $2, ai_summary_job_id = $3 WHERE id = $1`, [input.warningId, summary, gate.job.id]);
    }
    return { output: { summary, note }, refs: [{ type: 'accountability_warning', id: input.warningId }] };
  },

  async summarize_team({ db, gate, jobId }) {
    await gate.require('tasks', 'analyze', 'tasks.team_summary');
    const rows = (await db.query(`SELECT e.id, e.full_name, count(t.*) FILTER (WHERE t.status NOT IN ('completed','cancelled','missed'))::int AS open,
        count(t.*) FILTER (WHERE t.status = 'overdue')::int AS overdue, count(t.*) FILTER (WHERE t.status = 'blocked')::int AS blocked,
        count(t.*) FILTER (WHERE t.missed_at > now() - interval '30 days')::int AS missed_30d,
        count(DISTINCT te.task_id) FILTER (WHERE te.type = 'reassigned' AND te.created_at > now() - interval '30 days')::int AS reassigned_30d
      FROM employees e LEFT JOIN tasks t ON t.assignee_employee_id = e.id LEFT JOIN task_events te ON te.task_id = t.id
      WHERE e.deleted_at IS NULL AND e.status = 'active' GROUP BY e.id`)).rows;
    const refs: { type: string; id: string }[] = [];
    const avg = rows.length ? rows.reduce((s, r) => s + r.open, 0) / rows.length : 0;
    for (const r of rows) {
      if (avg >= 2 && r.open > avg * 2) refs.push({ type: 'finding', id: await saveFinding(db, jobId, { module: 'tasks', kind: 'workload_imbalance', evidenceClass: 'calculated', confidence: 0.8, severity: 'warning',
        title: `${r.full_name} holds ${r.open} open tasks (team average ${avg.toFixed(1)})`, summary: 'Consider rebalancing assignments. Task volume alone does not measure productivity.', dedupeKey: `team:workload:${r.id}`,
        limitations: ['Counts tasks, not effort or complexity'], evidence: [{ kind: 'record', evidenceClass: 'verified_internal', label: r.full_name, refType: 'employee', refId: r.id }] }) });
      if (r.blocked) refs.push({ type: 'finding', id: await saveFinding(db, jobId, { module: 'tasks', kind: 'blockers', evidenceClass: 'verified_internal', confidence: 1, severity: 'warning',
        title: `${r.full_name} has ${r.blocked} blocked task(s)`, summary: 'Blocked work needs a manager decision or resources.', dedupeKey: `team:blocked:${r.id}`, evidence: [{ kind: 'record', evidenceClass: 'verified_internal', label: r.full_name, refType: 'employee', refId: r.id }] }) });
      if (r.reassigned_30d >= 3) refs.push({ type: 'finding', id: await saveFinding(db, jobId, { module: 'tasks', kind: 'repeated_reassignment', evidenceClass: 'verified_internal', confidence: 1,
        title: `${r.reassigned_30d} of ${r.full_name}'s tasks were reassigned in 30 days`, summary: 'Repeated reassignment can indicate unclear ownership.', dedupeKey: `team:reassign:${r.id}`, evidence: [{ kind: 'record', evidenceClass: 'verified_internal', label: r.full_name, refType: 'employee', refId: r.id }] }) });
    }
    return { output: { employees: rows, averageOpen: avg }, refs };
  },
};

export const BASE_HANDLERS = HANDLERS;
// Workspace specialists take precedence (they extend the shared handlers, e.g. analyze_finance).
const handlerFor = (t: string): Handler | undefined => EXTRA_HANDLERS[t] ?? HANDLERS[t];

// ---------------- job lifecycle ----------------
export interface AiJobRequest { taskType: string; input?: Record<string, unknown>; purpose?: string; trigger?: 'user' | 'system' | 'schedule' }

/** Create an AI job record after resolving specialist, membership, permissions and subscription usage. */
export async function createAiJob(db: Db, ctx: Ctx | null, tenantId: string, req: AiJobRequest) {
  let taskType = req.taskType;
  let routing: string | null = null;
  if (taskType === 'ask') {
    const profile = getEdition((await one(db, `SELECT edition_id FROM tenants`)).edition_id).profile;
    const c = classifyRequest(String(req.input?.question ?? ''), profile); taskType = c.taskType; routing = c.reason;
  }
  const sp = specialistFor(taskType);
  if (!sp || (!handlerFor(taskType) && taskType !== 'classify_file')) throw badRequest(`Unknown AI task type ${req.taskType}`);
  if (ctx) await checkLimit(db, ctx, 'ai_jobs');
  else {
    const e = await loadEntitlements(db, tenantId);
    const n = (await one(db, `SELECT count(*)::int n FROM ai_jobs WHERE created_at >= date_trunc('month', now())`)).n;
    if (n >= e.ai_jobs_per_month) throw badRequest('AI usage limit reached for this month');
  }
  const p = getProvider();
  const job = await one(db, `INSERT INTO ai_jobs (tenant_id, actor_user_id, trigger, specialist_id, task_type, purpose, input, input_refs, provider, model, workflow_version)
    VALUES (app_tenant(), $1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
    [ctx?.userId ?? null, req.trigger ?? (ctx ? 'user' : 'system'), sp.id, taskType, req.purpose ?? routing, JSON.stringify(req.input ?? {}),
      JSON.stringify(Object.entries(req.input ?? {}).filter(([k]) => k.endsWith('Id')).map(([k, v]) => ({ type: k.replace(/Id$/, ''), id: v }))),
      p.id, p.model, `${WORKFLOW_VERSION}/${sp.id}@${sp.promptVersion}`]);
  return job;
}

/** Execute a queued AI job. Permissions are re-resolved now (not at queue time): revocations apply. */
export async function runAiJob(db: Db, jobId: string) {
  const job = await one(db, `SELECT * FROM ai_jobs WHERE id = $1 FOR UPDATE`, [jobId]);
  if (!job || ['succeeded', 'denied'].includes(job.status)) return job;
  const t = await one(db, `SELECT settings, edition_id FROM tenants`);
  const settings = { ...DEFAULT_TENANT_SETTINGS, ...t.settings };
  let actor: Ctx | null = null;
  if (job.actor_user_id) {
    try { actor = await loadCtx(db, job.actor_user_id, job.tenant_id, jobId); }
    catch { return finish(db, job, 'denied', null, [], 'Acting user is no longer an active member', []); }
  }
  const enabled = actor?.enabledModules ?? new Set((await db.query(`SELECT module_id FROM tenant_modules WHERE enabled`)).rows.map((r) => r.module_id));
  const gate = new AiGate(db, { id: job.id, tenantId: job.tenant_id, specialist: job.specialist_id, actor, settings, enabledModules: enabled });
  await db.query(`UPDATE ai_jobs SET status = 'running', started_at = now(), retry_count = retry_count + (CASE WHEN started_at IS NULL THEN 0 ELSE 1 END) WHERE id = $1`, [job.id]);
  const usage = { inputTokens: 0, outputTokens: 0 };
  await db.query(`SELECT set_config('app.ai', 'on', true)`);
  try {
    const r = await handlerFor(job.task_type)!({ db, gate, jobId: job.id, input: job.input, usage, settings, editionId: t.edition_id });
    await db.query(`SELECT set_config('app.ai', '', true)`);
    return finish(db, job, 'succeeded', r.output, r.refs, null, gate.checks, usage);
  } catch (e) {
    await db.query(`SELECT set_config('app.ai', '', true)`);
    if (e instanceof AiPermissionDenied) return finish(db, job, 'denied', null, [], e.message, gate.checks, usage);
    if (e instanceof AiUnavailableError) return finish(db, job, 'failed', null, [], e.message, gate.checks, usage);
    if ((e as any)?.status === 400 || (e as any)?.status === 404) return finish(db, job, 'failed', null, [], (e as Error).message, gate.checks, usage);
    throw e; // transient → queue retry; job stays 'running' until the retry finishes or dead-letters
  }
}

async function finish(db: Db, job: any, status: string, output: unknown, refs: unknown[], error: string | null, checks: unknown[], usage = { inputTokens: 0, outputTokens: 0 }) {
  const r = await one(db, `UPDATE ai_jobs SET status = $2, output = $3, output_refs = $4, error = $5, permission_checks = $6, usage = $7, finished_at = now() WHERE id = $1 RETURNING *`,
    [job.id, status, output === null ? null : JSON.stringify(output), JSON.stringify(refs), error, JSON.stringify(checks), JSON.stringify(usage)]);
  const tokens = usage.inputTokens + usage.outputTokens;
  await db.query(`INSERT INTO usage_records (tenant_id, metric, quantity, ref_type, ref_id) VALUES (app_tenant(), 'ai_jobs', 1, 'ai_job', $1)`, [job.id]);
  if (tokens) await db.query(`INSERT INTO usage_records (tenant_id, metric, quantity, ref_type, ref_id) VALUES (app_tenant(), 'ai_tokens', $2, 'ai_job', $1)`, [job.id, tokens]);
  await audit(db, { tenantId: job.tenant_id, actorType: 'ai', actorUserId: job.actor_user_id, aiJobId: job.id, action: `ai.job.${status}`, targetType: 'ai_job', targetId: job.id, after: { taskType: job.task_type, specialist: job.specialist_id, refs: refs.length, error }, outcome: status === 'denied' ? 'denied' : status === 'failed' ? 'failed' : 'success' });
  const findings = (refs as { type: string }[]).filter((x) => x.type === 'finding' || x.type === 'opportunity').length;
  if (status === 'succeeded' && findings) {
    const who = job.actor_user_id ? [job.actor_user_id] : await recipientsWith(db, 'opportunities:read');
    await notify(db, who, { tenantId: job.tenant_id, type: 'ai_alert', title: `AI ${job.task_type.replace(/_/g, ' ')}: ${findings} new result(s)`, sourceType: 'ai_job', sourceId: job.id, link: `/ai/jobs/${job.id}` });
  } else if (status !== 'succeeded' && job.actor_user_id) {
    await notify(db, [job.actor_user_id], { tenantId: job.tenant_id, type: 'ai_alert', severity: 'warning', title: `AI ${job.task_type.replace(/_/g, ' ')} ${status}`, body: error ?? undefined, sourceType: 'ai_job', sourceId: job.id, link: `/ai/jobs/${job.id}` });
  }
  return r;
}

export type { AiLevel };

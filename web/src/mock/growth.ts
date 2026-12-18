/**
 * Stateful mock for the growth path (ideas → plans → steps → results → market research), so these pages work end to
 * end in the browser without a server. State lives in memory for the session; a page reload starts over.
 */
import { iso, ymd, type ProfileId } from './personas';
import { GROWTH_I18N } from './growth-i18n';

/** The demo "server" answers in the user's language, as a real one would. */
const lang = () => { try { return localStorage.getItem('lang') ?? JSON.parse(localStorage.getItem('sgi.prefs') ?? '{}').locale ?? 'en'; } catch { return 'en'; } };
export function loc<T>(v: T): T {
  const l = lang(); if (l !== 'fr' && l !== 'ar') return v;
  const walk = (x: any): any => typeof x === 'string' ? (GROWTH_I18N[x]?.[l === 'fr' ? 0 : 1] ?? x) : Array.isArray(x) ? x.map(walk) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, walk(y)])) : x;
  return walk(v);
}

type Ev = { label: string; evidence_class: 'verified_internal' | 'calculated' | 'ai_estimate'; excerpt?: string; calculation?: string; period_start?: string; period_end?: string };
const period = { period_start: ymd(30), period_end: ymd(0) };

function opp(id: string, o: { title: string; category: string; status: string; low: number; high: number; confidence: number; effort: 'low' | 'medium' | 'high'; problem: string; outcome: string; next: string; basis: string; kpi: string; cost: string; evidence: Ev[]; assumptions: string[]; limits: string[]; risks: string[]; products?: string[] }) {
  return {
    id, title: o.title, category: o.category, status: o.status, impact_low: o.low, impact_high: o.high, impact_currency: 'DZD', impact_basis: o.basis, confidence: o.confidence, effort: o.effort,
    cost_estimate: o.cost, problem: o.problem, expected_outcome: o.outcome, next_action: o.next, kpi_key: o.kpi, evidence: o.evidence.map((e) => ({ ...period, ...e })), assumptions: o.assumptions,
    data_limitations: o.limits, risks: o.risks, saved: false, owner_employee_id: null as string | null, owner_name: null as string | null, strategy_id: null as string | null, created_at: iso(3),
    data: { products: o.products ?? [], customerIds: [] }, score_breakdown: { impact: 0.7, confidence: o.confidence, effort: o.effort === 'low' ? 0.9 : 0.6, fit: 0.8 },
    history: [{ id: `${id}-h1`, to_status: 'new', created_at: iso(3), actor_name: null as string | null, note: 'Found in your sales records' }],
  };
}

const SHOP_OPPS = () => [
  opp('opp-s1', { title: 'Sell coffee and sugar together as a pack', category: 'cross_sell', status: 'new', low: 6000, high: 10000, confidence: 0.72, effort: 'low',
    problem: 'Customers often buy coffee and sugar in the same visit, but they sit on different shelves and have no pack price.', outcome: 'More packs sold and a higher average basket.', next: 'Put coffee next to sugar and show one pack price.',
    basis: 'Per month: 46 shared baskets × about 20% more packs × pack margin.', kpi: 'avg_order_value', cost: 'Almost nothing — a price card',
    evidence: [{ label: 'Bought together', evidence_class: 'verified_internal', excerpt: 'Café moulu 250 g and Sucre 1 kg were in the same sale 46 times in 30 days.' }, { label: 'Extra money per month', evidence_class: 'calculated', calculation: '46 baskets × 20% × 870 DZD pack margin ≈ 8,000 DZD' }],
    assumptions: ['About 1 in 5 customers takes the pack when it is visible.'], limits: ['Only sales recorded with products are counted.'], risks: ['A pack price that is too low reduces your margin.'], products: ['Café moulu 250 g', 'Sucre 1 kg'] }),
  opp('opp-s2', { title: 'Call 3 regular customers who stopped coming', category: 'customer_retention', status: 'new', low: 7000, high: 9000, confidence: 0.6, effort: 'low',
    problem: 'Houria Kaci, Mohamed Hadj and the Larbi family used to come every week. None of them bought anything in the last 5 weeks.', outcome: 'Some of them come back and buy as before.', next: 'Call or message them this week.',
    basis: 'Per month: what these 3 customers spent on average before they stopped.', kpi: 'active_customers', cost: 'A few phone calls',
    evidence: [{ label: 'Customers who stopped', evidence_class: 'verified_internal', excerpt: '3 customers with 4+ purchases a month have not bought for 35 days or more.' }, { label: 'What they used to spend', evidence_class: 'calculated', calculation: '3 customers × about 3,000 DZD a month ≈ 9,000 DZD' }],
    assumptions: ['At least 2 of the 3 can come back.'], limits: ['Only customers you registered by name are tracked.'], risks: [] }),
  opp('opp-s3', { title: 'Raise cooking oil by 10 DZD', category: 'pricing', status: 'under_review', low: 4500, high: 6000, confidence: 0.65, effort: 'low',
    problem: 'Your supplier raised the cost by 8%. At today’s price you keep only 12% on each bottle.', outcome: 'Margin on oil back to about 15%.', next: 'Change the price label and watch sales for 2 weeks.',
    basis: 'Per month: about 177 bottles × 10 DZD, minus a few lost sales.', kpi: 'gross_margin_pct', cost: 'None',
    evidence: [{ label: 'Purchase cost went up', evidence_class: 'verified_internal', excerpt: 'Grossiste Benali: 268 DZD → 290 DZD per bottle.' }, { label: 'Margin today', evidence_class: 'calculated', calculation: '(330 − 290) ÷ 330 = 12.1%' }],
    assumptions: ['Customers accept a 10 DZD rise because other shops are higher.'], limits: ['Prices of nearby shops are not checked yet.'], risks: ['Some customers may buy oil elsewhere.'], products: ['Huile de table 1 L'] }),
  opp('opp-s4', { title: 'Sell the washing powder that is not moving', category: 'inventory', status: 'new', low: 11000, high: 22800, confidence: 0.55, effort: 'medium',
    problem: '24 boxes of washing powder have not sold for 64 days. That is 22,800 DZD of your money stuck on the shelf.', outcome: 'Money back in your cash box, shelf space for products that sell.', next: 'Offer it at a small discount with a best-seller.',
    basis: 'Money freed: half to all of the stock value, depending on the discount.', kpi: 'revenue', cost: 'A 10% discount on these boxes',
    evidence: [{ label: 'Days without a sale', evidence_class: 'verified_internal', excerpt: 'Lessive poudre 4 kg: last sale 64 days ago, 24 in stock.' }],
    assumptions: ['A discount moves at least half of the stock in a month.'], limits: [], risks: ['Discounting too much loses money on each box.'], products: ['Lessive poudre 4 kg'] }),
  opp('opp-s5', { title: 'Keep more milk before Fridays', category: 'demand', status: 'new', low: 5000, high: 7500, confidence: 0.68, effort: 'low',
    problem: 'Milk ran out on two Fridays in a row. Customers who could not find it left without buying.', outcome: 'No empty shelf on the busiest milk day.', next: 'Order 20% more milk on Wednesdays.',
    basis: 'Per month: about 4 Fridays × milk sales lost when the shelf is empty.', kpi: 'revenue', cost: 'A bit more stock for one day',
    evidence: [{ label: 'Empty shelf', evidence_class: 'verified_internal', excerpt: 'Lait UHT 1 L: 0 in stock on the last two Fridays before closing.' }, { label: 'Sales lost', evidence_class: 'ai_estimate', calculation: '≈ 35 bottles × 120 DZD per Friday' }],
    assumptions: ['Friday demand stays the same.'], limits: ['Lost sales are estimated, not recorded.'], risks: [], products: ['Lait UHT 1 L'] }),
];

type Action = { id: string; title: string; description: string | null; owner_employee_id: string | null; owner_name: string | null; due_date: string | null; status: string; task_id: string | null };
function strategy(id: string, p: { title: string; objective: string; kpi: string; status: string; opportunity_id: string | null; actions: Action[]; baseline: number; target: number }) {
  return { id, title: p.title, objective: p.objective, kpi_key: p.kpi, status: p.status, opportunity_id: p.opportunity_id, actions: p.actions, budget: 0, currency: 'DZD',
    start_date: ymd(14), end_date: ymd(-14), expected_result: '', measurement_method: 'Compare the same number of days before and after the start.', baseline_value: p.baseline, target_value: p.target,
    baseline_period_start: ymd(44), baseline_period_end: ymd(15), risks: [] as string[], execution: [] as any[], evaluations: [] as any[], approval: null as any };
}
const SHOP_PLANS = () => [
  strategy('str-s1', { title: 'Milk always on the shelf on Fridays', objective: 'No more empty milk shelf on the busiest day.', kpi: 'revenue', status: 'in_progress', opportunity_id: null, baseline: 21000, target: 26000, actions: [
    { id: 'act-1', title: 'Order 20% more milk every Wednesday', description: null, owner_employee_id: 'emp-owner', owner_name: 'Samir Boudiaf', due_date: ymd(10), status: 'done', task_id: null },
    { id: 'act-2', title: 'Check the milk shelf on Friday at noon', description: null, owner_employee_id: 'emp-s2', owner_name: 'Yacine Hamdi', due_date: ymd(3), status: 'done', task_id: null },
    { id: 'act-3', title: 'Compare Friday sales after 2 weeks', description: null, owner_employee_id: 'emp-owner', owner_name: 'Samir Boudiaf', due_date: ymd(-4), status: 'task_created', task_id: null },
  ] }),
];

const SHOP_FINDINGS = () => [
  { id: 'f-1', title: 'Cooking oil 1 L costs 310–345 DZD in shops near you', summary: 'Two neighbourhood shops sell it at 310 and 320 DZD, the supermarket at 345 DZD. Your price is 330 DZD.', severity: 'info', confidence: 0.7, evidence_class: 'external_sourced', limitations: ['Prices read from public pages; they can change any day.'],
    period_start: ymd(2), period_end: ymd(2), evidence: [{ label: 'Supermarket price list', evidence_class: 'external_sourced', url: 'https://example.com/prix-huile', accessed_at: iso(2), excerpt: 'Huile de table 1 L — 345 DA' }] },
  { id: 'f-2', title: 'Ramadan starts in about 8 weeks', summary: 'In the weeks before Ramadan, dates, milk, semolina and oil sell much more. Suppliers usually raise prices 2 to 3 weeks before.', severity: 'info', confidence: 0.85, evidence_class: 'external_sourced', limitations: ['Based on public calendars and last year’s news, not on your own sales.'],
    period_start: ymd(5), period_end: ymd(5), evidence: [{ label: 'Public calendar', evidence_class: 'external_sourced', url: 'https://example.com/calendrier', accessed_at: iso(5), excerpt: 'Début du Ramadan prévu mi-février' }] },
  { id: 'f-3', title: 'A new supermarket opens 600 m away next month', summary: 'A local news page announces a supermarket opening on the main road. Expect more competition on drinks and dairy.', severity: 'moderate', confidence: 0.6, evidence_class: 'external_sourced', limitations: ['Opening date not confirmed by the company.'],
    period_start: ymd(8), period_end: ymd(8), evidence: [{ label: 'Local news', evidence_class: 'external_sourced', url: 'https://example.com/actualite', accessed_at: iso(8), excerpt: 'Ouverture prévue le mois prochain' }] },
];


const ECOM_OPPS = () => [
  opp('opp-e1', { title: 'Move TikTok budget to Meta retargeting', category: 'marketing', status: 'new', low: 35000, high: 60000, confidence: 0.7, effort: 'low',
    problem: 'One TikTok campaign loses money after delivery costs, while Meta retargeting earns 5.3× its spend.', outcome: 'Same ad spend, more profitable delivered orders.', next: 'Pause “Badges vidéos UGC” and add 30,000 DZD/day to retargeting.',
    basis: 'Per month: shifted spend × difference in profit per dinar.', kpi: 'revenue', cost: 'None — budget is moved, not added',
    evidence: [{ label: 'Profit after ads', evidence_class: 'calculated', calculation: 'TikTok UGC: −34,000 DZD; Meta retargeting: +179,000 DZD (90 days)' }],
    assumptions: ['Retargeting keeps its return at a higher budget.'], limits: ['Attribution uses the campaign tag on the order.'], risks: ['Audience fatigue if the budget grows too fast.'] }),
  opp('opp-e2', { title: 'Confirm orders by phone within 2 hours', category: 'operations', status: 'new', low: 45000, high: 80000, confidence: 0.65, effort: 'medium',
    problem: '12% of orders are cancelled; half of them were confirmed more than 24 hours after being placed.', outcome: 'Fewer cancellations and failed deliveries.', next: 'Call new orders twice a day at 11:00 and 17:00.',
    basis: 'Per month: cancellations avoided × average contribution per order.', kpi: 'orders', cost: 'About 2 hours of calls per day',
    evidence: [{ label: 'Cancellation by confirmation delay', evidence_class: 'verified_internal', excerpt: 'Confirmed < 2 h: 4% cancelled. Confirmed > 24 h: 19% cancelled.' }],
    assumptions: ['Faster calls reach customers while they still want the product.'], limits: [], risks: [] }),
  opp('opp-e3', { title: 'Switch Constantine deliveries to Rapido Colis', category: 'delivery', status: 'under_review', low: 30000, high: 55000, confidence: 0.6, effort: 'low',
    problem: 'EcoLivraison fails 31% of deliveries in Constantine, Rapido Colis 7% elsewhere.', outcome: 'More delivered orders, fewer returns.', next: 'Send the next 20 Constantine orders with Rapido Colis.',
    basis: 'Per month: failed deliveries avoided × contribution per order.', kpi: 'delivery_success', cost: 'About 100 DZD more per parcel',
    evidence: [{ label: 'Failure rate by company', evidence_class: 'verified_internal', excerpt: 'EcoLivraison Constantine: 13 of 42 failed or returned.' }],
    assumptions: ['Rapido Colis performs in Constantine as in other regions.'], limits: ['Small sample in Constantine.'], risks: [] }),
  opp('opp-e4', { title: 'Bundle the hair brush with heat protection spray', category: 'cross_sell', status: 'new', low: 25000, high: 40000, confidence: 0.55, effort: 'low',
    problem: 'Customers of the hair brush often ask about protection products in comments.', outcome: 'Higher order value on the best-margin product.', next: 'Offer the bundle at checkout for 7 days.',
    basis: 'Per month: 20% of brush orders × bundle margin.', kpi: 'avg_order_value', cost: 'Stock of 50 sprays',
    evidence: [{ label: 'Brush orders', evidence_class: 'verified_internal', excerpt: '144 orders in 90 days, 2% returns.' }],
    assumptions: ['One in five buyers takes the bundle.'], limits: ['Comment analysis is manual.'], risks: [] }),
];
const SME_OPPS = () => [
  opp('op1', { title: 'Renew the 4-hotel HVAC contract 40 days early', category: 'customer_retention', status: 'new', low: 7680000, high: 7680000, confidence: 0.8, effort: 'low',
    problem: 'The contract with Groupe Hôtelier El Djazair ends in 70 days. A competitor visited two of the hotels.', outcome: 'A 24-month renewal secured before the competitor offers.', next: 'Send the renewal offer with the service report this week.',
    basis: 'Annual contract value.', kpi: 'revenue', cost: 'Half a day to prepare the offer',
    evidence: [{ label: 'Contract value', evidence_class: 'verified_internal', excerpt: '640,000 DZD per month, 4 sites.' }, { label: 'Service quality', evidence_class: 'verified_internal', excerpt: '98% of interventions on time in 12 months.' }],
    assumptions: ['The client values on-time service over price.'], limits: [], risks: ['Price pressure from the competitor.'] }),
  opp('op2', { title: 'Grow energy audits: 8 new leads in 90 days', category: 'growth', status: 'new', low: 1500000, high: 3000000, confidence: 0.6, effort: 'medium',
    problem: 'Energy audits earn 63% margin but only 2 were sold in 90 days.', outcome: 'More high-margin work that leads to installation projects.', next: 'Offer a free pre-audit to the 12 largest maintenance clients.',
    basis: '8 leads × 40% win rate × 380,000 DZD.', kpi: 'revenue', cost: 'One technician day per pre-audit',
    evidence: [{ label: 'Margin by service', evidence_class: 'calculated', calculation: 'Audit 63%, Installation 34%, Facility management 29%' }],
    assumptions: ['40% of pre-audits become paid audits.'], limits: ['Win rate based on 5 past audits.'], risks: [] }),
  opp('op3', { title: 'Invoice milestones within 3 days of completion', category: 'cash', status: 'under_review', low: 900000, high: 1400000, confidence: 0.7, effort: 'low',
    problem: 'Milestone invoices are sent 11 days after completion on average.', outcome: 'Cash arrives earlier; the January low point rises.', next: 'Add an invoice task to every milestone.',
    basis: 'Cash brought forward over the next 60 days.', kpi: 'cash', cost: 'None',
    evidence: [{ label: 'Invoice delay', evidence_class: 'verified_internal', excerpt: '14 milestones: 11.2 days from completion to invoice.' }],
    assumptions: [], limits: [], risks: [] }),
];
const ECOM_PLANS = () => [
  strategy('str-e1', { title: 'Profitable ads only', objective: 'Every active campaign earns money after delivery and product costs.', kpi: 'revenue', status: 'in_progress', opportunity_id: 'opp-e1', baseline: 297500, target: 360000, actions: [
    { id: 'act-e1', title: 'Pause TikTok “Gadgets vidéos UGC”', description: null, owner_employee_id: 'emp-e3', owner_name: 'Amel Tlemçani', due_date: ymd(-1), status: 'task_created', task_id: null },
    { id: 'act-e2', title: 'Raise Meta retargeting by 30,000 DZD/day', description: null, owner_employee_id: 'emp-e3', owner_name: 'Amel Tlemçani', due_date: ymd(-2), status: 'planned', task_id: null },
    { id: 'act-e3', title: 'Review profit per campaign every Monday', description: null, owner_employee_id: 'emp-owner', owner_name: 'Lina Kaci', due_date: ymd(-5), status: 'planned', task_id: null },
  ] }),
  strategy('str-e2', { title: 'Confirm every order within 2 hours', objective: 'Cancellation rate under 8%.', kpi: 'orders', status: 'approved', opportunity_id: 'opp-e2', baseline: 12, target: 8, actions: [
    { id: 'act-e4', title: 'Call new orders at 11:00 and 17:00', description: null, owner_employee_id: 'emp-e2', owner_name: 'Sofiane Rahmani', due_date: ymd(-3), status: 'planned', task_id: null },
  ] }),
];
const SME_PLANS = () => [
  strategy('str-m1', { title: 'Keep cash above 1 M DZD in January', objective: 'Cash stays above 1,000,000 DZD through February.', kpi: 'cash', status: 'in_progress', opportunity_id: 'op3', baseline: 380000, target: 1000000, actions: [
    { id: 'act-m1', title: 'Invoice completed milestones within 3 days', description: null, owner_employee_id: null, owner_name: 'Samia Lounis', due_date: ymd(-3), status: 'task_created', task_id: null },
    { id: 'act-m2', title: 'Agree payment dates on the 3 oldest invoices', description: null, owner_employee_id: null, owner_name: 'Samia Lounis', due_date: ymd(2), status: 'task_created', task_id: null },
    { id: 'act-m3', title: 'Move the TGBT purchase to 60-day terms', description: null, owner_employee_id: null, owner_name: 'Khaled Benali', due_date: ymd(-5), status: 'planned', task_id: null },
  ] }),
  strategy('str-m2', { title: 'Renew the hotel contract early', objective: 'Signed 24-month renewal before day 30.', kpi: 'revenue', status: 'draft', opportunity_id: 'op1', baseline: 0, target: 7680000, actions: [] }),
];
const MARKET = (p: ProfileId) => p === 'ecommerce' ? [
  { id: 'f-e1', title: 'Wireless earbuds sell at 2,400–3,200 DZD on competing pages', summary: 'Three Facebook stores advertise similar earbuds below your 3,100 DZD price.', severity: 'moderate', confidence: 0.65, evidence_class: 'external_sourced', limitations: ['Public ad pages only.'], period_start: ymd(3), period_end: ymd(3), evidence: [{ label: 'Ad library', evidence_class: 'external_sourced', url: 'https://example.com/ads', accessed_at: iso(3), excerpt: 'Écouteurs Bluetooth — 2 450 DA' }] },
  { id: 'f-e2', title: 'Courier prices rise in January', summary: 'Two delivery companies announced +8% to +12% on regional deliveries.', severity: 'moderate', confidence: 0.7, evidence_class: 'external_sourced', limitations: [], period_start: ymd(6), period_end: ymd(6), evidence: [{ label: 'Courier announcement', evidence_class: 'external_sourced', url: 'https://example.com/tarifs', accessed_at: iso(6), excerpt: 'Nouveaux tarifs au 1er janvier' }] },
] : p === 'sme' ? [
  { id: 'f-m1', title: 'Public tender: HVAC maintenance for 6 schools in Algiers', summary: 'Deadline in 24 days. Estimated value 9–12 M DZD over two years.', severity: 'info', confidence: 0.8, evidence_class: 'external_sourced', limitations: [], period_start: ymd(2), period_end: ymd(2), evidence: [{ label: 'Tender bulletin', evidence_class: 'external_sourced', url: 'https://example.com/appel-offres', accessed_at: iso(2), excerpt: 'Maintenance CVC — établissements scolaires' }] },
  { id: 'f-m2', title: 'Copper cable prices up 9% this quarter', summary: 'Installation quotes older than 60 days may be under-priced.', severity: 'moderate', confidence: 0.7, evidence_class: 'external_sourced', limitations: ['Wholesale index, not your supplier prices.'], period_start: ymd(9), period_end: ymd(9), evidence: [{ label: 'Price index', evidence_class: 'external_sourced', url: 'https://example.com/cuivre', accessed_at: iso(9), excerpt: 'Cuivre +9 % sur le trimestre' }] },
] : [];

const store: Partial<Record<ProfileId, { opps: any[]; plans: any[]; findings: any[] }>> = {};
const S = (p: ProfileId) => (store[p] ??= p === 'shop' ? { opps: SHOP_OPPS(), plans: SHOP_PLANS(), findings: SHOP_FINDINGS() }
  : p === 'ecommerce' ? { opps: ECOM_OPPS(), plans: ECOM_PLANS(), findings: MARKET(p) } : { opps: SME_OPPS(), plans: SME_PLANS(), findings: MARKET(p) });
let seq = 100;
const nid = (p: string) => `${p}-${++seq}`;

const problems = (s: any) => [
  ...(s.actions.length ? [] : ['Add at least one action.']),
  ...(s.actions.some((a: Action) => !a.owner_employee_id || !a.due_date) ? ['Every action needs an owner and a due date.'] : []),
];
const view = (s: any) => ({ ...s, problems: problems(s) });
const listView = (s: any) => ({ ...s, actions: s.actions.length, done: s.actions.filter((a: Action) => a.status === 'done').length });

/** Returns undefined when the path is not a growth-path path. */
export const growth = (...a: Parameters<typeof growthRaw>): any => loc(growthRaw(...a));
function growthRaw(p: ProfileId, method: string, path: string, body: any, people: { id: string; full_name: string }[], q: URLSearchParams): any {
  const st = S(p);
  const seg = path.split('/').filter(Boolean);
  const who = (id: string | null | undefined) => people.find((x) => x.id === id)?.full_name ?? null;
  const findOpp = (id: string) => st.opps.find((o) => o.id === id);
  const findPlan = (id: string) => st.plans.find((s) => s.id === id);

  // ideas
  if (seg[0] === 'opportunities') {
    if (!seg[1] && method === 'GET') return st.opps;
    const o = findOpp(seg[1]); if (!o) return undefined;
    if (method === 'GET') return o;
    if (seg[2] === 'strategy') {
      const s = strategy(nid('str'), { title: o.title, objective: o.expected_outcome, kpi: o.kpi_key, status: 'draft', opportunity_id: o.id, baseline: 21000, target: 25000,
        actions: [{ id: nid('act'), title: o.next_action, description: null, owner_employee_id: null, owner_name: null, due_date: null, status: 'planned', task_id: null }] });
      st.plans.unshift(s); o.status = 'converted_to_strategy'; o.strategy_id = s.id;
      o.history.unshift({ id: nid('h'), to_status: 'converted_to_strategy', created_at: new Date().toISOString(), actor_name: null, note: 'A plan was created' });
      return { id: s.id, strategyId: s.id };
    }
    if (method === 'PATCH') {
      if ('saved' in body) o.saved = !!body.saved;
      if ('ownerEmployeeId' in body) { o.owner_employee_id = body.ownerEmployeeId; o.owner_name = who(body.ownerEmployeeId); }
      if (body.status) { o.status = body.status; o.history.unshift({ id: nid('h'), to_status: body.status, created_at: new Date().toISOString(), actor_name: null, note: body.note ?? null }); }
      return o;
    }
  }

  // plans
  if (seg[0] === 'strategies') {
    if (!seg[1]) {
      if (method === 'GET') return st.plans.map(listView);
      const s = strategy(nid('str'), { title: body.title, objective: body.objective, kpi: body.kpiKey ?? 'revenue', status: 'draft', opportunity_id: null, baseline: 21000, target: 25000, actions: [] });
      st.plans.unshift(s); return { id: s.id };
    }
    const s = findPlan(seg[1]); if (!s) return undefined;
    if (method === 'GET') return view(s);
    if (method === 'PATCH') { Object.assign(s, { title: body.title ?? s.title, objective: body.objective ?? s.objective, kpi_key: body.kpiKey ?? s.kpi_key }); if (s.status === 'awaiting_approval') { s.status = 'draft'; s.approval = null; } return view(s); }
    if (seg[2] === 'actions') { s.actions.push({ id: nid('act'), title: body.title, description: body.description ?? null, owner_employee_id: body.ownerEmployeeId ?? null, owner_name: who(body.ownerEmployeeId), due_date: body.dueDate ?? null, status: 'planned', task_id: null }); return view(s); }
    const next: Record<string, string> = { submit: 'awaiting_approval', start: 'in_progress', pause: 'paused', resume: 'in_progress', complete: 'completed', cancel: 'cancelled', evaluate: 'evaluated' };
    if (seg[2] && next[seg[2]]) {
      if (seg[2] === 'submit') s.approval = { id: `apr-${s.id}`, payload_hash: 'mock', status: 'pending', risk_level: 'low', summary: `Start the plan “${s.title}”`, target: s.title,
        consequences: `${s.actions.length} tasks are created for the people named in the plan.`, scope: 'This plan only', requested_by_name: 'Samir Boudiaf', requested_by_ai_job_id: null, requires_explicit_confirmation: false,
        changes: { plan: s.title, actions: s.actions.map((a: Action) => `${a.title} — ${a.owner_name ?? '?'}, ${a.due_date ?? '?'}`) }, decided_at: null, decided_by_name: null, decision_note: null };
      if (seg[2] === 'start') s.actions.forEach((a: Action) => { if (a.status !== 'done') a.status = 'task_created'; });
      if (seg[2] === 'evaluate') {
        const actual = Math.round((s.baseline_value || 21000) * 1.18);
        s.evaluations.unshift({ id: nid('ev'), created_at: new Date().toISOString(), baseline_value: s.baseline_value || 21000, actual_value: actual, change_pct: Math.round(((actual - (s.baseline_value || 21000)) / (s.baseline_value || 21000)) * 1000) / 10,
          comparable: true, limitations: ['Measured on the same number of days before and after the start.'], causality_note: 'Other things may also have changed sales.' });
      }
      s.status = next[seg[2]]; return view(s);
    }
  }
  if (seg[0] === 'strategy-actions' && seg[1]) {
    const s = st.plans.find((x) => x.actions.some((a: Action) => a.id === seg[1])); if (!s) return undefined;
    if (method === 'DELETE') { s.actions = s.actions.filter((a: Action) => a.id !== seg[1]); return { ok: true }; }
    const a = s.actions.find((x: Action) => x.id === seg[1])!;
    if ('ownerEmployeeId' in body) { a.owner_employee_id = body.ownerEmployeeId; a.owner_name = who(body.ownerEmployeeId); }
    if ('dueDate' in body) a.due_date = body.dueDate;
    if ('status' in body) a.status = body.status;
    return a;
  }
  if (seg[0] === 'approvals' && seg[2] === 'decision') {
    const s = st.plans.find((x) => x.approval?.id === seg[1]); if (!s) return undefined;
    const ok = body.decision === 'approve' || body.decision === 'approved';
    s.status = ok ? 'approved' : 'draft';
    s.approval = { ...s.approval, status: ok ? 'approved' : 'rejected', decided_at: new Date().toISOString(), decided_by_name: 'Samir Boudiaf', decision_note: body.note ?? null };
    return { ok: true };
  }

  // market research
  if (seg[0] === 'findings' && q.get('module') === 'market') return st.findings;
  return undefined;
}

/** Results produced by the AI (market research, new ideas) join the live lists. */
export function addFinding(p: ProfileId, f: any) { S(p).findings.unshift(f); }
export function addIdeas(p: ProfileId, ideas: any[]) {
  const st = S(p);
  const added = ideas.map((i) => ({
    id: nid('opp'), title: i.title, category: i.category ?? 'growth', status: 'new', impact_low: Math.round(i.impact_low ?? 0), impact_high: Math.round(i.impact_high ?? 0), impact_currency: 'DZD', impact_basis: i.impact_basis ?? '',
    confidence: Math.min(1, Math.max(0, Number(i.confidence) || 0.5)), effort: i.effort ?? 'medium', cost_estimate: '—', problem: i.problem, expected_outcome: i.expected_outcome, next_action: i.next_action, kpi_key: 'revenue',
    evidence: (i.evidence ?? []).map((e: any) => ({ ...period, ...e })), assumptions: [], data_limitations: ['Found by the AI from your records; check it before acting.'], risks: i.risks ?? [], saved: false,
    owner_employee_id: null, owner_name: null, strategy_id: null, created_at: new Date().toISOString(), data: { products: [], customerIds: [] }, score_breakdown: { confidence: i.confidence },
    history: [{ id: nid('h'), to_status: 'new', created_at: new Date().toISOString(), actor_name: null, note: 'Found by the AI assistant' }],
  }));
  st.opps.unshift(...added);
  return added;
}
export const ideaTitles = (p: ProfileId) => S(p).opps.map((o) => o.title);

/**
 * Frontend-only mock API. Mock mode is ON unless localStorage.mock === '0' (then requests go to the real server).
 * The signed-in persona is localStorage['mock.persona'] (shop | ecommerce | sme); none → signed out.
 */
import { COMPANIES, context, DATA, iso, ymd, type ProfileId } from './personas';
import { addFinding, addIdeas, growth, ideaTitles, loc } from './growth';
import * as AI from './ai';
import { aiAdvice, settingsMock } from './settings';
import { clientInsight } from './client-insight';
import * as OPS from './ops';

const ls = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
export const mockOn = () => ls('mock') !== '0';
export const mockPersona = (): ProfileId | null => { const p = ls('mock.persona'); return p === 'shop' || p === 'ecommerce' || p === 'sme' ? p : null; };
export const setMockPersona = (p: ProfileId | null) => { try { p ? localStorage.setItem('mock.persona', p) : localStorage.removeItem('mock.persona'); } catch { /* private mode */ } };
export { COMPANIES, type ProfileId };


/** Notifications per persona: the latest risks plus everyday events, newest first. */
const NOTES: Partial<Record<ProfileId, any[]>> = {};
function notes(p: ProfileId, D: any) {
  const minsAgo = (m: number) => new Date(Date.now() - m * 60000).toISOString();
  const tone = (sev: string) => (sev === 'high' || sev === 'critical' ? 'critical' : sev === 'moderate' ? 'warning' : 'info');
  const risk = D.rk.slice(0, 3).map((r: any, i: number) => ({ id: `n-r${i}`, type: 'risk', tone: tone(r.severity), title: r.title, body: r.recommended_action, link: `/risks/${r.id}`, created_at: minsAgo([12, 95, 60 * 26][i]), read_at: null as string | null }));
  const extra: Record<ProfileId, [string, string, string, string, string, number][]> = {
    shop: [['opportunity', 'success', 'New idea: sell coffee and sugar together', 'Could bring 6,000–10,000 DZD a month.', '/opportunities/opp-s1', 40], ['delivery', 'warning', 'Laiterie Distribution Centre delivery is late', 'Expected yesterday. Milk stock is low.', '/suppliers', 60 * 5], ['money', 'info', 'Rent of 45,000 DZD is due in 14 days', 'Laid out in Expenses & Finance.', '/expenses', 60 * 50]],
    ecommerce: [['delivery', 'warning', '4 orders are waiting for confirmation', 'Call the customers before shipping.', '/orders', 30], ['money', 'success', 'Rapido Colis settlement received', '118,000 DZD confirmed in your account.', '/delivery', 60 * 7], ['file', 'info', 'TikTok Ads report imported', '12 campaigns updated.', '/marketing', 60 * 30]],
    sme: [['money', 'warning', 'Invoice INV-2026-0108 is 5 days late', 'Hôtel Sahel Oran · 196,000 DZD.', '/invoicing', 45], ['file', 'info', 'Approval needed: TGBT panels purchase', 'Requested by Khaled Benali (Purchasing).', '/execution', 60 * 3], ['opportunity', 'success', 'Contract renewal in 38 days', 'Clinique Les Oliviers · facility management.', '/crm', 60 * 28]],
  };
  const ev = extra[p].map(([type, t, title, body, link, m], i) => ({ id: `n-e${i}`, type, tone: t, title, body, link, created_at: minsAgo(m), read_at: null as string | null }));
  const all = [...risk, ...ev].sort((a, b) => b.created_at.localeCompare(a.created_at));
  all.slice(4).forEach((n) => (n.read_at = n.created_at)); // older ones already read
  return all;
}

const SHOP_TEAM = [{ id: 'emp-owner', full_name: 'Samir Boudiaf', job_title: 'Owner', department: null, skills: [], status: 'active' }, { id: 'emp-s2', full_name: 'Yacine Hamdi', job_title: 'Cashier', department: null, skills: [], status: 'active' }, { id: 'emp-s3', full_name: 'Fatima Zahra Mekki', job_title: 'Shelves & stock', department: null, skills: [], status: 'active' }];
type Job = { type: string; text: string; status: 'running' | 'succeeded' | 'failed'; output?: any; error?: string; created: string; findings?: any[] };
const JOBS = new Map<string, Job>();
const CONTENT: Partial<Record<ProfileId, any[]>> = {};
class MockError extends Error { constructor(public status: number, public code: string, m: string) { super(m); } }
const byId = (a: any[] | undefined, id: string): any => a?.find((x) => x.id === id);
const notFound = () => { throw new MockError(404, 'not_found', 'Not found'); };

const SEVERITY_ORDER = ['critical', 'high', 'moderate', 'low', 'review'];
function riskDashboard(rk: any[], cats: { key: string; name: string }[]) {
  const c = (s: string) => rk.filter((r) => r.severity === s).length;
  return {
    counts: { active: rk.length, critical: c('critical'), high: c('high'), moderate: c('moderate'), low: c('low'), review: c('review'), new: rk.filter((r) => r.status === 'new').length, awaiting_action: rk.length, increasing: rk.filter((r) => r.trend === 'increasing').length, resolved_30d: 3, exposure: rk.reduce((a, r) => a + (r.exposure ?? 0), 0) },
    attention: [...rk].sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity)).slice(0, 6),
    categories: cats.map((k) => { const l = rk.filter((r) => r.category === k.key); return { key: k.key, name: k.name, open: l.length, highest: l[0]?.severity ?? null, exposure: l.reduce((a, r) => a + (r.exposure ?? 0), 0) }; }),
    trend: Array.from({ length: 30 }, (_, i) => ({ day: ymd(29 - i), open: Math.max(2, rk.length - 4 + Math.round(Math.sin(i / 4) * 2) + Math.floor(i / 10)) })),
    methodology: { formula: 'Score = likelihood (1–5) × impact (1–5). Hypotheses without enough data are marked “review required” and are not scored.', bands: [{ band: 'Low', range: '1–4', response: 'Watch' }, { band: 'Moderate', range: '5–9', response: 'Plan an action' }, { band: 'High', range: '10–16', response: 'Act this week' }, { band: 'Critical', range: '17–25', response: 'Act now' }], note: 'Thresholds are starting points and can be changed in Settings.' },
    lastRun: { at: iso(0, 8), checks: [{ area: 'Taxes', status: 'missing', note: 'No tax records, so tax deadlines are not checked.' }] },
  };
}

async function resolve(p: ProfileId, method: string, path: string, body: any): Promise<any> {
  const D: any = DATA[p];
  const [pathname, qs] = path.split('?');
  const q = new URLSearchParams(qs ?? '');
  const seg = pathname.split('/').filter(Boolean);
  const c = COMPANIES[p];

  // ── session ──
  if (pathname === '/auth/me') return { user: { id: 'u-' + p, email: c.email, full_name: c.owner, email_verified_at: iso(100), preferences: {} }, tenants: [{ id: c.tenant, name: c.name, role: 'owner', edition_id: c.edition }], activeTenantId: c.tenant, csrfToken: 'mock' };
  if (pathname === '/me/context') return context(p);
  if (pathname === '/me/counters') { const ideas = growth(p, 'GET', '/opportunities', {}, [], q) ?? []; return { unread: (NOTES[p] ??= notes(p, D)).filter((n) => !n.read_at).length, approvals: OPS.approvals(p).filter((a) => a.status === 'pending').length, review: 0, myTasks: OPS.tasks(p, D).filter((x) => x.assignee_employee_id === 'emp-owner' && !['completed', 'cancelled'].includes(x.status)).length, opportunities: ideas.filter((o: any) => o.status === 'new').length, risks: D.rk.filter((r: any) => r.severity === 'high' || r.severity === 'critical').length }; }

  // ── growth path (ideas, plans, steps, market research): stateful for the session ──
  const people = D.people ?? (p === 'shop' ? SHOP_TEAM : [{ id: 'emp-owner', full_name: c.owner }]);
  const g = growth(p, method, pathname, body ?? {}, people, q);
  if (g !== undefined) return g;

  // ── notifications: the bell's list, with read state for the session ──
  if (pathname === '/notifications' || pathname.startsWith('/notifications/')) {
    const list = (NOTES[p] ??= notes(p, D));
    if (pathname === '/notifications/read-all') list.forEach((n) => (n.read_at ??= new Date().toISOString()));
    else if (seg[2] === 'read') { const n = list.find((x) => x.id === seg[1]); if (n) n.read_at ??= new Date().toISOString(); }
    return { items: loc(list) };
  }

  // ── operations: tasks, notices, approvals, prepared actions, findings, analytics, team ──
  if (method === 'GET') {
    if (pathname === '/tasks') return OPS.tasks(p, D);
    if (seg[0] === 'tasks' && seg[1]) return byId(OPS.tasks(p, D), seg[1]) ?? notFound();
    if (pathname === '/warnings') return OPS.warnings(p, D).map(({ _tasks, ...w }) => w);
    if (seg[0] === 'warnings' && seg[1]) { const w = byId(OPS.warnings(p, D), seg[1]) ?? notFound(); const { _tasks, ...warning } = w; return { warning, tasks: _tasks, explanations: [] }; }
    if (pathname === '/approvals') { const st = q.get('status'); return OPS.approvals(p).filter((a) => !st || a.status === st); }
    if (pathname === '/execution/actions') return OPS.actions(p);
    if (seg[0] === 'execution' && seg[1] === 'actions' && seg[2]) return byId(OPS.actions(p), seg[2]) ?? notFound();
    if (pathname === '/findings' && q.get('module') !== 'market') return OPS.findings(p, q.get('module'));
    if (pathname === '/intelligence/customers') return OPS.customerIntel(p, D);
    if (pathname === '/intelligence/products') return OPS.productIntel(p, D);
    if (pathname === '/onboarding') return OPS.onboarding();
    if (pathname === '/employees') {
      const ts = OPS.tasks(p, D); const ws = OPS.warnings(p, D);
      return OPS.team(p, D).map((e: any) => { const m = ts.filter((x) => x.assignee_employee_id === e.id); return { ...e, manager_name: e.manager_name ?? null,
        open_tasks: m.filter((x) => !['completed', 'cancelled', 'missed'].includes(x.status)).length, overdue_tasks: m.filter((x) => x.status === 'overdue').length, missed_tasks: m.filter((x) => x.status === 'missed').length,
        completed_tasks: m.filter((x) => x.status === 'completed').length, warning_level: ws.find((w) => w.employee_id === e.id)?.level ?? null }; });
    }
    if (seg[0] === 'employees' && seg[1]) return OPS.person(p, D, seg[1]) ?? notFound();
  }

  // ── Team & settings area (files, platforms, performance, profile, admin) ──
  const adv = aiAdvice(p, pathname, D);
  if (adv) return adv;
  const st = settingsMock(p, method, pathname, q, D, body);
  if (st !== undefined) return st;
  if (seg[0] === 'customers' && seg[2] === 'insight') return clientInsight(p, D, seg[1]);

  // ── writes: accept and echo; AI jobs return a canned answer ──
  if (method !== 'GET') {
    if (pathname === '/ai/jobs') {
      const jid = 'job-' + (JOBS.size + 1); const type = body?.taskType ?? 'ask';
      const text = body?.input?.question ?? body?.input?.query ?? '';
      const job: Job = { type, text, status: 'running', created: new Date().toISOString() }; JOBS.set(jid, job);
      const run = async () => {
        if (type === 'ask') job.output = { answer: await AI.ask(p, text) };
        else if (type === 'research_market') { const f = await AI.research(p, text); addFinding(p, f); job.findings = [f]; job.output = { narrative: { headline: f.title, summary: f.summary, caveats: f.limitations } }; }
        else if (type === 'discover_opportunities') { const added = addIdeas(p, await AI.discover(p, ideaTitles(p))); job.output = { summary: added.map((o) => o.title).join(' · '), created: added.map((o) => o.title), existing: ideaTitles(p).length - added.length, skipped: [] }; }
        else job.output = { summary: '' };
        job.status = 'succeeded';
      };
      const done = run().catch((e) => { job.status = 'failed'; job.error = (e as Error).message; });
      // Research and idea discovery finish before answering, so the lists already show the result; questions are polled.
      if (type !== 'ask') await done;
      return { id: jid };
    }
    if (pathname === '/marketing/content/generate') {
      const D2: any = DATA[p]; const prod = (D2.items ?? []).find((i: any) => i.id === body.productId) ?? (D2.items ?? [])[0];
      const drafts = await AI.content(p, { product: prod && { name: prod.name, price: prod.price, category: prod.category }, kinds: body.kinds ?? ['caption'], language: body.language ?? 'fr', platform: body.platform ?? 'instagram', audience: body.audience, angle: body.angle, variants: Number(body.variants) || 1 });
      const items = drafts.map((d, i) => ({ id: `ct-ai-${Date.now()}-${i}`, kind: d.kind, title: d.title, language: body.language ?? 'fr', status: 'draft', generated_by: 'ai', created_at: new Date().toISOString(),
        body: { text: d.text, steps: d.steps, cta: d.cta, objective: d.objective } }));
      (CONTENT[p] ??= [...(D2['/marketing/content']?.() ?? [])]).unshift(...items);
      return { items, note: null };
    }
    if (pathname.startsWith('/marketing/content/') && method === 'PATCH') { const it = (CONTENT[p] ?? []).find((x) => x.id === pathname.split('/')[3]); if (it) Object.assign(it, { status: body.status ?? it.status, scheduled_for: body.scheduledFor ?? it.scheduled_for }); return it ?? { ok: true }; }
    if (pathname === '/risks/evaluate') return { stats: { new: 0, escalated: 0, cleared: 0 } };
    return { ok: true, id: 'mock-' + Date.now(), ...((body && typeof body === 'object') ? body : {}) };
  }
  if (seg[0] === 'ai' && seg[1] === 'jobs' && seg[2]) {
    const job = JOBS.get(seg[2]);
    if (!job) notFound();
    const base = { id: seg[2], task_type: job!.type, created_at: job!.created, started_at: job!.created, finished_at: job!.status === 'running' ? null : new Date().toISOString(), provider: 'gemini', model: job!.output?.answer?.model ?? 'gemini', usage: null, toolCalls: [], findings: job!.findings ?? [], purpose: loc(job!.type === 'research_market' ? 'Market research' : job!.type === 'discover_opportunities' ? 'Look for new opportunities' : 'Ask the assistant') };
    return { ...base, status: job!.status, error: job!.error, output: job!.output ?? null };
  }

  // ── risks (all profiles) ──
  if (pathname === '/risks/dashboard') return riskDashboard(D.rk, context(p).workspace.riskCategories);
  if (pathname === '/risks') return D.rk;
  if (seg[0] === 'risks' && seg[1]) { const r = byId(D.rk, seg[1]) ?? notFound(); return { risk: r, evidence: [{ label: 'Calculation', evidence_class: 'calculated', excerpt: r.description, period_start: ymd(30), period_end: ymd(0) }], events: [{ id: 'e2', type: 'reassessed', created_at: iso(1, 8), severity: r.severity, score: r.score ?? null, note: 'Checked again' }, { id: 'e1', type: 'detected', created_at: r.detected_at, severity: r.severity, score: r.score ?? null, note: 'Detected by the risk check' }], members: [] }; }
  if (pathname === '/risks-report') return { periodDays: 30, generatedAt: iso(0), open: D.rk, opened: D.rk.slice(0, 4), closed: [{ title: 'Stock count difference on Sucre 1 kg', type: 'resolved' }], escalations: D.rk.filter((r: any) => r.trend === 'increasing').map((r: any) => ({ title: r.title, note: 'Severity rose since last week' })), actionsTaken: [], exposure: D.rk.reduce((a: number, r: any) => a + (r.exposure ?? 0), 0) };
  if (pathname === '/employees') return D.people ?? (p === 'shop' ? SHOP_TEAM : [{ id: 'emp-owner', full_name: c.owner, job_title: 'Owner', department: null, skills: [], status: 'active' }]);

  // ── shared people / partners ──
  if (pathname === '/customers') return D.custs;
  if (seg[0] === 'customers' && seg[1]) {
    const cu = byId(D.custs, seg[1]) ?? notFound();
    return { customer: cu, contacts: [], contracts: [], favouriteProducts: (D.items ?? []).slice(0, 3).map((i: any) => ({ id: i.id, name: i.name, units: 4 })), feedback: [], interactions: [],
      invoices: (D.invoices ?? []).filter((i: any) => i.customer_id === cu.id), orders: (D.orders ?? []).filter((o: any) => o.customer_id === cu.id), sales: (D.items ? [] : []) };
  }
  if (pathname === '/feedback') return [];
  if (pathname === '/suppliers') return D.sups;
  if (seg[0] === 'suppliers' && seg[1]) {
    const s = byId(D.sups, seg[1]) ?? notFound();
    const prods = (D.items ?? []).filter((i: any) => i.supplier === s.name);
    const own = (D.purchases ?? []).filter((x: any) => x.supplier_id === s.id);
    const purchases = own.length ? own : Array.from({ length: Math.min(6, s.purchases ?? 4) }, (_, k) => ({ id: `pu-${s.id}-${k}`, ordered_at: iso(8 + k * 14), reference: `BC-${2400 + k}`, total: Math.round((s.spend ?? 600000) / Math.max(1, s.purchases ?? 6)), paid_amount: k === 0 && s.outstanding ? 0 : Math.round((s.spend ?? 600000) / Math.max(1, s.purchases ?? 6)), status: k === 0 ? 'ordered' : 'received' }));
    return { supplier: s, products: prods.map((i: any) => ({ id: i.id, name: i.name, cost: i.cost, price: i.price, last_ordered: ymd(5) })), purchases,
      prices: prods.flatMap((i: any) => [{ product: i.name, ordered_at: iso(70), cost: Math.round(i.cost * 0.94) }, { product: i.name, ordered_at: iso(35), cost: Math.round(i.cost * 0.97) }, { product: i.name, ordered_at: iso(6), cost: i.cost }]) };
  }
  if (pathname === '/purchases') return D.purchases ?? [];
  if (pathname === '/suppliers-insights') return { priceChanges: p === 'shop' ? D['/stock/price-changes']() : [], comparison: [] };
  if (pathname === '/expenses') return D.expenses ?? [];

  // ── stock ──
  if (pathname === '/stock/price-changes') return D['/stock/price-changes']?.() ?? [];
  if (pathname === '/stock/products' && !D['/stock/products']) {
    const items = D.items ?? [];
    return { items, categories: [...new Set(items.map((i: any) => i.category))], expiring: [], pendingCounts: [], totals: { products: items.length, stockValue: items.reduce((a: number, i: any) => a + i.stockValue, 0), low: items.filter((i: any) => i.flags.includes('low_stock')).length, slow: items.filter((i: any) => i.flags.includes('slow_moving')).length, weakMargin: items.filter((i: any) => i.flags.includes('weak_margin')).length, withoutCost: 0 } };
  }
  if (seg[0] === 'stock' && seg[1] === 'products' && seg[2]) {
    const pr = byId(D.items, seg[2]) ?? notFound();
    return { product: pr, movements: Array.from({ length: 8 }, (_, i) => ({ id: 'm' + i, occurred_at: iso(i * 2), kind: i % 3 ? 'sale' : 'purchase', quantity: i % 3 ? -Math.round(pr.perDay * 2) : 40, note: null })),
      costHistory: [{ cost: pr.cost, at: ymd(10), supplier: pr.supplier }], counts: [], weekly: Array.from({ length: 12 }, (_, i) => ({ week: ymd((11 - i) * 7), units: Math.round(pr.perDay * 7 * (0.8 + (i % 4) / 10)) })) };
  }
  if (pathname === '/stock/movements' || pathname === '/stock/counts') return [];

  // ── e-commerce ──
  if (pathname === '/orders') return D.orders ?? [];
  if (seg[0] === 'orders' && seg[1]) {
    const o = byId(D.orders, seg[1]) ?? notFound();
    const pr = o._product;
    return { order: { shipping_fee: 400, ...o }, lines: [{ id: 'l1', product: pr.name, description: pr.name, quantity: 1, unit_price: pr.price, line_total: pr.price, unit_cost: pr.cost, total: pr.price }], shipment: o.provider ? { id: 'shp-' + o.id, provider: o.provider, provider_id: o.provider_id, tracking_number: o.tracking_number, status: o.shipment_status, shipping_cost: 450, cod_expected: o.payment_method === 'cod' ? o.total : 0 } : null,
      events: (() => { const flow = ['new', 'confirmed', 'preparing', 'shipped', 'delivered']; const end = ['cancelled', 'returned'].includes(o.status) ? [...flow.slice(0, 2), o.status] : flow.slice(0, flow.indexOf(o.status) + 1);
      return end.map((st, i) => ({ id: 'ev' + i, created_at: new Date(Date.parse(o.ordered_at) + i * 9 * 3600000).toISOString(), to_status: st, note: i === 0 ? 'Order placed' : null })).reverse(); })(), economics: { productCost: pr.cost, shippingCost: 450, contribution: o.total - pr.cost - 450, costKnown: true, note: 'Before advertising cost.' } };
  }
  if (seg[0] === 'marketing' && seg[1] === 'campaigns' && seg[2]) {
    const cp = byId(D.camps, seg[2]) ?? notFound();
    return { campaign: cp, performance: cp, groups: [{ id: 'g1', name: 'Audience principale', level: 'adset', audience: 'Femmes 20–35', format: null, hook: null, product: null, spend: Math.round(cp.spend * 0.6), ctr_pct: cp.ctrPct, cpc: cp.cpc }, { id: 'g2', name: 'Vidéo démonstration', level: 'ad', audience: null, format: 'video', hook: 'Regardez ça', product: null, spend: Math.round(cp.spend * 0.6), ctr_pct: cp.ctrPct, cpc: cp.cpc }],
      orders: (D.orders ?? []).filter((o: any) => o.campaign === cp.name) };
  }
  if (pathname === '/marketing/content/calendar') return [];
  if (pathname === '/marketing/content' && CONTENT[p]) return CONTENT[p];

  // ── SME ──
  if (pathname === '/projects') return D.projects ?? [];
  if (seg[0] === 'projects' && seg[1] && seg[1] !== 'milestones') {
    const pj = byId(D.projects, seg[1]) ?? notFound();
    return { project: pj, milestones: ['Étude', 'Approvisionnement', 'Installation', 'Réception'].map((n, i) => ({ id: 'ms' + i, name: n, due_on: ymd(40 - i * 20), status: i < pj.milestones_done ? 'done' : i === pj.milestones_done && pj.schedule === 'late' ? 'late' : 'planned' })),
      costs: [{ id: 'c1', kind: 'materials', description: 'Équipements', amount: Math.round(pj.actual_cost * 0.7), incurred_on: ymd(30) }, { id: 'c2', kind: 'labour', description: 'Main d’œuvre', amount: Math.round(pj.actual_cost * 0.3), incurred_on: ymd(10) }],
      invoices: (D.invoices ?? []).filter((i: any) => i.customer_id === pj.customer_id).slice(0, 3), purchases: [], tasks: [] };
  }
  if (pathname === '/invoices') return D.invoices ?? [];
  if (pathname === '/objectives') return D['/company/overview']?.().objectives ?? [];
  if (pathname === '/departments') return D.depts ?? [];
  if (pathname === '/crm/leads') return D['/crm/overview']?.().leads ?? [];
  if (pathname === '/crm/interactions') return [];

  // ── shared settings / admin / profile ──
  if (pathname === '/admin/settings') return { name: c.name, currency: 'DZD', locale: 'fr', timezone: 'Africa/Algiers', settings: { approvals: { internalWriteRequiresApproval: false, preApprovals: [] }, retention: { deletedFileRetentionDays: 30 }, accountability: {},
    risk: { thresholds: { moderate: 5, high: 10, critical: 17 }, notifyFrom: 'moderate', emailFrom: 'high', weeklySummary: true, shop: { minStockDaysCover: 7, slowMoverDays: 60, expiryWarningDays: 7 } } } };
  if (pathname === '/ai/config') return { provider: 'mock', fullAccess: false, grants: [], modules: [], specialists: [], research: { available: true } };
  if (pathname === '/notifications/preferences') return { muted_types: [] };
  if (pathname === '/members') return { members: [{ user_id: 'u-' + p, id: 'm-' + p, full_name: c.owner, email: c.email, role: 'owner', role_name: 'Owner', status: 'active' }], invitations: [] };
  if (pathname === '/roles') return { roles: [{ id: 'r1', key: 'owner', name: 'Owner', permissions: ['*'] }, { id: 'r2', key: 'manager', name: 'Manager', permissions: [] }], allPermissions: [] };
  if (pathname === '/admin/modules') return { modules: Object.entries(context(p).modules).map(([id, enabled]) => ({ id, name: id, enabled, entitled: true, core: ['overview', 'profile', 'data', 'risk'].includes(id), dependsOn: [] })), edition: context(p).edition, editions: (Object.keys(COMPANIES) as ProfileId[]).map((k) => ({ id: COMPANIES[k].edition, name: COMPANIES[k].editionName })) };
  if (pathname === '/admin/subscription') return { subscription: { plan_id: 'growth', plan_name: 'Growth', status: 'active', period_end: ymd(-20) }, usage: { branches: 1, storageBytes: 52428800, aiJobsThisMonth: 12, integrations: 2, users: 1 }, payments: [], entitlements: { max_branches: 3, storage_mb: 2048, ai_jobs_per_month: 200, max_integrations: 5, max_users: 10, execution: false }, plans: [{ id: 'growth', name: 'Growth', price_monthly: 4900, price_annual: 49000, currency: 'DZD' }] };
  if (pathname === '/admin/jobs') return { recent: [], counts: {} };
  if (pathname === '/admin/audit/verify') return { ok: true, checked: 0, brokenAt: null };
  if (pathname === '/profile') return { version: 3, updated_at: iso(4), company: { name: c.name, currency: 'DZD', business_models: [] }, versions: [], data: { identity: { legalName: c.name, tradingName: c.name, city: 'Alger', country: 'Algérie', website: '', description: c.editionName }, industry: c.editionName, businessModels: [], salesChannels: [], existingTools: [], productsServices: '', targetCustomers: '', objectives: [] } };

  if (pathname === '/intelligence/finance') {
    const monthly = Array.from({ length: 12 }, (_, i) => ({ month: ymd((11 - i) * 30).slice(0, 7), revenue: [3.1, 3.2, 3.0, 3.3, 3.5, 3.4, 3.6, 3.5, 3.4, 3.7, 3.8, 3.9][i] * (p === 'shop' ? 360000 : p === 'ecommerce' ? 300000 : 1000000) }));
    return { revenue: { period: { from: ymd(89), to: ymd(0) }, revenue: monthly.slice(-3).reduce((a, m) => a + m.revenue, 0), revenueChangePct: 4.8, transactions: p === 'sme' ? 38 : 3900, avgOrderValue: p === 'sme' ? 231000 : 460, monthly,
      byChannel: [{ channel: 'unspecified', revenue: monthly.slice(-3).reduce((a, m) => a + m.revenue, 0) }], byBranch: [], anomalies: [], limitations: ['Mock mode: synthetic figures.'] },
      costs: { grossMarginPct: p === 'sme' ? 34 : 22.4, costCoveragePct: 100, byCategory: [{ category: 'wages', total: 840000 }, { category: 'rent', total: 135000 }], limitations: [] } };
  }
  // Money pages for profiles without their own fixture reuse the shop's shape (synthetic).
  if ((pathname === '/money/summary' || pathname === '/cash') && !D[pathname]) return (DATA.shop as any)[pathname](q);

  // ── direct fixtures (e.g. '/shop/overview') ──
  const fx = D[pathname];
  if (typeof fx === 'function') return fx(q);
  // Unknown read: an empty list keeps list pages in their empty state. Recorded so missing fixtures can be found.
  ((globalThis as any).__mockMisses ??= new Set<string>()).add(`${p} ${pathname}`);
  return [];
}

export async function mockApi(method: string, path: string, body: unknown): Promise<any> {
  await new Promise((r) => setTimeout(r, 120)); // let loading states show
  if (path === '/auth/logout') { setMockPersona(null); return { ok: true }; }
  if (path === '/auth/login') { const b = body as { email?: string }; const hit = (Object.keys(COMPANIES) as ProfileId[]).find((k) => COMPANIES[k].email === b?.email); if (!hit) throw new MockError(401, 'invalid', 'Pick one of the demo accounts below.'); setMockPersona(hit); return { csrfToken: 'mock' }; }
  if (path === '/auth/register') { const e = (body as { editionId?: string })?.editionId; setMockPersona(e === 'retail' || e === 'shop' ? 'shop' : e === 'ecommerce' ? 'ecommerce' : 'sme'); return { csrfToken: 'mock' }; }
  const persona = mockPersona();
  if (!persona) throw new MockError(401, 'unauthenticated', 'Signed out');
  return structuredClone(await resolve(persona, method, path, body));
}

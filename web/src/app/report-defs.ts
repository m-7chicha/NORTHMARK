/**
 * Owner reports: what each module (and each of its tabs) puts in a decision report.
 * Builders only read the same endpoints the pages already use and select what an owner must decide on;
 * they never compute new business figures. A workspace only sees the modules it has (shop ≠ e-commerce ≠ SME).
 */
export type Tone = 'critical' | 'warning' | 'success' | 'info' | 'neutral';
export interface Item { tone: Tone; title: string; detail?: string; to?: string; module?: string }
export interface Figure { label: string; value: string; tone?: 'critical' | 'warning' | 'success'; hint?: string }
export interface Doc { figures: Figure[]; decisions: Item[]; highlights: Item[]; watch: Item[] }
export interface Ctx { money: (v: unknown) => string; num: (v: unknown) => string; date: (v: unknown) => string }
type Build = (d: Record<string, any>, c: Ctx) => Doc;
export interface Part { label: string; needs: string[]; build: Build }
export interface Def { risk: string[]; parts: Record<string, Part> }

const SEV: Record<string, Tone> = { critical: 'critical', high: 'critical', moderate: 'warning', low: 'info', review: 'neutral' };
const empty = (): Doc => ({ figures: [], decisions: [], highlights: [], watch: [] });
const pct = (v: unknown) => (v === null || v === undefined ? '—' : `${v}%`);
const signed = (v: number | null | undefined) => (v === null || v === undefined ? '' : `${v > 0 ? '+' : ''}${v}%`);
const arr = (x: any): any[] => (Array.isArray(x) ? x : []);

/** Risks of these modules: high/critical and "review" become decisions, moderate goes on the watch list. */
export function riskItems(rk: any[], modules: string[] | null): Pick<Doc, 'decisions' | 'watch'> {
  const mine = arr(rk).filter((r) => !modules || modules.includes(r.module_id));
  return {
    decisions: mine.filter((r) => ['critical', 'high', 'review'].includes(r.severity)).map((r) => ({ tone: SEV[r.severity], title: r.title, detail: r.recommended_action, to: `/risks/${r.id}`, module: r.module_id })),
    watch: mine.filter((r) => r.severity === 'moderate').map((r) => ({ tone: 'warning' as Tone, title: r.title, detail: r.recommended_action, to: `/risks/${r.id}` })),
  };
}

export const DEFS: Record<string, Def> = {
  // ───── shop ─────
  sales: { risk: ['sales'], parts: {
    all: { label: 'Sales', needs: ['/shop/overview?range=month', '/sales/days?days=60'], build: (d, c) => {
      const o = d['/shop/overview?range=month']; const doc = empty(); if (!o) return doc;
      const days = arr(d['/sales/days?days=60']).slice(0, 30); const best = days.reduce((m, x) => (Number(x.total) > Number(m?.total ?? 0) ? x : m), null as any);
      doc.figures = [{ label: 'Recorded sales (30 days)', value: c.money(o.sales?.total), hint: signed(o.sales?.changePct), tone: (o.sales?.changePct ?? 0) < 0 ? 'critical' : 'success' },
        { label: 'Sales recorded', value: c.num(o.sales?.count) }, { label: 'Average per day', value: c.money(Math.round((o.sales?.total ?? 0) / 30)) }, { label: 'Estimated gross margin', value: pct(o.grossMargin?.pct) }];
      doc.highlights = arr(o.bestSellers).slice(0, 3).map((b) => ({ tone: 'success', title: b.name, detail: `${c.num(b.units)} sold` }));
      if (best) doc.highlights.push({ tone: 'success', title: `Best day: ${c.date(best.day)}`, detail: c.money(best.total) });
      if ((o.sales?.changePct ?? 0) < 0) doc.decisions.push({ tone: 'warning', title: `Sales are ${Math.abs(o.sales.changePct)}% lower than the previous period`, to: '/sales' });
      return doc; } } } },
  expenses: { risk: [], parts: {
    summary: { label: 'Money summary', needs: ['/money/summary'], build: (d, c) => {
      const m = d['/money/summary']; const doc = empty(); if (!m) return doc;
      doc.figures = [{ label: 'Recorded sales', value: c.money(m.revenue?.recorded) }, { label: 'Gross profit (estimate)', value: c.money(m.grossMargin?.profit), hint: pct(m.grossMargin?.pct) },
        { label: 'Operating expenses', value: c.money(m.expenses?.total) }, { label: 'Money available now', value: c.money(m.position?.amount), tone: (m.position?.amount ?? 0) < 0 ? 'critical' : undefined }];
      doc.decisions = arr(m.upcoming?.items).map((x) => ({ tone: 'warning', title: `Pay ${x.label}`, detail: `${c.money(x.amount)} · ${c.date(x.due)}`, to: '/expenses' }));
      doc.watch = arr(m.expenses?.byCategory).slice(0, 3).map((x) => ({ tone: 'neutral', title: x.category, detail: c.money(x.total) }));
      return doc; } },
    cash: { label: 'Cash book', needs: ['/cash'], build: (d, c) => {
      const m = d['/cash']; const doc = empty(); if (!m) return doc;
      const e = arr(m.entries); const inn = e.filter((x) => x.kind === 'in').reduce((a, x) => a + x.amount, 0), out = e.filter((x) => x.kind === 'out').reduce((a, x) => a + x.amount, 0);
      doc.figures = [{ label: 'Money available now', value: c.money(m.position?.amount) }, { label: 'Last till count', value: c.money(m.position?.lastTillCount?.amount), hint: c.date(m.position?.lastTillCount?.occurred_at) }, { label: 'Recent money in', value: c.money(inn) }, { label: 'Recent money out', value: c.money(out) }];
      if (m.position?.confidence !== 'high') doc.watch.push({ tone: 'warning', title: 'Cash figure is an estimate', detail: 'Record a till count and the bank balance to confirm it.', to: '/expenses?tab=cash' });
      return doc; } } } },

  // ───── shared retail / e-commerce ─────
  stock: { risk: ['stock'], parts: {
    all: { label: 'Products & stock', needs: ['/stock/products'], build: (d, c) => {
      const s = d['/stock/products']; const doc = empty(); if (!s) return doc;
      const items = arr(s.items);
      doc.figures = [{ label: 'Products', value: c.num(s.totals?.products) }, { label: 'Stock value at cost', value: c.money(s.totals?.stockValue) },
        { label: 'Low or out', value: c.num(s.totals?.low), tone: s.totals?.low ? 'critical' : undefined }, { label: 'Weak margin (<15%)', value: c.num(s.totals?.weakMargin), tone: s.totals?.weakMargin ? 'warning' : undefined }];
      doc.decisions = items.filter((i) => i.flags?.includes('low_stock') || i.flags?.includes('out_of_stock')).map((i) => ({ tone: 'critical', title: `Reorder ${i.name}`, detail: `${c.num(i.qty)} left · about ${i.daysCover ?? '—'} days${i.reorderQty ? ` · order about ${c.num(i.reorderQty)}` : ''}`, to: `/stock/${i.id}` }));
      doc.watch = [...items.filter((i) => i.flags?.includes('weak_margin')).map((i) => ({ tone: 'warning' as Tone, title: `${i.name}: ${i.marginPct}% margin`, detail: `Price ${c.money(i.price)} · cost ${c.money(i.cost)}`, to: `/stock/${i.id}` })),
        ...items.filter((i) => i.flags?.includes('slow_moving')).map((i) => ({ tone: 'warning' as Tone, title: `${i.name} is not selling`, detail: `${c.money(i.stockValue)} tied up`, to: `/stock/${i.id}` })),
        ...arr(s.expiring).map((x) => ({ tone: 'warning' as Tone, title: `${x.name} expires in ${x.days_left} days`, detail: `Up to ${x.possibly_left} units` }))];
      doc.highlights = [...items].sort((a, b) => (b.perDay ?? 0) * (b.price - b.cost) - (a.perDay ?? 0) * (a.price - a.cost)).slice(0, 3).map((i) => ({ tone: 'success', title: i.name, detail: `${i.marginPct}% margin · ${i.perDay}/day` }));
      return doc; } } } },
  customers: { risk: ['customers'], parts: {
    all: { label: 'Customers', needs: ['/customers'], build: (d, c) => {
      const cs = arr(d['/customers']); const doc = empty();
      const spent = (x: any) => x.total_spent ?? 0; const top = [...cs].sort((a, b) => spent(b) - spent(a));
      const quiet = cs.filter((x) => x.purchases >= 2 && x.last_purchase && Date.now() - Date.parse(x.last_purchase) > 35 * 86400000);
      doc.figures = [{ label: 'Customers', value: c.num(cs.length) }, { label: 'Loyal (4+ purchases)', value: c.num(cs.filter((x) => x.segment === 'loyal').length) },
        { label: 'Top 3 share of spending', value: pct(Math.round((top.slice(0, 3).reduce((a, x) => a + spent(x), 0) / Math.max(1, top.reduce((a, x) => a + spent(x), 0))) * 100)) }, { label: 'Quiet for 35+ days', value: c.num(quiet.length), tone: quiet.length ? 'warning' : undefined }];
      doc.highlights = top.slice(0, 3).map((x) => ({ tone: 'success', title: x.name, detail: `${c.money(spent(x))} · ${x.purchases} purchases` }));
      doc.watch = [...quiet.slice(0, 5).map((x) => ({ tone: 'warning' as Tone, title: `${x.name} has not bought since ${c.date(x.last_purchase)}`, to: `/customers/${x.id}` })),
        ...cs.filter((x) => x.complaints > 0).map((x) => ({ tone: 'warning' as Tone, title: `${x.name}: ${x.complaints} complaint(s)`, to: `/customers/${x.id}` }))];
      return doc; } } } },
  suppliers: { risk: ['suppliers'], parts: {
    suppliers: { label: 'Suppliers', needs: ['/suppliers', '/stock/price-changes'], build: (d, c) => {
      const ss = arr(d['/suppliers']); const doc = empty();
      doc.figures = [{ label: 'Suppliers', value: c.num(ss.length) }, { label: 'Bought', value: c.money(ss.reduce((a, s) => a + (s.spend ?? 0), 0)) },
        { label: 'Still owed', value: c.money(ss.reduce((a, s) => a + (s.outstanding ?? 0), 0)) }, { label: 'Late deliveries', value: `${ss.reduce((a, s) => a + (s.late_deliveries ?? 0), 0)}/${ss.reduce((a, s) => a + (s.deliveries_with_date ?? 0), 0)}` }];
      doc.decisions = ss.filter((s) => s.outstanding > 0).map((s) => ({ tone: 'warning', title: `Pay ${s.name}`, detail: `${c.money(s.outstanding)}${s.next_due ? ` · due ${c.date(s.next_due)}` : ''}`, to: `/suppliers/${s.id}` }));
      doc.watch = [...arr(d['/stock/price-changes']).filter((x) => x.change_pct > 0).map((x) => ({ tone: 'warning' as Tone, title: `${x.supplier} raised ${x.product} by ${x.change_pct}%`, detail: x.marginAfter !== null ? `Margin ${x.marginBefore}% → ${x.marginAfter}%` : undefined })),
        ...ss.filter((s) => (s.spend_share_pct ?? 0) >= 50).map((s) => ({ tone: 'warning' as Tone, title: `${s.spend_share_pct}% of purchases depend on ${s.name}` }))];
      doc.highlights = ss.filter((s) => s.deliveries_with_date && !s.late_deliveries).map((s) => ({ tone: 'success', title: `${s.name}: always on time`, detail: `${s.deliveries_with_date} deliveries` }));
      return doc; } },
    purchases: { label: 'Purchases', needs: ['/purchases'], build: (d, c) => {
      const ps = arr(d['/purchases']); const doc = empty(); const unpaid = ps.filter((p) => p.paid_amount < p.total && p.status !== 'cancelled');
      doc.figures = [{ label: 'Purchases', value: c.num(ps.length) }, { label: 'Total', value: c.money(ps.reduce((a, p) => a + p.total, 0)) }, { label: 'Unpaid', value: c.money(unpaid.reduce((a, p) => a + p.total - p.paid_amount, 0)) }, { label: 'Waiting for delivery', value: c.num(ps.filter((p) => p.status === 'ordered').length) }];
      doc.decisions = unpaid.slice(0, 6).map((p) => ({ tone: 'warning', title: `${p.supplier} · ${p.reference}`, detail: `${c.money(p.total - p.paid_amount)} unpaid${p.due_date ? ` · due ${c.date(p.due_date)}` : ''}` }));
      return doc; } } } },

  // ───── e-commerce ─────
  orders: { risk: ['orders'], parts: {
    all: { label: 'Orders', needs: ['/orders', '/commerce/overview'], build: (d, c) => {
      const os = arr(d['/orders']); const f = d['/commerce/overview']?.funnel; const doc = empty();
      const waiting = os.filter((o) => o.status === 'new' && Date.now() - Date.parse(o.ordered_at) > 86400000);
      if (f) doc.figures = [{ label: 'Orders placed', value: c.num(f.placed) }, { label: 'Delivered sales', value: c.money(f.delivered_value) },
        { label: 'Cancellation rate', value: pct(f.cancellationRatePct), tone: f.cancellationRatePct > 15 ? 'warning' : undefined }, { label: 'Return rate', value: pct(f.returnRatePct), tone: f.returnRatePct > 10 ? 'warning' : undefined }];
      doc.decisions = waiting.map((o) => ({ tone: 'critical', title: `Confirm order ${o.external_ref}`, detail: `${o.customer} · ${c.money(o.total)} · placed ${c.date(o.ordered_at)}`, to: `/orders/${o.id}` }));
      doc.watch = os.filter((o) => o.status === 'returned').slice(0, 5).map((o) => ({ tone: 'warning', title: `Returned: ${o.external_ref}`, detail: `${o.customer} · ${o.region}`, to: `/orders/${o.id}` }));
      if (f?.deliveryRatePct >= 85) doc.highlights.push({ tone: 'success', title: `${f.deliveryRatePct}% of shipped orders delivered` });
      return doc; } } } },
  delivery: { risk: ['delivery'], parts: {
    performance: { label: 'Delivery performance', needs: ['/delivery/performance'], build: (d, c) => {
      const p = d['/delivery/performance']; const doc = empty(); if (!p) return doc;
      doc.figures = [{ label: 'Failed or returned', value: pct(p.overall?.failure_rate_pct) }, ...arr(p.byProvider).map((x) => ({ label: x.provider, value: pct(x.failure_rate_pct), hint: `${x.avg_days} days · ${c.num(x.shipments)} parcels`, tone: x.failure_rate_pct > 15 ? 'warning' as const : undefined }))];
      doc.watch = arr(p.byRegion).filter((r) => r.failure_rate_pct >= 20).map((r) => ({ tone: 'warning', title: `${r.provider} fails ${r.failure_rate_pct}% in ${r.region}`, detail: `${r.failed} of ${r.shipments} parcels` }));
      doc.highlights = arr(p.byProvider).filter((x) => x.failure_rate_pct < 10).map((x) => ({ tone: 'success', title: `${x.provider}: ${x.failure_rate_pct}% failures`, detail: `${x.avg_days} days on average` }));
      return doc; } },
    cod: { label: 'Cash on delivery', needs: ['/cod/reconciliation'], build: (d, c) => {
      const r = d['/cod/reconciliation']; const doc = empty(); if (!r) return doc; const s = r.summary;
      doc.figures = [{ label: 'Expected from couriers', value: c.money(s.expected) }, { label: 'Settled and received', value: c.money(s.settled_and_received), tone: 'success' }, { label: 'Not settled yet', value: c.money(s.not_settled) }, { label: 'Past settlement delay', value: c.money(s.overdue_amount), tone: s.overdue_amount ? 'warning' : undefined }];
      if (s.overdue_shipments) doc.decisions.push({ tone: 'warning', title: `Ask couriers for ${s.overdue_shipments} late settlements`, detail: c.money(s.overdue_amount), to: '/delivery?tab=cod' });
      doc.watch = arr(r.discrepancies).map((x) => ({ tone: 'warning', title: `${x.provider} settlement ${x.reference}`, detail: `Reported ${c.money(x.amount_reported)} · received ${c.money(x.amount_received)}` }));
      return doc; } } } },
  profitability: { risk: [], parts: {
    all: { label: 'Profitability', needs: ['/commerce/profitability'], build: (d, c) => {
      const p = d['/commerce/profitability']; const doc = empty(); if (!p) return doc;
      doc.figures = [{ label: 'Delivered sales', value: c.money(p.funnel?.delivered_value) }, { label: 'Contribution after ads', value: c.money(p.contribution?.amount), hint: pct(p.contribution?.marginPct), tone: p.contribution?.amount < 0 ? 'critical' : 'success' },
        { label: 'Advertising', value: c.money(p.costs?.advertising) }, { label: 'Net estimate', value: c.money(p.netEstimate?.amount), tone: p.netEstimate?.amount < 0 ? 'critical' : 'success' }];
      const prods = arr(p.products);
      doc.highlights = [...prods].sort((a, b) => b.contribution - a.contribution).slice(0, 3).map((x) => ({ tone: 'success', title: x.name, detail: `${c.money(x.contribution)} · ${x.contributionPct}%` }));
      doc.decisions = prods.filter((x) => x.contribution < 0).map((x) => ({ tone: 'critical', title: `${x.name} loses money`, detail: c.money(x.contribution) }));
      doc.watch = prods.filter((x) => x.contributionPct >= 0 && x.contributionPct < 10).map((x) => ({ tone: 'warning', title: `${x.name}: ${x.contributionPct}% after costs` }));
      return doc; } } } },
  marketing: { risk: ['marketing'], parts: {
    campaigns: { label: 'Campaigns', needs: ['/marketing/overview?days=90'], build: (d, c) => {
      const m = d['/marketing/overview?days=90']; const doc = empty(); if (!m) return doc;
      doc.figures = [{ label: 'Ad spend', value: c.money(m.totals?.spend) }, { label: 'Delivered sales from campaigns', value: c.money(m.totals?.deliveredRevenue) }, { label: 'Delivered ROAS', value: String(m.totals?.deliveredRoas ?? '—') },
        { label: 'Profit after ads', value: c.money(m.totals?.contributionAfterAds), tone: m.totals?.contributionAfterAds < 0 ? 'critical' : 'success' }];
      const cs = arr(m.campaigns);
      doc.decisions = cs.filter((x) => x.contribution < 0).map((x) => ({ tone: 'critical', title: `${x.name} loses ${c.money(-x.contribution)}`, detail: `Spend ${c.money(x.spend)} · ${x.delivered} delivered orders. Pause it or move its budget.`, to: `/marketing/campaigns/${x.id}` }));
      doc.highlights = [...cs].filter((x) => x.contribution > 0).sort((a, b) => b.contribution - a.contribution).slice(0, 3).map((x) => ({ tone: 'success', title: x.name, detail: `${c.money(x.contribution)} profit · ROAS ${x.deliveredRoas}` }));
      doc.watch = arr(m.connections).filter((x) => x.status !== 'connected').map((x) => ({ tone: 'warning', title: `${x.external_account} is not syncing` }));
      return doc; } },
    organic: { label: 'Organic content', needs: ['/marketing/overview?days=180'], build: (d, c) => {
      const o = d['/marketing/overview?days=180']?.organic; const doc = empty(); if (!o) return doc;
      doc.figures = arr(o.byFormat).map((f) => ({ label: `${f.platform} · ${f.format}`, value: pct(f.avg_engagement_pct), hint: `${c.num(f.avg_reach)} reach` }));
      doc.highlights = [...arr(o.posts)].sort((a, b) => b.engagement_rate_pct - a.engagement_rate_pct).slice(0, 3).map((p) => ({ tone: 'success', title: p.caption, detail: `${pct(p.engagement_rate_pct)} · ${c.num(p.reach)} reach` }));
      return doc; } },
    plans: { label: 'Campaign planning', needs: ['/marketing/plans'], build: (d, c) => {
      const ps = arr(d['/marketing/plans']); const doc = empty();
      doc.figures = [{ label: 'Plans', value: c.num(ps.length) }, { label: 'Planned budget', value: c.money(ps.reduce((a, p) => a + (p.budget ?? 0), 0)) }];
      doc.decisions = ps.filter((p) => p.status === 'draft').map((p) => ({ tone: 'warning', title: `Approve or drop “${p.name}”`, detail: `Stage: ${p.stage} · budget ${c.money(p.budget)}`, to: '/marketing?tab=plans' }));
      return doc; } } } },

  // ───── SME ─────
  intelligence: { risk: [], parts: {
    all: { label: 'Analytics', needs: ['/intelligence/finance', '/findings?module=finance'], build: (d, c) => {
      const f = d['/intelligence/finance']; const doc = empty(); if (!f) return doc;
      doc.figures = [{ label: 'Revenue (90 days)', value: c.money(f.revenue?.revenue), hint: signed(f.revenue?.revenueChangePct), tone: (f.revenue?.revenueChangePct ?? 0) < 0 ? 'critical' : 'success' }, { label: 'Gross margin', value: pct(f.costs?.grossMarginPct) }];
      for (const x of arr(d['/findings?module=finance'])) (x.severity === 'positive' ? doc.highlights : doc.watch).push({ tone: x.severity === 'positive' ? 'success' : x.severity === 'critical' ? 'critical' : 'warning', title: x.title, detail: x.summary });
      return doc; } } } },
  crm: { risk: ['crm'], parts: {
    pipeline: { label: 'Pipeline', needs: ['/crm/overview'], build: (d, c) => {
      const o = d['/crm/overview']; const doc = empty(); if (!o) return doc;
      const open = arr(o.leads).filter((l) => !['won', 'lost'].includes(l.stage));
      doc.figures = [{ label: 'Open leads', value: c.num(open.length) }, { label: 'Pipeline value', value: c.money(open.reduce((a, l) => a + l.value, 0)) }, { label: 'Won', value: c.num(arr(o.leads).filter((l) => l.stage === 'won').length), tone: 'success' }, { label: 'Lost', value: c.num(arr(o.leads).filter((l) => l.stage === 'lost').length) }];
      doc.decisions = open.filter((l) => l.stage === 'negotiation').map((l) => ({ tone: 'warning', title: `Close ${l.company}`, detail: `${c.money(l.value)} · ${l.service} · ${l.owner}`, to: '/crm?tab=pipeline' }));
      doc.highlights = [...open].sort((a, b) => b.value - a.value).slice(0, 3).map((l) => ({ tone: 'success', title: l.company, detail: `${c.money(l.value)} · ${l.stage}` }));
      return doc; } },
    contracts: { label: 'Contracts & renewals', needs: ['/crm/overview', '/contracts'], build: (d, c) => {
      const o = d['/crm/overview']; const cs = arr(d['/contracts']); const doc = empty();
      const active = cs.filter((x) => x.status === 'active');
      doc.figures = [{ label: 'Active contracts', value: c.num(active.length) }, { label: 'Monthly contract value', value: c.money(active.filter((x) => x.billing === 'monthly').reduce((a, x) => a + x.value, 0)) }];
      doc.decisions = arr(o?.renewals).map((r) => ({ tone: r.days_left <= 45 ? 'critical' : 'warning', title: `Renew ${r.customer} — ${r.title}`, detail: `${c.money(r.value)}/month · ${r.days_left} days left`, to: '/crm?tab=contracts' }));
      return doc; } },
    concentration: { label: 'Client concentration', needs: ['/crm/overview'], build: (d, c) => {
      const k = d['/crm/overview']?.concentration; const doc = empty(); if (!k) return doc;
      doc.figures = [{ label: 'Revenue (6 months)', value: c.money(k.total) }, { label: 'Top 2 clients', value: pct(k.top2SharePct), tone: k.top2SharePct >= 50 ? 'warning' : undefined }];
      doc.highlights = arr(k.customers).slice(0, 5).map((x) => ({ tone: 'neutral', title: x.name, detail: `${pct(x.sharePct)} · ${c.money(x.revenue)}` }));
      if (k.top2SharePct >= 40) doc.watch.push({ tone: 'warning', title: `${k.top2SharePct}% of revenue comes from 2 clients`, detail: 'Secure their renewals early and grow the next clients.' });
      return doc; } } } },
  projects: { risk: ['projects'], parts: {
    all: { label: 'Projects', needs: ['/projects'], build: (d, c) => {
      const ps = arr(d['/projects']); const doc = empty(); const active = ps.filter((p) => p.status === 'active');
      doc.figures = [{ label: 'Active projects', value: c.num(active.length) }, { label: 'Behind schedule', value: c.num(active.filter((p) => p.schedule === 'late').length), tone: active.some((p) => p.schedule === 'late') ? 'critical' : undefined },
        { label: 'Margin eroding (5+ points)', value: c.num(active.filter((p) => p.marginErosionPts >= 5).length), tone: active.some((p) => p.marginErosionPts >= 5) ? 'warning' : undefined }, { label: 'Value in progress', value: c.money(active.reduce((a, p) => a + p.contract_value, 0)) }];
      doc.decisions = active.filter((p) => p.schedule === 'late' || p.blocker).map((p) => ({ tone: 'critical', title: `${p.name} is behind schedule`, detail: p.blocker ?? `${p.manager}`, to: `/projects/${p.id}` }));
      doc.watch = active.filter((p) => p.marginErosionPts >= 5).map((p) => ({ tone: 'warning', title: `${p.name}: margin ${p.plannedMarginPct}% → ${p.forecastMarginPct}%`, to: `/projects/${p.id}` }));
      doc.highlights = ps.filter((p) => p.status === 'completed').map((p) => ({ tone: 'success', title: `${p.name} delivered`, detail: `${p.forecastMarginPct}% margin` }));
      return doc; } } } },
  invoicing: { risk: ['invoicing'], parts: {
    receivables: { label: 'Money owed by clients', needs: ['/finance/company'], build: (d, c) => {
      const r = d['/finance/company']?.receivables; const doc = empty(); if (!r) return doc;
      doc.figures = [{ label: 'Owed by clients', value: c.money(r.total) }, { label: 'Overdue', value: c.money(r.overdueTotal), hint: `${r.overdueCount} invoices`, tone: r.overdueTotal ? 'warning' : undefined }, { label: 'Average delay', value: `${r.paymentTrend?.recent_days_late ?? '—'} days` }];
      doc.decisions = arr(r.open).filter((x) => x.days_overdue > 0).sort((a, b) => b.open - a.open).slice(0, 6).map((x) => ({ tone: x.days_overdue > 30 ? 'critical' : 'warning', title: `Chase ${x.customer} · ${x.number}`, detail: `${c.money(x.open)} · ${x.days_overdue} days late`, to: '/invoicing?tab=receivables' }));
      return doc; } },
    cash: { label: 'Cash forecast', needs: ['/finance/company'], build: (d, c) => {
      const f = d['/finance/company']?.forecast; const doc = empty(); if (!f) return doc;
      doc.figures = [{ label: 'Cash now', value: c.money(f.start?.amount) }, { label: 'Lowest in 60 days (estimate)', value: c.money(f.lowest?.balance), hint: c.date(f.lowest?.date), tone: f.lowest?.balance < 0 ? 'critical' : f.lowest?.balance < 500000 ? 'warning' : undefined },
        { label: 'Expected in', value: c.money(f.totals?.inflow) }, { label: 'Expected out', value: c.money(f.totals?.outflow) }];
      doc.watch = arr(f.outflows).sort((a, b) => b.amount - a.amount).slice(0, 4).map((x) => ({ tone: 'neutral', title: x.label, detail: `${c.money(x.amount)} · ${c.date(x.date)}` }));
      if (f.lowest?.balance < 500000) doc.decisions.push({ tone: f.lowest.balance < 0 ? 'critical' : 'warning', title: `Plan for the cash low point around ${c.date(f.lowest.date)}`, detail: c.money(f.lowest.balance), to: '/invoicing?tab=cash' });
      return doc; } } } },
  services: { risk: [], parts: {
    all: { label: 'Services', needs: ['/services'], build: (d, c) => {
      const ss = arr(d['/services']); const doc = empty();
      doc.figures = [{ label: 'Revenue (90 days)', value: c.money(ss.reduce((a, s) => a + (s.revenue_90d ?? 0), 0)) }, { label: 'Leads (90 days)', value: c.num(ss.reduce((a, s) => a + (s.leads_90d ?? 0), 0)) }];
      doc.highlights = [...ss].sort((a, b) => b.margin_pct - a.margin_pct).slice(0, 3).map((s) => ({ tone: 'success', title: s.name, detail: `${s.margin_pct}% margin` }));
      doc.watch = ss.filter((s) => s.margin_pct < 35).map((s) => ({ tone: 'warning', title: `${s.name}: ${s.margin_pct}% margin`, detail: 'Below the 35% target' }));
      return doc; } } } },
  hr: { risk: ['team'], parts: {
    all: { label: 'HR', needs: ['/hr/overview'], build: (d, c) => {
      const h = d['/hr/overview']; const doc = empty(); if (!h) return doc;
      doc.figures = [{ label: 'People', value: c.num(arr(h.people).length) }, { label: 'Departments', value: c.num(arr(h.departments).length) }, { label: 'Critical processes without backup', value: c.num(arr(h.processes).filter((p) => !p.backups).length), tone: arr(h.processes).some((p) => !p.backups) ? 'warning' : undefined }];
      doc.decisions = arr(h.processes).filter((p) => !p.backups && p.criticality >= 4).map((p) => ({ tone: 'warning', title: `Train a backup for “${p.name}”`, detail: `Only ${p.owner} can do it`, to: '/hr' }));
      doc.watch = arr(h.departments).filter((x) => x.stuck_tasks > 0).map((x) => ({ tone: 'warning', title: `${x.name}: ${x.stuck_tasks} tasks late or blocked` }));
      return doc; } } } },

  // ───── every workspace ─────
  risk: { risk: [], parts: {
    all: { label: 'Risk Center', needs: ['/risks'], build: (d, c) => {
      const rk = arr(d['/risks']); const doc = empty(); const n = (s: string) => rk.filter((r) => r.severity === s).length;
      doc.figures = [{ label: 'Critical + high', value: c.num(n('critical') + n('high')), tone: n('critical') + n('high') ? 'critical' : undefined }, { label: 'Moderate', value: c.num(n('moderate')), tone: n('moderate') ? 'warning' : undefined }, { label: 'Low', value: c.num(n('low')) }, { label: 'Money exposed', value: c.money(rk.reduce((a, r) => a + (r.exposure ?? 0), 0)) }];
      Object.assign(doc, riskItems(rk, null)); return doc; } } } },
  opportunities: { risk: [], parts: {
    all: { label: 'Opportunities', needs: ['/opportunities'], build: (d, c) => {
      const os = arr(d['/opportunities']); const doc = empty(); const fresh = os.filter((o) => ['new', 'under_review'].includes(o.status));
      doc.figures = [{ label: 'To review', value: c.num(fresh.length) }, { label: 'Potential (high estimate)', value: c.money(fresh.reduce((a, o) => a + (o.impact_high ?? 0), 0)), tone: 'success' }];
      doc.decisions = [...fresh].sort((a, b) => b.impact_high - a.impact_high).slice(0, 5).map((o) => ({ tone: 'success', title: `Decide: ${o.title}`, detail: `${c.money(o.impact_low)}–${c.money(o.impact_high)} · ${Math.round(o.confidence * 100)}% confidence`, to: `/opportunities/${o.id}` }));
      return doc; } } } },
  strategies: { risk: ['strategies'], parts: {
    all: { label: 'Strategies', needs: ['/strategies'], build: (d, c) => {
      const ss = arr(d['/strategies']); const doc = empty();
      doc.figures = [{ label: 'In progress', value: c.num(ss.filter((s) => s.status === 'in_progress').length) }, { label: 'Drafts', value: c.num(ss.filter((s) => s.status === 'draft').length) }, { label: 'Waiting for approval', value: c.num(ss.filter((s) => s.status === 'awaiting_approval').length) }];
      doc.decisions = ss.filter((s) => s.status === 'awaiting_approval' || s.status === 'draft').map((s) => ({ tone: 'warning', title: `${s.status === 'draft' ? 'Finish or drop' : 'Approve'} “${s.title}”`, to: `/strategies/${s.id}` }));
      doc.highlights = ss.filter((s) => s.status === 'in_progress').map((s) => ({ tone: 'success', title: s.title, detail: `${s.done}/${s.actions} actions done` }));
      return doc; } } } },
  market: { risk: [], parts: {
    all: { label: 'Market', needs: ['/findings?module=market'], build: (d) => {
      const fs = arr(d['/findings?module=market']); const doc = empty();
      doc.figures = [{ label: 'Research results', value: String(fs.length) }];
      for (const x of fs) (x.severity === 'moderate' ? doc.watch : doc.highlights).push({ tone: x.severity === 'moderate' ? 'warning' : 'info', title: x.title, detail: x.summary });
      return doc; } } } },
  performance: { risk: [], parts: {
    all: { label: 'Performance', needs: ['/performance'], build: (d) => {
      const es = arr(d['/performance']?.evaluations); const doc = empty();
      doc.highlights = es.filter((e) => e.change_pct > 0).map((e) => ({ tone: 'success', title: e.title, detail: `${signed(e.change_pct)}${e.comparable ? '' : ' · not comparable yet'}` }));
      doc.watch = es.filter((e) => e.change_pct <= 0).map((e) => ({ tone: 'warning', title: e.title, detail: signed(e.change_pct) }));
      return doc; } } } },
  approvals: { risk: [], parts: {
    all: { label: 'Approvals', needs: ['/approvals'], build: (d, c) => {
      const as = arr(d['/approvals']); const doc = empty(); const pending = as.filter((a) => a.status === 'pending');
      doc.figures = [{ label: 'Waiting for decision', value: c.num(pending.length), tone: pending.length ? 'warning' : undefined }, { label: 'Approved', value: c.num(as.filter((a) => a.status === 'approved').length) }, { label: 'Rejected', value: c.num(as.filter((a) => a.status === 'rejected').length) }];
      doc.decisions = pending.map((a) => ({ tone: a.risk_level >= 4 ? 'critical' : 'warning', title: a.summary, detail: `Requested by ${a.requested_by_name ?? 'the assistant'} · ${c.date(a.created_at)}`, to: '/execution' }));
      return doc; } } } },
  tasks: { risk: [], parts: {
    tasks: { label: 'Tasks', needs: ['/tasks'], build: (d, c) => {
      const ts = arr(d['/tasks']); const doc = empty(); const n = (s: string) => ts.filter((x) => x.status === s).length;
      doc.figures = [{ label: 'Open', value: c.num(ts.filter((x) => !['completed', 'cancelled', 'missed'].includes(x.status)).length) }, { label: 'Overdue', value: c.num(n('overdue')), tone: n('overdue') ? 'warning' : undefined }, { label: 'Missed', value: c.num(n('missed')), tone: n('missed') ? 'critical' : undefined }, { label: 'Done', value: c.num(n('completed')), tone: 'success' }];
      doc.decisions = ts.filter((x) => ['overdue', 'blocked'].includes(x.status)).map((x) => ({ tone: x.status === 'overdue' ? 'warning' : 'neutral', title: x.title, detail: `${x.assignee ?? '—'} · ${x.status === 'blocked' ? x.blocker ?? 'blocked' : `due ${c.date(x.due_at)}`}`, to: `/work/tasks/${x.id}` }));
      return doc; } },
    accountability: { label: 'Accountability', needs: ['/warnings'], build: (d) => {
      const ws = arr(d['/warnings']); const doc = empty();
      doc.figures = [{ label: 'Notices', value: String(ws.length) }, { label: 'Open', value: String(ws.filter((w) => w.status === 'open').length) }];
      doc.decisions = ws.filter((w) => w.status === 'open').map((w) => ({ tone: w.level === 'red' ? 'critical' : 'warning', title: `Talk with ${w.full_name}`, detail: `${w.missed_count} missed tasks in 30 days`, to: `/work/warnings/${w.id}` }));
      return doc; } } } },
  data: { risk: ['data'], parts: {
    all: { label: 'Data & files', needs: ['/data/insights'], build: (d) => {
      const i = d['/data/insights']; const doc = empty(); if (!i) return doc;
      doc.figures = arr(i.coverage).slice(0, 5).map((x) => ({ label: x.label, value: pct(x.pct), tone: x.pct < 60 ? 'warning' as const : undefined, hint: x.note }));
      doc.watch = arr(i.coverage).filter((x) => x.pct < 70).map((x) => ({ tone: 'warning', title: `${x.label} data is ${x.pct}% complete`, detail: x.note }));
      return doc; } } } },
  integrations: { risk: ['integrations'], parts: {
    all: { label: 'Connections', needs: ['/integrations/connections'], build: (d, c) => {
      const cs = arr(d['/integrations/connections']).filter((x) => x.status !== 'revoked'); const doc = empty();
      doc.figures = [{ label: 'Connected', value: String(cs.filter((x) => x.status === 'connected').length), tone: 'success' }, { label: 'Need attention', value: String(cs.filter((x) => x.status !== 'connected').length) }];
      doc.decisions = cs.filter((x) => x.status !== 'connected').map((x) => ({ tone: 'warning', title: `Reconnect ${x.external_account}`, detail: `Last update ${c.date(x.last_success_at)}`, to: '/integrations' }));
      return doc; } } } },
};

/** The key figures of the whole business, per workspace overview endpoint. */
export const HEADLINE: Record<string, { needs: string; build: (d: any, c: Ctx) => Figure[] }> = {
  shop: { needs: '/shop/overview?range=month', build: (o, c) => [{ label: 'Recorded sales (30 days)', value: c.money(o.sales?.total), hint: signed(o.sales?.changePct), tone: (o.sales?.changePct ?? 0) < 0 ? 'critical' : 'success' }, { label: 'Estimated gross margin', value: pct(o.grossMargin?.pct) }, { label: 'Expenses', value: c.money(o.expenses?.total) }, { label: 'Purchases', value: c.money(o.purchases?.total) }] },
  ecommerce: { needs: '/commerce/overview', build: (o, c) => [{ label: 'Orders placed', value: c.num(o.funnel?.placed) }, { label: 'Delivered sales', value: c.money(o.funnel?.delivered_value) }, { label: 'Contribution after costs', value: c.money(o.money?.contribution?.amount), hint: pct(o.money?.contribution?.marginPct), tone: (o.money?.contribution?.amount ?? 0) < 0 ? 'critical' : 'success' }, { label: 'Not yet collected', value: c.money(o.cod?.not_settled) }] },
  sme: { needs: '/company/overview', build: (o, c) => [{ label: 'Invoiced (90 days)', value: c.money(o.money?.invoiced_90), hint: o.money?.invoiced_prev_90 ? signed(Math.round(((o.money.invoiced_90 - o.money.invoiced_prev_90) / o.money.invoiced_prev_90) * 1000) / 10) : undefined, tone: o.money?.invoiced_90 >= o.money?.invoiced_prev_90 ? 'success' : 'critical' }, { label: 'Cash collected (90 days)', value: c.money(o.money?.collected_90) }, { label: 'Owed by clients', value: c.money(o.receivables?.total) }, { label: 'Lowest cash in 60 days', value: c.money(o.cash?.lowest?.balance), tone: (o.cash?.lowest?.balance ?? 0) < 0 ? 'critical' : undefined }] },
};

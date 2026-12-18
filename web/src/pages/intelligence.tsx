import { lazy, Suspense, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { ColumnDef } from '@tanstack/react-table';
import { MessageCircleQuestion, Play } from 'lucide-react';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { DataTable } from '../design-system/data-table';
import { Alert, Button, buttonVariants, Card, CardBody, CardHeader, Dialog, Disclosure, Field, Input, Select, Skeleton, Textarea, useExplain } from '../design-system/primitives';
import { EmptyState, FindingCard, KpiCard, PageHeader, Section } from '../design-system/patterns';

const TrendChart = lazy(() => import('../design-system/charts').then((m) => ({ default: m.TrendChart })));
const BarsChart = lazy(() => import('../design-system/charts').then((m) => ({ default: m.BarsChart })));
const ChartSlot = ({ children, h = 240 }: { children: React.ReactNode; h?: number }) => <Suspense fallback={<Skeleton style={{ height: h }} />}>{children}</Suspense>;

const AREAS = {
  business: { title: 'Business Intelligence', endpoint: 'finance', task: 'analyze_finance', module: 'finance', description: 'Revenue, costs, margins and trends — calculated from your records, with the period and coverage shown for every figure.' },
  customers: { title: 'Customer Intelligence', endpoint: 'customers', task: 'analyze_customers', module: 'customers', description: 'Who buys, how often, who is coming back and who has gone quiet.' },
  products: { title: 'Product & Revenue Intelligence', endpoint: 'products', task: 'analyze_products', module: 'products', description: 'What sells, what earns, what sells together, and where margins are thin.' },
} as const;

export default function Intelligence({ area }: { area: keyof typeof AREAS }) {
  const t = useT();
  const nav = useNavigate();
  const { can, notify, ws } = useSession();
  const A = AREAS[area];
  const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [branch, setBranch] = useState('');
  const qs = new URLSearchParams({ ...(from && to ? { from, to } : {}), ...(branch && area === 'business' ? { branchId: branch } : {}) }).toString();
  const { data, error, loading } = useApi<any>(`/intelligence/${A.endpoint}${qs ? `?${qs}` : ''}`, [qs]);
  const branches = useApi<any[]>(area === 'business' ? '/branches' : null);
  const findings = useApi<any[]>(`/findings?module=${A.module}&limit=20`);
  const [running, setRunning] = useState(false);
  const [ask, setAsk] = useState(false); const [question, setQuestion] = useState('');
  const run = async () => { setRunning(true); try { const j = await api('/ai/jobs', { body: { taskType: A.task, input: from && to ? { from, to } : undefined } }); nav(`/ai/jobs/${j.id}`); } catch (e) { notify((e as Error).message, 'error'); setRunning(false); } };

  return (
    <div>
      <PageHeader title={t(A.title)} description={t(A.description)}
        actions={can('ai:run') && <><Button variant="secondary" onClick={() => setAsk(true)}><MessageCircleQuestion />{t('Ask a question')}</Button><Button variant="primary" onClick={run} loading={running}><Play />{t('Analyse now')}</Button></>} />
      <Dialog open={ask} onOpenChange={setAsk} title={t('Ask about your business')} description={t('Ask in plain words. Your question goes to the right analysis, using only data you and the AI may access.')}
        footer={<><Button variant="ghost" onClick={() => setAsk(false)}>{t('Cancel')}</Button><Button variant="primary" disabled={question.trim().length < 3} onClick={async () => { try { const j = await api('/ai/jobs', { body: { taskType: 'ask', input: { question } } }); nav(`/ai/jobs/${j.id}`); } catch (e) { notify((e as Error).message, 'error'); } }}>{t('Ask')}</Button></>}>
        <Field label={t('Your question')} hint={t('e.g. Which customers have stopped buying? Where are my costs going?')}><Textarea value={question} onChange={(e) => setQuestion(e.target.value)} /></Field>
      </Dialog>
      <div className="mb-6 flex flex-wrap items-end gap-3" title={t('Without dates we use the last 90 days ending at your latest sale.')}>
        <Field label={t('From')}><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" /></Field>
        <Field label={t('To')}><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" /></Field>
        {area === 'business' && (branches.data?.length ?? 0) > 0 && <Field label={t('Location')}><div className="w-52"><Select value={branch} onChange={(e) => setBranch(e.target.value)}><option value="">{t('All locations')}</option>{branches.data!.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></div></Field>}
        {(from || to || branch) && <Button variant="ghost" onClick={() => { setFrom(''); setTo(''); setBranch(''); }}>{t('Reset')}</Button>}
        {!from && !to && <span className="pb-2 text-xs text-muted-foreground">{t('Last 90 days')}</span>}
      </div>

      {loading ? <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32" />)}</div>
        : error ? <Alert tone="critical">{(error as Error).message}</Alert>
          : data?.empty ? <EmptyState title={t('Not enough data yet')} description={t('This view fills in once sales are in your business data. Add a sales export or connect your sales platform.')} action={<Link to="/data?tab=uploads" className={buttonVariants({ variant: 'primary' }) + ' no-underline'}>{t('Add business data')}</Link>} />
            : area === 'business' ? <Business d={data} currency={ws.currency} /> : area === 'customers' ? <Customers d={data} /> : <Products d={data} currency={ws.currency} />}

      <Section tone="info" count={findings.data?.length} title={t('Findings')} description={t('Each finding shows its evidence and how reliable it is. Calculated figures come straight from your records; estimates and hypotheses are labelled.')}>
        {findings.data?.length ? <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{findings.data.map((f) => (
          <FindingCard key={f.id} f={f} action={<Button size="sm" variant="ghost" onClick={async () => { await api(`/findings/${f.id}/dismiss`, { body: {} }); findings.reload(); }}>{t('Dismiss')}</Button>} />
        ))}</div> : <EmptyState compact title={t('No findings for this area yet')} description={t('Findings appear automatically after new data is added, or when you choose “Analyse now”.')} />}
      </Section>
    </div>
  );
}

function Limits({ items }: { items: string[] }) {
  const t = useT();
  return items.length ? <div className="mb-6"><Disclosure title={`${t('Data limits')} (${items.length})`}><ul className="grid list-disc gap-1 ps-5 text-sm">{items.map((l) => <li key={l}>{l}</li>)}</ul></Disclosure></div> : null;
}

function Business({ d, currency }: { d: any; currency: string }) {
  const t = useT();
  const { fmt } = useSession();
  const r = d.revenue; const c = d.costs;
  const period = `${fmt.date(r.period.from)} – ${fmt.date(r.period.to)}`;
  return (
    <>
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label={t('Revenue')} value={fmt.num(r.revenue)} unit={currency} change={r.revenueChangePct} period={t('vs previous period')} source={period} />
        <KpiCard label={t('Sales')} value={fmt.num(r.transactions)} change={null} source={period} />
        <KpiCard label={t('Average sale')} value={fmt.num(r.avgOrderValue, 2)} unit={currency} source={period} />
        <KpiCard label={t('Gross margin')} value={c.grossMarginPct === null ? '—' : fmt.pct(c.grossMarginPct)} source={`${t('Costs known for')} ${fmt.pct(c.costCoveragePct)} ${t('of sales')}`} />
      </div>
      <Limits items={[...r.limitations, ...c.limitations]} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card><CardHeader title={t('Monthly revenue')} description={t('All months on record.')} /><CardBody>{r.monthly.length ? <ChartSlot><TrendChart data={r.monthly.slice(-18)} x="month" y="revenue" name={t('Revenue')} unit={currency} /></ChartSlot> : <p className="text-sm text-muted-foreground">—</p>}</CardBody></Card>
        <Card><CardHeader title={t('Where the money goes')} description={period} /><CardBody>{c.byCategory.length ? <ChartSlot><BarsChart data={c.byCategory.slice(0, 7)} x="category" y="total" name={t('Expenses')} unit={currency} /></ChartSlot> : <EmptyState compact title={t('No expenses in this period')} description={t('Add expense sheets or invoices to see costs and real profit.')} />}</CardBody></Card>
        <Card><CardHeader title={t('Revenue by channel')} /><CardBody>{r.byChannel.length ? <ChartSlot><BarsChart data={r.byChannel.map((x: any) => ({ ...x, channel: x.channel === 'unspecified' ? t('Not specified') : x.channel }))} x="channel" y="revenue" name={t('Revenue')} unit={currency} /></ChartSlot> : '—'}</CardBody></Card>
        <Card><CardHeader title={t('Revenue by location')} /><CardBody>{r.byBranch.length ? <ChartSlot><BarsChart data={r.byBranch.map((x: any) => ({ ...x, branch: x.branch === 'unassigned' ? t('No location') : x.branch }))} x="branch" y="revenue" name={t('Revenue')} unit={currency} /></ChartSlot> : '—'}</CardBody></Card>
      </div>
      {r.anomalies.length > 0 && <Section title={t('Unusual months')} description={t('Months that differ strongly from the six months before them. The cause is not known from the data alone.')}>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">{r.anomalies.map((a: any) => <li key={a.month} className={`rounded-md border border-border border-s-[3px] bg-surface px-3 py-2.5 ${a.deviationPct < 0 ? 'border-s-critical' : 'border-s-success'}`}><p className="flex justify-between gap-2 text-sm font-semibold text-heading">{a.month}<span className={`num ${a.deviationPct < 0 ? 'text-critical-text' : 'text-success-text'}`}>{a.deviationPct > 0 ? '+' : ''}{a.deviationPct}%</span></p><p className="num text-xs text-muted-foreground">{fmt.num(a.revenue)} {currency} · {t('usual')} {fmt.num(a.expected)}</p></li>)}</ul>
      </Section>}
      {useExplain() && <p className="mt-6 text-xs text-muted-foreground">{t('Cash-flow indicators are not shown: they need bank or cash records, which are not available yet.')}</p>}
    </>
  );
}

function Customers({ d }: { d: any }) {
  const t = useT();
  const { fmt, ws } = useSession();
  const cols = useMemo<ColumnDef<any>[]>(() => [
    { accessorKey: 'name', header: 'Customer', size: 200 }, { accessorKey: 'email', header: 'Email', size: 200 },
    { accessorKey: 'transactions', header: 'Purchases', size: 100, cell: ({ getValue }) => <span className="num">{getValue<any>()}</span> },
    { accessorKey: 'lifetime_value', header: 'Total spent', size: 130, cell: ({ getValue }) => <span className="num">{fmt.num(getValue<any>())} {ws.currency}</span>, meta: { align: 'end', exportValue: (r: any) => r.lifetime_value } },
    { accessorKey: 'last_purchase', header: 'Last purchase', size: 130, cell: ({ getValue }) => <span className="num">{fmt.date(getValue<any>())}</span> },
    { accessorKey: 'days_inactive', header: 'Days since', size: 100, cell: ({ getValue }) => <span className="num">{getValue<any>()}</span> },
  ], [fmt, ws.currency]);
  const segLabel: Record<string, string> = { loyal: 'Loyal', recent: 'Recent', occasional: 'Occasional', at_risk: 'Slipping away', lapsed: 'Lapsed' };
  return (
    <>
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label={t('Active customers')} value={fmt.num(d.activeCustomers)} />
        <KpiCard label={t('Bought more than once')} value={fmt.pct(d.repeatRatePct)} />
        <KpiCard label={t('Spend per customer')} value={fmt.num(d.revenuePerCustomer, 2)} unit={ws.currency} />
        <KpiCard label={t('Slipping away')} value={fmt.num(d.atRisk.length)} source={`${t('No purchase in')} ${d.inactivityDays}+ ${t('days')}`} />
      </div>
      <Limits items={d.limitations} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card><CardHeader title={t('Customer groups')} /><CardBody>{d.segments.length ? <ChartSlot><BarsChart data={d.segments.map((s: any) => ({ ...s, segment: t(segLabel[s.segment] ?? s.segment) }))} x="segment" y="customers" name={t('Customers')} /></ChartSlot> : '—'}</CardBody></Card>
        <Card><CardHeader title={t('Top customers')} description={d.top3SharePct !== null ? `${t('The top three bring')} ${fmt.pct(d.top3SharePct)} ${t('of revenue')}` : undefined} />
          <CardBody><ol className="grid gap-2">{d.topCustomers.map((c: any, i: number) => (
            <li key={c.id} className="flex items-center gap-3 border-b border-border pb-2 text-sm last:border-0"><span className="num w-5 text-muted-foreground">{i + 1}</span><span className="flex-1 truncate font-medium">{c.name}</span><span className="num">{fmt.num(c.revenue)} {ws.currency}</span></li>
          ))}</ol></CardBody></Card>
      </div>
      <Section tone="warning" count={d.atRisk.length} title={t('Customers slipping away')} description={t('They bought at least twice before and have not come back. A good list for a win-back message.')}>
        <DataTable stateKey="atrisk" columns={cols} data={d.atRisk} exportName="customers-slipping-away" searchPlaceholder="Search customers"
          empty={<EmptyState compact title={t('Nobody is slipping away')} description={t('All repeat customers bought recently.')} />} />
      </Section>
    </>
  );
}

function Products({ d, currency }: { d: any; currency: string }) {
  const t = useT();
  const { fmt } = useSession();
  const cols = useMemo<ColumnDef<any>[]>(() => [
    { accessorKey: 'name', header: 'Product or service', size: 240 }, { accessorKey: 'sku', header: 'Code', size: 110 }, { accessorKey: 'category', header: 'Category', size: 140 },
    { accessorKey: 'units', header: 'Units sold', size: 110, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{fmt.num(getValue<any>())}</span> },
    { accessorKey: 'revenue', header: 'Revenue', size: 130, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{fmt.num(getValue<any>())} {currency}</span> },
    { accessorKey: 'revenue_share_pct', header: 'Share', size: 90, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{fmt.pct(getValue<any>())}</span> },
    { accessorKey: 'margin_pct', header: 'Margin', size: 100, meta: { align: 'end' }, cell: ({ getValue }) => getValue<any>() === null ? <span className="text-muted-foreground">{t('Unknown')}</span> : <span className="num">{fmt.pct(getValue<any>())}</span> },
  ], [fmt, currency, t]);
  return (
    <>
      <Limits items={d.limitations} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card><CardHeader title={t('What brings in revenue')} /><CardBody>{d.products.length ? <ChartSlot><BarsChart data={d.products.slice(0, 10)} x="name" y="revenue" name={t('Revenue')} unit={currency} /></ChartSlot> : '—'}</CardBody></Card>
        <Card><CardHeader title={t('Often bought together')} description={t('Candidates for bundles and cross-selling.')} />
          <CardBody>{d.pairs.length ? <ul className="grid gap-2">{d.pairs.slice(0, 8).map((p: any) => (
            <li key={p.a_id + p.b_id} className="rounded-md border border-border px-3 py-2 text-sm"><span className="font-medium">{p.a_name}</span> + <span className="font-medium">{p.b_name}</span><span className="num block text-xs text-muted-foreground">{p.together} {t('sales together')}</span></li>
          ))}</ul> : <p className="text-sm text-muted-foreground">{t('Not enough sales with several items yet.')}</p>}</CardBody></Card>
      </div>
      <Section title={t('Every product and service')}>
        <DataTable stateKey="products" columns={cols} data={d.products} exportName="product-performance" searchPlaceholder="Search products"
          filters={[{ id: 'category', label: 'Category', options: [...new Set(d.products.map((p: any) => p.category).filter(Boolean))].map((c: any) => ({ value: c, label: c })) }]}
          groupable={[{ id: 'category', label: 'Category' }]}
          empty={<EmptyState compact title={t('No products sold in this period')} description={t('Try a longer period.')} />} />
      </Section>
    </>
  );
}

import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { ColumnDef } from '@tanstack/react-table';
import { FileText, Plus, Wallet } from 'lucide-react';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { DataTable } from '../design-system/data-table';
import { Alert, Badge, Button, Card, CardBody, CardHeader, Details, Dialog, Field, Input, Select, Skeleton, Tabs, Disclosure } from '../design-system/primitives';
import { EmptyState, PageHeader, StatusBadge } from '../design-system/patterns';
import { PAYMENT_METHODS, Stat, today, useMoney, FigureRow } from './ops/kit';

const AGING: [string, string][] = [['not_due', 'Not yet due'], ['1_30', '1–30 days late'], ['31_60', '31–60 days late'], ['61_90', '61–90 days late'], ['over_90', 'Over 90 days late']];

/** Finance & Invoicing (SME): invoiced revenue, collected payments, expected payments and forecasts are kept apart. */
export default function Invoicing() {
  const t = useT();
  const money = useMoney();
  const [sp, setSp] = useSearchParams();
  const { can, fmt } = useSession();
  const tab = sp.get('tab') ?? 'overview';
  const fin = useApi<any>('/finance/company');
  const invoices = useApi<any[]>(tab === 'invoices' ? '/invoices' : null, [tab]);
  const [dlg, setDlg] = useState<null | 'invoice' | { pay: any }>(null);
  const reload = () => { fin.reload(); invoices.reload(); };
  const cols = useMemo<ColumnDef<any>[]>(() => [
    { accessorKey: 'number', header: 'Invoice', size: 130 }, { accessorKey: 'customer', header: 'Client', size: 200 }, { accessorKey: 'project', header: 'Project', size: 200 },
    { accessorKey: 'issued_on', header: 'Issued', size: 110, cell: ({ getValue }) => <span className="num">{fmt.date(getValue<any>())}</span> },
    { accessorKey: 'due_on', header: 'Due', size: 110, cell: ({ getValue }) => <span className="num">{fmt.date(getValue<any>())}</span> },
    { accessorKey: 'amount', header: 'Amount', size: 120, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{money(getValue<any>())}</span> },
    { accessorKey: 'paid_amount', header: 'Paid', size: 120, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{money(getValue<any>())}</span> },
    { accessorKey: 'status', header: 'Status', size: 170, cell: ({ row: r }) => <span className="flex flex-wrap gap-1"><StatusBadge kind="invoice" value={r.original.status} />{['issued', 'partially_paid'].includes(r.original.status) && r.original.days_overdue > 0 && <Badge tone="critical" icon={false}>{r.original.days_overdue} {t('days late')}</Badge>}</span> },
    { id: 'pay', header: '', size: 110, enableSorting: false, cell: ({ row: r }) => can('invoicing:write') && ['issued', 'partially_paid'].includes(r.original.status) && <Button size="sm" variant="secondary" onClick={(e) => { e.stopPropagation(); setDlg({ pay: r.original }); }}><Wallet />{t('Payment')}</Button> },
  ], [t, fmt, money, can]);
  const f = fin.data;
  return (
    <div>
      <PageHeader title={t('Finance & Invoicing')} description={t('What was invoiced, what clients paid, what they still owe, and what cash to expect. Forecasts are estimates and say so.')}
        actions={can('invoicing:write') && <Button variant="primary" onClick={() => setDlg('invoice')}><Plus />{t('New invoice')}</Button>} />
      <Tabs className="mb-6" value={tab} onValueChange={(v) => setSp({ tab: v })} items={[{ value: 'overview', label: t('Overview') }, { value: 'invoices', label: t('Invoices') }, { value: 'receivables', label: t('Owed by clients') }, { value: 'cash', label: t('Cash forecast') }]} />
      {fin.loading && !f ? <Skeleton className="h-72" /> : !f ? null : <>
        {tab === 'overview' && <>
          <FigureRow className="mb-6">
            <Stat label={t('Owed by clients')} value={money(f.receivables.total)} /><Stat label={t('Overdue')} value={money(f.receivables.overdueTotal)} hint={`${f.receivables.overdueCount} ${t('invoices')}`} tone={f.receivables.overdueTotal ? 'critical' : undefined} />
            {f.forecast && <Stat label={t('Cash now')} value={money(f.forecast.start.amount)} hint={t(f.forecast.start.basis)} />}
            {f.forecast && <Stat label={t('Lowest in 60 days (estimate)')} value={money(f.forecast.lowest.balance)} hint={fmt.date(f.forecast.lowest.date)} tone={f.forecast.lowest.balance < 0 ? 'critical' : undefined} />}
          </FigureRow>
          <Card className="mb-6"><CardHeader title={t('Invoiced, collected and spent — last 6 months')} /><CardBody>
            <div className="grid gap-3">{f.monthly.map((m: any) => { const max = Math.max(1, ...f.monthly.flatMap((x: any) => [x.invoiced, x.collected, x.expenses])); return (
              <div key={m.month} className="grid grid-cols-[70px_1fr] items-center gap-3 text-sm"><span className="num text-muted-foreground">{m.month}</span><div className="grid gap-1">
                {([['invoiced', 'bg-chart-2', 'Invoiced'], ['collected', 'bg-chart-1', 'Collected'], ['expenses', 'bg-chart-4', 'Expenses']] as const).map(([k, c, l]) => <div key={k} className="flex items-center gap-2"><span className={`h-2 rounded-full ${c}`} style={{ width: `${Math.max(1, (m[k] / max) * 85)}%` }} /><span className="num text-xs text-muted-foreground">{t(l)} {money(m[k])}</span></div>)}</div></div>); })}</div>
            <p className="mt-3 text-xs text-muted-foreground">{t(f.definitions.invoiced)} {t(f.definitions.collected)}</p>
          </CardBody></Card>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card><CardHeader title={t('Project margins')} description={t('Planned vs forecast')} /><CardBody><Details items={f.projectMargins.map((p: any) => [<Link key={p.id} to={`/projects/${p.id}`}>{p.name}</Link>, <span key="m" className={(p.erosion ?? 0) >= 5 ? 'text-critical-text' : ''}>{p.planned ?? '—'}% → {p.forecast ?? '—'}%</span>])} /></CardBody></Card>
            <Card><CardHeader title={t('Expenses by type (6 months)')} /><CardBody><Details items={f.expenses.map((e: any) => [t(e.category), money(e.total)])} /></CardBody></Card>
          </div>
        </>}
        {tab === 'invoices' && <DataTable stateKey="inv" columns={cols} data={invoices.data ?? undefined} loading={invoices.loading} exportName="invoices" searchPlaceholder="Search invoices or clients"
          filters={[{ id: 'status', label: 'Status', options: [['issued', 'Issued'], ['partially_paid', 'Partly paid'], ['paid', 'Paid'], ['cancelled', 'Cancelled']].map(([value, label]) => ({ value, label })) }]}
          empty={<EmptyState icon={<FileText />} title={t('No invoices')} description={t('Issue invoices here or import them from your accounting export.')} />} />}
        {tab === 'receivables' && <>
          <FigureRow className="mb-6">{AGING.map(([k, l]) => <Stat key={k} label={t(l)} value={money(f.receivables.aging[k])} tone={k !== 'not_due' && f.receivables.aging[k] > 0 ? 'warning' : undefined} />)}</FigureRow>
          {f.receivables.paymentTrend?.recent_days_late != null && <Alert tone={f.receivables.paymentTrend.recent_days_late > (f.receivables.paymentTrend.earlier_days_late ?? 0) + 5 ? 'warning' : 'info'} className="mb-6">{t('Clients paid on average')} {f.receivables.paymentTrend.recent_days_late} {t('days after the due date over the last 90 days')} ({t('before')}: {f.receivables.paymentTrend.earlier_days_late ?? '—'}).</Alert>}
          <DataTable<any> stateKey="rec" data={f.receivables.open} exportName="receivables" empty={<EmptyState compact title={t('Nothing owed')} description="" />} columns={[
            { accessorKey: 'customer', header: 'Client', size: 200 }, { accessorKey: 'number', header: 'Invoice', size: 120 }, { accessorKey: 'project', header: 'Project', size: 180 },
            { accessorKey: 'due_on', header: 'Due', size: 110, cell: ({ getValue }) => fmt.date(getValue<any>()) }, { accessorKey: 'days_overdue', header: 'Days late', size: 100, cell: ({ getValue }) => <span className={getValue<any>() > 0 ? 'num font-semibold text-critical-text' : 'num'}>{Math.max(0, getValue<any>())}</span> },
            { accessorKey: 'open', header: 'Still owed', size: 130, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{money(getValue<any>())}</span> },
          ]} />
        </>}
        {tab === 'cash' && (f.forecast ? <>
          <div className="mb-6"><Disclosure title={`${t('Estimate')} · ${t('Assumptions')} (${f.forecast.assumptions.length})`}><ul className="grid list-disc gap-1 ps-5 text-sm">{f.forecast.assumptions.map((a: string) => <li key={a}>{t(a)}</li>)}</ul></Disclosure></div>
          <Card className="mb-6"><CardHeader title={t('Week by week')} /><CardBody><DataTable<any> stateKey="wk" data={f.forecast.weeks} exportName="cash-forecast" empty={null as any} columns={[
            { accessorKey: 'from', header: 'Week of', size: 120, cell: ({ getValue }) => fmt.date(getValue<any>()) },
            { accessorKey: 'inflow', header: 'Expected in', size: 140, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num text-success-text">{money(getValue<any>())}</span> },
            { accessorKey: 'outflow', header: 'To pay', size: 140, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num text-critical-text">{money(getValue<any>())}</span> },
            { accessorKey: 'balance', header: 'Balance at end of week', size: 180, meta: { align: 'end' }, cell: ({ getValue }) => <span className={`num font-semibold ${getValue<any>() < 0 ? 'text-critical-text' : ''}`}>{money(getValue<any>())}</span> },
          ]} /></CardBody></Card>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card><CardHeader title={t('Expected client payments')} /><CardBody><Details items={f.forecast.inflows.map((i: any) => [i.label, `${money(i.amount)} · ${fmt.date(i.date)} (${t(i.basis)})`])} /></CardBody></Card>
            <Card><CardHeader title={t('Payments due')} /><CardBody><Details items={f.forecast.outflows.map((o: any, k: number) => [`${o.label}${o.type === 'recurring' ? ` (${t('recurring')})` : ''}`, `${money(o.amount)} · ${fmt.date(o.date)}`])} /></CardBody></Card>
          </div>
        </> : <Alert tone="info">{t('You need access to expenses to see the cash forecast.')}</Alert>)}
      </>}
      {dlg === 'invoice' && <InvoiceDialog onClose={(c) => { setDlg(null); if (c) reload(); }} />}
      {dlg && typeof dlg === 'object' && <PaymentDialog inv={dlg.pay} onClose={(c) => { setDlg(null); if (c) reload(); }} />}
    </div>
  );
}

function InvoiceDialog({ onClose }: { onClose: (c?: boolean) => void }) {
  const t = useT();
  const { notify } = useSession();
  const clients = useApi<any[]>('/customers');
  const projects = useApi<any[]>('/projects');
  const due = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const [f, setF] = useState({ customerId: '', projectId: '', number: '', issuedOn: today(), dueOn: due, amount: '', description: '' });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={t('New invoice')} description={t('Issuing counts as invoiced revenue. Collection is recorded separately when the client pays.')}
      footer={<><Button variant="ghost" onClick={() => onClose()}>{t('Cancel')}</Button><Button variant="primary" disabled={!f.customerId || !(Number(f.amount) > 0)} onClick={async () => {
        try { await api('/invoices', { body: { ...f, amount: Number(f.amount), projectId: f.projectId || null, number: f.number || null, description: f.description || null } }); notify(t('Invoice issued')); onClose(true); } catch (e) { notify((e as Error).message, 'error'); }
      }}>{t('Issue')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Client')} required><Select value={f.customerId} onChange={(e) => setF({ ...f, customerId: e.target.value })}><option value="">{t('Choose…')}</option>{clients.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
        <Field label={t('Project')}><Select value={f.projectId} onChange={(e) => setF({ ...f, projectId: e.target.value })}><option value="">—</option>{projects.data?.filter((p) => !f.customerId || p.customer_id === f.customerId).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
        <Field label={t('Amount')} required><Input inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
        <Field label={t('Number')} hint={t('Automatic if empty')}><Input value={f.number} onChange={(e) => setF({ ...f, number: e.target.value })} /></Field>
        <Field label={t('Issued')}><Input type="date" value={f.issuedOn} onChange={(e) => setF({ ...f, issuedOn: e.target.value })} /></Field>
        <Field label={t('Due')}><Input type="date" value={f.dueOn} onChange={(e) => setF({ ...f, dueOn: e.target.value })} /></Field>
        <Field label={t('Description')} className="sm:col-span-2"><Input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
      </div>
    </Dialog>
  );
}

function PaymentDialog({ inv, onClose }: { inv: any; onClose: (c?: boolean) => void }) {
  const t = useT();
  const money = useMoney();
  const { notify } = useSession();
  const [f, setF] = useState({ amount: String(inv.amount - inv.paid_amount), paidOn: today(), method: 'transfer' });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={`${t('Payment for')} ${inv.number}`} description={`${inv.customer} · ${t('still owed')} ${money(inv.amount - inv.paid_amount)}`}
      footer={<><Button variant="ghost" onClick={() => onClose()}>{t('Cancel')}</Button><Button variant="primary" disabled={!(Number(f.amount) > 0)} onClick={async () => {
        try { await api(`/invoices/${inv.id}/payments`, { body: { amount: Number(f.amount), paidOn: f.paidOn, method: f.method } }); notify(t('Payment recorded')); onClose(true); } catch (e) { notify((e as Error).message, 'error'); }
      }}>{t('Save')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t('Amount')}><Input inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
        <Field label={t('Date')}><Input type="date" value={f.paidOn} max={today()} onChange={(e) => setF({ ...f, paidOn: e.target.value })} /></Field>
        <Field label={t('Method')}><Select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>{PAYMENT_METHODS.filter(([v]) => v !== 'credit').map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}</Select></Field>
      </div>
    </Dialog>
  );
}

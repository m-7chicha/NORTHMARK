import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { ColumnDef } from '@tanstack/react-table';
import { Plus, Receipt, Trash2, Upload } from 'lucide-react';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { DataTable } from '../design-system/data-table';
import { Alert, Badge, Button, buttonVariants, Card, CardBody, CardHeader, Dialog, Field, Input, Select, Tabs } from '../design-system/primitives';
import { EmptyState, PageHeader } from '../design-system/patterns';
import { FigureRow, PAYMENT_METHODS, Stat, today, useMoney, useDensity } from './ops/kit';

/** Sales (shop): manual first. A daily total is enough to start; itemised sales unlock stock and margins. */
export default function Sales() {
  const t = useT();
  const [sp, setSp] = useSearchParams();
  const { can } = useSession();
  const tab = sp.get('tab') ?? 'days';
  const open = sp.get('new');
  const [reload, setReload] = useState(0);
  const close = (changed?: boolean) => { sp.delete('new'); setSp(sp); if (changed) setReload((x) => x + 1); };
  const money = useMoney();
  const days = useApi<any[]>('/sales/days?days=60', [reload]);
  const sum = (n: number) => (days.data ?? []).filter((d) => Date.now() - Date.parse(d.day) < n * 86400000).reduce((a, d) => a + Number(d.total || 0), 0);
  return (
    <div>
      <PageHeader title={t('Sales')} description={t('Record what you sell the way that suits you: one total for the day, or each sale with its products. Recorded sales are facts; estimates are always labelled.')}
        actions={can('sales:write') && <><Button variant="secondary" onClick={() => setSp({ tab, new: 'quick' })}><Receipt />{t('Day total')}</Button><Button variant="primary" onClick={() => setSp({ tab, new: 'sale' })}><Plus />{t('New sale')}</Button></>} />
      {days.data && days.data.length > 0 && <FigureRow className="mb-4">
        <Stat label={t('Today')} value={money(sum(1))} />
        <Stat label={t('Last 7 days')} value={money(sum(7))} />
        <Stat label={t('Last 30 days')} value={money(sum(30))} />
        <Stat label={t('Average per day')} value={money(Math.round(sum(30) / 30))} hint={t('Last 30 days')} />
      </FigureRow>}
      <Tabs className="mb-6" value={tab} onValueChange={(v) => setSp({ tab: v })} items={[{ value: 'days', label: t('By day') }, { value: 'sales', label: t('All sales') }, { value: 'import', label: t('Import a file') }]} />
      {tab === 'days' && <Days key={reload} onDay={(d) => setSp({ tab: 'sales', day: d })} />}
      {tab === 'sales' && <SalesList key={reload} day={sp.get('day')} />}
      {tab === 'import' && <ImportHelp />}
      {open === 'quick' && <QuickTotal onClose={close} />}
      {open === 'sale' && <SaleForm onClose={close} />}
    </div>
  );
}

function Days({ onDay }: { onDay: (d: string) => void }) {
  const t = useT();
  const density = useDensity();
  const money = useMoney();
  const { fmt } = useSession();
  const { data, loading, error } = useApi<any[]>('/sales/days?days=60');
  const cols = useMemo<ColumnDef<any>[]>(() => [
    { accessorKey: 'day', header: 'Day', size: 140, cell: ({ getValue }) => <span className="num font-medium">{fmt.date(getValue<any>())}</span> },
    { accessorKey: 'total', header: 'Recorded sales', size: 150, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{money(getValue<any>())}</span> },
    { accessorKey: 'sales', header: 'Sales', size: 90, cell: ({ getValue }) => <span className="num">{getValue<any>()}</span> },
    { accessorKey: 'cash', header: 'Cash', size: 130, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{money(getValue<any>())}</span> },
    { accessorKey: 'other', header: 'Card & other', size: 130, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{money(getValue<any>())}</span> },
    { id: 'how', header: 'How it was recorded', size: 200, cell: ({ row: r }) => r.original.daily_totals ? <Badge tone="neutral" icon={false}>{t('Day total — no products')}</Badge> : <Badge tone="success" icon={false}>{t('Itemised')}</Badge> },
  ], [t, fmt, money]);
  return <DataTable stateKey="days" defaultHidden={density === 'simple' ? ['how'] : []} columns={cols} data={data ?? undefined} loading={loading} error={error} exportName="sales-by-day" onRowClick={(r) => onDay(String(r.day).slice(0, 10))}
    empty={<EmptyState icon={<Receipt />} title={t('No sales recorded yet')} description={t('Start with today’s total from your till or notebook. You can add products later.')} />} />;
}

function SalesList({ day }: { day: string | null }) {
  const t = useT();
  const money = useMoney();
  const { fmt, can, notify } = useSession();
  const { data, loading, error, reload } = useApi<any[]>(`/sales?limit=500${day ? `&day=${day}` : ''}`, [day]);
  const method = Object.fromEntries(PAYMENT_METHODS);
  const cols = useMemo<ColumnDef<any>[]>(() => [
    { accessorKey: 'occurred_at', header: 'When', size: 160, cell: ({ getValue }) => <span className="num">{fmt.dateTime(getValue<any>())}</span> },
    { id: 'items', header: 'Products', size: 340, cell: ({ row: r }) => r.original.lines.length ? r.original.lines.map((l: any) => `${l.quantity} × ${l.product}`).join(', ') : <span className="text-muted-foreground">{t('Day total')}</span>, meta: { exportValue: (r: any) => r.lines.map((l: any) => `${l.quantity} x ${l.product}`).join('; ') } },
    { accessorKey: 'total', header: 'Total', size: 120, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num font-medium">{money(getValue<any>())}</span> },
    { accessorKey: 'payment_method', header: 'Payment', size: 130, cell: ({ getValue }) => t(method[getValue<any>()] ?? getValue<any>() ?? '—') },
    { accessorKey: 'customer', header: 'Customer', size: 150, cell: ({ getValue }) => getValue<any>() ?? <span className="text-muted-foreground">{t('Walk-in')}</span> },
    { id: 'x', header: '', size: 60, enableSorting: false, cell: ({ row: r }) => can('sales:write') && ['manual', 'daily_total'].includes(r.original.entry_mode) && (
      <Button size="icon-sm" variant="ghost" aria-label={t('Remove this sale')} onClick={async (e) => { e.stopPropagation(); if (!confirm(t('Remove this sale? Stock and cash are put back.'))) return; await api(`/sales/${r.original.id}`, { method: 'DELETE' }); notify(t('Sale removed')); reload(); }}><Trash2 /></Button>) },
  ], [t, fmt, money, can, notify, reload]);
  return (<>
    {day && <p className="mb-3 text-sm text-muted-foreground">{t('Showing')} {fmt.date(day)} · <Link to="/sales?tab=sales">{t('show all')}</Link></p>}
    <DataTable stateKey="sales" columns={cols} data={data ?? undefined} loading={loading} error={error} exportName="sales" searchPlaceholder="Search products or customers"
      filters={[{ id: 'payment_method', label: 'Payment', options: PAYMENT_METHODS.map(([value, label]) => ({ value, label })) }]}
      empty={<EmptyState icon={<Receipt />} title={t('No sales for this day')} description={t('Sales you record appear here.')} />} />
  </>);
}

function ImportHelp() {
  const t = useT();
  const { ws } = useSession();
  return (
    <Card><CardHeader title={t('Already have your sales in a file?')} description={t('Import it instead of typing it again.')} />
      <CardBody className="grid gap-4 text-sm">
        <p>{t('Drop an Excel or CSV export, a photo of your sales notebook or till receipts. We read it, show you what we found, and nothing is added until you confirm.')}</p>
        <p className="text-muted-foreground">{t('Good for')}: {t(ws.workspace?.intakeGuidance.spreadsheets ?? '')}; {t(ws.workspace?.intakeGuidance.images ?? '')}.</p>
        <Link to="/data?tab=uploads" className={`${buttonVariants({ variant: 'primary' })} w-fit no-underline`}><Upload />{t('Add a file')}</Link>
      </CardBody></Card>
  );
}

function QuickTotal({ onClose }: { onClose: (changed?: boolean) => void }) {
  const t = useT();
  const { notify, refreshCounters } = useSession();
  const [f, setF] = useState({ date: today(), amount: '', paymentMethod: 'cash', count: '', note: '' });
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try { await api('/sales/quick', { body: { ...f, amount: Number(f.amount), count: f.count ? Number(f.count) : null } }); notify(t('Day total recorded')); refreshCounters(); onClose(true); }
    catch (e) { notify((e as Error).message, 'error'); } finally { setBusy(false); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={t('Record a day total')} description={t('The amount in the till or notebook at the end of the day. Without products, stock and margins are not updated.')}
      footer={<><Button variant="ghost" onClick={() => onClose()}>{t('Cancel')}</Button><Button variant="primary" loading={busy} disabled={!(Number(f.amount) > 0)} onClick={submit}>{t('Save')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Day')}><Input type="date" value={f.date} max={today()} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Field label={t('Total sold')} required><Input inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value.replace(',', '.') })} autoFocus /></Field>
        <Field label={t('Paid by')}><Select value={f.paymentMethod} onChange={(e) => setF({ ...f, paymentMethod: e.target.value })}>{PAYMENT_METHODS.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}</Select></Field>
        <Field label={t('Number of sales')} hint={t('Optional')}><Input inputMode="numeric" value={f.count} onChange={(e) => setF({ ...f, count: e.target.value })} /></Field>
        <Field label={t('Note')} className="sm:col-span-2" hint={t('Optional')}><Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
      </div>
    </Dialog>
  );
}

export function SaleForm({ onClose }: { onClose: (changed?: boolean) => void }) {
  const t = useT();
  const money = useMoney();
  const { notify, can } = useSession();
  const products = useApi<any>('/stock/products');
  const customers = useApi<any[]>(can('customers:read') ? '/customers' : null);
  const [lines, setLines] = useState<{ productId: string; quantity: string; unitPrice: string }[]>([{ productId: '', quantity: '1', unitPrice: '' }]);
  const [method, setMethod] = useState('cash');
  const [customerId, setCustomerId] = useState('');
  const [busy, setBusy] = useState(false);
  const items: any[] = products.data?.items ?? [];
  const byId = new Map(items.map((p) => [p.id, p]));
  const total = lines.reduce((s, l) => s + (Number(l.quantity) || 0) * (Number(l.unitPrice) || byId.get(l.productId)?.price || 0), 0);
  const valid = lines.every((l) => l.productId && Number(l.quantity) > 0);
  const submit = async () => {
    setBusy(true);
    try {
      await api('/sales', { body: { paymentMethod: method, customerId: customerId || null, lines: lines.map((l) => ({ productId: l.productId, quantity: Number(l.quantity), unitPrice: l.unitPrice ? Number(l.unitPrice) : null })) } });
      notify(t('Sale recorded')); onClose(true);
    } catch (e) { notify((e as Error).message, 'error'); } finally { setBusy(false); }
  };
  return (
    <Dialog open size="lg" onOpenChange={(o) => !o && onClose()} title={t('New sale')} description={t('Stock goes down automatically. Registering the customer is optional.')}
      footer={<><span className="num me-auto font-heading text-lg font-bold">{money(total)}</span><Button variant="ghost" onClick={() => onClose()}>{t('Cancel')}</Button><Button variant="primary" loading={busy} disabled={!valid} onClick={submit}>{t('Save sale')}</Button></>}>
      {products.data && !items.length && <Alert tone="info" className="mb-4">{t('Add your products first in Products & Stock, or record a day total instead.')}</Alert>}
      <div className="grid gap-3">
        {lines.map((l, i) => {
          const p = byId.get(l.productId);
          return (
            <div key={i} className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[minmax(0,1fr)_90px_130px_40px]">
              <Field label={i === 0 ? t('Product') : ''}><Select value={l.productId} aria-label={t('Product')} onChange={(e) => { const n = [...lines]; n[i] = { ...l, productId: e.target.value, unitPrice: '' }; setLines(n); }}>
                <option value="">{t('Choose…')}</option>{items.filter((x) => x.status === 'active').map((x) => <option key={x.id} value={x.id}>{x.name}{x.variant ? ` (${x.variant})` : ''} — {x.qty} {t('in stock')}</option>)}</Select></Field>
              <Field label={i === 0 ? t('Qty') : ''}><Input inputMode="decimal" aria-label={t('Quantity')} value={l.quantity} onChange={(e) => { const n = [...lines]; n[i] = { ...l, quantity: e.target.value }; setLines(n); }} /></Field>
              <Field label={i === 0 ? t('Unit price') : ''}><Input inputMode="decimal" aria-label={t('Unit price')} placeholder={p?.price ? String(p.price) : ''} value={l.unitPrice} onChange={(e) => { const n = [...lines]; n[i] = { ...l, unitPrice: e.target.value }; setLines(n); }} /></Field>
              <Button size="icon" variant="ghost" aria-label={t('Remove line')} disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, k) => k !== i))}><Trash2 /></Button>
              {p && Number(l.quantity) > p.qty && <p className="text-xs text-warning-text sm:col-span-4">{t('More than the recorded stock')} ({p.qty}). {t('The sale is still recorded; check your stock count.')}</p>}
            </div>
          );
        })}
        <Button variant="subtle" size="sm" className="w-fit" onClick={() => setLines([...lines, { productId: '', quantity: '1', unitPrice: '' }])}><Plus />{t('Add a product')}</Button>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('Paid by')}><Select value={method} onChange={(e) => setMethod(e.target.value)}>{PAYMENT_METHODS.map(([v, lab]) => <option key={v} value={v}>{t(lab)}</option>)}</Select></Field>
          <Field label={t('Customer')} hint={t('Optional')}><Select value={customerId} onChange={(e) => setCustomerId(e.target.value)}><option value="">{t('Walk-in customer')}</option>{customers.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
        </div>
      </div>
    </Dialog>
  );
}

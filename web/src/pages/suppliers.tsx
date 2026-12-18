import { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { ColumnDef } from '@tanstack/react-table';
import { Factory, PackageCheck, Plus, Trash2, Wallet } from 'lucide-react';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { DataTable } from '../design-system/data-table';
import { Alert, Badge, Button, Card, CardBody, CardHeader, Details, Dialog, Field, Input, Select, Skeleton, Switch, Tabs } from '../design-system/primitives';
import { EmptyState, PageHeader, Section, StatusBadge } from '../design-system/patterns';
import { PAYMENT_METHODS, Stat, today, useMoney, useDensity, FigureRow } from './ops/kit';

export default function Suppliers() {
  const t = useT();
  const density = useDensity();
  const nav = useNavigate();
  const money = useMoney();
  const [sp, setSp] = useSearchParams();
  const { can, fmt, ws } = useSession();
  const tab = sp.get('tab') ?? 'suppliers';
  const sups = useApi<any[]>('/suppliers');
  const purchases = useApi<any[]>(tab === 'purchases' ? '/purchases' : null, [tab]);
  const insights = useApi<any>(tab === 'prices' ? '/suppliers-insights' : null, [tab]);
  const [dialog, setDialog] = useState<null | 'supplier' | 'purchase'>(sp.get('new') ? (tab === 'purchases' ? 'purchase' : 'supplier') : null);
  const [act, setAct] = useState<null | { p: any; mode: 'receive' | 'pay' }>(null);
  const shop = ws.workspace?.profile === 'shop';
  const sCols = useMemo<ColumnDef<any>[]>(() => [
    { accessorKey: 'name', header: 'Supplier', size: 230, cell: ({ row: r }) => <span className="grid"><span className="font-medium">{r.original.name}</span><span className="text-xs text-muted-foreground">{[r.original.category, r.original.contact_name, r.original.phone].filter(Boolean).join(' · ')}</span></span> },
    { accessorKey: 'spend', header: 'Bought (all time)', size: 140, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{money(getValue<any>())}</span> },
    { accessorKey: 'spend_share_pct', header: 'Share (6 months)', size: 130, cell: ({ getValue }) => <span className="num">{getValue<any>() === null ? '—' : `${getValue<any>()}%`}</span> },
    { id: 'late', header: 'Late deliveries', size: 140, cell: ({ row: r }) => r.original.deliveries_with_date ? <span className={`num ${r.original.late_deliveries / r.original.deliveries_with_date >= 0.3 ? 'font-semibold text-warning-text' : ''}`}>{r.original.late_deliveries} / {r.original.deliveries_with_date}</span> : '—' },
    { accessorKey: 'outstanding', header: 'Still owed', size: 130, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{money(getValue<any>())}</span> },
    { accessorKey: 'next_due', header: 'Next payment due', size: 140, cell: ({ getValue }) => getValue<any>() ? <span className="num">{fmt.date(getValue<any>())}</span> : '' },
    { accessorKey: 'products', header: 'Products', size: 90 },
  ], [fmt, money]);
  const pCols = useMemo<ColumnDef<any>[]>(() => [
    { accessorKey: 'ordered_at', header: 'Ordered', size: 120, cell: ({ getValue }) => <span className="num">{fmt.date(getValue<any>())}</span> },
    { accessorKey: 'supplier', header: 'Supplier', size: 200 }, { accessorKey: 'reference', header: 'Reference', size: 150 },
    { id: 'lines', header: 'Products', size: 260, cell: ({ row: r }) => r.original.lines.map((l: any) => `${l.quantity} × ${l.product}`).join(', '), meta: { exportValue: (r: any) => r.lines.map((l: any) => `${l.quantity} x ${l.product}`).join('; ') } },
    { accessorKey: 'total', header: 'Total', size: 120, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{money(getValue<any>())}</span> },
    { id: 'paid', header: 'Paid', size: 120, accessorFn: (r) => r.paid_amount, meta: { align: 'end' }, cell: ({ row: r }) => r.original.paid_amount >= r.original.total ? <Badge tone="success" icon={false}>{t('Paid')}</Badge> : <span className="num text-warning-text">{money(r.original.total - r.original.paid_amount)} {t('due')}</span> },
    { accessorKey: 'expected_at', header: 'Expected', size: 110, cell: ({ getValue }) => getValue<any>() ? <span className="num">{fmt.date(getValue<any>())}</span> : '' },
    { accessorKey: 'status', header: 'Status', size: 150, cell: ({ getValue }) => <StatusBadge kind="purchase" value={getValue<any>()} /> },
    { id: 'act', header: '', size: 170, enableSorting: false, cell: ({ row: r }) => <span className="flex gap-1">
      {can('suppliers:write') && ['ordered', 'partially_received'].includes(r.original.status) && <Button size="sm" variant="secondary" onClick={(e) => { e.stopPropagation(); setAct({ p: r.original, mode: 'receive' }); }}><PackageCheck />{t('Receive')}</Button>}
      {can('suppliers:pay') && r.original.status !== 'cancelled' && r.original.paid_amount < r.original.total && <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); setAct({ p: r.original, mode: 'pay' }); }}><Wallet />{t('Pay')}</Button>}
    </span> },
  ], [t, fmt, money, can]);
  return (
    <div>
      <PageHeader title={t(shop ? 'Suppliers & Purchases' : 'Suppliers & Procurement')} description={t('Who you buy from, at what price, how reliably — and what you still owe. Receiving a purchase adds the stock.')}
        actions={can('suppliers:write') && <><Button variant="secondary" onClick={() => setDialog('supplier')}><Plus />{t('New supplier')}</Button><Button variant="primary" onClick={() => setDialog('purchase')}><Plus />{t(shop ? 'Record a purchase' : 'New purchase order')}</Button></>} />
      <Tabs className="mb-6" value={tab} onValueChange={(v) => setSp({ tab: v })} items={[{ value: 'suppliers', label: t('Suppliers') }, { value: 'purchases', label: t(shop ? 'Purchases' : 'Purchase orders') }, { value: 'prices', label: t('Price comparison') }]} />
      {tab === 'suppliers' && <DataTable stateKey="sup" defaultHidden={density === 'simple' ? ['spend_share_pct', 'products'] : []} columns={sCols} data={sups.data ?? undefined} loading={sups.loading} error={sups.error} exportName="suppliers" searchPlaceholder="Search suppliers" onRowClick={(r) => nav(`/suppliers/${r.id}`)}
        empty={<EmptyState icon={<Factory />} title={t('No suppliers yet')} description={t('Add the suppliers you buy from. Purchases then show price changes and reliability.')} />} />}
      {tab === 'purchases' && <DataTable stateKey="pur" defaultHidden={density === 'simple' ? ['reference'] : []} columns={pCols} data={purchases.data ?? undefined} loading={purchases.loading} error={purchases.error} exportName="purchases" searchPlaceholder="Search purchases"
        filters={[{ id: 'status', label: 'Status', options: [['ordered', 'Ordered'], ['partially_received', 'Partly received'], ['received', 'Received'], ['cancelled', 'Cancelled']].map(([value, label]) => ({ value, label })) }]}
        empty={<EmptyState icon={<PackageCheck />} title={t('No purchases recorded')} description={t('Record what you buy from suppliers, or upload the supplier invoice.')} />} />}
      {tab === 'prices' && (insights.loading ? <Skeleton className="h-48" /> : insights.data && <div className="grid gap-6">
        <Card><CardHeader title={t('Purchase costs that changed')} description={t('Current cost compared with the price before the change, per supplier.')} /><CardBody>
          {insights.data.priceChanges.length ? <Details items={insights.data.priceChanges.map((c: any) => [`${c.product} · ${c.supplier}`, <span key={c.product_id + c.supplier_id} className={c.change_pct > 0 ? 'text-warning-text' : 'text-success-text'}>{money(c.prev_cost)} → {money(c.cost)} ({c.change_pct > 0 ? '+' : ''}{c.change_pct}%){c.marginAfter !== null ? ` · ${t('margin')} ${c.marginBefore}% → ${c.marginAfter}%` : ''} · {t('since')} {fmt.date(c.changed_at ?? c.ordered_at)}</span>])} />
            : <p className="text-sm text-muted-foreground">{t('No price changes of 3% or more.')}</p>}</CardBody></Card>
        <Card><CardHeader title={t('Same product, different suppliers')} description={t('Latest price paid to each supplier.')} /><CardBody>
          {insights.data.comparison.length ? <Details items={insights.data.comparison.map((c: any) => [c.product, c.offers.map((o: any) => `${o.supplier}: ${money(o.cost)}`).join(' · ')])} />
            : <p className="text-sm text-muted-foreground">{t('No product has been bought from more than one supplier yet.')}</p>}</CardBody></Card>
      </div>)}
      {dialog === 'supplier' && <SupplierDialog onClose={(c) => { setDialog(null); if (c) sups.reload(); }} />}
      {dialog === 'purchase' && <PurchaseDialog suppliers={sups.data ?? []} onClose={(c) => { setDialog(null); if (c) { purchases.reload(); sups.reload(); } }} />}
      {act && <PurchaseAction p={act.p} mode={act.mode} onClose={(c) => { setAct(null); if (c) { purchases.reload(); sups.reload(); } }} />}
    </div>
  );
}

function SupplierDialog({ onClose }: { onClose: (c?: boolean) => void }) {
  const t = useT();
  const { notify } = useSession();
  const [f, setF] = useState({ name: '', contactName: '', phone: '', email: '', category: '', paymentTermsDays: '', leadTimeDays: '' });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={t('New supplier')} footer={<><Button variant="ghost" onClick={() => onClose()}>{t('Cancel')}</Button><Button variant="primary" disabled={!f.name.trim()} onClick={async () => {
      try { await api('/suppliers', { body: { ...f, email: f.email || null, paymentTermsDays: f.paymentTermsDays ? Number(f.paymentTermsDays) : null, leadTimeDays: f.leadTimeDays ? Number(f.leadTimeDays) : null } }); notify(t('Supplier added')); onClose(true); } catch (e) { notify((e as Error).message, 'error'); }
    }}>{t('Save')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Name')} required className="sm:col-span-2"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus /></Field>
        <Field label={t('Contact person')}><Input value={f.contactName} onChange={(e) => setF({ ...f, contactName: e.target.value })} /></Field>
        <Field label={t('Phone')}><Input type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <Field label={t('Email')}><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label={t('What they supply')}><Input value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} /></Field>
        <Field label={t('Payment terms (days)')}><Input inputMode="numeric" value={f.paymentTermsDays} onChange={(e) => setF({ ...f, paymentTermsDays: e.target.value })} /></Field>
        <Field label={t('Usual delivery time (days)')}><Input inputMode="numeric" value={f.leadTimeDays} onChange={(e) => setF({ ...f, leadTimeDays: e.target.value })} /></Field>
      </div>
    </Dialog>
  );
}

function PurchaseDialog({ suppliers, onClose }: { suppliers: any[]; onClose: (c?: boolean) => void }) {
  const t = useT();
  const money = useMoney();
  const { notify, ws } = useSession();
  const products = useApi<any>(ws.modules.stock ? '/stock/products' : null);
  const items: any[] = products.data?.items ?? [];
  const [f, setF] = useState({ supplierId: '', reference: '', orderedAt: today(), expectedAt: '', receivedNow: ws.workspace?.profile === 'shop' });
  const [lines, setLines] = useState<{ productId: string; description: string; quantity: string; unitCost: string; expiresOn: string }[]>([{ productId: '', description: '', quantity: '', unitCost: '', expiresOn: '' }]);
  const [busy, setBusy] = useState(false);
  const total = lines.reduce((s, l) => s + (Number(l.quantity) || 0) * (Number(l.unitCost) || 0), 0);
  const valid = f.supplierId && lines.every((l) => (l.productId || l.description) && Number(l.quantity) > 0 && l.unitCost !== '');
  return (
    <Dialog open size="lg" onOpenChange={(o) => !o && onClose()} title={t('New purchase')} description={t('If the goods have already arrived, tick “received” so the stock goes up now.')}
      footer={<><span className="num me-auto font-heading text-lg font-bold">{money(total)}</span><Button variant="ghost" onClick={() => onClose()}>{t('Cancel')}</Button><Button variant="primary" loading={busy} disabled={!valid} onClick={async () => {
        setBusy(true);
        try { await api('/purchases', { body: { ...f, reference: f.reference || null, expectedAt: f.expectedAt || null, lines: lines.map((l) => ({ productId: l.productId || null, description: l.description || null, quantity: Number(l.quantity), unitCost: Number(l.unitCost), expiresOn: l.expiresOn || null })) } }); notify(t('Purchase recorded')); onClose(true); }
        catch (e) { notify((e as Error).message, 'error'); } finally { setBusy(false); }
      }}>{t('Save')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t('Supplier')} required><Select value={f.supplierId} onChange={(e) => setF({ ...f, supplierId: e.target.value })}><option value="">{t('Choose…')}</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
        <Field label={t('Date')}><Input type="date" value={f.orderedAt} max={today()} onChange={(e) => setF({ ...f, orderedAt: e.target.value })} /></Field>
        <Field label={t('Invoice / reference')}><Input value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} /></Field>
      </div>
      <div className="mt-4 grid gap-3">
        {lines.map((l, i) => {
          const p = items.find((x) => x.id === l.productId);
          const set = (k: string, v: string) => { const n = [...lines]; n[i] = { ...l, [k]: v }; setLines(n); };
          return (
            <div key={i} className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[minmax(0,1fr)_90px_120px_140px_40px]">
              {items.length ? <Field label={i === 0 ? t('Product') : ''}><Select aria-label={t('Product')} value={l.productId} onChange={(e) => { const x = items.find((y) => y.id === e.target.value); const n = [...lines]; n[i] = { ...l, productId: e.target.value, unitCost: x?.cost ? String(x.cost) : l.unitCost }; setLines(n); }}><option value="">{t('Choose…')}</option>{items.map((x) => <option key={x.id} value={x.id}>{x.name}{x.variant ? ` (${x.variant})` : ''}</option>)}</Select></Field>
                : <Field label={i === 0 ? t('What was bought') : ''}><Input aria-label={t('What was bought')} value={l.description} onChange={(e) => set('description', e.target.value)} /></Field>}
              <Field label={i === 0 ? t('Qty') : ''}><Input inputMode="decimal" aria-label={t('Quantity')} value={l.quantity} onChange={(e) => set('quantity', e.target.value)} /></Field>
              <Field label={i === 0 ? t('Unit cost') : ''}><Input inputMode="decimal" aria-label={t('Unit cost')} value={l.unitCost} onChange={(e) => set('unitCost', e.target.value)} /></Field>
              <Field label={i === 0 ? t('Expiry') : ''}><Input type="date" aria-label={t('Expiry date')} disabled={!p?.tracks_expiry} value={l.expiresOn} onChange={(e) => set('expiresOn', e.target.value)} /></Field>
              <Button size="icon" variant="ghost" aria-label={t('Remove line')} disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, k) => k !== i))}><Trash2 /></Button>
            </div>
          );
        })}
        <Button variant="subtle" size="sm" className="w-fit" onClick={() => setLines([...lines, { productId: '', description: '', quantity: '', unitCost: '', expiresOn: '' }])}><Plus />{t('Add a line')}</Button>
        <div className="grid gap-3 sm:grid-cols-2">
          <Switch checked={f.receivedNow} onCheckedChange={(v) => setF({ ...f, receivedNow: v })} label={t('Already received')} description={t('Adds the quantities to stock now.')} />
          {!f.receivedNow && <Field label={t('Expected delivery')}><Input type="date" value={f.expectedAt} onChange={(e) => setF({ ...f, expectedAt: e.target.value })} /></Field>}
        </div>
      </div>
    </Dialog>
  );
}

function PurchaseAction({ p, mode, onClose }: { p: any; mode: 'receive' | 'pay'; onClose: (c?: boolean) => void }) {
  const t = useT();
  const money = useMoney();
  const { notify } = useSession();
  const [qty, setQty] = useState<Record<string, string>>(Object.fromEntries(p.lines.map((l: any) => [l.id, String(l.quantity - l.received)])));
  const [pay, setPay] = useState({ amount: String(Math.round((p.total - p.paid_amount) * 100) / 100), method: 'cash', paidAt: today() });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={t(mode === 'receive' ? 'Receive goods' : 'Record a payment')} description={`${p.supplier}${p.reference ? ` · ${p.reference}` : ''}`}
      footer={<><Button variant="ghost" onClick={() => onClose()}>{t('Cancel')}</Button><Button variant="primary" onClick={async () => {
        try {
          if (mode === 'receive') await api(`/purchases/${p.id}/receive`, { body: { lines: p.lines.map((l: any) => ({ lineId: l.id, quantity: Number(qty[l.id] || 0) })) } });
          else await api(`/purchases/${p.id}/payments`, { body: { amount: Number(pay.amount), method: pay.method, paidAt: pay.paidAt } });
          notify(t(mode === 'receive' ? 'Goods received — stock updated' : 'Payment recorded')); onClose(true);
        } catch (e) { notify((e as Error).message, 'error'); }
      }}>{t('Save')}</Button></>}>
      {mode === 'receive' ? <div className="grid gap-3">{p.lines.map((l: any) => (
        <Field key={l.id} label={`${l.product} (${t('ordered')} ${l.quantity}, ${t('received')} ${l.received})`}><Input inputMode="decimal" value={qty[l.id]} onChange={(e) => setQty({ ...qty, [l.id]: e.target.value })} /></Field>))}</div>
        : <div className="grid gap-4 sm:grid-cols-3">
          <p className="text-sm sm:col-span-3">{t('Still owed')}: <span className="num font-semibold">{money(p.total - p.paid_amount)}</span></p>
          <Field label={t('Amount')}><Input inputMode="decimal" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} /></Field>
          <Field label={t('Paid by')}><Select value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>{PAYMENT_METHODS.filter(([v]) => v !== 'credit').map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}</Select></Field>
          <Field label={t('Date')}><Input type="date" value={pay.paidAt} max={today()} onChange={(e) => setPay({ ...pay, paidAt: e.target.value })} /></Field>
        </div>}
    </Dialog>
  );
}

export function SupplierDetail() {
  const { id } = useParams();
  const t = useT();
  const money = useMoney();
  const { fmt } = useSession();
  const { data, loading, error } = useApi<any>(`/suppliers/${id}`);
  if (loading && !data) return <Skeleton className="h-72" />;
  if (error || !data) return <EmptyState title={t('This supplier could not be found')} description={error?.message ?? ''} />;
  const s = data.supplier;
  const byProduct = data.prices.reduce((m: Record<string, any[]>, r: any) => ((m[r.product] ??= []).push(r), m), {});
  return (
    <div>
      <PageHeader back={{ to: '/suppliers', label: 'Suppliers' }} title={s.name} meta={<><span>{s.category}</span><span>{s.contact_name}</span><span>{s.phone}</span></>} />
      <FigureRow className="mb-6">
        <Stat label={t('Purchases')} value={s.purchases} /><Stat label={t('Bought')} value={money(s.spend)} /><Stat label={t('Share of purchases (6 months)')} value={s.spend_share_pct === null ? '—' : `${s.spend_share_pct}%`} tone={(s.spend_share_pct ?? 0) >= 60 ? 'warning' : undefined} />
        <Stat label={t('Late deliveries')} value={s.deliveries_with_date ? `${s.late_deliveries}/${s.deliveries_with_date}` : '—'} hint={s.avg_delay_days ? `${t('average')} ${s.avg_delay_days} ${t('days late')}` : undefined} />
        <Stat label={t('Still owed')} value={money(s.outstanding)} hint={s.next_due ? `${t('next due')} ${fmt.date(s.next_due)}` : undefined} />
      </FigureRow>
      {(s.spend_share_pct ?? 0) >= 60 && <Alert tone="warning" className="mb-6">{t('Most of your purchases depend on this supplier. Keep at least one alternative for the key products.')}</Alert>}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card><CardHeader title={t('Price history by product')} /><CardBody>{Object.keys(byProduct).length ? <Details items={Object.entries(byProduct).map(([name, rows]: any) => [name, rows.map((r: any) => `${fmt.date(r.ordered_at)}: ${money(r.cost)}`).join(' → ')])} /> : <p className="text-sm text-muted-foreground">{t('No product purchases yet.')}</p>}</CardBody></Card>
        <Card><CardHeader title={t('Products from this supplier')} /><CardBody>{data.products.length ? <Details items={data.products.map((p: any) => [p.name, `${t('cost')} ${money(p.cost)} · ${t('price')} ${money(p.price)}`])} /> : <p className="text-sm text-muted-foreground">{t('No products linked.')}</p>}</CardBody></Card>
      </div>
      <Section title={t('Purchases')}><Details items={data.purchases.map((p: any) => [`${fmt.date(p.ordered_at)}${p.reference ? ` · ${p.reference}` : ''}`, <span key={p.id} className="flex flex-wrap items-center gap-2"><span className="num">{money(p.total)}</span><StatusBadge kind="purchase" value={p.status} />{Number(p.paid_amount) < Number(p.total) && p.status !== 'cancelled' && <Badge tone="warning" icon={false}>{money(Number(p.total) - Number(p.paid_amount))} {t('due')} {fmt.date(p.due_date)}</Badge>}</span>])} /></Section>
    </div>
  );
}

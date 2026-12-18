import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { ColumnDef } from '@tanstack/react-table';
import { Ban, CheckCircle2, PackageCheck, PhoneMissed, Plus, RotateCcw, ShoppingBag, Trash2, Truck } from 'lucide-react';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { DataTable } from '../design-system/data-table';
import { Alert, Button, Card, CardBody, CardHeader, Details, Dialog, Field, Input, Select, Skeleton, Switch, Tabs } from '../design-system/primitives';
import { EmptyState, PageHeader, SignalStrip, StagePath, StatusBadge } from '../design-system/patterns';
import { Stat, today, useMoney, useDensity, FigureRow } from './ops/kit';

const STATUSES = ['new', 'confirmed', 'preparing', 'shipped', 'delivered', 'cancelled', 'returned'];
const PAY: [string, string][] = [['cod', 'Cash on delivery'], ['card', 'Card (paid online)'], ['transfer', 'Bank transfer'], ['wallet', 'Wallet'], ['other', 'Other']];

export default function Orders() {
  const t = useT();
  const density = useDensity();
  const nav = useNavigate();
  const money = useMoney();
  const [sp, setSp] = useSearchParams();
  const { can, fmt } = useSession();
  const status = sp.get('status') ?? '';
  const { data, loading, error, reload } = useApi<any[]>('/orders');
  const [open, setOpen] = useState(!!sp.get('new'));
  const counts = useMemo(() => Object.fromEntries(STATUSES.map((s) => [s, (data ?? []).filter((o) => o.status === s).length])), [data]);
  const rows = useMemo(() => (data ?? []).filter((o) => !status || o.status === status), [data, status]);
  const cols = useMemo<ColumnDef<any>[]>(() => [
    { accessorKey: 'external_ref', header: 'Order', size: 150, cell: ({ row: r }) => <span className="grid"><span className="num font-semibold text-heading">{r.original.external_ref}</span><span className="num text-xs text-muted-foreground">{fmt.dateTime(r.original.ordered_at)}</span></span> },
    { accessorKey: 'customer', header: 'Customer', size: 170, cell: ({ row: r }) => <span className="grid"><span>{r.original.customer ?? '—'}</span><span className="text-xs text-muted-foreground">{r.original.region}</span></span> },
    { accessorKey: 'total', header: 'Total', size: 110, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{money(getValue<any>())}</span> },
    { accessorKey: 'status', header: 'Status', size: 150, cell: ({ getValue }) => <StatusBadge kind="order" value={getValue<any>()} /> },
    { accessorKey: 'payment_status', header: 'Payment', size: 170, cell: ({ row: r }) => <span className="grid gap-0.5"><StatusBadge kind="payment" value={r.original.payment_status} /><span className="text-xs text-muted-foreground">{r.original.payment_method === 'cod' ? t('COD') : t(r.original.payment_method)}</span></span> },
    { accessorKey: 'provider', header: 'Delivery', size: 150, cell: ({ row: r }) => r.original.provider ? <span className="grid"><span>{r.original.provider}</span><span className="text-xs text-muted-foreground">{r.original.tracking_number}</span></span> : '' },
    { accessorKey: 'campaign', header: 'Campaign', size: 180, cell: ({ row: r }) => r.original.campaign ? <span className="text-sm">{r.original.campaign}</span> : <span className="text-muted-foreground">{t('Direct')}</span> },
    { accessorKey: 'channel', header: 'Channel', size: 120, cell: ({ getValue }) => t(String(getValue<any>()).replace('sandbox_', '')) },
  ], [t, fmt, money]);
  const waiting = (data ?? []).filter((o) => o.status === 'new' && Date.now() - Date.parse(o.ordered_at) > 86400000).length;
  const cod = (data ?? []).filter((o) => o.payment_status === 'pending_collection').length;
  return (
    <div>
      <PageHeader title={t('Orders')} description={t('Every order from every channel through its life: confirmation, preparation, shipping, delivery, cancellation and return.')}
        actions={can('orders:write') && <Button variant="primary" onClick={() => setOpen(true)}><Plus />{t('New order')}</Button>} />
      {data && <SignalStrip className="mb-4" items={[
        { tone: 'critical', label: t('Waiting > 24 h'), count: waiting, to: '/orders?status=new', active: false },
        { tone: 'warning', label: t('To confirm'), count: counts.new ?? 0, to: status === 'new' ? '/orders' : '/orders?status=new', active: status === 'new' },
        { tone: 'warning', label: t('To collect (COD)'), count: cod, to: '/orders?ord.f.payment_status=pending_collection' },
        { tone: 'critical', label: t('Returned'), count: counts.returned ?? 0, to: status === 'returned' ? '/orders' : '/orders?status=returned', active: status === 'returned' },
      ]} />}
      <Tabs className="mb-4" value={status || 'all'} onValueChange={(v) => setSp(v === 'all' ? {} : { status: v })}
        items={[{ value: 'all', label: t('All'), count: data?.length }, ...STATUSES.map((s) => ({ value: s, label: t({ new: 'To confirm', confirmed: 'Confirmed', preparing: 'Preparing', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled', returned: 'Returned' }[s]!), count: counts[s] }))]} />
      <DataTable stateKey="ord" defaultHidden={density !== 'full' ? ['channel', 'campaign'] : []} columns={cols} data={loading ? undefined : rows} loading={loading} error={error} exportName="orders" searchPlaceholder="Search order, customer or tracking number" onRowClick={(r) => nav(`/orders/${r.id}`)}
        filters={[{ id: 'payment_status', label: 'Payment', options: [['pending_collection', 'To collect (COD)'], ['collected', 'Collected by courier'], ['paid', 'Paid'], ['unpaid', 'Not paid'], ['refunded', 'Refunded']].map(([value, label]) => ({ value, label })) },
          { id: 'region', label: 'Region', advanced: true, options: [...new Set((data ?? []).map((o) => o.region).filter(Boolean))].sort().map((r) => ({ value: r, label: r })) },
          { id: 'provider', label: 'Delivery company', advanced: true, options: [...new Set((data ?? []).map((o) => o.provider).filter(Boolean))].map((r) => ({ value: r, label: r })) }]}
        empty={<EmptyState icon={<ShoppingBag />} title={t('No orders here')} description={t('Orders arrive from connected stores, imports or manual entry.')} />} />
      {open && <NewOrder onClose={(c) => { setOpen(false); sp.delete('new'); setSp(sp); if (c) reload(); }} />}
    </div>
  );
}

function NewOrder({ onClose }: { onClose: (c?: boolean) => void }) {
  const t = useT();
  const money = useMoney();
  const { notify } = useSession();
  const products = useApi<any>('/stock/products');
  const customers = useApi<any[]>('/customers');
  const camps = useApi<any[]>('/commerce/campaigns?days=90');
  const items: any[] = products.data?.items ?? [];
  const [f, setF] = useState({ customerId: '', newName: '', newPhone: '', paymentMethod: 'cod', shippingFee: '400', region: '', city: '', address: '', campaignId: '' });
  const [lines, setLines] = useState([{ productId: '', quantity: '1' }]);
  const [busy, setBusy] = useState(false);
  const total = lines.reduce((s, l) => s + (items.find((x) => x.id === l.productId)?.price ?? 0) * (Number(l.quantity) || 0), 0) + (Number(f.shippingFee) || 0);
  const ok = (f.customerId || f.newName.trim()) && lines.every((l) => l.productId && Number(l.quantity) > 0);
  return (
    <Dialog open size="lg" onOpenChange={(o) => !o && onClose()} title={t('New order')} description={t('For orders taken by phone, message or in person. Orders from connected stores arrive by themselves.')}
      footer={<><span className="num me-auto font-heading text-lg font-bold">{money(total)}</span><Button variant="ghost" onClick={() => onClose()}>{t('Cancel')}</Button><Button variant="primary" loading={busy} disabled={!ok} onClick={async () => {
        setBusy(true);
        try { await api('/orders', { body: { channel: 'manual', paymentMethod: f.paymentMethod, shippingFee: Number(f.shippingFee) || 0, region: f.region || null, city: f.city || null, address: f.address || null, campaignId: f.campaignId || null,
          customerId: f.customerId || null, newCustomer: f.customerId ? null : { name: f.newName, phone: f.newPhone || null }, lines: lines.map((l) => ({ productId: l.productId, quantity: Number(l.quantity) })) } }); notify(t('Order created')); onClose(true); }
        catch (e) { notify((e as Error).message, 'error'); } finally { setBusy(false); }
      }}>{t('Create order')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Existing customer')}><Select value={f.customerId} onChange={(e) => setF({ ...f, customerId: e.target.value })}><option value="">{t('New customer…')}</option>{customers.data?.map((c) => <option key={c.id} value={c.id}>{c.name}{c.phone ? ` · ${c.phone}` : ''}</option>)}</Select></Field>
        {!f.customerId && <><Field label={t('Customer name')} required><Input value={f.newName} onChange={(e) => setF({ ...f, newName: e.target.value })} /></Field><Field label={t('Phone')}><Input type="tel" value={f.newPhone} onChange={(e) => setF({ ...f, newPhone: e.target.value })} /></Field></>}
        <Field label={t('Region')}><Input value={f.region} onChange={(e) => setF({ ...f, region: e.target.value })} /></Field>
        <Field label={t('Address')} className="sm:col-span-2"><Input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field>
      </div>
      <div className="mt-4 grid gap-3">{lines.map((l, i) => (
        <div key={i} className="grid grid-cols-[minmax(0,1fr)_90px_40px] items-end gap-3">
          <Field label={i === 0 ? t('Product') : ''}><Select aria-label={t('Product')} value={l.productId} onChange={(e) => { const n = [...lines]; n[i] = { ...l, productId: e.target.value }; setLines(n); }}><option value="">{t('Choose…')}</option>{items.filter((x) => x.status === 'active').map((x) => <option key={x.id} value={x.id}>{x.name}{x.variant ? ` (${x.variant})` : ''} — {money(x.price)} · {x.qty} {t('in stock')}</option>)}</Select></Field>
          <Field label={i === 0 ? t('Qty') : ''}><Input aria-label={t('Quantity')} inputMode="numeric" value={l.quantity} onChange={(e) => { const n = [...lines]; n[i] = { ...l, quantity: e.target.value }; setLines(n); }} /></Field>
          <Button size="icon" variant="ghost" aria-label={t('Remove line')} disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, k) => k !== i))}><Trash2 /></Button>
        </div>))}
        <Button variant="subtle" size="sm" className="w-fit" onClick={() => setLines([...lines, { productId: '', quantity: '1' }])}><Plus />{t('Add a product')}</Button>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <Field label={t('Payment')}><Select value={f.paymentMethod} onChange={(e) => setF({ ...f, paymentMethod: e.target.value })}>{PAY.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}</Select></Field>
        <Field label={t('Delivery fee charged')}><Input inputMode="decimal" value={f.shippingFee} onChange={(e) => setF({ ...f, shippingFee: e.target.value })} /></Field>
        <Field label={t('Came from campaign')}><Select value={f.campaignId} onChange={(e) => setF({ ...f, campaignId: e.target.value })}><option value="">{t('None / unknown')}</option>{camps.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
      </div>
    </Dialog>
  );
}

export function OrderDetail() {
  const { id } = useParams();
  const t = useT();
  const money = useMoney();
  const { can, fmt, notify } = useSession();
  const { data, loading, error, reload } = useApi<any>(`/orders/${id}`);
  const [dlg, setDlg] = useState<null | 'ship' | 'cancel' | 'return' | 'collect'>(null);
  if (loading && !data) return <Skeleton className="h-72" />;
  if (error || !data) return <EmptyState title={t('This order could not be found')} description={error?.message ?? ''} />;
  const o = data.order, s = data.shipment;
  const go = async (to: string, extra: any = {}) => { try { await api(`/orders/${o.id}/transition`, { body: { to, ...extra } }); notify(t('Order updated')); reload(); } catch (e) { notify((e as Error).message, 'error'); } };
  const w = can('orders:write');
  const deliveryRows: [ReactNode, ReactNode][] = [[t('Customer'), o.customer ?? '—'], [t('Phone'), o.phone ?? '—'], [t('Region'), [o.region, o.city].filter(Boolean).join(', ') || '—'], [t('Campaign'), o.campaign ?? t('Direct')]];
  if (s) {
    deliveryRows.push([t('Delivery company'), s.provider], [t('Tracking'), s.tracking_number ?? '—'], [t('Shipment'), <StatusBadge key="s" kind="shipment" value={s.status} />], [t('Expected'), fmt.date(s.expected_at)]);
    if (Number(s.cod_expected) > 0) deliveryRows.push([t('COD to collect'), money(s.cod_expected)], [t('Collected by courier'), s.cod_collected === null ? '—' : money(s.cod_collected)], [t('Settlement'), s.settlement_ref ? `${s.settlement_ref} (${t(s.settlement_status)})` : t('Not yet settled')]);
  }
  return (
    <div>
      <PageHeader back={{ to: '/orders', label: 'Orders' }} title={`${t('Order')} ${o.external_ref}`} meta={<><StatusBadge kind="order" value={o.status} /><StatusBadge kind="payment" value={o.payment_status} /><span>{fmt.dateTime(o.ordered_at)}</span><span>{t(o.channel.replace('sandbox_', ''))}</span></>}
        actions={w && <>
          {o.status === 'new' && <><Button variant="ghost" onClick={async () => { await api(`/orders/${o.id}/confirmation-attempt`, { body: { outcome: 'no_answer' } }); notify(t('Attempt recorded')); reload(); }}><PhoneMissed />{t('No answer')}</Button><Button variant="primary" onClick={() => go('confirmed')}><CheckCircle2 />{t('Confirm')}</Button></>}
          {o.status === 'confirmed' && <Button variant="secondary" onClick={() => go('preparing')}><PackageCheck />{t('Preparing')}</Button>}
          {['confirmed', 'preparing'].includes(o.status) && can('delivery:write') && <Button variant="primary" onClick={() => setDlg('ship')}><Truck />{t('Ship')}</Button>}
          {o.status === 'shipped' && <><Button variant="secondary" onClick={() => setDlg('return')}><RotateCcw />{t('Delivery failed')}</Button><Button variant="primary" onClick={() => go('delivered')}><CheckCircle2 />{t('Delivered')}</Button></>}
          {o.status === 'delivered' && <Button variant="secondary" onClick={() => setDlg('return')}><RotateCcw />{t('Customer return')}</Button>}
          {o.status === 'delivered' && o.payment_method === 'cod' && o.payment_status === 'pending_collection' && can('delivery:reconcile') && <Button variant="primary" onClick={() => setDlg('collect')}>{t('Courier collected')}</Button>}
          {['new', 'confirmed', 'preparing'].includes(o.status) && <Button variant="danger-outline" onClick={() => setDlg('cancel')}><Ban />{t('Cancel')}</Button>}
        </>} />
      <Card className="mb-4 px-5 py-4"><StagePath stages={['To confirm', 'Confirmed', 'Preparing', 'Shipped', 'Delivered']}
        current={({ new: 0, confirmed: 1, preparing: 2, shipped: 3, delivered: 4, cancelled: Math.min(2, ['new', 'confirmed', 'preparing'].indexOf(o.previous_status ?? 'new')), returned: 4 } as Record<string, number>)[o.status] ?? 0}
        stopped={o.status === 'cancelled' ? 'Cancelled' : o.status === 'returned' ? 'Returned' : null} /></Card>
      <FigureRow className="mb-6">
        <Stat label={t('Order total')} value={money(o.total)} hint={`${t('incl. delivery fee')} ${money(o.shipping_fee)}`} />
        <Stat label={t('Product cost')} value={money(data.economics.productCost)} hint={data.economics.costKnown ? undefined : t('Some costs missing')} />
        <Stat label={t('Delivery cost paid')} value={data.economics.shippingCost === null ? '—' : money(data.economics.shippingCost)} />
        <Stat label={t('Contribution before ads')} value={data.economics.contribution === null ? '—' : money(data.economics.contribution)} hint={t(data.economics.note)} tone={data.economics.contribution !== null && data.economics.contribution < 0 ? 'critical' : undefined} />
      </FigureRow>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card><CardHeader title={t('Products')} /><CardBody><Details items={data.lines.map((l: any) => [`${l.quantity} × ${l.description}`, `${money(l.line_total)}${l.unit_cost !== null ? ` · ${t('cost')} ${money(l.unit_cost * l.quantity)}` : ''}`])} /></CardBody></Card>
        <Card><CardHeader title={t('Customer & delivery')} /><CardBody><Details items={deliveryRows} /></CardBody></Card>
      </div>
      {(o.cancel_reason || o.return_reason) && <Alert tone="warning" className="mt-6" title={t(o.cancel_reason ? 'Cancelled' : 'Returned')}>{o.cancel_reason ?? o.return_reason}{Number(o.refund_amount) > 0 && ` · ${t('refunded')} ${money(o.refund_amount)}`}</Alert>}
      <Card className="mt-6"><CardHeader title={t('History')} /><CardBody><ol className="grid gap-1.5 text-sm">{data.events.map((e: any) => <li key={e.id} className="grid gap-1 sm:grid-cols-[170px_1fr]"><span className="num text-muted-foreground">{fmt.dateTime(e.created_at)}</span><span><StatusBadge kind="order" value={e.to_status} />{e.note && <span className="ms-2 text-muted-foreground">{e.note}</span>}{e.by_name && <span className="ms-2 text-xs text-muted-foreground">· {e.by_name}</span>}</span></li>)}</ol></CardBody></Card>
      {dlg === 'ship' && <ShipDialog total={o.total} onClose={(body) => { setDlg(null); if (body) go('shipped', body); }} />}
      {dlg === 'cancel' && <ReasonDialog title={t('Cancel this order')} label={t('Reason')} options={['Customer unreachable', 'Cancelled by the customer', 'Duplicate order', 'Out of stock', 'Delivery too long']} onClose={(reason) => { setDlg(null); if (reason) go('cancelled', { reason }); }} />}
      {dlg === 'return' && <ReturnDialog delivered={o.status === 'delivered'} total={o.total - o.shipping_fee} onClose={(b) => { setDlg(null); if (b) go('returned', b); }} />}
      {dlg === 'collect' && s && <CollectDialog expected={s.cod_expected} onClose={async (amount) => { setDlg(null); if (amount !== null) { try { await api(`/delivery/shipments/${s.id}/collected`, { body: { amount } }); notify(t('Collection recorded')); reload(); } catch (e) { notify((e as Error).message, 'error'); } } }} />}
    </div>
  );
}

function ShipDialog({ onClose }: { total: number; onClose: (b: any | null) => void }) {
  const t = useT();
  const providers = useApi<any[]>('/delivery/providers');
  const [f, setF] = useState({ providerId: '', trackingNumber: '', shippingCost: '450', expectedAt: '' });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose(null)} title={t('Ship this order')} description={t('Stock goes down when the parcel leaves.')}
      footer={<><Button variant="ghost" onClick={() => onClose(null)}>{t('Cancel')}</Button><Button variant="primary" disabled={!f.providerId} onClick={() => onClose({ providerId: f.providerId, trackingNumber: f.trackingNumber || null, shippingCost: Number(f.shippingCost) || 0, expectedAt: f.expectedAt || null })}>{t('Ship')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Delivery company')} required><Select value={f.providerId} onChange={(e) => setF({ ...f, providerId: e.target.value })}><option value="">{t('Choose…')}</option>{providers.data?.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
        <Field label={t('Tracking number')}><Input value={f.trackingNumber} onChange={(e) => setF({ ...f, trackingNumber: e.target.value })} /></Field>
        <Field label={t('What you pay the courier')}><Input inputMode="decimal" value={f.shippingCost} onChange={(e) => setF({ ...f, shippingCost: e.target.value })} /></Field>
        <Field label={t('Expected delivery')}><Input type="date" min={today()} value={f.expectedAt} onChange={(e) => setF({ ...f, expectedAt: e.target.value })} /></Field>
      </div>
    </Dialog>
  );
}

function ReasonDialog({ title, label, options, onClose }: { title: string; label: string; options: string[]; onClose: (r: string | null) => void }) {
  const t = useT();
  const [r, setR] = useState(options[0]);
  const [other, setOther] = useState('');
  return (
    <Dialog open onOpenChange={(o) => !o && onClose(null)} title={title} footer={<><Button variant="ghost" onClick={() => onClose(null)}>{t('Back')}</Button><Button variant="danger" onClick={() => onClose(r === 'other' ? other || 'Other' : t(r))}>{t('Confirm')}</Button></>}>
      <Field label={label}><Select value={r} onChange={(e) => setR(e.target.value)}>{options.map((o) => <option key={o} value={o}>{t(o)}</option>)}<option value="other">{t('Other…')}</option></Select></Field>
      {r === 'other' && <Field label={t('Describe')} className="mt-3"><Input value={other} onChange={(e) => setOther(e.target.value)} /></Field>}
    </Dialog>
  );
}

function ReturnDialog({ delivered, total, onClose }: { delivered: boolean; total: number; onClose: (b: any | null) => void }) {
  const t = useT();
  const [reason, setReason] = useState(delivered ? 'Product does not match the description' : 'Recipient absent');
  const [refund, setRefund] = useState(true);
  const [amount, setAmount] = useState(String(total));
  return (
    <Dialog open onOpenChange={(o) => !o && onClose(null)} title={t(delivered ? 'Customer return' : 'Delivery failed')} description={t('The products come back into stock.')}
      footer={<><Button variant="ghost" onClick={() => onClose(null)}>{t('Back')}</Button><Button variant="primary" onClick={() => onClose({ reason, failedDelivery: !delivered, refundAmount: delivered && refund ? Number(amount) : null })}>{t('Confirm')}</Button></>}>
      <div className="grid gap-4">
        <Field label={t('Reason')}><Input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        {delivered && <><Switch checked={refund} onCheckedChange={setRefund} label={t('Refund the customer')} />{refund && <Field label={t('Refund amount')}><Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>}</>}
      </div>
    </Dialog>
  );
}

function CollectDialog({ expected, onClose }: { expected: number; onClose: (a: number | null) => void }) {
  const t = useT();
  const money = useMoney();
  const [a, setA] = useState(String(expected));
  return (
    <Dialog open onOpenChange={(o) => !o && onClose(null)} title={t('Cash collected by the courier')} description={`${t('Expected')}: ${money(expected)}`}
      footer={<><Button variant="ghost" onClick={() => onClose(null)}>{t('Back')}</Button><Button variant="primary" onClick={() => onClose(Number(a))}>{t('Save')}</Button></>}>
      <Field label={t('Amount the courier says it collected')}><Input inputMode="decimal" value={a} onChange={(e) => setA(e.target.value)} /></Field>
    </Dialog>
  );
}

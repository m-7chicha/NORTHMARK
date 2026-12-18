import { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { ColumnDef } from '@tanstack/react-table';
import { ClipboardCheck, Package, PackageMinus, PackagePlus, Plus } from 'lucide-react';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { DataTable } from '../design-system/data-table';
import { Alert, Badge, Button, Card, CardBody, CardHeader, Details, Dialog, Field, Input, Select, Skeleton, Switch } from '../design-system/primitives';
import { EmptyState, PageHeader, Section } from '../design-system/patterns';
import { Flags, Stat, today, useDensity, useMoney } from './ops/kit';

const KIND: Record<string, string> = { opening: 'Opening stock', in: 'Received', out: 'Removed', sale: 'Sold', return: 'Returned', adjustment: 'Count correction', damaged: 'Damaged', expired: 'Expired' };

/** Products & Stock: quantities come from movements (sales, deliveries, counts), so every number can be explained. */
export default function Stock() {
  const t = useT();
  const nav = useNavigate();
  const money = useMoney();
  const [sp, setSp] = useSearchParams();
  const { can, fmt, ws, notify } = useSession();
  const { data, loading, error, reload } = useApi<any>('/stock/products');
  const changes = useApi<any[]>('/stock/price-changes');
  const [dialog, setDialog] = useState<null | { kind: 'new' } | { kind: 'move' | 'count'; product?: any }>(sp.get('new') ? { kind: 'new' } : null);
  const flag = sp.get('flag');
  const ecommerce = ws.workspace?.profile === 'ecommerce';
  const density = useDensity();
  const rows = useMemo(() => (data?.items ?? []).filter((i: any) => !flag || (flag === 'low' ? i.flags.includes('low_stock') || i.flags.includes('out_of_stock') : i.flags.includes(flag))), [data, flag]);
  const cols = useMemo<ColumnDef<any>[]>(() => [
    { accessorKey: 'name', header: 'Product', size: 260, cell: ({ row: r }) => <span className="grid"><span className="font-medium">{r.original.name}{r.original.variant ? ` — ${r.original.variant}` : ''}</span><span className="text-xs text-muted-foreground">{r.original.sku ?? ''}{r.original.category ? ` · ${r.original.category}` : ''}</span></span> },
    { accessorKey: 'qty', header: 'In stock', size: 100, cell: ({ row: r }) => <span className="num font-medium">{fmt.num(r.original.qty)}{r.original.min_stock !== null && <span className="text-xs font-normal text-muted-foreground"> / {t('min')} {fmt.num(r.original.min_stock)}</span>}</span> },
    { accessorKey: 'perDay', header: 'Sold per day', size: 110, cell: ({ getValue }) => <span className="num">{getValue<any>() || '—'}</span> },
    { accessorKey: 'daysCover', header: 'Days left', size: 100, cell: ({ getValue }) => <span className="num">{getValue<any>() ?? '—'}</span> },
    { accessorKey: 'price', header: 'Selling price', size: 120, cell: ({ getValue }) => <span className="num">{money(getValue<any>())}</span> },
    { accessorKey: 'cost', header: 'Purchase cost', size: 120, cell: ({ getValue }) => getValue<any>() === null ? <Badge tone="warning" icon={false}>{t('Missing')}</Badge> : <span className="num">{money(getValue<any>())}</span> },
    { accessorKey: 'marginPct', header: 'Margin', size: 90, cell: ({ getValue }) => <span className="num">{getValue<any>() === null ? '—' : `${getValue<any>()}%`}</span> },
    { accessorKey: 'supplier', header: 'Supplier', size: 170 },
    { id: 'flags', header: 'Status', size: 210, accessorFn: (r) => r.flags.join(','), cell: ({ row: r }) => <Flags flags={r.original.flags} /> },
  ], [t, fmt, money]);
  return (
    <div>
      <PageHeader title={t(ecommerce ? 'Products & Inventory' : 'Products & Stock')} description={t('What you have, what sells, what runs low and what earns. Quantities are worked out from sales, deliveries and counts.')}
        actions={<>{can('stock:write') && <><Button variant="secondary" onClick={() => setDialog({ kind: 'count' })}><ClipboardCheck />{t('Count stock')}</Button><Button variant="secondary" onClick={() => setDialog({ kind: 'move' })}><PackagePlus />{t('Stock in / out')}</Button><Button variant="primary" onClick={() => setDialog({ kind: 'new' })}><Plus />{t('New product')}</Button></>}</>} />
      {data && (density === 'simple' ? <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <button className="text-start" onClick={() => setSp(flag === 'low' ? {} : { flag: 'low' })} aria-pressed={flag === 'low'}><Stat label={t('Running low')} value={data.totals.low} tone={data.totals.low ? 'warning' : undefined} hint={t('Tap to see them')} /></button>
        <button className="text-start" onClick={() => setSp(flag === 'slow_moving' ? {} : { flag: 'slow_moving' })} aria-pressed={flag === 'slow_moving'}><Stat label={t('Not selling')} value={data.totals.slow} hint={t('Money stuck on the shelf')} /></button>
        <button className="text-start" onClick={() => setSp(flag === 'weak_margin' ? {} : { flag: 'weak_margin' })} aria-pressed={flag === 'weak_margin'}><Stat label={t('Earn too little')} value={data.totals.weakMargin} tone={data.totals.weakMargin ? 'warning' : undefined} hint={t('Less than 15% profit')} /></button>
      </div> : <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label={t('Products')} value={fmt.num(data.totals.products)} />
        <Stat label={t('Stock value at cost')} value={money(data.totals.stockValue)} hint={data.totals.withoutCost ? `${data.totals.withoutCost} ${t('without cost')}` : undefined} />
        <button className="text-start" onClick={() => setSp(flag === 'low' ? {} : { flag: 'low' })} aria-pressed={flag === 'low'}><Stat label={t('Low or out')} value={data.totals.low} tone={data.totals.low ? 'warning' : undefined} /></button>
        <button className="text-start" onClick={() => setSp(flag === 'slow_moving' ? {} : { flag: 'slow_moving' })} aria-pressed={flag === 'slow_moving'}><Stat label={t('Slow-moving')} value={data.totals.slow} /></button>
        <button className="text-start" onClick={() => setSp(flag === 'weak_margin' ? {} : { flag: 'weak_margin' })} aria-pressed={flag === 'weak_margin'}><Stat label={t('Weak margin (<15%)')} value={data.totals.weakMargin} tone={data.totals.weakMargin ? 'warning' : undefined} /></button>
      </div>)}
      {data?.pendingCounts?.length > 0 && <PendingCounts items={data.pendingCounts} onDone={reload} />}
      {data?.expiring?.length > 0 && <Alert tone="warning" className="mb-6" title={t('Expiry dates coming up')}>
        <ul className="grid gap-1">{data.expiring.map((e: any) => <li key={e.id}>{e.name}: {t('up to')} {fmt.num(e.possibly_left)} {t('units expire on')} {fmt.date(e.expires_on)} ({e.days_left} {t('days')})</li>)}</ul></Alert>}
      {changes.data && changes.data.filter((c) => c.change_pct > 0).length > 0 && <Alert tone="warning" className="mb-6" title={t('Supplier costs went up')}>
        <ul className="grid gap-1">{changes.data.filter((c) => c.change_pct > 0).map((c) => <li key={`${c.product_id}${c.supplier_id}`}>{c.product}: {money(c.prev_cost)} → {money(c.cost)} ({c.supplier}, +{c.change_pct}%){c.marginAfter !== null && ` — ${t('margin')} ${c.marginBefore}% → ${c.marginAfter}%`}</li>)}</ul></Alert>}
      {flag && <p className="mb-3 text-sm">{t('Filtered')}: <Flags flags={[flag === 'low' ? 'low_stock' : flag]} /> <button className="ms-2 font-medium text-primary-text underline" onClick={() => setSp({})}>{t('Show all')}</button></p>}
      <DataTable stateKey="stock" columns={cols} defaultHidden={density === 'simple' ? ['perDay', 'price', 'cost', 'marginPct', 'supplier'] : density === 'standard' ? ['supplier'] : []} data={loading ? undefined : rows} loading={loading} error={error} exportName="stock" searchPlaceholder="Search products"
        filters={[{ id: 'category', label: 'Category', options: (data?.categories ?? []).map((c: string) => ({ value: c, label: c })) }]} groupable={[{ id: 'category', label: 'Category' }, { id: 'supplier', label: 'Supplier' }]}
        onRowClick={(r) => nav(`/stock/${r.id}`)}
        empty={<EmptyState icon={<Package />} title={t('No products yet')} description={t('Add the products you sell with their purchase cost, selling price and current quantity — or import your product list.')} />} />
      {dialog?.kind === 'new' && <ProductDialog onClose={(c) => { setDialog(null); if (c) reload(); }} />}
      {dialog && dialog.kind !== 'new' && <MoveDialog mode={dialog.kind} product={dialog.product} items={data?.items ?? []} onClose={(c) => { setDialog(null); if (c) { reload(); notify(t('Stock updated')); } }} />}
    </div>
  );
}

function PendingCounts({ items, onDone }: { items: any[]; onDone: () => void }) {
  const t = useT();
  const { can, fmt, notify } = useSession();
  const review = async (id: string, decision: 'confirm' | 'reject') => {
    const note = prompt(t(decision === 'confirm' ? 'Note (optional): what did you find?' : 'Why reject this count?')) ?? undefined;
    if (decision === 'reject' && !note) return;
    try { await api(`/stock/counts/${id}/review`, { body: { decision, note } }); notify(t(decision === 'confirm' ? 'Count confirmed — stock corrected' : 'Count rejected')); onDone(); } catch (e) { notify((e as Error).message, 'error'); }
  };
  return (
    <Card className="mb-6 border-warning/40"><CardHeader title={t('Counts waiting for your review')} description={t('The counted quantity differs from the records. Recount and check recent sales and deliveries before confirming. A difference is not proof that anything was taken.')} />
      <CardBody className="grid gap-2">{items.map((c) => (
        <div key={c.id} className="flex flex-wrap items-center gap-3 rounded-md border border-border px-3 py-2 text-sm">
          <span className="min-w-0 flex-1 font-medium">{c.name}</span>
          <span className="num">{t('Counted')} {fmt.num(c.counted_qty)} · {t('records')} {fmt.num(c.recorded_qty)} · <strong>{Number(c.difference) > 0 ? '+' : ''}{fmt.num(c.difference)}</strong></span>
          <span className="text-xs text-muted-foreground">{fmt.dateTime(c.counted_at)}</span>
          {can('stock:review') && <><Button size="sm" variant="primary" onClick={() => review(c.id, 'confirm')}>{t('Confirm count')}</Button><Button size="sm" variant="ghost" onClick={() => review(c.id, 'reject')}>{t('Reject')}</Button></>}
        </div>))}</CardBody></Card>
  );
}

function ProductDialog({ onClose, product }: { onClose: (changed?: boolean) => void; product?: any }) {
  const t = useT();
  const { notify } = useSession();
  const suppliers = useApi<any[]>('/suppliers');
  const [f, setF] = useState<any>(product ? { name: product.name, sku: product.sku ?? '', category: product.category ?? '', variant: product.variant ?? '', unitPrice: product.price ?? '', unitCost: product.cost ?? '', minStock: product.min_stock ?? '', supplierId: product.supplier_id ?? '', tracksExpiry: product.tracks_expiry }
    : { name: '', sku: '', category: '', variant: '', unitPrice: '', unitCost: '', minStock: '', supplierId: '', tracksExpiry: false, openingQty: '', expiresOn: '' });
  const [busy, setBusy] = useState(false);
  const num = (v: any) => (v === '' || v === null ? null : Number(String(v).replace(',', '.')));
  const submit = async () => {
    setBusy(true);
    const body: any = { name: f.name, sku: f.sku || null, category: f.category || null, variant: f.variant || null, unitPrice: num(f.unitPrice), unitCost: num(f.unitCost), minStock: num(f.minStock), supplierId: f.supplierId || null, tracksExpiry: f.tracksExpiry };
    if (!product) { body.openingQty = num(f.openingQty) ?? undefined; body.expiresOn = f.expiresOn || null; }
    try { await api(product ? `/stock/products/${product.id}` : '/stock/products', { method: product ? 'PATCH' : 'POST', body }); notify(t(product ? 'Product updated' : 'Product added')); onClose(true); }
    catch (e) { notify((e as Error).message, 'error'); } finally { setBusy(false); }
  };
  return (
    <Dialog open size="lg" onOpenChange={(o) => !o && onClose()} title={t(product ? 'Edit product' : 'New product')} description={t('Only the name is required. Purchase cost and selling price let us show your margin.')}
      footer={<><Button variant="ghost" onClick={() => onClose()}>{t('Cancel')}</Button><Button variant="primary" loading={busy} disabled={!f.name.trim()} onClick={submit}>{t('Save')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Name')} required className="sm:col-span-2"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus /></Field>
        <Field label={t('Category')}><Input value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} /></Field>
        <Field label={t('Variant')} hint={t('Size, colour… optional')}><Input value={f.variant} onChange={(e) => setF({ ...f, variant: e.target.value })} /></Field>
        <Field label={t('Selling price')}><Input inputMode="decimal" value={f.unitPrice} onChange={(e) => setF({ ...f, unitPrice: e.target.value })} /></Field>
        <Field label={t('Purchase cost')}><Input inputMode="decimal" value={f.unitCost} onChange={(e) => setF({ ...f, unitCost: e.target.value })} /></Field>
        <Field label={t('Minimum stock')} hint={t('We warn you below this')}><Input inputMode="decimal" value={f.minStock} onChange={(e) => setF({ ...f, minStock: e.target.value })} /></Field>
        <Field label={t('Code / SKU')} hint={t('Optional')}><Input value={f.sku} onChange={(e) => setF({ ...f, sku: e.target.value })} /></Field>
        <Field label={t('Usual supplier')}><Select value={f.supplierId} onChange={(e) => setF({ ...f, supplierId: e.target.value })}><option value="">—</option>{suppliers.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
        {!product && <Field label={t('Quantity in stock now')}><Input inputMode="decimal" value={f.openingQty} onChange={(e) => setF({ ...f, openingQty: e.target.value })} /></Field>}
        <div className="sm:col-span-2"><Switch checked={f.tracksExpiry} onCheckedChange={(v) => setF({ ...f, tracksExpiry: v })} label={t('This product has an expiry date')} description={t('Only for food, medicine or cosmetics. Dates are entered when stock arrives.')} /></div>
        {!product && f.tracksExpiry && <Field label={t('Expiry of the current stock')}><Input type="date" value={f.expiresOn} onChange={(e) => setF({ ...f, expiresOn: e.target.value })} /></Field>}
      </div>
    </Dialog>
  );
}

function MoveDialog({ mode, product, items, onClose }: { mode: 'move' | 'count'; product?: any; items: any[]; onClose: (changed?: boolean) => void }) {
  const t = useT();
  const { notify } = useSession();
  const [f, setF] = useState({ productId: product?.id ?? '', kind: 'in', quantity: '', unitCost: '', reason: '', expiresOn: '', countedQty: '', note: '' });
  const [busy, setBusy] = useState(false);
  const p = items.find((x) => x.id === f.productId) ?? product;
  const submit = async () => {
    setBusy(true);
    try {
      if (mode === 'count') {
        const r = await api('/stock/counts', { body: { productId: f.productId, countedQty: Number(f.countedQty), note: f.note || null } });
        notify(t(r.status === 'confirmed' ? 'Count matches the records' : 'The count differs — it is waiting for review'));
      } else await api('/stock/movements', { body: { productId: f.productId, kind: f.kind, quantity: Number(f.quantity), unitCost: f.unitCost ? Number(f.unitCost) : null, reason: f.reason || null, expiresOn: f.expiresOn || null } });
      onClose(true);
    } catch (e) { notify((e as Error).message, 'error'); } finally { setBusy(false); }
  };
  const ok = f.productId && (mode === 'count' ? f.countedQty !== '' : Number(f.quantity) > 0);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={t(mode === 'count' ? 'Count stock' : 'Stock in or out')}
      description={t(mode === 'count' ? 'Enter what you physically counted. If it differs from the records, the owner reviews it before stock is corrected.' : 'For deliveries without a purchase record, breakage, own use or expired goods. Supplier deliveries are best recorded as purchases.')}
      footer={<><Button variant="ghost" onClick={() => onClose()}>{t('Cancel')}</Button><Button variant="primary" loading={busy} disabled={!ok} onClick={submit}>{t('Save')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Product')} className="sm:col-span-2"><Select value={f.productId} onChange={(e) => setF({ ...f, productId: e.target.value })}><option value="">{t('Choose…')}</option>{items.map((x) => <option key={x.id} value={x.id}>{x.name}{x.variant ? ` (${x.variant})` : ''}</option>)}</Select></Field>
        {p && <p className="text-sm text-muted-foreground sm:col-span-2">{t('Recorded now')}: <span className="num font-medium text-foreground">{p.qty}</span></p>}
        {mode === 'count' ? <>
          <Field label={t('Counted quantity')} required><Input inputMode="decimal" value={f.countedQty} onChange={(e) => setF({ ...f, countedQty: e.target.value })} /></Field>
          <Field label={t('Note')} hint={t('Optional')}><Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
        </> : <>
          <Field label={t('What happened')}><Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
            <option value="in">{t('Stock received')}</option><option value="return">{t('Customer returned')}</option><option value="out">{t('Taken out (own use, gift…)')}</option><option value="damaged">{t('Damaged')}</option><option value="expired">{t('Expired')}</option></Select></Field>
          <Field label={t('Quantity')} required><Input inputMode="decimal" value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} /></Field>
          {f.kind === 'in' && <Field label={t('Purchase cost per unit')} hint={t('Optional')}><Input inputMode="decimal" value={f.unitCost} onChange={(e) => setF({ ...f, unitCost: e.target.value })} /></Field>}
          {f.kind === 'in' && p?.tracks_expiry && <Field label={t('Expiry date')}><Input type="date" min={today()} value={f.expiresOn} onChange={(e) => setF({ ...f, expiresOn: e.target.value })} /></Field>}
          {f.kind !== 'in' && <Field label={t('Reason')} required={f.kind !== 'return'} className="sm:col-span-2"><Input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>}
        </>}
      </div>
    </Dialog>
  );
}

export function ProductDetail() {
  const { id } = useParams();
  const t = useT();
  const money = useMoney();
  const { fmt, can } = useSession();
  const { data, loading, error, reload } = useApi<any>(`/stock/products/${id}`);
  const [edit, setEdit] = useState(false);
  const [move, setMove] = useState<null | 'move' | 'count'>(null);
  if (loading && !data) return <Skeleton className="h-72" />;
  if (error || !data) return <EmptyState title={t('This product could not be found')} description={error?.message ?? ''} />;
  const p = data.product;
  return (
    <div>
      <PageHeader back={{ to: '/stock', label: 'Products & Stock' }} title={`${p.name}${p.variant ? ` — ${p.variant}` : ''}`} meta={<><span>{p.sku}</span><span>{p.category}</span><Flags flags={p.flags} /></>}
        actions={can('stock:write') && <><Button variant="secondary" onClick={() => setMove('count')}><ClipboardCheck />{t('Count')}</Button><Button variant="secondary" onClick={() => setMove('move')}><PackageMinus />{t('Stock in / out')}</Button><Button variant="primary" onClick={() => setEdit(true)}>{t('Edit')}</Button></>} />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label={t('In stock')} value={fmt.num(p.qty)} hint={p.min_stock !== null ? `${t('minimum')} ${fmt.num(p.min_stock)}` : undefined} tone={p.flags.includes('low_stock') || p.flags.includes('out_of_stock') ? 'warning' : undefined} />
        <Stat label={t('Sold in 30 days')} value={fmt.num(p.sold_30)} hint={p.demandChangePct !== null ? `${p.demandChangePct > 0 ? '+' : ''}${p.demandChangePct}% ${t('vs previous 30 days')}` : undefined} />
        <Stat label={t('Days of stock left')} value={p.daysCover ?? '—'} hint={p.reorderQty ? `${t('Suggested order')}: ${p.reorderQty}` : undefined} />
        <Stat label={t('Margin')} value={p.marginPct === null ? '—' : `${p.marginPct}%`} hint={`${money(p.price)} − ${money(p.cost)}`} tone={p.flags.includes('weak_margin') ? 'warning' : undefined} />
        <Stat label={t('Value at cost')} value={money(p.stockValue)} hint={p.idleDays !== null ? `${p.idleDays} ${t('days since last sale')}` : undefined} />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card><CardHeader title={t('Purchase cost history')} description={t('From recorded purchases')} /><CardBody>
          {data.costHistory.length ? <ul className="grid gap-1.5 text-sm">{data.costHistory.map((c: any, i: number) => <li key={i} className="flex justify-between gap-2"><span>{fmt.date(c.ordered_at)} · {c.supplier}</span><span className="num">{money(c.cost)} × {fmt.num(c.qty)}</span></li>)}</ul> : <p className="text-sm text-muted-foreground">{t('No purchases recorded for this product.')}</p>}
        </CardBody></Card>
        <Card><CardHeader title={t('Units sold per week')} /><CardBody>
          {data.weekly.length ? <ul className="grid gap-1.5 text-sm">{data.weekly.map((w: any) => <li key={w.week} className="grid grid-cols-[110px_1fr_50px] items-center gap-2"><span className="num text-muted-foreground">{fmt.date(w.week)}</span><span className="h-2 rounded-full bg-primary/70" style={{ width: `${Math.min(100, (w.units / Math.max(...data.weekly.map((x: any) => x.units))) * 100)}%` }} /><span className="num text-end">{fmt.num(w.units)}</span></li>)}</ul> : <p className="text-sm text-muted-foreground">{t('No sales in the last 13 weeks.')}</p>}
        </CardBody></Card>
      </div>
      <Section title={t('Stock movements')} description={t('Every change to the quantity, with who recorded it.')}>
        <DataTable<any> stateKey="mv" data={data.movements} exportName="stock-movements" empty={<p className="text-sm text-muted-foreground">{t('No movements.')}</p>} columns={[
          { accessorKey: 'occurred_at', header: 'When', size: 160, cell: ({ getValue }) => <span className="num">{fmt.dateTime(getValue<any>())}</span> },
          { accessorKey: 'kind', header: 'Movement', size: 150, cell: ({ getValue }) => t(KIND[getValue<any>()] ?? getValue<any>()) },
          { accessorKey: 'quantity', header: 'Quantity', size: 100, cell: ({ getValue }) => <span className={`num font-medium ${Number(getValue<any>()) < 0 ? 'text-critical-text' : 'text-success-text'}`}>{Number(getValue<any>()) > 0 ? '+' : ''}{fmt.num(getValue<any>())}</span> },
          { accessorKey: 'reason', header: 'Reason', size: 220 }, { accessorKey: 'expires_on', header: 'Expiry', size: 110, cell: ({ getValue }) => getValue<any>() ? fmt.date(getValue<any>()) : '' },
          { accessorKey: 'by_name', header: 'Recorded by', size: 140, cell: ({ row: r }) => r.original.by_name ?? t(r.original.source) },
        ]} />
      </Section>
      {data.counts.length > 0 && <Section title={t('Stock counts')}><Details items={data.counts.map((c: any) => [fmt.dateTime(c.counted_at), `${t('counted')} ${fmt.num(c.counted_qty)} / ${t('records')} ${fmt.num(c.recorded_qty)} — ${t(c.status === 'pending_review' ? 'waiting for review' : c.status)}`])} /></Section>}
      {edit && <ProductDialog product={p} onClose={(c) => { setEdit(false); if (c) reload(); }} />}
      {move && <MoveDialog mode={move} product={p} items={[p]} onClose={(c) => { setMove(null); if (c) reload(); }} />}
    </div>
  );
}

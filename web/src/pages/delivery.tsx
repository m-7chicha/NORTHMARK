import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { ColumnDef } from '@tanstack/react-table';
import { Banknote, Plus, Truck } from 'lucide-react';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { DataTable } from '../design-system/data-table';
import { Alert, Badge, Button, Card, CardBody, CardHeader, Checkbox, Details, Dialog, Field, Input, Select, Skeleton, Switch, Tabs } from '../design-system/primitives';
import { EmptyState, PageHeader, StatusBadge } from '../design-system/patterns';
import { RangeSwitch, Stat, today, useMoney, useDensity, FigureRow } from './ops/kit';

export default function Delivery() {
  const t = useT();
  const density = useDensity();
  const nav = useNavigate();
  const money = useMoney();
  const [sp, setSp] = useSearchParams();
  const { can, fmt } = useSession();
  const tab = sp.get('tab') ?? 'performance';
  const [days, setDays] = useState<'30' | '60' | '90'>('60');
  const perf = useApi<any>(tab === 'performance' ? `/delivery/performance?days=${days}` : null, [tab, days]);
  const ships = useApi<any[]>(tab === 'shipments' ? '/delivery/shipments' : null, [tab]);
  const cod = useApi<any>(tab === 'cod' ? '/cod/reconciliation' : null, [tab]);
  const providers = useApi<any[]>('/delivery/providers');
  const [dlg, setDlg] = useState<null | 'provider' | { settle: string } | { confirm: any }>(null);
  const base = perf.data?.overall?.failure_rate_pct ?? 0;
  const regionCols = useMemo<ColumnDef<any>[]>(() => [
    { accessorKey: 'provider', header: 'Delivery company', size: 170 }, { accessorKey: 'region', header: 'Region', size: 150 },
    { accessorKey: 'shipments', header: 'Shipments', size: 100 }, { accessorKey: 'delivered', header: 'Delivered', size: 100 },
    { accessorKey: 'failed', header: 'Failed / returned', size: 140 },
    { accessorKey: 'failure_rate_pct', header: 'Failure rate', size: 130, cell: ({ getValue }) => { const v = getValue<any>(); return v === null ? '—' : <Badge tone={v >= Math.max(base * 1.5, base + 10) ? 'critical' : v > base ? 'warning' : 'success'} icon={false}>{v}%</Badge>; } },
    { accessorKey: 'late', header: 'Late', size: 80 }, { accessorKey: 'avg_days', header: 'Average days', size: 120 },
    { accessorKey: 'shipping_cost', header: 'Delivery costs', size: 130, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{money(getValue<any>())}</span> },
  ], [base, money]);
  const shipCols = useMemo<ColumnDef<any>[]>(() => [
    { accessorKey: 'external_ref', header: 'Order', size: 110 }, { accessorKey: 'customer', header: 'Customer', size: 150 }, { accessorKey: 'provider', header: 'Company', size: 140 },
    { accessorKey: 'tracking_number', header: 'Tracking', size: 130 }, { accessorKey: 'region', header: 'Region', size: 120 },
    { accessorKey: 'status', header: 'Status', size: 130, cell: ({ row: r }) => <span className="flex gap-1"><StatusBadge kind="shipment" value={r.original.status} />{r.original.late && <Badge tone="warning" icon={false}>{t('Late')}</Badge>}</span> },
    { accessorKey: 'shipped_at', header: 'Shipped', size: 120, cell: ({ getValue }) => <span className="num">{fmt.date(getValue<any>())}</span> },
    { accessorKey: 'shipping_cost', header: 'Cost', size: 100, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{money(getValue<any>())}</span> },
    { accessorKey: 'cod_expected', header: 'COD', size: 110, meta: { align: 'end' }, cell: ({ getValue }) => getValue<any>() ? <span className="num">{money(getValue<any>())}</span> : '' },
  ], [t, fmt, money]);
  const c = cod.data;
  return (
    <div>
      <PageHeader title={t('Delivery & Logistics')} description={t('How each delivery company performs, by region — and whether the cash they collect on delivery actually reaches you.')}
        actions={can('delivery:write') && <Button variant="secondary" onClick={() => setDlg('provider')}><Plus />{t('Add a delivery company')}</Button>} />
      <Tabs className="mb-6" value={tab} onValueChange={(v) => setSp({ tab: v })} items={[{ value: 'performance', label: t('Performance') }, { value: 'shipments', label: t('Shipments') }, { value: 'cod', label: t('Cash on delivery') }, { value: 'providers', label: t('Delivery companies') }]} />
      {tab === 'performance' && <>
        <div className="mb-4"><RangeSwitch label="Period" value={days} onChange={setDays} options={[['30', '30 days'], ['60', '60 days'], ['90', '90 days']]} /></div>
        {perf.loading && !perf.data ? <Skeleton className="h-64" /> : perf.data && <>
          <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-3">{perf.data.byProvider.map((p: any) => (
            <Card key={p.provider_id}><CardHeader title={p.provider} /><CardBody className="grid grid-cols-2 gap-3">
              <Stat label={t('Delivered')} value={p.delivered} hint={`${t('of')} ${p.shipments}`} /><Stat label={t('Failed / returned')} value={`${p.failure_rate_pct ?? '—'}%`} tone={(p.failure_rate_pct ?? 0) >= base + 10 ? 'critical' : undefined} />
              <Stat label={t('Average days')} value={p.avg_days ?? '—'} hint={`${p.late} ${t('late')}`} /><Stat label={t('Delivery costs')} value={money(p.shipping_cost)} />
            </CardBody></Card>))}</div>
          <p className="mb-2 text-sm text-muted-foreground">{t('Failure rate across all deliveries')}: <span className="num font-semibold text-foreground">{base}%</span>. {t('Red: well above that baseline.')}</p>
          <DataTable stateKey="reg" columns={regionCols} data={perf.data.byRegion} exportName="delivery-by-region" empty={<EmptyState compact title={t('No shipments in this period')} description="" />} />
        </>}
      </>}
      {tab === 'shipments' && <DataTable stateKey="shp" defaultHidden={density !== 'full' ? ['tracking_number', 'shipped_at'] : []} columns={shipCols} data={ships.data ?? undefined} loading={ships.loading} error={ships.error} exportName="shipments" searchPlaceholder="Search order, tracking or customer" onRowClick={(r) => nav(`/orders/${r.order_id}`)}
        filters={[{ id: 'status', label: 'Status', options: ['in_transit', 'delivered', 'failed', 'returned'].map((v) => ({ value: v, label: v.replace('_', ' ') })) }, { id: 'provider', label: 'Company', options: (providers.data ?? []).map((p) => ({ value: p.name, label: p.name })) }]}
        empty={<EmptyState icon={<Truck />} title={t('No shipments')} description={t('Shipments are created when an order is shipped.')} />} />}
      {tab === 'cod' && (cod.loading && !c ? <Skeleton className="h-64" /> : c && <>
        <FigureRow className="mb-6">
          <Stat label={t('Delivered COD orders')} value={c.summary.delivered_cod} /><Stat label={t('Expected from couriers')} value={money(c.summary.expected)} />
          <Stat label={t('Settled and received')} value={money(c.summary.settled_and_received)} tone="success" />
          <Stat label={t('Not settled yet')} value={money(c.summary.not_settled)} /><Stat label={t('Past settlement delay')} value={money(c.summary.overdue_amount)} hint={`${c.summary.overdue_shipments} ${t('orders')}`} tone={c.summary.overdue_amount ? 'critical' : undefined} />
        </FigureRow>
        {(c.shortCollected.length > 0 || c.discrepancies.length > 0) && <Alert tone="critical" className="mb-6" title={t('Amounts that do not match')}>
          <ul className="grid gap-1">{c.shortCollected.map((x: any) => <li key={x.shipment_id}>{x.external_ref} ({x.provider}): {t('expected')} {money(x.expected)}, {t('courier reports')} {money(x.collected)} — {t('gap')} {money(x.gap)}</li>)}
            {c.discrepancies.map((x: any) => <li key={x.id}>{t('Settlement')} {x.reference ?? ''} ({x.provider}): {t('announced')} {money(x.amount_reported)}, {t('received')} {money(x.amount_received)}</li>)}</ul></Alert>}
        <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2">{c.byProvider.map((p: any) => (
          <Card key={p.id}><CardHeader title={p.name} description={`${t('Usually settles within')} ${p.settlement_days} ${t('days')} · ${t('last settlement')} ${p.last_settlement ? fmt.date(p.last_settlement) : '—'}`}
            actions={can('delivery:reconcile') && p.unsettled > 0 && <Button size="sm" variant="primary" onClick={() => setDlg({ settle: p.id })}><Banknote />{t('Record a settlement')}</Button>} />
            <CardBody><Stat label={t('Delivered, not settled')} value={money(p.unsettled_amount)} hint={`${p.unsettled} ${t('orders')}`} /></CardBody></Card>))}</div>
        <Card className="mb-6"><CardHeader title={t('Settlements')} /><CardBody>
          {c.settlements.length ? <DataTable<any> stateKey="stl" data={c.settlements} exportName="cod-settlements" empty={null as any} columns={[
            { accessorKey: 'settled_at', header: 'Date', size: 110, cell: ({ getValue }) => <span className="num">{fmt.date(getValue<any>())}</span> }, { accessorKey: 'provider', header: 'Company', size: 140 }, { accessorKey: 'reference', header: 'Reference', size: 140 },
            { accessorKey: 'shipments', header: 'Orders', size: 80 }, { accessorKey: 'shipments_total', header: 'Collected', size: 120, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{money(getValue<any>())}</span> },
            { accessorKey: 'fees', header: 'Courier fees', size: 120, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{money(getValue<any>())}</span> },
            { accessorKey: 'amount_reported', header: 'Announced', size: 120, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{money(getValue<any>())}</span> },
            { accessorKey: 'amount_received', header: 'Received', size: 120, meta: { align: 'end' }, cell: ({ getValue }) => getValue<any>() === null ? '—' : <span className="num">{money(getValue<any>())}</span> },
            { accessorKey: 'status', header: 'Status', size: 150, cell: ({ row: r }) => r.original.status === 'open' && can('delivery:reconcile') ? <Button size="sm" variant="secondary" onClick={() => setDlg({ confirm: r.original })}>{t('Confirm money received')}</Button> : <StatusBadge kind="settlement" value={r.original.status} /> },
          ]} /> : <p className="text-sm text-muted-foreground">{t('No settlement recorded yet.')}</p>}
        </CardBody></Card>
        <Card><CardHeader title={t('Delivered COD orders waiting for settlement')} /><CardBody>
          <DataTable<any> stateKey="out" data={c.outstanding} exportName="cod-outstanding" empty={<p className="text-sm text-muted-foreground">{t('Everything delivered has been settled.')}</p>} onRowClick={(r) => nav(`/orders/${r.order_id}`)} columns={[
            { accessorKey: 'external_ref', header: 'Order', size: 110 }, { accessorKey: 'provider', header: 'Company', size: 140 }, { accessorKey: 'customer', header: 'Customer', size: 150 },
            { accessorKey: 'delivered_at', header: 'Delivered', size: 120, cell: ({ getValue }) => <span className="num">{fmt.date(getValue<any>())}</span> },
            { accessorKey: 'days_since_delivery', header: 'Days', size: 80, cell: ({ row: r }) => <span className={r.original.overdue ? 'num font-semibold text-critical-text' : 'num'}>{r.original.days_since_delivery}</span> },
            { accessorKey: 'expected', header: 'Expected', size: 120, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{money(getValue<any>())}</span> },
            { accessorKey: 'collected', header: 'Courier collected', size: 140, meta: { align: 'end' }, cell: ({ getValue }) => getValue<any>() === null ? '—' : <span className="num">{money(getValue<any>())}</span> },
          ]} />
        </CardBody></Card>
      </>)}
      {tab === 'providers' && <Details items={(providers.data ?? []).map((p) => [p.name, `${p.cod_supported ? t('Collects cash on delivery') : t('No COD')} · ${t('settles within')} ${p.settlement_days} ${t('days')}${p.connection_id ? ` · ${t('connected')}` : ''}${p.contact ? ` · ${p.contact}` : ''}`])} />}
      {dlg === 'provider' && <ProviderDialog onClose={(c2) => { setDlg(null); if (c2) providers.reload(); }} />}
      {dlg && typeof dlg === 'object' && 'settle' in dlg && <SettleDialog providerId={dlg.settle} outstanding={(c?.outstanding ?? []).filter((x: any) => x.provider_id === dlg.settle)} onClose={(done) => { setDlg(null); if (done) cod.reload(); }} />}
      {dlg && typeof dlg === 'object' && 'confirm' in dlg && <ConfirmDialog s={dlg.confirm} onClose={(done) => { setDlg(null); if (done) cod.reload(); }} />}
    </div>
  );
}

function ProviderDialog({ onClose }: { onClose: (c?: boolean) => void }) {
  const t = useT();
  const { notify } = useSession();
  const [f, setF] = useState({ name: '', contact: '', codSupported: true, settlementDays: '7' });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={t('Add a delivery company')} footer={<><Button variant="ghost" onClick={() => onClose()}>{t('Cancel')}</Button><Button variant="primary" disabled={!f.name.trim()} onClick={async () => {
      try { await api('/delivery/providers', { body: { ...f, settlementDays: Number(f.settlementDays) } }); notify(t('Added')); onClose(true); } catch (e) { notify((e as Error).message, 'error'); }
    }}>{t('Save')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Name')} required><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label={t('Contact')}><Input value={f.contact} onChange={(e) => setF({ ...f, contact: e.target.value })} /></Field>
        <Switch checked={f.codSupported} onCheckedChange={(v) => setF({ ...f, codSupported: v })} label={t('Collects cash on delivery')} />
        <Field label={t('Pays the collected cash within (days)')}><Input inputMode="numeric" value={f.settlementDays} onChange={(e) => setF({ ...f, settlementDays: e.target.value })} /></Field>
      </div>
    </Dialog>
  );
}

function SettleDialog({ providerId, outstanding, onClose }: { providerId: string; outstanding: any[]; onClose: (d?: boolean) => void }) {
  const t = useT();
  const money = useMoney();
  const { notify } = useSession();
  const [sel, setSel] = useState<Set<string>>(new Set(outstanding.filter((x) => x.collected !== null).map((x) => x.shipment_id)));
  const [f, setF] = useState({ reference: '', settledAt: today(), amountReported: '', fees: '' });
  const collected = outstanding.filter((x) => sel.has(x.shipment_id)).reduce((s, x) => s + (x.collected ?? x.expected), 0);
  const expected = collected - (Number(f.fees) || 0);
  return (
    <Dialog open size="lg" onOpenChange={(o) => !o && onClose()} title={t('Record a courier settlement')} description={t('Tick the orders the courier’s statement covers and enter what it says it transferred. You confirm the money received in the next step.')}
      footer={<><span className="me-auto text-sm">{t('Expected after fees')}: <span className="num font-semibold">{money(expected)}</span>{f.amountReported && Math.abs(Number(f.amountReported) - expected) > 0.5 && <span className="ms-2 text-critical-text">({t('statement differs by')} {money(Number(f.amountReported) - expected)})</span>}</span>
        <Button variant="ghost" onClick={() => onClose()}>{t('Cancel')}</Button><Button variant="primary" disabled={!sel.size || f.amountReported === ''} onClick={async () => {
          try { const r = await api('/cod/settlements', { body: { providerId, reference: f.reference || null, settledAt: f.settledAt, amountReported: Number(f.amountReported), fees: Number(f.fees) || 0, shipmentIds: [...sel] } }); notify(r.differenceReported ? `${t('Recorded — statement differs by')} ${money(r.differenceReported)}` : t('Settlement recorded')); onClose(true); } catch (e) { notify((e as Error).message, 'error'); }
        }}>{t('Save')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-4">
        <Field label={t('Statement reference')}><Input value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} /></Field>
        <Field label={t('Date')}><Input type="date" value={f.settledAt} onChange={(e) => setF({ ...f, settledAt: e.target.value })} /></Field>
        <Field label={t('Courier fees deducted')}><Input inputMode="decimal" value={f.fees} onChange={(e) => setF({ ...f, fees: e.target.value })} /></Field>
        <Field label={t('Amount announced')} required><Input inputMode="decimal" value={f.amountReported} onChange={(e) => setF({ ...f, amountReported: e.target.value })} /></Field>
      </div>
      <div className="mt-4 max-h-72 overflow-auto rounded-md border border-border">
        <div className="flex items-center gap-3 border-b border-border px-3 py-2 text-sm"><Checkbox label={t('All')} checked={sel.size === outstanding.length} onChange={(e) => setSel(new Set(e.currentTarget.checked ? outstanding.map((x) => x.shipment_id) : []))} /></div>
        {outstanding.map((x) => <div key={x.shipment_id} className="flex flex-wrap items-center gap-3 border-b border-border px-3 py-2 text-sm last:border-0">
          <Checkbox label={`${x.external_ref} · ${x.customer ?? ''}`} checked={sel.has(x.shipment_id)} onChange={(e) => { const n = new Set(sel); if (e.currentTarget.checked) n.add(x.shipment_id); else n.delete(x.shipment_id); setSel(n); }} />
          <span className="num ms-auto">{money(x.collected ?? x.expected)}</span><span className="num text-xs text-muted-foreground">{fmt(x.delivered_at)}</span></div>)}
      </div>
    </Dialog>
  );
  function fmt(d: string) { return String(d).slice(0, 10); }
}

function ConfirmDialog({ s, onClose }: { s: any; onClose: (d?: boolean) => void }) {
  const t = useT();
  const money = useMoney();
  const { notify } = useSession();
  const [amount, setAmount] = useState(String(s.amount_reported));
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={t('Confirm the money received')} description={`${s.provider} · ${s.reference ?? ''} · ${t('announced')} ${money(s.amount_reported)}`}
      footer={<><Button variant="ghost" onClick={() => onClose()}>{t('Cancel')}</Button><Button variant="primary" onClick={async () => {
        try { const r = await api(`/cod/settlements/${s.id}/confirm`, { body: { amountReceived: Number(amount) } }); notify(r.status === 'reconciled' ? t('Reconciled — orders marked paid') : `${t('Amounts differ by')} ${money(r.difference)} — ${t('kept as a discrepancy')}`, r.status === 'reconciled' ? 'success' : 'error'); onClose(true); }
        catch (e) { notify((e as Error).message, 'error'); }
      }}>{t('Confirm')}</Button></>}>
      <Field label={t('Amount that actually arrived in your account')} hint={t('If it differs from what the orders and fees imply, the settlement stays flagged until it is sorted out with the courier.')}><Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
    </Dialog>
  );
}

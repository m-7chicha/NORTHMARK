import { useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { DataTable } from '../design-system/data-table';
import { Badge, Card, CardBody, CardHeader, Details, Skeleton } from '../design-system/primitives';
import { EmptyState, PageHeader, Section } from '../design-system/patterns';
import { RangeSwitch, Stat, useMoney, useDensity, FigureRow } from './ops/kit';

/** Finance & Profitability (e-commerce): revenue generated, money received and money still outstanding are three different things. */
export default function Profitability() {
  const t = useT();
  const density = useDensity();
  const money = useMoney();
  const { fmt } = useSession();
  const [days, setDays] = useState<'30' | '60' | '90'>('30');
  const { data: p, loading, error } = useApi<any>(`/commerce/profitability?days=${days}`, [days]);
  const cols = useMemo<ColumnDef<any>[]>(() => [
    { accessorKey: 'name', header: 'Product', size: 240, cell: ({ row: r }) => <span className="font-medium">{r.original.name}{r.original.variant ? ` — ${r.original.variant}` : ''}</span> },
    { accessorKey: 'units_delivered', header: 'Delivered units', size: 120, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{fmt.num(getValue<any>())}</span> },
    { accessorKey: 'delivered_revenue', header: 'Delivered sales', size: 140, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{money(getValue<any>())}</span> },
    { accessorKey: 'cogs', header: 'Product cost', size: 130, meta: { align: 'end' }, cell: ({ row: r }) => r.original.costKnown ? <span className="num">{money(r.original.cogs)}</span> : <Badge tone="warning" icon={false}>{t('Cost missing')}</Badge> },
    { accessorKey: 'shipping_allocated', header: 'Delivery (share)', size: 140, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{money(getValue<any>())}</span> },
    { accessorKey: 'contribution', header: 'Contribution', size: 130, meta: { align: 'end' }, cell: ({ getValue }) => <span className={`num font-medium ${getValue<any>() < 0 ? 'text-critical-text' : ''}`}>{money(getValue<any>())}</span> },
    { accessorKey: 'contributionPct', header: 'Margin', size: 100, cell: ({ getValue }) => { const v = getValue<any>(); return v === null ? '—' : <Badge tone={v < 10 ? 'critical' : v < 25 ? 'warning' : 'success'} icon={false}>{v}%</Badge>; } },
    { accessorKey: 'returnRatePct', header: 'Return rate', size: 110, cell: ({ getValue }) => <span className="num">{getValue<any>() === null ? '—' : `${getValue<any>()}%`}</span> },
    { accessorKey: 'complaints', header: 'Complaints', size: 100 },
  ], [t, fmt, money]);
  return (
    <div>
      <PageHeader title={t('Profitability')} description={t('What was ordered, what was delivered, what was actually collected — and what is left after product, delivery, refunds and advertising. Every assumption is listed below.')}
        actions={<RangeSwitch label="Period" value={days} onChange={setDays} options={[['30', '30 days'], ['60', '60 days'], ['90', '90 days']]} />} />
      {loading && !p ? <Skeleton className="h-72" /> : error ? <EmptyState title={t('This view could not be loaded')} description={error.message} /> : p && <>
        <FigureRow>{p.waterfall.map((w: any, i: number) => <Stat key={w.key} label={t(w.label)} value={money(w.amount)} tone={i === 3 && w.amount > 0 ? 'warning' : undefined} />)}</FigureRow>
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card><CardHeader title={t('From delivered sales to contribution')} description={`${p.period.from} → ${p.period.to}`} /><CardBody>
            <Details items={[[t('Delivered sales'), money(p.funnel.delivered_value)], [`− ${t('Product costs')}`, money(p.costs.productCosts)], [`− ${t('Delivery costs')}`, `${money(p.costs.shipping)} (${t('of which on failed deliveries')} ${money(p.costs.shippingOnFailed)})`],
              [`− ${t('Refunds')}`, money(p.costs.refunds)], [`− ${t('Advertising')}`, money(p.costs.advertising)],
              [<strong key="c">{t('Contribution')}</strong>, <strong key="v" className={p.contribution.amount < 0 ? 'text-critical-text' : ''}>{money(p.contribution.amount)} ({p.contribution.marginPct ?? '—'}%)</strong>],
              [`− ${t('Operating expenses')}`, money(p.costs.operating)], [t('Net estimate'), <span key="n" className={`num font-semibold ${p.netEstimate.amount < 0 ? 'text-critical-text' : 'text-success-text'}`}>{money(p.netEstimate.amount)} <Badge tone="warning" icon={false}>{t('Estimate')}</Badge></span>]]} />
          </CardBody></Card>
          <Card><CardHeader title={t('Orders')} /><CardBody className="grid grid-cols-2 gap-3">
            <Stat label={t('Placed')} value={p.funnel.placed} hint={money(p.funnel.placed_value)} /><Stat label={t('Delivered')} value={p.funnel.delivered} hint={`${p.funnel.deliveryRatePct ?? '—'}% ${t('of completed shipments')}`} />
            <Stat label={t('Cancelled')} value={p.funnel.cancelled} hint={`${p.funnel.cancellationRatePct ?? '—'}%`} /><Stat label={t('Returned / failed')} value={p.funnel.returned} hint={`${p.funnel.returnRatePct ?? '—'}%`} />
          </CardBody></Card>
        </div>
        <Section title={t('Profit by product')} description={t('Delivered sales minus product cost and each product’s share of delivery costs. Advertising is measured per campaign in Marketing.')}>
          <DataTable stateKey="pp" defaultHidden={density !== 'full' ? ['shipping_allocated', 'complaints'] : []} columns={cols} data={p.products.filter((x: any) => x.units_delivered > 0 || x.lines_shipped > 0)} exportName="product-profitability" empty={<EmptyState compact title={t('No delivered products in this period')} description="" />} />
        </Section>
        <Section title={t('By channel')}><Details items={p.channels.map((c: any) => [t(String(c.channel).replace('sandbox_', '')), `${c.orders} ${t('orders')} · ${c.delivered} ${t('delivered')} · ${money(c.delivered_value)}`])} /></Section>
        <Section title={t('Assumptions and limits')}><ul className="grid list-disc gap-1 ps-5 text-sm text-muted-foreground">{p.assumptions.map((a: string) => <li key={a}>{t(a)}</li>)}</ul></Section>
      </>}
    </div>
  );
}

import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import { Banknote, Clock, MessagesSquare, Plus, ShieldAlert, TriangleAlert } from 'lucide-react';
import { useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { Badge, buttonVariants, Card, CardBody, CardHeader, Details, Skeleton } from '../design-system/primitives';
import { EmptyState, KpiCard, PageHeader, SignalStrip } from '../design-system/patterns';
import { AttentionList, RangeSwitch, Stat, useDensity, useMoney } from './ops/kit';

const TrendChart = lazy(() => import('../design-system/charts').then((m) => ({ default: m.TrendChart })));
const chg = (a: number | null | undefined, b: number | null | undefined) => (a === null || a === undefined || !b ? null : Math.round(((a - b) / b) * 1000) / 10);

/** E-commerce Overview: orders placed, delivered and paid are different numbers — shown side by side. */
export default function CommerceOverview() {
  const t = useT();
  const density = useDensity();
  const money = useMoney();
  const { me, can, fmt } = useSession();
  const company = me.tenants.find((x) => x.id === me.activeTenantId)?.name ?? t('Overview');
  const [days, setDays] = useState<'7' | '30' | '90'>('30');
  const { data: d, loading, error } = useApi<any>(`/commerce/overview?days=${days}`, [days]);
  const f = d?.funnel, pf = d?.previousFunnel;
  return (
    <div>
      <PageHeader title={company} description={t('Orders, delivery, cash and marketing in one view. Placed orders, delivered sales, collected cash and profit are kept apart because they are not the same money.')}
        actions={<><RangeSwitch label="Period" value={days} onChange={setDays} options={[['7', '7 days'], ['30', '30 days'], ['90', '90 days']]} />{can('orders:write') && <Link to="/orders?new=1" className={`${buttonVariants({ variant: 'primary' })} no-underline`}><Plus />{t('New order')}</Link>}</>} />
      {loading && !d ? <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32" />)}</div> : error ? <EmptyState title={t('The overview could not be loaded')} description={error.message} /> : d && <>
        <SignalStrip className="mb-4" items={[
          { tone: 'critical', label: t('High risks'), count: (d.alerts ?? []).filter((a: any) => a.severity === 'high' || a.severity === 'critical').length, to: '/risks', icon: <ShieldAlert /> },
          { tone: 'warning', label: t('To check'), count: (d.alerts ?? []).filter((a: any) => a.severity === 'moderate').length, to: '/risks', icon: <TriangleAlert /> },
          { tone: 'warning', label: t('Orders waiting > 48h'), count: f?.unconfirmed_over_48h ?? 0, to: '/orders?status=new', icon: <Clock /> },
          { tone: 'critical', label: t('COD overdue'), count: d.cod?.overdue_amount ? 1 : 0, value: money(d.cod?.overdue_amount ?? 0), to: '/delivery?tab=cod', icon: <Banknote /> },
        ]} />
        {f && <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard label={t('Orders placed')} value={fmt.num(f.placed)} change={chg(f.placed, pf?.placed)} source={`${money(f.placed_value)} · ${t('average')} ${money(f.avgOrderValue)}`} />
          <KpiCard label={t('Delivered sales')} value={money(f.delivered_value)} change={chg(f.delivered_value, pf?.delivered_value)} source={`${f.delivered} ${t('orders delivered')} · ${f.in_progress} ${t('on the way')}`} />
          {d.money && <KpiCard label={t('Contribution after costs')} kind="estimate" value={money(d.money.contribution.amount)} source={`${d.money.contribution.marginPct ?? '—'}% ${t('of delivered sales, after product, delivery, refunds and ads')}`} />}
          <KpiCard label={t('Cancelled + returned')} value={`${f.cancelled + f.returned}`} direction="down" change={chg(f.cancelled + f.returned, (pf?.cancelled ?? 0) + (pf?.returned ?? 0))} source={`${t('Cancellation')} ${f.cancellationRatePct ?? '—'}% · ${t('return')} ${f.returnRatePct ?? '—'}%`} />
        </div>}
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          {d.money && <Card><CardHeader title={t('From order to cash')} description={t('Same period, four different amounts.')} actions={<Link to="/profitability" className="text-sm font-medium">{t('Finance & Profitability')}</Link>} />
            <CardBody className="grid gap-3">{d.money.waterfall.map((w: any, i: number) => (
              <div key={w.key} className="grid grid-cols-[minmax(0,180px)_1fr_120px] items-center gap-3 text-sm"><span>{t(w.label)}</span>
                <span className={`h-3 rounded-full ${['bg-chart-2', 'bg-chart-1', 'bg-success', 'bg-warning'][i]}`} style={{ width: `${Math.max(2, (w.amount / Math.max(1, d.money.waterfall[0].amount)) * 100)}%` }} /><span className="num text-end font-medium">{money(w.amount)}</span></div>))}
              <Details className="mt-2" items={[[t('Product costs'), money(d.money.costs.productCosts)], [t('Delivery costs'), money(d.money.costs.shipping)], [t('Advertising'), money(d.money.costs.advertising)], [t('Refunds'), money(d.money.costs.refunds)]]} />
              {d.money.costCoveragePct !== null && d.money.costCoveragePct < 95 && <p className="text-xs text-warning-text">{t('Product cost is known for')} {d.money.costCoveragePct}% {t('of delivered revenue.')}</p>}
            </CardBody></Card>}
          <Card><CardHeader title={t('Needs attention')} actions={can('risk:read') && <Link to="/risks" className="text-sm font-medium">{t('Risk Center')}</Link>} /><CardBody><AttentionList items={density === 'full' ? d.alerts : d.alerts.slice(0, 4)} /></CardBody></Card>
        </div>
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {d.delivery && <Card><CardHeader title={t('Delivery')} actions={<Link to="/delivery" className="text-sm font-medium">{t('Details')}</Link>} /><CardBody className="grid gap-3">
            <Stat label={t('Failed or returned')} value={d.delivery.overall?.failure_rate_pct === null || d.delivery.overall?.failure_rate_pct === undefined ? '—' : `${d.delivery.overall.failure_rate_pct}%`} hint={`${d.delivery.overall?.shipments ?? 0} ${t('shipments')}`} />
            <ul className="grid gap-1.5 text-sm">{d.delivery.byProvider.map((p: any) => <li key={p.provider_id} className="flex justify-between gap-2"><span>{p.provider}</span><span className="num text-muted-foreground">{p.failure_rate_pct ?? '—'}% {t('failed')} · {p.avg_days ?? '—'} {t('days')}</span></li>)}</ul>
          </CardBody></Card>}
          {d.cod && <Card><CardHeader title={t('Cash on delivery')} actions={<Link to="/delivery?tab=cod" className="text-sm font-medium">{t('Reconcile')}</Link>} /><CardBody className="grid gap-3">
            <Stat label={t('Delivered, not yet settled')} value={money(d.cod.not_settled)} tone={d.cod.overdue_amount ? 'warning' : undefined} hint={d.cod.overdue_amount ? `${money(d.cod.overdue_amount)} ${t('past the courier’s settlement delay')}` : t('Within the usual settlement delay')} />
            <Details items={[[t('Expected from couriers'), money(d.cod.expected)], [t('Settled and received'), money(d.cod.settled_and_received)]]} />
          </CardBody></Card>}
          {d.ads && <Card><CardHeader title={t('Advertising')} actions={<Link to="/marketing" className="text-sm font-medium">{t('Marketing')}</Link>} /><CardBody className="grid gap-3">
            <Stat label={t('Ad spend')} value={money(d.ads.spend)} hint={`${fmt.num(d.ads.clicks)} ${t('clicks')}`} />
            {d.sources.length > 0 && <ul className="grid gap-1.5 text-sm">{d.sources.map((s: any) => <li key={s.source} className="flex justify-between gap-2"><span>{t(s.source === 'none' ? 'Direct / organic' : s.source === 'meta' ? 'Meta ads' : s.source === 'tiktok' ? 'TikTok ads' : s.source)}</span><span className="num text-muted-foreground">{s.share_pct}% {t('of orders')}</span></li>)}</ul>}
          </CardBody></Card>}
        </div>
        {d.daily?.length > 0 && <Card className="mt-6"><CardHeader title={t('Orders per day')} actions={can('ai:run') && <Link to="/assistant" className={`${buttonVariants({ variant: 'subtle', size: 'sm' })} no-underline`}><MessagesSquare />{t('Ask the assistant')}</Link>} />
          <CardBody><Suspense fallback={<Skeleton className="h-60" />}><TrendChart data={d.daily.map((x: any) => ({ day: String(x.day).slice(5, 10), orders: x.orders }))} x="day" y="orders" name={t('Orders')} /></Suspense></CardBody></Card>}
        {f?.unconfirmed_over_48h > 0 && <p className="mt-4 text-sm"><Badge tone="warning">{f.unconfirmed_over_48h}</Badge> {t('orders have waited more than 48 hours for confirmation.')} <Link to="/orders?status=new">{t('Open')}</Link></p>}
      </>}
    </div>
  );
}

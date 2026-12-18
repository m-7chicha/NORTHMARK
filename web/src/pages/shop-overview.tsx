import { lazy, Suspense, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MessagesSquare, PackagePlus, Plus, Receipt, Wallet } from 'lucide-react';
import { useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { buttonVariants, Card, CardBody, CardHeader, Disclosure, Menu, Skeleton, type MenuItem } from '../design-system/primitives';
import { EmptyState, KpiCard, PageHeader, SignalStrip } from '../design-system/patterns';
import { AttentionList, Flags, RangeSwitch, useMoney } from './ops/kit';

const TrendChart = lazy(() => import('../design-system/charts').then((m) => ({ default: m.TrendChart })));

/** Shop Overview: what was sold, what it cost, what needs attention — in plain words. */
export default function ShopOverview() {
  const t = useT();
  const money = useMoney();
  const { me, can, fmt } = useSession();
  const [range, setRange] = useState<'today' | 'week' | 'month'>('week');
  const { data: d, loading, error } = useApi<any>(`/shop/overview?range=${range}`, [range]);
  const company = me.tenants.find((x) => x.id === me.activeTenantId)?.name ?? t('Overview');
  const nav = useNavigate();
  const label = { today: 'today', week: 'the last 7 days', month: 'the last 30 days' }[range];
  const more = [
    can('sales:write') && { label: t('Record a sale with products'), icon: <Receipt />, onSelect: () => nav('/sales?new=sale') },
    can('expenses:write') && { label: t('Record an expense'), icon: <Wallet />, onSelect: () => nav('/expenses?new=1') },
    can('suppliers:write') && { label: t('Record a purchase'), icon: <PackagePlus />, onSelect: () => nav('/suppliers?tab=purchases&new=1') },
  ].filter(Boolean) as MenuItem[];
  return (
    <div>
      <PageHeader title={company} description={t('Your shop at a glance. Everything here comes from what you recorded: sales, purchases, expenses and stock.')}
        actions={<>
          <RangeSwitch label="Period" value={range} onChange={setRange} options={[['today', 'Today'], ['week', 'Week'], ['month', 'Month']]} />
          {more.length > 0 && <Menu asButton label={t('Record')} items={more} trigger={<><Plus />{t('Record')}</>} />}
          {can('sales:write') && <Link to="/sales?new=quick" className={`${buttonVariants({ variant: 'primary' })} no-underline`}><Receipt />{t('Record today’s sales')}</Link>}
        </>} />
      {loading && !d ? <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32" />)}</div> : error ? <EmptyState title={t('The overview could not be loaded')} description={error.message} /> : d && (
        <>
          <SignalStrip className="mb-4" items={[
            { tone: 'critical', label: t('High risks'), count: (d.attention ?? []).filter((a: any) => a.severity === 'high' || a.severity === 'critical').length, to: '/risks' },
            { tone: 'warning', label: t('To check'), count: (d.attention ?? []).filter((a: any) => a.severity === 'moderate').length, to: '/risks' },
            { tone: 'warning', label: t('Running low'), count: d.lowStock?.length ?? 0, to: '/stock?flag=low' },
            { tone: 'warning', label: t('Not selling'), count: d.slowMoving?.length ?? 0, to: '/stock' },
          ]} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {d.sales && <KpiCard label={t('Recorded sales')} value={money(d.sales.total)} change={d.sales.changePct} period={t(label)} source={`${fmt.num(d.sales.count)} ${t('sales recorded')}`} />}
            {d.grossMargin && <KpiCard label={t('Estimated gross margin')} kind="estimate" value={d.grossMargin.pct === null ? '—' : `${d.grossMargin.pct}%`} source={`${t('Based on')} ${d.grossMargin.coveragePct}% ${t('of sales, where the purchase cost is known')}`} />}
            {d.expenses && <KpiCard label={t('Expenses')} value={money(d.expenses.total)} direction="down" period={t(label)} source={`${d.expenses.n} ${t('expenses recorded')}`} />}
            {d.purchases && <KpiCard label={t('Purchases from suppliers')} value={money(d.purchases.total)} period={t(label)} source={`${d.purchases.n} ${t('purchases')}`} />}
          </div>
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <Card><CardHeader title={t('Do this first')} actions={can('risk:read') && <Link to="/risks" className="text-[0.8125rem] font-medium">{t('Risk Center')}</Link>} />
              <CardBody><AttentionList items={d.attention.slice(0, 4)} /></CardBody></Card>
            <Card><CardHeader title={t('Order soon')} actions={<Link to="/stock?flag=low" className="text-[0.8125rem] font-medium">{t('All')}</Link>} /><CardBody className="pt-3">
              {d.lowStock.length ? <ul className="grid gap-0.5">{d.lowStock.map((p: any) => (
                <li key={p.id}><Link to={`/stock/${p.id}`} className="flex min-h-10 items-center justify-between gap-3 rounded-md px-2 text-sm no-underline hover:bg-surface-secondary"><span className="flex min-w-0 items-center gap-2 truncate font-medium text-foreground"><span className={`size-2 shrink-0 rounded-full ${p.daysCover !== null && p.daysCover <= 3 ? 'bg-critical' : 'bg-warning'}`} aria-hidden />{p.name}</span>
                  <span className="num shrink-0 text-[0.8125rem] text-muted-foreground">{fmt.num(p.qty)} {t('left')}{p.daysCover !== null ? ` · ~${Math.round(p.daysCover)} ${t('days')}` : ''}</span></Link></li>))}</ul>
                : <p className="text-sm text-muted-foreground">{t('Nothing is running low.')}</p>}
            </CardBody></Card>
          </div>
          {d.trend?.length > 0 && <Card className="mt-6"><CardHeader title={t('Sales over the last 30 days')} actions={can('ai:run') && <Link to="/assistant" className={`${buttonVariants({ variant: 'ghost', size: 'sm' })} no-underline`}><MessagesSquare />{t('Ask why')}</Link>} /><CardBody><Suspense fallback={<Skeleton className="h-60" />}><TrendChart data={d.trend.map((x: any) => ({ day: String(x.day).slice(5, 10), total: x.total }))} x="day" y="total" name={t('Recorded sales')} unit={undefined} /></Suspense></CardBody></Card>}
          <div className="mt-6"><Disclosure title={t('Best sellers, idle stock and what changed')}>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div><p className="mb-2 text-[0.8125rem] font-semibold text-heading">{t('Best sellers')} <span className="font-normal text-muted-foreground">· {t(label)}</span></p>
                {d.bestSellers.length ? <ol className="grid gap-1.5">{d.bestSellers.map((p: any, i: number) => (
                  <li key={p.id ?? p.name} className="flex items-center justify-between gap-2 text-sm"><span className="min-w-0 truncate"><span className="num me-2 text-muted-foreground">{i + 1}.</span>{p.name}</span><span className="num shrink-0 text-muted-foreground">{fmt.num(p.units)} {t('sold')}</span></li>))}</ol>
                  : <p className="text-sm text-muted-foreground">{t('Record sales with products to see your best sellers.')}</p>}</div>
              <div><p className="mb-2 text-[0.8125rem] font-semibold text-heading">{t('Not selling')}</p>
                {d.slowMoving.length ? <ul className="grid gap-1.5">{d.slowMoving.map((p: any) => (
                  <li key={p.id}><Link to={`/stock/${p.id}`} className="grid gap-0.5 text-sm no-underline"><span className="flex justify-between gap-2"><span className="truncate text-foreground">{p.name}</span><span className="num shrink-0">{money(p.stockValue)}</span></span><span className="text-xs text-muted-foreground">{p.idleDays} {t('days without a sale')}</span></Link></li>))}</ul>
                  : <p className="text-sm text-muted-foreground">{t('Everything in stock has sold recently.')}</p>}</div>
              <div><p className="mb-2 text-[0.8125rem] font-semibold text-heading">{t('What changed')}</p>
                <div className="grid gap-2 text-sm">{d.explain.length ? d.explain.map((x: string) => <p key={x}>{x}</p>) : <p className="text-muted-foreground">{t('Not enough recorded sales to compare yet.')}</p>}</div>
                {d.lowStock.some((p: any) => p.flags.includes('weak_margin')) && <p className="mt-3 text-sm"><Flags flags={['weak_margin']} /></p>}</div>
            </div>
          </Disclosure></div>
        </>
      )}
    </div>
  );
}

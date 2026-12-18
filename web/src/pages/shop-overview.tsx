import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessagesSquare, PackagePlus, Receipt, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { buttonVariants, Card, CardBody, CardHeader, Disclosure, Skeleton } from '../design-system/primitives';
import { EmptyState, KpiCard, PageHeader, SignalStrip } from '../design-system/patterns';
import { AttentionList, Flags, RangeSwitch, useDensity, useMoney } from './ops/kit';

const TrendChart = lazy(() => import('../design-system/charts').then((m) => ({ default: m.TrendChart })));

/** Shop Overview: what was sold, what it cost, what needs attention — in plain words. */
export default function ShopOverview() {
  const t = useT();
  const money = useMoney();
  const { me, can, fmt } = useSession();
  const [range, setRange] = useState<'today' | 'week' | 'month'>('week');
  const { data: d, loading, error } = useApi<any>(`/shop/overview?range=${range}`, [range]);
  const company = me.tenants.find((x) => x.id === me.activeTenantId)?.name ?? t('Overview');
  const simple = useDensity() === 'simple';
  const label = { today: 'today', week: 'the last 7 days', month: 'the last 30 days' }[range];
  return (
    <div>
      <PageHeader title={company} description={simple ? t('How your shop is doing, and what to do next.') : t('Your shop at a glance. Everything here comes from what you recorded: sales, purchases, expenses and stock.')}
        actions={<RangeSwitch label="Period" value={range} onChange={setRange} options={[['today', 'Today'], ['week', 'Week'], ['month', 'Month']]} />} />
      <div className={simple ? 'mb-6 flex flex-wrap items-center gap-2' : 'mb-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4'}>
        {can('sales:write') && <Link to="/sales?new=quick" className={`${buttonVariants({ variant: 'primary', size: 'lg' })} no-underline`}><Receipt />{t('Record today’s sales')}</Link>}
        {can('sales:write') && <Link to="/sales?new=sale" className={`${buttonVariants({ variant: 'secondary', size: simple ? 'md' : 'lg' })} no-underline`}><Receipt />{t('Record a sale with products')}</Link>}
        {can('expenses:write') && <Link to="/expenses?new=1" className={`${buttonVariants({ variant: 'secondary', size: simple ? 'md' : 'lg' })} no-underline`}><Wallet />{t('Record an expense')}</Link>}
        {can('suppliers:write') && <Link to="/suppliers?tab=purchases&new=1" className={`${buttonVariants({ variant: 'secondary', size: simple ? 'md' : 'lg' })} no-underline`}><PackagePlus />{t('Record a purchase')}</Link>}
      </div>
      {loading && !d ? <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32" />)}</div> : error ? <EmptyState title={t('The overview could not be loaded')} description={error.message} /> : d && (
        <>
          <SignalStrip className="mb-4" items={[
            { tone: 'critical', label: t('High risks'), count: (d.attention ?? []).filter((a: any) => a.severity === 'high' || a.severity === 'critical').length, to: '/risks' },
            { tone: 'warning', label: t('To check'), count: (d.attention ?? []).filter((a: any) => a.severity === 'moderate').length, to: '/risks' },
            { tone: 'warning', label: t('Running low'), count: d.lowStock?.length ?? 0, to: '/stock?flag=low' },
            { tone: d.sales?.changePct < 0 ? 'critical' : 'success', label: t('Sales vs before'), count: d.sales?.changePct ? 1 : 0, value: d.sales?.changePct != null ? `${d.sales.changePct > 0 ? '+' : ''}${d.sales.changePct}%` : '—' },
          ]} />
          {simple ? <>
            <Card className="mb-6"><CardBody className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
              <div>
                <p className="text-sm text-muted-foreground">{t({ today: 'Sold today', week: 'Sold in the last 7 days', month: 'Sold in the last 30 days' }[range])}</p>
                <p className="num mt-1 font-heading text-[2.5rem] font-bold leading-none tracking-[-0.02em]">{d.sales ? money(d.sales.total) : '—'}</p>
                {d.sales?.changePct != null && <p className="mt-2 text-[0.9375rem]">{d.sales.changePct >= 0 ? <span className="inline-flex items-center gap-1 font-semibold text-success-text"><TrendingUp className="size-4" aria-hidden />{d.sales.changePct}% {t('more')}</span> : <span className="inline-flex items-center gap-1 font-semibold text-critical-text"><TrendingDown className="size-4" aria-hidden />{Math.abs(d.sales.changePct)}% {t('less')}</span>} {t('than the period before')}</p>}
              </div>
              <div className="grid gap-1 text-sm sm:text-end">
                {d.expenses && d.purchases && <p><span className="text-muted-foreground">{t('Money spent')}:</span> <span className="num font-semibold">{money(d.expenses.total + d.purchases.total)}</span></p>}
                {d.expenses && d.purchases && <p className="text-xs text-muted-foreground">{t('Expenses')} {money(d.expenses.total)} · {t('Supplier purchases')} {money(d.purchases.total)}</p>}
              </div>
            </CardBody></Card>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Card><CardHeader title={t('Do this first')} description={t('The most important things in your shop right now.')} actions={can('risk:read') && d.attention.length > 3 && <Link to="/risks" className="text-sm font-medium">{t('See all')}</Link>} />
                <CardBody><AttentionList items={d.attention.slice(0, 3)} /></CardBody></Card>
              <Card><CardHeader title={t('Order soon')} description={t('These products will run out first.')} actions={<Link to="/stock?flag=low" className="text-sm font-medium">{t('All')}</Link>} /><CardBody>
                {d.lowStock.length ? <ul className="grid gap-1">{d.lowStock.map((p: any) => (
                  <li key={p.id}><Link to={`/stock/${p.id}`} className="flex min-h-11 items-center justify-between gap-3 rounded-md px-2 text-[0.9375rem] no-underline hover:bg-surface-secondary"><span className="min-w-0 truncate font-medium text-foreground">{p.name}</span>
                    <span className="num shrink-0 text-sm text-muted-foreground">{fmt.num(p.qty)} {t('left')}{p.daysCover !== null ? ` · ${t('about')} ${Math.round(p.daysCover)} ${t('days')}` : ''}</span></Link></li>))}</ul>
                  : <p className="text-sm text-muted-foreground">{t('Nothing is running low.')}</p>}
              </CardBody></Card>
            </div>
            <div className="mt-6"><Disclosure title={t('More about your shop')} description={t('Margin, expenses, purchases, sales trend, best sellers and products that are not selling.')}>
              <div className="grid gap-0">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {d.sales && <KpiCard label={t('Recorded sales')} value={money(d.sales.total)} change={d.sales.changePct} period={t(label)} source={`${fmt.num(d.sales.count)} ${t('sales recorded')}${d.sales.dailyTotals ? ` · ${d.sales.dailyTotals} ${t('daily totals')}` : ''}`} />}
            {d.grossMargin && <KpiCard label={t('Estimated gross margin')} kind="estimate" value={d.grossMargin.pct === null ? '—' : `${d.grossMargin.pct}%`} source={`${t('Based on')} ${d.grossMargin.coveragePct}% ${t('of sales, where the purchase cost is known')}`} />}
            {d.expenses && <KpiCard label={t('Expenses')} value={money(d.expenses.total)} direction="down" period={t(label)} source={`${d.expenses.n} ${t('expenses recorded')}`} />}
            {d.purchases && <KpiCard label={t('Purchases from suppliers')} value={money(d.purchases.total)} period={t(label)} source={`${d.purchases.n} ${t('purchases')}`} />}
          </div>
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <Card><CardHeader title={t('What needs your attention?')} description={t('Problems found in your records, most important first.')} actions={can('risk:read') && <Link to="/risks" className="text-sm font-medium">{t('Risk Center')}</Link>} />
              <CardBody><AttentionList items={d.attention} /></CardBody></Card>
            <Card><CardHeader title={t('What changed')} />
              <CardBody className="grid gap-3 text-sm">
                {d.explain.length ? d.explain.map((x: string) => <p key={x}>{x}</p>) : <p className="text-muted-foreground">{t('Not enough recorded sales to compare yet.')}</p>}
                {can('ai:run') && <Link to="/assistant" className={`${buttonVariants({ variant: 'subtle', size: 'sm' })} w-fit no-underline`}><MessagesSquare />{t('Ask the assistant why')}</Link>}
              </CardBody></Card>
          </div>
          {d.trend?.length > 0 && <Card className="mt-6"><CardHeader title={t('Sales over the last 30 days')} /><CardBody><Suspense fallback={<Skeleton className="h-60" />}><TrendChart data={d.trend.map((x: any) => ({ day: String(x.day).slice(5, 10), total: x.total }))} x="day" y="total" name={t('Recorded sales')} unit={undefined} /></Suspense></CardBody></Card>}
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card><CardHeader title={t('Best sellers')} description={t(label)} /><CardBody>
              {d.bestSellers.length ? <ol className="grid gap-2">{d.bestSellers.map((p: any, i: number) => (
                <li key={p.id ?? p.name} className="flex items-center justify-between gap-2 text-sm"><span className="min-w-0 truncate"><span className="num me-2 text-muted-foreground">{i + 1}.</span>{p.name}</span><span className="num shrink-0 text-muted-foreground">{fmt.num(p.units)} {t('sold')}</span></li>))}</ol>
                : <p className="text-sm text-muted-foreground">{t('Record sales with products to see your best sellers.')}</p>}
            </CardBody></Card>
            <Card><CardHeader title={t('Running low')} actions={<Link to="/stock?flag=low" className="text-sm font-medium">{t('All')}</Link>} /><CardBody>
              {d.lowStock.length ? <ul className="grid gap-2">{d.lowStock.map((p: any) => (
                <li key={p.id}><Link to={`/stock/${p.id}`} className="flex items-center justify-between gap-2 text-sm no-underline"><span className="min-w-0 truncate text-foreground">{p.name}</span><span className="num shrink-0 text-muted-foreground">{fmt.num(p.qty)} {t('left')}{p.daysCover !== null ? ` · ~${p.daysCover} ${t('days')}` : ''}</span></Link></li>))}</ul>
                : <p className="text-sm text-muted-foreground">{t('No product is below its minimum.')}</p>}
            </CardBody></Card>
            <Card><CardHeader title={t('Not selling')} description={t('Money tied up in stock')} /><CardBody>
              {d.slowMoving.length ? <ul className="grid gap-2">{d.slowMoving.map((p: any) => (
                <li key={p.id}><Link to={`/stock/${p.id}`} className="grid gap-0.5 text-sm no-underline"><span className="flex justify-between gap-2"><span className="truncate text-foreground">{p.name}</span><span className="num shrink-0">{money(p.stockValue)}</span></span><span className="text-xs text-muted-foreground">{p.idleDays} {t('days without a sale')}</span></Link></li>))}</ul>
                : <p className="text-sm text-muted-foreground">{t('Everything in stock has sold recently.')}</p>}
            </CardBody></Card>
          </div>
          {d.lowStock.some((p: any) => p.flags.includes('weak_margin')) && <p className="mt-4 text-sm text-muted-foreground"><Flags flags={['weak_margin']} /> {t('Some fast sellers also earn a weak margin — see Products & Stock.')}</p>}
              </div>
            </Disclosure></div>
          </> : <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {d.sales && <KpiCard label={t('Recorded sales')} value={money(d.sales.total)} change={d.sales.changePct} period={t(label)} source={`${fmt.num(d.sales.count)} ${t('sales recorded')}${d.sales.dailyTotals ? ` · ${d.sales.dailyTotals} ${t('daily totals')}` : ''}`} />}
            {d.grossMargin && <KpiCard label={t('Estimated gross margin')} kind="estimate" value={d.grossMargin.pct === null ? '—' : `${d.grossMargin.pct}%`} source={`${t('Based on')} ${d.grossMargin.coveragePct}% ${t('of sales, where the purchase cost is known')}`} />}
            {d.expenses && <KpiCard label={t('Expenses')} value={money(d.expenses.total)} direction="down" period={t(label)} source={`${d.expenses.n} ${t('expenses recorded')}`} />}
            {d.purchases && <KpiCard label={t('Purchases from suppliers')} value={money(d.purchases.total)} period={t(label)} source={`${d.purchases.n} ${t('purchases')}`} />}
          </div>
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <Card><CardHeader title={t('What needs your attention?')} description={t('Problems found in your records, most important first.')} actions={can('risk:read') && <Link to="/risks" className="text-sm font-medium">{t('Risk Center')}</Link>} />
              <CardBody><AttentionList items={d.attention} /></CardBody></Card>
            <Card><CardHeader title={t('What changed')} />
              <CardBody className="grid gap-3 text-sm">
                {d.explain.length ? d.explain.map((x: string) => <p key={x}>{x}</p>) : <p className="text-muted-foreground">{t('Not enough recorded sales to compare yet.')}</p>}
                {can('ai:run') && <Link to="/assistant" className={`${buttonVariants({ variant: 'subtle', size: 'sm' })} w-fit no-underline`}><MessagesSquare />{t('Ask the assistant why')}</Link>}
              </CardBody></Card>
          </div>
          {d.trend?.length > 0 && <Card className="mt-6"><CardHeader title={t('Sales over the last 30 days')} /><CardBody><Suspense fallback={<Skeleton className="h-60" />}><TrendChart data={d.trend.map((x: any) => ({ day: String(x.day).slice(5, 10), total: x.total }))} x="day" y="total" name={t('Recorded sales')} unit={undefined} /></Suspense></CardBody></Card>}
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card><CardHeader title={t('Best sellers')} description={t(label)} /><CardBody>
              {d.bestSellers.length ? <ol className="grid gap-2">{d.bestSellers.map((p: any, i: number) => (
                <li key={p.id ?? p.name} className="flex items-center justify-between gap-2 text-sm"><span className="min-w-0 truncate"><span className="num me-2 text-muted-foreground">{i + 1}.</span>{p.name}</span><span className="num shrink-0 text-muted-foreground">{fmt.num(p.units)} {t('sold')}</span></li>))}</ol>
                : <p className="text-sm text-muted-foreground">{t('Record sales with products to see your best sellers.')}</p>}
            </CardBody></Card>
            <Card><CardHeader title={t('Running low')} actions={<Link to="/stock?flag=low" className="text-sm font-medium">{t('All')}</Link>} /><CardBody>
              {d.lowStock.length ? <ul className="grid gap-2">{d.lowStock.map((p: any) => (
                <li key={p.id}><Link to={`/stock/${p.id}`} className="flex items-center justify-between gap-2 text-sm no-underline"><span className="min-w-0 truncate text-foreground">{p.name}</span><span className="num shrink-0 text-muted-foreground">{fmt.num(p.qty)} {t('left')}{p.daysCover !== null ? ` · ~${p.daysCover} ${t('days')}` : ''}</span></Link></li>))}</ul>
                : <p className="text-sm text-muted-foreground">{t('No product is below its minimum.')}</p>}
            </CardBody></Card>
            <Card><CardHeader title={t('Not selling')} description={t('Money tied up in stock')} /><CardBody>
              {d.slowMoving.length ? <ul className="grid gap-2">{d.slowMoving.map((p: any) => (
                <li key={p.id}><Link to={`/stock/${p.id}`} className="grid gap-0.5 text-sm no-underline"><span className="flex justify-between gap-2"><span className="truncate text-foreground">{p.name}</span><span className="num shrink-0">{money(p.stockValue)}</span></span><span className="text-xs text-muted-foreground">{p.idleDays} {t('days without a sale')}</span></Link></li>))}</ul>
                : <p className="text-sm text-muted-foreground">{t('Everything in stock has sold recently.')}</p>}
            </CardBody></Card>
          </div>
          {d.lowStock.some((p: any) => p.flags.includes('weak_margin')) && <p className="mt-4 text-sm text-muted-foreground"><Flags flags={['weak_margin']} /> {t('Some fast sellers also earn a weak margin — see Products & Stock.')}</p>}
          </>}
        </>
      )}
    </div>
  );
}

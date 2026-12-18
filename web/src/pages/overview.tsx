import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Bell, Clock, FileSearch, ListChecks, ShieldCheck, TriangleAlert, Users } from 'lucide-react';
import { useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { ProcessingList, useUpload, type Uploaded } from '../app/upload';
import { cn } from '../design-system/cn';
import { Badge, Button, buttonVariants, Card, CardBody, CardHeader, Skeleton } from '../design-system/primitives';
import { EmptyState, FileDropZone, GrowthPath, ImpactRange, KpiCard, OpportunityCard, PageHeader, Section, StatusBadge } from '../design-system/patterns';
import { growthStage } from '../design-system/status';

const MISSING: Record<string, [string, string]> = {
  expenses: ['Add your expenses to see costs and real profit.', '/data?tab=uploads'],
  gross_margin_pct: ['Add product costs to see your margins.', '/data?tab=uploads'],
  active_customers: ['Sales with customer names unlock customer insights.', '/data?tab=uploads'],
};

export default function Overview() {
  const t = useT();
  const nav = useNavigate();
  const { me, ws, can, counters, fmt, advanced } = useSession();
  const { data, error, loading, reload } = useApi<any>('/overview');
  const ob = useApi<any>(can('profile:write') ? '/onboarding' : null);
  const { upload, busy } = useUpload();
  const [aiUse, setAiUse] = useState(true);
  const [files, setFiles] = useState<Uploaded[]>([]);
  const company = me.tenants.find((x) => x.id === me.activeTenantId)?.name;

  if (loading) return <div className="grid gap-6"><Skeleton className="h-10 w-80" /><div className="grid grid-cols-1 gap-4 lg:grid-cols-[2fr_1fr]"><Skeleton className="h-72" /><Skeleton className="h-72" /></div><Skeleton className="h-48" /></div>;
  if (error || !data) return <EmptyState title={t('The overview could not be loaded')} description={(error as Error)?.message ?? ''} action={<Button onClick={reload}>{t('Try again')}</Button>} />;

  const kpis = (data.kpis as any[]).map((k) => ({ ...k, change: k.value !== null && k.prior ? Math.round(((k.value - k.prior) / Math.abs(k.prior)) * 1000) / 10 : null }));
  const fmtK = (k: any) => (k.value === null ? '—' : k.unit === 'currency' ? fmt.num(k.value) : k.unit === 'percent' ? fmt.pct(k.value) : fmt.num(k.value));
  const better = kpis.filter((k) => k.change !== null && k.change !== 0 && (k.change > 0) === (k.direction === 'up'));
  const worse = kpis.filter((k) => k.change !== null && k.change !== 0 && (k.change > 0) !== (k.direction === 'up'));
  const missing = kpis.filter((k) => k.value === null && MISSING[k.key]);
  const top = data.opportunities[0];
  const setupOpen = can('profile:write') && ob.data && !ob.data.completedAt;
  const periodLabel = data.period ? `${fmt.date(data.period.from)} – ${fmt.date(data.period.to)}` : '';

  const needs = [
    counters.approvals > 0 && { icon: ShieldCheck, label: t('Decisions waiting for your approval'), count: counters.approvals, to: '/execution', tone: 'warning' },
    counters.review > 0 && { icon: FileSearch, label: t('Files to review before they are added'), count: counters.review, to: '/data?tab=uploads', tone: 'warning' },
    data.warnings.length > 0 && { icon: TriangleAlert, label: t('Team accountability notices'), count: data.warnings.length, to: '/work?tab=accountability', tone: 'critical' },
    data.team?.overdue > 0 && { icon: Clock, label: t('Overdue tasks'), count: data.team.overdue, to: '/work?tab=list&tasks.f.status=overdue', tone: 'warning' },
    counters.myTasks > 0 && { icon: ListChecks, label: t('Your open tasks'), count: counters.myTasks, to: '/work', tone: 'neutral' },
    counters.unread > 0 && { icon: Bell, label: t('Unread notifications'), count: counters.unread, to: '/notifications', tone: 'neutral' },
  ].filter(Boolean) as { icon: typeof Bell; label: string; count: number; to: string; tone: string }[];

  return (
    <div>
      <PageHeader
        title={company ?? t('Overview')}
        description={data.period ? <>{t('Here is how')} <span className="font-medium text-foreground">{company}</span> {t('is doing, based on your records from')} <span className="num">{periodLabel}</span>.</> : t("Here is where you will see how your business is doing, what's worth acting on, and what needs you.")}
        meta={data.period && <>
          <span className="inline-flex items-center gap-1.5"><Clock className="size-3.5" aria-hidden />{t('Latest sale recorded')} {fmt.date(data.freshness?.last_transaction)}</span>
          {data.freshness?.last_import && <span>{t('Last data added')} {fmt.dateTime(data.freshness.last_import)}</span>}
          {periodLabel && <span className="num">{periodLabel}</span>}
        </>}
        actions={setupOpen && <Link to="/welcome" className={buttonVariants({ variant: 'subtle' }) + ' no-underline'}>{t('Finish setting up')}<ArrowRight className="rtl:-scale-x-100" /></Link>}
      />

      {!data.period ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="grid gap-5">
            <EmptyState title={t('Your business intelligence is not ready yet')}
              description={t('Add your business records or connect a sales platform. We will organise the information and point out useful patterns and opportunities — with the evidence for each one.')}
              steps={[t('Drop a sales export, invoices or a product list below.'), t('Check what we found and add it to your data.'), t('Come back here: your business pulse and first opportunities appear automatically.')]}
              action={can('integrations:read') ? <Link to="/integrations" className={buttonVariants({ variant: 'secondary' }) + ' no-underline'}>{t('Connect a sales platform instead')}</Link> : undefined} />
            {can('intake:write') && <FileDropZone busy={busy} aiUse={aiUse} onAiUse={setAiUse} onFiles={async (f) => { const r = await upload(f, aiUse); setFiles((c) => [...r, ...c]); }} />}
            <ProcessingList files={files} />
          </div>
          <NeedsYou needs={needs} />
        </div>
      ) : (
        <>
          {/* Business Pulse */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,2fr)]">
            <Card className="overflow-hidden">
              <CardHeader title={t('Business pulse')} description={`${t('Compared with the previous')} ${data.period ? Math.round((Date.parse(data.period.to) - Date.parse(data.period.from)) / 86400000) + 1 : ''} ${t('days')}`} />
              <CardBody className="grid gap-6">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <PulseColumn title={t('Improving')} tone="success" empty={t('Nothing improved noticeably.')} items={better.map((k) => `${t(k.name)} ${k.change > 0 ? '+' : ''}${k.change}%`)} />
                  <PulseColumn title={t('Needs attention')} tone="warning" empty={t('Nothing is declining.')} items={worse.map((k) => `${t(k.name)} ${k.change > 0 ? '+' : ''}${k.change}%`)} />
                  <PulseColumn title={t('Missing information')} tone="neutral" empty={t('Your key data is in place.')} items={missing.map((k) => <Link key={k.key} to={MISSING[k.key][1]}>{t(MISSING[k.key][0])}</Link>)} />
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-4">
                  {kpis.filter((k) => k.value !== null).slice(0, 4).map((k) => (
                    <KpiCard key={k.key} label={t(k.name)} value={fmtK(k)} unit={k.unit === 'currency' ? data.currency : undefined} change={k.change} direction={k.direction} period={t('vs previous period')} source={advanced ? t('From your business records') : undefined} />
                  ))}
                </div>
              </CardBody>
            </Card>
            <NeedsYou needs={needs} />
          </div>

          {/* Opportunities */}
          {can('opportunities:read') && (
            <Section tone="success" count={data.opportunities.length} title={t('Worth acting on')} description={t('Opportunities found in your own records, ranked by likely value, confidence and effort.')}
              actions={<Link to="/opportunities" className={buttonVariants({ variant: 'ghost' }) + ' no-underline'}>{t('All opportunities')}<ArrowRight className="rtl:-scale-x-100" /></Link>}>
              {top ? (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                  <Card tone="success">
                    <div className="grid gap-5 p-6">
                      <div className="flex flex-wrap items-center gap-2"><Badge tone="growth" icon={false}>{t('Top opportunity')}</Badge><StatusBadge kind="opportunity" value={top.status} /></div>
                      <h3 className="text-xl font-bold leading-snug">{top.title}</h3>
                      <div className="grid grid-cols-2 gap-5 sm:grid-cols-3">
                        <div><p className="text-xs text-muted-foreground">{t('Potential gain')}</p><ImpactRange low={top.impact_low} high={top.impact_high} currency={top.impact_currency} /><p className="text-xs text-muted-foreground">{t('estimate')}</p></div>
                        <div><p className="text-xs text-muted-foreground">{t('Confidence')}</p><p className="num font-heading text-lg font-bold">{Math.round(top.confidence * 100)}%</p></div>
                        <div><p className="text-xs text-muted-foreground">{t('Status')}</p><p className="text-sm font-semibold">{t(top.status === 'new' ? 'Waiting for your review' : 'Being worked on')}</p></div>
                      </div>
                      <GrowthPath stage={growthStage(top)} compact />
                      <div className="flex flex-wrap gap-2"><Button variant="primary" onClick={() => nav(`/opportunities/${top.id}`)}>{t('See why it matters')}<ArrowRight className="rtl:-scale-x-100" /></Button></div>
                    </div>
                  </Card>
                  <div className="grid content-start gap-3">
                    {data.opportunities.slice(1, 4).map((o: any) => <OpportunityCard key={o.id} o={o} to={`/opportunities/${o.id}`} />)}
                    {data.opportunities.length < 2 && <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">{t('More opportunities appear as you add sales, cost and customer data.')}</p>}
                  </div>
                </div>
              ) : <EmptyState compact title={t('No open opportunities right now')} description={t('We look for opportunities every time new data arrives. Adding costs, customers and several months of sales gives the analysis more to work with.')} />}
            </Section>
          )}

          <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-2">
            {can('strategies:read') && (
              <Card>
                <CardHeader title={t('Growth strategies in motion')} actions={<Link to="/strategies" className="text-sm">{t('All strategies')}</Link>} />
                <CardBody>
                  {data.strategies.length ? <ul className="grid gap-4">{data.strategies.map((s: any) => (
                    <li key={s.id}><Link to={`/strategies/${s.id}`} className="block rounded-lg border border-border p-4 no-underline hover:border-input">
                      <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-semibold text-foreground">{s.title}</span><StatusBadge kind="strategy" value={s.status} /></div>
                      <div className="mt-3"><GrowthPath stage={growthStage(null, s)} compact /></div>
                      <p className="num mt-2 text-xs text-muted-foreground">{s.done}/{s.total} {t('actions done')}</p>
                    </Link></li>
                  ))}</ul> : <p className="text-sm text-muted-foreground">{t('No strategy is running. Turn an opportunity into a plan to start one.')}</p>}
                </CardBody>
              </Card>
            )}
            <Card>
              <CardHeader title={t('Recent findings')} description={t('What the analysis noticed in your data.')} />
              <CardBody className="grid gap-3">
                {data.findings.length ? data.findings.slice(0, 4).map((f: any) => (
                  <div key={f.id} className="flex items-start gap-3 rounded-md border border-border p-3">
                    <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', f.severity === 'warning' || f.severity === 'critical' ? 'bg-warning' : f.severity === 'positive' ? 'bg-success' : 'bg-info')} aria-hidden />
                    <div className="min-w-0"><p className="text-sm font-medium">{f.title}</p><p className="text-xs text-muted-foreground">{t(f.module_id === 'finance' ? 'Business' : f.module_id === 'customers' ? 'Customers' : f.module_id === 'products' ? 'Products' : f.module_id === 'data' ? 'Data quality' : f.module_id === 'tasks' ? 'Team' : 'Market')} · {fmt.date(f.created_at)}</p></div>
                  </div>
                )) : <p className="text-sm text-muted-foreground">{t('Findings appear after your data is analysed.')}</p>}
                {can('finance:read') && <Link to="/intelligence" className="text-sm">{t('Open business intelligence')}</Link>}
              </CardBody>
            </Card>
          </div>

          {data.team && can('tasks:read') && (
            <Section title={t('Team activity')}>
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {[['Open tasks', data.team.open, '/work'], ['Overdue', data.team.overdue, '/work'], ['Blocked', data.team.blocked, '/work'], ['Done in the last 7 days', data.team.completed_7d, '/work']].map(([l, v, to]) => (
                  <Link key={l as string} to={to as string} className="rounded-lg border border-border bg-surface p-4 no-underline shadow-sm hover:border-input">
                    <p className="text-sm text-muted-foreground">{t(l as string)}</p><p className={cn('num mt-2 font-heading text-2xl font-bold', l === 'Overdue' && Number(v) > 0 ? 'text-warning-text' : 'text-foreground')}>{v as number}</p>
                  </Link>
                ))}
              </div>
            </Section>
          )}
          {advanced && <p className="mt-10 text-xs text-muted-foreground">{t('Edition')}: {ws.edition.name} · {t('Period')}: {data.period.from} → {data.period.to}</p>}
        </>
      )}
    </div>
  );
}

function PulseColumn({ title, tone, items, empty }: { title: string; tone: 'success' | 'warning' | 'neutral'; items: React.ReactNode[]; empty: string }) {
  return (
    <div className={cn('rounded-md border-s-[3px] bg-surface-secondary/60 p-3.5', tone === 'success' ? 'border-s-success' : tone === 'warning' ? 'border-s-warning' : 'border-s-border-strong')}>
      <p className="text-sm font-semibold text-heading">{title}</p>
      {items.length ? <ul className="mt-2 grid gap-1.5 text-sm">{items.map((x, i) => <li key={i}>{x}</li>)}</ul> : <p className="mt-2 text-sm text-muted-foreground">{empty}</p>}
    </div>
  );
}

function NeedsYou({ needs }: { needs: { icon: typeof Bell; label: string; count: number; to: string; tone: string }[] }) {
  const t = useT();
  return (
    <Card className="h-fit">
      <CardHeader title={t('Needs you')} description={needs.length ? t('Things waiting for a decision or action.') : undefined} icon={<Users />} />
      <CardBody className="pt-4">
        {needs.length ? <ul className="grid gap-1">{needs.map((n) => (
          <li key={n.label}><Link to={n.to} className="flex min-h-12 items-center gap-3 rounded-md px-2 text-sm text-foreground no-underline hover:bg-surface-secondary">
            <n.icon className={cn('size-4 shrink-0', n.tone === 'critical' ? 'text-critical' : n.tone === 'warning' ? 'text-warning' : 'text-muted-foreground')} aria-hidden />
            <span className="flex-1">{n.label}</span><span className={cn('num min-w-6 rounded-full px-2 text-center text-xs font-bold leading-5', n.tone === 'critical' ? 'bg-critical text-white dark:text-navy' : n.tone === 'warning' ? 'bg-warning text-white dark:text-navy' : 'bg-surface-secondary text-heading')}>{n.count}</span>
          </Link></li>
        ))}</ul> : <p className="text-sm text-muted-foreground">{t('Nothing is waiting for you. Good moment to review opportunities.')}</p>}
      </CardBody>
    </Card>
  );
}


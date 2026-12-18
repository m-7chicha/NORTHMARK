import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { Badge, Button, Card, CardBody, CardHeader, Details, Dialog, Field, Input, Progress, Select, Skeleton } from '../design-system/primitives';
import { EmptyState, ImpactRange, KpiCard, PageHeader, SignalStrip, StatusBadge } from '../design-system/patterns';
import { AttentionList, Stat, useMoney } from './ops/kit';

const METRICS: [string, string][] = [['revenue', 'Revenue invoiced'], ['collected_cash', 'Cash collected'], ['gross_margin_pct', 'Planned project margin %'], ['new_customers', 'New clients won'], ['project_on_time_pct', 'Projects delivered on time %'], ['custom', 'Other (entered manually)']];

/** Growth Overview for a multi-department company: company-wide first, each block drills down to its department. */
export default function CompanyOverview() {
  const t = useT();
  const money = useMoney();
  const { me, can, fmt } = useSession();
  const { data: d, loading, error, reload } = useApi<any>('/company/overview');
  const [obj, setObj] = useState(false);
  if (loading && !d) return <div className="grid gap-4"><Skeleton className="h-10 w-72" /><Skeleton className="h-40" /><Skeleton className="h-64" /></div>;
  if (error || !d) return <EmptyState title={t('The overview could not be loaded')} description={error?.message ?? ''} />;
  const m = d.money;
  return (
    <div>
      <PageHeader title={me.tenants.find((x) => x.id === me.activeTenantId)?.name ?? t('Overview')} description={t('The whole company on one page: money, clients, projects, people, objectives and risks. Each block opens its department.')} />
      <SignalStrip className="mb-4" items={[
        { tone: 'critical', label: t('High risks'), count: (d.risks ?? []).filter((a: any) => a.severity === 'high' || a.severity === 'critical').length, to: '/risks' },
        { tone: 'critical', label: t('Projects behind'), count: d.projects?.late ?? 0, to: '/projects' },
        { tone: 'warning', label: t('Overdue invoices'), count: d.receivables?.overdueCount ?? 0, to: '/invoicing' },
        { tone: 'warning', label: t('Decisions waiting'), count: d.pendingDecisions ?? 0, to: '/execution' },
      ]} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {m && <KpiCard label={t('Invoiced (90 days)')} value={money(m.invoiced_90)} change={m.invoiced_prev_90 ? Math.round(((m.invoiced_90 - m.invoiced_prev_90) / m.invoiced_prev_90) * 1000) / 10 : null} period={t('vs previous 90 days')} />}
        {m && <KpiCard label={t('Cash collected (90 days)')} value={money(m.collected_90)} source={`${t('Expenses')} ${money(m.expenses_90)}`} />}
        {d.receivables && <KpiCard label={t('Owed by clients')} value={money(d.receivables.total)} source={`${money(d.receivables.overdueTotal)} ${t('overdue')} (${d.receivables.overdueCount})${d.receivables.paymentTrend?.recent_days_late != null ? ` · ${t('paid on average')} ${d.receivables.paymentTrend.recent_days_late} ${t('days late')}` : ''}`} />}
        {d.cash && <KpiCard label={t('Lowest cash in the next 60 days')} kind="estimate" tone={d.cash.lowest.balance < 0 ? 'critical' : undefined} value={money(d.cash.lowest.balance)} source={`${t('around')} ${fmt.date(d.cash.lowest.date)} · ${t('now')} ${money(d.cash.position.amount)}`} />}
      </div>
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {d.cash && <Card><CardHeader title={t('Cash for the next 60 days')} description={t('Estimate: recorded balance, client payments at their usual delay, known obligations.')} actions={<Link to="/invoicing?tab=cash" className="text-sm font-medium">{t('Details')}</Link>} />
          <CardBody><div className="flex h-36 items-end gap-1" role="img" aria-label={t('Weekly cash balance forecast')}>{d.cash.weeks.map((w: any) => {
            const max = Math.max(1, ...d.cash.weeks.map((x: any) => Math.abs(x.balance)));
            return <div key={w.from} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${fmt.date(w.from)}: ${money(w.balance)}`}><span className={`w-full rounded-t ${w.balance < 0 ? 'bg-critical' : 'bg-chart-1/80'}`} style={{ height: `${Math.max(3, (Math.abs(w.balance) / max) * 100)}%` }} /><span className="num text-[0.625rem] text-muted-foreground">{String(w.from).slice(5)}</span></div>;
          })}</div></CardBody></Card>}
        <Card><CardHeader title={t('Important risks')} actions={can('risk:read') && <Link to="/risks" className="text-sm font-medium">{t('Risk Center')}</Link>} /><CardBody><AttentionList items={d.risks} />{d.pendingDecisions > 0 && <p className="mt-3 text-sm"><Link to="/execution">{d.pendingDecisions} {t('decisions waiting for approval')}</Link></p>}</CardBody></Card>
      </div>
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        {d.projects && <Card><CardHeader title={t('Project delivery')} actions={<Link to="/projects" className="text-sm font-medium">{t('Projects')}</Link>} /><CardBody className="grid gap-3">
          <div className="grid grid-cols-2 gap-2"><Stat label={t('Active')} value={d.projects.active} /><Stat label={t('Behind schedule')} value={d.projects.late} tone={d.projects.late ? 'critical' : undefined} /><Stat label={t('Blocked')} value={d.projects.blocked} tone={d.projects.blocked ? 'warning' : undefined} /><Stat label={t('Margin eroding')} value={d.projects.eroding} tone={d.projects.eroding ? 'warning' : undefined} /></div>
          <ul className="grid gap-1.5 text-sm">{d.projects.list.map((p: any) => <li key={p.id}><Link to={`/projects/${p.id}`} className="flex items-center justify-between gap-2 no-underline"><span className="truncate text-foreground">{p.name}</span><StatusBadge kind="schedule" value={p.schedule} /></Link></li>)}</ul>
        </CardBody></Card>}
        {d.crm && <Card><CardHeader title={t('Clients & pipeline')} actions={<Link to="/crm" className="text-sm font-medium">{t('CRM')}</Link>} /><CardBody className="grid gap-3 text-sm">
          <Details items={d.crm.stages.filter((s: any) => !['won', 'lost'].includes(s.stage)).map((s: any) => [t(s.stage), `${s.leads} · ${money(s.value)}`])} />
          {d.crm.top2SharePct !== null && <p>{t('Top 2 clients')}: <span className="num font-semibold">{d.crm.top2SharePct}%</span> {t('of revenue')}</p>}
          {d.crm.renewals.length > 0 && <div><p className="font-medium">{t('Renewals in the next 90 days')}</p><ul className="mt-1 grid gap-1">{d.crm.renewals.map((r: any) => <li key={r.id} className="flex justify-between gap-2"><span className="truncate">{r.customer}</span><span className="num shrink-0 text-muted-foreground">{r.days_left} {t('days')}</span></li>)}</ul></div>}
        </CardBody></Card>}
        {d.opportunities && <Card><CardHeader title={t('Growth opportunities')} actions={<Link to="/opportunities" className="text-sm font-medium">{t('All')}</Link>} /><CardBody>
          {d.opportunities.length ? <ul className="grid gap-2">{d.opportunities.map((o: any) => <li key={o.id}><Link to={`/opportunities/${o.id}`} className="grid gap-0.5 rounded-md border border-border px-3 py-2 text-sm no-underline hover:border-input"><span className="text-foreground">{o.title}</span><span className="text-xs text-muted-foreground"><ImpactRange low={o.impact_low} high={o.impact_high} currency={o.impact_currency} /></span></Link></li>)}</ul> : <p className="text-sm text-muted-foreground">{t('No open opportunity.')}</p>}
        </CardBody></Card>}
      </div>
      {d.objectives && <Card className="mt-6"><CardHeader title={t('Strategic objectives')} description={t('Progress against a straight line from the starting point to the target.')} actions={can('strategies:write') && <Button size="sm" variant="secondary" onClick={() => setObj(true)}><Plus />{t('New objective')}</Button>} />
        <CardBody>{d.objectives.length ? <ul className="grid gap-4">{d.objectives.map((o: any) => (
          <li key={o.id} className="grid gap-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-medium">{o.title}</span><span className="flex items-center gap-2 text-sm"><Badge tone={o.status_calc === 'behind' ? 'critical' : o.status_calc === 'at_risk' ? 'warning' : o.status_calc === 'unknown' ? 'neutral' : 'success'} icon={false}>{t({ behind: 'Behind plan', at_risk: 'At risk', on_track: 'On track', unknown: 'No data' }[o.status_calc as string]!)}</Badge>{o.department && <span className="text-muted-foreground">{o.department}</span>}</span></div>
            <span className="text-sm">{t(o.basis)}: <span className="num font-semibold">{o.metric.endsWith('pct') ? `${o.current ?? '—'}%` : money(o.current)}</span> / {o.metric.endsWith('pct') ? `${o.target_value}%` : money(o.target_value)}</span>
            <Progress value={Math.max(0, Math.min(100, o.progressPct ?? 0))} label={o.title} tone={o.status_calc === 'behind' ? 'critical' : o.status_calc === 'at_risk' ? 'warning' : 'primary'} />
            <span className="text-xs text-muted-foreground">{o.elapsedPct}% {t('of the period elapsed')} · {t('expected now')} {o.metric.endsWith('pct') ? `${o.expectedNow}%` : money(o.expectedNow)}{o.gapVsPlanPct !== null ? ` · ${o.gapVsPlanPct > 0 ? '+' : ''}${o.gapVsPlanPct}% ${t('vs plan')}` : ''}</span>
          </li>))}</ul> : <p className="text-sm text-muted-foreground">{t('No objectives yet. Set measurable targets to track strategy against results.')}</p>}</CardBody></Card>}
      {d.departments && <Card className="mt-6"><CardHeader title={t('Departments')} actions={<Link to="/hr" className="text-sm font-medium">{t('HR & Team')}</Link>} /><CardBody>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{d.departments.map((x: any) => (
          <div key={x.id} className="rounded-md border border-border px-3.5 py-3"><p className="font-medium">{x.name}</p><p className="text-xs text-muted-foreground">{x.manager ?? t('No manager')} · {x.people} {t('people')}</p>
            <p className="mt-2 text-sm">{x.open_tasks} {t('open tasks')}{x.stuck_tasks ? <span className="text-warning-text"> · {x.stuck_tasks} {t('late or blocked')}</span> : ''} · {x.done_30d} {t('done in 30 days')}{x.active_projects ? ` · ${x.active_projects} ${t('projects')}` : ''}</p></div>))}</div>
        <p className="mt-3 text-xs text-muted-foreground">{t('Task counts show workload, not productivity.')}</p>
      </CardBody></Card>}
      {obj && <ObjectiveDialog onClose={(c) => { setObj(false); if (c) reload(); }} />}
    </div>
  );
}

function ObjectiveDialog({ onClose }: { onClose: (c?: boolean) => void }) {
  const t = useT();
  const { notify } = useSession();
  const depts = useApi<any[]>('/departments');
  const y = new Date().getFullYear();
  const [f, setF] = useState({ title: '', metric: 'revenue', targetValue: '', baselineValue: '', periodStart: `${y}-01-01`, periodEnd: `${y}-12-31`, departmentId: '' });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={t('New strategic objective')} footer={<><Button variant="ghost" onClick={() => onClose()}>{t('Cancel')}</Button><Button variant="primary" disabled={!f.title.trim() || f.targetValue === ''} onClick={async () => {
      try { await api('/objectives', { body: { ...f, targetValue: Number(f.targetValue), baselineValue: f.baselineValue === '' ? null : Number(f.baselineValue), departmentId: f.departmentId || null } }); notify(t('Objective created')); onClose(true); } catch (e) { notify((e as Error).message, 'error'); }
    }}>{t('Save')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Objective')} required className="sm:col-span-2"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <Field label={t('Measured by')}><Select value={f.metric} onChange={(e) => setF({ ...f, metric: e.target.value })}>{METRICS.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}</Select></Field>
        <Field label={t('Department')}><Select value={f.departmentId} onChange={(e) => setF({ ...f, departmentId: e.target.value })}><option value="">{t('Company')}</option>{depts.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></Field>
        <Field label={t('Starting value')}><Input inputMode="decimal" value={f.baselineValue} onChange={(e) => setF({ ...f, baselineValue: e.target.value })} /></Field>
        <Field label={t('Target')} required><Input inputMode="decimal" value={f.targetValue} onChange={(e) => setF({ ...f, targetValue: e.target.value })} /></Field>
        <Field label={t('From')}><Input type="date" value={f.periodStart} onChange={(e) => setF({ ...f, periodStart: e.target.value })} /></Field>
        <Field label={t('To')}><Input type="date" value={f.periodEnd} onChange={(e) => setF({ ...f, periodEnd: e.target.value })} /></Field>
      </div>
    </Dialog>
  );
}

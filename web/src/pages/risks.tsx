import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { ColumnDef } from '@tanstack/react-table';
import { ListPlus, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { SectionGuide } from './ops/guide';
import { useSession } from '../app/session';
import { DataTable } from '../design-system/data-table';
import { Alert, Badge, Button, Card, CardBody, CardHeader, Details, Dialog, Disclosure, Field, Input, Select, Skeleton, Switch, Tabs, Textarea } from '../design-system/primitives';
import { EmptyState, EvidenceList, PageHeader, Section, StatusBadge } from '../design-system/patterns';
import { SeverityBadge, Stat, useDensity, useMoney, severityEdge } from './ops/kit';

const TREND: Record<string, string> = { new: 'New', increasing: 'Getting worse', stable: 'Stable', decreasing: 'Improving' };
const EVENT: Record<string, string> = { detected: 'Detected', reassessed: 'Reassessed', escalated: 'Got more serious', deescalated: 'Got less serious', status_changed: 'Status changed', note: 'Note', action: 'Action taken', condition_cleared: 'No longer detected', reopened: 'Detected again', assigned: 'Owner changed' };
const CONF: Record<string, string> = { high: 'High confidence', medium: 'Medium confidence', low: 'Low confidence', preliminary: 'Preliminary — not enough evidence to score' };

export default function Risks() {
  const t = useT();
  const nav = useNavigate();
  const money = useMoney();
  const [sp, setSp] = useSearchParams();
  const { can, fmt, ws, notify, refreshCounters } = useSession();
  const tab = sp.get('tab') ?? 'overview';
  const dash = useApi<any>('/risks/dashboard');
  const register = useApi<any[]>(tab === 'register' ? '/risks?all=true' : null, [tab]);
  const report = useApi<any>(tab === 'report' ? '/risks-report?days=30' : null, [tab]);
  const [busy, setBusy] = useState(false);
  const cats = Object.fromEntries((ws.workspace?.riskCategories ?? []).map((c) => [c.key, c.name]));
  const evaluate = async () => { setBusy(true); try { const r = await api('/risks/evaluate', { body: {} }); notify(`${t('Risk check done')}: ${r.stats.new} ${t('new')}, ${r.stats.escalated} ${t('worse')}, ${r.stats.cleared} ${t('cleared')}`); dash.reload(); register.reload(); refreshCounters(); } catch (e) { notify((e as Error).message, 'error'); } finally { setBusy(false); } };
  const cols = useMemo<ColumnDef<any>[]>(() => [
    { accessorKey: 'title', header: 'Risk', size: 360, cell: ({ row: r }) => <span className="font-medium">{r.original.title}</span> },
    { accessorKey: 'category', header: 'Category', size: 180, cell: ({ getValue }) => t(cats[getValue<any>()] ?? getValue<any>()) },
    { accessorKey: 'severity', header: 'Severity', size: 150, cell: ({ getValue }) => <SeverityBadge s={getValue<any>()} /> },
    { accessorKey: 'score', header: 'Score', size: 90, cell: ({ row: r }) => r.original.score === null ? '—' : <span className="num">{r.original.score} <span className="text-xs text-muted-foreground">({r.original.likelihood}×{r.original.impact})</span></span> },
    { accessorKey: 'trend', header: 'Trend', size: 130, cell: ({ getValue }) => t(TREND[getValue<any>()] ?? '') },
    { accessorKey: 'status', header: 'Status', size: 150, cell: ({ getValue }) => <StatusBadge kind="risk" value={getValue<any>()} /> },
    { accessorKey: 'exposure', header: 'Exposure', size: 120, cell: ({ getValue }) => getValue<any>() ? <span className="num">{money(getValue<any>())}</span> : '' },
    { accessorKey: 'owner', header: 'Owner', size: 130 },
    { accessorKey: 'detected_at', header: 'Detected', size: 120, cell: ({ getValue }) => <span className="num">{fmt.date(getValue<any>())}</span> },
  ], [t, fmt, money, cats]);
  const d = dash.data;
  const density = useDensity();
  return (
    <div>
      <PageHeader title={t('Risk Center')} description={t('Problems that could hurt the business, found in your own data, scored the same way every time: likelihood × impact. An alert is a reason to check, never a verdict.')}
        actions={<>{can('risk:write') && <Button variant="secondary" loading={busy} onClick={evaluate}><RefreshCw />{t('Check now')}</Button>}</>} />
      <SectionGuide section="risks" />
      <Tabs className="mb-6" value={tab} onValueChange={(v) => setSp({ tab: v })} items={[{ value: 'overview', label: t('Overview') }, { value: 'register', label: t('Risk register') }, { value: 'report', label: t('Report') }, ...(can('risk:manage') ? [{ value: 'settings', label: t('Settings') }] : [])]} />
      {tab === 'overview' && (dash.loading && !d ? <Skeleton className="h-72" /> : d && <>
        {density === 'simple' ? <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Stat label={t('Open problems')} value={d.counts.active} />
            <Stat label={t('Serious — act this week')} value={d.counts.critical + d.counts.high} tone={d.counts.critical + d.counts.high ? 'critical' : undefined} />
            <Stat label={t('Money at risk')} value={money(d.counts.exposure)} hint={t('Estimate')} />
          </div>
          <div className="mt-6">
          <Card><CardHeader title={t('Needs attention first')} description={t('Critical, high and “review required”, highest score first.')} /><CardBody>
            {d.attention.length ? <ul className="grid gap-2">{d.attention.map((r: any) => (
              <li key={r.id}><Link to={`/risks/${r.id}`} className={`grid gap-1 rounded-md border border-border px-3 py-2.5 no-underline hover:bg-surface-secondary/60 ${severityEdge(r.severity)}`}>
                <span className="flex flex-wrap items-start justify-between gap-2"><span dir="auto" className="text-sm font-semibold text-heading">{r.title}</span><span className="flex gap-1.5"><SeverityBadge s={r.severity} /><StatusBadge kind="risk" value={r.status} /></span></span>
                <span dir="auto" className="line-clamp-2 text-[0.8125rem] text-muted-foreground">{r.recommended_action}</span></Link></li>))}</ul>
              : <EmptyState compact icon={<ShieldCheck />} title={t('Nothing urgent')} description={t('No critical or high risk is open.')} />}
          </CardBody></Card>
          </div>
          <div className="mt-6"><Disclosure title={t('More details')} description={t('All counts, problems by area, the 30-day trend and how problems are scored.')}><div className="grid gap-0">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
          <Stat label={t('Active risks')} value={d.counts.active} /><Stat label={t('Critical')} value={d.counts.critical} tone={d.counts.critical ? 'critical' : undefined} />
          <Stat label={t('High')} value={d.counts.high} tone={d.counts.high ? 'critical' : undefined} /><Stat label={t('Moderate')} value={d.counts.moderate} tone={d.counts.moderate ? 'warning' : undefined} />
          <Stat label={t('Low')} value={d.counts.low} /><Stat label={t('Review required')} value={d.counts.review} />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Stat label={t('New')} value={d.counts.new} /><Stat label={t('Waiting for action')} value={d.counts.awaiting_action} /><Stat label={t('Getting worse')} value={d.counts.increasing} tone={d.counts.increasing ? 'warning' : undefined} />
          <Stat label={t('Resolved (30 days)')} value={d.counts.resolved_30d} tone="success" /><Stat label={t('Money exposed')} value={money(d.counts.exposure)} hint={t('Sum of estimated exposure')} />
        </div>
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Card><CardHeader title={t('Needs attention first')} description={t('Critical, high and “review required”, highest score first.')} /><CardBody>
            {d.attention.length ? <ul className="grid gap-2">{d.attention.map((r: any) => (
              <li key={r.id}><Link to={`/risks/${r.id}`} className={`grid gap-1 rounded-md border border-border px-3 py-2.5 no-underline hover:bg-surface-secondary/60 ${severityEdge(r.severity)}`}>
                <span className="flex flex-wrap items-start justify-between gap-2"><span dir="auto" className="text-sm font-semibold text-heading">{r.title}</span><span className="flex gap-1.5"><SeverityBadge s={r.severity} /><StatusBadge kind="risk" value={r.status} /></span></span>
                <span dir="auto" className="line-clamp-2 text-[0.8125rem] text-muted-foreground">{r.recommended_action}</span></Link></li>))}</ul>
              : <EmptyState compact icon={<ShieldCheck />} title={t('Nothing urgent')} description={t('No critical or high risk is open.')} />}
          </CardBody></Card>
          <Card><CardHeader title={t('By category')} /><CardBody><ul className="grid gap-2">{d.categories.map((c: any) => (
            <li key={c.key}><button className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-start text-sm hover:bg-surface-secondary" onClick={() => setSp({ tab: 'register', 'rr.f.category': c.key })}>
              <span>{t(c.name)}</span><span className="flex items-center gap-2"><span className="num text-muted-foreground">{c.n}</span>{c.max_score && <Badge tone={c.max_score >= 17 ? 'critical' : c.max_score >= 10 ? 'critical' : c.max_score >= 5 ? 'warning' : 'info'} icon={false}>{t('max')} {c.max_score}</Badge>}</span></button></li>))}</ul></CardBody></Card>
        </div>
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card><CardHeader title={t('Open risks over 30 days')} /><CardBody><div className="flex h-28 items-end gap-0.5" role="img" aria-label={t('Open risks per day over the last 30 days')}>{d.trend.map((x: any) => <span key={x.day} title={`${fmt.date(x.day)}: ${x.open}`} className="flex-1 rounded-t bg-chart-1/80" style={{ height: `${(x.open / Math.max(1, ...d.trend.map((y: any) => y.open))) * 100}%` }} />)}</div></CardBody></Card>
          <Card><CardHeader title={t('How risks are scored')} /><CardBody className="grid gap-3 text-sm">
            <p>{t(d.methodology.formula)}</p>
            <Details items={d.methodology.bands.map((b: any) => [`${t(b.band)} (${b.range})`, t(b.response)])} />
            <p className="text-xs text-muted-foreground">{t(d.methodology.note)}</p>
            {d.lastRun && <p className="text-xs text-muted-foreground">{t('Last check')}: {fmt.dateTime(d.lastRun.at)}</p>}
          </CardBody></Card>
        </div>
        {d.lastRun?.checks?.filter((c: any) => c.status !== 'ok').length > 0 && <Section title={t('What could not be checked')} description={t('Missing or partial data limits these assessments.')}>
          <ul className="grid gap-1.5 text-sm">{d.lastRun.checks.filter((c: any) => c.status !== 'ok').map((c: any) => <li key={c.area + c.note} className="flex gap-2"><Badge tone={c.status === 'missing' ? 'neutral' : 'warning'} icon={false}>{t(c.area)}</Badge><span>{t(c.note)}</span></li>)}</ul></Section>}
          </div></Disclosure></div>
        </> : density === 'standard' ? <>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
          <Stat label={t('Active risks')} value={d.counts.active} /><Stat label={t('Critical')} value={d.counts.critical} tone={d.counts.critical ? 'critical' : undefined} />
          <Stat label={t('High')} value={d.counts.high} tone={d.counts.high ? 'critical' : undefined} /><Stat label={t('Moderate')} value={d.counts.moderate} tone={d.counts.moderate ? 'warning' : undefined} />
          <Stat label={t('Low')} value={d.counts.low} /><Stat label={t('Review required')} value={d.counts.review} />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Stat label={t('New')} value={d.counts.new} /><Stat label={t('Waiting for action')} value={d.counts.awaiting_action} /><Stat label={t('Getting worse')} value={d.counts.increasing} tone={d.counts.increasing ? 'warning' : undefined} />
          <Stat label={t('Resolved (30 days)')} value={d.counts.resolved_30d} tone="success" /><Stat label={t('Money exposed')} value={money(d.counts.exposure)} hint={t('Sum of estimated exposure')} />
        </div>
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Card><CardHeader title={t('Needs attention first')} description={t('Critical, high and “review required”, highest score first.')} /><CardBody>
            {d.attention.length ? <ul className="grid gap-2">{d.attention.map((r: any) => (
              <li key={r.id}><Link to={`/risks/${r.id}`} className={`grid gap-1 rounded-md border border-border px-3 py-2.5 no-underline hover:bg-surface-secondary/60 ${severityEdge(r.severity)}`}>
                <span className="flex flex-wrap items-start justify-between gap-2"><span dir="auto" className="text-sm font-semibold text-heading">{r.title}</span><span className="flex gap-1.5"><SeverityBadge s={r.severity} /><StatusBadge kind="risk" value={r.status} /></span></span>
                <span dir="auto" className="line-clamp-2 text-[0.8125rem] text-muted-foreground">{r.recommended_action}</span></Link></li>))}</ul>
              : <EmptyState compact icon={<ShieldCheck />} title={t('Nothing urgent')} description={t('No critical or high risk is open.')} />}
          </CardBody></Card>
          <Card><CardHeader title={t('By category')} /><CardBody><ul className="grid gap-2">{d.categories.map((c: any) => (
            <li key={c.key}><button className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-start text-sm hover:bg-surface-secondary" onClick={() => setSp({ tab: 'register', 'rr.f.category': c.key })}>
              <span>{t(c.name)}</span><span className="flex items-center gap-2"><span className="num text-muted-foreground">{c.n}</span>{c.max_score && <Badge tone={c.max_score >= 17 ? 'critical' : c.max_score >= 10 ? 'critical' : c.max_score >= 5 ? 'warning' : 'info'} icon={false}>{t('max')} {c.max_score}</Badge>}</span></button></li>))}</ul></CardBody></Card>
        </div>
          <div className="mt-6"><Disclosure title={t('Trend and how risks are scored')}><div className="grid gap-0">
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card><CardHeader title={t('Open risks over 30 days')} /><CardBody><div className="flex h-28 items-end gap-0.5" role="img" aria-label={t('Open risks per day over the last 30 days')}>{d.trend.map((x: any) => <span key={x.day} title={`${fmt.date(x.day)}: ${x.open}`} className="flex-1 rounded-t bg-chart-1/80" style={{ height: `${(x.open / Math.max(1, ...d.trend.map((y: any) => y.open))) * 100}%` }} />)}</div></CardBody></Card>
          <Card><CardHeader title={t('How risks are scored')} /><CardBody className="grid gap-3 text-sm">
            <p>{t(d.methodology.formula)}</p>
            <Details items={d.methodology.bands.map((b: any) => [`${t(b.band)} (${b.range})`, t(b.response)])} />
            <p className="text-xs text-muted-foreground">{t(d.methodology.note)}</p>
            {d.lastRun && <p className="text-xs text-muted-foreground">{t('Last check')}: {fmt.dateTime(d.lastRun.at)}</p>}
          </CardBody></Card>
        </div>
        {d.lastRun?.checks?.filter((c: any) => c.status !== 'ok').length > 0 && <Section title={t('What could not be checked')} description={t('Missing or partial data limits these assessments.')}>
          <ul className="grid gap-1.5 text-sm">{d.lastRun.checks.filter((c: any) => c.status !== 'ok').map((c: any) => <li key={c.area + c.note} className="flex gap-2"><Badge tone={c.status === 'missing' ? 'neutral' : 'warning'} icon={false}>{t(c.area)}</Badge><span>{t(c.note)}</span></li>)}</ul></Section>}
          </div></Disclosure></div>
        </> : <>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
          <Stat label={t('Active risks')} value={d.counts.active} /><Stat label={t('Critical')} value={d.counts.critical} tone={d.counts.critical ? 'critical' : undefined} />
          <Stat label={t('High')} value={d.counts.high} tone={d.counts.high ? 'critical' : undefined} /><Stat label={t('Moderate')} value={d.counts.moderate} tone={d.counts.moderate ? 'warning' : undefined} />
          <Stat label={t('Low')} value={d.counts.low} /><Stat label={t('Review required')} value={d.counts.review} />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Stat label={t('New')} value={d.counts.new} /><Stat label={t('Waiting for action')} value={d.counts.awaiting_action} /><Stat label={t('Getting worse')} value={d.counts.increasing} tone={d.counts.increasing ? 'warning' : undefined} />
          <Stat label={t('Resolved (30 days)')} value={d.counts.resolved_30d} tone="success" /><Stat label={t('Money exposed')} value={money(d.counts.exposure)} hint={t('Sum of estimated exposure')} />
        </div>
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Card><CardHeader title={t('Needs attention first')} description={t('Critical, high and “review required”, highest score first.')} /><CardBody>
            {d.attention.length ? <ul className="grid gap-2">{d.attention.map((r: any) => (
              <li key={r.id}><Link to={`/risks/${r.id}`} className={`grid gap-1 rounded-md border border-border px-3 py-2.5 no-underline hover:bg-surface-secondary/60 ${severityEdge(r.severity)}`}>
                <span className="flex flex-wrap items-start justify-between gap-2"><span dir="auto" className="text-sm font-semibold text-heading">{r.title}</span><span className="flex gap-1.5"><SeverityBadge s={r.severity} /><StatusBadge kind="risk" value={r.status} /></span></span>
                <span dir="auto" className="line-clamp-2 text-[0.8125rem] text-muted-foreground">{r.recommended_action}</span></Link></li>))}</ul>
              : <EmptyState compact icon={<ShieldCheck />} title={t('Nothing urgent')} description={t('No critical or high risk is open.')} />}
          </CardBody></Card>
          <Card><CardHeader title={t('By category')} /><CardBody><ul className="grid gap-2">{d.categories.map((c: any) => (
            <li key={c.key}><button className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-start text-sm hover:bg-surface-secondary" onClick={() => setSp({ tab: 'register', 'rr.f.category': c.key })}>
              <span>{t(c.name)}</span><span className="flex items-center gap-2"><span className="num text-muted-foreground">{c.n}</span>{c.max_score && <Badge tone={c.max_score >= 17 ? 'critical' : c.max_score >= 10 ? 'critical' : c.max_score >= 5 ? 'warning' : 'info'} icon={false}>{t('max')} {c.max_score}</Badge>}</span></button></li>))}</ul></CardBody></Card>
        </div>
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card><CardHeader title={t('Open risks over 30 days')} /><CardBody><div className="flex h-28 items-end gap-0.5" role="img" aria-label={t('Open risks per day over the last 30 days')}>{d.trend.map((x: any) => <span key={x.day} title={`${fmt.date(x.day)}: ${x.open}`} className="flex-1 rounded-t bg-chart-1/80" style={{ height: `${(x.open / Math.max(1, ...d.trend.map((y: any) => y.open))) * 100}%` }} />)}</div></CardBody></Card>
          <Card><CardHeader title={t('How risks are scored')} /><CardBody className="grid gap-3 text-sm">
            <p>{t(d.methodology.formula)}</p>
            <Details items={d.methodology.bands.map((b: any) => [`${t(b.band)} (${b.range})`, t(b.response)])} />
            <p className="text-xs text-muted-foreground">{t(d.methodology.note)}</p>
            {d.lastRun && <p className="text-xs text-muted-foreground">{t('Last check')}: {fmt.dateTime(d.lastRun.at)}</p>}
          </CardBody></Card>
        </div>
        {d.lastRun?.checks?.filter((c: any) => c.status !== 'ok').length > 0 && <Section title={t('What could not be checked')} description={t('Missing or partial data limits these assessments.')}>
          <ul className="grid gap-1.5 text-sm">{d.lastRun.checks.filter((c: any) => c.status !== 'ok').map((c: any) => <li key={c.area + c.note} className="flex gap-2"><Badge tone={c.status === 'missing' ? 'neutral' : 'warning'} icon={false}>{t(c.area)}</Badge><span>{t(c.note)}</span></li>)}</ul></Section>}
        </>}
      </>)}
      {tab === 'register' && <DataTable stateKey="rr" defaultHidden={density === 'simple' ? ['category', 'score', 'trend', 'owner', 'detected_at'] : density === 'standard' ? ['score', 'detected_at'] : []} columns={cols} data={register.data ?? undefined} loading={register.loading} error={register.error} exportName="risk-register" searchPlaceholder="Search risks" onRowClick={(r) => nav(`/risks/${r.id}`)}
        filters={[{ id: 'category', label: 'Category', options: (ws.workspace?.riskCategories ?? []).map((c) => ({ value: c.key, label: c.name })) }, { id: 'severity', label: 'Severity', options: ['critical', 'high', 'moderate', 'low', 'review'].map((v) => ({ value: v, label: v })) },
          { id: 'status', label: 'Status', options: ['new', 'under_review', 'action_required', 'monitoring', 'resolved', 'dismissed'].map((v) => ({ value: v, label: v.replace('_', ' ') })) }]}
        empty={<EmptyState icon={<ShieldAlert />} title={t('No risks recorded')} description={t('Risks appear when the data shows a problem. Run a check after adding data.')} />} />}
      {tab === 'report' && (report.loading ? <Skeleton className="h-64" /> : report.data && <RiskReport r={report.data} />)}
      {tab === 'settings' && <RiskSettings />}
    </div>
  );
}

function RiskReport({ r }: { r: any }) {
  const t = useT();
  const money = useMoney();
  return (
    <div className="grid gap-6">
      <p className="text-sm text-muted-foreground">{t('Last')} {r.periodDays} {t('days')} · {t('generated')} {new Date(r.generatedAt).toLocaleString()}</p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><Stat label={t('Open risks')} value={r.open.length} /><Stat label={t('New in period')} value={r.opened.length} /><Stat label={t('Closed in period')} value={r.closed.length} /><Stat label={t('Remaining exposure')} value={money(r.exposure)} /></div>
      <Card><CardHeader title={t('Open risks')} /><CardBody><Details items={r.open.map((x: any) => [x.title, `${x.severity}${x.score !== null ? ` (${x.score})` : ''} · ${x.status.replace('_', ' ')} · ${TREND[x.trend] ?? ''}`])} /></CardBody></Card>
      {r.escalations.length > 0 && <Card><CardHeader title={t('Got more serious')} /><CardBody><Details items={r.escalations.map((x: any) => [x.title, x.note])} /></CardBody></Card>}
      {r.actionsTaken.length > 0 && <Card><CardHeader title={t('Actions recorded')} /><CardBody><Details items={r.actionsTaken.map((x: any) => [x.title, x.note])} /></CardBody></Card>}
      {r.closed.length > 0 && <Card><CardHeader title={t('Closed')} /><CardBody><Details items={r.closed.map((x: any) => [x.title, t(EVENT[x.type] ?? x.type)])} /></CardBody></Card>}
    </div>
  );
}

function RiskSettings() {
  const t = useT();
  const { notify, ws } = useSession();
  const { data } = useApi<any>('/admin/settings');
  const [s, setS] = useState<any>(null);
  const cur = s ?? data?.settings?.risk;
  if (!cur) return <Skeleton className="h-48" />;
  const set = (patch: any) => setS({ ...cur, ...patch });
  return (
    <Card><CardHeader title={t('Risk settings')} description={t('Thresholds are starting points, not universal standards. Alerts below the chosen level stay in the Risk Center without notifying anyone.')} />
      <CardBody className="grid gap-4 sm:grid-cols-3">
        <Field label={t('Moderate from score')}><Input inputMode="numeric" value={cur.thresholds.moderate} onChange={(e) => set({ thresholds: { ...cur.thresholds, moderate: Number(e.target.value) } })} /></Field>
        <Field label={t('High from score')}><Input inputMode="numeric" value={cur.thresholds.high} onChange={(e) => set({ thresholds: { ...cur.thresholds, high: Number(e.target.value) } })} /></Field>
        <Field label={t('Critical from score')}><Input inputMode="numeric" value={cur.thresholds.critical} onChange={(e) => set({ thresholds: { ...cur.thresholds, critical: Number(e.target.value) } })} /></Field>
        <Field label={t('Notify in the platform from')}><Select value={cur.notifyFrom} onChange={(e) => set({ notifyFrom: e.target.value })}><option value="moderate">{t('Moderate')}</option><option value="high">{t('High')}</option><option value="critical">{t('Critical')}</option></Select></Field>
        <Field label={t('Email from')} hint={t('Needs email delivery to be set up')}><Select value={cur.emailFrom} onChange={(e) => set({ emailFrom: e.target.value })}><option value="high">{t('High')}</option><option value="critical">{t('Critical')}</option><option value="never">{t('Never')}</option></Select></Field>
        <div className="self-end"><Switch checked={cur.weeklySummary} onCheckedChange={(v) => set({ weeklySummary: v })} label={t('Weekly summary')} /></div>
        {ws.workspace?.profile !== 'sme' && <>
          <Field label={t('Warn when stock covers fewer than (days)')}><Input inputMode="numeric" value={cur.shop.minStockDaysCover} onChange={(e) => set({ shop: { ...cur.shop, minStockDaysCover: Number(e.target.value) } })} /></Field>
          <Field label={t('Slow-moving after (days without a sale)')}><Input inputMode="numeric" value={cur.shop.slowMoverDays} onChange={(e) => set({ shop: { ...cur.shop, slowMoverDays: Number(e.target.value) } })} /></Field>
          <Field label={t('Expiry warning (days before)')}><Input inputMode="numeric" value={cur.shop.expiryWarningDays} onChange={(e) => set({ shop: { ...cur.shop, expiryWarningDays: Number(e.target.value) } })} /></Field>
        </>}
        <div className="sm:col-span-3"><Button variant="primary" disabled={!s} onClick={async () => { try { await api('/risks-settings', { method: 'PUT', body: cur }); notify(t('Saved')); setS(null); } catch (e) { notify((e as Error).message, 'error'); } }}>{t('Save settings')}</Button></div>
      </CardBody></Card>
  );
}

export function RiskDetail() {
  const { id } = useParams();
  const t = useT();
  const money = useMoney();
  const { can, fmt, notify, ws, advanced, refreshCounters } = useSession();
  const { data, loading, error, reload } = useApi<any>(`/risks/${id}`);
  const members = useApi<any>(can('admin:read') ? '/members' : null);
  const employees = useApi<any[]>(can('team:read') ? '/employees' : null);
  const [dlg, setDlg] = useState<null | 'status' | 'note' | 'task'>(null);
  if (loading && !data) return <Skeleton className="h-72" />;
  if (error || !data) return <EmptyState title={t('This risk could not be found')} description={error?.message ?? ''} />;
  const r = data.risk;
  const cat = ws.workspace?.riskCategories.find((c) => c.key === r.category)?.name ?? r.category;
  return (
    <div>
      <PageHeader back={{ to: '/risks', label: 'Risk Center' }} title={r.title} meta={<><SeverityBadge s={r.severity} /><StatusBadge kind="risk" value={r.status} /><span>{t(cat)}</span><span>{t(TREND[r.trend] ?? '')}</span></>}
        actions={can('risk:write') && <><Button variant="secondary" onClick={() => setDlg('note')}>{t('Add note or action')}</Button>{can('tasks:write') && !r.task_id && <Button variant="secondary" onClick={() => setDlg('task')}><ListPlus />{t('Create a task')}</Button>}<Button variant="primary" onClick={() => setDlg('status')}>{t('Change status')}</Button></>} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid gap-6">
          <Card><CardHeader title={t('What was found')} /><CardBody className="grid gap-4 text-sm">
            <p>{r.description}</p>
            <div className="rounded-md border border-primary/30 bg-primary-soft px-4 py-3"><p className="font-semibold text-primary-text">{t('What to do')}</p><p className="mt-1">{r.recommended_action}</p></div>
            {r.potential_impact && <Details items={[[t('Possible consequence'), r.potential_impact], [t('Money exposed'), r.exposure ? money(r.exposure) : '—'], [t('Period'), r.period_start ? `${fmt.date(r.period_start)} → ${fmt.date(r.period_end)}` : '—']]} />}
            {r.limitations?.length > 0 && <Alert tone="info" title={t('Limits of this assessment')}><ul className="grid list-disc gap-1 ps-5">{r.limitations.map((l: string) => <li key={l}>{l}</li>)}</ul></Alert>}
          </CardBody></Card>
          <Card><CardHeader title={t('Evidence')} description={t('The records and calculations behind this alert.')} /><CardBody><EvidenceList items={data.evidence} advanced={advanced} /></CardBody></Card>
        </div>
        <div className="grid content-start gap-6">
          <Card><CardHeader title={t('Assessment')} /><CardBody className="grid gap-3 text-sm">
            {r.score === null ? <Alert tone="warning">{t('Not scored: the evidence is not enough. A person needs to review it.')}</Alert> : <>
              <p className="num font-heading text-3xl font-bold">{r.score}<span className="text-base font-medium text-muted-foreground"> / 25</span></p>
              <Details items={[[t('Likelihood'), `${r.likelihood} / 5`], [t('Impact'), `${r.impact} / 5`]]} /></>}
            <Details items={[[t('Confidence'), t(CONF[r.confidence] ?? r.confidence)], [t('Basis'), t({ observed: 'Observed in your records', calculated: 'Calculated', estimate: 'Estimate', hypothesis: 'Hypothesis' }[r.evidence_class as string] ?? r.evidence_class)], [t('Detected'), fmt.dateTime(r.detected_at)], [t('Last checked'), fmt.dateTime(r.last_evaluated_at)]]} />
          </CardBody></Card>
          <Card><CardHeader title={t('Follow-up')} /><CardBody className="grid gap-3 text-sm">
            <Field label={t('Owner')}>{can('risk:write') && members.data ? <Select value={r.owner_user_id ?? ''} onChange={async (e) => { await api(`/risks/${r.id}/owner`, { body: { userId: e.target.value || null } }); reload(); }}><option value="">{t('Nobody')}</option>{members.data.members.map((m: any) => <option key={m.user_id} value={m.user_id}>{m.full_name}</option>)}</Select> : <span>{r.owner ?? t('Nobody')}</span>}</Field>
            {r.task_id && <p>{t('Task')}: <Link to={`/work/tasks/${r.task_id}`}>{r.task_title}</Link> <StatusBadge kind="task" value={r.task_status} /></p>}
          </CardBody></Card>
        </div>
      </div>
      <Section title={t('History')} description={t('Every detection, change of severity, decision and action.')}>
        <ol className="grid gap-2">{data.events.map((e: any) => (
          <li key={e.id} className="grid gap-0.5 rounded-md border border-border px-3 py-2 text-sm sm:grid-cols-[170px_1fr]">
            <span className="num text-muted-foreground">{fmt.dateTime(e.created_at)}</span>
            <span><span className="font-medium">{t(EVENT[e.type] ?? e.type)}</span>{e.to_status && ` → ${t(e.to_status.replace('_', ' '))}`}{e.severity && ` · ${t(e.severity)}${e.score !== null ? ` (${e.score})` : ''}`}{e.note && <span className="block text-muted-foreground">{e.note}</span>}{e.by_name && <span className="block text-xs text-muted-foreground">{e.by_name}</span>}</span>
          </li>))}</ol>
      </Section>
      {dlg === 'status' && <StatusDialog r={r} onClose={(c) => { setDlg(null); if (c) { reload(); refreshCounters(); } }} />}
      {dlg === 'note' && <NoteDialog id={r.id} onClose={(c) => { setDlg(null); if (c) reload(); }} />}
      {dlg === 'task' && <Dialog open onOpenChange={() => setDlg(null)} title={t('Create a follow-up task')} footer={null}>
        <TaskForm r={r} employees={employees.data ?? []} onDone={(ok) => { setDlg(null); if (ok) { notify(t('Task created')); reload(); } }} /></Dialog>}
    </div>
  );
}

function StatusDialog({ r, onClose }: { r: any; onClose: (c?: boolean) => void }) {
  const t = useT();
  const { notify } = useSession();
  const [status, setStatus] = useState(r.status === 'new' ? 'under_review' : r.status);
  const [note, setNote] = useState('');
  const needs = ['resolved', 'dismissed'].includes(status);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={t('Change status')} footer={<><Button variant="ghost" onClick={() => onClose()}>{t('Cancel')}</Button><Button variant="primary" disabled={needs && !note.trim()} onClick={async () => {
      try { await api(`/risks/${r.id}/status`, { body: { status, note: note || null } }); notify(t('Status changed')); onClose(true); } catch (e) { notify((e as Error).message, 'error'); }
    }}>{t('Save')}</Button></>}>
      <div className="grid gap-4">
        <Field label={t('Status')}><Select value={status} onChange={(e) => setStatus(e.target.value)}>{['new', 'under_review', 'action_required', 'monitoring', 'resolved', 'dismissed'].map((s) => <option key={s} value={s}>{t({ new: 'New', under_review: 'Under review', action_required: 'Action required', monitoring: 'Monitoring', resolved: 'Resolved', dismissed: 'Dismissed' }[s]!)}</option>)}</Select></Field>
        <Field label={t('Why')} required={needs} hint={needs ? t('Kept in the history. A dismissed risk comes back only if it gets more serious.') : undefined}><Textarea value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </div>
    </Dialog>
  );
}

function NoteDialog({ id, onClose }: { id: string; onClose: (c?: boolean) => void }) {
  const t = useT();
  const { notify } = useSession();
  const [kind, setKind] = useState<'note' | 'action'>('action');
  const [text, setText] = useState('');
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={t('Add a note or an action')} description={t('Recording an action moves the risk to “monitoring” so the platform can tell whether it improves.')}
      footer={<><Button variant="ghost" onClick={() => onClose()}>{t('Cancel')}</Button><Button variant="primary" disabled={text.trim().length < 2} onClick={async () => { try { await api(`/risks/${id}/notes`, { body: { kind, text } }); notify(t('Saved')); onClose(true); } catch (e) { notify((e as Error).message, 'error'); } }}>{t('Save')}</Button></>}>
      <div className="grid gap-4">
        <Field label={t('Type')}><Select value={kind} onChange={(e) => setKind(e.target.value as any)}><option value="action">{t('Action taken')}</option><option value="note">{t('Note')}</option></Select></Field>
        <Field label={t('What')} required><Textarea value={text} onChange={(e) => setText(e.target.value)} /></Field>
      </div>
    </Dialog>
  );
}

function TaskForm({ r, employees, onDone }: { r: any; employees: any[]; onDone: (ok: boolean) => void }) {
  const t = useT();
  const { notify } = useSession();
  const [f, setF] = useState({ title: r.recommended_action.slice(0, 190), assigneeEmployeeId: '', due: '' });
  return (
    <div className="grid gap-4">
      <Field label={t('Task')}><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
      <Field label={t('Who')}><Select value={f.assigneeEmployeeId} onChange={(e) => setF({ ...f, assigneeEmployeeId: e.target.value })}><option value="">{t('Not assigned yet')}</option>{employees.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}</Select></Field>
      <Field label={t('By when')}><Input type="date" value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} /></Field>
      <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => onDone(false)}>{t('Cancel')}</Button><Button variant="primary" disabled={f.title.trim().length < 2} onClick={async () => {
        try { await api(`/risks/${r.id}/task`, { body: { title: f.title, assigneeEmployeeId: f.assigneeEmployeeId || null, dueAt: f.due ? new Date(`${f.due}T17:00:00`).toISOString() : null } }); onDone(true); } catch (e) { notify((e as Error).message, 'error'); }
      }}>{t('Create task')}</Button></div>
    </div>
  );
}

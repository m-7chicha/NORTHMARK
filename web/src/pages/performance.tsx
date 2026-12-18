import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import type { ColumnDef } from '@tanstack/react-table';
import { Gauge } from 'lucide-react';
import { useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { DataTable } from '../design-system/data-table';
import { Badge, Card, CardBody, Skeleton } from '../design-system/primitives';
import { EmptyState, PageHeader, Section, StatusBadge } from '../design-system/patterns';
import { KPIS } from './strategies';

const kpiName = (k: string) => KPIS.find(([x]) => x === k)?.[1] ?? k;

export default function Performance() {
  const t = useT();
  const { fmt } = useSession();
  const { data, loading } = useApi<any>('/performance');
  const obs = useApi<any>('/intelligence/kpis');
  const cols = useMemo<ColumnDef<any>[]>(() => [
    { accessorKey: 'kpi_key', header: 'Measure', size: 180, cell: ({ getValue }) => t(kpiName(String(getValue<any>()))) },
    { id: 'period', header: 'Period', size: 220, cell: ({ row: r }) => <span className="num">{fmt.date(r.original.period_start)} – {fmt.date(r.original.period_end)}</span>, meta: { exportValue: (r: any) => `${r.period_start}..${r.period_end}` } },
    { accessorKey: 'value', header: 'Value', size: 130, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{fmt.num(getValue<any>(), 2)}</span> },
    { accessorKey: 'is_estimate', header: 'Type', size: 110, cell: ({ getValue }) => <Badge tone={getValue<any>() ? 'warning' : 'success'} icon={false}>{t(getValue<any>() ? 'Estimate' : 'Actual')}</Badge> },
    { accessorKey: 'computed_at', header: 'Calculated', size: 170, cell: ({ getValue }) => <span className="num text-sm text-muted-foreground">{fmt.dateTime(getValue<any>())}</span> },
  ], [t, fmt]);
  if (loading) return <Skeleton className="h-72" />;
  return (
    <div>
      <PageHeader title={t('Performance & Evidence')} description={t('Did it work? Each strategy is measured against a starting point captured before work began, over a comparable period. A change shows what happened alongside the plan — not proof that the plan caused it.')} />
      <Section title={t('Strategy results')}>
        {data?.evaluations?.length ? <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{data.evaluations.map((e: any) => (
          <Link key={e.id} to={`/strategies/${e.strategy_id}`} className="block no-underline"><Card className="h-full transition-colors hover:border-input"><CardBody className="grid gap-4">
            <div className="flex flex-wrap items-start justify-between gap-2"><p className="font-semibold text-foreground">{e.title}</p><Badge tone={e.comparable ? 'success' : 'warning'}>{t(e.comparable ? 'Comparable' : 'Not comparable yet')}</Badge></div>
            <p className="text-sm text-muted-foreground">{t(kpiName(e.kpi_key))}</p>
            <div className="grid grid-cols-3 gap-3">
              <div><p className="text-xs text-muted-foreground">{t('Before')}</p><p className="num font-heading text-xl font-bold text-foreground">{fmt.num(e.baseline_value, 2)}</p></div>
              <div><p className="text-xs text-muted-foreground">{t('After')}</p><p className="num font-heading text-xl font-bold text-foreground">{fmt.num(e.actual_value, 2)}</p></div>
              <div><p className="text-xs text-muted-foreground">{t('Change')}</p><p className="num font-heading text-xl font-bold text-foreground">{e.change_pct === null ? '—' : `${e.change_pct > 0 ? '+' : ''}${e.change_pct}%`}</p></div>
            </div>
            <p className="text-xs text-muted-foreground">{t('Measured')} {fmt.date(e.created_at)}{e.limitations.length > 0 && ` · ${e.limitations[0]}`}</p>
          </CardBody></Card></Link>
        ))}</div> : <EmptyState icon={<Gauge />} title={t('No results measured yet')} description={t('When a strategy is under way, open it and choose “Measure results”. The figure is compared with the starting point recorded when it began.')} />}
      </Section>
      <Section title={t('Starting points on record')} description={t('Captured before each strategy started, so results can be compared fairly.')}>
        {data?.strategies?.length ? <div className="grid gap-3">{data.strategies.map((s: any) => (
          <Link key={s.id} to={`/strategies/${s.id}`} className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3 no-underline hover:border-input">
            <span className="min-w-0 flex-1 font-medium text-foreground">{s.title}</span><span className="text-sm text-muted-foreground">{t(kpiName(s.kpi_key))}: <span className="num font-semibold text-foreground">{fmt.num(s.baseline_value, 2)}</span></span>
            <span className="num text-xs text-muted-foreground">{s.baseline_period_start && `${fmt.date(s.baseline_period_start)} – ${fmt.date(s.baseline_period_end)}`}</span><StatusBadge kind="strategy" value={s.status} />
          </Link>
        ))}</div> : <p className="text-sm text-muted-foreground">{t('None yet.')}</p>}
      </Section>
      <Section title={t('Measures over time')} description={t('Every calculation of your key measures, kept as history.')}>
        <DataTable stateKey="kpis" columns={cols} data={obs.data?.observations} loading={obs.loading} exportName="kpi-history" searchPlaceholder="Search"

          empty={<EmptyState compact title={t('No measurements yet')} description={t('Measures are calculated automatically when data is added.')} />} />
      </Section>
    </div>
  );
}

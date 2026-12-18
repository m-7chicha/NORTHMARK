import { useApi } from '../api';
import { useT } from '../i18n';
import { DataTable } from '../design-system/data-table';
import { Badge, Skeleton } from '../design-system/primitives';
import { EmptyState, PageHeader } from '../design-system/patterns';
import { useMoney } from './ops/kit';

/** Services & Revenue (SME): what each service earns, costs and how demand is moving. */
export default function Services() {
  const t = useT();
  const money = useMoney();
  const { data, loading } = useApi<any[]>('/services');
  if (loading && !data) return <Skeleton className="h-64" />;
  return (
    <div>
      <PageHeader title={t('Services & Revenue')} description={t('Revenue, cost structure and demand trend for each service line.')} />
      <DataTable<any> stateKey="svc" data={data ?? []} exportName="services" empty={<EmptyState title={t('No services yet')} description={t('Add your service catalogue to follow revenue by service.')} />} columns={[
        { accessorKey: 'name', header: 'Service', size: 260, cell: ({ row: r }) => <span className="grid"><span className="font-medium">{r.original.name}</span><span className="text-xs text-muted-foreground">{r.original.category}</span></span> },
        { accessorKey: 'price', header: 'Price', size: 120, meta: { align: 'end' }, cell: ({ getValue }) => money(getValue<any>()) },
        { accessorKey: 'revenue_6m', header: 'Revenue (6 months)', size: 160, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num font-medium">{money(getValue<any>())}</span> },
        { id: 'trend', header: 'Last 90 days vs before', size: 180, accessorFn: (r) => r.revenue_90d, meta: { align: 'end' }, cell: ({ row: r }) => { const a = r.original.revenue_90d, b = r.original.revenue_prev_90d; const c = b ? Math.round(((a - b) / b) * 100) : null; return <span className="num">{money(a)} {c !== null && <Badge tone={c >= 0 ? 'success' : 'warning'} icon={false}>{c > 0 ? '+' : ''}{c}%</Badge>}</span>; } },
        { id: 'leads', header: 'New leads (90 d)', size: 140, accessorFn: (r) => r.leads_90d, cell: ({ row: r }) => <span className="num">{r.original.leads_90d}{r.original.leads_90d > r.original.leads_prev_90d * 1.5 && r.original.leads_90d >= 3 ? <Badge tone="growth" icon={false} className="ms-2">{t('Rising demand')}</Badge> : null}</span> },
        { accessorKey: 'active_projects', header: 'Active projects', size: 130 },
        { accessorKey: 'margin_pct', header: 'Margin', size: 100, cell: ({ getValue }) => getValue<any>() === null ? '—' : <Badge tone={getValue<any>() >= 35 ? 'success' : getValue<any>() >= 20 ? 'info' : 'warning'} icon={false}>{getValue<any>()}%</Badge> },
      ]} />
    </div>
  );
}

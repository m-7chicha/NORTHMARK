import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { ColumnDef } from '@tanstack/react-table';
import { LayoutGrid, Rows3, Search, Sprout, Star } from 'lucide-react';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { SectionGuide } from './ops/guide';
import { useSession } from '../app/session';
import { cn } from '../design-system/cn';
import { DataTable } from '../design-system/data-table';
import { Button, Skeleton, Tabs } from '../design-system/primitives';
import { EmptyState, ImpactRange, OpportunityCard, PageHeader, StatusBadge } from '../design-system/patterns';

export default function Opportunities() {
  const t = useT();
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const { can, notify, fmt } = useSession();
  const view = sp.get('view') ?? 'open';
  const layout = sp.get('layout') ?? 'cards';
  const { data, error, loading, reload } = useApi<any[]>('/opportunities?limit=200');
  const [finding, setFinding] = useState(false);
  const groups: Record<string, (o: any) => boolean> = {
    open: (o) => ['new', 'under_review', 'accepted'].includes(o.status), planned: (o) => ['converted_to_strategy', 'in_progress'].includes(o.status),
    done: (o) => ['completed', 'evaluated'].includes(o.status), saved: (o) => o.saved, dismissed: (o) => o.status === 'rejected',
  };
  const list = (data ?? []).filter(groups[view] ?? groups.open);
  const count = (k: string) => (data ?? []).filter(groups[k]).length;
  const find = async () => { setFinding(true); try { const j = await api('/ai/jobs', { body: { taskType: 'discover_opportunities' } }); nav(`/ai/jobs/${j.id}`); } catch (e) { notify((e as Error).message, 'error'); setFinding(false); } };
  const cols = useMemo<ColumnDef<any>[]>(() => [
    { accessorKey: 'title', header: 'Opportunity', size: 320, cell: ({ row: r }) => <span className="font-medium">{r.original.title}</span> },
    { accessorKey: 'category', header: 'Area', size: 150, cell: ({ getValue }) => t(String(getValue<any>()).replace(/_/g, ' ')) },
    { accessorKey: 'impact_high', header: 'Potential gain', size: 170, cell: ({ row: r }) => <ImpactRange low={r.original.impact_low} high={r.original.impact_high} currency={r.original.impact_currency} /> },
    { accessorKey: 'confidence', header: 'Confidence', size: 110, cell: ({ getValue }) => <span className="num">{Math.round(Number(getValue<any>()) * 100)}%</span> },
    { accessorKey: 'effort', header: 'Effort', size: 100, cell: ({ getValue }) => t(String(getValue<any>())) },
    { accessorKey: 'score', header: 'Score', size: 90, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{fmt.num(getValue<any>(), 2)}</span> },
    { accessorKey: 'status', header: 'Status', size: 160, cell: ({ row: r }) => <StatusBadge kind="opportunity" value={r.original.status} /> },
    { id: '_actions', header: '', size: 60, enableSorting: false, cell: ({ row: r }) => <button className="grid size-10 cursor-pointer place-items-center rounded-md hover:bg-surface-secondary" aria-label={t(r.original.saved ? 'Remove from saved' : 'Save')} aria-pressed={r.original.saved}
      onClick={async (e) => { e.stopPropagation(); await api(`/opportunities/${r.original.id}`, { method: 'PATCH', body: { saved: !r.original.saved } }); reload(); }}><Star className={cn('size-4', r.original.saved ? 'fill-warning text-warning' : 'text-muted-foreground')} /></button> },
  ], [t, fmt, reload]);
  return (
    <div>
      <PageHeader title={t('Opportunities')} description={t('Ways to grow that were found in your own records. Each one shows the evidence, the potential gain with how it was estimated, and what it would take.')}
        actions={<>
          <div className="flex rounded-md border border-border p-0.5" role="group" aria-label={t('Layout')}>
            {[['cards', LayoutGrid, 'Cards'], ['table', Rows3, 'Table']].map(([k, I, l]: any) => <button key={k} onClick={() => setSp((p) => { p.set('layout', k); return p; })} aria-pressed={layout === k} aria-label={t(l)} className={cn('grid size-9 cursor-pointer place-items-center rounded', layout === k ? 'bg-surface-secondary text-foreground' : 'text-muted-foreground hover:text-foreground')}><I className="size-4" /></button>)}
          </div>
          {can('ai:run') && <Button variant="primary" onClick={find} loading={finding}><Search />{t('Look for new opportunities')}</Button>}
        </>} />
      <SectionGuide section="opportunities" />
      <Tabs className="mb-6" value={view} onValueChange={(v) => setSp((p) => { p.set('view', v); return p; })} items={[
        { value: 'open', label: t('To review'), count: count('open') }, { value: 'planned', label: t('Being worked on'), count: count('planned') },
        { value: 'done', label: t('Completed'), count: count('done') }, { value: 'saved', label: t('Saved'), count: count('saved') }, { value: 'dismissed', label: t('Dismissed') },
      ]} />
      {loading ? <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-56" />)}</div>
        : layout === 'table' ? <DataTable stateKey="opps" columns={cols} data={list} error={error} exportName="opportunities" searchPlaceholder="Search opportunities" onRowClick={(r) => nav(`/opportunities/${r.id}`)}
          filters={[{ id: 'category', label: 'Area', options: [...new Set((data ?? []).map((o) => o.category))].map((c) => ({ value: c, label: c.replace(/_/g, ' ') })) }, { id: 'effort', label: 'Effort', advanced: true, options: ['low', 'medium', 'high'].map((v) => ({ value: v, label: v })) }]}
          empty={<Empty view={view} />} />
          : list.length ? <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{list.map((o, i) => <OpportunityCard key={o.id} o={o} to={`/opportunities/${o.id}`} lead={view === 'open' && i === 0} />)}</div> : <Empty view={view} />}
    </div>
  );
}

function Empty({ view }: { view: string }) {
  const t = useT();
  return view === 'open'
    ? <EmptyState icon={<Sprout />} title={t('No opportunities to review')} description={t('New ones are looked for each time data is added. More months of sales, product costs and customer names give the analysis more to work with.')} />
    : <EmptyState compact title={t('Nothing here')} description={t('Opportunities move here as you act on them.')} />;
}

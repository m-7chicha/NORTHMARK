import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { ColumnDef } from '@tanstack/react-table';
import { Download, Play, Plus, RotateCcw, Send, ShieldCheck, X } from 'lucide-react';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { KIND_LABEL, PrepareDialog } from '../app/prepare';
import { DataTable } from '../design-system/data-table';
import { Alert, Badge, Button, Details, Drawer, Skeleton, Tabs } from '../design-system/primitives';
import { ApprovalGate, ChangeList, EmptyState, PageHeader, StatusBadge } from '../design-system/patterns';

const RISK = ['Read only', 'Analysis', 'Prepares a draft', 'Changes internal records', 'Acts outside the platform'];

export default function Execution() {
  const t = useT();
  const [sp, setSp] = useSearchParams();
  const { counters, can } = useSession();
  const tab = sp.get('tab') ?? (sp.get('action') ? 'actions' : 'approvals');
  return (
    <div>
      <PageHeader title={t('Approvals')} description={t('Important changes wait here for a decision. Each request shows exactly what will happen, what it affects and the consequences. Preparing and running an action are separate permissions.')} />
      <Tabs className="mb-6" value={tab} onValueChange={(v) => setSp({ tab: v })} items={[{ value: 'approvals', label: t('Decisions'), count: counters.approvals }, { value: 'actions', label: t('Prepared actions') }]} />
      {tab === 'approvals' ? <Approvals /> : can('execution:read') ? <Actions /> : <Alert tone="info">{t('You do not have access to prepared actions.')}</Alert>}
    </div>
  );
}

function Approvals() {
  const t = useT();
  const { can, fmt, notify, advanced, refreshCounters } = useSession();
  const [status, setStatus] = useState('pending');
  const { data, loading, error, reload } = useApi<any[]>(`/approvals?limit=200${status ? `&status=${status}` : ''}`, [status]);
  const [open, setOpen] = useState<any>(null);
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label={t('Show')}>
        {[['pending', 'Waiting'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['', 'All']].map(([v, l]) => (
          <Button key={v} size="sm" variant={status === v ? 'primary' : 'secondary'} onClick={() => setStatus(v)} aria-pressed={status === v}>{t(l)}</Button>
        ))}
      </div>
      {loading ? <Skeleton className="h-40" /> : error ? <Alert tone="critical">{(error as Error).message}</Alert> : data?.length ? (
        <ul className="grid gap-3">{data.map((a) => (
          <li key={a.id}><button onClick={() => setOpen(a)} className={`grid grid-cols-1 w-full cursor-pointer gap-3 rounded-lg border border-border border-s-[3px] bg-surface p-4 text-start transition-colors hover:bg-surface-secondary/60 ${a.status !== 'pending' ? 'border-s-border-strong' : a.risk_level >= 4 ? 'border-s-critical' : a.risk_level === 3 ? 'border-s-warning' : 'border-s-info'} sm:grid-cols-[1fr_auto] sm:items-center`}>
            <span className="grid gap-1.5"><span className="font-semibold">{a.summary}</span>
              <span className="flex flex-wrap items-center gap-2 text-[0.8125rem] text-muted-foreground"><Badge tone={a.risk_level >= 4 ? 'critical' : a.risk_level === 3 ? 'warning' : 'info'} icon={false}>{t(RISK[a.risk_level])}</Badge>{t('Requested by')} {a.requested_by_name ?? t('AI assistant')} · {fmt.dateTime(a.created_at)}</span></span>
            <span className="flex items-center gap-2"><StatusBadge kind="approval" value={a.status} />{a.status === 'pending' && <span className="text-sm font-medium text-primary-text">{t('Review')}</span>}</span>
          </button></li>
        ))}</ul>
      ) : <EmptyState icon={<ShieldCheck />} title={status === 'pending' ? t('Nothing is waiting for a decision') : t('Nothing here')} description={t('When a plan or an important action needs approval, it appears here with everything you need to decide.')} />}
      <Drawer open={!!open} onOpenChange={(o) => !o && setOpen(null)} title={open?.summary ?? ''} description={t('Read what will happen before deciding. Your decision applies to exactly this content.')}>
        {open && <ApprovalGate a={open} advanced={advanced} canDecide={can(open.subject_type === 'strategy' ? 'strategies:approve' : 'execution:approve')}
          onDecide={async (d) => { await api(`/approvals/${open.id}/decision`, { body: { ...d, payloadHash: open.payload_hash } }); notify(t(d.decision === 'approve' ? 'Approved' : 'Rejected')); setOpen(null); reload(); refreshCounters(); }} />}
      </Drawer>
    </div>
  );
}

function Actions() {
  const t = useT();
  const [sp, setSp] = useSearchParams();
  const { can, fmt } = useSession();
  const { data, loading, error, reload } = useApi<any[]>('/execution/actions?limit=200');
  const [prep, setPrep] = useState(false);
  const openId = sp.get('action');
  const cols = useMemo<ColumnDef<any>[]>(() => [
    { accessorKey: 'title', header: 'Action', size: 300, cell: ({ row: r }) => <span className="font-medium">{r.original.title}</span> },
    { accessorKey: 'kind', header: 'Type', size: 200, cell: ({ getValue }) => t(KIND_LABEL[getValue<any>() as string]?.label ?? String(getValue<any>())) },
    { accessorKey: 'risk_level', header: 'Impact', size: 180, cell: ({ row: r }) => <Badge tone={r.original.risk_level >= 4 ? 'critical' : r.original.risk_level === 3 ? 'warning' : 'info'} icon={false}>{t(RISK[r.original.risk_level])}</Badge> },
    { accessorKey: 'status', header: 'Status', size: 160, cell: ({ row: r }) => <StatusBadge kind="action" value={r.original.status} /> },
    { id: 'by', header: 'Prepared by', size: 120, cell: ({ row: r }) => t(r.original.prepared_by_ai_job_id ? 'AI assistant' : 'A person') },
    { accessorKey: 'created_at', header: 'Prepared', size: 160, cell: ({ getValue }) => <span className="num text-sm text-muted-foreground">{fmt.dateTime(getValue<any>())}</span> },
  ], [t, fmt]);
  return (
    <>
      <DataTable stateKey="actions" columns={cols} data={data} loading={loading} error={error} exportName="actions" searchPlaceholder="Search actions" onRowClick={(r) => setSp({ tab: 'actions', action: r.id })}
        toolbar={can('execution:prepare') && <Button variant="primary" onClick={() => setPrep(true)}><Plus />{t('Prepare an action')}</Button>}
        filters={[{ id: 'status', label: 'Status', options: [['prepared', 'Prepared'], ['pending_approval', 'Waiting for approval'], ['approved', 'Ready to run'], ['completed', 'Done'], ['failed', 'Failed'], ['cancelled', 'Cancelled']].map(([value, label]) => ({ value, label })) }]}
        empty={<EmptyState icon={<Play />} title={t('No prepared actions')} description={t('Prepare customer lists, price changes or tasks from an opportunity or a strategy, or start one here. Nothing runs until it is reviewed.')} />} />
      {openId && <ActionDrawer id={openId} onClose={() => { setSp({ tab: 'actions' }); reload(); }} />}
      {prep && <PrepareDialog open onClose={(c) => { setPrep(false); if (c) reload(); }} />}
    </>
  );
}

function ActionDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const t = useT();
  const { can, fmt, notify, advanced, refreshCounters } = useSession();
  const { data: a, reload } = useApi<any>(`/execution/actions/${id}`);
  const [busy, setBusy] = useState<string | null>(null);
  const run = (p: string, msg: string, confirmText?: string) => async () => {
    if (confirmText && !confirm(t(confirmText))) return;
    setBusy(p);
    try { const r = await api(`/execution/actions/${id}/${p}`, { body: {} }); notify(t(r?.status === 'failed' ? 'The action failed — see the details' : msg), r?.status === 'failed' ? 'error' : 'success'); reload(); refreshCounters(); } catch (e) { notify((e as Error).message, 'error'); } finally { setBusy(null); }
  };
  const csv = () => {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const out = ['name,email,phone', ...a.result.rows.map((r: any) => [r.name, r.email, r.phone].map(esc).join(','))].join('\n');
    const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([out], { type: 'text/csv' })); link.download = `${a.result.list.replace(/[^\w-]+/g, '_').slice(0, 60)}.csv`; link.click(); URL.revokeObjectURL(link.href);
  };
  return (
    <Drawer open onOpenChange={(o) => !o && onClose()} title={a?.title ?? t('Action')} description={a && t(KIND_LABEL[a.kind]?.hint ?? '')}
      footer={a && <>
        {a.status === 'prepared' && can('execution:prepare') && <Button variant="primary" loading={busy === 'submit'} onClick={run('submit', 'Sent on — it either runs now or waits for approval')}><Send />{t('Submit')}</Button>}
        {a.status === 'approved' && can('execution:execute') && <Button variant="primary" loading={busy === 'execute'} onClick={run('execute', 'Done', 'Run this exact action now?')}><Play />{t('Run it now')}</Button>}
        {a.status === 'completed' && a.rollback && can('execution:execute') && <Button variant="danger-outline" loading={busy === 'rollback'} onClick={run('rollback', 'Undone', 'Undo this action?')}><RotateCcw />{t('Undo')}</Button>}
        {['prepared', 'pending_approval', 'approved'].includes(a.status) && can('execution:prepare') && <Button variant="ghost" onClick={run('cancel', 'Cancelled')}><X />{t('Cancel action')}</Button>}
      </>}>
      {!a ? <Skeleton className="h-48" /> : <div className="grid gap-5">
        <div className="flex flex-wrap gap-2"><StatusBadge kind="action" value={a.status} /><Badge tone={a.risk_level >= 4 ? 'critical' : a.risk_level === 3 ? 'warning' : 'info'} icon={false}>{t(RISK[a.risk_level])}</Badge>{a.irreversible && <Badge tone="critical">{t('Cannot be undone')}</Badge>}</div>
        <Details items={[[t('What it affects'), a.preview.target], [t('What will happen'), a.preview.consequences], [t('Scope'), a.preview.scope], [t('Prepared'), fmt.dateTime(a.created_at)], [t('Run'), fmt.dateTime(a.executed_at)]]} />
        <div><p className="mb-2 text-sm font-semibold">{t('Exact changes')}</p><div className="rounded-lg border border-border bg-surface-secondary p-4"><ChangeList value={a.preview.changes} /></div></div>
        {a.status === 'pending_approval' && <Alert tone="warning">{t('Waiting for a decision in Decisions.')}</Alert>}
        {a.error && <Alert tone="critical" title={t('It did not work')}>{a.error}</Alert>}
        {a.result?.rows && <Alert tone="success" title={`${a.result.customers} ${t('customers in the list')}`} action={<Button size="sm" onClick={csv}><Download />{t('Download')}</Button>}>{a.result.withEmail} {t('have an email address.')}</Alert>}
        {a.result && !a.result.rows && <div><p className="mb-2 text-sm font-semibold">{t('Result')}</p><div className="rounded-lg border border-border p-4"><ChangeList value={a.result} /></div></div>}
        {a.provider_confirmation && <div><p className="mb-2 text-sm font-semibold">{t('Confirmation from the platform')}</p><div className="rounded-lg border border-border p-4"><ChangeList value={a.provider_confirmation} /></div></div>}
        {advanced && <p className="break-all font-mono text-xs text-muted-foreground">{t('Content fingerprint')}: {a.payload_hash}</p>}
      </div>}
    </Drawer>
  );
}

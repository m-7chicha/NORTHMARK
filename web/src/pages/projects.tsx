import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { ColumnDef } from '@tanstack/react-table';
import { CheckCircle2, FolderKanban, Plus } from 'lucide-react';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { DataTable } from '../design-system/data-table';
import { Alert, Badge, Button, Card, CardBody, CardHeader, Details, Dialog, Field, Input, Select, Skeleton, Textarea, Menu } from '../design-system/primitives';
import { EmptyState, PageHeader, Section, StatusBadge } from '../design-system/patterns';
import { Stat, today, useMoney, FigureRow } from './ops/kit';

export default function Projects() {
  const t = useT();
  const nav = useNavigate();
  const money = useMoney();
  const { can, fmt } = useSession();
  const { data, loading, error, reload } = useApi<any[]>('/projects');
  const [open, setOpen] = useState(false);
  const active = (data ?? []).filter((p) => p.status === 'active');
  const cols = useMemo<ColumnDef<any>[]>(() => [
    { accessorKey: 'name', header: 'Project', size: 280, cell: ({ row: r }) => <span className="grid"><span className="font-medium">{r.original.name}</span><span className="text-xs text-muted-foreground">{r.original.customer ?? t('Internal')} · {r.original.manager ?? '—'}</span></span> },
    { accessorKey: 'status', header: 'Status', size: 120, cell: ({ getValue }) => <StatusBadge kind="project" value={getValue<any>()} /> },
    { accessorKey: 'schedule', header: 'Schedule', size: 150, cell: ({ getValue }) => <StatusBadge kind="schedule" value={getValue<any>()} /> },
    { accessorKey: 'progressPct', header: 'Progress', size: 100, cell: ({ getValue }) => <span className="num">{getValue<any>() ?? '—'}%</span> },
    { accessorKey: 'due_on', header: 'Due', size: 110, cell: ({ getValue }) => <span className="num">{fmt.date(getValue<any>())}</span> },
    { accessorKey: 'contract_value', header: 'Value', size: 120, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{money(getValue<any>())}</span> },
    { id: 'margin', header: 'Margin planned → forecast', size: 190, accessorFn: (r) => r.forecastMarginPct, cell: ({ row: r }) => <span className="num">{r.original.plannedMarginPct ?? '—'}% → <span className={(r.original.marginErosionPts ?? 0) >= 5 ? 'font-semibold text-critical-text' : ''}>{r.original.forecastMarginPct ?? '—'}%</span></span> },
    { accessorKey: 'blocker', header: 'Blocker', size: 220, cell: ({ getValue }) => getValue<any>() ? <span className="text-sm text-warning-text">{getValue<any>()}</span> : '' },
  ], [t, fmt, money]);
  return (
    <div>
      <PageHeader title={t('Projects & Operations')} description={t('Delivery dates, blockers, costs and margins for every project. Forecast cost = cost so far + the estimated cost of the milestones not yet done.')}
        actions={can('projects:write') && <Button variant="primary" onClick={() => setOpen(true)}><Plus />{t('New project')}</Button>} />
      {data && <FigureRow className="mb-6">
        <Stat label={t('Active projects')} value={active.length} /><Stat label={t('Behind schedule')} value={active.filter((p) => p.schedule === 'late').length} tone="critical" />
        <Stat label={t('Margin eroding (5+ points)')} value={active.filter((p) => (p.marginErosionPts ?? 0) >= 5).length} tone="warning" /><Stat label={t('Value in progress')} value={money(active.reduce((s, p) => s + p.contract_value, 0))} />
      </FigureRow>}
      <DataTable stateKey="prj" columns={cols} data={data ?? undefined} loading={loading} error={error} exportName="projects" searchPlaceholder="Search projects" onRowClick={(r) => nav(`/projects/${r.id}`)}
        filters={[{ id: 'status', label: 'Status', options: ['planned', 'active', 'on_hold', 'completed', 'cancelled'].map((v) => ({ value: v, label: v.replace('_', ' ') })) }, { id: 'schedule', label: 'Schedule', options: [['on_track', 'On track'], ['late', 'Behind schedule'], ['blocked', 'Blocked'], ['done', 'Done']].map(([value, label]) => ({ value, label })) }]}
        empty={<EmptyState icon={<FolderKanban />} title={t('No projects')} description={t('Create projects for client work to follow delivery, costs and margin.')} />} />
      {open && <ProjectDialog onClose={(c) => { setOpen(false); if (c) reload(); }} />}
    </div>
  );
}

function ProjectDialog({ onClose }: { onClose: (c?: boolean) => void }) {
  const t = useT();
  const { notify } = useSession();
  const clients = useApi<any[]>('/customers');
  const services = useApi<any[]>('/services');
  const staff = useApi<any[]>('/employees');
  const [f, setF] = useState({ name: '', customerId: '', serviceId: '', managerEmployeeId: '', contractValue: '', estimatedCost: '', startsOn: today(), dueOn: '', status: 'active' });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={t('New project')} footer={<><Button variant="ghost" onClick={() => onClose()}>{t('Cancel')}</Button><Button variant="primary" disabled={!f.name.trim()} onClick={async () => {
      try { await api('/projects', { body: { ...f, customerId: f.customerId || null, serviceId: f.serviceId || null, managerEmployeeId: f.managerEmployeeId || null, contractValue: Number(f.contractValue) || 0, estimatedCost: Number(f.estimatedCost) || 0, dueOn: f.dueOn || null } }); notify(t('Project created')); onClose(true); } catch (e) { notify((e as Error).message, 'error'); }
    }}>{t('Save')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Name')} required className="sm:col-span-2"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label={t('Client')}><Select value={f.customerId} onChange={(e) => setF({ ...f, customerId: e.target.value })}><option value="">{t('Internal')}</option>{clients.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
        <Field label={t('Service')}><Select value={f.serviceId} onChange={(e) => setF({ ...f, serviceId: e.target.value })}><option value="">—</option>{services.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
        <Field label={t('Project manager')}><Select value={f.managerEmployeeId} onChange={(e) => setF({ ...f, managerEmployeeId: e.target.value })}><option value="">—</option>{staff.data?.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}</Select></Field>
        <Field label={t('Status')}><Select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="planned">{t('Planned')}</option><option value="active">{t('In progress')}</option></Select></Field>
        <Field label={t('Contract value')}><Input inputMode="decimal" value={f.contractValue} onChange={(e) => setF({ ...f, contractValue: e.target.value })} /></Field>
        <Field label={t('Estimated cost')}><Input inputMode="decimal" value={f.estimatedCost} onChange={(e) => setF({ ...f, estimatedCost: e.target.value })} /></Field>
        <Field label={t('Start')}><Input type="date" value={f.startsOn} onChange={(e) => setF({ ...f, startsOn: e.target.value })} /></Field>
        <Field label={t('Due')}><Input type="date" value={f.dueOn} onChange={(e) => setF({ ...f, dueOn: e.target.value })} /></Field>
      </div>
    </Dialog>
  );
}

export function ProjectDetail() {
  const { id } = useParams();
  const t = useT();
  const money = useMoney();
  const { can, fmt, notify } = useSession();
  const { data, loading, error, reload } = useApi<any>(`/projects/${id}`);
  const [dlg, setDlg] = useState<null | 'milestone' | 'cost' | 'complete' | 'blocker'>(null);
  if (loading && !data) return <Skeleton className="h-72" />;
  if (error || !data) return <EmptyState title={t('This project could not be found')} description={error?.message ?? ''} />;
  const p = data.project;
  const w = can('projects:write');
  return (
    <div>
      <PageHeader back={{ to: '/projects', label: 'Projects' }} title={p.name} meta={<><StatusBadge kind="project" value={p.status} /><StatusBadge kind="schedule" value={p.schedule} /><span>{p.customer ?? t('Internal')}</span><span>{p.manager}</span></>}
        actions={w && p.status !== 'completed' && <><Menu asButton label={t('More')} items={[{ label: t(p.blocker ? 'Update blocker' : 'Report a blocker'), onSelect: () => setDlg('blocker') }, { label: t('Record a cost'), icon: <Plus />, onSelect: () => setDlg('cost') }]} trigger={<>{t('More')}</>} /><Button variant="primary" onClick={() => setDlg('complete')}><CheckCircle2 />{t('Mark completed')}</Button></>} />
      {p.blocker && <Alert tone="warning" className="mb-6" title={t('Blocked')}>{p.blocker}{p.dependency_supplier && ` · ${t('depends on')} ${p.dependency_supplier}`}</Alert>}
      <FigureRow className="mb-6">
        <Stat label={t('Contract value')} value={money(p.contract_value)} hint={`${t('invoiced')} ${money(p.invoiced)}`} />
        <Stat label={t('Estimated cost')} value={money(p.estimated_cost)} /><Stat label={t('Cost so far')} value={money(p.actual_cost)} hint={`${p.progressPct ?? '—'}% ${t('of milestones done')}`} />
        <Stat label={t('Forecast cost')} value={money(p.forecastCost)} tone={p.forecastCost > p.estimated_cost * 1.05 ? 'critical' : undefined} />
        <Stat label={t('Margin planned → forecast')} value={`${p.plannedMarginPct ?? '—'}% → ${p.forecastMarginPct ?? '—'}%`} tone={(p.marginErosionPts ?? 0) >= 5 ? 'critical' : undefined} />
      </FigureRow>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card><CardHeader title={t('Milestones')} actions={w && <Button size="sm" variant="ghost" onClick={() => setDlg('milestone')}><Plus />{t('Add')}</Button>} /><CardBody>
          {data.milestones.length ? <ul className="grid gap-2">{data.milestones.map((m: any) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm">
              <span className="grid"><span className="font-medium">{m.name}</span><span className="text-xs text-muted-foreground">{t('due')} {fmt.date(m.due_on)}{m.completed_on ? ` · ${t('done')} ${fmt.date(m.completed_on)}` : ''}</span></span>
              {m.completed_on ? <Badge tone="success" icon={false}>{t('Done')}</Badge> : new Date(m.due_on) < new Date() ? <Badge tone="critical" icon={false}>{t('Late')}</Badge> : null}
              {w && !m.completed_on && <Button size="sm" variant="ghost" onClick={async () => { const ev = prompt(t('Evidence: what was delivered and where it is recorded?')); if (!ev) return; try { await api(`/projects/milestones/${m.id}/complete`, { body: { evidence: ev } }); reload(); } catch (e) { notify((e as Error).message, 'error'); } }}>{t('Complete')}</Button>}
            </li>))}</ul> : <p className="text-sm text-muted-foreground">{t('No milestones. Add them to measure progress.')}</p>}
        </CardBody></Card>
        <Card><CardHeader title={t('Costs')} /><CardBody>{data.costs.length ? <Details items={data.costs.map((c: any) => [`${fmt.date(c.incurred_on)} · ${t(c.kind)}`, `${money(c.amount)}${c.description ? ` · ${c.description}` : ''}${c.supplier ? ` · ${c.supplier}` : ''}`])} /> : <p className="text-sm text-muted-foreground">{t('No costs recorded.')}</p>}
          {data.purchases.length > 0 && <div className="mt-4"><p className="mb-1 text-sm font-semibold">{t('Purchases for this project')}</p><Details items={data.purchases.map((x: any) => [`${x.supplier}${x.reference ? ` · ${x.reference}` : ''}`, `${money(x.total)} · ${t(x.status)}`])} /></div>}</CardBody></Card>
      </div>
      <Section title={t('Tasks')}>{data.tasks.length ? <Details items={data.tasks.map((x: any) => [<Link key={x.id} to={`/work/tasks/${x.id}`}>{x.title}</Link>, <span key="s" className="flex flex-wrap items-center gap-2"><StatusBadge kind="task" value={x.status} />{x.assignee}{x.due_at ? ` · ${fmt.date(x.due_at)}` : ''}</span>])} /> : <p className="text-sm text-muted-foreground">{t('No tasks linked.')}</p>}</Section>
      {data.invoices.length > 0 && <Section title={t('Invoices')}><Details items={data.invoices.map((i: any) => [`${i.number} · ${fmt.date(i.issued_on)}`, `${money(i.amount)} · ${t('paid')} ${money(i.paid)} · ${t(i.status)}`])} /></Section>}
      {p.completion_evidence && <Section title={t('Completion evidence')}><p className="text-sm">{p.completion_evidence}</p></Section>}
      {dlg === 'milestone' && <SimpleForm title={t('Add a milestone')} fields={[['name', t('Milestone'), 'text'], ['dueOn', t('Due'), 'date']]} onSubmit={(v) => api(`/projects/${p.id}/milestones`, { body: v })} onClose={(c) => { setDlg(null); if (c) reload(); }} />}
      {dlg === 'cost' && <SimpleForm title={t('Record a cost')} fields={[['kind', t('Type'), ['labour', 'materials', 'subcontract', 'travel', 'other']], ['amount', t('Amount'), 'number'], ['incurredOn', t('Date'), 'date'], ['description', t('Description'), 'text']]} onSubmit={(v) => api(`/projects/${p.id}/costs`, { body: { ...v, amount: Number(v.amount) } })} onClose={(c) => { setDlg(null); if (c) reload(); }} />}
      {dlg === 'complete' && <SimpleForm title={t('Mark the project completed')} fields={[['completionEvidence', t('Completion evidence (what was delivered, where it is recorded)'), 'textarea']]} onSubmit={(v) => api(`/projects/${p.id}`, { method: 'PATCH', body: { status: 'completed', ...v } })} onClose={(c) => { setDlg(null); if (c) reload(); }} />}
      {dlg === 'blocker' && <SimpleForm title={t('Blocker')} fields={[['blocker', t('What is blocking the project? Leave empty to clear.'), 'textarea']]} optional onSubmit={(v) => api(`/projects/${p.id}`, { method: 'PATCH', body: { blocker: v.blocker || null } })} onClose={(c) => { setDlg(null); if (c) reload(); }} />}
    </div>
  );
}

export function SimpleForm({ title, fields, onSubmit, onClose, optional }: { title: string; fields: [string, string, 'text' | 'date' | 'number' | 'textarea' | string[]][]; onSubmit: (v: Record<string, string>) => Promise<unknown>; onClose: (c?: boolean) => void; optional?: boolean }) {
  const t = useT();
  const { notify } = useSession();
  const [v, setV] = useState<Record<string, string>>(Object.fromEntries(fields.map(([k, , type]) => [k, Array.isArray(type) ? type[0] : type === 'date' ? today() : ''])));
  const ok = optional || fields.every(([k]) => v[k] !== '' || k === 'description');
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={title} footer={<><Button variant="ghost" onClick={() => onClose()}>{t('Cancel')}</Button><Button variant="primary" disabled={!ok} onClick={async () => { try { await onSubmit(v); notify(t('Saved')); onClose(true); } catch (e) { notify((e as Error).message, 'error'); } }}>{t('Save')}</Button></>}>
      <div className="grid gap-4">{fields.map(([k, label, type]) => (
        <Field key={k} label={label}>{Array.isArray(type) ? <Select value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })}>{type.map((o) => <option key={o} value={o}>{t(o)}</option>)}</Select>
          : type === 'textarea' ? <Textarea value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} /> : <Input type={type === 'number' ? 'text' : type} inputMode={type === 'number' ? 'decimal' : undefined} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />}</Field>))}</div>
    </Dialog>
  );
}

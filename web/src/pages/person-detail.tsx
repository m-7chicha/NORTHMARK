import { useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import type { ColumnDef } from '@tanstack/react-table';
import { api, useApi } from '../api';
import { FigureRow, Stat } from './ops/kit';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { DataTable } from '../design-system/data-table';
import { Badge, Button, Card, CardBody, CardHeader, Details, Field, Input, Select, Skeleton, Textarea } from '../design-system/primitives';
import { EmptyState, KpiCard, PageHeader, Section, StatusBadge } from '../design-system/patterns';

export default function PersonDetail() {
  const { id } = useParams();
  const t = useT();
  const nav = useNavigate();
  const { can, fmt, notify } = useSession();
  const { data: e, error, loading, reload } = useApi<any>(`/employees/${id}`);
  const depts = useApi<any[]>('/departments');
  const all = useApi<any[]>(can('team:read') ? '/employees' : null);
  const f = useForm<Record<string, string>>({ values: e ? { fullName: e.full_name, jobTitle: e.job_title ?? '', email: e.email ?? '', phone: e.phone ?? '', departmentId: e.department_id ?? '', managerId: e.manager_id ?? '', status: e.status, responsibilities: e.responsibilities ?? '' } : undefined });
  const cols = useMemo<ColumnDef<any>[]>(() => [
    { accessorKey: 'title', header: 'Task', size: 300 }, { accessorKey: 'status', header: 'Status', size: 150, cell: ({ row: r }) => <StatusBadge kind="task" value={r.original.status} /> },
    { accessorKey: 'due_at', header: 'Due', size: 140, cell: ({ getValue }) => <span className="num">{fmt.date(getValue<any>())}</span> }, { accessorKey: 'completed_at', header: 'Finished', size: 140, cell: ({ getValue }) => <span className="num">{fmt.date(getValue<any>())}</span> },
  ], [fmt]);
  if (loading && !e) return <Skeleton className="h-72" />;
  if (error || !e) return <EmptyState title={t('This person could not be found')} description={(error as Error)?.message ?? ''} />;
  const edit = can('team:write');
  const n = (s: string) => e.tasks.filter((x: any) => x.status === s).length;
  return (
    <div>
      <PageHeader back={{ to: '/work?tab=people', label: 'People' }} title={e.full_name} meta={<><span>{e.job_title ?? t('No role set')}</span>{e.department && <span>{e.department}</span>}<StatusBadge kind="employee" value={e.status} /></>}
        actions={edit && <Button variant="danger-outline" onClick={async () => { if (!confirm(t('Archive this person? Their history is kept.'))) return; await api(`/employees/${id}`, { method: 'DELETE' }); notify(t('Archived')); nav('/work?tab=people'); }}>{t('Archive')}</Button>} />
      <FigureRow className="mb-6">
        <Stat label={t('Tasks given')} value={e.tasks.length} /><Stat label={t('Done')} value={n('completed')} /><Stat label={t('Late now')} value={n('overdue')} tone={n('overdue') ? 'warning' : undefined} /><Stat label={t('Missed')} value={e.tasks.filter((x: any) => x.missed_at).length} tone={e.tasks.some((x: any) => x.missed_at) ? 'critical' : undefined} />
      </FigureRow>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card><CardHeader title={t('Profile')} actions={edit && <Button size="sm" variant="primary" disabled={!f.formState.isDirty} loading={f.formState.isSubmitting} onClick={f.handleSubmit(async (v) => {
          await api(`/employees/${id}`, { method: 'PATCH', body: { fullName: v.fullName, jobTitle: v.jobTitle || null, departmentId: v.departmentId || null, managerId: v.managerId || null, status: v.status, responsibilities: v.responsibilities || null, ...(e.email !== null || v.email ? { email: v.email || null, phone: v.phone || null } : {}) } });
          notify(t('Saved')); reload();
        })}>{t('Save')}</Button>} />
          <CardBody>{edit ? <form className="grid grid-cols-1 gap-4 sm:grid-cols-2" onSubmit={(x) => x.preventDefault()}>
            <Field label={t('Full name')}><Input {...f.register('fullName')} /></Field><Field label={t('Role')}><Input {...f.register('jobTitle')} /></Field>
            {e.email !== null && <><Field label={t('Email')}><Input {...f.register('email')} /></Field><Field label={t('Phone')}><Input {...f.register('phone')} /></Field></>}
            <Field label={t('Department')}><Select {...f.register('departmentId')}><option value="">—</option>{depts.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></Field>
            <Field label={t('Manager')}><Select {...f.register('managerId')}><option value="">—</option>{all.data?.filter((x) => x.id !== e.id).map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}</Select></Field>
            <Field label={t('Status')}><Select {...f.register('status')}><option value="active">{t('Active')}</option><option value="on_leave">{t('On leave')}</option><option value="inactive">{t('Inactive')}</option></Select></Field>
            <Field label={t('Responsibilities')} className="sm:col-span-2"><Textarea {...f.register('responsibilities')} /></Field>
          </form> : <Details items={[[t('Role'), e.job_title], [t('Department'), e.department], [t('Manager'), e.manager_name], [t('Responsibilities'), e.responsibilities]]} />}</CardBody></Card>
        <Card><CardHeader title={t('Accountability notices')} /><CardBody>
          {e.warnings.length ? <ul className="grid gap-2">{e.warnings.map((w: any) => <li key={w.id}><Link to={`/work/warnings/${w.id}`} className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm no-underline"><Badge tone={w.level === 'red' ? 'critical' : 'warning'}>{t(w.level === 'red' ? 'Red alert' : 'Orange notice')}</Badge><span className="num text-muted-foreground">{w.missed_count} {t('missed')} · {fmt.date(w.created_at)}</span><StatusBadge kind="warning" value={w.status} /></Link></li>)}</ul> : <p className="text-sm text-muted-foreground">{t('No notices.')}</p>}
          {e.approvedActions?.length > 0 && <div className="mt-5"><p className="text-sm font-semibold">{t('Decisions they made')}</p><ul className="mt-2 grid gap-1 text-sm">{e.approvedActions.map((a: any) => <li key={a.id}>{a.summary} · <span className="text-muted-foreground">{fmt.date(a.decided_at)}</span></li>)}</ul></div>}
        </CardBody></Card>
      </div>
      <Section title={t('Tasks')}><DataTable stateKey="ptasks" columns={cols} data={e.tasks} exportName="tasks" onRowClick={(r) => nav(`/work/tasks/${r.id}`)} empty={<p className="text-sm text-muted-foreground">{t('No tasks.')}</p>} /></Section>
      <Section title={t('Activity')} description={t('Changes to their tasks. Activity volume is not used to judge productivity.')}>
        <Card><CardBody><ol className="grid gap-2">{e.activity.slice(0, 40).map((a: any, i: number) => <li key={i} className="text-sm"><span className="text-muted-foreground">{fmt.dateTime(a.created_at)}</span> · {a.title} · {a.to_status ? <StatusBadge kind="task" value={a.to_status} /> : t(a.type)}</li>)}</ol>{!e.activity.length && <p className="text-sm text-muted-foreground">{t('No activity yet.')}</p>}</CardBody></Card>
      </Section>
    </div>
  );
}

import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { DndContext, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import type { ColumnDef } from '@tanstack/react-table';
import { useForm } from 'react-hook-form';
import { CalendarClock, ClipboardCheck, ListChecks, Plus, TriangleAlert, UserPlus } from 'lucide-react';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { cn } from '../design-system/cn';
import { DataTable } from '../design-system/data-table';
import { Alert, Badge, Button, Dialog, Field, Input, Select, Skeleton, Tabs, Textarea, Disclosure } from '../design-system/primitives';
import { EmptyState, PageHeader, StatusBadge } from '../design-system/patterns';

const COLUMNS = [
  { id: 'todo', label: 'To do', statuses: ['backlog', 'assigned', 'accepted'], target: 'accepted' },
  { id: 'doing', label: 'In progress', statuses: ['in_progress'], target: 'in_progress' },
  { id: 'blocked', label: 'Blocked', statuses: ['blocked'], target: 'blocked' },
  { id: 'late', label: 'Late', statuses: ['overdue', 'missed'], target: null },
  { id: 'review', label: 'Waiting for check', statuses: ['submitted_for_review'], target: 'submitted_for_review' },
  { id: 'done', label: 'Done', statuses: ['completed'], target: 'completed' },
] as const;
const PRIORITY_TONE = { low: 'neutral', medium: 'info', high: 'warning', critical: 'critical' } as const;

export default function Work() {
  const t = useT();
  const [sp, setSp] = useSearchParams();
  const { can } = useSession();
  const tab = sp.get('tab') ?? 'board';
  const tasks = useApi<any[]>('/tasks?limit=200');
  const [create, setCreate] = useState(false);
  return (
    <div>
      <PageHeader title={t('Tasks & Team')} description={t('Who is doing what, what is late or blocked, and how the team is keeping up. Accountability notices follow clear, configurable rules — never an AI judgement.')}
        actions={<>
          {can('tasks:manage') && <Button variant="secondary" onClick={async () => { await api('/accountability/evaluate', { body: {} }); tasks.reload(); }}><CalendarClock />{t('Check deadlines now')}</Button>}
          {can('tasks:write') && <Button variant="primary" onClick={() => setCreate(true)}><Plus />{t('New task')}</Button>}
        </>} />
      <Tabs className="mb-6" value={tab} onValueChange={(v) => setSp({ tab: v })} items={[
        { value: 'board', label: t('Board') }, { value: 'list', label: t('List') },
        ...(can('team:read') ? [{ value: 'people', label: t('People') }] : []), { value: 'accountability', label: t('Accountability') },
      ]} />
      {tab === 'board' && <Board tasks={tasks.data} loading={tasks.loading} reload={tasks.reload} />}
      {tab === 'list' && <TaskList tasks={tasks.data} loading={tasks.loading} error={tasks.error} />}
      {tab === 'people' && <People />}
      {tab === 'accountability' && <Accountability />}
      <NewTask open={create} onClose={(c) => { setCreate(false); if (c) tasks.reload(); }} />
    </div>
  );
}

function TaskCard({ task, overlay }: { task: any; overlay?: boolean }) {
  const t = useT();
  const nav = useNavigate();
  const { fmt } = useSession();
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: task.id, data: task });
  const late = task.due_at && new Date(task.due_at) < new Date() && !['completed', 'cancelled'].includes(task.status);
  return (
    <div ref={setNodeRef} {...listeners} {...attributes} style={transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined}
      onClick={() => !isDragging && nav(`/work/tasks/${task.id}`)} onKeyDown={(e) => { if (e.key === 'Enter') nav(`/work/tasks/${task.id}`); listeners?.onKeyDown?.(e); }}
      aria-roledescription={t('draggable task')} aria-label={`${task.title}. ${t('Press space to move, Enter to open.')}`}
      className={cn('grid cursor-grab touch-none gap-2 rounded-lg border border-border bg-surface p-3 text-start shadow-sm transition-shadow focus-visible:outline-2 focus-visible:outline-ring active:cursor-grabbing', isDragging && 'z-10 opacity-80 shadow-lg', overlay && 'shadow-lg')}>
      <p className="text-sm font-medium leading-snug">{task.title}{task.is_draft && <Badge tone="warning" className="ms-2">{t('Draft')}</Badge>}</p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span>{task.assignee ?? t('Unassigned')}</span>
        {task.due_at && <span className={cn('num inline-flex items-center gap-1', late && 'font-semibold text-warning-text')}><CalendarClock className="size-3" aria-hidden />{fmt.date(task.due_at)}</span>}
        {task.priority !== 'medium' && <Badge tone={PRIORITY_TONE[task.priority as keyof typeof PRIORITY_TONE]} icon={false}>{t(task.priority)}</Badge>}
      </div>
      {task.status === 'missed' && <Badge tone="critical">{t('Missed')}</Badge>}
    </div>
  );
}

function Column({ col, items }: { col: (typeof COLUMNS)[number]; items: any[] }) {
  const t = useT();
  const { setNodeRef, isOver } = useDroppable({ id: col.id, disabled: !col.target });
  return (
    <section ref={setNodeRef} aria-label={t(col.label)} className={cn('flex min-h-48 w-72 shrink-0 flex-col gap-3 rounded-xl border bg-surface-secondary/60 p-3 transition-colors lg:w-auto lg:min-w-0 lg:flex-1', isOver ? 'border-primary bg-primary-soft' : 'border-transparent')}>
      <header className="flex items-center justify-between px-1"><h3 className="text-sm font-semibold">{t(col.label)}</h3><span className="num rounded-full bg-surface px-2 text-xs text-muted-foreground">{items.length}</span></header>
      {items.map((task) => <TaskCard key={task.id} task={task} />)}
      {!items.length && <p className="px-1 text-xs text-muted-foreground">{col.target ? t('Drop a task here') : t('Nothing late')}</p>}
    </section>
  );
}

function Board({ tasks, loading, reload }: { tasks: any[] | null; loading: boolean; reload: () => void }) {
  const t = useT();
  const { notify } = useSession();
  const [mine, setMine] = useState(false);
  const [ask, setAsk] = useState<{ task: any; to: string } | null>(null);
  const [note, setNote] = useState('');
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));
  const { ws } = useSession();
  const list = (tasks ?? []).filter((x) => x.status !== 'cancelled' && (!mine || x.assignee_employee_id === ws.employeeId));
  const move = async (task: any, to: string, extra: Record<string, string> = {}) => {
    try { await api(`/tasks/${task.id}/status`, { body: { status: to, ...extra } }); notify(t('Task updated')); reload(); }
    catch (e) { notify((e as Error).message, 'error'); }
  };
  const onEnd = (e: DragEndEvent) => {
    const col = COLUMNS.find((c) => c.id === e.over?.id);
    const task = e.active.data.current;
    if (!col?.target || !task || (col.statuses as readonly string[]).includes(task.status)) return;
    if (col.target === 'blocked' || col.target === 'completed' || col.target === 'submitted_for_review') { setNote(''); setAsk({ task, to: col.target }); return; }
    move(task, col.target);
  };
  if (loading) return <div className="grid grid-cols-1 gap-4 lg:grid-cols-6">{COLUMNS.map((c) => <Skeleton key={c.id} className="h-64" />)}</div>;
  if (!tasks?.length) return <EmptyState icon={<ListChecks />} title={t('No tasks yet')} description={t('Tasks are created when a strategy starts, or you can add them yourself. Everyone sees their own tasks; managers see the whole team.')} />;
  return (
    <>
      <label className="mb-4 inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[var(--primary)]" checked={mine} onChange={(e) => setMine(e.target.checked)} />{t('Only my tasks')}</label>
      <DndContext sensors={sensors} onDragEnd={onEnd} accessibility={{ announcements: { onDragStart: ({ active }) => `${t('Picked up')} ${active.data.current?.title}`, onDragOver: ({ over }) => (over ? `${t('Over')} ${t(COLUMNS.find((c) => c.id === over.id)?.label ?? '')}` : ''), onDragEnd: ({ over }) => (over ? `${t('Dropped in')} ${t(COLUMNS.find((c) => c.id === over.id)?.label ?? '')}` : t('Cancelled')), onDragCancel: () => t('Cancelled') } }}>
        <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-4 lg:mx-0 lg:px-0">
          {COLUMNS.map((c) => <Column key={c.id} col={c} items={list.filter((x) => (c.statuses as readonly string[]).includes(x.status))} />)}
        </div>
      </DndContext>
      <p className="text-xs text-muted-foreground">{t('Tip: open a task to change its status without dragging.')}</p>
      <Dialog open={!!ask} onOpenChange={(o) => !o && setAsk(null)} title={t(ask?.to === 'blocked' ? 'What is blocking it?' : ask?.to === 'completed' ? 'What was delivered?' : 'Send for checking')}
        footer={<><Button variant="ghost" onClick={() => setAsk(null)}>{t('Cancel')}</Button><Button variant="primary" disabled={ask?.to === 'blocked' && note.trim().length < 2} onClick={async () => { if (ask) await move(ask.task, ask.to, ask.to === 'blocked' ? { blocker: note } : note ? { evidence: note } : {}); setAsk(null); }}>{t('Update task')}</Button></>}>
        <Field label={t(ask?.to === 'blocked' ? 'Describe the blocker' : 'Completion evidence (what was done, where to find it)')}><Textarea value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </Dialog>
    </>
  );
}

function TaskList({ tasks, loading, error }: { tasks: any[] | null; loading: boolean; error: unknown }) {
  const t = useT();
  const nav = useNavigate();
  const { fmt } = useSession();
  const cols = useMemo<ColumnDef<any>[]>(() => [
    { accessorKey: 'title', header: 'Task', size: 320, cell: ({ row: r }) => <span className="font-medium">{r.original.title}</span> },
    { accessorKey: 'assignee', header: 'Who', size: 170, cell: ({ getValue }) => getValue<any>() ?? <span className="text-muted-foreground">{t('Unassigned')}</span> },
    { accessorKey: 'status', header: 'Status', size: 160, cell: ({ row: r }) => <StatusBadge kind="task" value={r.original.status} /> },
    { accessorKey: 'priority', header: 'Priority', size: 110, cell: ({ getValue }) => <Badge tone={PRIORITY_TONE[getValue<any>() as keyof typeof PRIORITY_TONE]} icon={false}>{t(String(getValue<any>()))}</Badge> },
    { accessorKey: 'due_at', header: 'Due', size: 140, cell: ({ getValue }) => <span className="num">{fmt.date(getValue<any>())}</span> },
  ], [t, fmt]);
  return <DataTable stateKey="tasks" columns={cols} data={tasks} loading={loading} error={error} exportName="tasks" searchPlaceholder="Search tasks" onRowClick={(r) => nav(`/work/tasks/${r.id}`)}
    filters={[
      { id: 'status', label: 'Status', options: [['assigned', 'To do'], ['in_progress', 'In progress'], ['blocked', 'Blocked'], ['overdue', 'Overdue'], ['missed', 'Missed'], ['submitted_for_review', 'Waiting for check'], ['completed', 'Done'], ['cancelled', 'Cancelled']].map(([value, label]) => ({ value, label })) },
      { id: 'assignee', label: 'Who', options: [...new Set((tasks ?? []).map((x) => x.assignee).filter(Boolean))].map((v: any) => ({ value: v, label: v })) },
      { id: 'priority', label: 'Priority', advanced: true, options: ['low', 'medium', 'high', 'critical'].map((v) => ({ value: v, label: v })) },
    ]}
    groupable={[{ id: 'assignee', label: 'Who' }, { id: 'status', label: 'Status' }]}
    empty={<EmptyState compact title={t('No tasks')} description={t('Create a task or start a strategy.')} />} />;
}

function People() {
  const t = useT();
  const nav = useNavigate();
  const { can } = useSession();
  const { data, loading, error, reload } = useApi<any[]>('/employees');
  const depts = useApi<any[]>('/departments');
  const [add, setAdd] = useState(false);
  const f = useForm<Record<string, string>>();
  const cols = useMemo<ColumnDef<any>[]>(() => [
    { accessorKey: 'full_name', header: 'Name', size: 200, cell: ({ row: r }) => <span className="font-medium">{r.original.full_name}</span> },
    { accessorKey: 'job_title', header: 'Role', size: 160 }, { accessorKey: 'department', header: 'Department', size: 150 }, { accessorKey: 'manager_name', header: 'Manager', size: 160 },
    { accessorKey: 'open_tasks', header: 'Open', size: 80, cell: ({ getValue }) => <span className="num">{getValue<any>()}</span> },
    { accessorKey: 'overdue_tasks', header: 'Late', size: 80, cell: ({ getValue }) => <span className={cn('num', Number(getValue<any>()) > 0 && 'font-semibold text-warning-text')}>{getValue<any>()}</span> },
    { accessorKey: 'missed_tasks', header: 'Missed', size: 90, cell: ({ getValue }) => <span className="num">{getValue<any>()}</span> },
    { accessorKey: 'completed_tasks', header: 'Done', size: 80, cell: ({ getValue }) => <span className="num">{getValue<any>()}</span> },
    { accessorKey: 'warning_level', header: 'Notice', size: 110, cell: ({ getValue }) => getValue<any>() ? <Badge tone={getValue<any>() === 'red' ? 'critical' : 'warning'}>{t(getValue<any>() === 'red' ? 'Red' : 'Orange')}</Badge> : null },
    { accessorKey: 'status', header: 'Status', size: 110, cell: ({ getValue }) => <StatusBadge kind="employee" value={getValue<any>()} /> },
  ], [t]);
  return (
    <>
      <DataTable stateKey="people" columns={cols} data={data} loading={loading} error={error} exportName="team" searchPlaceholder="Search people" onRowClick={(r) => nav(`/work/people/${r.id}`)}
        toolbar={can('team:write') && <Button variant="primary" onClick={() => setAdd(true)}><UserPlus />{t('Add person')}</Button>}
        filters={[{ id: 'department', label: 'Department', options: [...new Set((data ?? []).map((x) => x.department).filter(Boolean))].map((v: any) => ({ value: v, label: v })) }, { id: 'status', label: 'Status', advanced: true, options: [['active', 'Active'], ['on_leave', 'On leave'], ['inactive', 'Inactive']].map(([value, label]) => ({ value, label })) }]}
        groupable={[{ id: 'department', label: 'Department' }]}
        empty={<EmptyState compact title={t('No team members yet')} description={t('Add the people who work in the business so tasks can be assigned to them.')} />} />
      <Dialog open={add} onOpenChange={setAdd} title={t('Add a person')} description={t('Adding someone here does not give them a login. Invite them from Administration if they should use the platform.')}
        footer={<><Button variant="ghost" onClick={() => setAdd(false)}>{t('Cancel')}</Button><Button variant="primary" loading={f.formState.isSubmitting} onClick={f.handleSubmit(async (v) => { await api('/employees', { body: { fullName: v.fullName, email: v.email || null, jobTitle: v.jobTitle || null, departmentId: v.departmentId || null, managerId: v.managerId || null } }); f.reset(); setAdd(false); reload(); })}>{t('Add')}</Button></>}>
        <form className="grid grid-cols-1 gap-4 sm:grid-cols-2" onSubmit={(e) => e.preventDefault()}>
          <Field label={t('Full name')}><Input {...f.register('fullName', { required: true })} /></Field>
          <Field label={t('Role')}><Input {...f.register('jobTitle')} /></Field>
          <Field label={t('Email')}><Input type="email" {...f.register('email')} /></Field>
          <Field label={t('Department')}><Select {...f.register('departmentId')}><option value="">—</option>{depts.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></Field>
          <Field label={t('Manager')}><Select {...f.register('managerId')}><option value="">—</option>{data?.map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}</Select></Field>
        </form>
      </Dialog>
    </>
  );
}

function Accountability() {
  const t = useT();
  const { can, fmt } = useSession();
  const { data, loading } = useApi<any[]>('/warnings?limit=200');
  const rules = useApi<any>(can('admin:read') ? '/admin/settings' : null);
  const r = rules.data?.settings?.accountability;
  return (
    <div className="grid gap-5">
      <Disclosure title={t('How notices work')}><div className="text-sm">
        {r ? <>{t('A task counts as missed when it is still open')} {r.graceHours} {t('hours after its due date. Over')} {r.periodDays} {t('days')}: <strong>{r.orangeAt}</strong> {t('missed tasks → orange notice to managers;')} <strong>{r.redAt}</strong> {t('→ red alert with a task report. Cancelled tasks never count.')}</> : t('Notices follow clear rules set by your administrator, based only on task dates and status.')}
        {' '}{t('The employee can add an explanation; only managers decide what happens next.')}
      </div></Disclosure>
      {loading ? <Skeleton className="h-40" /> : data?.length ? <ul className="grid gap-3">{data.map((w) => (
        <li key={w.id}><Link to={`/work/warnings/${w.id}`} className={cn('flex flex-wrap items-center gap-3 rounded-lg border border-border border-s-[3px] bg-surface p-4 no-underline hover:bg-surface-secondary/60', w.level === 'red' ? 'border-s-critical' : 'border-s-warning')}>
          <TriangleAlert className={cn('size-5', w.level === 'red' ? 'text-critical-text' : 'text-warning-text')} aria-hidden />
          <span className="min-w-0 flex-1"><span className="block font-semibold text-foreground">{w.full_name}</span><span className="num text-sm text-muted-foreground">{w.missed_count} {t('missed tasks')} · {fmt.date(w.period_start)} – {fmt.date(w.period_end)}</span></span>
          <Badge tone={w.level === 'red' ? 'critical' : 'warning'}>{t(w.level === 'red' ? 'Red alert' : 'Orange notice')}</Badge><StatusBadge kind="warning" value={w.status} />
        </Link></li>
      ))}</ul> : <EmptyState compact icon={<ClipboardCheck />} title={t('No notices')} description={t('Nobody has reached a notice threshold.')} />}
    </div>
  );
}

export function NewTask({ open, onClose }: { open: boolean; onClose: (created?: boolean) => void }) {
  const t = useT();
  const emps = useApi<any[]>(open ? '/employees' : null, [open]);
  const f = useForm<Record<string, string>>({ defaultValues: { priority: 'medium' } });
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()} title={t('New task')}
      footer={<><Button variant="ghost" onClick={() => onClose()}>{t('Cancel')}</Button><Button variant="primary" loading={f.formState.isSubmitting} onClick={f.handleSubmit(async (v) => { await api('/tasks', { body: { title: v.title, description: v.description || null, expectedOutcome: v.expectedOutcome || null, priority: v.priority, assigneeEmployeeId: v.assignee || null, dueAt: v.due ? new Date(v.due).toISOString() : null } }); f.reset({ priority: 'medium' }); onClose(true); })}>{t('Create task')}</Button></>}>
      <form className="grid gap-4" onSubmit={(e) => e.preventDefault()}>
        <Field label={t('What needs to be done?')}><Input {...f.register('title', { required: true, minLength: 2 })} /></Field>
        <Field label={t('Details')} hint={t('Optional')}><Textarea {...f.register('description')} /></Field>
        <Field label={t('What does “done” look like?')} hint={t('If set, the person adds proof when finishing.')}><Input {...f.register('expectedOutcome')} /></Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label={t('Who')}><Select {...f.register('assignee')}><option value="">{t('Not yet')}</option>{emps.data?.map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}</Select></Field>
          <Field label={t('Due')}><Input type="datetime-local" {...f.register('due')} /></Field>
          <Field label={t('Priority')}><Select {...f.register('priority')}>{['low', 'medium', 'high', 'critical'].map((p) => <option key={p} value={p}>{t(p)}</option>)}</Select></Field>
        </div>
      </form>
    </Dialog>
  );
}

import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { CalendarClock, Check, CircleCheck, Pause, Pencil, Play, Plus, Ruler, Send, Trash2, X } from 'lucide-react';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { PrepareDialog } from '../app/prepare';
import { Alert, Badge, Button, Card, CardBody, CardHeader, Details, Dialog, Drawer, Field, Input, Select, Skeleton, Textarea } from '../design-system/primitives';
import { ApprovalGate, EmptyState, GrowthPath, PageHeader, Section, StatusBadge } from '../design-system/patterns';
import { growthStage } from '../design-system/status';
import { KPIS } from './strategies';

export default function StrategyDetail() {
  const { id } = useParams();
  const t = useT();
  const { can, fmt, notify, advanced, ws, refreshCounters } = useSession();
  const { data: s, error, loading, reload } = useApi<any>(`/strategies/${id}`);
  const emps = useApi<any[]>(can('team:read') ? '/employees' : null);
  const [edit, setEdit] = useState(false);
  const [add, setAdd] = useState(false);
  const [prep, setPrep] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  if (loading && !s) return <div className="grid gap-4"><Skeleton className="h-10 w-2/3" /><Skeleton className="h-24" /><Skeleton className="h-96" /></div>;
  if (error || !s) return <EmptyState title={t('This strategy could not be found')} description={(error as Error)?.message ?? ''} />;
  const write = can('strategies:write');
  const draft = ['draft', 'awaiting_approval'].includes(s.status);
  const post = (p: string, msg: string) => async () => { setBusy(p); try { await api(`/strategies/${id}/${p}`, { body: {} }); notify(t(msg)); reload(); refreshCounters(); } catch (e) { notify((e as Error).message, 'error'); } finally { setBusy(null); } };
  const kpiName = t(KPIS.find(([k]) => k === s.kpi_key)?.[1] ?? '—');
  const latest = s.evaluations[0];
  return (
    <div>
      <PageHeader back={{ to: '/strategies', label: 'Growth Strategies' }} title={s.title}
        meta={<><StatusBadge kind="strategy" value={s.status} /><span className="num">{fmt.date(s.start_date)} – {fmt.date(s.end_date)}</span>{s.opportunity_id && <Link to={`/opportunities/${s.opportunity_id}`}>{t('From an opportunity')}</Link>}</>}
        actions={write && <>
          {s.status === 'draft' && <Button variant="primary" onClick={post('submit', 'Sent for approval')} loading={busy === 'submit'} disabled={s.problems.length > 0}><Send />{t('Ask for approval')}</Button>}
          {s.status === 'approved' && <Button variant="primary" onClick={post('start', 'Started — tasks were created and people notified')} loading={busy === 'start'}><Play />{t('Start: create the tasks')}</Button>}
          {s.status === 'in_progress' && <Button variant="secondary" onClick={post('pause', 'Paused')}><Pause />{t('Pause')}</Button>}
          {s.status === 'paused' && <Button variant="secondary" onClick={post('resume', 'Resumed')}><Play />{t('Resume')}</Button>}
          {['in_progress', 'paused'].includes(s.status) && <Button variant="secondary" onClick={post('complete', 'Marked as finished')}><CircleCheck />{t('Mark as finished')}</Button>}
          {['in_progress', 'completed', 'paused', 'evaluated'].includes(s.status) && can('performance:write') && <Button variant="secondary" onClick={post('evaluate', 'Results measured against the baseline')} loading={busy === 'evaluate'}><Ruler />{t('Measure results')}</Button>}
        </>} />

      <Card className="mb-6"><CardBody className="py-4"><GrowthPath stage={growthStage(null, s)} /></CardBody></Card>

      {s.status === 'draft' && s.problems.length > 0 && <Alert tone="warning" className="mb-6" title={t('Before you can ask for approval')}><ul className="grid list-disc gap-1 ps-5">{s.problems.map((p: string) => <li key={p}>{t(p)}</li>)}</ul></Alert>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid content-start gap-6">
          <Card>
            <CardHeader title={t('The plan')} actions={draft && write && <Button size="sm" variant="ghost" onClick={() => setEdit(true)}><Pencil />{t('Edit')}</Button>} />
            <CardBody className="grid gap-5">
              <p className="leading-relaxed">{s.objective}</p>
              <Details items={[
                [t('Measured by'), kpiName], [t('Starting point'), s.baseline_value === null ? t('Captured when the plan starts') : <span className="num">{fmt.num(s.baseline_value, 2)} <span className="text-muted-foreground">({fmt.date(s.baseline_period_start)} – {fmt.date(s.baseline_period_end)})</span></span>],
                [t('Target'), s.target_value === null ? '—' : <span className="num">{fmt.num(s.target_value, 2)}</span>], [t('Budget'), s.budget === null ? '—' : fmt.money(s.budget, s.currency)],
                [t('Expected result'), s.expected_result], [t('Risks'), s.risks.length ? s.risks.join(' · ') : '—'],
                ...(advanced ? [[t('Measurement method'), s.measurement_method] as [string, string]] : []),
              ]} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('Who does what')} description={draft ? t('Every action needs an owner and a date before approval.') : t('Each action became a task when the plan started.')}
              actions={draft && write && <Button size="sm" variant="secondary" onClick={() => setAdd(true)}><Plus />{t('Add action')}</Button>} />
            <CardBody>
              <ol className="grid gap-3">{s.actions.map((a: any, i: number) => (
                <li key={a.id} className="grid grid-cols-1 gap-3 rounded-lg border border-border p-4 sm:grid-cols-[auto_1fr] sm:items-start">
                  <span className="num grid size-7 place-items-center rounded-full bg-surface-secondary text-xs font-bold text-muted-foreground">{i + 1}</span>
                  <div className="grid gap-3">
                    <div className="flex flex-wrap items-start justify-between gap-2"><p className="text-sm font-medium">{a.title}</p>{!draft && <Badge tone={a.status === 'done' ? 'success' : 'info'}>{t(a.status === 'done' ? 'Done' : a.status === 'task_created' ? 'Task created' : 'Planned')}</Badge>}</div>
                    {a.description && <p className="text-[0.8125rem] text-muted-foreground">{a.description}</p>}
                    {!draft && write && s.status === 'in_progress' && a.status !== 'done' && <Button size="sm" variant="secondary" className="w-fit" onClick={async () => { await api(`/strategy-actions/${a.id}`, { method: 'PATCH', body: { status: 'done' } }); notify(t('Step done')); reload(); }}><Check />{t('Mark this step done')}</Button>}
                    {draft && write ? (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_170px_auto]">
                        <Select aria-label={t('Owner')} value={a.owner_employee_id ?? ''} onChange={async (e) => { await api(`/strategy-actions/${a.id}`, { method: 'PATCH', body: { ownerEmployeeId: e.target.value || null } }); reload(); }}>
                          <option value="">{t('Choose who')}</option>{emps.data?.map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}</Select>
                        <Input type="date" aria-label={t('Due date')} defaultValue={a.due_date ?? ''} onBlur={async (e) => { if (e.target.value && e.target.value !== a.due_date) { await api(`/strategy-actions/${a.id}`, { method: 'PATCH', body: { dueDate: e.target.value } }); reload(); } }} />
                        <Button variant="ghost" size="icon" aria-label={t('Remove action')} onClick={async () => { await api(`/strategy-actions/${a.id}`, { method: 'DELETE' }); reload(); }}><Trash2 /></Button>
                      </div>
                    ) : <p className="flex flex-wrap gap-x-4 text-[0.8125rem] text-muted-foreground"><span>{a.owner_name ?? t('No owner')}</span><span className="inline-flex items-center gap-1"><CalendarClock className="size-3.5" aria-hidden />{fmt.date(a.due_date)}</span>{a.task_id && <Link to={`/work/tasks/${a.task_id}`}>{t('Open task')}</Link>}</p>}
                  </div>
                </li>
              ))}</ol>
              {!s.actions.length && <p className="text-sm text-muted-foreground">{t('No actions yet.')}</p>}
            </CardBody>
          </Card>
        </div>

        <div className="grid content-start gap-6">
          <Card><CardHeader title={t('Approval')} /><CardBody>
            {s.approval ? <ApprovalGate a={s.approval} canDecide={can('strategies:approve')} advanced={advanced} onDecide={async (d) => { await api(`/approvals/${s.approval.id}/decision`, { body: { ...d, payloadHash: s.approval.payload_hash } }); notify(t(d.decision === 'approve' ? 'Approved' : 'Rejected — back to draft')); reload(); refreshCounters(); }} />
              : <p className="text-sm text-muted-foreground">{t('Not sent for approval yet.')}</p>}
          </CardBody></Card>
          <Card><CardHeader title={t('Results')} description={t('Compared with the starting point captured before work began.')} /><CardBody>
            {latest ? <div className="grid gap-3">
              <div className="grid grid-cols-3 gap-3"><div><p className="text-xs text-muted-foreground">{t('Before')}</p><p className="num font-heading text-lg font-bold">{fmt.num(latest.baseline_value, 2)}</p></div><div><p className="text-xs text-muted-foreground">{t('Now')}</p><p className="num font-heading text-lg font-bold">{fmt.num(latest.actual_value, 2)}</p></div><div><p className="text-xs text-muted-foreground">{t('Change')}</p><p className="num font-heading text-lg font-bold">{latest.change_pct === null ? '—' : `${latest.change_pct > 0 ? '+' : ''}${latest.change_pct}%`}</p></div></div>
              <Badge tone={latest.comparable ? 'success' : 'warning'}>{t(latest.comparable ? 'Periods are comparable' : 'Not yet comparable')}</Badge>
              <ul className="grid list-disc gap-1 ps-5 text-[0.8125rem] text-muted-foreground">{[...latest.limitations, latest.causality_note].map((l: string) => <li key={l}>{l}</li>)}</ul>
            </div> : <p className="text-sm text-muted-foreground">{t('No measurement yet. Results are never declared without measured evidence.')}</p>}
          </CardBody></Card>
          {(s.execution.length > 0 || can('execution:prepare')) && <Card><CardHeader title={t('Prepared actions')} actions={can('execution:prepare') && <Button size="sm" variant="ghost" onClick={() => setPrep(true)}><Plus />{t('Prepare')}</Button>} /><CardBody>
            {s.execution.length ? <ul className="grid gap-2">{s.execution.map((x: any) => <li key={x.id} className="flex items-center justify-between gap-2 text-sm"><Link to={`/execution?action=${x.id}`}>{x.title}</Link><StatusBadge kind="action" value={x.status} /></li>)}</ul> : <p className="text-sm text-muted-foreground">{t('Lists, price changes or tasks prepared for this plan appear here.')}</p>}
          </CardBody></Card>}
          {write && !['completed', 'evaluated', 'cancelled'].includes(s.status) && <Button variant="danger-outline" onClick={() => { if (confirm(t('Cancel this strategy?'))) post('cancel', 'Strategy cancelled')(); }}><X />{t('Cancel strategy')}</Button>}
        </div>
      </div>
      {s.evaluations.length > 1 && <Section title={t('Earlier measurements')}><ul className="grid gap-2">{s.evaluations.slice(1).map((e: any) => <li key={e.id} className="num rounded-md border border-border px-4 py-2 text-sm">{fmt.dateTime(e.created_at)} · {fmt.num(e.baseline_value, 2)} → {fmt.num(e.actual_value, 2)} ({e.change_pct ?? '—'}%)</li>)}</ul></Section>}

      <EditPlan open={edit} s={s} currency={ws.currency} onClose={() => setEdit(false)} onSaved={() => { setEdit(false); reload(); }} />
      <AddAction open={add} id={id!} emps={emps.data ?? []} onClose={() => setAdd(false)} onSaved={() => { setAdd(false); reload(); }} />
      {prep && <PrepareDialog open initial={{ strategyId: id }} onClose={(c) => { setPrep(false); if (c) reload(); }} />}
    </div>
  );
}

function EditPlan({ open, s, currency, onClose, onSaved }: { open: boolean; s: any; currency: string; onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const f = useForm({ values: { title: s.title, objective: s.objective, kpiKey: s.kpi_key ?? '', targetValue: s.target_value ?? '', budget: s.budget ?? '', startDate: s.start_date ?? '', endDate: s.end_date ?? '', expectedResult: s.expected_result ?? '', risks: (s.risks ?? []).join('\n') } as Record<string, any> });
  return (
    <Drawer open={open} onOpenChange={(o) => !o && onClose()} title={t('Edit plan')} description={s.status === 'awaiting_approval' ? t('Saving sends the plan back to draft and withdraws the approval request.') : undefined}
      footer={<><Button variant="ghost" onClick={onClose}>{t('Cancel')}</Button><Button variant="primary" loading={f.formState.isSubmitting} onClick={f.handleSubmit(async (v) => {
        await api(`/strategies/${s.id}`, { method: 'PATCH', body: { title: v.title, objective: v.objective, kpiKey: v.kpiKey || null, targetValue: v.targetValue === '' ? null : Number(v.targetValue), budget: v.budget === '' ? null : Number(v.budget), startDate: v.startDate || undefined, endDate: v.endDate || undefined, expectedResult: v.expectedResult, risks: String(v.risks).split('\n').map((x) => x.trim()).filter(Boolean) } });
        onSaved();
      })}>{t('Save')}</Button></>}>
      <form className="grid gap-4" onSubmit={(e) => e.preventDefault()}>
        <Field label={t('Name')}><Input {...f.register('title', { required: true })} /></Field>
        <Field label={t('Objective')}><Textarea {...f.register('objective', { required: true })} /></Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t('Measured by')}><Select {...f.register('kpiKey')}><option value="">—</option>{KPIS.map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}</Select></Field>
          <Field label={t('Target')}><Input type="number" step="any" {...f.register('targetValue')} /></Field>
          <Field label={`${t('Budget')} (${currency})`}><Input type="number" min="0" step="0.01" {...f.register('budget')} /></Field>
          <div />
          <Field label={t('Start')}><Input type="date" {...f.register('startDate')} /></Field>
          <Field label={t('End')}><Input type="date" {...f.register('endDate')} /></Field>
        </div>
        <Field label={t('Expected result')}><Textarea {...f.register('expectedResult')} /></Field>
        <Field label={t('Risks')} hint={t('One per line')}><Textarea {...f.register('risks')} /></Field>
      </form>
    </Drawer>
  );
}

function AddAction({ open, id, emps, onClose, onSaved }: { open: boolean; id: string; emps: any[]; onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const f = useForm<Record<string, string>>();
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()} title={t('Add action')}
      footer={<><Button variant="ghost" onClick={onClose}>{t('Cancel')}</Button><Button variant="primary" loading={f.formState.isSubmitting} onClick={f.handleSubmit(async (v) => { await api(`/strategies/${id}/actions`, { body: { title: v.title, description: v.description || undefined, ownerEmployeeId: v.owner || null, dueDate: v.due || null } }); f.reset(); onSaved(); })}>{t('Add')}</Button></>}>
      <form className="grid gap-4" onSubmit={(e) => e.preventDefault()}>
        <Field label={t('What needs to happen')}><Input {...f.register('title', { required: true })} /></Field>
        <Field label={t('Details')}><Textarea {...f.register('description')} /></Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t('Who')}><Select {...f.register('owner')}><option value="">{t('Choose later')}</option>{emps.map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}</Select></Field>
          <Field label={t('By when')}><Input type="date" {...f.register('due')} /></Field>
        </div>
      </form>
    </Dialog>
  );
}

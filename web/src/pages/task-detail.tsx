import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CalendarClock, CheckCheck, Eraser, UserRound } from 'lucide-react';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { Alert, Button, Card, CardBody, CardHeader, Details, Dialog, Field, Input, Select, Skeleton, Textarea } from '../design-system/primitives';
import { EmptyState, PageHeader, StatusBadge } from '../design-system/patterns';

const NEXT: Record<string, string[]> = {
  backlog: ['cancelled'], assigned: ['accepted', 'in_progress', 'blocked', 'cancelled'], accepted: ['in_progress', 'blocked', 'cancelled'],
  in_progress: ['blocked', 'submitted_for_review', 'completed', 'cancelled'], blocked: ['in_progress', 'cancelled'], submitted_for_review: ['completed', 'in_progress', 'cancelled'],
  overdue: ['in_progress', 'blocked', 'submitted_for_review', 'completed', 'cancelled'], missed: ['in_progress', 'completed', 'cancelled'], completed: ['in_progress'], cancelled: [],
};
const VERB: Record<string, string> = { accepted: 'Accept', in_progress: 'Start working', blocked: 'Report a blocker', submitted_for_review: 'Send for checking', completed: 'Mark as done', cancelled: 'Cancel task' };
const EVENT: Record<string, string> = { created: 'Created', assigned: 'Assigned', reassigned: 'Reassigned', status_changed: 'Status changed', overdue: 'Became overdue', missed: 'Marked as missed', reopened: 'Reopened', explanation_added: 'Explanation added', missed_corrected: 'Missed mark corrected', draft_confirmed: 'Draft confirmed', due_date_changed: 'Due date changed' };

export default function TaskDetail() {
  const { id } = useParams();
  const t = useT();
  const { can, fmt, notify, ws, advanced, refreshCounters } = useSession();
  const { data: k, error, loading, reload } = useApi<any>(`/tasks/${id}`);
  const emps = useApi<any[]>(can('tasks:manage') ? '/employees' : null);
  const [move, setMove] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [delay, setDelay] = useState('');
  const [expl, setExpl] = useState('');
  if (loading && !k) return <Skeleton className="h-72" />;
  if (error || !k) return <EmptyState title={t('This task could not be found')} description={t('It may belong to someone else, or it was removed.')} />;
  const mine = k.assignee_employee_id === ws.employeeId;
  const manager = can('tasks:manage');
  const ORDER = ['completed', 'submitted_for_review', 'in_progress', 'accepted', 'blocked', 'cancelled'];
  const allowed = NEXT[k.status].filter((s) => manager || (mine && ['accepted', 'in_progress', 'blocked', 'submitted_for_review', 'completed'].includes(s))).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
  const late = k.due_at && new Date(k.due_at) < new Date() && !['completed', 'cancelled'].includes(k.status);
  const go = async (to: string, extra: Record<string, string> = {}) => { try { await api(`/tasks/${id}/status`, { body: { status: to, ...extra } }); notify(t('Task updated')); setMove(null); setText(''); setDelay(''); reload(); refreshCounters(); } catch (e) { notify((e as Error).message, 'error'); } };
  return (
    <div>
      <PageHeader back={{ to: '/work', label: 'Tasks' }} title={k.title}
        meta={<><StatusBadge kind="task" value={k.status} /><span className="inline-flex items-center gap-1"><UserRound className="size-3.5" aria-hidden />{k.assignee ?? t('Unassigned')}</span>{k.due_at && <span className="num inline-flex items-center gap-1"><CalendarClock className="size-3.5" aria-hidden />{t('Due')} {fmt.dateTime(k.due_at)}</span>}</>}
        actions={<>
          {k.is_draft && manager && <Button variant="primary" onClick={async () => { await api(`/tasks/${id}/confirm`, { body: {} }); reload(); }}><CheckCheck />{t('Confirm draft')}</Button>}
          {allowed.map((s, i) => <Button key={s} variant={i === 0 ? 'primary' : s === 'cancelled' ? 'ghost' : 'secondary'} onClick={() => (['blocked', 'submitted_for_review', 'completed'].includes(s) || (late && s !== 'cancelled') ? setMove(s) : go(s))}>{t(VERB[s] ?? s)}</Button>)}
        </>} />
      {k.is_draft && <Alert tone="warning" className="mb-6">{t('This task was suggested as a draft. A manager needs to confirm it before work starts.')}</Alert>}
      {k.status === 'blocked' && <Alert tone="warning" className="mb-6" title={t('Blocked')}>{k.blocker}</Alert>}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid content-start gap-6">
          <Card><CardHeader title={t('About this task')} /><CardBody>
            <Details items={[
              [t('What to do'), k.description ?? '—'], [t('What “done” looks like'), k.expected_outcome ?? '—'], [t('Priority'), t(k.priority)],
              [t('Created by'), k.creator ?? (k.created_by_ai_job_id ? t('AI assistant (draft)') : '—')], [t('Proof of completion'), k.completion_evidence ?? '—'], [t('Reason for delay'), k.delay_reason ?? '—'],
              ...(k.missed_at ? [[t('Missed on'), fmt.dateTime(k.missed_at)] as [string, string]] : []),
              ...(k.strategy_action_id ? [[t('Part of'), <Link to="/strategies">{t('a growth strategy')}</Link>] as [string, React.ReactNode]] : []),
            ]} />
          </CardBody></Card>
          <Card><CardHeader title={t('History')} description={t('Every change, kept for accountability.')} /><CardBody>
            <ol className="grid gap-3">{k.events.map((e: any) => (
              <li key={e.id} className="border-s-2 border-border ps-4">
                <p className="text-sm"><span className="font-medium">{t(EVENT[e.type] ?? e.type)}</span>{e.to_status && e.type !== 'explanation_added' && <> → <StatusBadge kind="task" value={e.to_status} /></>}</p>
                <p className="text-xs text-muted-foreground">{fmt.dateTime(e.created_at)} · {e.actor_name ?? t(e.actor_type === 'system' ? 'Automatic' : e.actor_type)}{e.data?.blocker && ` · ${e.data.blocker}`}{e.data?.note && ` · ${e.data.note}`}{e.data?.reason && ` · ${e.data.reason}`}</p>
                {advanced && Object.keys(e.data ?? {}).length > 0 && <p className="mt-1 font-mono text-xs text-muted-foreground">{JSON.stringify(e.data)}</p>}
              </li>
            ))}</ol>
          </CardBody></Card>
        </div>
        <div className="grid content-start gap-6">
          {manager && emps.data && <Card><CardHeader title={t('Who is doing it')} /><CardBody>
            <Select aria-label={t('Assignee')} value={k.assignee_employee_id ?? ''} onChange={async (e) => { if (!e.target.value) return; await api(`/tasks/${id}/assign`, { body: { assigneeEmployeeId: e.target.value } }); notify(t('Reassigned — they have been notified')); reload(); }}>
              <option value="">—</option>{emps.data.map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}</Select>
          </CardBody></Card>}
          <Card><CardHeader title={t('Explanations')} description={t('The person doing the task (or a manager) can explain delays or context. Managers see these alongside the record.')} /><CardBody className="grid gap-4">
            {k.explanations.length ? <ul className="grid gap-3">{k.explanations.map((x: any) => <li key={x.id} className="rounded-md bg-surface-secondary p-3 text-sm"><p>{x.body}</p><p className="mt-1 text-xs text-muted-foreground">{x.author} · {fmt.dateTime(x.created_at)}</p></li>)}</ul> : <p className="text-sm text-muted-foreground">{t('No explanations.')}</p>}
            {(mine || manager) && <form className="grid gap-2" onSubmit={async (e) => { e.preventDefault(); if (expl.trim().length < 3) return; await api(`/tasks/${id}/explanations`, { body: { body: expl } }); setExpl(''); reload(); }}>
              <Textarea value={expl} onChange={(e) => setExpl(e.target.value)} aria-label={t('Add an explanation')} placeholder={t('Add an explanation')} /><Button type="submit" className="justify-self-start" disabled={expl.trim().length < 3}>{t('Add explanation')}</Button>
            </form>}
          </CardBody></Card>
          {k.missed_at && manager && <Button variant="ghost" onClick={async () => { const r = prompt(t('Why should this missed mark be corrected? (kept in the audit trail)')); if (r && r.trim().length >= 5) { await api(`/tasks/${id}/correct-missed`, { body: { reason: r } }); notify(t('Corrected')); reload(); } }}><Eraser />{t('Correct the missed mark')}</Button>}
        </div>
      </div>
      <Dialog open={!!move} onOpenChange={(o) => !o && setMove(null)} title={t(VERB[move ?? ''] ?? 'Update task')}
        footer={<><Button variant="ghost" onClick={() => setMove(null)}>{t('Cancel')}</Button><Button variant="primary" disabled={move === 'blocked' && text.trim().length < 2} onClick={() => move && go(move, { ...(move === 'blocked' ? { blocker: text } : text ? { evidence: text } : {}), ...(delay ? { delayReason: delay } : {}) })}>{t('Update task')}</Button></>}>
        <div className="grid gap-4">
          {move === 'blocked' ? <Field label={t('What is blocking it?')}><Textarea value={text} onChange={(e) => setText(e.target.value)} /></Field>
            : ['completed', 'submitted_for_review'].includes(move ?? '') ? <Field label={t('Proof of completion')} hint={k.expected_outcome ? `${t('Expected')}: ${k.expected_outcome}` : t('Optional')}><Textarea value={text} onChange={(e) => setText(e.target.value)} /></Field> : null}
          {late && <Field label={t('Why is it late?')} hint={t('Optional, but helps your manager understand.')}><Input value={delay} onChange={(e) => setDelay(e.target.value)} /></Field>}
        </div>
      </Dialog>
    </div>
  );
}

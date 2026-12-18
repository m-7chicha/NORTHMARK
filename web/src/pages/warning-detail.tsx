import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FileText, MessageSquare } from 'lucide-react';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { Alert, Badge, Button, Card, CardBody, CardHeader, Details, Skeleton, Textarea } from '../design-system/primitives';
import { EmptyState, PageHeader, StatusBadge } from '../design-system/patterns';

export default function WarningDetail() {
  const { id } = useParams();
  const t = useT();
  const nav = useNavigate();
  const { can, fmt, notify } = useSession();
  const { data, error, loading, reload } = useApi<any>(`/warnings/${id}`);
  const [expl, setExpl] = useState(''); const [note, setNote] = useState('');
  if (loading && !data) return <Skeleton className="h-72" />;
  if (error || !data) return <EmptyState title={t('This notice could not be found')} description={(error as Error)?.message ?? ''} />;
  const w = data.warning;
  const manager = can('tasks:manage');
  const red = w.level === 'red';
  return (
    <div>
      <PageHeader back={{ to: '/work?tab=accountability', label: 'Tasks' }} title={`${t(red ? 'Red alert' : 'Orange notice')}: ${w.full_name}`}
        meta={<><Badge tone={red ? 'critical' : 'warning'}>{w.missed_count} {t('missed tasks')}</Badge><StatusBadge kind="warning" value={w.status} /><span className="num">{fmt.date(w.period_start)} – {fmt.date(w.period_end)}</span></>}
        actions={manager && <>
          {w.status === 'open' && <Button variant="secondary" onClick={async () => { await api(`/warnings/${id}/acknowledge`, { body: {} }); reload(); }}>{t('I am handling this')}</Button>}
          {can('ai:run') && <Button variant="secondary" onClick={async () => { const r = await api(`/warnings/${id}/ai-summary`, { body: {} }); nav(`/ai/jobs/${r.aiJobId}`); }}><FileText />{t('Summarise the evidence')}</Button>}
        </>} />
      <p className="mb-4 text-xs text-muted-foreground">{t('This notice was created by a fixed rule based only on task dates and status. It is evidence for a conversation, not a judgement. Only managers decide what happens next; the AI can summarise but never takes action against anyone.')}</p>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid content-start gap-6">
          <Card><CardHeader title={t('The missed tasks')} /><CardBody>
            <ul className="grid gap-3">{data.tasks.map((x: any) => (
              <li key={x.id} className="grid gap-1 rounded-md border border-border p-3">
                <Link to={`/work/tasks/${x.id}`} className="text-sm font-medium">{x.title}</Link>
                <p className="num text-xs text-muted-foreground">{t('Due')} {fmt.date(x.due_at)} · {t('missed')} {fmt.date(x.missed_at)} · {t('now')}: <StatusBadge kind="task" value={x.status} /></p>
                {x.blocker && <p className="text-xs">{t('Blocker')}: {x.blocker}</p>}
                {x.explanations?.length > 0 && <p className="inline-flex items-center gap-1 text-xs text-primary-text"><MessageSquare className="size-3" aria-hidden />{t('Explained')}</p>}
              </li>
            ))}</ul>
          </CardBody></Card>
          {w.report && <Card><CardHeader title={t('Task report')} description={w.report.note} /><CardBody><Details items={[
            [t('Tasks due in the period'), w.report.tasksDueInPeriod], [t('Completed'), w.report.completed], [t('On time'), `${w.report.completedOnTime} (${w.report.onTimeRatePct ?? '—'}%)`], [t('Blocked'), w.report.blocked],
          ]} /></CardBody></Card>}
          {w.ai_summary && <Card><CardHeader title={t('AI summary of the evidence')} actions={<Badge tone="warning" icon={false}>{t('Informational')}</Badge>} /><CardBody><p className="whitespace-pre-line text-sm leading-relaxed">{w.ai_summary}</p></CardBody></Card>}
        </div>
        <div className="grid content-start gap-6">
          <Card><CardHeader title={t('The rule that applied')} /><CardBody><Details items={[[t('Orange at'), `${w.rule.orangeAt} ${t('missed tasks')}`], [t('Red at'), `${w.rule.redAt} ${t('missed tasks')}`], [t('Within'), `${w.rule.periodDays} ${t('days')}`], [t('Grace after due date'), `${w.rule.graceHours} ${t('hours')}`], [t('Sent'), fmt.dateTime(w.delivered_at)], [t('Handled since'), fmt.dateTime(w.acknowledged_at)]]} /></CardBody></Card>
          <Card><CardHeader title={t('Explanations')} /><CardBody className="grid gap-3">
            {data.explanations.length ? data.explanations.map((x: any, i: number) => <div key={i} className="rounded-md bg-surface-secondary p-3 text-sm"><p>{x.body}</p><p className="mt-1 text-xs text-muted-foreground">{fmt.dateTime(x.created_at)}</p></div>) : <p className="text-sm text-muted-foreground">{t('No explanation yet.')}</p>}
            <form className="grid gap-2" onSubmit={async (e) => { e.preventDefault(); if (expl.trim().length < 3) return; await api(`/warnings/${id}/explanations`, { body: { body: expl } }); setExpl(''); notify(t('Explanation added')); reload(); }}>
              <Textarea value={expl} onChange={(e) => setExpl(e.target.value)} aria-label={t('Add an explanation')} placeholder={t('Add an explanation')} /><Button type="submit" className="justify-self-start" disabled={expl.trim().length < 3}>{t('Add explanation')}</Button>
            </form>
          </CardBody></Card>
          {manager && w.status !== 'resolved' && <Card><CardHeader title={t('Close this notice')} /><CardBody className="grid gap-2">
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} aria-label={t('What was agreed')} placeholder={t('What was agreed or done (kept on record)')} />
            <Button variant="primary" className="justify-self-start" disabled={note.trim().length < 5} onClick={async () => { await api(`/warnings/${id}/resolve`, { body: { note } }); notify(t('Notice closed')); reload(); }}>{t('Close notice')}</Button>
          </CardBody></Card>}
          {w.resolved_at && <Alert tone="success" title={t('Closed')}>{fmt.dateTime(w.resolved_at)} · {w.resolution_note}</Alert>}
        </div>
      </div>
    </div>
  );
}

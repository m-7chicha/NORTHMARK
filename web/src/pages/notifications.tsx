import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { cn } from '../design-system/cn';
import { Badge, Button, Card, CardBody, CardHeader, Skeleton, Switch, Tabs } from '../design-system/primitives';
import { EmptyState, PageHeader } from '../design-system/patterns';

const TYPES: [string, string, string][] = [
  ['approval', 'Decisions', 'When something needs your approval or a decision was made.'], ['task', 'Tasks', 'New, blocked or finished tasks.'],
  ['accountability', 'Accountability', 'Missed-task notices for you or your team.'], ['ai_alert', 'Findings', 'New opportunities and analysis results.'],
  ['data_processing', 'Files', 'Files you added: ready, needing review, or not readable.'], ['integration', 'Connections', 'When a connected platform stops updating.'],
  ['strategy', 'Strategies', 'Strategy updates.'], ['system', 'System', 'Important account and system messages.'],
];
const TONE: Record<string, 'info' | 'warning' | 'critical'> = { warning: 'warning', orange: 'warning', red: 'critical', critical: 'critical' };

export default function Notifications() {
  const t = useT();
  const nav = useNavigate();
  const { fmt, refreshCounters } = useSession();
  const [type, setType] = useState('');
  const [unread, setUnread] = useState(false);
  const { data, loading, reload } = useApi<any>(`/notifications?limit=100${type ? `&type=${type}` : ''}${unread ? '&unread=true' : ''}`, [type, unread]);
  const prefs = useApi<any>('/notifications/preferences');
  const mark = async (id: string, what: string) => { await api(`/notifications/${id}/${what}`, { body: {} }); reload(); refreshCounters(); };
  return (
    <div>
      <PageHeader title={t('Notifications')} description={t('Everything that needs your attention, in one place. Orange, red and critical alerts are always delivered.')}
        actions={<Button variant="secondary" onClick={async () => { await api('/notifications/read-all', { body: {} }); reload(); refreshCounters(); }}><CheckCheck />{t('Mark all as read')}</Button>} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <Tabs className="mb-4" value={type} onValueChange={setType} items={[{ value: '', label: t('All') }, ...TYPES.map(([v, l]) => ({ value: v, label: t(l) }))]} />
          <label className="mb-4 inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[var(--primary)]" checked={unread} onChange={(e) => setUnread(e.target.checked)} />{t('Unread only')}</label>
          {loading ? <Skeleton className="h-64" /> : data?.items?.length ? <ul className="grid gap-2">{data.items.map((n: any) => (
            <li key={n.id} className={cn('flex flex-wrap items-start gap-3 rounded-lg border p-4', n.read_at ? 'border-border bg-surface' : 'border-primary/30 bg-primary-soft/40')}>
              <span className={cn('mt-2 size-2 shrink-0 rounded-full', n.read_at ? 'bg-transparent' : 'bg-primary')} role={n.read_at ? undefined : 'img'} aria-label={n.read_at ? undefined : t('Unread')} aria-hidden={n.read_at ? true : undefined} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">{TONE[n.severity] && <Badge tone={TONE[n.severity]}>{t(n.severity === 'red' ? 'Red' : n.severity === 'orange' ? 'Orange' : n.severity === 'critical' ? 'Urgent' : 'Attention')}</Badge>}<p className={cn('text-sm', !n.read_at && 'font-semibold')}>{n.title}</p></div>
                {n.body && <p className="mt-1 text-[0.8125rem] text-muted-foreground">{n.body}</p>}
                <p className="mt-1 text-xs text-muted-foreground">{fmt.dateTime(n.created_at)}{n.acknowledged_at && ` · ${t('acknowledged')}`}{n.resolved_at && ` · ${t('resolved')}`}</p>
              </div>
              <div className="flex flex-wrap gap-1">
                {n.link && <Button size="sm" variant="secondary" onClick={async () => { await mark(n.id, 'read'); nav(n.link); }}>{t('Open')}</Button>}
                {!n.acknowledged_at && ['orange', 'red', 'critical'].includes(n.severity) && <Button size="sm" variant="ghost" onClick={() => mark(n.id, 'acknowledge')}>{t('Acknowledge')}</Button>}
                {!n.read_at && <Button size="sm" variant="ghost" onClick={() => mark(n.id, 'read')}>{t('Mark read')}</Button>}
                {!n.resolved_at && <Button size="sm" variant="ghost" onClick={() => mark(n.id, 'resolve')}>{t('Done')}</Button>}
              </div>
            </li>
          ))}</ul> : <EmptyState icon={<Bell />} title={t('You are all caught up')} description={t('New decisions, files, tasks and findings will appear here.')} />}
        </div>
        <Card className="h-fit"><CardHeader title={t('What you receive')} /><CardBody className="grid gap-1">
          {prefs.data && TYPES.map(([v, l, d]) => (
            <Switch key={v} label={t(l)} description={t(d)} checked={!prefs.data.muted_types.includes(v)} onCheckedChange={async (on) => {
              const muted = on ? prefs.data.muted_types.filter((m: string) => m !== v) : [...prefs.data.muted_types, v];
              await api('/notifications/preferences', { method: 'PUT', body: { mutedTypes: muted } }); prefs.reload();
            }} />
          ))}
        </CardBody></Card>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Route } from 'lucide-react';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { SectionGuide } from './ops/guide';
import { useSession } from '../app/session';
import { Button, Dialog, Field, Input, Select, Skeleton, Tabs, Textarea } from '../design-system/primitives';
import { EmptyState, GrowthPath, PageHeader, StatusBadge } from '../design-system/patterns';
import { growthStage } from '../design-system/status';

export const KPIS = [['revenue', 'Revenue'], ['transactions', 'Number of sales'], ['avg_order_value', 'Average sale'], ['active_customers', 'Active customers'], ['repeat_rate', 'Repeat customers'], ['gross_margin_pct', 'Gross margin'], ['expenses', 'Expenses'], ['delivery_rate_pct', 'Delivery rate'], ['collected_cash', 'Cash collected']];
const schema = z.object({ title: z.string().trim().min(3, 'Give the plan a short name'), objective: z.string().trim().min(3, 'Describe what you want to achieve'), kpiKey: z.string(), budget: z.string().optional(), startDate: z.string().optional(), endDate: z.string().optional() });

export default function Strategies() {
  const t = useT();
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const { can, fmt, ws } = useSession();
  const { data, loading } = useApi<any[]>('/strategies?limit=200');
  const [create, setCreate] = useState(false);
  const view = sp.get('view') ?? 'active';
  const g: Record<string, (s: any) => boolean> = { active: (s) => ['approved', 'in_progress', 'paused', 'awaiting_approval'].includes(s.status), draft: (s) => s.status === 'draft', done: (s) => ['completed', 'evaluated', 'cancelled'].includes(s.status), all: () => true };
  const list = (data ?? []).filter(g[view] ?? g.active);
  const f = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { kpiKey: 'revenue' } });
  return (
    <div>
      <PageHeader title={t('Growth Strategies')} description={t('Plans that turn opportunities into results: who does what by when, with a baseline captured before work starts so results can be measured honestly.')}
        actions={can('strategies:write') && <Button variant="primary" onClick={() => setCreate(true)}><Plus />{t('New strategy')}</Button>} />
      <SectionGuide section="strategies" />
      <Tabs className="mb-6" value={view} onValueChange={(v) => setSp({ view: v })} items={[
        { value: 'active', label: t('In motion'), count: (data ?? []).filter(g.active).length }, { value: 'draft', label: t('Drafts'), count: (data ?? []).filter(g.draft).length },
        { value: 'done', label: t('Finished') }, { value: 'all', label: t('All') },
      ]} />
      {loading ? <Skeleton className="h-48" /> : list.length ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{list.map((s) => (
          <Link key={s.id} to={`/strategies/${s.id}`} className="grid gap-4 rounded-lg border border-border bg-surface p-5 no-underline shadow-sm transition-[border-color,box-shadow] hover:border-input hover:shadow-md">
            <div className="flex flex-wrap items-start justify-between gap-2"><h3 className="text-base font-semibold text-foreground">{s.title}</h3><StatusBadge kind="strategy" value={s.status} /></div>
            <GrowthPath stage={growthStage(null, s)} compact />
            <div className="grid grid-cols-3 gap-3 text-sm">
              <div><p className="text-xs text-muted-foreground">{t('Progress')}</p><p className="num font-semibold text-foreground">{s.done}/{s.actions} {t('actions')}</p></div>
              <div><p className="text-xs text-muted-foreground">{t('Measured by')}</p><p className="font-semibold text-foreground">{t(KPIS.find(([k]) => k === s.kpi_key)?.[1] ?? '—')}</p></div>
              <div><p className="text-xs text-muted-foreground">{t('Ends')}</p><p className="num font-semibold text-foreground">{fmt.date(s.end_date)}</p></div>
            </div>
          </Link>
        ))}</div>
      ) : <EmptyState icon={<Route />} title={view === 'active' ? t('No strategy is running') : t('Nothing here')}
        description={t('The quickest way to start is from an opportunity: open it and choose “Turn this into a plan”. You can also write your own plan.')}
        action={<Link to="/opportunities" className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground no-underline">{t('See opportunities')}</Link>} />}
      <Dialog open={create} onOpenChange={setCreate} title={t('New strategy')} description={t('Start with the goal. You add actions and owners on the next screen.')}
        footer={<><Button variant="ghost" onClick={() => setCreate(false)}>{t('Cancel')}</Button><Button variant="primary" loading={f.formState.isSubmitting} onClick={f.handleSubmit(async (v) => { const s = await api('/strategies', { body: { title: v.title, objective: v.objective, kpiKey: v.kpiKey || null, budget: v.budget ? Number(v.budget) : null, startDate: v.startDate || undefined, endDate: v.endDate || undefined, measurementMethod: `Compare ${v.kpiKey} after start with the stored baseline.` } }); nav(`/strategies/${s.id}`); })}>{t('Create draft')}</Button></>}>
        <form className="grid gap-4" onSubmit={(e) => e.preventDefault()}>
          <Field label={t('Name')} error={f.formState.errors.title && t(f.formState.errors.title.message!)}><Input {...f.register('title')} placeholder={t('e.g. Bring back lapsed customers')} /></Field>
          <Field label={t('What do you want to achieve?')} error={f.formState.errors.objective && t(f.formState.errors.objective.message!)}><Textarea {...f.register('objective')} /></Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={t('How will you measure it?')}><Select {...f.register('kpiKey')}>{KPIS.map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}</Select></Field>
            <Field label={`${t('Budget')} (${ws.currency})`} hint={t('Optional')}><Input type="number" min="0" step="0.01" {...f.register('budget')} /></Field>
            <Field label={t('Start')}><Input type="date" {...f.register('startDate')} /></Field>
            <Field label={t('End')}><Input type="date" {...f.register('endDate')} /></Field>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, ListPlus, Star, Tag, X } from 'lucide-react';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { PrepareDialog } from '../app/prepare';
import { cn } from '../design-system/cn';
import { Badge, Button, buttonVariants, Card, CardBody, CardHeader, Details, Disclosure, Select, Skeleton } from '../design-system/primitives';
import { EmptyState, EvidenceList, GrowthPath, ImpactRange, PageHeader, Section, StatusBadge } from '../design-system/patterns';
import { growthStage } from '../design-system/status';

export default function OpportunityDetail() {
  const { id } = useParams();
  const t = useT();
  const nav = useNavigate();
  const { can, fmt, notify, advanced, refreshCounters } = useSession();
  const { data: o, error, loading, reload } = useApi<any>(`/opportunities/${id}`);
  const emps = useApi<any[]>(can('team:read') ? '/employees' : null);
  const [prep, setPrep] = useState<any>(null);
  const [busy, setBusy] = useState<string | null>(null);
  if (loading && !o) return <div className="grid gap-4"><Skeleton className="h-10 w-2/3" /><Skeleton className="h-24" /><Skeleton className="h-72" /></div>;
  if (error || !o) return <EmptyState title={t('This opportunity could not be found')} description={(error as Error)?.message ?? ''} />;
  const write = can('opportunities:write');
  const open = ['new', 'under_review', 'accepted'].includes(o.status);
  const act = async (key: string, fn: () => Promise<unknown>) => { setBusy(key); try { await fn(); } catch (e) { notify((e as Error).message, 'error'); } finally { setBusy(null); } };
  const setStatus = (status: string, msg: string) => act(status, async () => { await api(`/opportunities/${id}`, { method: 'PATCH', body: { status } }); notify(t(msg)); reload(); refreshCounters(); });
  return (
    <div>
      <PageHeader back={{ to: '/opportunities', label: 'Opportunities' }} title={o.title}
        meta={<><StatusBadge kind="opportunity" value={o.status} /><span>{t(String(o.category).replace(/_/g, ' '))}</span><span>{t('Found')} {fmt.date(o.created_at)}</span></>}
        actions={write && <Button variant="ghost" onClick={() => act('save', async () => { await api(`/opportunities/${id}`, { method: 'PATCH', body: { saved: !o.saved } }); reload(); })} aria-pressed={o.saved}><Star className={cn(o.saved && 'fill-accent')} />{t(o.saved ? 'Saved' : 'Save')}</Button>} />

      <Card className="mb-6"><CardBody className="py-4"><GrowthPath stage={growthStage(o)} /></CardBody></Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid content-start gap-6">
          <Card>
            <CardHeader title={t('Why it matters')} />
            <CardBody className="grid gap-4">
              <p className="text-[0.9375rem] leading-relaxed">{o.problem}</p>
              <div className="rounded-lg bg-surface-secondary p-4"><p className="text-sm font-semibold">{t('What you could achieve')}</p><p className="mt-1 text-sm leading-relaxed">{o.expected_outcome}</p></div>
              <div className="rounded-lg border border-primary/30 bg-primary-soft p-4"><p className="text-sm font-semibold text-primary-text">{t('Recommended next step')}</p><p className="mt-1 text-sm">{o.next_action}</p></div>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title={t('The evidence')} description={t('Where this comes from. “Your records” are facts from your data; “Calculated” figures are worked out from them.')} />
            <CardBody><EvidenceList items={o.evidence} advanced={advanced} /></CardBody>
          </Card>
          <Card>
            <CardHeader title={t('Risks and what we assumed')} />
            <CardBody className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div><p className="text-sm font-semibold">{t('Risks')}</p>{o.risks?.length ? <ul className="mt-2 grid list-disc gap-1 ps-5 text-sm">{o.risks.map((x: string) => <li key={x}>{x}</li>)}</ul> : <p className="mt-2 text-sm text-muted-foreground">{t('None noted')}</p>}</div>
              <div><p className="text-sm font-semibold">{t('Assumptions')}</p>{o.assumptions?.length ? <ul className="mt-2 grid list-disc gap-1 ps-5 text-sm">{o.assumptions.map((x: string) => <li key={x}>{x}</li>)}</ul> : <p className="mt-2 text-sm text-muted-foreground">{t('None')}</p>}</div>
              {o.data_limitations?.length > 0 && <div className="sm:col-span-2"><p className="text-sm font-semibold">{t('Limits of the data')}</p><ul className="mt-2 grid list-disc gap-1 ps-5 text-sm text-muted-foreground">{o.data_limitations.map((x: string) => <li key={x}>{x}</li>)}</ul></div>}
            </CardBody>
          </Card>
        </div>

        <div className="grid content-start gap-6">
          <Card className="border-primary/30">
            <CardBody className="grid gap-5">
              <div><p className="text-sm text-muted-foreground">{t('Potential gain')}</p><ImpactRange low={o.impact_low} high={o.impact_high} currency={o.impact_currency} />{o.impact_high !== null && <Badge tone="warning" icon={false} className="ms-2">{t('Estimate')}</Badge>}
                {o.impact_basis && <p className="mt-2 text-[0.8125rem] text-muted-foreground">{t('How it was estimated')}: {o.impact_basis}</p>}</div>
              <Details items={[[t('Confidence'), <span className="num">{Math.round(o.confidence * 100)}%</span>], [t('Effort'), t(o.effort)], [t('Cost'), o.cost_estimate], [t('Measured by'), o.kpi_key ? t(o.kpi_key.replace(/_/g, ' ')) : '—']]} />
              {write && open && (
                <div className="grid gap-2 border-t border-border pt-5">
                  {can('strategies:write') && <Button variant="primary" size="lg" loading={busy === 'plan'} onClick={() => act('plan', async () => { const s = await api(`/opportunities/${id}/strategy`, { body: {} }); notify(t('A draft plan was created. Choose who does what, then ask for approval.')); nav(`/strategies/${s.id}`); })}>{t('Turn this into a plan')}<ArrowRight className="rtl:-scale-x-100" /></Button>}
                  {o.status !== 'accepted' && <Button variant="secondary" loading={busy === 'accepted'} onClick={() => setStatus('accepted', 'Marked as worth doing')}>{t('Worth doing — decide later')}</Button>}
                  <Button variant="ghost" loading={busy === 'rejected'} onClick={() => setStatus('rejected', 'Dismissed')}><X />{t('Not for us')}</Button>
                </div>
              )}
              {o.status === 'rejected' && write && <Button variant="secondary" onClick={() => setStatus('under_review', 'Back under review')}>{t('Reconsider')}</Button>}
              {o.strategy_id && <Link to={`/strategies/${o.strategy_id}`} className={buttonVariants({ variant: 'primary' }) + ' no-underline'}>{t('Open the plan')}<ArrowRight className="rtl:-scale-x-100" /></Link>}
            </CardBody>
          </Card>

          {can('execution:prepare') && (o.data?.customerIds?.length > 0 || o.data?.products?.length > 0) && (
            <Card><CardHeader title={t('Get ready to act')} description={t('Prepare the material now; nothing is sent or changed until it is approved and run.')} />
              <CardBody className="grid gap-2">
                {o.data?.customerIds?.length > 0 && <Button variant="secondary" onClick={() => setPrep({ kind: 'outreach_list', payload: { customerIds: o.data.customerIds, name: o.title.slice(0, 100) }, strategyId: o.strategy_id })}><ListPlus />{t('Prepare the customer list')}</Button>}
                {o.data?.products?.length > 0 && <Button variant="secondary" onClick={() => setPrep({ kind: 'update_product_price', payload: { productId: o.data.products[0].id }, strategyId: o.strategy_id })}><Tag />{t('Prepare a price change')}</Button>}
              </CardBody></Card>
          )}

          <Card><CardHeader title={t('Owner')} description={t('Who follows this opportunity up.')} /><CardBody>
            {write && emps.data ? <Select aria-label={t('Owner')} value={o.owner_employee_id ?? ''} onChange={async (e) => { await api(`/opportunities/${id}`, { method: 'PATCH', body: { ownerEmployeeId: e.target.value || null } }); notify(t('Owner updated')); reload(); }}>
              <option value="">{t('Nobody yet')}</option>{emps.data.map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}</Select> : <p className="text-sm">{o.owner_name ?? t('Nobody yet')}</p>}
          </CardBody></Card>
        </div>
      </div>

      <Section title={t('History')}>
        <Disclosure title={t('What happened to this opportunity')} defaultOpen={advanced}>
          <ol className="grid gap-3">{(o.history ?? []).map((h: any) => (
            <li key={h.id} className="border-s-2 border-border ps-4 text-sm"><StatusBadge kind="opportunity" value={h.to_status} /> <span className="text-muted-foreground">{fmt.dateTime(h.created_at)}{h.actor_name && ` · ${h.actor_name}`}{h.note && ` · ${h.note}`}</span></li>
          ))}</ol>
          {advanced && <div className="mt-4"><p className="mb-2 text-sm font-semibold">{t('How it was ranked')}</p><Details items={Object.entries(o.score_breakdown).filter(([k]) => !['weights', 'period'].includes(k)).map(([k, v]) => [t(k), typeof v === 'object' ? JSON.stringify(v) : String(v)])} /></div>}
        </Disclosure>
      </Section>
      {prep && <PrepareDialog open initial={prep} onClose={() => setPrep(null)} />}
    </div>
  );
}

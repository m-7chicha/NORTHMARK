import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { ColumnDef } from '@tanstack/react-table';
import { CalendarDays, Megaphone, PenLine, Plus, Send } from 'lucide-react';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { DataTable } from '../design-system/data-table';
import { Alert, Badge, Button, buttonVariants, Card, CardBody, CardHeader, Checkbox, Details, Dialog, Disclosure, Field, Input, Select, Skeleton, Tabs, Textarea, Hint } from '../design-system/primitives';
import { EmptyState, PageHeader, Section, Stepper, StatusBadge, SignalStrip, StagePath } from '../design-system/patterns';
import { RangeSwitch, Stat, today, useMoney, useDensity, FigureRow } from './ops/kit';

const STAGES = ['objective', 'research', 'strategy', 'content', 'budget', 'execution', 'monitoring', 'optimization', 'impact'];
const STAGE_LABEL = ['Objective', 'Market research', 'Strategy', 'Content', 'Budget', 'Execution', 'Monitoring', 'Optimization', 'Business impact'];
const KINDS: [string, string][] = [['hook', 'Opening hooks'], ['caption', 'Captions'], ['ad_copy', 'Ad copy'], ['reel_concept', 'Reel / TikTok concepts'], ['video_script', 'Video scripts'], ['post_idea', 'Post ideas'], ['cta', 'Calls to action']];
const LANG: [string, string][] = [['fr', 'French'], ['ar', 'Arabic'], ['dz', 'Algerian Darja'], ['en', 'English']];

export default function Marketing() {
  const t = useT();
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') ?? 'campaigns';
  return (
    <div>
      <PageHeader title={t('Marketing')} description={t('Which campaigns bring delivered, paid and profitable orders — not just clicks. Plan campaigns, prepare content from your real products, and keep publishing and spending under your approval.')} />
      <Tabs className="mb-6" value={tab} onValueChange={(v) => setSp({ tab: v })} items={[{ value: 'campaigns', label: t('Campaigns & results') }, { value: 'organic', label: t('Organic content') }, { value: 'plans', label: t('Campaign planning') }, { value: 'studio', label: t('Content studio') }, { value: 'research', label: t('Market & competitors') }]} />
      {tab === 'campaigns' && <Campaigns />}
      {tab === 'organic' && <Organic />}
      {tab === 'plans' && <Plans />}
      {tab === 'studio' && <Studio />}
      {tab === 'research' && <Research />}
    </div>
  );
}

function Campaigns() {
  const t = useT();
  const density = useDensity();
  const nav = useNavigate();
  const money = useMoney();
  const { fmt } = useSession();
  const [days, setDays] = useState<'30' | '60' | '90'>('90');
  const { data: d, loading, error } = useApi<any>(`/marketing/overview?days=${days}`, [days]);
  const cols = useMemo<ColumnDef<any>[]>(() => [
    { accessorKey: 'name', header: 'Campaign', size: 240, cell: ({ row: r }) => <span className="grid"><span className="font-medium">{r.original.name}</span><span className="text-xs text-muted-foreground">{r.original.platform === 'meta' ? 'Meta' : r.original.platform === 'tiktok' ? 'TikTok' : r.original.platform} · {t(r.original.objective ?? '')}{r.original.synthetic ? ` · ${t('synthetic data')}` : ''}</span></span> },
    { accessorKey: 'spend', header: 'Spend', size: 110, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{money(getValue<any>())}</span> },
    { accessorKey: 'contribution', header: 'Profit after ads', size: 130, meta: { align: 'end' }, cell: ({ getValue }) => <span className={`num font-semibold ${getValue<any>() < 0 ? 'text-critical-text' : 'text-success-text'}`}>{money(getValue<any>())}</span> },
    { accessorKey: 'clicks', header: 'Clicks', size: 90, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{fmt.num(getValue<any>())}</span> },
    { accessorKey: 'ctrPct', header: 'CTR', size: 70, cell: ({ getValue }) => <span className="num">{getValue<any>() ?? '—'}%</span> },
    { accessorKey: 'cpc', header: 'CPC', size: 80, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{money(getValue<any>())}</span> },
    { accessorKey: 'cpm', header: 'CPM', size: 80, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{money(getValue<any>())}</span> },
    { accessorKey: 'platformRoas', header: 'Platform ROAS', size: 120, cell: ({ getValue }) => <span className="num text-muted-foreground">{getValue<any>() ?? '—'}</span> },
    { id: 'orders', header: 'Orders → delivered', size: 140, accessorFn: (r) => r.delivered, cell: ({ row: r }) => <span className="num">{r.original.orders} → {r.original.delivered}</span> },
    { accessorKey: 'deliveredRoas', header: 'Delivered ROAS', size: 120, cell: ({ getValue }) => <span className="num">{getValue<any>() ?? '—'}</span> },
    { accessorKey: 'costPerDelivered', header: 'Cost per delivered', size: 140, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{money(getValue<any>())}</span> },
    { accessorKey: 'contributionPerOrder', header: 'Per delivered order', size: 140, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{money(getValue<any>())}</span> },
  ], [t, fmt, money]);
  if (loading && !d) return <Skeleton className="h-72" />;
  if (error || !d) return <EmptyState title={t('No marketing data')} description={error?.message ?? ''} />;
  return (<>
    <div className="mb-4 flex flex-wrap items-center gap-3"><RangeSwitch label="Period" value={days} onChange={setDays} options={[['30', '30 days'], ['60', '60 days'], ['90', '90 days']]} />
      {d.connections.filter((c: any) => c.status !== 'connected').map((c: any) => <Badge key={c.provider_id} tone="critical">{c.external_account}: {t('not syncing')}</Badge>)}</div>
    <SignalStrip className="mb-4" items={[
      { tone: 'critical', label: t('Campaigns losing money'), count: d.campaigns.filter((c: any) => c.contribution < 0).length },
      { tone: 'success', label: t('Profitable campaigns'), count: d.campaigns.filter((c: any) => c.contribution > 0).length },
      { tone: 'warning', label: t('Delivered ROAS under 1'), count: d.campaigns.filter((c: any) => c.deliveredRoas !== null && c.deliveredRoas < 1).length },
      { tone: 'critical', label: t('Platforms not syncing'), count: d.connections.filter((c: any) => c.status !== 'connected').length, to: '/integrations' },
    ]} />
    <FigureRow className="mb-6">
      <Stat label={t('Ad spend')} value={money(d.totals.spend)} /><Stat label={t('Delivered sales from campaigns')} value={money(d.totals.deliveredRevenue)} />
      <Stat label={t('Delivered ROAS')} value={d.totals.deliveredRoas ?? '—'} hint={t('Delivered sales ÷ spend — not profit')} />
      <Stat label={t('Profit after ads')} value={money(d.totals.contributionAfterAds)} tone={d.totals.contributionAfterAds < 0 ? 'critical' : 'success'} hint={t('After product, delivery and refunds')} />
    </FigureRow>
    <DataTable stateKey="camp" defaultHidden={density !== 'full' ? ['clicks', 'cpm', 'ctrPct', 'cpc', 'platformRoas', 'contributionPerOrder'] : []} columns={cols} data={d.campaigns} exportName="campaign-economics" onRowClick={(r) => nav(`/marketing/campaigns/${r.id}`)} empty={<EmptyState icon={<Megaphone />} title={t('No campaigns in this period')} description={t('Connect an ad account or import an ad report.')} />} />
    <Disclosure title={t('What these numbers mean')}><Details items={Object.entries(d.definitions).map(([k, v]) => [t({ platformRoas: 'Platform ROAS', deliveredRoas: 'Delivered ROAS', contribution: 'Profit after ads' }[k] ?? k), t(v as string)])} /></Disclosure>
    <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Card><CardHeader title={t('Where orders come from')} /><CardBody><Details items={d.sources.map((s: any) => [t(s.source === 'none' ? 'Direct / organic' : s.source === 'meta' ? 'Meta ads' : s.source === 'tiktok' ? 'TikTok ads' : s.source), `${s.orders} ${t('orders')} · ${s.share_pct}%`])} /></CardBody></Card>
      <Card><CardHeader title={t('Spend by platform')} /><CardBody><Details items={d.byPlatform.map((p: any) => [p.platform === 'meta' ? 'Meta' : 'TikTok', `${money(p.spend)} · ${fmt.num(p.clicks)} ${t('clicks')}`])} /></CardBody></Card>
    </div>
  </>);
}

function Organic() {
  const t = useT();
  const { fmt } = useSession();
  const { data: d, loading } = useApi<any>('/marketing/overview?days=180');
  if (loading && !d) return <Skeleton className="h-64" />;
  const o = d?.organic;
  if (!o?.posts.length) return <EmptyState title={t('No organic posts recorded')} description={t('Connect the Instagram / Facebook page or TikTok account to see which content works.')} />;
  return (<>
    <Card className="mb-6"><CardHeader title={t('Which formats work for you')} description={t('Average engagement = interactions ÷ reach')} /><CardBody><Details items={o.byFormat.map((f: any) => [`${f.platform} · ${t(f.format)}`, `${f.avg_engagement_pct}% · ${f.posts} ${t('posts')} · ${t('average reach')} ${fmt.num(f.avg_reach)}`])} /></CardBody></Card>
    <DataTable<any> stateKey="posts" data={o.posts} exportName="organic-posts" empty={null as any} columns={[
      { accessorKey: 'published_at', header: 'Published', size: 120, cell: ({ getValue }) => <span className="num">{fmt.date(getValue<any>())}</span> }, { accessorKey: 'format', header: 'Format', size: 90 },
      { accessorKey: 'caption', header: 'Caption', size: 280 }, { accessorKey: 'product', header: 'Product', size: 180 },
      { accessorKey: 'reach', header: 'Reach', size: 90, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{fmt.num(getValue<any>())}</span> },
      { accessorKey: 'interactions', header: 'Interactions', size: 110, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{fmt.num(getValue<any>())}</span> },
      { accessorKey: 'engagement_rate_pct', header: 'Engagement', size: 110, cell: ({ getValue }) => <span className="num">{getValue<any>()}%</span> },
    ]} />
  </>);
}

function Plans() {
  const t = useT();
  const money = useMoney();
  const { can, notify, fmt } = useSession();
  const { data, loading, reload } = useApi<any[]>('/marketing/plans');
  const [open, setOpen] = useState(false);
  const setStage = async (p: any, i: number) => { try { await api(`/marketing/plans/${p.id}`, { method: 'PATCH', body: { stage: STAGES[i] } }); reload(); } catch (e) { notify((e as Error).message, 'error'); } };
  return (<>
    <div className="mb-4 flex justify-between gap-3"><Hint className="max-w-2xl">{t('A campaign goes from objective to measured business impact. Approval is required before launch; the platform never publishes or spends on its own.')}</Hint>
      {can('marketing:write') && <Button variant="primary" onClick={() => setOpen(true)}><Plus />{t('New campaign plan')}</Button>}</div>
    {loading ? <Skeleton className="h-48" /> : data?.length ? <div className="grid gap-4">{data.map((p) => (
      <Card key={p.id}><CardHeader title={p.name} description={`${t(p.objective)} · ${(p.products ?? []).join(', ')} · ${p.starts_on ? `${fmt.date(p.starts_on)} → ${fmt.date(p.ends_on)}` : t('dates not set')}`}
        actions={<span className="flex flex-wrap items-center gap-2"><StatusBadge kind="plan" value={p.status} />{can('marketing:write') && ['draft'].includes(p.status) && <Button size="sm" variant="primary" onClick={async () => { try { await api(`/marketing/plans/${p.id}/request-approval`, { body: {} }); notify(t('Sent for approval')); reload(); } catch (e) { notify((e as Error).message, 'error'); } }}><Send />{t('Ask for approval')}</Button>}</span>} />
        <CardBody className="grid gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <StagePath className="min-w-0 flex-1" stages={STAGE_LABEL} current={STAGES.indexOf(p.stage)} />
            {can('marketing:write') && STAGES.indexOf(p.stage) < STAGES.length - 1 && <Button size="sm" variant="secondary" onClick={() => setStage(p, STAGES.indexOf(p.stage) + 1)}>{t('Next stage')}: {t(STAGE_LABEL[STAGES.indexOf(p.stage) + 1])}</Button>}
          </div>
          <Details items={[[t('Audience'), p.audience ?? '—'], [t('Angle'), p.angle ?? '—'], [t('Channels'), (p.channels ?? []).join(', ') || '—'], [t('Budget'), p.budget ? money(p.budget) : '—'], [t('Targets'), Object.entries(p.kpi_targets ?? {}).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`).join(' · ') || '—'], [t('Content prepared'), `${p.content_count}`]]} />
          <Link to={`/marketing?tab=studio&plan=${p.id}`} className={`${buttonVariants({ variant: 'subtle', size: 'sm' })} w-fit no-underline`}><PenLine />{t('Prepare content for this plan')}</Link>
        </CardBody></Card>))}</div>
      : <EmptyState icon={<Megaphone />} title={t('No campaign plans')} description={t('Start with an objective and the products to promote.')} />}
    {open && <PlanDialog onClose={(c) => { setOpen(false); if (c) reload(); }} />}
  </>);
}

function PlanDialog({ onClose }: { onClose: (c?: boolean) => void }) {
  const t = useT();
  const { notify } = useSession();
  const products = useApi<any>('/stock/products');
  const [f, setF] = useState({ name: '', objective: 'sales', audience: '', angle: '', budget: '', startsOn: '', endsOn: '', channels: ['instagram'] as string[], productIds: [] as string[] });
  return (
    <Dialog open size="lg" onOpenChange={(o) => !o && onClose()} title={t('New campaign plan')} footer={<><Button variant="ghost" onClick={() => onClose()}>{t('Cancel')}</Button><Button variant="primary" disabled={!f.name.trim()} onClick={async () => {
      try { await api('/marketing/plans', { body: { ...f, budget: f.budget ? Number(f.budget) : null, startsOn: f.startsOn || null, endsOn: f.endsOn || null } }); notify(t('Plan created')); onClose(true); } catch (e) { notify((e as Error).message, 'error'); }
    }}>{t('Create')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Name')} required className="sm:col-span-2"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label={t('Objective')}><Select value={f.objective} onChange={(e) => setF({ ...f, objective: e.target.value })}>{['awareness', 'engagement', 'traffic', 'leads', 'sales', 'launch', 'retention'].map((o) => <option key={o} value={o}>{t(o)}</option>)}</Select></Field>
        <Field label={t('Budget')}><Input inputMode="decimal" value={f.budget} onChange={(e) => setF({ ...f, budget: e.target.value })} /></Field>
        <Field label={t('Audience')}><Input value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value })} /></Field>
        <Field label={t('Angle / message')}><Input value={f.angle} onChange={(e) => setF({ ...f, angle: e.target.value })} /></Field>
        <Field label={t('Starts')}><Input type="date" value={f.startsOn} onChange={(e) => setF({ ...f, startsOn: e.target.value })} /></Field>
        <Field label={t('Ends')}><Input type="date" value={f.endsOn} onChange={(e) => setF({ ...f, endsOn: e.target.value })} /></Field>
        <fieldset className="sm:col-span-2"><legend className="mb-1 text-sm font-medium">{t('Channels')}</legend><div className="flex flex-wrap gap-4">{['instagram', 'facebook', 'tiktok'].map((c) => <Checkbox key={c} label={c} checked={f.channels.includes(c)} onChange={(e) => setF({ ...f, channels: e.currentTarget.checked ? [...f.channels, c] : f.channels.filter((x) => x !== c) })} />)}</div></fieldset>
        <fieldset className="sm:col-span-2"><legend className="mb-1 text-sm font-medium">{t('Products to promote')}</legend><div className="grid max-h-40 gap-0 overflow-auto sm:grid-cols-2">{(products.data?.items ?? []).map((p: any) => <Checkbox key={p.id} label={`${p.name}${p.variant ? ` (${p.variant})` : ''}`} checked={f.productIds.includes(p.id)} onChange={(e) => setF({ ...f, productIds: e.currentTarget.checked ? [...f.productIds, p.id] : f.productIds.filter((x) => x !== p.id) })} />)}</div></fieldset>
      </div>
    </Dialog>
  );
}

function Studio() {
  const t = useT();
  const [sp] = useSearchParams();
  const { can, notify, fmt } = useSession();
  const planId = sp.get('plan');
  const products = useApi<any>('/stock/products');
  const plans = useApi<any[]>('/marketing/plans');
  const content = useApi<any[]>(`/marketing/content${planId ? `?planId=${planId}` : ''}`, [planId]);
  const [f, setF] = useState({ productId: '', kinds: ['hook', 'caption', 'reel_concept'] as string[], language: 'fr', platform: 'instagram', audience: '', angle: '', variants: '2' });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [cal, setCal] = useState(false);
  const generate = async () => {
    setBusy(true);
    try { const r = await api('/marketing/content/generate', { body: { ...f, variants: Number(f.variants), planId: planId || null, audience: f.audience || null, angle: f.angle || null } }); setNote(r.note); notify(`${r.items.length} ${t('drafts created')}`); content.reload(); }
    catch (e) { notify((e as Error).message, 'error'); } finally { setBusy(false); }
  };
  const setStatus = async (id: string, status: string, scheduledFor?: string) => { try { await api(`/marketing/content/${id}`, { method: 'PATCH', body: { status, ...(scheduledFor !== undefined && { scheduledFor }) } }); content.reload(); } catch (e) { notify((e as Error).message, 'error'); } };
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <Card className="h-fit"><CardHeader title={t('Prepare content')} description={t('Written from your real product, price and past results. Nothing is published from here.')} />
        <CardBody className="grid gap-4">
          {planId && <Alert tone="info">{t('For plan')}: {plans.data?.find((p) => p.id === planId)?.name}</Alert>}
          <Field label={t('Product')}><Select value={f.productId} onChange={(e) => setF({ ...f, productId: e.target.value })}><option value="">{t('Choose…')}</option>{(products.data?.items ?? []).map((p: any) => <option key={p.id} value={p.id}>{p.name}{p.variant ? ` (${p.variant})` : ''}</option>)}</Select></Field>
          <fieldset><legend className="mb-1 text-sm font-medium">{t('What to write')}</legend><div className="grid sm:grid-cols-2">{KINDS.map(([k, l]) => <Checkbox key={k} label={t(l)} checked={f.kinds.includes(k)} onChange={(e) => setF({ ...f, kinds: e.currentTarget.checked ? [...f.kinds, k] : f.kinds.filter((x) => x !== k) })} />)}</div></fieldset>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={t('Language')}><Select value={f.language} onChange={(e) => setF({ ...f, language: e.target.value })}>{LANG.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}</Select></Field>
            <Field label={t('Platform')}><Select value={f.platform} onChange={(e) => setF({ ...f, platform: e.target.value })}><option value="instagram">Instagram</option><option value="facebook">Facebook</option><option value="tiktok">TikTok</option></Select></Field>
            <Field label={t('Versions')}><Select value={f.variants} onChange={(e) => setF({ ...f, variants: e.target.value })}><option value="1">1</option><option value="2">2</option><option value="3">3</option></Select></Field>
          </div>
          <Field label={t('Audience')}><Input value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value })} /></Field>
          <Field label={t('Angle')}><Input value={f.angle} onChange={(e) => setF({ ...f, angle: e.target.value })} /></Field>
          {can('marketing:write') && <div className="flex flex-wrap gap-2"><Button variant="primary" loading={busy} disabled={!f.productId || !f.kinds.length} onClick={generate}><PenLine />{t('Prepare drafts')}</Button><Button variant="secondary" onClick={() => setCal(true)}><CalendarDays />{t('Build a calendar')}</Button></div>}
          {note && <Alert tone="warning">{t(note)}</Alert>}
        </CardBody></Card>
      <div className="grid content-start gap-3">
        {content.loading ? <Skeleton className="h-48" /> : content.data?.length ? content.data.map((c) => (
          <Card key={c.id}><CardBody className="grid gap-2">
            <div className="flex flex-wrap items-start justify-between gap-2"><span className="font-medium">{c.title}</span><span className="flex flex-wrap gap-1.5"><Badge tone={c.generated_by === 'ai' ? 'info' : 'neutral'} icon={false}>{t(c.generated_by === 'ai' ? 'AI draft' : c.generated_by === 'template' ? 'Template draft' : 'Written by you')}</Badge><Badge tone="neutral" icon={false}>{c.language.toUpperCase()}</Badge><StatusBadge kind="content" value={c.status} /></span></div>
            {c.body.text && <p className="whitespace-pre-line text-sm">{c.body.text}</p>}{c.body.idea && <p className="text-sm">{c.body.idea}</p>}
            {c.body.steps && <ol className="grid list-decimal gap-0.5 ps-5 text-sm">{c.body.steps.map((s: string) => <li key={s}>{s}</li>)}</ol>}
            {c.body.cta && <p className="text-sm"><span className="font-medium">{t('Call to action')}:</span> {c.body.cta}</p>}
            <p className="text-xs text-muted-foreground">{c.body.objective && `${t('Objective')}: ${c.body.objective}`}{c.body.reason && ` · ${t(c.body.reason)}`}{c.scheduled_for && ` · ${t('planned for')} ${fmt.date(c.scheduled_for)}`}</p>
            {can('marketing:approve') && c.status === 'draft' && <div className="flex flex-wrap gap-2"><Button size="sm" variant="secondary" onClick={() => setStatus(c.id, 'approved')}>{t('Approve')}</Button><Button size="sm" variant="ghost" onClick={() => setStatus(c.id, 'discarded')}>{t('Discard')}</Button></div>}
            {can('marketing:approve') && c.status === 'approved' && <Button size="sm" variant="ghost" className="w-fit" onClick={() => setStatus(c.id, 'published')}>{t('Mark as published (done in the app)')}</Button>}
          </CardBody></Card>))
          : <EmptyState compact icon={<PenLine />} title={t('No content yet')} description={t('Choose a product and what to write.')} />}
      </div>
      {cal && <CalendarDialog products={products.data?.items ?? []} planId={planId} onClose={(c) => { setCal(false); if (c) content.reload(); }} />}
    </div>
  );
}

function CalendarDialog({ products, planId, onClose }: { products: any[]; planId: string | null; onClose: (c?: boolean) => void }) {
  const t = useT();
  const { notify } = useSession();
  const [f, setF] = useState({ productIds: [] as string[], startOn: today(), weeks: '2', perWeek: '3', language: 'fr' });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={t('Build a content calendar')} description={t('Days and formats are chosen from what performed best on your own accounts.')}
      footer={<><Button variant="ghost" onClick={() => onClose()}>{t('Cancel')}</Button><Button variant="primary" disabled={!f.productIds.length} onClick={async () => {
        try { const r = await api('/marketing/content/calendar', { body: { ...f, weeks: Number(f.weeks), perWeek: Number(f.perWeek), planId } }); notify(`${r.entries.length} ${t('entries planned')} — ${t(r.basis)}`); onClose(true); } catch (e) { notify((e as Error).message, 'error'); }
      }}>{t('Build')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Start')}><Input type="date" value={f.startOn} onChange={(e) => setF({ ...f, startOn: e.target.value })} /></Field>
        <Field label={t('Language')}><Select value={f.language} onChange={(e) => setF({ ...f, language: e.target.value })}>{LANG.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}</Select></Field>
        <Field label={t('Weeks')}><Input inputMode="numeric" value={f.weeks} onChange={(e) => setF({ ...f, weeks: e.target.value })} /></Field>
        <Field label={t('Posts per week')}><Input inputMode="numeric" value={f.perWeek} onChange={(e) => setF({ ...f, perWeek: e.target.value })} /></Field>
        <fieldset className="sm:col-span-2"><legend className="mb-1 text-sm font-medium">{t('Products')}</legend><div className="grid max-h-40 overflow-auto sm:grid-cols-2">{products.map((p) => <Checkbox key={p.id} label={p.name} checked={f.productIds.includes(p.id)} onChange={(e) => setF({ ...f, productIds: e.currentTarget.checked ? [...f.productIds, p.id] : f.productIds.filter((x) => x !== p.id) })} />)}</div></fieldset>
      </div>
    </Dialog>
  );
}

function Research() {
  const t = useT();
  return (
    <Card><CardHeader title={t('Market, competitor and trend research')} description={t('Research uses public sources only and keeps every source link and date. Competitors’ private spend, sales or conversions are never claimed.')} />
      <CardBody className="grid gap-3 text-sm">
        <p>{t('Ask questions such as “What prices do competitors show for portable blenders?” or “Which hooks do popular beauty Reels in Algeria use?”.')}</p>
        <Link to="/market" className={`${buttonVariants({ variant: 'primary' })} w-fit no-underline`}>{t('Open market research')}</Link>
      </CardBody></Card>
  );
}

export function CampaignDetail() {
  const { id } = useParams();
  const t = useT();
  const money = useMoney();
  const { fmt } = useSession();
  const { data, loading, error } = useApi<any>(`/marketing/campaigns/${id}?days=90`);
  if (loading && !data) return <Skeleton className="h-72" />;
  if (error || !data) return <EmptyState title={t('This campaign could not be found')} description={error?.message ?? ''} />;
  const c = data.campaign, p = data.performance;
  return (
    <div>
      <PageHeader back={{ to: '/marketing', label: 'Marketing' }} title={c.name} meta={<><span>{c.platform === 'meta' ? 'Meta' : 'TikTok'}</span><span>{t(c.objective ?? '')}</span>{c.synthetic && <Badge tone="neutral" icon={false}>{t('Synthetic platform data')}</Badge>}</>} />
      {p && <FigureRow className="mb-6">
        <Stat label={t('Spend')} value={money(p.spend)} hint={`${fmt.num(p.clicks)} ${t('clicks')} · CTR ${p.ctrPct}%`} />
        <Stat label={t('Platform-reported')} value={`${fmt.num(p.reported_conversions)} ${t('conv.')}`} hint={`ROAS ${p.platformRoas ?? '—'} (${t('platform attribution')})`} />
        <Stat label={t('Store orders')} value={`${p.orders}`} hint={`${p.confirmed} ${t('confirmed')} · ${p.lost} ${t('cancelled or returned')}`} />
        <Stat label={t('Delivered')} value={`${p.delivered}`} hint={`${money(p.delivered_revenue)} · ROAS ${p.deliveredRoas ?? '—'}`} />
        <Stat label={t('Profit after ads')} value={money(p.contribution)} tone={p.contribution < 0 ? 'critical' : 'success'} hint={`${money(p.contributionPerOrder)} ${t('per delivered order')}`} />
      </FigureRow>}
      <Section title={t('Ad sets and ads')}><DataTable<any> stateKey="grp" data={data.groups} exportName="ad-groups" empty={<p className="text-sm text-muted-foreground">{t('No ad sets.')}</p>} columns={[
        { accessorKey: 'name', header: 'Name', size: 220, cell: ({ row: r }) => <span className={r.original.level === 'ad' ? 'ps-4' : 'font-medium'}>{r.original.name}</span> }, { accessorKey: 'level', header: 'Level', size: 100, cell: ({ getValue }) => t(String(getValue<any>() ?? '')) },
        { accessorKey: 'audience', header: 'Audience', size: 180 }, { accessorKey: 'format', header: 'Format', size: 90 }, { accessorKey: 'hook', header: 'Hook', size: 200 }, { accessorKey: 'product', header: 'Product', size: 170 },
        { accessorKey: 'spend', header: 'Spend', size: 100, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{money(getValue<any>())}</span> }, { accessorKey: 'ctr_pct', header: 'CTR', size: 70 }, { accessorKey: 'cpc', header: 'CPC', size: 80 },
      ]} /></Section>
      <Section title={t('Orders from this campaign')}><DataTable<any> stateKey="co" data={data.orders} exportName="campaign-orders" empty={<p className="text-sm text-muted-foreground">{t('No orders linked.')}</p>} columns={[
        { accessorKey: 'external_ref', header: 'Order', size: 110, cell: ({ row: r }) => <Link to={`/orders/${r.original.id}`}>{r.original.external_ref}</Link> }, { accessorKey: 'ordered_at', header: 'Placed', size: 130, cell: ({ getValue }) => fmt.date(getValue<any>()) },
        { accessorKey: 'region', header: 'Region', size: 120 }, { accessorKey: 'total', header: 'Total', size: 110, meta: { align: 'end' }, cell: ({ getValue }) => money(getValue<any>()) }, { accessorKey: 'status', header: 'Status', size: 140, cell: ({ getValue }) => <StatusBadge kind="order" value={getValue<any>()} /> },
      ]} /></Section>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BookUser, Calculator, CheckCircle2, Clock, CreditCard, FileSpreadsheet, Loader2, Lock, Megaphone, MessageCircle, Plug, RefreshCw, Search, ShoppingBag, Sparkles, Store, Truck, Unplug, Users, Zap } from 'lucide-react';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { cn } from '../design-system/cn';
import { AiStatus } from '../app/ai-status';
import { Alert, Badge, Button, buttonVariants, Card, CardBody, Details, Dialog, Disclosure, Field, Input, Skeleton } from '../design-system/primitives';
import { EmptyState, PageHeader, Section, StatusBadge } from '../design-system/patterns';

const CATS: [string, string, typeof Plug][] = [['pos', 'Till & POS', Store], ['ecommerce', 'Online store', ShoppingBag], ['social_ads', 'Social & ads', Megaphone], ['messaging', 'Messaging', MessageCircle], ['delivery', 'Delivery', Truck],
  ['payments', 'Bank & payments', CreditCard], ['accounting', 'Accounting', Calculator], ['crm', 'CRM', BookUser], ['team', 'Team & calendar', Users], ['files', 'Files & sheets', FileSpreadsheet]];
const ICON = Object.fromEntries(CATS.map(([k, , I]) => [k, I])) as Record<string, typeof Plug>;
const DATA: Record<string, string> = { transaction: 'sales', product: 'products', customer: 'customers', expense: 'costs', supplier: 'suppliers', inventory: 'stock' };
const STEPS = ['Opening the sign-in page', 'Approving read-only access', 'Bringing in your data'];

export default function Integrations() {
  const t = useT();
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const { can, fmt, notify, advanced } = useSession();
  const dir = useApi<any[]>('/integrations/directory');
  const conns = useApi<any[]>('/integrations/connections');
  const [connect, setConnect] = useState<any>(null);
  const [account, setAccount] = useState('');
  const [step, setStep] = useState(-1);
  const [cat, setCat] = useState('all');
  const [q, setQ] = useState('');
  const result = sp.get('result');
  useEffect(() => { if (result) conns.reload(); }, [result]);
  const active = (conns.data ?? []).filter((c) => c.status !== 'revoked');
  const past = (conns.data ?? []).filter((c) => c.status === 'revoked');
  const broken = active.filter((c) => ['error', 'expired'].includes(c.status));
  const connectedIds = new Set(active.map((c) => c.provider_id));
  const prov = (id: string) => dir.data?.find((x) => x.id === id);
  const ai = useApi<any[]>('/ai/advice/platforms');
  const recommended = (ai.data?.length ? ai.data.map((a) => ({ ...prov(a.id), recommended: a.reason })).filter((d) => d.id) : (dir.data ?? []).filter((d) => d.recommended))
    .filter((d: any) => !connectedIds.has(d.id));
  const shown = useMemo(() => (dir.data ?? []).filter((d) => (cat === 'all' || d.category === cat) && (!q || `${d.name} ${d.blurb}`.toLowerCase().includes(q.toLowerCase()))), [dir.data, cat, q]);
  const synced = active.reduce((a, c) => a + (c.records_synced ?? 0), 0);

  const start = async () => {
    setStep(0);
    for (let i = 1; i <= STEPS.length; i++) { await new Promise((r) => setTimeout(r, 750)); setStep(i); }
    try {
      const r = await api('/integrations/connections', { body: { providerId: connect.id, account: account.trim() } });
      setConnect(null); setStep(-1);
      if (String(r.authorizeUrl).startsWith('/')) { nav(r.authorizeUrl); window.scrollTo({ top: 0, behavior: 'smooth' }); } else location.href = r.authorizeUrl;
    } catch (e) { setStep(-1); notify((e as Error).message, 'error'); }
  };
  const open = (d: any) => { setAccount(''); setStep(-1); setConnect(d); };

  return (
    <div>
      <PageHeader title={t('Connected Platforms')} description={t('Connect the tools you already use so your sales, products, customers and costs update by themselves. You sign in on their site; we never see your password, we only read, and you can disconnect at any time.')} />
      {result === 'connected' && <Alert tone="success" className="mb-6" title={`${prov(sp.get('provider') ?? '')?.name ?? t('Platform')} ${t('is connected')}`} action={<Button size="sm" variant="ghost" onClick={() => setSp({})}>{t('Close')}</Button>}>{t('Your data is coming in now. The first update usually takes a few minutes; new findings will appear on your home page.')}</Alert>}
      {result && result !== 'connected' && <Alert tone="critical" className="mb-6" title={t('The connection did not complete')}>{t('See the details on the connection below and try again.')}</Alert>}

      {/* ── at a glance ── */}
      {conns.data && <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Glance icon={<Plug />} label={t('Connected')} value={active.length - broken.length} hint={`${t('of')} ${active.length}`} />
        <Glance icon={<RefreshCw />} label={t('Need attention')} value={broken.length} tone={broken.length ? 'warning' : 'success'} hint={broken.length ? t('Updates stopped') : t('All updating')} />
        <Glance icon={<Zap />} label={t('Records brought in')} value={fmt.num(synced)} hint={t('without typing')} />
        <Glance icon={<Clock />} label={t('Time saved')} value={`~${Math.max(1, Math.round(synced / 120))} h`} hint={t('per month, estimated')} />
      </div>}

      {broken.map((c) => (
        <Alert key={c.id} tone={c.status === 'expired' ? 'warning' : 'critical'} className="mb-4" title={`${prov(c.provider_id)?.name ?? c.provider_id}: ${t(c.status === 'expired' ? 'sign in again to keep data updating' : 'updates stopped')}`}
          action={can('integrations:manage') && (c.status === 'expired' ? <Button size="sm" variant="primary" onClick={() => open(prov(c.provider_id))}>{t('Reconnect')}</Button> : <Button size="sm" variant="secondary" onClick={async () => { await api(`/integrations/connections/${c.id}/sync`, { body: {} }); notify(t('Updating now')); conns.reload(); }}><RefreshCw />{t('Try again')}</Button>)}>
          {advanced ? c.last_error : t(c.status === 'expired' ? 'The permission you gave has expired, which is normal every few weeks. It takes one minute.' : 'The platform did not answer. We will keep retrying; you can also try now.')} {t('Last good update')}: {fmt.dateTime(c.last_success_at)}.
        </Alert>
      ))}

      <Section title={t('Your connections')}>
        {conns.loading ? <Skeleton className="h-32" /> : active.length ? <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{active.map((c) => {
          const d = prov(c.provider_id); const I = ICON[d?.category] ?? Plug;
          const ok = c.status === 'connected';
          return (
            <Card key={c.id} className={cn(!ok && 'border-warning/50')}><CardBody className="grid gap-4">
              <div className="flex flex-wrap items-start gap-3"><span className="grid size-11 place-items-center rounded-lg bg-primary-soft text-primary-text"><I className="size-5" aria-hidden /></span>
                <div className="min-w-0 flex-1"><p className="font-semibold">{d?.name ?? c.provider_id}</p><p className="truncate text-sm text-muted-foreground">{c.external_account}</p></div><StatusBadge kind="connection" value={c.status} /></div>
              <div className="grid grid-cols-3 gap-3 rounded-lg bg-surface-secondary px-3 py-2.5 text-sm">
                <div><p className="text-xs text-muted-foreground">{t('Brought in')}</p><p className="num font-semibold">{fmt.num(c.records_synced ?? 0)}</p></div>
                <div><p className="text-xs text-muted-foreground">{t('Last update')}</p><p className="font-semibold">{c._new ? t('Just now') : fmt.dateTime(c.last_success_at)}</p></div>
                <div><p className="text-xs text-muted-foreground">{t('Connection health')}</p><div className="mt-1.5 h-2 rounded-full bg-border"><div className={cn('h-2 rounded-full', (c.health ?? 0) >= 70 ? 'bg-success' : (c.health ?? 0) >= 40 ? 'bg-warning' : 'bg-critical')} style={{ width: `${c.health ?? 0}%` }} /></div></div>
              </div>
              {d?.unlocks && <div><p className="mb-1.5 text-xs font-medium text-muted-foreground">{t('What it gives you')}</p><ul className="flex flex-wrap gap-1.5">{d.unlocks.map((u: string) => <li key={u} className="inline-flex items-center gap-1 rounded-full bg-success-tint px-2.5 py-0.5 text-xs text-success-text"><CheckCircle2 className="size-3" aria-hidden />{t(u)}</li>)}</ul></div>}
              <Details items={[[t('Brings in'), (c.data_types ?? []).map((x: string) => t(DATA[x] ?? x)).join(', ')], [t('Access'), <span className="inline-flex items-center gap-1"><Lock className="size-3.5" aria-hidden />{t(c.can_write ? 'Read and change' : 'Read only')}</span>]]} />
              {advanced && <Disclosure title={t('Technical details')}><Details items={[[t('Granted scopes'), (c.scopes ?? []).join(', ') || '—'], [t('Sync every'), `${c.sync_interval_minutes ?? 360} min`], [t('Recent syncs'), (c.runs ?? []).slice(0, 5).map((r: any) => `${r.kind} ${r.status} ${fmt.dateTime(r.started_at)}`).join(' · ') || '—']]} /></Disclosure>}
              {can('integrations:manage') && <div className="flex flex-wrap gap-2">
                {ok && <Button size="sm" variant="secondary" onClick={async () => { await api(`/integrations/connections/${c.id}/sync`, { body: {} }); notify(t('Updating now')); conns.reload(); }}><RefreshCw />{t('Update now')}</Button>}
                <Button size="sm" variant="ghost" onClick={async () => { if (!confirm(t('Disconnect and remove our access? Data already brought in stays.'))) return; await api(`/integrations/connections/${c.id}/disconnect`, { body: {} }); notify(t('Disconnected')); conns.reload(); }}><Unplug />{t('Disconnect')}</Button>
              </div>}
            </CardBody></Card>
          );
        })}</div> : <EmptyState compact icon={<Plug />} title={t('Nothing connected yet')} description={t('Connecting is optional. You can always add information by dropping files instead.')} />}
      </Section>

      {recommended.length > 0 && <Section title={<span className="inline-flex items-center gap-2"><Sparkles className="size-4 text-primary-text" aria-hidden />{t('Recommended for you')}</span>} description={<span className="grid gap-1.5">{t('Picked from what your data shows. Each one removes manual work or fills a gap in your figures.')}<AiStatus loading={ai.loading} ok={!!ai.data} className="justify-self-start" /></span>}>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">{recommended.slice(0, 4).map((d) => {
          const I = ICON[d.category] ?? Plug;
          return (
            <Card key={d.id} className="border-primary/30"><CardBody className="flex h-full flex-col gap-3">
              <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-lg bg-primary text-primary-foreground"><I className="size-5" aria-hidden /></span><div className="min-w-0 flex-1"><p className="font-semibold">{t(d.name)}</p><p className="text-xs text-muted-foreground">{t('About')} {d.setupMinutes} {t('min to set up')}</p></div></div>
              <p className="flex flex-1 gap-2 rounded-md bg-primary-soft px-3 py-2 text-sm"><Sparkles className="mt-0.5 size-4 shrink-0 text-primary-text" aria-hidden /><span>{t(d.recommended)}</span></p>
              {can('integrations:manage') && <Button variant="primary" className="self-start" onClick={() => open(d)}>{t('Connect')} {t(d.name)}</Button>}
            </CardBody></Card>
          );
        })}</div>
      </Section>}

      <Section title={t('All platforms')}>
        <div className="mb-4 grid gap-3">
          <div className="relative max-w-sm"><Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden /><Input className="ps-9" placeholder={t('Search a platform')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('Search a platform')} /></div>
          <div className="flex flex-wrap gap-2" role="tablist" aria-label={t('Category')}>
            {[['all', 'All', Plug] as const, ...CATS].map(([k, label, I]) => (
              <button key={k} role="tab" aria-selected={cat === k} onClick={() => setCat(k)} className={cn('inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors', cat === k ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-surface hover:border-input')}><I className="size-3.5" aria-hidden />{t(label)}</button>
            ))}
          </div>
        </div>
        {dir.loading ? <Skeleton className="h-40" /> : shown.length ? <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{shown.map((d) => {
          const I = ICON[d.category] ?? Plug; const on = connectedIds.has(d.id);
          return (
            <Card key={d.id} className="flex flex-col"><CardBody className="flex flex-1 flex-col gap-3">
              <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-lg bg-surface-secondary text-foreground"><I className="size-5" aria-hidden /></span><p className="min-w-0 flex-1 font-semibold">{t(d.name)}</p>{on && <Badge tone="success">{t('Connected')}</Badge>}</div>
              <p className="flex-1 text-sm text-muted-foreground">{t(d.blurb)}</p>
              <div className="flex flex-wrap gap-1.5">{d.dataTypes.map((x: string) => <Badge key={x} tone="neutral" icon={false}>{t(DATA[x] ?? x)}</Badge>)}</div>
              {d.authMethod === 'file_upload' ? <Link to="/data?tab=uploads" className={buttonVariants({ variant: 'secondary' }) + ' no-underline'}>{t('Upload files')}</Link>
                : !on && can('integrations:manage') && <Button variant="secondary" onClick={() => open(d)}>{t('Connect')}</Button>}
            </CardBody></Card>
          );
        })}</div> : <EmptyState compact title={t('No platform matches')} description={t('Try another word, or upload an export file — it works with any tool.')} />}
      </Section>
      {past.length > 0 && <Section title={t('Disconnected')}><ul className="grid gap-2">{past.map((c) => <li key={c.id} className="text-sm text-muted-foreground">{prov(c.provider_id)?.name ?? c.provider_id} · {c.external_account} · {fmt.date(c.revoked_at)}</li>)}</ul></Section>}

      <Dialog open={!!connect} onOpenChange={(o) => !o && step < 0 && setConnect(null)} title={`${t('Connect')} ${connect ? t(connect.name) : ''}`}
        description={t('You will sign in on their site and approve read-only access, then come straight back here.')}
        footer={step < 0 && <><Button variant="ghost" onClick={() => setConnect(null)}>{t('Cancel')}</Button><Button variant="primary" disabled={account.trim().length < 2} onClick={start}>{t('Continue to sign in')}</Button></>}>
        {connect && (step >= 0 ? (
          <ol className="grid gap-3 py-2" aria-live="polite">{STEPS.map((s, i) => (
            <li key={s} className={cn('flex items-center gap-3 text-sm', i > step && 'text-muted-foreground')}>
              {i < step ? <CheckCircle2 className="size-5 text-success" aria-hidden /> : i === step ? <Loader2 className="size-5 animate-spin text-primary" aria-hidden /> : <span className="size-5 rounded-full border-2 border-border" aria-hidden />}{t(s)}
            </li>))}</ol>
        ) : <div className="grid gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-border p-3"><p className="text-xs font-medium text-muted-foreground">{t('We will read')}</p><p className="mt-1 text-sm font-semibold">{connect.dataTypes.map((x: string) => t(DATA[x] ?? x)).join(', ')}</p><p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><Lock className="size-3" aria-hidden />{t('We cannot change anything there.')}</p></div>
            <div className="rounded-lg border border-success/40 bg-success-tint p-3"><p className="text-xs font-medium text-success-text">{t('You will get')}</p><ul className="mt-1 grid gap-0.5 text-sm">{connect.unlocks?.map((u: string) => <li key={u}>• {t(u)}</li>)}</ul></div>
          </div>
          <Field label={t(['shopify', 'woocommerce', 'youcan'].includes(connect.id) ? 'Your store address' : 'Account name')} hint={['shopify', 'woocommerce', 'youcan'].includes(connect.id) ? t('e.g. mystore or mystore.myshopify.com') : t('A name to recognise this connection')}><Input autoFocus value={account} onChange={(e) => setAccount(e.target.value)} /></Field>
          {advanced && <p className="text-xs text-muted-foreground">{t('Scopes requested')}: {connect.scopes.join(', ')}</p>}
        </div>)}
      </Dialog>
      {!can('integrations:manage') && <p className="mt-8 text-sm text-muted-foreground">{t('Only administrators can connect or disconnect platforms.')}</p>}
    </div>
  );
}

function Glance({ icon, label, value, hint, tone }: { icon: React.ReactNode; label: string; value: React.ReactNode; hint?: string; tone?: 'warning' | 'success' }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3.5">
      <span className="grid size-9 shrink-0 place-items-center rounded-md bg-primary-soft text-primary-text [&_svg]:size-4">{icon}</span>
      <div className="min-w-0"><p className="text-[0.8125rem] text-muted-foreground">{label}</p><p className={cn('num font-heading text-xl font-bold', tone === 'warning' && 'text-warning-text')}>{value}</p>{hint && <p className="text-xs text-muted-foreground">{hint}</p>}</div>
    </div>
  );
}

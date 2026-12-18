import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Megaphone, Plug, RefreshCw, ShoppingBag, Store, Unplug, FileSpreadsheet } from 'lucide-react';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { Alert, Badge, Button, buttonVariants, Card, CardBody, Details, Dialog, Disclosure, Field, Input, Skeleton } from '../design-system/primitives';
import { EmptyState, PageHeader, Section, StatusBadge } from '../design-system/patterns';

const ICON: Record<string, typeof Plug> = { ecommerce: ShoppingBag, pos: Store, social_ads: Megaphone, files: FileSpreadsheet };
const BLURB: Record<string, string> = {
  csv_excel: 'Upload exports from any system. Works with every tool that can save a spreadsheet.',
  shopify: 'Bring in your online orders, products and customers automatically.',
  square: 'Bring in till sales, products, customers and your store locations.',
  meta_ads: 'Bring in what you spend on Facebook and Instagram ads, day by day.',
};
const DATA: Record<string, string> = { transaction: 'sales', product: 'products', customer: 'customers', expense: 'costs', supplier: 'suppliers', inventory: 'stock' };

export default function Integrations() {
  const t = useT();
  const [sp] = useSearchParams();
  const { can, fmt, notify, advanced } = useSession();
  const dir = useApi<any[]>('/integrations/directory');
  const conns = useApi<any[]>('/integrations/connections');
  const [connect, setConnect] = useState<any>(null);
  const [account, setAccount] = useState('');
  const result = sp.get('result');
  const active = (conns.data ?? []).filter((c) => c.status !== 'revoked');
  const past = (conns.data ?? []).filter((c) => c.status === 'revoked');
  return (
    <div>
      <PageHeader title={t('Connected Platforms')} description={t('Connect the tools you already use so your sales, products, customers and costs update automatically. You sign in on their site; we never ask for your password, and you can disconnect at any time.')} />
      {result && <Alert tone={result === 'connected' ? 'success' : 'critical'} className="mb-6" title={t(result === 'connected' ? 'Connected — your data is being brought in now' : 'The connection did not complete')}>{result !== 'connected' && t('See the details on the connection below and try again.')}</Alert>}

      <Section title={t('Your connections')}>
        {conns.loading ? <Skeleton className="h-32" /> : active.length ? <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{active.map((c) => {
          const d = dir.data?.find((x) => x.id === c.provider_id);
          const I = ICON[d?.category] ?? Plug;
          return (
            <Card key={c.id}><CardBody className="grid gap-4">
              <div className="flex flex-wrap items-start gap-3"><span className="grid size-10 place-items-center rounded-lg bg-primary-soft text-primary-text"><I className="size-5" aria-hidden /></span>
                <div className="min-w-0 flex-1"><p className="font-semibold">{d?.name ?? c.provider_id}</p><p className="truncate text-sm text-muted-foreground">{c.external_account}</p></div><StatusBadge kind="connection" value={c.status} /></div>
              {c.last_error && c.status !== 'connected' && <Alert tone={c.status === 'expired' ? 'warning' : 'critical'} title={t(c.status === 'expired' ? 'Sign in again to keep data updating' : 'Updating stopped')}>{advanced ? c.last_error : t('The platform refused or did not answer. Try “Update now”; if it keeps failing, reconnect.')}</Alert>}
              <Details items={[[t('Brings in'), (c.data_types ?? []).map((x: string) => t(DATA[x] ?? x)).join(', ')], [t('Access'), t(c.can_write ? 'Read and change' : 'Read only')], [t('Last update'), fmt.dateTime(c.last_success_at)]]} />
              {advanced && <Disclosure title={t('Technical details')}><Details items={[[t('Granted scopes'), (c.scopes ?? []).join(', ') || '—'], [t('Sync every'), `${c.sync_interval_minutes ?? 360} min`], [t('Recent syncs'), (c.runs ?? []).slice(0, 5).map((r: any) => `${r.kind} ${r.status} ${fmt.dateTime(r.started_at)}`).join(' · ') || '—']]} /></Disclosure>}
              {can('integrations:manage') && <div className="flex flex-wrap gap-2">
                {['connected', 'error'].includes(c.status) && <Button size="sm" variant="secondary" onClick={async () => { await api(`/integrations/connections/${c.id}/sync`, { body: {} }); notify(t('Updating now')); conns.reload(); }}><RefreshCw />{t('Update now')}</Button>}
                <Button size="sm" variant="ghost" onClick={async () => { if (!confirm(t('Disconnect and remove our access? Data already brought in stays.'))) return; await api(`/integrations/connections/${c.id}/disconnect`, { body: {} }); notify(t('Disconnected')); conns.reload(); }}><Unplug />{t('Disconnect')}</Button>
              </div>}
            </CardBody></Card>
          );
        })}</div> : <EmptyState compact icon={<Plug />} title={t('Nothing connected yet')} description={t('Connecting is optional. You can always add information by dropping files instead.')} />}
      </Section>

      <Section title={t('Available connections')}>
        {dir.loading ? <Skeleton className="h-40" /> : <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">{dir.data?.map((d) => {
          const I = ICON[d.category] ?? Plug;
          return (
            <Card key={d.id} className="flex flex-col"><CardBody className="flex flex-1 flex-col gap-3">
              <span className="grid size-10 place-items-center rounded-lg bg-surface-secondary text-foreground"><I className="size-5" aria-hidden /></span>
              <p className="font-semibold">{t(d.name)}</p>
              <p className="flex-1 text-sm text-muted-foreground">{t(BLURB[d.id] ?? '')}</p>
              <div className="flex flex-wrap gap-1.5">{d.dataTypes.map((x: string) => <Badge key={x} tone="neutral" icon={false}>{t(DATA[x] ?? x)}</Badge>)}</div>
              {d.authMethod === 'file_upload' ? <Link to="/data?tab=uploads" className={buttonVariants({ variant: 'secondary' }) + ' no-underline'}>{t('Upload files')}</Link>
                : d.unavailableReason ? <p className="rounded-md bg-surface-secondary px-3 py-2 text-xs text-muted-foreground">{t('Not available yet — your administrator needs to switch it on.')}{advanced && <span className="mt-1 block">{d.unavailableReason}</span>}</p>
                  : can('integrations:manage') && <Button variant="primary" onClick={() => { setAccount(''); setConnect(d); }}>{t('Connect')}</Button>}
            </CardBody></Card>
          );
        })}</div>}
      </Section>
      {past.length > 0 && <Section title={t('Disconnected')}><ul className="grid gap-2">{past.map((c) => <li key={c.id} className="text-sm text-muted-foreground">{c.provider_id} · {c.external_account} · {fmt.date(c.revoked_at)}</li>)}</ul></Section>}

      <Dialog open={!!connect} onOpenChange={(o) => !o && setConnect(null)} title={`${t('Connect')} ${connect?.name ?? ''}`}
        description={t('Next, you will sign in on their site and approve read access. You come straight back here.')}
        footer={<><Button variant="ghost" onClick={() => setConnect(null)}>{t('Cancel')}</Button><Button variant="primary" disabled={account.trim().length < 2} onClick={async () => { try { const r = await api('/integrations/connections', { body: { providerId: connect.id, account: account.trim() } }); location.href = r.authorizeUrl; } catch (e) { notify((e as Error).message, 'error'); } }}>{t('Continue to sign in')}</Button></>}>
        {connect && <div className="grid gap-4">
          <p className="text-sm">{t('We will be able to read')}: <strong>{connect.dataTypes.map((x: string) => t(DATA[x] ?? x)).join(', ')}</strong>. {t('We cannot change anything there.')}</p>
          <Field label={t(connect.id === 'shopify' ? 'Your shop address' : 'Account name')} hint={connect.id === 'shopify' ? t('e.g. mystore or mystore.myshopify.com') : t('A name to recognise this connection')}><Input value={account} onChange={(e) => setAccount(e.target.value)} /></Field>
          {advanced && <p className="text-xs text-muted-foreground">{t('Scopes requested')}: {connect.scopes.join(', ')}</p>}
        </div>}
      </Dialog>
      {!can('integrations:manage') && <p className="mt-8 text-sm text-muted-foreground">{t('Only administrators can connect or disconnect platforms.')}</p>}
    </div>
  );
}

import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { ColumnDef } from '@tanstack/react-table';
import { MessageSquareWarning, Plus, Users } from 'lucide-react';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { DataTable } from '../design-system/data-table';
import { Badge, Button, Card, CardBody, CardHeader, Details, Dialog, Field, Input, Select, Skeleton, Tabs, Textarea } from '../design-system/primitives';
import { EmptyState, PageHeader, Section, StatusBadge } from '../design-system/patterns';
import { Stat, useMoney, useDensity, FigureRow } from './ops/kit';
import { ClientInsightDialog } from '../app/client-insight';

const SEGMENT: Record<string, [string, 'success' | 'info' | 'neutral']> = { loyal: ['Loyal', 'success'], returning: ['Returning', 'info'], one_time: ['One purchase', 'neutral'], no_purchases: ['No purchases yet', 'neutral'] };

export default function Customers() {
  const t = useT();
  const density = useDensity();
  const nav = useNavigate();
  const money = useMoney();
  const { can, fmt, ws } = useSession();
  const [tab, setTab] = useState('list');
  const { data, loading, error, reload } = useApi<any[]>('/customers');
  const feedback = useApi<any[]>(tab === 'feedback' ? '/feedback' : null, [tab]);
  const [add, setAdd] = useState(false);
  const [fb, setFb] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const shop = ws.workspace?.profile === 'shop';
  const counts = useMemo(() => Object.fromEntries(Object.keys(SEGMENT).map((k) => [k, (data ?? []).filter((c) => c.segment === k).length])), [data]);
  const cols = useMemo<ColumnDef<any>[]>(() => [
    { accessorKey: 'name', header: 'Customer', size: 220, cell: ({ row: r }) => <span className="grid"><span className="font-medium">{r.original.name}</span><span className="text-xs text-muted-foreground">{r.original.phone ?? r.original.email ?? ''}</span></span> },
    { accessorKey: 'segment', header: 'Pattern', size: 150, cell: ({ getValue }) => { const s = SEGMENT[getValue<any>()]; return <Badge tone={s?.[1] ?? 'neutral'} icon={false}>{t(s?.[0] ?? '')}</Badge>; } },
    { accessorKey: 'purchases', header: 'Purchases', size: 100, cell: ({ getValue }) => <span className="num">{getValue<any>()}</span> },
    { accessorKey: 'total_spent', header: 'Total spent', size: 130, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{money(getValue<any>())}</span> },
    { accessorKey: 'avg_purchase', header: 'Average', size: 110, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{money(getValue<any>())}</span> },
    { accessorKey: 'last_purchase', header: 'Last purchase', size: 130, cell: ({ getValue }) => <span className="num">{fmt.date(getValue<any>())}</span> },
    { accessorKey: 'region', header: 'Region', size: 120, cell: ({ row: r }) => r.original.region ?? r.original.city ?? '' },
    { accessorKey: 'complaints', header: 'Complaints', size: 110, cell: ({ getValue }) => getValue<any>() ? <Badge tone="warning" icon={false}>{getValue<any>()}</Badge> : '' },
  ], [t, fmt, money]);
  return (
    <div>
      <PageHeader title={t('Customers')} description={t(shop ? 'Register only the customers you want to follow — most walk-in sales stay anonymous. Purchase history fills in by itself.' : 'Who buys, how often and how much. History comes from recorded sales, orders and invoices.')}
        actions={can('customers:write') && <><Button variant="secondary" onClick={() => setFb(true)}><MessageSquareWarning />{t('Record a complaint or review')}</Button><Button variant="primary" onClick={() => setAdd(true)}><Plus />{t('New customer')}</Button></>} />
      {data && <FigureRow className="mb-6">
        <Stat label={t('Loyal (4+ purchases)')} value={counts.loyal} /><Stat label={t('Returning (2–3)')} value={counts.returning} /><Stat label={t('One purchase')} value={counts.one_time} /><Stat label={t('Customers')} value={data.length} />
      </FigureRow>}
      <Tabs className="mb-4" value={tab} onValueChange={setTab} items={[{ value: 'list', label: t('Customers') }, { value: 'feedback', label: t('Complaints & reviews') }]} />
      {tab === 'list' ? <DataTable stateKey="cust" defaultHidden={density === 'simple' ? ['segment', 'avg_purchase', 'region', 'complaints'] : density === 'standard' ? ['avg_purchase'] : []} columns={cols} data={data ?? undefined} loading={loading} error={error} exportName="customers" searchPlaceholder="Search name, phone or email" onRowClick={(r) => setOpen(r.id)}
        filters={[{ id: 'segment', label: 'Pattern', options: Object.entries(SEGMENT).map(([value, [label]]) => ({ value, label })) }]}
        empty={<EmptyState icon={<Users />} title={t('No customers recorded')} description={t('Add the customers you want to follow, or import a customer list.')} />} />
        : <DataTable stateKey="fb" data={feedback.data ?? undefined} loading={feedback.loading} exportName="feedback" columns={[
          { accessorKey: 'occurred_at', header: 'When', size: 140, cell: ({ getValue }) => <span className="num">{fmt.date(getValue<any>())}</span> },
          { accessorKey: 'kind', header: 'Type', size: 120, cell: ({ getValue }) => t(String(getValue<any>())) }, { accessorKey: 'product', header: 'Product', size: 200 },
          { accessorKey: 'customer', header: 'Customer', size: 160 }, { accessorKey: 'body', header: 'What was said', size: 300 },
          { accessorKey: 'status', header: 'Status', size: 120, cell: ({ row: r }) => can('customers:write') ? <Select value={r.original.status} aria-label={t('Status')} onClick={(e) => e.stopPropagation()} onChange={async (e) => { await api(`/feedback/${r.original.id}/status`, { body: { status: e.target.value } }); feedback.reload(); }}><option value="open">{t('Open')}</option><option value="resolved">{t('Resolved')}</option><option value="dismissed">{t('Dismissed')}</option></Select> : t(r.original.status) },
        ]} empty={<EmptyState compact title={t('No complaints or reviews recorded')} description={t('Recording them lets the platform spot products or services that cause problems.')} />} />}
      <ClientInsightDialog id={open} onClose={() => setOpen(null)} />
      {add && <CustomerDialog onClose={(c) => { setAdd(false); if (c) reload(); }} />}
      {fb && <FeedbackDialog onClose={(c) => { setFb(false); if (c) { feedback.reload(); reload(); } }} />}
    </div>
  );
}

function CustomerDialog({ onClose }: { onClose: (c?: boolean) => void }) {
  const t = useT();
  const { notify, ws } = useSession();
  const [f, setF] = useState({ name: '', phone: '', email: '', city: '', region: '', notes: '' });
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={t('New customer')} footer={<><Button variant="ghost" onClick={() => onClose()}>{t('Cancel')}</Button><Button variant="primary" loading={busy} disabled={!f.name.trim()} onClick={async () => {
      setBusy(true); try { await api('/customers', { body: { ...f, email: f.email || null, kind: ws.workspace?.profile === 'sme' ? 'business' : 'person' } }); notify(t('Customer added')); onClose(true); } catch (e) { notify((e as Error).message, 'error'); } finally { setBusy(false); }
    }}>{t('Save')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Name')} required className="sm:col-span-2"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus /></Field>
        <Field label={t('Phone')}><Input type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <Field label={t('Email')}><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label={t('City')}><Input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></Field>
        <Field label={t('Region')}><Input value={f.region} onChange={(e) => setF({ ...f, region: e.target.value })} /></Field>
        <Field label={t('Notes')} className="sm:col-span-2"><Textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
      </div>
    </Dialog>
  );
}

function FeedbackDialog({ onClose }: { onClose: (c?: boolean) => void }) {
  const t = useT();
  const { notify } = useSession();
  const customers = useApi<any[]>('/customers');
  const products = useApi<any>('/stock/products');
  const services = useApi<any[]>(products.error ? '/services' : null, [products.error]);
  const [f, setF] = useState({ kind: 'complaint', customerId: '', productId: '', rating: '', body: '' });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={t('Record a complaint or review')} footer={<><Button variant="ghost" onClick={() => onClose()}>{t('Cancel')}</Button><Button variant="primary" disabled={!f.body.trim()} onClick={async () => {
      try { await api('/feedback', { body: { kind: f.kind, customerId: f.customerId || null, productId: f.productId || null, rating: f.rating ? Number(f.rating) : null, body: f.body } }); notify(t('Recorded')); onClose(true); } catch (e) { notify((e as Error).message, 'error'); }
    }}>{t('Save')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Type')}><Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="complaint">{t('Complaint')}</option><option value="return">{t('Return')}</option><option value="refund">{t('Refund request')}</option><option value="review">{t('Review')}</option><option value="praise">{t('Praise')}</option></Select></Field>
        <Field label={t('Rating')} hint={t('Optional')}><Select value={f.rating} onChange={(e) => setF({ ...f, rating: e.target.value })}><option value="">—</option>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}/5</option>)}</Select></Field>
        <Field label={t('Customer')}><Select value={f.customerId} onChange={(e) => setF({ ...f, customerId: e.target.value })}><option value="">—</option>{customers.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
        <Field label={t('Product or service')}><Select value={f.productId} onChange={(e) => setF({ ...f, productId: e.target.value })}><option value="">—</option>{(products.data?.items ?? services.data ?? []).map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
        <Field label={t('What was said')} required className="sm:col-span-2"><Textarea value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></Field>
      </div>
    </Dialog>
  );
}

export function CustomerDetail() {
  const { id } = useParams();
  const t = useT();
  const money = useMoney();
  const { fmt } = useSession();
  const { data, loading, error } = useApi<any>(`/customers/${id}`);
  if (loading && !data) return <Skeleton className="h-72" />;
  if (error || !data) return <EmptyState title={t('This customer could not be found')} description={error?.message ?? ''} />;
  const c = data.customer;
  const spent = [...data.sales, ...data.orders.filter((o: any) => o.status !== 'cancelled'), ...data.invoices].reduce((s: number, x: any) => s + (x.total ?? x.amount ?? 0), 0);
  return (
    <div>
      <PageHeader back={{ to: '/customers', label: 'Customers' }} title={c.name} meta={<><span>{c.phone}</span><span>{c.email}</span><span>{c.region ?? c.city}</span></>} />
      <FigureRow className="mb-6">
        <Stat label={t('Purchases')} value={data.sales.length + data.orders.length + data.invoices.length} /><Stat label={t('Total')} value={money(spent)} />
        <Stat label={t('Complaints')} value={data.feedback.filter((f: any) => f.kind !== 'praise' && f.kind !== 'review').length} /><Stat label={t('Customer since')} value={fmt.date(c.created_at)} />
      </FigureRow>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {data.favouriteProducts.length > 0 && <Card><CardHeader title={t('What they buy')} /><CardBody><Details items={data.favouriteProducts.map((p: any) => [p.name, `${fmt.num(p.units)} ${t('units')}`])} /></CardBody></Card>}
        {data.contacts.length > 0 && <Card><CardHeader title={t('Contacts')} /><CardBody><Details items={data.contacts.map((p: any) => [p.name, [p.role, p.phone, p.email].filter(Boolean).join(' · ')])} /></CardBody></Card>}
        {data.contracts.length > 0 && <Card><CardHeader title={t('Contracts')} /><CardBody><Details items={data.contracts.map((x: any) => [x.title, `${money(x.value)} · ${t(x.billing)} · ${t('renewal')} ${fmt.date(x.renewal_on ?? x.ends_on)}`])} /></CardBody></Card>}
      </div>
      {data.orders.length > 0 && <Section title={t('Orders')}><Details items={data.orders.map((o: any) => [`${o.external_ref} · ${fmt.date(o.ordered_at)}`, <span key={o.id} className="flex flex-wrap items-center gap-2"><span className="num">{money(o.total)}</span><StatusBadge kind="order" value={o.status} /></span>])} /></Section>}
      {data.invoices.length > 0 && <Section title={t('Invoices')}><Details items={data.invoices.map((i: any) => [`${i.number} · ${fmt.date(i.issued_on)}`, `${money(i.amount)} · ${t('paid')} ${money(i.paid)} · ${t(i.status)}`])} /></Section>}
      {data.sales.length > 0 && <Section title={t('Shop purchases')}><Details items={data.sales.slice(0, 30).map((s: any) => [fmt.dateTime(s.occurred_at), money(s.total)])} /></Section>}
      {data.interactions.length > 0 && <Section title={t('Relationship history')}><Details items={data.interactions.map((i: any) => [`${fmt.date(i.occurred_at)} · ${t(i.kind)}`, i.summary])} /></Section>}
      {data.feedback.length > 0 && <Section title={t('Complaints & reviews')}><Details items={data.feedback.map((f: any) => [`${fmt.date(f.occurred_at)} · ${t(f.kind)}`, `${f.product ? `${f.product}: ` : ''}${f.body ?? ''}`])} /></Section>}
    </div>
  );
}

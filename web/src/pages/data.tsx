import { useCallback, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { ColumnDef } from '@tanstack/react-table';
import { Link } from 'react-router-dom';
import { ArrowRight, Boxes, Building, Clock, FileText, Lightbulb, Receipt, ShoppingCart, Sparkles, Truck, Users } from 'lucide-react';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { ProcessingList, useUpload, type Uploaded } from '../app/upload';
import { DataTable } from '../design-system/data-table';
import { Alert, Badge, Button, Card, CardBody, CardHeader, Dialog, Field, Progress, Skeleton, Tabs, Textarea } from '../design-system/primitives';
import { EmptyState, FileDropZone, PageHeader, Section, StatusBadge } from '../design-system/patterns';
import { cn } from '../design-system/cn';
import { AiStatus } from '../app/ai-status';

const ENTITIES = [
  { id: 'transactions', label: 'Sales', icon: ShoppingCart, perm: 'data:read' }, { id: 'customers', label: 'Customers', icon: Users, perm: 'data:read' },
  { id: 'products', label: 'Products & services', icon: Boxes, perm: 'data:read' }, { id: 'expenses', label: 'Expenses', icon: Receipt, perm: 'finance:read' },
  { id: 'suppliers', label: 'Suppliers', icon: Truck, perm: 'data:read' }, { id: 'inventory', label: 'Stock', icon: Building, perm: 'data:read' }, { id: 'documents', label: 'Documents', icon: FileText, perm: 'data:read' },
];

export default function DataPage() {
  const t = useT();
  const [sp, setSp] = useSearchParams();
  const { counters, can, ws } = useSession();
  const shop = ws.workspace?.profile === 'shop';
  const tab = sp.get('tab') ?? (sp.get('entity') ? 'records' : counters.review > 0 ? 'uploads' : 'records');
  const setTab = (v: string) => setSp((p) => { const n = new URLSearchParams(); n.set('tab', v); if (v === 'records' && p.get('entity')) n.set('entity', p.get('entity')!); return n; });
  return (
    <div>
      <PageHeader title={t(shop ? 'Files & Imports' : 'Business Data')} description={t('Everything the platform knows about your business, where each record came from, and how complete it is. Add information by dropping files or connecting a platform.')} />
      <Insights onUpload={() => setTab('uploads')} />
      <Tabs value={tab} onValueChange={setTab} className="mb-6" items={[
        { value: 'uploads', label: t('Files you added'), count: counters.review },
        { value: 'records', label: t('Your records') },
        { value: 'history', label: t('Import history') },
        { value: 'quality', label: t('Data quality') },
      ]} />
      {tab === 'uploads' && (can('intake:read') ? <Uploads /> : <Alert tone="info">{t('You do not have access to uploaded files.')}</Alert>)}
      {tab === 'records' && <Records />}
      {tab === 'history' && <History />}
      {tab === 'quality' && <Quality />}
    </div>
  );
}

/** Plain-language summary: how complete each area is, what the files taught us, and the most useful file to add next. */
function Insights({ onUpload }: { onUpload: () => void }) {
  const t = useT();
  const { data } = useApi<any>('/data/insights');
  const ai = useApi<any>('/ai/advice/files');
  if (!data?.coverage) return null;
  const learned = ai.data?.learned?.length ? ai.data.learned : data.learned;
  const next = ai.data?.next?.length ? ai.data.next : data.next;
  const tone = (p: number) => (p >= 80 ? 'bg-success' : p >= 55 ? 'bg-warning' : 'bg-critical');
  return (
    <div className="mb-8 grid grid-cols-1 gap-4 xl:grid-cols-3">
      <Card><CardHeader title={t('How complete is your picture?')} description={t('The fuller each bar, the more reliable your figures.')} /><CardBody className="grid gap-3">
        {data.coverage.map((c: any) => (
          <div key={c.key} className="grid gap-1">
            <div className="flex items-baseline justify-between gap-2 text-sm"><span className="font-medium">{t(c.label)}</span><span className="num text-muted-foreground">{c.pct}%</span></div>
            <div className="h-2 rounded-full bg-surface-secondary"><div className={cn('h-2 rounded-full', tone(c.pct))} style={{ width: `${c.pct}%` }} /></div>
            <p className="text-xs text-muted-foreground">{t(c.note)}</p>
          </div>
        ))}
      </CardBody></Card>
      <Card><CardHeader icon={<Sparkles />} title={t('What your files taught us')} description={<AiStatus loading={ai.loading} ok={!!ai.data} />} /><CardBody className="grid gap-2.5">
        {learned.map((l: any) => (
          <Link key={l.text} to={l.link} className="group grid gap-0.5 rounded-lg border border-border px-3.5 py-3 no-underline transition-colors hover:border-primary">
            <span className="text-xs text-muted-foreground">{t(l.source)}</span>
            <span className="flex items-start justify-between gap-2 text-sm font-medium text-foreground">{t(l.text)}<ArrowRight className="mt-0.5 size-4 shrink-0 text-muted-foreground group-hover:text-primary-text" aria-hidden /></span>
          </Link>
        ))}
        <p className="mt-1 text-xs text-muted-foreground"><Clock className="me-1.5 inline size-3.5 align-[-2px]" aria-hidden />{t('Reading files instead of typing saved you about')} <span className="num font-semibold text-foreground">{data.timeSavedHours} h</span> {t('this month')}</p>
      </CardBody></Card>
      <Card><CardHeader icon={<Lightbulb />} title={t('Most useful to add next')} description={t('Ranked by how much each file would improve your figures.')} /><CardBody className="grid gap-2.5">
        {next.map((n: any) => (
          <div key={n.title} className="grid gap-1 rounded-lg bg-surface-secondary px-3.5 py-3">
            <div className="flex items-start justify-between gap-2"><span className="text-sm font-medium">{t(n.title)}</span><Badge tone={n.priority === 'High' ? 'warning' : 'neutral'} icon={false}>{t(n.priority)}</Badge></div>
            <span className="text-xs text-muted-foreground">{t(n.why)}</span>
          </div>
        ))}
        <Button variant="primary" className="justify-self-start" onClick={onUpload}>{t('Add a file')}</Button>
      </CardBody></Card>
    </div>
  );
}

function Uploads() {
  const t = useT();
  const nav = useNavigate();
  const { can, fmt } = useSession();
  const { upload, busy } = useUpload();
  const [aiUse, setAiUse] = useState(true);
  const [fresh, setFresh] = useState<Uploaded[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const fetchPage = useCallback(async (p: { limit: number; offset: number; q: string; filters: Record<string, string> }) => {
    const r = await api(`/intake/files?limit=${p.limit}&offset=${p.offset}${p.q ? `&q=${encodeURIComponent(p.q)}` : ''}${p.filters.status ? `&status=${p.filters.status}` : ''}${p.filters.domain ? `&domain=${p.filters.domain}` : ''}`);
    const total = (r.counts as any[]).filter((c) => !p.filters.status || c.status === p.filters.status).reduce((s, c) => s + c.n, 0);
    return { items: r.items, total };
  }, []);
  const cols = useMemo<ColumnDef<any>[]>(() => [
    { accessorKey: 'original_name', header: 'File', size: 280, cell: ({ row: r }) => <span className="font-medium">{r.original.original_name}{r.original.parent_file_id && <span className="ms-2 text-xs font-normal text-muted-foreground">{t('from an archive')}</span>}</span> },
    { accessorKey: 'status', header: 'Status', size: 180, cell: ({ row: r }) => <StatusBadge kind="file" value={r.original.status} /> },
    { id: 'what', header: 'What we found', size: 200, cell: ({ row: r }) => r.original.domain ? <span className="text-sm">{t(r.original.target_entity ? `${r.original.target_entity} records` : `${r.original.domain} document`)}</span> : <span className="text-muted-foreground">—</span> },
    { accessorKey: 'record_count', header: 'Rows', size: 80, cell: ({ getValue }) => <span className="num">{fmt.num(getValue<any>())}</span> },
    { accessorKey: 'sensitive', header: 'Privacy', size: 110, cell: ({ getValue }) => (getValue<any>() ? <Badge tone="warning">{t('Sensitive')}</Badge> : null) },
    { accessorKey: 'created_at', header: 'Added', size: 170, cell: ({ row: r }) => <span className="text-sm text-muted-foreground">{fmt.dateTime(r.original.created_at)}<br />{r.original.uploaded_by_name}</span> },
  ], [t, fmt]);
  return (
    <div className="grid gap-6">
      {can('intake:write') && <FileDropZone compact busy={busy} aiUse={aiUse} onAiUse={setAiUse} onFiles={async (f) => { const r = await upload(f, aiUse); setFresh((c) => [...r, ...c]); }} />}
      <ProcessingList files={fresh} onDone={() => setReloadKey((k) => k + 1)} />
      <DataTable stateKey="files" columns={cols} fetchPage={fetchPage} reloadKey={reloadKey} searchPlaceholder="Search file names" onRowClick={(r) => nav(`/data/files/${r.id}`)}
        filters={[
          { id: 'status', label: 'Status', options: [['needs_review', 'Needs your review'], ['ready_to_import', 'Ready to add'], ['imported', 'Added to your data'], ['failed', 'Could not be read'], ['rejected', 'Not used']].map(([value, label]) => ({ value, label })) },
          { id: 'domain', label: 'Area', advanced: true, options: ['sales', 'finance', 'customers', 'products', 'suppliers', 'hr', 'legal', 'operations', 'marketing', 'general'].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) })) },
        ]}
        empty={<EmptyState title={t('No files yet')} description={t('Drop any business file above. We read it, work out what it is, and show you what we found before anything is added to your data.')} />} />
    </div>
  );
}

const ENTITY_COLS: Record<string, ColumnDef<any>[]> = {
  transactions: [
    { accessorKey: 'occurred_at', header: 'Date', size: 120 }, { accessorKey: 'external_ref', header: 'Reference', size: 140 }, { accessorKey: 'customer', header: 'Customer', size: 180 },
    { accessorKey: 'total_amount', header: 'Total', size: 120 }, { accessorKey: 'lines', header: 'Items', size: 80 }, { accessorKey: 'channel', header: 'Channel', size: 120 }, { accessorKey: 'branch', header: 'Location', size: 140 }, { id: 'source', header: 'Source', size: 110 },
  ],
  customers: [{ accessorKey: 'name', header: 'Name', size: 220 }, { accessorKey: 'email', header: 'Email', size: 220 }, { accessorKey: 'phone', header: 'Phone', size: 140 }, { accessorKey: 'city', header: 'City', size: 120 }, { accessorKey: 'country', header: 'Country', size: 120 }, { id: 'source', header: 'Source', size: 110 }],
  products: [{ accessorKey: 'name', header: 'Name', size: 240 }, { accessorKey: 'sku', header: 'Code', size: 120 }, { accessorKey: 'category', header: 'Category', size: 140 }, { accessorKey: 'unit_price', header: 'Price', size: 110 }, { accessorKey: 'unit_cost', header: 'Cost', size: 110 }, { id: 'source', header: 'Source', size: 110 }],
  expenses: [{ accessorKey: 'occurred_at', header: 'Date', size: 120 }, { accessorKey: 'category', header: 'Category', size: 150 }, { accessorKey: 'description', header: 'Description', size: 240 }, { accessorKey: 'supplier', header: 'Supplier', size: 160 }, { accessorKey: 'amount', header: 'Amount', size: 120 }, { id: 'source', header: 'Source', size: 110 }],
  suppliers: [{ accessorKey: 'name', header: 'Name', size: 240 }, { accessorKey: 'email', header: 'Email', size: 220 }, { accessorKey: 'phone', header: 'Phone', size: 140 }, { accessorKey: 'country', header: 'Country', size: 120 }, { id: 'source', header: 'Source', size: 110 }],
  inventory: [{ accessorKey: 'product', header: 'Product', size: 240 }, { accessorKey: 'sku', header: 'Code', size: 120 }, { accessorKey: 'quantity', header: 'Quantity', size: 100 }, { accessorKey: 'as_of', header: 'Counted on', size: 130 }, { accessorKey: 'branch', header: 'Location', size: 140 }, { id: 'source', header: 'Source', size: 110 }],
  documents: [{ accessorKey: 'title', header: 'Title', size: 260 }, { accessorKey: 'domain', header: 'Area', size: 120 }, { accessorKey: 'doc_type', header: 'Type', size: 140 }, { accessorKey: 'sensitive', header: 'Privacy', size: 110 }, { accessorKey: 'created_at', header: 'Added', size: 140 }, { id: 'source', header: 'Source', size: 110 }],
};

function Records() {
  const t = useT();
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const { can, fmt, ws } = useSession();
  const allowed = ENTITIES.filter((e) => can(e.perm));
  const entity = allowed.find((e) => e.id === sp.get('entity'))?.id ?? 'transactions';
  const fetchPage = useCallback(async (p: { limit: number; offset: number; q: string }) => {
    const r = await api(`/data/${entity}?limit=${p.limit}&offset=${p.offset}${p.q ? `&q=${encodeURIComponent(p.q)}` : ''}`);
    return { items: r.items, total: r.total };
  }, [entity]);
  const cols = useMemo<ColumnDef<any>[]>(() => ENTITY_COLS[entity].map((c: any) => ({
    ...c,
    cell: ({ row: r, getValue }: any) => {
      const v = c.id === 'source' ? null : getValue();
      if (c.id === 'source') return r.original.source_file_id ? <button className="cursor-pointer text-sm font-medium text-primary-text underline-offset-2 hover:underline" onClick={(e) => { e.stopPropagation(); nav(`/data/files/${r.original.source_file_id}`); }}>{t('File')}</button> : r.original.source_connection_id ? <span className="text-sm">{t('Connected platform')}</span> : <span className="text-sm text-muted-foreground">{t('Entered')}</span>;
      if (['occurred_at', 'as_of', 'created_at'].includes(c.accessorKey)) return <span className="num whitespace-nowrap">{fmt.date(v)}</span>;
      if (['total_amount', 'amount', 'unit_price', 'unit_cost'].includes(c.accessorKey)) return <span className="num whitespace-nowrap">{fmt.money(v, r.original.currency ?? ws.currency)}</span>;
      if (['quantity', 'lines'].includes(c.accessorKey)) return <span className="num">{fmt.num(v, 2)}</span>;
      if (c.accessorKey === 'sensitive') return v ? <Badge tone="warning">{t('Sensitive')}</Badge> : <span className="text-muted-foreground">—</span>;
      return v ?? <span className="text-muted-foreground">—</span>;
    },
  })), [entity, fmt, ws.currency, t, nav]);
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label={t('Record type')}>
        {allowed.map((e) => (
          <button key={e.id} role="tab" aria-selected={entity === e.id} onClick={() => setSp({ tab: 'records', entity: e.id })}
            className={cn('inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors', entity === e.id ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-surface text-foreground hover:border-input')}>
            <e.icon className="size-4" aria-hidden />{t(e.label)}
          </button>
        ))}
      </div>
      <DataTable key={entity} stateKey={`rec.${entity}`} columns={cols} fetchPage={fetchPage} searchPlaceholder="Search" dense
        empty={<EmptyState title={t('Nothing here yet')} description={t('These records are created when you add files or connect a platform. Each record keeps a link to where it came from.')} />} />
    </div>
  );
}

function History() {
  const t = useT();
  const nav = useNavigate();
  const { can, fmt, notify } = useSession();
  const { data, error, loading, reload } = useApi<any[]>('/data/imports/history?limit=200');
  const [rollback, setRollback] = useState<any>(null);
  const [reason, setReason] = useState('');
  const cols = useMemo<ColumnDef<any>[]>(() => [
    { accessorKey: 'name', header: 'Imported from', size: 260, cell: ({ row: r }) => <span className="font-medium">{r.original.source_type === 'file' ? r.original.file_name : r.original.name}</span> },
    { accessorKey: 'source_type', header: 'Source', size: 140, cell: ({ row: r }) => <span className="text-sm">{t(r.original.source_type === 'file' ? 'Uploaded file' : r.original.provider_id ? `${r.original.provider_id}` : 'Entered')}</span> },
    { accessorKey: 'status', header: 'Status', size: 150, cell: ({ row: r }) => <StatusBadge kind="dataset" value={r.original.status} /> },
    { id: 'counts', header: 'Added / already there / errors', size: 200, cell: ({ row: r }) => <span className="num">{r.original.imported_count} / {r.original.duplicate_count} / {r.original.error_count}</span> },
    { id: 'range', header: 'Covers', size: 190, cell: ({ row: r }) => r.original.date_from ? <span className="num whitespace-nowrap text-sm">{fmt.date(r.original.date_from)} – {fmt.date(r.original.date_to)}</span> : '—' },
    { accessorKey: 'imported_at', header: 'Added on', size: 170, cell: ({ row: r }) => <span className="text-sm text-muted-foreground">{fmt.dateTime(r.original.imported_at)}<br />{r.original.owner_name}</span> },
    { accessorKey: 'ai_use_allowed', header: 'AI may use', size: 120, cell: ({ row: r }) => <input type="checkbox" className="size-4.5 cursor-pointer accent-[var(--primary)]" aria-label={t('Allow AI to use this data')} checked={r.original.ai_use_allowed} disabled={!can('data:write')} onClick={(e) => e.stopPropagation()}
      onChange={async (e) => { await api(`/data/imports/${r.original.id}`, { method: 'PATCH', body: { aiUseAllowed: e.target.checked } }); notify(t(e.target.checked ? 'AI may now use this data' : 'AI will no longer use this data')); reload(); }} /> },
    { id: '_actions', header: '', size: 110, enableSorting: false, cell: ({ row: r }) => can('data:delete') && r.original.status !== 'rolled_back' ? <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); setRollback(r.original); }}>{t('Remove')}</Button> : null },
  ], [t, fmt, can, notify, reload]);
  return (
    <>
      <DataTable stateKey="history" columns={cols} data={data} loading={loading} error={error} exportName="import-history" searchPlaceholder="Search imports"
        onRowClick={(r) => r.source_file_id && nav(`/data/files/${r.source_file_id}`)}
        filters={[{ id: 'status', label: 'Status', options: [['imported', 'Added'], ['partially_imported', 'Partly added'], ['rolled_back', 'Removed']].map(([value, label]) => ({ value, label })) }]}
        empty={<EmptyState title={t('No imports yet')} description={t('Each time information is added from a file or a platform, it appears here with what was added and where it came from.')} />} />
      <Dialog open={!!rollback} onOpenChange={(o) => !o && setRollback(null)} title={t('Remove this import?')} description={t('The records it created are removed from your data and analysis. The original file is kept, and the removal is recorded in the audit log.')}
        footer={<><Button variant="ghost" onClick={() => setRollback(null)}>{t('Cancel')}</Button><Button variant="danger" disabled={reason.trim().length < 3} onClick={async () => { const r = await api(`/data/imports/${rollback.id}/rollback`, { body: { reason } }); notify(`${t('Removed')}: ${Object.values(r.counts as Record<string, number>).reduce((a, b) => a + b, 0)} ${t('records')}`); setRollback(null); setReason(''); reload(); }}>{t('Remove import')}</Button></>}>
        <Field label={t('Why are you removing it?')} hint={t('For example: wrong file, wrong period, duplicated export.')}><Textarea value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      </Dialog>
    </>
  );
}

function Quality() {
  const t = useT();
  const { can, fmt, notify } = useSession();
  const { data, error, loading, reload } = useApi<any>('/data/quality/summary');
  if (loading) return <Skeleton className="h-64" />;
  if (error || !data) return <Alert tone="critical">{(error as Error)?.message}</Alert>;
  const labels: Record<string, string> = { transactions: 'Sales', customers: 'Customers', products: 'Products', expenses: 'Expenses', suppliers: 'Suppliers', documents: 'Documents' };
  return (
    <div className="grid gap-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Card><CardBody className="grid gap-4">
          <p className="text-sm font-medium text-muted-foreground">{t('Data completeness')}</p>
          <p className="num font-heading text-5xl font-bold">{data.score ?? '—'}<span className="text-xl text-muted-foreground">/100</span></p>
          {data.score !== null && <Progress value={data.score} label={t('Data completeness')} tone={data.score >= 80 ? 'growth' : data.score >= 50 ? 'warning' : 'critical'} />}
          <p className="text-sm text-muted-foreground">{t('Higher completeness means more reliable figures and more opportunities.')}</p>
        </CardBody></Card>
        <Card><CardHeader title={t('What you have')} /><CardBody className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {Object.entries(data.counts).map(([k, v]) => <div key={k}><p className="text-sm text-muted-foreground">{t(labels[k] ?? k)}</p><p className="num font-heading text-2xl font-bold">{fmt.num(v)}</p></div>)}
        </CardBody></Card>
      </div>
      {data.unmatchedBranches?.length > 0 && (
        <Card><CardHeader title={t('Locations named in your data but not set up yet')} description={t('Sales from these places count as “no location”. Creating the location links them automatically.')} />
          <CardBody><ul className="grid gap-2">{data.unmatchedBranches.map((b: any) => (
            <li key={b.name} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border px-4 py-3"><span><span className="font-medium">{b.name}</span> <span className="num text-sm text-muted-foreground">· {b.n} {t('sales')}</span></span>
              {can('admin:manage') && <Button size="sm" variant="primary" onClick={async () => { const r = await api('/branches', { body: { name: b.name } }); notify(`${t('Location created')}: ${r.linked.transactions} ${t('sales linked')}`); reload(); }}>{t('Create location')}</Button>}
            </li>))}</ul></CardBody></Card>
      )}
      <Section title={t('What could be better')} description={t('Each item makes some analyses less precise. Fixing them is optional.')}>
        <div className="grid gap-3">{data.issues.map((i: any) => (
          <div key={i.key} className="grid grid-cols-1 gap-2 rounded-lg border border-border bg-surface p-4 sm:grid-cols-[1fr_200px] sm:items-center">
            <div><p className="text-sm font-medium">{t(i.label)}</p><p className="num text-xs text-muted-foreground">{i.count} {t('of')} {i.of} ({i.pct ?? 0}%)</p></div>
            <Progress value={i.of ? 100 - (i.pct ?? 0) : 100} label={t(i.label)} tone={(i.pct ?? 0) >= 40 ? 'warning' : 'primary'} />
          </div>
        ))}</div>
      </Section>
      <Section title={t('How fresh is it?')}>
        <Card><CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div><p className="text-sm text-muted-foreground">{t('Latest sale')}</p><p className="font-semibold">{fmt.date(data.freshness.last_transaction)}</p></div>
          <div><p className="text-sm text-muted-foreground">{t('Last data added')}</p><p className="font-semibold">{fmt.dateTime(data.freshness.last_import)}</p></div>
          <div><p className="text-sm text-muted-foreground">{t('Last platform sync')}</p><p className="font-semibold">{fmt.dateTime(data.freshness.last_sync)}</p></div>
        </CardBody></Card>
      </Section>
    </div>
  );
}

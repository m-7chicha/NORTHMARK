import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { ColumnDef } from '@tanstack/react-table';
import { Download, RotateCcw, PencilLine } from 'lucide-react';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { DataTable } from '../design-system/data-table';
import { Alert, Badge, Button, buttonVariants, Card, CardBody, CardHeader, Details, Dialog, Disclosure, Field, Select, Skeleton, Switch, Textarea, Hint } from '../design-system/primitives';
import { EmptyState, FileStages, PageHeader, Section, StatusBadge } from '../design-system/patterns';
import { FILE_PROCESSING } from '../design-system/status';

const DOMAIN_LABEL: Record<string, string> = { finance: 'Finance', sales: 'Sales', customers: 'Customers', products: 'Products', suppliers: 'Suppliers', hr: 'People / HR', legal: 'Legal / contracts', operations: 'Operations', marketing: 'Marketing', general: 'General document', unknown: 'Unknown' };
const ENTITY_LABEL: Record<string, string> = { transaction: 'sales', customer: 'customers', product: 'products and services', expense: 'expenses', supplier: 'suppliers', inventory: 'stock levels' };

export default function FileReview() {
  const { id } = useParams();
  const t = useT();
  const nav = useNavigate();
  const { can, fmt, notify, advanced, refreshCounters } = useSession();
  const { data: f, error, loading, reload } = useApi<any>(`/intake/files/${id}`);
  const records = useApi<any[]>(f?.target_entity ? `/intake/files/${id}/records?limit=200` : null, [f?.target_entity, f?.status]);
  const [fix, setFix] = useState(false);
  const [reject, setReject] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (!f || !FILE_PROCESSING.has(f.status)) return; const i = setInterval(reload, 1500); return () => clearInterval(i); }, [f, reload]);

  const cols = useMemo<ColumnDef<any>[]>(() => [
    { accessorKey: 'row_index', header: 'Row', size: 64, cell: ({ getValue }) => <span className="num text-muted-foreground">{Number(getValue<any>()) + 1}</span> },
    { accessorKey: 'status', header: 'Status', size: 170, cell: ({ row: r }) => <StatusBadge kind="record" value={r.original.status} /> },
    { id: 'values', header: 'Information', size: 460, cell: ({ row: r }) => <span className="text-[0.8125rem]">{Object.entries(r.original.normalized).filter(([k, v]) => v !== null && !k.startsWith('_')).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${String(v).slice(0, 40)}`).join(' · ')}</span> },
    { id: 'issues', header: 'Notes', size: 260, cell: ({ row: r }) => <span className="text-[0.8125rem] text-muted-foreground">{r.original.issues.map((i: any) => i.issue).join('; ') || '—'}</span> },
    { id: '_actions', header: '', size: 110, enableSorting: false, cell: ({ row: r }) => can('intake:review') && f?.status !== 'imported' && r.original.status !== 'imported' ? (
      r.original.status === 'rejected'
        ? (r.original.issues.every((i: any) => i.severity !== 'error') && <Button size="sm" variant="ghost" onClick={async () => { await api(`/intake/records/${r.original.id}`, { method: 'PATCH', body: { status: 'accepted' } }); records.reload(); }}>{t('Include')}</Button>)
        : <Button size="sm" variant="ghost" onClick={async () => { await api(`/intake/records/${r.original.id}`, { method: 'PATCH', body: { status: 'rejected' } }); records.reload(); }}>{t('Leave out')}</Button>
    ) : null },
  ], [t, can, f?.status, records]);

  if (loading && !f) return <div className="grid gap-4"><Skeleton className="h-10 w-96" /><Skeleton className="h-40" /><Skeleton className="h-80" /></div>;
  if (error || !f) return <EmptyState title={t('This file could not be found')} description={t('It may have been deleted, or it is a sensitive file only reviewers can open.')} action={<Link to="/data?tab=uploads" className={buttonVariants({ variant: 'secondary' }) + ' no-underline'}>{t('Back to files')}</Link>} />;

  const processing = FILE_PROCESSING.has(f.status);
  const stats = Object.fromEntries((f.recordStats ?? []).map((r: any) => [r.status, r.n]));
  const toAdd = (stats.pending ?? 0) + (stats.accepted ?? 0);
  const canImport = ['ready_to_import', 'needs_review'].includes(f.status) && (f.status === 'ready_to_import' ? can('intake:write') : can('intake:review'));
  const patch = async (body: any) => { await api(`/intake/files/${id}`, { method: 'PATCH', body }); reload(); records.reload(); };
  const doImport = async () => { setBusy(true); try { await api(`/intake/files/${id}/import`, { body: {} }); notify(t('Adding to your data…')); setTimeout(() => { reload(); refreshCounters(); }, 1500); } catch (e) { notify((e as Error).message, 'error'); } finally { setBusy(false); } };
  const what = f.target_entity ? `${t('A list of')} ${t(ENTITY_LABEL[f.target_entity] ?? f.target_entity)}` : f.domain ? `${t(DOMAIN_LABEL[f.domain] ?? f.domain)}${f.doc_type && f.doc_type !== 'document' ? ` · ${t(f.doc_type.replace(/_/g, ' '))}` : ''}` : t('Not determined yet');

  return (
    <div>
      <PageHeader back={{ to: '/data?tab=uploads', label: 'Files you added' }} title={f.original_name}
        description={t('Check what we found. Nothing is added to your business data until you confirm.')}
        meta={<><span>{t('Added')} {fmt.dateTime(f.created_at)}</span><StatusBadge kind="file" value={f.status} />{f.sensitive && <Badge tone="warning">{t('Sensitive — visible to reviewers only')}</Badge>}</>}
        actions={<a className={buttonVariants({ variant: 'secondary' }) + ' no-underline'} href={`/api/intake/files/${id}/original`}><Download />{t('Original file')}</a>} />

      <Card className="mb-6"><CardBody><FileStages statusValue={f.status} /></CardBody></Card>

      {f.status === 'failed' && <Alert tone="critical" className="mb-6" title={t('We could not read this file')} action={can('intake:write') && <Button onClick={async () => { await api(`/intake/files/${id}/retry`, { body: {} }); reload(); }}><RotateCcw />{t('Try again')}</Button>}>{f.status_reason}</Alert>}
      {f.status === 'rejected' && <Alert tone="neutral" className="mb-6" title={t('This file is not being used')}>{f.status_reason}</Alert>}

      {!processing && f.status !== 'failed' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Card>
            <CardHeader title={t('What we found')} />
            <CardBody className="grid gap-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div><p className="text-sm text-muted-foreground">{t('We think this is')}</p><p className="mt-1 font-heading text-lg font-bold">{what}</p></div>
                <div><p className="text-sm text-muted-foreground">{t('How sure we are')}</p><p className="num mt-1 font-heading text-lg font-bold">{f.confidence === null ? '—' : `${Math.round(f.confidence * 100)}%`}</p></div>
              </div>
              {f.target_entity && f.status !== 'imported' && <p className="text-sm">{t('If you add it')}: <span className="num font-semibold">{toAdd}</span> {t('new records')}{stats.duplicate ? <>, <span className="num font-semibold">{stats.duplicate}</span> {t('already in your data (skipped)')}</> : null}{stats.invalid ? <>, <span className="num font-semibold">{stats.invalid}</span> {t('need a fix and will be left out')}</> : null}.</p>}
              {!f.target_entity && f.status !== 'imported' && <Hint className="text-sm text-foreground">{t('If you add it, the document is filed under')} <span className="font-semibold">{t(DOMAIN_LABEL[f.domain] ?? 'General document')}</span> {t('with the key details we found. It does not change your figures.')}</Hint>}
              {f.status === 'imported' && <Alert tone="success" title={t('Added to your data')}>{f.datasets?.[0] ? `${f.datasets[0].imported_count} ${t('records added')}, ${f.datasets[0].duplicate_count} ${t('were already there')}.` : null} <Link to="/data?tab=history" className="font-medium underline">{t('See import history')}</Link></Alert>}
              {f.review_reasons?.length > 0 && f.status === 'needs_review' && (
                <div className="rounded-lg border border-warning/40 bg-warning-tint p-4"><p className="text-sm font-semibold text-warning-text">{t('Please check before adding, because:')}</p>
                  <ul className="mt-2 grid list-disc gap-1 ps-5 text-sm">{f.review_reasons.map((r: string) => <li key={r}>{r}</li>)}</ul></div>
              )}
              {(canImport || can('intake:write')) && f.status !== 'imported' && f.status !== 'rejected' && (
                <div className="flex flex-wrap gap-2 border-t border-border pt-5">
                  {canImport && <Button variant="primary" size="lg" onClick={doImport} loading={busy}>{t(f.status === 'needs_review' ? 'Looks right — add to my data' : 'Add to my data')}</Button>}
                  {f.status === 'needs_review' && !can('intake:review') && <p className="text-sm text-muted-foreground">{t('A reviewer needs to approve this file. They have been notified.')}</p>}
                  {can('intake:write') && f.extraction && <Button variant="secondary" size="lg" onClick={() => setFix(true)}><PencilLine />{t('Correct what we found')}</Button>}
                  {can('intake:review') && <Button variant="ghost" size="lg" onClick={() => setReject(true)}>{t("Don't use this file")}</Button>}
                </div>
              )}
              {f.status === 'rejected' && can('intake:review') && <Button className="justify-self-start" onClick={async () => { await api(`/intake/files/${id}/retry`, { body: {} }); reload(); }}><RotateCcw />{t('Process it again')}</Button>}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title={t('How this file may be used')} />
            <CardBody className="grid gap-1">
              <Switch checked={f.ai_use_allowed} disabled={!can('intake:write')} onCheckedChange={(v) => patch({ aiUseAllowed: v })} label={t('AI may analyse it')} description={t('Used for findings and opportunities.')} />
              <Switch checked={f.update_records_allowed} disabled={!can('intake:write') || f.status === 'imported'} onCheckedChange={(v) => patch({ updateRecordsAllowed: v })} label={t('It may add business records')} description={t('Turn off to keep it as a reference only.')} />
              {can('intake:review') && <Switch checked={f.sensitive} onCheckedChange={(v) => patch({ sensitive: v })} label={t('Sensitive')} description={t('Finance, HR or legal content — only reviewers can open it.')} />}
              {f.children?.length > 0 && <div className="mt-4 border-t border-border pt-4"><p className="text-sm font-semibold">{t('Files inside this archive')}</p><ul className="mt-2 grid gap-2">{f.children.map((c: any) => <li key={c.id} className="flex items-center justify-between gap-2 text-sm"><Link to={`/data/files/${c.id}`}>{c.original_name}</Link><StatusBadge kind="file" value={c.status} /></li>)}</ul></div>}
              {f.duplicate_of && <Alert tone="info" className="mt-4">{t('The same file was added before.')} <Link to={`/data/files/${f.duplicate_of}`}>{t('Open the earlier copy')}</Link></Alert>}
            </CardBody>
          </Card>
        </div>
      )}

      {f.target_entity && records.data && records.data.length > 0 && (
        <Section title={t('Information we found')} description={t('Each line comes from a row in your file. Leave out anything that should not be added.')}>
          <DataTable stateKey="rows" columns={cols} data={records.data} loading={records.loading} dense searchPlaceholder="Search this file"
            filters={[{ id: 'status', label: 'Status', options: [['pending', 'Will be added'], ['duplicate', 'Already in your data'], ['invalid', 'Needs a fix'], ['rejected', 'Excluded'], ['imported', 'Added']].map(([value, label]) => ({ value, label })) }]}
            empty={<p className="text-sm text-muted-foreground">{t('No rows.')}</p>} />
        </Section>
      )}

      <Section title={t('Details')}>
        <div className="grid gap-3">
          <Disclosure title={t('What the file contains')} description={t('Text and tables read from the file. Content is treated as data; nothing inside a file is ever executed.')}>
            {f.extraction ? <div className="grid gap-4">
              {f.extraction.warnings?.length > 0 && <Alert tone="warning">{f.extraction.warnings.join('; ')}</Alert>}
              {f.extraction.tables?.map((tb: any, i: number) => (
                <div key={i}><p className="mb-2 text-sm font-medium">{t('Table')} “{tb.name}” · <span className="num">{tb.rowCount}</span> {t('rows')}</p>
                  <div className="overflow-x-auto rounded-md border border-border"><table className="w-full text-xs"><thead className="bg-surface-secondary"><tr>{tb.headers.map((h: string) => <th key={h} className="px-2 py-1.5 text-start font-semibold">{h}</th>)}</tr></thead>
                    <tbody>{(tb.sample ?? []).map((r: any, j: number) => <tr key={j} className="border-t border-border">{tb.headers.map((h: string) => <td key={h} className="px-2 py-1.5">{String(r[h] ?? '')}</td>)}</tr>)}</tbody></table></div></div>
              ))}
              {f.extraction.text && <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-md bg-surface-secondary p-3 text-xs">{f.extraction.text.slice(0, 5000)}</pre>}
              {f.extraction.entities && Object.keys(f.extraction.entities).length > 0 && <Details items={Object.entries(f.extraction.entities).filter(([, v]) => (v as any[]).length).map(([k, v]) => [t(k), (v as any[]).map((x) => (typeof x === 'string' ? x : x.raw)).slice(0, 8).join(', ')])} />}
            </div> : <p className="text-sm text-muted-foreground">{t('Not read yet.')}</p>}
          </Disclosure>
          <Disclosure title={t('Processing history')} description={t('Every step, with who or what did it.')}>
            <ol className="grid gap-3">{f.events.map((e: any, i: number) => (
              <li key={i} className="grid gap-0.5 border-s-2 border-border ps-4"><span className="text-sm"><StatusBadge kind="file" value={e.to_status} /> {e.message && <span className="text-muted-foreground">{e.message}</span>}</span><span className="text-xs text-muted-foreground">{fmt.dateTime(e.created_at)} · {e.actor_name ?? t(e.actor_type === 'system' ? 'Automatic' : e.actor_type)}</span></li>
            ))}</ol>
          </Disclosure>
          <Disclosure title={t('Technical details')} defaultOpen={advanced}>
            <Details items={[
              [t('Detected format'), `${f.detected_format ?? '—'} (${f.detected_mime ?? '—'})`], [t('Classified by'), f.classifier], [t('Security check'), f.scan_result ? `${f.scan_result.verdict} · ${f.scan_result.engines.join(', ')}` : '—'],
              [t('Fingerprint'), <span className="break-all font-mono text-xs">{f.sha256}</span>], [t('Why this classification'), f.mapping?.rationale ? <ul className="grid gap-1 text-[0.8125rem]">{f.mapping.rationale.map((r: string, i: number) => <li key={i}>{r}</li>)}</ul> : '—'],
              [t('Column mapping'), f.mapping?.columns ? Object.entries(f.mapping.columns).map(([h, k]) => `${h} → ${k}`).join(', ') : '—'],
            ]} />
            {can('data:delete') && f.status !== 'imported' && <Button variant="danger-outline" className="mt-4" onClick={async () => { if (!confirm(t('Delete this file? The original is kept for the retention period.'))) return; await api(`/intake/files/${id}`, { method: 'DELETE' }); nav('/data?tab=uploads'); }}>{t('Delete file')}</Button>}
          </Disclosure>
        </div>
      </Section>

      {fix && <FixDialog f={f} onClose={() => setFix(false)} onSave={async (b) => { await patch(b); setFix(false); notify(t('Updated. We checked the file again with your corrections.')); }} />}
      <Dialog open={reject} onOpenChange={setReject} title={t("Don't use this file?")} description={t('It stays in the list for reference, marked as not used. Nothing from it is added.')}
        footer={<><Button variant="ghost" onClick={() => setReject(false)}>{t('Cancel')}</Button><Button variant="danger" disabled={reason.trim().length < 3} onClick={async () => { await api(`/intake/files/${id}/reject`, { body: { reason } }); setReject(false); reload(); refreshCounters(); }}>{t("Don't use it")}</Button></>}>
        <Field label={t('Reason')} hint={t('For example: wrong period, test file, duplicate.')}><Textarea value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      </Dialog>
    </div>
  );
}

function FixDialog({ f, onClose, onSave }: { f: any; onClose: () => void; onSave: (b: any) => Promise<void> }) {
  const t = useT();
  const tables = f.extraction?.tables ?? [];
  const [entity, setEntity] = useState<string>(f.target_entity ?? (tables.length ? 'transaction' : 'none'));
  const [ti, setTi] = useState<number>(f.mapping?.tableIndex ?? 0);
  const [domain, setDomain] = useState<string>(f.domain ?? 'general');
  const [map, setMap] = useState<Record<string, string>>(f.mapping?.columns ?? {});
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fields = entity !== 'none' ? f.entitySchemas[entity] : [];
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} size="lg" title={t('Correct what we found')} description={t('Tell us what this file really is. We will check it again with your corrections.')}
      footer={<><Button variant="ghost" onClick={onClose}>{t('Cancel')}</Button><Button variant="primary" loading={busy} onClick={async () => { setBusy(true); setErr(null); try { await onSave(entity === 'none' ? { targetEntity: 'none', domain } : { targetEntity: entity, tableIndex: ti, mapping: map }); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } }}>{t('Check again')}</Button></>}>
      <div className="grid gap-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t('This file contains')}><Select value={entity} onChange={(e) => { setEntity(e.target.value); setMap({}); }}>
            <option value="none">{t('A document (no list of records)')}</option>
            {Object.keys(f.entitySchemas).map((k) => <option key={k} value={k}>{t('A list of')} {t(ENTITY_LABEL[k] ?? k)}</option>)}
          </Select></Field>
          {entity === 'none'
            ? <Field label={t('Area')}><Select value={domain} onChange={(e) => setDomain(e.target.value)}>{f.domains.map((d: string) => <option key={d} value={d}>{t(DOMAIN_LABEL[d] ?? d)}</option>)}</Select></Field>
            : tables.length > 1 && <Field label={t('Which table')}><Select value={ti} onChange={(e) => setTi(Number(e.target.value))}>{tables.map((tb: any, i: number) => <option key={i} value={i}>{tb.name}</option>)}</Select></Field>}
        </div>
        {entity !== 'none' && tables[ti] && (
          <div className="grid gap-2"><p className="text-sm font-medium">{t('Match your columns')} <span className="font-normal text-muted-foreground">({t('fields marked * are needed')})</span></p>
            <div className="grid gap-2">{tables[ti].headers.map((h: string) => (
              <div key={h} className="grid grid-cols-1 items-center gap-2 rounded-md border border-border p-2 sm:grid-cols-[1fr_1fr]">
                <span className="truncate px-1 text-sm font-medium">{h}</span>
                <Select aria-label={`${t('Column')} ${h}`} value={map[h] ?? ''} onChange={(e) => setMap((m) => { const n = { ...m }; if (e.target.value) n[h] = e.target.value; else delete n[h]; return n; })}>
                  <option value="">{t('Ignore this column')}</option>{fields.map((x: any) => <option key={x.key} value={x.key}>{t(x.key.replace(/_/g, ' '))}{x.required ? ' *' : ''}</option>)}
                </Select>
              </div>
            ))}</div></div>
        )}
        {err && <Alert tone="critical">{err}</Alert>}
      </div>
    </Dialog>
  );
}

import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Handshake, MessageSquarePlus, Network, Plus } from 'lucide-react';
import { ClientInsightDialog } from '../app/client-insight';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { DataTable } from '../design-system/data-table';
import { Badge, Button, Card, CardBody, CardHeader, Details, Dialog, Field, Input, Select, Skeleton, Tabs, Textarea, useExplain, Menu } from '../design-system/primitives';
import { EmptyState, PageHeader, StatusBadge } from '../design-system/patterns';
import { Stat, useMoney, FigureRow } from './ops/kit';

const STAGES = ['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost'];

export default function Crm() {
  const t = useT();
  const explain = useExplain();
  const money = useMoney();
  const [sp, setSp] = useSearchParams();
  const { can, fmt, notify } = useSession();
  const tab = sp.get('tab') ?? 'directory';
  const { data: d, loading, reload } = useApi<any>('/crm/overview');
  const contracts = useApi<any[]>(tab === 'contracts' ? '/contracts' : null, [tab]);
  const [dlg, setDlg] = useState<null | 'lead' | 'contract' | { interaction: string | null }>(null);
  const [open, setOpen] = useState<string | null>(null);
  const clients = useApi<any[]>(tab === 'directory' ? '/customers' : null, [tab]);
  const move = async (l: any, stage: string) => {
    const body: any = { stage };
    if (stage === 'lost') { const r = prompt(t('Why was it lost?')); if (!r) return; body.lostReason = r; }
    try { await api(`/crm/leads/${l.id}`, { method: 'PATCH', body }); notify(t(stage === 'won' ? 'Won — the client record is ready' : 'Updated')); reload(); } catch (e) { notify((e as Error).message, 'error'); }
  };
  if (loading && !d) return <Skeleton className="h-72" />;
  return (
    <div>
      <PageHeader title={t('CRM & Clients')} description={t('Business clients, the deals in progress, contracts and their renewal dates, and how much the company depends on a few clients.')}
        actions={can('crm:write') && <><Menu asButton label={t('More')} items={[{ label: t('Log a call or meeting'), icon: <MessageSquarePlus />, onSelect: () => setDlg({ interaction: null }) }, { label: t('New contract'), icon: <Plus />, onSelect: () => setDlg('contract') }]} trigger={<>{t('More')}</>} /><Button variant="primary" onClick={() => setDlg('lead')}><Plus />{t('New lead')}</Button></>} />
      <Tabs className="mb-6" value={tab} onValueChange={(v) => setSp({ tab: v })} items={[{ value: 'directory', label: t('Clients') }, { value: 'pipeline', label: t('Pipeline') }, { value: 'contracts', label: t('Contracts & renewals') }, { value: 'clients', label: t('Client concentration') }]} />
      {tab === 'pipeline' && d && <>
        <FigureRow className="mb-6">{d.stages.filter((s: any) => !['won', 'lost'].includes(s.stage)).map((s: any) => <Stat key={s.stage} label={<StatusBadge kind="lead" value={s.stage} />} value={money(s.value)} hint={`${s.leads} ${t('leads')}`} />)}</FigureRow>
        <div className="grid grid-cols-1 gap-3 overflow-x-auto pb-2 lg:grid-cols-6">{STAGES.map((st) => (
          <section key={st} aria-label={t(st)} className="min-w-56 rounded-lg bg-surface-secondary p-2.5">
            <h3 className="mb-2 flex items-center justify-between px-1 text-sm font-semibold"><StatusBadge kind="lead" value={st} /><span className="num text-muted-foreground">{d.leads.filter((l: any) => l.stage === st).length}</span></h3>
            <ul className="grid gap-2">{d.leads.filter((l: any) => l.stage === st).map((l: any) => (
              <li key={l.id} className="grid gap-1 rounded-md border border-border bg-surface p-2.5 text-sm shadow-sm">
                <span className="font-medium">{l.company}</span><span className="text-xs text-muted-foreground">{l.service ?? ''}{l.owner ? ` · ${l.owner}` : ''}</span>
                <span className="num text-sm">{money(l.value)}{l.expected_close ? <span className="text-xs text-muted-foreground"> · {fmt.date(l.expected_close)}</span> : ''}</span>
                {l.lost_reason && <span className="text-xs text-muted-foreground">{l.lost_reason}</span>}
                {can('crm:write') && !['won', 'lost'].includes(st) && <Select aria-label={t('Move to')} value="" onChange={(e) => e.target.value && move(l, e.target.value)}><option value="">{t('Move to…')}</option>{STAGES.filter((x) => x !== st).map((x) => <option key={x} value={x}>{t(x)}</option>)}</Select>}
              </li>))}</ul>
          </section>))}</div>
        {d.quietClients.length > 0 && <Card className="mt-6"><CardHeader title={t('Clients without contact for 60+ days')} /><CardBody><ul className="flex flex-wrap gap-2">{d.quietClients.map((c: any) => <li key={c.id}><button onClick={() => setOpen(c.id)} className="cursor-pointer rounded-full border border-border px-3 py-1 text-sm hover:border-primary hover:text-primary-text">{c.name}</button></li>)}</ul></CardBody></Card>}
      </>}
      {tab === 'directory' && <>
        {explain && <p className="mb-4 flex items-center gap-2 text-sm text-muted-foreground"><Network className="size-4 text-primary-text" aria-hidden />{t('Click a client to see what they mean to the company and which clients look like them.')}</p>}
        <DataTable<any> stateKey="crm-clients" data={clients.data ?? undefined} loading={clients.loading} exportName="clients" searchPlaceholder="Search clients" onRowClick={(r) => setOpen(r.id)}
          empty={<EmptyState icon={<Handshake />} title={t('No clients yet')} description={t('Won deals and imported client lists appear here.')} />} columns={[
            { accessorKey: 'name', header: 'Client', size: 260, cell: ({ row: r }) => <span className="grid"><span className="font-medium">{r.original.name}</span><span className="text-xs text-muted-foreground">{r.original.email ?? r.original.phone ?? ''}</span></span> },
            { accessorKey: 'city', header: 'City', size: 110 },
            { accessorKey: 'purchases', header: 'Invoices', size: 100, cell: ({ getValue }) => <span className="num">{getValue<any>()}</span> },
            { accessorKey: 'total_spent', header: 'Revenue', size: 150, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{money(getValue<any>())}</span> },
            { accessorKey: 'last_purchase', header: 'Last invoice', size: 130, cell: ({ getValue }) => <span className="num">{fmt.date(getValue<any>())}</span> },
            { accessorKey: 'segment', header: 'Relationship', size: 140, cell: ({ getValue }) => <Badge tone={getValue<any>() === 'loyal' ? 'success' : getValue<any>() === 'returning' ? 'info' : 'neutral'} icon={false}>{t(getValue<any>() === 'loyal' ? 'Long-standing' : getValue<any>() === 'returning' ? 'Repeat' : 'New')}</Badge> },
          ]} />
      </>}
      {tab === 'contracts' && <>
        {d?.renewals.length > 0 && <Card className="mb-6 border-warning/40"><CardHeader title={t('Coming up for renewal or end')} description={t('Next 120 days')} /><CardBody><Details items={d.renewals.map((r: any) => [`${r.customer} — ${r.title}`, <span key={r.id}>{money(r.value)} · {t(r.billing)} · <span className={r.days_left <= 45 ? 'font-semibold text-warning-text' : ''}>{fmt.date(r.key_date)} ({r.days_left} {t('days')})</span></span>])} /></CardBody></Card>}
        <DataTable<any> stateKey="ctr" data={contracts.data ?? undefined} loading={contracts.loading} exportName="contracts" searchPlaceholder="Search contracts" empty={<EmptyState icon={<Handshake />} title={t('No contracts')} description={t('Record your client contracts to follow renewals and recurring revenue.')} />} columns={[
          { accessorKey: 'customer', header: 'Client', size: 200 }, { accessorKey: 'title', header: 'Contract', size: 260 }, { accessorKey: 'service', header: 'Service', size: 180 },
          { accessorKey: 'value', header: 'Value', size: 120, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num">{money(getValue<any>())}</span> }, { accessorKey: 'billing', header: 'Billing', size: 100, cell: ({ getValue }) => t(getValue<any>()) },
          { accessorKey: 'starts_on', header: 'Start', size: 110, cell: ({ getValue }) => fmt.date(getValue<any>()) }, { accessorKey: 'renewal_on', header: 'Renewal / end', size: 130, cell: ({ row: r }) => fmt.date(r.original.renewal_on ?? r.original.ends_on) },
          { accessorKey: 'status', header: 'Status', size: 110, cell: ({ getValue }) => <StatusBadge kind="contract" value={getValue<any>()} /> },
        ]} />
      </>}
      {tab === 'clients' && d && <Card><CardHeader title={t('Share of revenue by client')} description={`${t('Invoices, last')} ${d.concentration.months} ${t('months')} · ${money(d.concentration.total)}`} /><CardBody className="grid gap-3">
        {d.concentration.top2SharePct !== null && d.concentration.top2SharePct >= 40 && <Badge tone="warning">{t('The two largest clients bring')} {d.concentration.top2SharePct}% {t('of revenue')}</Badge>}
        <ul className="grid gap-2">{d.concentration.customers.map((c: any) => <li key={c.id} className="grid grid-cols-[minmax(0,220px)_1fr_120px] items-center gap-3 text-sm"><button onClick={() => setOpen(c.id)} className="cursor-pointer truncate text-start font-medium text-primary-text underline-offset-2 hover:underline">{c.name}</button><span className="h-2.5 rounded-full bg-chart-1" style={{ width: `${Math.max(2, c.sharePct ?? 0)}%` }} /><span className="num text-end">{c.sharePct}% · {money(c.revenue)}</span></li>)}</ul>
      </CardBody></Card>}
      <ClientInsightDialog id={open} onClose={() => setOpen(null)} />
      {dlg === 'lead' && <LeadDialog onClose={(c) => { setDlg(null); if (c) reload(); }} />}
      {dlg === 'contract' && <ContractDialog onClose={(c) => { setDlg(null); if (c) { reload(); contracts.reload(); } }} />}
      {dlg && typeof dlg === 'object' && <InteractionDialog onClose={(c) => { setDlg(null); if (c) reload(); }} />}
    </div>
  );
}

function LeadDialog({ onClose }: { onClose: (c?: boolean) => void }) {
  const t = useT();
  const { notify } = useSession();
  const services = useApi<any[]>('/services');
  const staff = useApi<any[]>('/employees');
  const [f, setF] = useState({ company: '', contactName: '', phone: '', email: '', source: '', value: '', serviceId: '', ownerEmployeeId: '', expectedClose: '' });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={t('New lead')} footer={<><Button variant="ghost" onClick={() => onClose()}>{t('Cancel')}</Button><Button variant="primary" disabled={!f.company.trim()} onClick={async () => {
      try { await api('/crm/leads', { body: { ...f, email: f.email || null, value: f.value ? Number(f.value) : null, serviceId: f.serviceId || null, ownerEmployeeId: f.ownerEmployeeId || null, expectedClose: f.expectedClose || null } }); notify(t('Lead added')); onClose(true); } catch (e) { notify((e as Error).message, 'error'); }
    }}>{t('Save')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Company')} required><Input value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} /></Field>
        <Field label={t('Contact')}><Input value={f.contactName} onChange={(e) => setF({ ...f, contactName: e.target.value })} /></Field>
        <Field label={t('Phone')}><Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <Field label={t('Email')}><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label={t('Service')}><Select value={f.serviceId} onChange={(e) => setF({ ...f, serviceId: e.target.value })}><option value="">—</option>{services.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
        <Field label={t('Estimated value')}><Input inputMode="decimal" value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })} /></Field>
        <Field label={t('Owner')}><Select value={f.ownerEmployeeId} onChange={(e) => setF({ ...f, ownerEmployeeId: e.target.value })}><option value="">—</option>{staff.data?.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}</Select></Field>
        <Field label={t('Expected close')}><Input type="date" value={f.expectedClose} onChange={(e) => setF({ ...f, expectedClose: e.target.value })} /></Field>
        <Field label={t('Source')}><Input value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} /></Field>
      </div>
    </Dialog>
  );
}

function ContractDialog({ onClose }: { onClose: (c?: boolean) => void }) {
  const t = useT();
  const { notify } = useSession();
  const clients = useApi<any[]>('/customers');
  const services = useApi<any[]>('/services');
  const [f, setF] = useState({ customerId: '', serviceId: '', title: '', value: '', billing: 'monthly', startsOn: '', endsOn: '', renewalOn: '' });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={t('New contract')} description={t('Renewal and end dates become deadlines in the Risk Center.')} footer={<><Button variant="ghost" onClick={() => onClose()}>{t('Cancel')}</Button><Button variant="primary" disabled={!f.customerId || !f.title || !f.value || !f.startsOn} onClick={async () => {
      try { await api('/contracts', { body: { ...f, value: Number(f.value), serviceId: f.serviceId || null, endsOn: f.endsOn || null, renewalOn: f.renewalOn || null } }); notify(t('Contract added')); onClose(true); } catch (e) { notify((e as Error).message, 'error'); }
    }}>{t('Save')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Client')} required><Select value={f.customerId} onChange={(e) => setF({ ...f, customerId: e.target.value })}><option value="">{t('Choose…')}</option>{clients.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
        <Field label={t('Service')}><Select value={f.serviceId} onChange={(e) => setF({ ...f, serviceId: e.target.value })}><option value="">—</option>{services.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
        <Field label={t('Title')} required className="sm:col-span-2"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <Field label={t('Value')} required hint={t('Per billing period for recurring contracts')}><Input inputMode="decimal" value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })} /></Field>
        <Field label={t('Billing')}><Select value={f.billing} onChange={(e) => setF({ ...f, billing: e.target.value })}><option value="one_off">{t('One-off')}</option><option value="monthly">{t('Monthly')}</option><option value="quarterly">{t('Quarterly')}</option><option value="yearly">{t('Yearly')}</option></Select></Field>
        <Field label={t('Start')} required><Input type="date" value={f.startsOn} onChange={(e) => setF({ ...f, startsOn: e.target.value })} /></Field>
        <Field label={t('End')}><Input type="date" value={f.endsOn} onChange={(e) => setF({ ...f, endsOn: e.target.value })} /></Field>
        <Field label={t('Renewal date')}><Input type="date" value={f.renewalOn} onChange={(e) => setF({ ...f, renewalOn: e.target.value })} /></Field>
      </div>
    </Dialog>
  );
}

function InteractionDialog({ onClose }: { onClose: (c?: boolean) => void }) {
  const t = useT();
  const { notify } = useSession();
  const clients = useApi<any[]>('/customers');
  const [f, setF] = useState({ customerId: '', kind: 'call', summary: '' });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={t('Log a call, meeting or visit')} footer={<><Button variant="ghost" onClick={() => onClose()}>{t('Cancel')}</Button><Button variant="primary" disabled={!f.customerId || f.summary.trim().length < 2} onClick={async () => {
      try { await api('/crm/interactions', { body: f }); notify(t('Logged')); onClose(true); } catch (e) { notify((e as Error).message, 'error'); }
    }}>{t('Save')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Client')}><Select value={f.customerId} onChange={(e) => setF({ ...f, customerId: e.target.value })}><option value="">{t('Choose…')}</option>{clients.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
        <Field label={t('Type')}><Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{['call', 'meeting', 'email', 'visit', 'note'].map((k) => <option key={k} value={k}>{t(k)}</option>)}</Select></Field>
        <Field label={t('Summary')} className="sm:col-span-2"><Textarea value={f.summary} onChange={(e) => setF({ ...f, summary: e.target.value })} /></Field>
      </div>
    </Dialog>
  );
}

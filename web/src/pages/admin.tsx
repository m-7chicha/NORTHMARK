import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import type { ColumnDef } from '@tanstack/react-table';
import { SlidersHorizontal, Building2, CreditCard, History, Layers, ListRestart, MapPin, Plus, ShieldAlert, ShieldCheck, Users } from 'lucide-react';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { cn } from '../design-system/cn';
import { DataTable } from '../design-system/data-table';
import { Alert, Badge, Button, Card, CardBody, CardHeader, Dialog, Disclosure, Field, Input, Progress, Select, Skeleton, Switch, Hint } from '../design-system/primitives';
import { PageHeader, StatusBadge } from '../design-system/patterns';

const SECTIONS = [
  { id: 'company', label: 'Company & rules', icon: Building2, perm: 'admin:read' },
  { id: 'places', label: 'Locations & departments', icon: MapPin, perm: 'admin:read' },
  { id: 'people', label: 'People & access', icon: Users, perm: 'admin:read' },
  { id: 'ai', label: 'AI assistant', icon: SlidersHorizontal, perm: 'ai:read' },
  { id: 'edition', label: 'Edition & modules', icon: Layers, perm: 'admin:read' },
  { id: 'plan', label: 'Plan & usage', icon: CreditCard, perm: 'admin:read' },
  { id: 'audit', label: 'Audit log', icon: History, perm: 'admin:audit' },
  { id: 'system', label: 'Background work', icon: ListRestart, perm: 'admin:read' },
];

export default function Admin() {
  const t = useT();
  const [sp, setSp] = useSearchParams();
  const { can } = useSession();
  const sections = SECTIONS.filter((s) => can(s.perm));
  const tab = sections.find((s) => s.id === sp.get('tab'))?.id ?? sections[0]?.id;
  return (
    <div>
      <PageHeader title={t('Administration')} description={t('Company settings, who can do what, what the AI may do, your plan, and the full audit trail.')} />
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav aria-label={t('Administration sections')} className="lg:sticky lg:top-24 lg:self-start">
          <ul className="flex gap-1 overflow-x-auto pb-2 lg:grid lg:overflow-visible lg:pb-0">
            {sections.map((s) => (
              <li key={s.id}><button onClick={() => setSp({ tab: s.id })} aria-current={tab === s.id ? 'page' : undefined}
                className={cn('flex min-h-10 w-full cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-md px-3 text-sm font-medium transition-colors', tab === s.id ? 'bg-primary-soft text-primary-text' : 'text-muted-foreground hover:bg-surface-secondary hover:text-foreground')}>
                <s.icon className="size-4" aria-hidden />{t(s.label)}</button></li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0">
          {tab === 'company' && <Company />}{tab === 'places' && <Places />}{tab === 'people' && <People />}{tab === 'ai' && <AiAssistant />}
          {tab === 'edition' && <Edition />}{tab === 'plan' && <Plan />}{tab === 'audit' && <Audit />}{tab === 'system' && <System />}
        </div>
      </div>
    </div>
  );
}

function Company() {
  const t = useT();
  const { can, notify, refresh } = useSession();
  const { data, loading, reload } = useApi<any>('/admin/settings');
  const edit = can('admin:manage');
  const f = useForm<Record<string, any>>({ values: data ? { name: data.name, currency: data.currency, timezone: data.timezone, locale: data.locale, ...data.settings.accountability, internal: data.settings.approvals.internalWriteRequiresApproval, pre: data.settings.approvals.preApprovals.map((p: any) => p.kind).join(', '), days: data.settings.retention.deletedFileRetentionDays } : undefined });
  if (loading || !data) return <Skeleton className="h-96" />;
  const save = (part: string) => f.handleSubmit(async (v) => {
    const body = part === 'company' ? { name: v.name, currency: v.currency, timezone: v.timezone, locale: v.locale }
      : part === 'rules' ? { accountability: { periodDays: Number(v.periodDays), orangeAt: Number(v.orangeAt), redAt: Number(v.redAt), graceHours: Number(v.graceHours) } }
        : part === 'approvals' ? { approvals: { internalWriteRequiresApproval: !!v.internal, preApprovals: String(v.pre || '').split(',').map((x) => x.trim()).filter(Boolean).map((kind) => ({ kind, maxRisk: 4 })) } }
          : { retention: { deletedFileRetentionDays: Number(v.days) } };
    try { await api('/admin/settings', { method: 'PATCH', body }); notify(t('Saved')); reload(); if (part === 'company') refresh(); } catch (e) { notify((e as Error).message, 'error'); }
  });
  return (
    <div className="grid gap-6">
      <Card><CardHeader title={t('Company')} actions={edit && <Button size="sm" variant="primary" onClick={save('company')}>{t('Save')}</Button>} /><CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label={t('Company name')}><Input disabled={!edit} {...f.register('name')} /></Field>
        <Field label={t('Currency')}><Input disabled={!edit} maxLength={3} {...f.register('currency')} /></Field>
        <Field label={t('Time zone')}><Input disabled={!edit} {...f.register('timezone')} /></Field>
        <Field label={t('Default language')}><Select disabled={!edit} {...f.register('locale')}><option value="en">English</option><option value="fr">Français</option><option value="ar">العربية</option></Select></Field>
      </CardBody></Card>
      <Card><CardHeader title={t('Accountability rules')} description={t('Applied automatically and the same for everyone. Notices go to managers; employees can explain.')} actions={edit && <Button size="sm" variant="primary" onClick={save('rules')}>{t('Save')}</Button>} /><CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label={t('Look back over (days)')}><Input type="number" min={7} disabled={!edit} {...f.register('periodDays')} /></Field>
        <Field label={t('Grace after due date (hours)')} hint={t('A task only counts as missed after this.')}><Input type="number" min={0} disabled={!edit} {...f.register('graceHours')} /></Field>
        <Field label={t('Orange notice at … missed tasks')}><Input type="number" min={1} disabled={!edit} {...f.register('orangeAt')} /></Field>
        <Field label={t('Red alert at … missed tasks')}><Input type="number" min={2} disabled={!edit} {...f.register('redAt')} /></Field>
      </CardBody></Card>
      <Card><CardHeader title={t('When approval is required')} description={t('Actions outside the platform always need approval. Money, legal, HR and irreversible actions always need an explicit confirmation.')} actions={edit && <Button size="sm" variant="primary" onClick={save('approvals')}>{t('Save')}</Button>} /><CardBody className="grid gap-4">
        <Switch disabled={!edit} checked={!!f.watch('internal')} onCheckedChange={(v) => f.setValue('internal', v, { shouldDirty: true })} label={t('Changes to internal records also need approval')} description={t('For example price changes or bulk task creation.')} />
        <Disclosure title={t('Advanced: pre-approved action types')} description={t('Narrow exceptions that run without a separate approval. Never applies to money, legal, HR or irreversible actions.')}>
          <Field label={t('Action types (comma separated)')} hint="outreach_list, create_tasks, update_product_price"><Input disabled={!edit} {...f.register('pre')} /></Field>
        </Disclosure>
      </CardBody></Card>
      <Card><CardHeader title={t('Privacy & retention')} actions={edit && <Button size="sm" variant="primary" onClick={save('retention')}>{t('Save')}</Button>} /><CardBody className="grid gap-3">
        <Field label={t('Keep deleted original files for (days)')}><Input type="number" min={1} className="max-w-40" disabled={!edit} {...f.register('days')} /></Field>
        <p className="text-sm text-muted-foreground">{t('Your company data is never used to train shared AI models.')}</p>
      </CardBody></Card>
    </div>
  );
}

function Places() {
  const t = useT();
  const { can, notify } = useSession();
  const br = useApi<any[]>('/branches'); const dp = useApi<any[]>('/departments');
  const emps = useApi<any[]>(can('team:read') ? '/employees' : null);
  const [b, setB] = useState({ name: '', code: '', address: '' }); const [d, setD] = useState({ name: '', branchId: '', manager: '' });
  const edit = can('admin:manage');
  return (
    <div className="grid gap-6">
      <Card><CardHeader title={t('Locations')} description={t('Shops, offices or warehouses. Sales that name a location are linked to it.')} /><CardBody className="grid gap-4">
        {br.data?.length ? <ul className="grid gap-2">{br.data.map((x) => (
          <li key={x.id} className="flex flex-wrap items-center gap-3 rounded-md border border-border px-4 py-3"><span className="min-w-0 flex-1"><span className="font-medium">{x.name}</span>{x.address && <span className="block text-sm text-muted-foreground">{x.address}</span>}</span>
            {edit ? <Switch checked={x.active} onCheckedChange={async (v) => { try { await api(`/branches/${x.id}`, { method: 'PATCH', body: { active: v } }); br.reload(); } catch (e) { notify((e as Error).message, 'error'); } }} label={t(x.active ? 'Open' : 'Closed')} /> : <Badge tone={x.active ? 'success' : 'neutral'}>{t(x.active ? 'Open' : 'Closed')}</Badge>}</li>
        ))}</ul> : <p className="text-sm text-muted-foreground">{t('No locations yet.')}</p>}
        {edit && <form className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_120px_1fr_auto] sm:items-end" onSubmit={async (e) => { e.preventDefault(); try { const r = await api('/branches', { body: { name: b.name, code: b.code || undefined, address: b.address || undefined } }); notify(`${t('Location added')}${r.linked?.transactions ? ` · ${r.linked.transactions} ${t('sales linked')}` : ''}`); setB({ name: '', code: '', address: '' }); br.reload(); } catch (x) { notify((x as Error).message, 'error'); } }}>
          <Field label={t('Name')}><Input required value={b.name} onChange={(e) => setB({ ...b, name: e.target.value })} /></Field>
          <Field label={t('Code')}><Input value={b.code} onChange={(e) => setB({ ...b, code: e.target.value })} /></Field>
          <Field label={t('Address')}><Input value={b.address} onChange={(e) => setB({ ...b, address: e.target.value })} /></Field>
          <Button type="submit" variant="secondary"><Plus />{t('Add')}</Button>
        </form>}
      </CardBody></Card>
      <Card><CardHeader title={t('Departments')} /><CardBody className="grid gap-4">
        {dp.data?.length ? <ul className="grid gap-2">{dp.data.map((x) => <li key={x.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md border border-border px-4 py-3 text-sm"><span className="flex-1 font-medium">{x.name}</span><span className="text-muted-foreground">{x.branch_name ?? t('All locations')}</span><span className="text-muted-foreground">{x.manager_name ?? t('No manager')}</span><span className="num text-muted-foreground">{x.employee_count} {t('people')}</span></li>)}</ul> : <p className="text-sm text-muted-foreground">{t('No departments yet.')}</p>}
        {edit && <form className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end" onSubmit={async (e) => { e.preventDefault(); try { await api('/departments', { body: { name: d.name, branchId: d.branchId || null, managerEmployeeId: d.manager || null } }); setD({ name: '', branchId: '', manager: '' }); dp.reload(); } catch (x) { notify((x as Error).message, 'error'); } }}>
          <Field label={t('Name')}><Input required value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} /></Field>
          <Field label={t('Location')}><Select value={d.branchId} onChange={(e) => setD({ ...d, branchId: e.target.value })}><option value="">{t('All')}</option>{br.data?.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select></Field>
          <Field label={t('Manager')}><Select value={d.manager} onChange={(e) => setD({ ...d, manager: e.target.value })}><option value="">—</option>{emps.data?.map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}</Select></Field>
          <Button type="submit" variant="secondary"><Plus />{t('Add')}</Button>
        </form>}
      </CardBody></Card>
    </div>
  );
}

const MODULE_NAMES: Record<string, string> = { overview: 'Growth Overview', profile: 'Business Profile', data: 'Business Data', intake: 'File intake', finance: 'Business Intelligence', customers: 'Customer Intelligence', products: 'Product Intelligence', market: 'Market Intelligence', opportunities: 'Opportunities', strategies: 'Strategies', execution: 'Approvals & Actions', performance: 'Performance', integrations: 'Connected Platforms', team: 'Team', tasks: 'Tasks', notifications: 'Notifications', admin: 'Administration', ai: 'AI assistant' };
const ACTION_NAMES: Record<string, string> = { read: 'See', write: 'Edit', delete: 'Delete', review: 'Review files', approve: 'Approve', prepare: 'Prepare', execute: 'Run', manage: 'Manage', read_sensitive: 'See personal details', audit: 'See audit log', billing: 'Billing', run: 'Use' };

function People() {
  const t = useT();
  const { can, notify, fmt } = useSession();
  const m = useApi<any>('/members'); const r = useApi<any>('/roles');
  const [inv, setInv] = useState({ email: '', roleId: '' }); const [link, setLink] = useState<string | null>(null); const [role, setRole] = useState<any>(null);
  const edit = can('admin:manage');
  if (m.loading || r.loading || !m.data || !r.data) return <Skeleton className="h-96" />;
  return (
    <div className="grid gap-6">
      <Card><CardHeader title={t('People who can sign in')} description={t('Each person sees and does only what their role allows. The server checks every action.')} /><CardBody className="grid gap-4">
        <ul className="grid gap-2">{m.data.members.map((x: any) => (
          <li key={x.id} className="grid grid-cols-1 items-center gap-3 rounded-md border border-border px-4 py-3 sm:grid-cols-[1fr_200px_auto]">
            <span className="min-w-0"><span className="block truncate font-medium">{x.full_name}</span><span className="block truncate text-sm text-muted-foreground">{x.email}</span></span>
            {edit && x.role_key !== 'owner' ? <Select aria-label={t('Role')} value={x.role_id} onChange={async (e) => { try { await api(`/members/${x.id}`, { method: 'PATCH', body: { roleId: e.target.value } }); notify(t('Role changed')); m.reload(); } catch (er) { notify((er as Error).message, 'error'); } }}>{r.data.roles.map((ro: any) => <option key={ro.id} value={ro.id}>{t(ro.name)}</option>)}</Select> : <span className="text-sm">{t(x.role_name)}</span>}
            <span className="flex items-center gap-2"><StatusBadge kind="member" value={x.status} />{edit && x.role_key !== 'owner' && <Button size="sm" variant="ghost" onClick={async () => { await api(`/members/${x.id}`, { method: 'PATCH', body: { status: x.status === 'active' ? 'suspended' : 'active' } }); m.reload(); }}>{t(x.status === 'active' ? 'Suspend' : 'Reactivate')}</Button>}</span>
          </li>
        ))}</ul>
        {edit && <form className="grid grid-cols-1 gap-3 border-t border-border pt-4 sm:grid-cols-[1fr_200px_auto] sm:items-end" onSubmit={async (e) => { e.preventDefault(); try { const res = await api('/members/invite', { body: { email: inv.email, roleId: inv.roleId || r.data.roles.find((x: any) => x.key === 'employee')?.id } }); setLink(res.emailSent ? null : res.inviteUrl); notify(t(res.emailSent ? 'Invitation sent' : 'Invitation created')); setInv({ email: '', roleId: '' }); m.reload(); } catch (x) { notify((x as Error).message, 'error'); } }}>
          <Field label={t('Invite by email')}><Input type="email" required value={inv.email} onChange={(e) => setInv({ ...inv, email: e.target.value })} /></Field>
          <Field label={t('Role')}><Select value={inv.roleId} onChange={(e) => setInv({ ...inv, roleId: e.target.value })}><option value="">{t('Employee')}</option>{r.data.roles.filter((x: any) => x.key !== 'owner').map((x: any) => <option key={x.id} value={x.id}>{t(x.name)}</option>)}</Select></Field>
          <Button type="submit" variant="primary">{t('Invite')}</Button>
        </form>}
        {link && <Alert tone="info" title={t('Email delivery is not set up — share this one-time link')}><input readOnly value={link} onFocus={(e) => e.target.select()} className="mt-2 h-9 w-full rounded border border-border bg-surface px-2 text-xs" aria-label={t('Invitation link')} /></Alert>}
        {m.data.invitations.length > 0 && <Disclosure title={`${t('Invitations')} (${m.data.invitations.length})`}><ul className="grid gap-1 text-sm">{m.data.invitations.map((i: any) => <li key={i.id}>{i.email} · {t(i.role_name)} · {i.accepted_at ? t('accepted') : new Date(i.expires_at) < new Date() ? t('expired') : `${t('valid until')} ${fmt.date(i.expires_at)}`}</li>)}</ul></Disclosure>}
      </CardBody></Card>
      <Card><CardHeader title={t('Roles')} description={t('Ready-made roles cover most needs. Create your own for special cases.')} actions={edit && <Button size="sm" variant="secondary" onClick={() => setRole({ key: '', name: '', permissions: [] })}><Plus />{t('New role')}</Button>} /><CardBody>
        <ul className="grid gap-2">{r.data.roles.map((x: any) => <li key={x.id}><button disabled={!edit || x.key === 'owner'} onClick={() => setRole(x)} className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-md border border-border px-4 py-3 text-start enabled:hover:border-input disabled:cursor-default"><span className="font-medium">{t(x.name)}</span><span className="text-sm text-muted-foreground">{x.permissions.includes('*') ? t('Everything') : `${x.permissions.length} ${t('permissions')}`}</span></button></li>)}</ul>
      </CardBody></Card>
      {role && <RoleDialog role={role} all={r.data.allPermissions} onClose={() => { setRole(null); r.reload(); }} />}
    </div>
  );
}

function RoleDialog({ role, all, onClose }: { role: any; all: string[]; onClose: () => void }) {
  const t = useT();
  const [perms, setPerms] = useState<Set<string>>(new Set(role.permissions));
  const [name, setName] = useState(role.name); const [key, setKey] = useState(role.key); const [err, setErr] = useState<string | null>(null);
  const mods = [...new Set(all.map((p) => p.split(':')[0]))];
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} size="lg" title={role.id ? `${t('Edit role')}: ${t(role.name)}` : t('New role')}
      footer={<><Button variant="ghost" onClick={onClose}>{t('Cancel')}</Button><Button variant="primary" onClick={async () => { try { if (role.id) await api(`/roles/${role.id}`, { method: 'PATCH', body: { name, permissions: [...perms] } }); else await api('/roles', { body: { key, name, permissions: [...perms] } }); onClose(); } catch (e) { setErr((e as Error).message); } }}>{t('Save role')}</Button></>}>
      <div className="grid gap-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2"><Field label={t('Name')}><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>{!role.id && <Field label={t('Short key')} hint={t('Lowercase letters, e.g. buyer')}><Input value={key} onChange={(e) => setKey(e.target.value)} /></Field>}</div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{mods.map((md) => (
          <fieldset key={md} className="rounded-lg border border-border p-3"><legend className="px-1 text-sm font-semibold">{t(MODULE_NAMES[md] ?? md)}</legend>
            <div className="flex flex-wrap gap-x-4">{all.filter((p) => p.startsWith(md + ':')).map((p) => (
              <label key={p} className="flex min-h-10 cursor-pointer items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[var(--primary)]" checked={perms.has(p)} onChange={(e) => setPerms((s) => { const n = new Set(s); e.target.checked ? n.add(p) : n.delete(p); return n; })} />{t(ACTION_NAMES[p.split(':')[1]] ?? p.split(':')[1])}</label>
            ))}</div></fieldset>
        ))}</div>
        <p className="text-xs text-muted-foreground">{t('You can only give permissions you hold yourself.')}</p>
        {err && <Alert tone="critical">{err}</Alert>}
      </div>
    </Dialog>
  );
}

const LEVELS: Record<string, [string, string]> = {
  read: ['See', 'Look at the records'], analyze: ['Analyse', 'Calculate and find patterns'], research: ['Search the web', 'Use public web sources'], prepare: ['Prepare drafts', 'Create drafts and suggestions for you to review'],
  write: ['Change records', 'Update information inside the platform'], execute: ['Act in other platforms', 'Change things in connected platforms (always with approval)'], administer: ['Manage settings', 'Change configuration'],
};

function AiAssistant() {
  const t = useT();
  const { can, notify, me, fmt, advanced } = useSession();
  const cfg = useApi<any>('/ai/config'); const jobs = useApi<any[]>('/ai/jobs?limit=100');
  const activity = useApi<any[]>(can('ai:manage') ? '/ai/activity?limit=100' : null); const facts = useApi<any[]>('/ai/facts');
  const [spec, setSpec] = useState('opportunity_analyst'); const [full, setFull] = useState(false); const [fact, setFact] = useState({ key: '', value: '' });
  const owner = me.tenants.find((x) => x.id === me.activeTenantId)?.role === 'owner';
  const jobCols = useMemo<ColumnDef<any>[]>(() => [
    { accessorKey: 'task_type', header: 'Analysis', size: 220, cell: ({ getValue }) => t(String(getValue<any>()).replace(/_/g, ' ')) }, { accessorKey: 'status', header: 'Status', size: 140, cell: ({ getValue }) => <StatusBadge kind="job" value={getValue<any>()} /> },
    { accessorKey: 'actor_name', header: 'Asked by', size: 160, cell: ({ getValue }) => getValue<any>() ?? t('Automatic') }, { accessorKey: 'created_at', header: 'When', size: 170, cell: ({ getValue }) => <span className="num text-sm">{fmt.dateTime(getValue<any>())}</span> },
  ], [t, fmt]);
  if (!cfg.data) return <Skeleton className="h-96" />;
  const grantFor = (m: string) => cfg.data.grants.find((g: any) => g.specialist_id === spec && g.module_id === m)?.levels ?? [];
  const toggle = async (m: string, l: string) => { const cur: string[] = grantFor(m); try { await api('/ai/grants', { method: 'PUT', body: { specialistId: spec, moduleId: m, levels: cur.includes(l) ? cur.filter((x) => x !== l) : [...cur, l] } }); cfg.reload(); } catch (e) { notify((e as Error).message, 'error'); } };
  const p = cfg.data.provider;
  return (
    <div className="grid gap-6">
      <Alert tone={p.available ? 'success' : 'info'} title={t(p.available ? 'AI writing is switched on' : 'AI writing is not switched on')}>{p.available ? `${p.id} · ${p.model}` : t('Calculations, findings and opportunities still work. Only AI-written summaries need a provider key, set by your administrator.')}</Alert>
      <Card><CardHeader title={t('Full access')} icon={<ShieldAlert />} description={t('By default the AI only does what you allow below, and always within the authority of the person using it.')} /><CardBody className="grid gap-3">
        {cfg.data.fullAccess ? <Alert tone="critical" title={t('Full access is on')}>{t('The AI does not ask permission and may add, edit or delete anything within the user’s authority. Money, legal, HR and irreversible actions still need explicit confirmation.')}</Alert> : <p className="text-sm">{t('Off — recommended.')}</p>}
        {owner && (cfg.data.fullAccess ? <Button className="justify-self-start" variant="secondary" onClick={async () => { await api('/ai/full-access', { method: 'PUT', body: { enabled: false } }); cfg.reload(); }}>{t('Turn off full access')}</Button> : <Button className="justify-self-start" variant="danger-outline" onClick={() => setFull(true)}>{t('Turn on full access…')}</Button>)}
      </CardBody></Card>
      <Card><CardHeader title={t('What the AI may do')} icon={<ShieldCheck />} description={t('Choose an assistant role, then tick what it may do in each area.')} actions={<div className="w-60"><Select aria-label={t('Assistant role')} value={spec} onChange={(e) => setSpec(e.target.value)}><option value="*">{t('All assistant roles')}</option>{cfg.data.specialists.filter((s: any) => s.id !== 'orchestrator').map((s: any) => <option key={s.id} value={s.id}>{t(s.name)}</option>)}</Select></div>} />
        <CardBody>
          <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-sm"><thead><tr className="border-b border-border"><th className="py-2 pe-3 text-start font-semibold text-muted-foreground">{t('Area')}</th>{Object.entries(LEVELS).map(([k, [l, d]]) => <th key={k} className="px-2 py-2 text-center font-semibold text-muted-foreground" title={t(d)}>{t(l)}</th>)}</tr></thead>
            <tbody>{cfg.data.modules.map((m: any) => (
              <tr key={m.id} className="border-b border-border last:border-0"><td className="py-2.5 pe-3 font-medium">{t(MODULE_NAMES[m.id] ?? m.name)}{m.sensitive && <Badge tone="warning" icon={false} className="ms-2">{t('Sensitive')}</Badge>}</td>
                {Object.keys(LEVELS).map((l) => <td key={l} className="px-2 py-2.5 text-center">{m.aiLevels.includes(l) ? <input type="checkbox" className="size-4.5 cursor-pointer accent-[var(--primary)]" aria-label={`${t(LEVELS[l][0])} — ${t(MODULE_NAMES[m.id] ?? m.name)}`} checked={grantFor(m.id).includes(l)} disabled={!can('ai:manage')} onChange={() => toggle(m.id, l)} /> : <span className="text-border" aria-hidden>—</span>}</td>)}</tr>
            ))}</tbody></table></div>
          <p className="mt-3 text-xs text-muted-foreground">{t('“All assistant roles” adds to each role’s own settings. You can only allow what you are allowed to do yourself.')}</p>
        </CardBody></Card>
      <Card><CardHeader title={t('Facts the AI may rely on')} description={t('Only confirmed facts are given to the AI as context. You can correct or delete any of them.')} /><CardBody className="grid gap-3">
        {facts.data?.length ? <ul className="grid gap-2">{facts.data.map((x) => <li key={x.id} className="flex flex-wrap items-center gap-3 rounded-md border border-border px-4 py-2 text-sm"><span className="font-medium">{x.key}</span><span className="flex-1">{x.value}</span>{!x.verified && <Badge tone="warning">{t('Not confirmed')}</Badge>}
          {can('profile:write') && <>{!x.verified && <Button size="sm" variant="ghost" onClick={async () => { await api(`/ai/facts/${x.id}`, { method: 'PATCH', body: { verified: true } }); facts.reload(); }}>{t('Confirm')}</Button>}<Button size="sm" variant="ghost" onClick={async () => { if (confirm(t('Delete this fact?'))) { await api(`/ai/facts/${x.id}`, { method: 'DELETE' }); facts.reload(); } }}>{t('Delete')}</Button></>}</li>)}</ul> : <p className="text-sm text-muted-foreground">{t('No facts yet.')}</p>}
        {can('profile:write') && <form className="grid grid-cols-1 gap-2 sm:grid-cols-[200px_1fr_auto] sm:items-end" onSubmit={async (e) => { e.preventDefault(); await api('/ai/facts', { body: fact }); setFact({ key: '', value: '' }); facts.reload(); }}>
          <Field label={t('Fact')}><Input required value={fact.key} onChange={(e) => setFact({ ...fact, key: e.target.value })} placeholder={t('e.g. Opening hours')} /></Field>
          <Field label={t('Value')}><Input required value={fact.value} onChange={(e) => setFact({ ...fact, value: e.target.value })} /></Field><Button type="submit" variant="secondary">{t('Add')}</Button></form>}
      </CardBody></Card>
      <Disclosure title={t('AI analysis history')} defaultOpen={advanced}>
        <DataTable stateKey="aijobs" columns={jobCols} data={jobs.data} loading={jobs.loading} onRowClick={(r) => (window.location.href = `/ai/jobs/${r.id}`)} empty={<p className="text-sm text-muted-foreground">{t('No analyses yet.')}</p>} />
      </Disclosure>
      {can('ai:manage') && <Disclosure title={t('Everything the AI tried, including refusals')}>
        <ul className="grid gap-1 text-sm">{activity.data?.map((a: any) => <li key={a.id} className={cn('flex flex-wrap gap-x-3 rounded px-2 py-1', !a.allowed && 'bg-warning-tint')}><span className="num text-muted-foreground">{fmt.dateTime(a.created_at)}</span><span>{t(a.allowed ? 'Allowed' : 'Refused')}</span><span>{t(LEVELS[a.level]?.[0] ?? a.level)} · {t(MODULE_NAMES[a.module_id] ?? a.module_id)}</span>{!a.allowed && <span className="text-muted-foreground">{a.reason}</span>}<Link to={`/ai/jobs/${a.ai_job_id}`} className="ms-auto">{t('Open')}</Link></li>)}</ul>
      </Disclosure>}
      <Dialog open={full} onOpenChange={setFull} title={t('Turn on full access?')} footer={<><Button variant="ghost" onClick={() => setFull(false)}>{t('Keep it off')}</Button><Button variant="danger" onClick={async () => { await api('/ai/full-access', { method: 'PUT', body: { enabled: true, acknowledgeWarning: true } }); setFull(false); cfg.reload(); }}>{t('I understand — turn it on')}</Button></>}>
        <Alert tone="critical" title={t('The AI will stop asking permission')}>{t('It will be able to add, edit and delete anything the person using it is allowed to. It will still ask for explicit confirmation on money, legal, HR and irreversible actions, and it can never take action against an employee.')}</Alert>
      </Dialog>
    </div>
  );
}

function Edition() {
  const t = useT();
  const { can, notify, refresh } = useSession();
  const { data, reload } = useApi<any>('/admin/modules');
  if (!data) return <Skeleton className="h-96" />;
  const edit = can('admin:manage');
  return (
    <div className="grid gap-6">
      <Card><CardHeader title={t('Edition')} description={t('The edition adjusts wording, suggested measures and the opportunities we look for. Your data stays exactly as it is when you switch.')} /><CardBody className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {data.editions.map((e: any) => (
          <button key={e.id} disabled={!edit || e.id === data.edition.id} onClick={async () => { if (!confirm(t('Switch edition? Your data is kept.'))) return; await api('/admin/edition', { body: { editionId: e.id } }); notify(t('Edition changed')); reload(); refresh(); }}
            className={cn('grid gap-1 rounded-lg border p-4 text-start transition-colors', e.id === data.edition.id ? 'border-primary bg-primary-soft' : 'cursor-pointer border-border enabled:hover:border-input')}>
            <span className="font-semibold">{t(e.name)}</span><span className="text-xs text-muted-foreground">{e.id === data.edition.id ? t('Current edition') : t('Switch to this edition')}</span>
          </button>
        ))}
      </CardBody></Card>
      <Card><CardHeader title={t('Modules')} description={t('Turn off areas you do not use. Core areas are always on.')} /><CardBody>
        <ul className="grid gap-1">{data.modules.map((m: any) => (
          <li key={m.id} className="border-b border-border last:border-0">
            {m.core ? <div className="flex min-h-11 items-center justify-between py-2"><span className="text-sm font-medium">{t(MODULE_NAMES[m.id] ?? m.name)}</span><Badge tone="neutral" icon={false}>{t('Always on')}</Badge></div>
              : <Switch checked={m.enabled} disabled={!edit || !m.entitled} label={t(MODULE_NAMES[m.id] ?? m.name)} description={!m.entitled ? t('Not included in your plan') : m.dependsOn.length ? `${t('Needs')}: ${m.dependsOn.map((x: string) => t(MODULE_NAMES[x] ?? x)).join(', ')}` : undefined}
                onCheckedChange={async (v) => { try { await api(`/admin/modules/${m.id}`, { method: 'PATCH', body: { enabled: v } }); reload(); refresh(); } catch (e) { notify((e as Error).message, 'error'); } }} />}
          </li>
        ))}</ul>
      </CardBody></Card>
    </div>
  );
}

function Plan() {
  const t = useT();
  const { can, fmt, notify } = useSession();
  const { data, reload } = useApi<any>('/admin/subscription');
  const f = useForm<Record<string, string>>({ defaultValues: { cycle: 'monthly', currency: 'USD' } });
  if (!data) return <Skeleton className="h-96" />;
  const u = data.usage; const e = data.entitlements;
  const meters: [string, number, number, string?][] = [['Locations', u.branches, e.max_branches], ['Storage (MB)', Math.round(u.storageBytes / 1048576), e.storage_mb], ['AI analyses this month', u.aiJobsThisMonth, e.ai_jobs_per_month], ['Connected platforms', u.integrations, e.max_integrations], ['People who can sign in', u.users, e.max_users]];
  return (
    <div className="grid gap-6">
      <Card><CardHeader title={`${t('Your plan')}: ${t(data.subscription?.plan_name ?? '—')}`} description={data.subscription ? `${t('Current period ends')} ${fmt.date(data.subscription.period_end)}` : undefined} actions={data.subscription && <StatusBadge kind="member" value={data.subscription.status === 'trial' ? 'invited' : 'active'} />} />
        <CardBody className="grid grid-cols-1 gap-5 sm:grid-cols-2">{meters.map(([l, used, max]) => (
          <div key={l} className="grid gap-2"><div className="flex justify-between text-sm"><span>{t(l)}</span><span className="num text-muted-foreground">{fmt.num(used)} / {fmt.num(max)}</span></div><Progress value={max ? (used / max) * 100 : 0} label={t(l)} tone={used / max > 0.9 ? 'critical' : used / max > 0.7 ? 'warning' : 'primary'} /></div>
        ))}<p className="text-sm text-muted-foreground sm:col-span-2">{t('Actions in other platforms')}: <strong>{t(e.execution ? 'included' : 'not included')}</strong></p></CardBody></Card>
      <Card><CardHeader title={t('Plans')} /><CardBody className="grid grid-cols-1 gap-3 sm:grid-cols-3">{data.plans.map((p: any) => (
        <div key={p.id} className={cn('rounded-lg border p-4', data.subscription?.plan_id === p.id ? 'border-primary bg-primary-soft' : 'border-border')}><p className="font-semibold">{t(p.name)}</p><p className="num mt-1 text-sm">{fmt.money(p.price_monthly, p.currency)} / {t('month')}</p><p className="num text-xs text-muted-foreground">{fmt.money(p.price_annual, p.currency)} / {t('year')}</p></div>
      ))}</CardBody></Card>
      <Card><CardHeader title={t('Record a payment')} description={t('Activate or renew a plan when a payment is received.')} /><CardBody className="grid gap-4">
        {can('admin:billing') ? <form className="grid grid-cols-1 gap-4 sm:grid-cols-3" onSubmit={f.handleSubmit(async (v) => { try { await api('/admin/subscription/payments', { body: { planId: v.planId || data.plans.find((x: any) => x.id !== 'trial')?.id, billingCycle: v.cycle, amount: Number(v.amount), currency: v.currency, method: v.method, reference: v.reference || undefined, paidAt: v.paidAt } }); notify(t('Payment recorded')); f.reset({ cycle: 'monthly', currency: 'USD' }); reload(); } catch (x) { notify((x as Error).message, 'error'); } })}>
          <Field label={t('Plan')}><Select {...f.register('planId')}>{data.plans.filter((p: any) => p.id !== 'trial').map((p: any) => <option key={p.id} value={p.id}>{t(p.name)}</option>)}</Select></Field>
          <Field label={t('Billing')}><Select {...f.register('cycle')}><option value="monthly">{t('Monthly')}</option><option value="annual">{t('Yearly')}</option></Select></Field>
          <Field label={t('Paid on')}><Input type="date" required {...f.register('paidAt')} /></Field>
          <Field label={t('Amount')}><Input type="number" min="0" step="0.01" required {...f.register('amount')} /></Field>
          <Field label={t('Currency')}><Input maxLength={3} {...f.register('currency')} /></Field>
          <Field label={t('Method')}><Input required placeholder={t('e.g. bank transfer')} {...f.register('method')} /></Field>
          <Field label={t('Reference')} className="sm:col-span-2"><Input {...f.register('reference')} /></Field>
          <div className="flex items-end"><Button type="submit" variant="primary" loading={f.formState.isSubmitting}>{t('Record payment')}</Button></div>
        </form> : <p className="text-sm text-muted-foreground">{t('Only the owner can record payments.')}</p>}
        {data.payments.length > 0 && <ul className="grid gap-1 border-t border-border pt-4 text-sm">{data.payments.map((p: any) => <li key={p.id} className="num">{fmt.date(p.paid_at)} · {fmt.money(p.amount, p.currency)} · {p.method}{p.reference && ` · ${p.reference}`}</li>)}</ul>}
      </CardBody></Card>
    </div>
  );
}

function Audit() {
  const t = useT();
  const { fmt, advanced } = useSession();
  const { data, loading, error } = useApi<any[]>('/admin/audit?limit=200');
  const v = useApi<any>('/admin/audit/verify');
  const cols = useMemo<ColumnDef<any>[]>(() => [
    { accessorKey: 'created_at', header: 'When', size: 170, cell: ({ getValue }) => <span className="num whitespace-nowrap text-sm">{fmt.dateTime(getValue<any>())}</span> },
    { id: 'actor', accessorFn: (r) => r.actor_name ?? r.actor_type, header: 'Who', size: 170, cell: ({ row: r }) => <span className="text-sm">{r.original.actor_name ?? t(r.original.actor_type === 'ai' ? 'AI assistant' : r.original.actor_type === 'system' ? 'Automatic' : r.original.actor_type)}</span> },
    { accessorKey: 'action', header: 'What', size: 240, cell: ({ getValue }) => <span className="text-sm">{t(String(getValue<any>()).replace(/[._]/g, ' '))}</span> },
    { accessorKey: 'target_type', header: 'On', size: 140, cell: ({ getValue }) => <span className="text-sm text-muted-foreground">{t(String(getValue<any>() ?? '—').replace(/_/g, ' '))}</span> },
    { accessorKey: 'outcome', header: 'Result', size: 110, cell: ({ getValue }) => <Badge tone={getValue<any>() === 'success' ? 'success' : getValue<any>() === 'denied' ? 'warning' : 'critical'}>{t(getValue<any>() === 'success' ? 'Done' : getValue<any>() === 'denied' ? 'Refused' : 'Failed')}</Badge> },
    ...(advanced ? [{ id: 'detail', header: 'Detail', size: 260, enableSorting: false, cell: ({ row: r }: any) => (r.original.before || r.original.after) ? <details><summary className="cursor-pointer text-xs">{t('Changes')}</summary><pre className="max-h-48 overflow-auto text-xs">{JSON.stringify({ before: r.original.before, after: r.original.after }, null, 1).slice(0, 2000)}</pre></details> : null } as ColumnDef<any>] : []),
  ], [t, fmt, advanced]);
  return (
    <div className="grid gap-4">
      {v.data && <Alert tone={v.data.ok ? 'success' : 'critical'} title={t(v.data.ok ? 'The audit trail is intact' : 'The audit trail has been altered')}>{v.data.ok ? `${v.data.checked} ${t('records checked; each one is sealed to the one before it.')}` : `${t('First altered record')}: ${v.data.brokenAt}`}</Alert>}
      <DataTable stateKey="audit" columns={cols} data={data} loading={loading} error={error} exportName="audit-log" searchPlaceholder="Search the log" dense
        filters={[{ id: 'outcome', label: 'Result', options: [['success', 'Done'], ['denied', 'Refused'], ['failed', 'Failed']].map(([value, label]) => ({ value, label })) }, { id: 'actor_type', label: 'Who', advanced: true, options: [['user', 'People'], ['ai', 'AI assistant'], ['system', 'Automatic'], ['integration', 'Connected platforms']].map(([value, label]) => ({ value, label })) }]}
        empty={<p className="text-sm text-muted-foreground">{t('No records.')}</p>} />
    </div>
  );
}

function System() {
  const t = useT();
  const { can, fmt, notify } = useSession();
  const { data, loading, reload } = useApi<any>('/admin/jobs?limit=100');
  if (loading || !data) return <Skeleton className="h-64" />;
  const failed = data.recent.filter((j: any) => j.status === 'dead');
  return (
    <div className="grid gap-6">
      <Hint className="">{t('Reading files, updating connections, checking deadlines and running analyses happen in the background. Failed work is retried automatically; anything that still fails is listed here.')}</Hint>
      {failed.length ? <Card><CardHeader title={t('Needs attention')} /><CardBody><ul className="grid gap-2">{failed.map((j: any) => <li key={j.id} className="flex flex-wrap items-center gap-3 rounded-md border border-critical/30 bg-critical-tint px-4 py-3 text-sm"><span className="flex-1"><span className="font-medium">{t(j.type.replace(/[._]/g, ' '))}</span><span className="block text-xs text-muted-foreground">{fmt.dateTime(j.created_at)} · {j.last_error}</span></span>{can('admin:manage') && <Button size="sm" onClick={async () => { await api(`/admin/jobs/${j.id}/retry`, { body: {} }); notify(t('Retrying')); reload(); }}>{t('Retry')}</Button>}</li>)}</ul></CardBody></Card>
        : <Alert tone="success">{t('All background work is running normally.')}</Alert>}
      <Disclosure title={t('Recent background work')}>
        <ul className="grid gap-1 text-sm">{data.recent.map((j: any) => <li key={j.id} className="flex flex-wrap gap-x-3"><span className="num text-muted-foreground">{fmt.dateTime(j.created_at)}</span><span>{t(j.type.replace(/[._]/g, ' '))}</span><StatusBadge kind="job" value={j.status} /><span className="num text-muted-foreground">{j.attempts}/{j.max_attempts}</span></li>)}</ul>
      </Disclosure>
    </div>
  );
}


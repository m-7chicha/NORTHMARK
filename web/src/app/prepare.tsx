import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { Alert, Button, Dialog, Field, Input, Select, Textarea } from '../design-system/primitives';
import { useSession } from './session';

export const KIND_LABEL: Record<string, { label: string; hint: string }> = {
  outreach_list: { label: 'A list of customers to contact', hint: 'Creates a list inside the platform. Nobody is contacted.' },
  create_tasks: { label: 'A task for someone on the team', hint: 'Creates and assigns a task. The person is notified.' },
  update_product_price: { label: 'A price change', hint: 'Changes the price stored here. Your shop or till is not changed.' },
  connector_action: { label: 'An action in a connected platform', hint: 'Changes something outside this platform. Always needs approval.' },
};

/** Prepare an action from plain fields (never raw JSON for everyday users). */
export function PrepareDialog({ open, onClose, initial }: { open: boolean; onClose: (created?: boolean) => void; initial?: { kind?: string; payload?: any; strategyId?: string | null } }) {
  const t = useT();
  const { notify, ws, advanced } = useSession();
  const [kind, setKind] = useState(initial?.kind ?? 'outreach_list');
  const [err, setErr] = useState<string | null>(null);
  const products = useApi<any>(open && kind === 'update_product_price' ? '/data/products?limit=200' : null, [kind, open]);
  const emps = useApi<any[]>(open && kind === 'create_tasks' ? '/employees' : null, [kind, open]);
  const atRisk = useApi<any>(open && kind === 'outreach_list' && !initial?.payload?.customerIds ? '/intelligence/customers' : null, [kind, open]);
  const conns = useApi<any[]>(open && kind === 'connector_action' ? '/integrations/connections' : null, [kind, open]);
  const f = useForm<Record<string, string>>({ defaultValues: { name: initial?.payload?.name ?? t('Win-back list'), purpose: t('Re-engagement offer'), productId: initial?.payload?.productId ?? '', priority: 'medium', category: 'general', payload: '{}' } });
  const writable = (conns.data ?? []).filter((c) => c.status === 'connected' && c.can_write);
  const submit = f.handleSubmit(async (v) => {
    setErr(null);
    let payload: unknown;
    if (kind === 'outreach_list') {
      const ids: string[] = initial?.payload?.customerIds ?? (atRisk.data?.atRisk ?? []).map((c: any) => c.id);
      if (!ids.length) { setErr(t('There are no customers to include yet.')); return; }
      payload = { name: v.name, purpose: v.purpose, customerIds: ids };
    } else if (kind === 'create_tasks') payload = { tasks: [{ title: v.title, description: v.description || undefined, assigneeEmployeeId: v.assignee || null, dueAt: v.due ? new Date(v.due).toISOString() : null, priority: v.priority }] };
    else if (kind === 'update_product_price') payload = { productId: v.productId, newPrice: Number(v.newPrice), reason: v.reason };
    else { try { payload = { connectionId: v.connectionId, kind: v.action, category: v.category, payload: JSON.parse(v.payload || '{}') }; } catch { setErr(t('The parameters are not valid.')); return; } }
    try { await api('/execution/actions', { body: { kind, payload, strategyId: initial?.strategyId ?? null } }); notify(t('Prepared. Review it in Approvals & Actions to run it.')); onClose(true); }
    catch (e) { setErr((e as Error).message); }
  });
  const count = initial?.payload?.customerIds?.length ?? atRisk.data?.atRisk?.length;
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()} title={t('Prepare an action')} description={t('Preparing is safe: nothing happens until the action is reviewed and run.')}
      footer={<><Button variant="ghost" onClick={() => onClose()}>{t('Cancel')}</Button><Button variant="primary" onClick={submit} loading={f.formState.isSubmitting} disabled={kind === 'connector_action' && !writable.length}>{t('Prepare')}</Button></>}>
      <form className="grid gap-5" onSubmit={submit}>
        <Field label={t('What do you want to prepare?')} hint={t(KIND_LABEL[kind]?.hint ?? '')}>
          <Select value={kind} disabled={!!initial?.kind} onChange={(e) => setKind(e.target.value)}>{Object.entries(KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{t(v.label)}</option>)}</Select>
        </Field>
        {kind === 'outreach_list' && <>
          <p className="text-sm">{count === undefined ? t('Counting customers…') : `${count} ${t(initial?.payload?.customerIds ? 'customers from this opportunity' : 'customers who are slipping away')}`}</p>
          <Field label={t('List name')}><Input {...f.register('name', { required: true })} /></Field>
          <Field label={t('Purpose')}><Input {...f.register('purpose', { required: true })} /></Field>
        </>}
        {kind === 'create_tasks' && <>
          <Field label={t('Task')}><Input {...f.register('title', { required: true })} /></Field>
          <Field label={t('Details')}><Textarea {...f.register('description')} /></Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label={t('Who')}><Select {...f.register('assignee')}><option value="">{t('Not assigned yet')}</option>{emps.data?.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}</Select></Field>
            <Field label={t('Due')}><Input type="datetime-local" {...f.register('due')} /></Field>
            <Field label={t('Priority')}><Select {...f.register('priority')}>{['low', 'medium', 'high', 'critical'].map((p) => <option key={p} value={p}>{t(p)}</option>)}</Select></Field>
          </div>
        </>}
        {kind === 'update_product_price' && <>
          <Field label={t('Product')}><Select {...f.register('productId', { required: true })}>{products.data?.items?.map((p: any) => <option key={p.id} value={p.id}>{p.name} — {t('now')} {p.unit_price ?? '—'} {p.currency ?? ws.currency}{p.unit_cost !== null ? ` (${t('cost')} ${p.unit_cost})` : ''}</option>)}</Select></Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={t('New price')}><Input type="number" min="0.01" step="0.01" {...f.register('newPrice', { required: true })} /></Field>
            <Field label={t('Reason')}><Input {...f.register('reason', { required: true })} /></Field>
          </div>
        </>}
        {kind === 'connector_action' && (writable.length ? <>
          <Field label={t('Platform')}><Select {...f.register('connectionId')}>{writable.map((c) => <option key={c.id} value={c.id}>{c.provider_id} · {c.external_account}</option>)}</Select></Field>
          <Field label={t('Action')}><Input {...f.register('action', { required: true })} /></Field>
          <Field label={t('Type')}><Select {...f.register('category')}>{[['general', 'General'], ['pricing', 'Pricing'], ['customer_communication', 'Message to customers'], ['financial', 'Money'], ['legal', 'Legal'], ['hr', 'People / HR']].map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}</Select></Field>
          {advanced && <Field label={t('Parameters (advanced)')}><Textarea className="font-mono text-xs" {...f.register('payload')} /></Field>}
        </> : <Alert tone="info">{t('No connected platform allows changes. Current connections can only read data, so nothing outside the platform can be changed from here.')}</Alert>)}
        {err && <Alert tone="critical">{err}</Alert>}
      </form>
    </Dialog>
  );
}

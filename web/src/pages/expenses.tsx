import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { ColumnDef } from '@tanstack/react-table';
import { Calculator, Plus, Wallet } from 'lucide-react';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { DataTable } from '../design-system/data-table';
import { Alert, Badge, Button, Card, CardBody, CardHeader, Details, Dialog, Field, Input, Select, Skeleton, Switch, Tabs, Disclosure } from '../design-system/primitives';
import { EmptyState, PageHeader } from '../design-system/patterns';
import { daysAgoIso, PAYMENT_METHODS, RangeSwitch, Stat, today, useMoney, FigureRow } from './ops/kit';

const CATS: [string, string][] = [['rent', 'Rent'], ['utilities', 'Electricity, water, gas'], ['wages', 'Wages'], ['purchases', 'Goods bought (without a purchase record)'], ['transport', 'Transport'], ['marketing', 'Marketing'], ['advertising', 'Advertising'],
  ['delivery', 'Delivery'], ['maintenance', 'Repairs & maintenance'], ['supplies', 'Supplies & packaging'], ['taxes', 'Taxes'], ['insurance', 'Insurance'], ['bank_fees', 'Bank fees'], ['software', 'Software & phone'], ['subcontracting', 'Subcontracting'], ['other', 'Other']];
const CAT = Object.fromEntries(CATS);
const KIND: Record<string, string> = { in: 'Money in', out: 'Money out', count: 'Till count', balance: 'Balance recorded' };

export default function Expenses() {
  const t = useT();
  const money = useMoney();
  const [sp, setSp] = useSearchParams();
  const { can, fmt } = useSession();
  const tab = sp.get('tab') ?? 'summary';
  const [range, setRange] = useState<'30' | '90'>('30');
  const summary = useApi<any>(tab === 'summary' ? `/money/summary?from=${daysAgoIso(Number(range) - 1)}&to=${today()}` : null, [tab, range]);
  const expenses = useApi<any[]>(tab === 'expenses' ? '/expenses' : null, [tab]);
  const cash = useApi<any>(tab === 'cash' ? '/cash' : null, [tab]);
  const [dialog, setDialog] = useState<null | 'expense' | 'cash'>(sp.get('new') ? 'expense' : null);
  const reloadAll = () => { summary.reload(); expenses.reload(); cash.reload(); };
  const eCols = useMemo<ColumnDef<any>[]>(() => [
    { accessorKey: 'occurred_at', header: 'Date', size: 120, cell: ({ getValue }) => <span className="num">{fmt.date(getValue<any>())}</span> },
    { accessorKey: 'category', header: 'Type', size: 190, cell: ({ getValue }) => t(CAT[getValue<any>()] ?? getValue<any>()) },
    { accessorKey: 'description', header: 'Description', size: 240 }, { accessorKey: 'supplier', header: 'Paid to', size: 160 },
    { accessorKey: 'amount', header: 'Amount', size: 120, meta: { align: 'end' }, cell: ({ getValue }) => <span className="num font-medium">{money(getValue<any>())}</span> },
    { id: 'paid', header: 'Paid', size: 170, accessorFn: (r) => (r.paid_at ? 'paid' : 'due'), cell: ({ row: r }) => r.original.paid_at ? <span className="text-sm">{t(Object.fromEntries(PAYMENT_METHODS)[r.original.payment_method] ?? '')}</span>
      : <span className="flex items-center gap-2"><Badge tone="warning" icon={false}>{t('Due')} {fmt.date(r.original.due_date)}</Badge>{can('expenses:write') && <Button size="sm" variant="ghost" onClick={async (e) => { e.stopPropagation(); await api(`/expenses/${r.original.id}/pay`, { body: { paymentMethod: 'cash' } }); reloadAll(); }}>{t('Mark paid')}</Button>}</span> },
    { id: 'recurring', header: 'Repeats', size: 100, cell: ({ row: r }) => r.original.recurring ? t(r.original.recurring) : '' },
  ], [t, fmt, money, can]);
  return (
    <div>
      <PageHeader title={t('Expenses & Finance')} description={t('Money in, money out, and what is left. This is a simple view of your business money, not an accounting system: taxes and depreciation are not calculated.')}
        actions={can('expenses:write') && <><Button variant="secondary" onClick={() => setDialog('cash')}><Calculator />{t('Count the till / record a balance')}</Button><Button variant="primary" onClick={() => setDialog('expense')}><Plus />{t('Record an expense')}</Button></>} />
      <Tabs className="mb-6" value={tab} onValueChange={(v) => setSp({ tab: v })} items={[{ value: 'summary', label: t('Summary') }, { value: 'expenses', label: t('Expenses') }, { value: 'cash', label: t('Cash book') }]} />
      {tab === 'summary' && <>
        <div className="mb-4"><RangeSwitch label="Period" value={range} onChange={setRange} options={[['30', 'Last 30 days'], ['90', 'Last 90 days']]} /></div>
        {summary.loading && !summary.data ? <Skeleton className="h-64" /> : summary.data && (() => { const s = summary.data; return (<>
          <FigureRow>
            <Stat label={t('Recorded sales')} value={money(s.revenue.recorded)} hint={`${s.revenue.count} ${t('sales')}`} />
            <Stat label={t('Estimated gross margin')} value={s.grossMargin.pct === null ? '—' : `${s.grossMargin.pct}%`} hint={`${money(s.grossMargin.profit)} · ${t('covers')} ${s.grossMargin.coveragePct}% ${t('of sales')}`} />
            <Stat label={t('Operating expenses')} value={money(s.expenses.total)} hint={`${s.expenses.n} ${t('expenses')}`} />
            <Stat label={t('Purchases from suppliers')} value={money(s.purchases.total)} hint={`${t('paid')} ${money(s.purchases.paid)}`} />
          </FigureRow>
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card><CardHeader title={t('Money available now')} description={s.position ? t(s.position.basis) : undefined} /><CardBody className="grid gap-3">
              <p className="num font-heading text-3xl font-bold">{money(s.position?.amount)}</p>
              {s.position?.confidence === 'low' && <Alert tone="info">{t('Record a balance (cash in the till plus the bank account) to make this figure reliable.')}</Alert>}
              {s.position?.lastTillCount && <p className="text-sm text-muted-foreground">{t('Last till count')}: <span className="num">{money(s.position.lastTillCount.amount)}</span> · {fmt.dateTime(s.position.lastTillCount.occurred_at)}</p>}
              <Details items={[[t('Money in (period)'), money(s.cash.cash_in)], [t('Money out (period)'), money(s.cash.cash_out)]]} />
            </CardBody></Card>
            <Card><CardHeader title={t('To pay in the next 30 days')} description={s.upcoming.overdue ? `${s.upcoming.overdue} ${t('already overdue')}` : undefined} /><CardBody>
              <p className="num mb-3 font-heading text-2xl font-bold">{money(s.upcoming.total)}</p>
              {s.upcoming.items.length ? <ul className="grid gap-1.5 text-sm">{s.upcoming.items.map((i: any) => <li key={i.type + i.id} className="flex justify-between gap-2"><span className="min-w-0 truncate">{i.label}</span><span className="num shrink-0">{money(i.amount)} · {fmt.date(i.due)}</span></li>)}</ul> : <p className="text-sm text-muted-foreground">{t('Nothing due.')}</p>}
            </CardBody></Card>
            <Card className="lg:col-span-2"><CardHeader title={t('Where the money goes')} /><CardBody>
              {s.expenses.byCategory.length ? <ul className="grid gap-2">{s.expenses.byCategory.map((c: any) => <li key={c.category} className="grid grid-cols-[minmax(0,180px)_1fr_120px] items-center gap-3 text-sm"><span className="truncate">{t(CAT[c.category] ?? c.category)}</span><span className="h-2.5 rounded-full bg-chart-1" style={{ width: `${Math.max(2, (c.total / s.expenses.byCategory[0].total) * 100)}%` }} /><span className="num text-end">{money(c.total)}</span></li>)}</ul>
                : <EmptyState compact icon={<Wallet />} title={t('No expenses in this period')} description={t('Record rent, wages, utilities and other costs to see where the money goes.')} />}
            </CardBody></Card>
          </div>
          {s.notes?.length > 0 && <div className="mt-4"><Disclosure title={`${t('Notes')} (${s.notes.length})`}><ul className="grid list-disc gap-1 ps-5 text-xs text-muted-foreground">{s.notes.map((n: string) => <li key={n}>{t(n)}</li>)}</ul></Disclosure></div>}
        </>); })()}
      </>}
      {tab === 'expenses' && <DataTable stateKey="exp" columns={eCols} data={expenses.data ?? undefined} loading={expenses.loading} error={expenses.error} exportName="expenses" searchPlaceholder="Search expenses"
        filters={[{ id: 'category', label: 'Type', options: CATS.map(([value, label]) => ({ value, label })) }, { id: 'paid', label: 'Payment', options: [{ value: 'paid', label: 'Paid' }, { value: 'due', label: 'Still to pay' }] }]}
        empty={<EmptyState icon={<Wallet />} title={t('No expenses recorded')} description={t('Record your costs as they happen, or upload receipts and invoices.')} />} />}
      {tab === 'cash' && (cash.loading && !cash.data ? <Skeleton className="h-64" /> : cash.data && <>
        <FigureRow className="mb-4"><Stat label={t('Money available')} value={money(cash.data.position.amount)} hint={t(cash.data.position.basis)} />{cash.data.position.lastTillCount && <Stat label={t('Last till count')} value={money(cash.data.position.lastTillCount.amount)} hint={fmt.dateTime(cash.data.position.lastTillCount.occurred_at)} />}</FigureRow>
        <DataTable<any> stateKey="cash" data={cash.data.entries} exportName="cash-book" empty={<EmptyState compact title={t('No money movements yet')} description={t('Sales, expenses and supplier payments appear here automatically.')} />} columns={[
          { accessorKey: 'occurred_at', header: 'When', size: 160, cell: ({ getValue }) => <span className="num">{fmt.dateTime(getValue<any>())}</span> },
          { accessorKey: 'kind', header: 'Type', size: 140, cell: ({ getValue }) => t(KIND[getValue<any>()] ?? getValue<any>()) },
          { accessorKey: 'amount', header: 'Amount', size: 130, meta: { align: 'end' }, cell: ({ row: r }) => <span className={`num font-medium ${r.original.kind === 'out' ? 'text-critical-text' : r.original.kind === 'in' ? 'text-success-text' : ''}`}>{r.original.kind === 'out' ? '−' : r.original.kind === 'in' ? '+' : ''}{money(r.original.amount)}</span> },
          { accessorKey: 'method', header: 'How', size: 120, cell: ({ getValue }) => t(Object.fromEntries(PAYMENT_METHODS)[getValue<any>()] ?? getValue<any>()) },
          { accessorKey: 'note', header: 'Note', size: 260 }, { accessorKey: 'by_name', header: 'By', size: 140 },
        ]} />
      </>)}
      {dialog === 'expense' && <ExpenseDialog onClose={(c) => { setDialog(null); if (c) reloadAll(); }} />}
      {dialog === 'cash' && <CashDialog onClose={(c) => { setDialog(null); if (c) reloadAll(); }} />}
    </div>
  );
}

function ExpenseDialog({ onClose }: { onClose: (c?: boolean) => void }) {
  const t = useT();
  const { notify } = useSession();
  const sups = useApi<any[]>('/suppliers');
  const [f, setF] = useState({ occurredAt: today(), category: 'utilities', description: '', amount: '', supplierId: '', paid: true, paymentMethod: 'cash', dueDate: '', recurring: '' });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={t('Record an expense')} description={t('A receipt or invoice can also be uploaded instead — we read it and you confirm.')}
      footer={<><Button variant="ghost" onClick={() => onClose()}>{t('Cancel')}</Button><Button variant="primary" disabled={!(Number(f.amount) > 0) || (!f.paid && !f.dueDate)} onClick={async () => {
        try { await api('/expenses', { body: { ...f, amount: Number(f.amount.replace(',', '.')), supplierId: f.supplierId || null, dueDate: f.dueDate || null, recurring: f.recurring || null, paymentMethod: f.paid ? f.paymentMethod : null, description: f.description || null } }); notify(t('Expense recorded')); onClose(true); }
        catch (e) { notify((e as Error).message, 'error'); }
      }}>{t('Save')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Type')}><Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{CATS.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}</Select></Field>
        <Field label={t('Amount')} required><Input inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} autoFocus /></Field>
        <Field label={t('Date')}><Input type="date" value={f.occurredAt} onChange={(e) => setF({ ...f, occurredAt: e.target.value })} /></Field>
        <Field label={t('Description')}><Input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <Field label={t('Paid to')} hint={t('Optional')}><Select value={f.supplierId} onChange={(e) => setF({ ...f, supplierId: e.target.value })}><option value="">—</option>{sups.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
        <Field label={t('Repeats')}><Select value={f.recurring} onChange={(e) => setF({ ...f, recurring: e.target.value })}><option value="">{t('No')}</option><option value="monthly">{t('Every month')}</option><option value="quarterly">{t('Every quarter')}</option><option value="yearly">{t('Every year')}</option></Select></Field>
        <div className="sm:col-span-2"><Switch checked={f.paid} onCheckedChange={(v) => setF({ ...f, paid: v })} label={t('Already paid')} description={t('Turn off for a bill you still have to pay.')} /></div>
        {f.paid ? <Field label={t('Paid by')}><Select value={f.paymentMethod} onChange={(e) => setF({ ...f, paymentMethod: e.target.value })}>{PAYMENT_METHODS.filter(([v]) => v !== 'credit').map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}</Select></Field>
          : <Field label={t('Due date')} required><Input type="date" value={f.dueDate} onChange={(e) => setF({ ...f, dueDate: e.target.value })} /></Field>}
      </div>
    </Dialog>
  );
}

function CashDialog({ onClose }: { onClose: (c?: boolean) => void }) {
  const t = useT();
  const { notify } = useSession();
  const [f, setF] = useState({ kind: 'count', amount: '', note: '', occurredAt: today() });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={t('Count the till or record a balance')} description={t('A till count checks the cash drawer. A balance (cash plus bank) resets the “money available” figure.')}
      footer={<><Button variant="ghost" onClick={() => onClose()}>{t('Cancel')}</Button><Button variant="primary" disabled={f.amount === ''} onClick={async () => {
        try { await api('/cash', { body: { kind: f.kind, amount: Number(f.amount.replace(',', '.')), note: f.note || null, occurredAt: f.occurredAt, method: f.kind === 'balance' ? 'transfer' : 'cash' } }); notify(t('Saved')); onClose(true); } catch (e) { notify((e as Error).message, 'error'); }
      }}>{t('Save')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('What')}><Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="count">{t('Till count (cash drawer)')}</option><option value="balance">{t('Balance: cash + bank')}</option><option value="in">{t('Other money in')}</option><option value="out">{t('Other money out')}</option></Select></Field>
        <Field label={t('Amount')} required><Input inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
        <Field label={t('Date')}><Input type="date" value={f.occurredAt} max={today()} onChange={(e) => setF({ ...f, occurredAt: e.target.value })} /></Field>
        <Field label={t('Note')}><Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
      </div>
    </Dialog>
  );
}

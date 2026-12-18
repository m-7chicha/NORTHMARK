import { useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { Plus, Upload } from 'lucide-react';
import { useT } from '../i18n';
import { DataTable, selectColumn } from '../design-system/data-table';
import { Logo, LogoMark } from '../design-system/logo';
import { Alert, Badge, Button, Card, CardBody, CardHeader, Checkbox, Details, Dialog, Disclosure, Drawer, Field, Input, Menu, Progress, Select, Skeleton, Switch, Tabs, Textarea, Tooltip } from '../design-system/primitives';
import { ApprovalGate, EmptyState, FileDropZone, FileStages, FindingCard, GrowthPath, KpiCard, OpportunityCard, PageHeader, Section, Stepper } from '../design-system/patterns';

const SWATCHES = ['brand-deep', 'brand-primary', 'brand-accent', 'background', 'surface', 'surface-secondary', 'foreground', 'muted-foreground', 'border', 'input', 'success', 'warning', 'critical', 'info', 'neutral', 'chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5'];
// Catalog-only sample content: clearly labelled examples, never shown elsewhere in the product.
const EX_FINDING = { title: 'Example: revenue up 6% vs previous period', summary: 'Example summary text explaining what changed and why it matters.', evidence_class: 'calculated', severity: 'positive', confidence: 0.92, period_start: '2026-01-01', period_end: '2026-03-31', limitations: ['Example limitation'], evidence: [{ evidence_class: 'verified_internal', label: 'Example evidence item' }] };
const EX_OPP = { id: 'x', title: 'Example: bundle two products that sell together', category: 'revenue_per_customer', status: 'new', impact_low: 120, impact_high: 340, impact_currency: 'EUR', confidence: 0.7, effort: 'low' };
const EX_APPROVAL = { status: 'pending', risk_level: 3, summary: 'Example: change the price of one product', target: 'One product record', consequences: 'Updates the stored price only.', scope: 'Internal records', changes: { product: 'Example product', new_price: 19.9 }, payload_hash: '0'.repeat(64), requires_explicit_confirmation: false, requested_by_name: 'Example person' };

export default function Catalog() {
  const t = useT();
  const [tab, setTab] = useState('a'); const [dlg, setDlg] = useState(false); const [drw, setDrw] = useState(false); const [sw, setSw] = useState(true); const [ai, setAi] = useState(true);
  const rows = useMemo(() => Array.from({ length: 12 }, (_, i) => ({ id: String(i), name: `Example row ${i + 1}`, group: i % 2 ? 'A' : 'B', value: (i + 1) * 37 })), []);
  const cols = useMemo<ColumnDef<any>[]>(() => [selectColumn(), { accessorKey: 'name', header: 'Name', size: 220 }, { accessorKey: 'group', header: 'Group', size: 100 }, { accessorKey: 'value', header: 'Value', size: 100 }], []);
  return (
    <div>
      <PageHeader title={t('Design system')} description={t('Intelligent Teal: tokens, components and patterns used across the product. All content on this page is example content.')} />
      <Section title="Brand"><div className="flex flex-wrap items-center gap-6"><Card className="bg-deep p-5"><Logo /></Card><Logo tone="onLight" /><LogoMark className="size-12" /><Badge tone="warning">Provisional mark</Badge></div></Section>
      <Section title="Colour tokens"><div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">{SWATCHES.map((s) => (
        <div key={s} className="overflow-hidden rounded-lg border border-border bg-surface"><div className="h-14" style={{ background: `var(--${s})` }} /><p className="px-3 py-2 font-mono text-xs">--{s}</p></div>
      ))}</div></Section>
      <Section title="Typography"><Card><CardBody className="grid gap-3">
        <p className="font-heading text-[2rem] font-bold tracking-[-0.02em]">Manrope — See beyond the numbers</p>
        <p className="font-heading text-lg font-semibold">Manrope semibold — section heading</p>
        <p>Inter — interface and body text for everyday reading.</p>
        <p className="num">Tabular numerals: 1,234.50 · 98,765.00 · 12.3%</p>
        <p lang="ar" dir="rtl" style={{ fontFamily: 'IBM Plex Sans Arabic' }}>IBM Plex Sans Arabic — انظر إلى ما وراء الأرقام</p>
      </CardBody></Card></Section>
      <Section title="Buttons"><div className="flex flex-wrap gap-2">
        {(['primary', 'secondary', 'ghost', 'subtle', 'growth', 'danger', 'danger-outline', 'link'] as const).map((v) => <Button key={v} variant={v}>{v}</Button>)}
        <Button variant="primary" loading>Loading</Button><Button disabled>Disabled</Button><Button variant="primary" size="sm"><Plus />Small</Button><Button variant="secondary" size="icon" aria-label="Upload"><Upload /></Button>
      </div></Section>
      <Section title="Form controls"><Card><CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Text input" hint="Helper text"><Input placeholder="Placeholder" /></Field>
        <Field label="With error" error="Explains what to fix"><Input aria-invalid /></Field>
        <Field label="Select"><Select><option>Option one</option><option>Option two</option></Select></Field>
        <Field label="Textarea"><Textarea /></Field>
        <Checkbox label="Checkbox" description="Supporting description" defaultChecked />
        <Switch checked={sw} onCheckedChange={setSw} label="Switch" description="Supporting description" />
      </CardBody></Card></Section>
      <Section title="Status and feedback"><div className="grid gap-4">
        <div className="flex flex-wrap gap-2">{(['success', 'warning', 'critical', 'info', 'neutral', 'primary', 'growth'] as const).map((tone) => <Badge key={tone} tone={tone}>{tone}</Badge>)}</div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">{(['success', 'warning', 'critical', 'info'] as const).map((tone) => <Alert key={tone} tone={tone} title={`${tone} alert`}>Explains what happened and what to do next.</Alert>)}</div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><Progress value={64} label="Example progress" /><Progress value={30} label="Example progress" tone="warning" /></div>
        <div className="grid gap-2"><Skeleton className="h-6 w-1/2" /><Skeleton className="h-6 w-1/3" /></div>
      </div></Section>
      <Section title="Navigation and overlays"><div className="grid gap-4">
        <Tabs value={tab} onValueChange={setTab} items={[{ value: 'a', label: 'First' }, { value: 'b', label: 'Second', count: 3 }, { value: 'c', label: 'Third' }]} />
        <div className="flex flex-wrap items-center gap-2"><Button onClick={() => setDlg(true)}>Open dialog</Button><Button onClick={() => setDrw(true)}>Open drawer</Button>
          <Menu label="Example menu" trigger="Menu" items={[{ label: 'First action', onSelect: () => {} }, 'separator', { label: 'Delete', onSelect: () => {}, danger: true }]} />
          <Tooltip content="Tooltip text"><Button variant="ghost">Hover for tooltip</Button></Tooltip></div>
        <Disclosure title="Disclosure (advanced settings)" description="Progressive disclosure for deeper controls">Hidden content.</Disclosure>
      </div></Section>
      <Section title="Data table"><DataTable stateKey="demo" columns={cols} data={rows} exportName="example" filters={[{ id: 'group', label: 'Group', options: [{ value: 'A', label: 'A' }, { value: 'B', label: 'B' }] }]} groupable={[{ id: 'group', label: 'Group' }]} bulkActions={(sel) => <Button size="sm">Act on {sel.length}</Button>} empty={<p>Empty</p>} pageSize={5} /></Section>
      <Section title="Signature patterns"><div className="grid gap-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3"><KpiCard label="Example KPI" value="12,480" unit="EUR" change={6.2} period="vs previous period" /><KpiCard label="Declining" value="3.1%" change={-2.4} /><KpiCard label="Estimate" value="420" kind="estimate" /></div>
        <Card><CardBody><GrowthPath stage={3} /></CardBody></Card>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2"><FindingCard f={EX_FINDING} /><OpportunityCard o={EX_OPP} to="/design" lead /></div>
        <Card><CardHeader title="Approval gate" /><CardBody><ApprovalGate a={EX_APPROVAL} canDecide={false} /></CardBody></Card>
        <Card><CardBody className="grid gap-4"><FileStages statusValue="classifying" /><FileStages statusValue="imported" /><FileStages statusValue="failed" /></CardBody></Card>
        <FileDropZone onFiles={() => {}} aiUse={ai} onAiUse={setAi} />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2"><EmptyState title="Empty state title" description="What this section does, why it helps, and how to start." steps={['First step', 'Second step']} action={<Button variant="primary">Primary action</Button>} /><Card><CardBody><Stepper steps={['Step one', 'Step two', 'Step three']} current={1} /></CardBody></Card></div>
        <Card><CardBody><Details items={[['Label', 'Value'], ['Another label', 'Another value']]} /></CardBody></Card>
      </div></Section>
      <Dialog open={dlg} onOpenChange={setDlg} title="Dialog title" description="Dialog description" footer={<><Button variant="ghost" onClick={() => setDlg(false)}>Cancel</Button><Button variant="primary" onClick={() => setDlg(false)}>Confirm</Button></>}>Dialog content.</Dialog>
      <Drawer open={drw} onOpenChange={setDrw} title="Drawer title" description="Opens from the inline end; flips in Arabic.">Drawer content.</Drawer>
    </div>
  );
}

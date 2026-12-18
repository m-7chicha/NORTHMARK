import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, FileBarChart, Printer, SlidersHorizontal } from 'lucide-react';
import { api } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { cn } from '../design-system/cn';
import { Button, Card, Skeleton } from '../design-system/primitives';
import { EmptyState, PageHeader, StatusBadge } from '../design-system/patterns';
import { DEFS, HEADLINE, riskItems, type Ctx, type Doc, type Figure, type Item, type Tone } from '../app/report-defs';
import { ReportDialog, useReportSections } from '../app/reports';
import { FigureRow, Stat, useMoney } from './ops/kit';

const EDGE: Record<Tone, string> = { critical: 'border-s-critical', warning: 'border-s-warning', success: 'border-s-success', info: 'border-s-info', neutral: 'border-s-border-strong' };
const DOT: Record<Tone, string> = { critical: 'bg-critical', warning: 'bg-warning', success: 'bg-success', info: 'bg-info', neutral: 'bg-border-strong' };
const ORDER: Tone[] = ['critical', 'warning', 'success', 'info', 'neutral'];
const AUDIT = ['/risks', '/approvals', '/data/insights', '/integrations/connections'];
const byTone = (a: Item, b: Item) => ORDER.indexOf(a.tone) - ORDER.indexOf(b.tone);
const uniq = (xs: Item[]) => xs.filter((x, i) => xs.findIndex((y) => y.title === x.title) === i);
const merge = (docs: Doc[]): Doc => ({ figures: docs.flatMap((d) => d.figures), decisions: uniq(docs.flatMap((d) => d.decisions)).sort(byTone), highlights: uniq(docs.flatMap((d) => d.highlights)), watch: uniq(docs.flatMap((d) => d.watch)) });

/** Owner report: one section (or one of its tabs) in detail, or the whole business with key points only. Print-ready. */
export default function Reports() {
  const t = useT();
  const [sp] = useSearchParams();
  const { me, ws, fmt } = useSession();
  const money = useMoney();
  const sections = useReportSections();
  const [change, setChange] = useState(false);
  const scope = sp.get('scope') ?? 'whole', sub = sp.get('sub') ?? '', period = sp.get('period') ?? '30';
  const profile = ws.workspace?.profile ?? 'sme';
  const whole = scope === 'whole';
  const allowed = whole || sections.some((s) => s.key === scope);
  const def = DEFS[scope];
  const parts = whole ? [] : def ? Object.entries(def.parts).filter(([k]) => !sub || k === sub) : [];
  const needs = useMemo(() => [...new Set([
    ...AUDIT,
    ...(whole ? [HEADLINE[profile]?.needs, ...sections.flatMap((s) => Object.values(DEFS[s.key].parts).flatMap((p) => p.needs))] : parts.flatMap(([, p]) => p.needs)),
  ].filter(Boolean) as string[])], [whole, profile, scope, sub, sections.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const [data, setData] = useState<Record<string, any> | null>(null);
  const [at, setAt] = useState(new Date());
  useEffect(() => {
    if (!allowed) return;
    let live = true; setData(null);
    Promise.allSettled(needs.map((p) => api(p))).then((rs) => { if (!live) return; setData(Object.fromEntries(needs.map((p, i) => [p, rs[i].status === 'fulfilled' ? (rs[i] as PromiseFulfilledResult<any>).value : null]))); setAt(new Date()); });
    return () => { live = false; };
  }, [needs.join('|'), allowed]); // eslint-disable-line react-hooks/exhaustive-deps

  const c: Ctx = { money, num: (v) => fmt.num(v as number), date: (v) => (v ? fmt.date(v as string) : '—') };
  const company = me.tenants.find((x) => x.id === me.activeTenantId)?.name ?? '';
  const sectionLabel = !allowed ? t('Report') : whole ? t('Whole business') : `${t(sections.find((s) => s.key === scope)?.label ?? scope)}${sub && def?.parts[sub] ? ` · ${t(def.parts[sub].label)}` : ''}`;

  let doc: Doc | null = null; let areas: { key: string; label: string; tone: Tone; figure?: Figure; open: number }[] = [];
  if (data && allowed) {
    const rk = data['/risks'] ?? [];
    if (whole) {
      const per = sections.map((s) => ({ s, d: merge(Object.values(DEFS[s.key].parts).map((p) => p.build(data, c))) }));
      const risk = riskItems(rk, null);
      const pending = (data['/approvals'] ?? []).filter((a: any) => a.status === 'pending').map((a: any) => ({ tone: a.risk_level >= 4 ? 'critical' : 'warning', title: a.summary, detail: t('Waiting for your approval'), to: '/execution' }) as Item);
      doc = {
        figures: HEADLINE[profile]?.build(data[HEADLINE[profile].needs] ?? {}, c) ?? [],
        decisions: uniq([...risk.decisions, ...pending,
          // a module already represented by a risk decision does not repeat the same issue from its own builder
          ...per.filter((x) => !risk.decisions.some((r) => r.module && DEFS[x.s.key].risk.includes(r.module))).flatMap((x) => x.d.decisions.filter((i) => i.tone === 'critical'))]).sort(byTone).slice(0, 8),
        highlights: uniq(per.flatMap((x) => x.d.highlights.slice(0, 1))).slice(0, 5),
        watch: uniq(risk.watch).slice(0, 6),
      };
      areas = per.filter((x) => !['approvals', 'risk', 'data', 'integrations'].includes(x.s.key)).map((x) => ({
        key: x.s.key, label: x.s.label, figure: x.d.figures[0], open: x.d.decisions.length,
        tone: x.d.decisions.some((i) => i.tone === 'critical') ? 'critical' : x.d.decisions.length || x.d.watch.length ? 'warning' : 'success',
      }));
    } else if (def) {
      doc = merge(parts.map(([, p]) => p.build(data, c)));
      if (!sub) {
        const r = riskItems(rk, def.risk);
        // the same subject named by a risk and by the module (e.g. "Lait … may run out" / "Reorder Lait …") appears once
        const covered = (i: Item) => r.decisions.some((x) => x.title.includes(i.title.replace(/^(Reorder|Pay|Confirm order|Chase|Close|Renew) /, '')));
        doc.decisions = uniq([...r.decisions, ...doc.decisions.filter((i) => !covered(i))]).sort(byTone); doc.watch = uniq([...doc.watch, ...r.watch]);
      }
    }
  }

  return (
    <div>
      <PageHeader title={allowed ? `${sectionLabel} — ${t('report')}` : sectionLabel}
        meta={<><span>{company}</span><span className="num">{t('Last')} {period} {t('days')}</span><span className="num">{t('Prepared')} {fmt.dateTime(at.toISOString())}</span><span>{t('For')} {me.user.full_name}</span></>}
        actions={<span className="flex gap-2 print:hidden"><Button variant="secondary" onClick={() => setChange(true)}><SlidersHorizontal />{t('Change')}</Button><Button variant="primary" onClick={() => window.print()} disabled={!doc}><Printer />{t('Print or save as PDF')}</Button></span>} />
      {change && <ReportDialog open onOpenChange={setChange} />}
      {!allowed ? <EmptyState icon={<FileBarChart />} title={t('This report is not available in this workspace')} description={t('Choose a section this business uses.')} action={<Button variant="primary" onClick={() => setChange(true)}>{t('Choose a report')}</Button>} />
        : !doc ? <div className="grid gap-4"><Skeleton className="h-24" /><Skeleton className="h-48" /><Skeleton className="h-40" /></div> : (
        <div className="grid max-w-5xl gap-6">
          <ReportBlock title={t('Decisions for you')} count={doc.decisions.length} tone={doc.decisions.some((d) => d.tone === 'critical') ? 'critical' : 'warning'}>
            {doc.decisions.length ? <ol className="grid gap-2">{doc.decisions.map((d, i) => <Row key={i} n={i + 1} item={d} />)}</ol>
              : <p className="text-sm text-success-text">{t('No decision needed for this period.')}</p>}
          </ReportBlock>
          {doc.figures.length > 0 && <ReportBlock title={t('Key figures')}>
            <FigureRow>{doc.figures.map((f, i) => <Stat key={i} label={t(f.label)} value={f.value} hint={f.hint} tone={f.tone} />)}</FigureRow>
          </ReportBlock>}
          {whole && areas.length > 0 && <ReportBlock title={t('By area')}>
            <Card className="overflow-x-auto"><table className="w-full min-w-[520px] text-sm"><tbody>{areas.map((a) => (
              <tr key={a.key} className="border-b border-border last:border-0">
                <td className="px-4 py-2.5"><span className="flex items-center gap-2 font-semibold text-heading"><span className={cn('size-2 rounded-full', DOT[a.tone])} aria-hidden />{t(a.label)}</span></td>
                <td className="px-4 text-muted-foreground">{a.figure ? t(a.figure.label) : ''}</td>
                <td className={cn('num px-4 text-end font-semibold', a.figure?.tone === 'critical' && 'text-critical-text', a.figure?.tone === 'warning' && 'text-warning-text')}>{a.figure?.value ?? '—'}</td>
                <td className="num px-4 text-end text-muted-foreground">{a.open ? `${a.open} ${t('to decide')}` : '—'}</td>
                <td className="w-24 px-4 text-end print:hidden"><Link to={`/reports?scope=${a.key}&period=${period}`} className="inline-flex items-center gap-1 text-[0.8125rem] font-medium no-underline">{t('Detail')}<ArrowRight className="size-3.5 rtl:-scale-x-100" /></Link></td>
              </tr>))}</tbody></table></Card>
          </ReportBlock>}
          {(doc.highlights.length > 0 || doc.watch.length > 0) && <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <ReportBlock title={t('Going well')} tone="success">{doc.highlights.length ? <ul className="grid gap-2">{doc.highlights.map((h, i) => <Row key={i} item={h} />)}</ul> : <p className="text-sm text-muted-foreground">—</p>}</ReportBlock>
            <ReportBlock title={t('Watch')} tone="warning">{doc.watch.length ? <ul className="grid gap-2">{doc.watch.map((h, i) => <Row key={i} item={h} />)}</ul> : <p className="text-sm text-muted-foreground">—</p>}</ReportBlock>
          </div>}
          <Audit data={data!} />
          <p className="text-xs text-muted-foreground">{t('From your records in Northmark. Estimates are labelled. Amounts in')} {ws.currency}.</p>
        </div>)}
    </div>
  );
}

function ReportBlock({ title, count, tone, children }: { title: string; count?: number; tone?: Tone; children: React.ReactNode }) {
  return (
    <section className="break-inside-avoid">
      <h2 className="mb-3 flex items-center gap-2 text-base font-semibold">{tone && <span className={cn('h-4 w-1 rounded-full', DOT[tone])} aria-hidden />}{title}
        {count !== undefined && count > 0 && <span className={cn('num rounded-full px-1.5 text-xs font-bold leading-5 text-white dark:text-navy', DOT[tone ?? 'neutral'])}>{count}</span>}</h2>
      {children}
    </section>
  );
}

function Row({ item, n }: { item: Item; n?: number }) {
  const body = (
    <>
      {n !== undefined && <span className="num w-5 shrink-0 pt-px text-xs font-bold text-muted-foreground">{n}.</span>}
      <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-heading">{item.title}</span>{item.detail && <span className="block text-[0.8125rem] text-muted-foreground">{item.detail}</span>}</span>
      {item.to && <ArrowRight className="mt-1 size-4 shrink-0 text-muted-foreground print:hidden rtl:-scale-x-100" aria-hidden />}
    </>
  );
  const cls = cn('flex gap-2 rounded-md border border-border border-s-[3px] bg-surface px-3 py-2.5 no-underline', EDGE[item.tone]);
  return <li>{item.to ? <Link to={item.to} className={cn(cls, 'hover:bg-surface-secondary/60')}>{body}</Link> : <div className={cls}>{body}</div>}</li>;
}

/** Audit trail: decisions already recorded, and how complete and fresh the data behind the report is. */
function Audit({ data }: { data: Record<string, any> }) {
  const t = useT();
  const { fmt } = useSession();
  const decided = (data['/approvals'] ?? []).filter((a: any) => a.status !== 'pending');
  const conns = (data['/integrations/connections'] ?? []).filter((x: any) => x.status !== 'revoked');
  const cov = data['/data/insights']?.coverage ?? [];
  return (
    <section className="break-inside-avoid">
      <h2 className="mb-3 text-base font-semibold">{t('Audit trail')}</h2>
      <Card className="grid grid-cols-1 divide-y divide-border lg:grid-cols-3 lg:divide-x lg:divide-y-0 rtl:lg:divide-x-reverse">
        <div className="p-4"><p className="mb-2 text-xs font-semibold uppercase tracking-[0.04em] text-muted-foreground">{t('Decisions recorded')}</p>
          {decided.length ? <ul className="grid gap-2 text-sm">{decided.map((a: any) => <li key={a.id}><span className="flex flex-wrap items-center gap-1.5"><StatusBadge kind="approval" value={a.status} /></span><span className="mt-0.5 block">{a.summary}</span><span className="num block text-xs text-muted-foreground">{a.decided_by_name ?? '—'} · {fmt.dateTime(a.decided_at)}</span></li>)}</ul> : <p className="text-sm text-muted-foreground">—</p>}</div>
        <div className="p-4"><p className="mb-2 text-xs font-semibold uppercase tracking-[0.04em] text-muted-foreground">{t('Data coverage')}</p>
          <ul className="grid gap-1.5 text-sm">{cov.map((x: any) => <li key={x.key} className="flex justify-between gap-2"><span>{t(x.label)}</span><span className={cn('num font-semibold', x.pct < 60 ? 'text-warning-text' : 'text-heading')}>{x.pct}%</span></li>)}</ul></div>
        <div className="p-4"><p className="mb-2 text-xs font-semibold uppercase tracking-[0.04em] text-muted-foreground">{t('Data sources')}</p>
          <ul className="grid gap-1.5 text-sm">{conns.map((x: any) => <li key={x.id} className="grid"><span className="flex items-center gap-1.5"><span className={cn('size-2 rounded-full', x.status === 'connected' ? 'bg-success' : 'bg-warning')} aria-hidden />{x.external_account}</span><span className="num text-xs text-muted-foreground">{t('Last update')} {fmt.dateTime(x.last_success_at)}</span></li>)}</ul></div>
      </Card>
    </section>
  );
}

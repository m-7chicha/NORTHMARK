/**
 * Product patterns: the platform's signature experiences (Business Pulse, Intelligence Finding,
 * Growth Opportunity, Growth Path, Approval Gate, Universal Intake) and page-level structure.
 */
import { useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, Check, FileUp, Minus, ShieldCheck, Upload } from 'lucide-react';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { cn } from './cn';
import { Badge, Button, Card, Details, Disclosure, useExplain, useInCard, type Tone } from './primitives';
import { FILE_STAGES, fileStageIndex, GROWTH_STAGES, status } from './status';

// ───────────────────────── Signals ─────────────────────────
/** One colour = one meaning across the product: red risk, orange attention, green upside/healthy, sky information. */
export const SIGNAL_BG = { critical: 'bg-critical', warning: 'bg-warning', success: 'bg-success', info: 'bg-info' } as const;
export const SIGNAL_CHIP = { critical: 'bg-critical text-white dark:text-navy', warning: 'bg-warning text-white dark:text-navy', success: 'bg-success text-white dark:text-navy', info: 'bg-info-tint text-info-text' } as const;
export type Signal = keyof typeof SIGNAL_BG;

/**
 * Attention strip: the page's state in coloured counts, read before any text. Each tile links to where
 * the items are. Tiles with zero items go grey so the eye skips them.
 */
export function SignalStrip({ items, className }: { items: { tone: Signal; label: ReactNode; count: number; value?: ReactNode; to?: string; icon?: ReactNode; active?: boolean }[]; className?: string }) {
  return (
    <div className={cn('grid grid-cols-2 gap-3 md:grid-cols-4', className)}>
      {items.map((it, i) => {
        const on = it.count > 0;
        const body = (
          <>
            <span className={cn('h-8 w-1 shrink-0 rounded-full', on ? SIGNAL_BG[it.tone] : 'bg-border')} aria-hidden />
            <span className="min-w-0">
              <span className={cn('num block font-heading text-xl font-bold leading-none', on ? (it.tone === 'critical' ? 'text-critical-text' : it.tone === 'warning' ? 'text-warning-text' : it.tone === 'success' ? 'text-success-text' : 'text-info-text') : 'text-muted-foreground')}>{it.value ?? it.count}</span>
              <span className="mt-1 block truncate text-xs font-medium text-muted-foreground">{it.label}</span>
            </span>
            {it.icon && <span className={cn('ms-auto [&_svg]:size-4', on ? 'text-heading' : 'text-border-strong')}>{it.icon}</span>}
          </>
        );
        const cls = 'flex min-h-16 items-center gap-3 rounded-lg border border-border bg-surface px-3.5 py-3 no-underline';
        return it.to ? <Link key={i} to={it.to} aria-current={it.active || undefined} className={cn(cls, 'transition-colors hover:border-border-strong hover:bg-surface-secondary/50', it.active && 'border-heading ring-1 ring-heading')}>{body}</Link> : <div key={i} className={cls}>{body}</div>;
      })}
    </div>
  );
}

// ───────────────────────── Page structure ─────────────────────────
/** Title, one line of facts, actions on the right. Explanations (description) appear only in the advanced view. */
export function PageHeader({ title, description, back, actions, meta, className }: { title: ReactNode; description?: ReactNode; back?: { to: string; label: string }; actions?: ReactNode; meta?: ReactNode; className?: string }) {
  const t = useT();
  const explain = useExplain();
  return (
    <header className={cn('mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3', className)}>
      <div className="min-w-0 max-w-3xl">
        {back && <Link to={back.to} className="mb-2 inline-flex min-h-9 items-center gap-1.5 text-[0.8125rem] font-medium text-muted-foreground no-underline hover:text-heading"><ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden />{t(back.label)}</Link>}
        <h1 className="text-2xl font-bold leading-tight">{title}</h1>
        {description && explain && <p className="mt-1.5 max-w-[68ch] text-sm text-muted-foreground">{description}</p>}
        {meta && <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">{meta}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

/** A titled band of the page. `tone` puts a signal mark before the title so the eye finds risk/attention/upside sections first. */
export function Section({ title, description, actions, children, className, tone, count }: { title?: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; tone?: 'critical' | 'warning' | 'success' | 'info'; count?: number }) {
  const explain = useExplain();
  return (
    <section className={cn('mt-8 first:mt-0', className)}>
      {(title || actions) && (
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>{title && <h2 className="flex items-center gap-2 text-base font-semibold">{tone && <span className={cn('h-4 w-1 rounded-full', SIGNAL_BG[tone])} aria-hidden />}{title}{count !== undefined && count > 0 && <span className={cn('num rounded-full px-1.5 text-xs font-bold leading-5', tone ? SIGNAL_CHIP[tone] : 'bg-surface-secondary text-muted-foreground')}>{count}</span>}</h2>}{description && explain && <p className="mt-1 max-w-[70ch] text-[0.8125rem] text-muted-foreground">{description}</p>}</div>
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/** Empty states teach: what this does, why it helps, how to start, what you get afterwards. */
/** Empty state: what is missing and the one action that fixes it. Long explanations show only in the advanced view. */
export function EmptyState({ icon, title, description, steps, action, secondary, compact }: { icon?: ReactNode; title: ReactNode; description: ReactNode; steps?: ReactNode[]; action?: ReactNode; secondary?: ReactNode; compact?: boolean }) {
  const explain = useExplain();
  return (
    <div className={cn('rounded-lg border border-dashed border-border-strong bg-surface', compact ? 'px-5 py-5' : 'px-6 py-8 sm:px-8')}>
      <div className="max-w-xl">
        {icon && <span className="mb-3 grid size-9 place-items-center rounded-md bg-surface-secondary text-heading [&_svg]:size-5">{icon}</span>}
        <h3 className="text-[0.9375rem] font-semibold">{title}</h3>
        {description && (explain || typeof description !== 'string' || description.length <= 90) && <p className="mt-1 text-[0.8125rem] text-muted-foreground">{description}</p>}
        {steps && steps.length > 0 && <ol className="mt-3 grid gap-1.5">{steps.map((s, i) => (
          <li key={i} className="flex gap-3 text-sm"><span className="num grid size-6 shrink-0 place-items-center rounded-full bg-surface-secondary text-xs font-semibold text-muted-foreground">{i + 1}</span><span className="pt-0.5">{s}</span></li>
        ))}</ol>}
        {(action || secondary) && <div className="mt-4 flex flex-wrap gap-2">{action}{secondary}</div>}
      </div>
    </div>
  );
}

/** Brand graphic: structured grid with a directional path of connected nodes (used sparingly). */
export function NodeGrid({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 224 160" className={className} aria-hidden fill="none">
      {[0, 1, 2, 3, 4, 5].map((i) => <path key={'v' + i} d={`M${20 + i * 38} 10v140`} stroke="currentColor" strokeWidth="1" />)}
      {[0, 1, 2, 3].map((i) => <path key={'h' + i} d={`M10 ${24 + i * 38}h204`} stroke="currentColor" strokeWidth="1" />)}
      <path d="M20 138 58 100l38 24 38-62 38 14 38-52" stroke="var(--primary)" strokeOpacity=".35" strokeWidth="1.5" />
      {[[20, 138], [58, 100], [96, 124], [134, 62], [172, 76]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="3.5" fill="var(--surface)" stroke="var(--primary)" strokeOpacity=".5" />)}
      <circle cx="210" cy="24" r="4.5" fill="var(--brand-sky)" />
    </svg>
  );
}

// ───────────────────────── Business Pulse ─────────────────────────
export function KpiCard({ label, value, change, direction = 'up', period, source, kind = 'actual', unit, tone }: { label: ReactNode; value: ReactNode; change?: number | null; direction?: 'up' | 'down'; period?: ReactNode; source?: ReactNode; kind?: 'actual' | 'estimate'; unit?: string; tone?: 'critical' | 'warning' }) {
  const t = useT();
  const good = change === null || change === undefined ? null : change === 0 ? null : (change > 0) === (direction === 'up');
  const Icon = !change ? Minus : change > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <div className={cn('flex min-w-0 flex-col', useInCard() ? 'py-1' : cn('rounded-lg border border-border bg-surface p-4', (good === false || tone === 'critical') && 'border-s-[3px] border-s-critical', tone === 'warning' && 'border-s-[3px] border-s-warning'))}>
      <div className="flex items-start justify-between gap-2"><p className="text-[0.8125rem] font-medium text-muted-foreground">{label}</p>{kind === 'estimate' && <Badge tone="warning">{t('Estimate')}</Badge>}</div>
      <p className={cn('num mt-2 font-heading text-[1.625rem] font-bold leading-none', tone === 'critical' ? 'text-critical-text' : tone === 'warning' ? 'text-warning-text' : 'text-heading')}>{value}{unit && <span className="ms-1 text-sm font-semibold text-muted-foreground">{unit}</span>}</p>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        {change === null || change === undefined
          ? <span className="text-muted-foreground">—</span>
          : <span className={cn('num inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold', good === null ? 'bg-neutral-tint text-neutral-text' : good ? 'bg-success-tint text-success-text' : 'bg-critical-tint text-critical-text')}>
              <Icon className="size-3.5 rtl:-scale-x-100" aria-hidden />{change > 0 ? '+' : ''}{change}%<span className="sr-only"> {good ? t('better') : t('worse')}</span>
            </span>}
        {period && <span className="text-muted-foreground">{period}</span>}
      </div>
      {source && <p className="mt-auto pt-2.5 text-xs text-muted-foreground">{source}</p>}
    </div>
  );
}

// ───────────────────────── Growth Path ─────────────────────────
/** Discover → Understand → Plan → Approve → Execute → Measure, with the current stage always visible. */
export function GrowthPath({ stage, compact, className }: { stage: number; compact?: boolean; className?: string }) {
  const t = useT();
  return (
    <ol className={cn('flex w-full items-center', className)} aria-label={t('Growth path')}>
      {GROWTH_STAGES.map((s, i) => {
        const state = i < stage ? 'done' : i === stage ? 'current' : 'todo';
        return (
          <li key={s} className="flex min-w-0 flex-1 items-center last:flex-none" aria-current={state === 'current' ? 'step' : undefined}>
            <div className="flex min-w-0 items-center gap-2">
              <span className={cn('grid size-6 shrink-0 place-items-center rounded-full border text-[0.6875rem] font-bold',
                state === 'done' && 'border-primary bg-primary text-primary-foreground',
                state === 'current' && 'border-teal bg-surface text-teal ring-4 ring-teal/20',
                state === 'todo' && 'border-border bg-surface text-muted-foreground')}>
                {state === 'done' ? <Check className="size-3.5" aria-hidden /> : i + 1}
              </span>
              <span className={cn('truncate text-xs font-medium', state === 'todo' ? 'text-muted-foreground' : 'text-foreground', compact && state !== 'current' && 'hidden sm:inline')}>{t(s)}</span>
            </div>
            {i < GROWTH_STAGES.length - 1 && <span className={cn('mx-2 h-px min-w-3 flex-1', i < stage ? 'bg-primary' : 'bg-border')} aria-hidden />}
          </li>
        );
      })}
    </ol>
  );
}

// ───────────────────────── Evidence & findings ─────────────────────────
export function EvidenceList({ items, advanced }: { items: any[] | null | undefined; advanced?: boolean }) {
  const t = useT();
  if (!items?.length) return <p className="text-sm text-muted-foreground">{t('No evidence recorded.')}</p>;
  return (
    <ul className="grid gap-3">
      {items.map((e, i) => {
        const s = status('evidence', e.evidence_class);
        return (
          <li key={i} className="grid gap-1 rounded-md border border-border bg-surface px-3.5 py-3">
            <div className="flex flex-wrap items-center gap-2"><Badge tone={s.tone} icon={false}>{t(s.label)}</Badge>
              {e.url ? <a href={e.url} target="_blank" rel="noopener noreferrer nofollow" className="text-sm font-medium">{e.label}</a> : <span className="text-sm font-medium">{e.label}</span>}
            </div>
            {(e.period_start || e.accessed_at) && <p className="num text-xs text-muted-foreground">{e.period_start && `${e.period_start} → ${e.period_end}`}{e.accessed_at && ` · ${t('accessed')} ${new Date(e.accessed_at).toLocaleDateString()}`}</p>}
            {e.excerpt && <p className="text-[0.8125rem] text-muted-foreground">{e.excerpt}</p>}
            {advanced && e.calculation && <pre className="mt-1 max-h-48 overflow-auto rounded bg-surface-secondary p-2 text-xs">{JSON.stringify(e.calculation, null, 1)}</pre>}
          </li>
        );
      })}
    </ul>
  );
}

/** An AI finding: what, why it matters, evidence, period, confidence, limitations, next step. Facts vs estimates are labelled. */
export function FindingCard({ f, action, advanced }: { f: any; action?: ReactNode; advanced?: boolean }) {
  const t = useT();
  const s = status('evidence', f.evidence_class);
  const tone: Tone = f.severity === 'critical' ? 'critical' : f.severity === 'warning' ? 'warning' : f.severity === 'positive' ? 'success' : 'neutral';
  return (
    <Card as="article" tone={tone === 'neutral' ? undefined : tone} className="overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-4">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap gap-1.5"><Badge tone={s.tone} icon={false}>{t(s.label)}</Badge>{tone !== 'neutral' && <Badge tone={tone}>{t(tone === 'success' ? 'Improving' : tone === 'warning' ? 'Needs attention' : 'Urgent')}</Badge>}</div>
          <h3 className="text-[0.9375rem] font-semibold leading-snug">{f.title}</h3>
        </div>
        {action}
      </div>
      <div className="grid gap-3 px-5 pb-4 pt-2">
        <p className="whitespace-pre-line text-sm text-foreground/90">{f.summary}</p>
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
          {f.period_start && <span className="num">{t('Period')}: {f.period_start} → {f.period_end}</span>}
          {f.confidence !== null && f.confidence !== undefined && <span className="num">{t('Confidence')}: {Math.round(f.confidence * 100)}%</span>}
        </div>
        {(f.evidence?.length > 0 || f.limitations?.length > 0) && <Disclosure title={`${t('Evidence')} (${f.evidence?.length ?? 0})`}>
          {f.limitations?.length > 0 && <p className="mb-3 text-xs text-muted-foreground"><span className="font-medium text-foreground/80">{t('Limitations')}:</span> {f.limitations.join(' · ')}</p>}
          <EvidenceList items={f.evidence} advanced={advanced} /></Disclosure>}
      </div>
    </Card>
  );
}

// ───────────────────────── Growth Opportunity ─────────────────────────
export function ImpactRange({ low, high, currency }: { low: number | null; high: number | null; currency?: string | null }) {
  const t = useT();
  const { fmt } = useSession();
  if (high === null || high === undefined) return <span className="text-sm text-muted-foreground">{t('Not estimated — not enough data')}</span>;
  // The range and its currency stay one unit in right-to-left text ("6,000–10,000 د.ج", never "-6,000 / 10,000").
  const cur = fmt.money(0, currency).replace(/[\u2068\u2069]/g, '').replace(/^0\s*/, '');
  return <bdi className="num font-heading text-lg font-bold">{fmt.num(low)}–{fmt.num(high)} <span className="text-sm font-semibold text-muted-foreground">{cur}</span></bdi>;
}

export function OpportunityCard({ o, to, lead }: { o: any; to: string; lead?: boolean }) {
  const t = useT();
  const s = status('opportunity', o.status);
  return (
    <Link to={to} className={cn('group block rounded-lg border border-border border-s-[3px] border-s-success bg-surface no-underline transition-[border-color,box-shadow] duration-200 hover:shadow-md focus-visible:outline-2 focus-visible:outline-ring',
      lead && 'border-success/40')}>
      <div className="grid gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          {o.status === 'new' ? <Badge tone="growth" icon={false}>{t('New opportunity')}</Badge> : <Badge tone={s.tone} icon={false}>{t(s.label)}</Badge>}
          <span className="text-xs text-muted-foreground">{t(String(o.category ?? '').replace(/_/g, ' '))}</span>
        </div>
        <h3 className={cn('font-semibold leading-snug text-foreground', lead ? 'text-lg' : 'text-[0.9375rem]')}>{o.title}</h3>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <div><p className="text-xs text-muted-foreground">{t('Potential impact')}</p><ImpactRange low={o.impact_low} high={o.impact_high} currency={o.impact_currency} /></div>
          <div><p className="text-xs text-muted-foreground">{t('Confidence')}</p><p className="num text-sm font-semibold">{Math.round(o.confidence * 100)}%</p></div>
          <div><p className="text-xs text-muted-foreground">{t('Effort')}</p><p className="text-sm font-semibold">{t(o.effort === 'low' ? 'Low effort' : o.effort === 'medium' ? 'Medium effort' : 'High effort')}</p></div>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[0.8125rem] font-semibold text-primary-text">{t('Open')}<ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" aria-hidden /></span>
      </div>
    </Link>
  );
}

// ───────────────────────── Approval Gate ─────────────────────────
/** Never a generic "Are you sure?": the gate shows what happens, what it affects, consequences, scope, and binds to the reviewed content. */
export function ApprovalGate({ a, onDecide, canDecide, advanced }: { a: any; onDecide?: (d: { decision: 'approve' | 'reject'; note?: string; confirm?: boolean }) => Promise<void>; canDecide: boolean; advanced?: boolean }) {
  const t = useT();
  const [note, setNote] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null);
  const s = status('approval', a.status);
  const decide = async (decision: 'approve' | 'reject') => { setBusy(decision); try { await onDecide?.({ decision, note: note || undefined, confirm }); } finally { setBusy(null); } };
  const risk = ['', '', t('Prepares a draft'), t('Changes your internal records'), t('Acts outside the platform')][a.risk_level] ?? '';
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-2"><Badge tone={s.tone}>{t(s.label)}</Badge>{risk && <Badge tone={a.risk_level >= 4 ? 'critical' : a.risk_level === 3 ? 'warning' : 'info'}>{risk}</Badge>}</div>
      <Details items={[
        [t('What will happen'), <span className="font-medium">{a.summary}</span>],
        [t('What it affects'), a.target],
        [t('Expected consequences'), a.consequences],
        [t('Scope'), a.scope],
        [t('Requested by'), a.requested_by_name ?? (a.requested_by_ai_job_id ? t('AI assistant') : '—')],
      ]} />
      <Disclosure title={t('Exact changes')} description={t('The precise content you are approving.')} defaultOpen={advanced}>
        <ChangeList value={a.changes} />
        {advanced && <p className="mt-3 break-all font-mono text-xs text-muted-foreground">{t('Content fingerprint')}: {a.payload_hash}</p>}
      </Disclosure>
      {a.status === 'pending' && canDecide && (
        <div className="grid gap-4 rounded-lg border border-border bg-surface-secondary p-4">
          <label className="grid gap-1.5 text-sm font-medium">{t('Note (optional)')}<textarea value={note} onChange={(e) => setNote(e.target.value)} className="min-h-20 rounded-md border border-input bg-surface px-3 py-2 text-sm font-normal" /></label>
          {a.requires_explicit_confirmation && (
            <label className="flex min-h-11 items-start gap-3 rounded-md border border-warning/40 bg-warning-tint px-3 py-3 text-sm">
              <input type="checkbox" className="mt-0.5 size-4.5 accent-[var(--primary)]" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} />
              <span>{t('I confirm this financial, legal, HR or irreversible action.')}</span>
            </label>
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" loading={busy === 'approve'} disabled={!!busy || (a.requires_explicit_confirmation && !confirm)} onClick={() => decide('approve')}><ShieldCheck />{t('Approve')}</Button>
            <Button variant="danger-outline" loading={busy === 'reject'} disabled={!!busy} onClick={() => decide('reject')}>{t('Reject')}</Button>
          </div>
        </div>
      )}
      {a.decided_at && <p className="text-sm text-muted-foreground">{t('Decided by')} {a.decided_by_name ?? '—'} · {new Date(a.decided_at).toLocaleString()}{a.decision_note && ` · “${a.decision_note}”`}</p>}
    </div>
  );
}

/** Renders a change payload as readable lines instead of raw JSON. */
export function ChangeList({ value }: { value: unknown }) {
  if (value === null || value === undefined) return <p className="text-sm text-muted-foreground">—</p>;
  if (typeof value !== 'object') return <p className="text-sm">{String(value)}</p>;
  if (Array.isArray(value)) return <ul className="grid gap-2">{value.map((v, i) => <li key={i} className="rounded-md border border-border bg-surface px-3 py-2"><ChangeList value={v} /></li>)}</ul>;
  return (
    <dl className="grid grid-cols-1 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-[auto_1fr]">
      {Object.entries(value as Record<string, unknown>).map(([k, v]) => (
        <div key={k} className="contents"><dt className="text-muted-foreground">{k.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2')}</dt><dd className="min-w-0">{v !== null && typeof v === 'object' ? <ChangeList value={v} /> : String(v ?? '—')}</dd></div>
      ))}
    </dl>
  );
}

// ───────────────────────── Steps ─────────────────────────
export function Stepper({ steps, current, onStep }: { steps: string[]; current: number; onStep?: (i: number) => void }) {
  const t = useT();
  return (
    <ol className="grid gap-1" aria-label={t('Progress')}>
      {steps.map((s, i) => {
        const state = i < current ? 'done' : i === current ? 'current' : 'todo';
        const inner = (
          <>
            <span className={cn('grid size-7 shrink-0 place-items-center rounded-full border text-xs font-bold',
              state === 'done' && 'border-primary bg-primary text-primary-foreground', state === 'current' && 'border-primary bg-primary-soft text-primary-text', state === 'todo' && 'border-border text-muted-foreground')}>
              {state === 'done' ? <Check className="size-4" aria-hidden /> : i + 1}
            </span>
            <span className={cn('text-sm', state === 'current' ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{t(s)}</span>
          </>
        );
        return (
          <li key={s} aria-current={state === 'current' ? 'step' : undefined}>
            {onStep && i < current ? <button type="button" onClick={() => onStep(i)} className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-md px-2 text-start hover:bg-surface-secondary">{inner}</button>
              : <div className="flex min-h-11 items-center gap-3 px-2">{inner}</div>}
          </li>
        );
      })}
    </ol>
  );
}

/** Real processing stages for an uploaded file (from the pipeline status, never simulated). */
export function FileStages({ statusValue }: { statusValue: string }) {
  const t = useT();
  const idx = fileStageIndex(statusValue);
  const stopped = statusValue === 'failed' || statusValue === 'rejected';
  return (
    <ol className="flex flex-wrap items-center gap-x-1 gap-y-2" aria-label={t('Processing stages')}>
      {FILE_STAGES.map((s, i) => {
        const done = !stopped && i < idx || (statusValue === 'imported' && i === idx);
        const current = !stopped && i === idx && statusValue !== 'imported';
        return (
          <li key={s} className="flex items-center gap-1" aria-current={current ? 'step' : undefined}>
            <span className={cn('inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium',
              done && 'bg-primary-soft text-primary-text', current && 'bg-primary text-primary-foreground', !done && !current && 'bg-surface-secondary text-muted-foreground')}>
              {done && <Check className="size-3" aria-hidden />}{current && i < 4 && <span className="size-1.5 animate-pulse rounded-full bg-current" aria-hidden />}{t(s)}
            </span>
            {i < FILE_STAGES.length - 1 && <span className="h-px w-3 bg-border" aria-hidden />}
          </li>
        );
      })}
    </ol>
  );
}

// ───────────────────────── Universal intake drop zone ─────────────────────────
export const SUPPORTED_FORMATS = 'Spreadsheets (CSV, Excel), PDF, Word, PowerPoint, text, JSON, XML, images and scans, ZIP archives';
/** Native file drag-and-drop (the platform's own file picker semantics); no category is ever asked for. */
export function FileDropZone({ onFiles, busy, compact, aiUse, onAiUse }: { onFiles: (f: File[]) => void; busy?: boolean; compact?: boolean; aiUse: boolean; onAiUse: (v: boolean) => void }) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) onFiles(Array.from(e.dataTransfer.files)); }}
      className={cn('relative overflow-hidden rounded-lg border-2 border-dashed bg-surface transition-colors duration-150', over ? 'border-teal bg-primary-soft' : 'border-border-strong', compact ? 'p-4' : 'p-6 sm:p-8')}>
      <div className={cn('relative flex gap-5', compact ? 'flex-col sm:flex-row sm:items-center' : 'flex-col items-start')}>
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary-text"><FileUp className="size-5" aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <p className="font-heading text-base font-semibold">{busy ? t('Uploading…') : t('Drop any business file here')}</p>
          {!compact && <p className="mt-1 text-xs text-muted-foreground">{t(SUPPORTED_FORMATS)}</p>}
        </div>
        <div className="flex flex-col gap-2 sm:items-end">
          <Button variant="primary" size="lg" onClick={() => input.current?.click()} loading={busy}><Upload />{t('Choose files')}</Button>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-[0.8125rem] text-muted-foreground"><input type="checkbox" className="size-4 accent-[var(--primary)]" checked={aiUse} onChange={(e) => onAiUse(e.target.checked)} />{t('Read with AI')}</label>
        </div>
      </div>
      <input ref={input} type="file" multiple hidden onChange={(e) => { if (e.target.files?.length) onFiles(Array.from(e.target.files)); e.target.value = ''; }} />
    </div>
  );
}

/** Inline status badge for any domain value. */
export function StatusBadge({ kind, value }: { kind: Parameters<typeof status>[0]; value: string | null | undefined }) {
  const t = useT();
  const s = status(kind, value);
  return <Badge tone={s.tone}>{t(s.label)}</Badge>;
}

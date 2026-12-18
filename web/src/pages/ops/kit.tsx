import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import { AlertTriangle, ArrowRight, CircleHelp, Info } from 'lucide-react';
import { useT } from '../../i18n';
import { useSession } from '../../app/session';
import { cn } from '../../design-system/cn';
import { Badge, type Tone } from '../../design-system/primitives';

/** Shared building blocks for the workspace pages (shop, e-commerce, SME). */

/**
 * How much to show at once, by persona: a shop owner sees the essentials first, an online store the key numbers,
 * a company the full picture. "Show advanced details" (account menu) always shows everything. Nothing is removed:
 * the rest sits behind "More details" or "Choose columns".
 */
export type Density = 'simple' | 'standard' | 'full';
export function useDensity(): Density {
  const { ws, advanced } = useSession();
  if (advanced) return 'full';
  const p = ws.workspace?.profile;
  return p === 'shop' ? 'simple' : p === 'ecommerce' ? 'standard' : 'full';
}

export function useMoney() {
  const { fmt, ws } = useSession();
  return (v: unknown) => fmt.money(v === null || v === undefined ? null : Math.round(Number(v)), ws.currency);
}

export const SEVERITY_TONE: Record<string, Tone> = { critical: 'critical', high: 'critical', moderate: 'warning', low: 'info', review: 'neutral' };
export const SEVERITY_LABEL: Record<string, string> = { critical: 'Critical', high: 'High', moderate: 'Moderate', low: 'Low', review: 'Review required' };

export function SeverityBadge({ s }: { s: string }) {
  const t = useT();
  return <Badge tone={SEVERITY_TONE[s] ?? 'neutral'}>{t(SEVERITY_LABEL[s] ?? s)}</Badge>;
}

/** "What needs your attention" — open risks, linked to the Risk Center. */
export function AttentionList({ items, empty }: { items: any[] | null | undefined; empty?: string }) {
  const t = useT();
  if (!items?.length) return <p className="text-sm text-muted-foreground">{t(empty ?? 'Nothing needs your attention right now.')}</p>;
  return (
    <ul className="grid gap-2">
      {items.map((r) => (
        <li key={r.id}>
          <Link to={`/risks/${r.id}`} className="grid gap-1 rounded-md border border-border px-3 py-2.5 no-underline transition-colors hover:border-input">
            <span className="flex items-start justify-between gap-2"><span dir="auto" className="text-sm font-medium text-foreground">{r.title}</span><SeverityBadge s={r.severity} /></span>
            {r.recommended_action && <span dir="auto" className="text-[0.8125rem] text-muted-foreground">{r.recommended_action}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function RangeSwitch<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: [T, string][]; label: string }) {
  const t = useT();
  return (
    <div role="group" aria-label={t(label)} className="inline-flex rounded-md border border-border bg-surface p-0.5">
      {options.map(([v, l]) => (
        <button key={v} type="button" onClick={() => onChange(v)} aria-pressed={value === v}
          className={cn('min-h-9 rounded-[6px] px-3 text-sm font-medium transition-colors', value === v ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>{t(l)}</button>
      ))}
    </div>
  );
}

const CLASS: Record<string, { label: string; tone: Tone; icon: typeof Info }> = {
  verified_internal: { label: 'Your records', tone: 'success', icon: Info }, calculated: { label: 'Calculated', tone: 'info', icon: Info },
  ai_estimate: { label: 'Estimate', tone: 'warning', icon: AlertTriangle }, hypothesis: { label: 'Hypothesis', tone: 'warning', icon: CircleHelp },
  unknown: { label: 'Not known', tone: 'neutral', icon: CircleHelp }, external_sourced: { label: 'Public source', tone: 'neutral', icon: Info },
};
export function EvidenceTag({ cls }: { cls: string }) {
  const t = useT();
  const c = CLASS[cls] ?? CLASS.unknown;
  return <Badge tone={c.tone} icon={false}>{t(c.label)}</Badge>;
}

/** An assistant answer: points labelled by evidence class, next steps, what is missing. */
export function AnswerView({ a }: { a: any }) {
  const t = useT();
  if (!a) return null;
  return (
    <div className="grid gap-4">
      <p className="font-heading text-lg font-semibold">{a.headline}</p>
      {a.points?.length > 0 && <ul className="grid gap-2.5">{a.points.map((p: any, i: number) => (
        <li key={i} className="grid gap-1.5 rounded-md border border-border bg-surface px-3.5 py-3 sm:grid-cols-[1fr_auto] sm:items-start">
          <span className="text-sm leading-relaxed">{p.text}{p.link && <> <Link to={p.link} className="inline-flex items-center gap-1 font-medium">{t('Open')}<ArrowRight className="size-3.5 rtl:-scale-x-100" /></Link></>}</span>
          <EvidenceTag cls={p.evidenceClass} />
        </li>))}</ul>}
      {a.nextActions?.length > 0 && <div><p className="mb-1.5 text-sm font-semibold">{t('Suggested next steps')}</p><ul className="grid list-disc gap-1 ps-5 text-sm">{a.nextActions.map((x: string) => <li key={x}>{x}</li>)}</ul></div>}
      {a.missing?.length > 0 && <div className="rounded-md bg-warning-tint px-3.5 py-2.5 text-sm text-warning-text"><p className="font-semibold">{t('Missing or limited information')}</p><ul className="mt-1 grid list-disc gap-0.5 ps-5">{a.missing.map((x: string) => <li key={x}>{x}</li>)}</ul></div>}
      {a.specialists?.length > 0 && <p className="text-xs text-muted-foreground">{t('Prepared by')}: {a.specialists.map((s: string) => t(s)).join(' · ')}{a.period ? ` · ${a.period.from} → ${a.period.to}` : ''}</p>}
    </div>
  );
}

export function Stat({ label, value, hint, tone }: { label: ReactNode; value: ReactNode; hint?: ReactNode; tone?: 'critical' | 'warning' | 'success' }) {
  return (
    <div className="min-w-0 rounded-lg border border-border bg-surface px-4 py-3.5">
      <p className="text-[0.8125rem] text-muted-foreground">{label}</p>
      <p className={cn('num mt-1 font-heading text-xl font-bold', tone === 'critical' && 'text-critical-text', tone === 'warning' && 'text-warning-text', tone === 'success' && 'text-success-text')}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export const FLAG: Record<string, [string, Tone]> = { out_of_stock: ['Out of stock', 'critical'], low_stock: ['Low stock', 'warning'], slow_moving: ['Slow-moving', 'neutral'], weak_margin: ['Weak margin', 'warning'] };
export function Flags({ flags }: { flags: string[] }) {
  const t = useT();
  return <span className="flex flex-wrap gap-1">{flags.map((f) => <Badge key={f} tone={FLAG[f]?.[1] ?? 'neutral'} icon={false}>{t(FLAG[f]?.[0] ?? f)}</Badge>)}</span>;
}

export const PAYMENT_METHODS: [string, string][] = [['cash', 'Cash'], ['card', 'Card'], ['transfer', 'Bank transfer'], ['cheque', 'Cheque'], ['mobile', 'Mobile payment'], ['credit', 'On credit (pay later)'], ['other', 'Other']];
export const today = () => new Date().toISOString().slice(0, 10);
export const daysAgoIso = (n: number) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

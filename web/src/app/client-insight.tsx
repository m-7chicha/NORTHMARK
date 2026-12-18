import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Link } from 'react-router-dom';
import { Dialog as BDialog } from '@base-ui/react/dialog';
import { ArrowRight, Building2, CalendarClock, ExternalLink, Lightbulb, ListPlus, Maximize2, Minus, Network, Phone, Plus, Sparkles, UserRound, X } from 'lucide-react';
import { useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from './session';
import { cn } from '../design-system/cn';
import { Badge, Button, buttonVariants, Skeleton, Switch } from '../design-system/primitives';
import { AiStatus } from './ai-status';

/**
 * Client window: who the client is and what they mean to the business, next to a live similarity map
 * (clients that look alike, joined through the traits that explain why).
 */
export function ClientInsightDialog({ id, onClose }: { id: string | null; onClose: () => void }) {
  const [current, setCurrent] = useState<string | null>(id);
  const [trail, setTrail] = useState<string[]>([]);
  useEffect(() => { setCurrent(id); setTrail([]); }, [id]);
  const focus = (next: string) => { if (current) setTrail((t) => [...t, current]); setCurrent(next); };
  const back = () => setTrail((t) => { const n = [...t]; const prev = n.pop(); if (prev) setCurrent(prev); return n; });
  return (
    <BDialog.Root open={!!id} onOpenChange={(o) => !o && onClose()}>
      <BDialog.Portal>
        <BDialog.Backdrop className="fixed inset-0 z-50 bg-[#101d1c]/50 transition-opacity duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <BDialog.Popup className="fixed start-1/2 top-1/2 z-50 flex h-[min(92vh,900px)] w-[calc(100vw-1.5rem)] max-w-[1280px] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl border border-border bg-surface-raised shadow-lg outline-none transition-[opacity,transform] duration-200 ease-out-quint data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0 data-[starting-style]:scale-[0.98] data-[starting-style]:opacity-0 rtl:translate-x-1/2">
          {current && <InsightBody key={current} id={current} canGoBack={trail.length > 0} onBack={back} onFocus={focus} />}
        </BDialog.Popup>
      </BDialog.Portal>
    </BDialog.Root>
  );
}

const SEG: Record<string, string> = { loyal: 'Loyal', returning: 'Returning', one_time: 'One purchase', no_purchases: 'No purchases yet' };
const initials = (n: string) => n.replace(/^(M\.|Mme|Famille)\s+/i, '').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

function InsightBody({ id, canGoBack, onBack, onFocus }: { id: string; canGoBack: boolean; onBack: () => void; onFocus: (id: string) => void }) {
  const t = useT();
  const { notify } = useSession();
  const { data: raw, loading } = useApi<any>(`/customers/${id}/insight`, [id]);
  const ai = useApi<any>(`/ai/advice/client/${id}`, [id]);
  // AI-written text replaces the built-in suggestions as soon as it arrives.
  const d = raw && { ...raw, similar: raw.similar.map((s: any) => ({ ...s, lesson: ai.data?.lessons?.find((l: any) => l.id === s.id)?.lesson ?? s.lesson })),
    relation: { ...raw.relation, summary: ai.data?.summary ?? raw.relation.summary, next: ai.data?.next ?? raw.relation.next } };
  const [sel, setSel] = useState<string | null>(null);
  const [tab, setTab] = useState<'map' | 'list'>('map');
  if (loading || !d) return <div className="grid h-full grid-cols-1 gap-6 p-6 lg:grid-cols-2"><div className="grid content-start gap-4"><Skeleton className="h-16" /><Skeleton className="h-32" /><Skeleton className="h-48" /></div><Skeleton className="h-full min-h-80" /></div>;
  const c = d.client, r = d.relation;
  const word = d.profile === 'sme' ? 'client' : 'customer';
  const tone = r.health.score >= 70 ? 'success' : r.health.score >= 45 ? 'warning' : 'critical';
  return (
    <>
      <header className="flex flex-wrap items-center gap-4 border-b border-border px-5 py-4 sm:px-6">
        {canGoBack && <Button size="sm" variant="ghost" onClick={onBack}>← {t('Back')}</Button>}
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-primary text-base font-bold text-primary-foreground" aria-hidden>{c.kind === 'business' ? <Building2 className="size-5" /> : initials(c.name)}</span>
        <div className="min-w-0 flex-1">
          <BDialog.Title className="truncate font-heading text-xl font-semibold">{c.name}</BDialog.Title>
          <BDialog.Description className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span>{t(r.headline)}</span>
            {c.segment && <Badge tone={c.segment === 'loyal' ? 'success' : c.segment === 'returning' ? 'info' : 'neutral'} icon={false}>{t(SEG[c.segment])}</Badge>}
            {c.sector && <Badge tone="primary" icon={false}>{t(c.sector)}</Badge>}
            {c.city && <span>· {c.city}</span>}
          </BDialog.Description>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {c.phone && <a href={`tel:${c.phone}`} className={buttonVariants({ variant: 'secondary', size: 'sm' }) + ' no-underline'}><Phone />{t('Call')}</a>}
          <Link to={`/customers/${c.id}`} className={buttonVariants({ variant: 'secondary', size: 'sm' }) + ' no-underline'}><ExternalLink />{t('Full record')}</Link>
          <BDialog.Close className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })} aria-label={t('Close')}><X /></BDialog.Close>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:overflow-hidden">
        {/* ── left: the client and the business ── */}
        <div className="grid content-start gap-5 p-5 sm:p-6 lg:overflow-y-auto">
          <div className="grid gap-1.5"><AiStatus loading={ai.loading} ok={!!ai.data} className="justify-self-start" /><p className="text-[0.9375rem] leading-relaxed">{r.summary}</p></div>

          <section aria-label={t('Relationship health')} className="flex flex-wrap items-center gap-5 rounded-xl border border-border bg-surface p-4">
            <Ring value={r.health.score} tone={tone} />
            <div className="min-w-0 flex-1">
              <p className="text-sm text-muted-foreground">{t('Relationship health')}</p>
              <p className={cn('font-heading text-lg font-bold', `text-${tone}-text`)}>{t(r.health.label)}</p>
              <ul className="mt-1.5 grid gap-1 text-sm">{r.health.drivers.map((x: string) => <li key={x} className="flex gap-2"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-muted-foreground" aria-hidden />{t(x)}</li>)}</ul>
            </div>
          </section>

          <div className="grid grid-cols-2 gap-3">
            {r.metrics.map(([label, value, tn]: [string, string, string?]) => (
              <div key={label} className="min-w-0 rounded-lg border border-border bg-surface px-4 py-3">
                <p className="text-[0.8125rem] text-muted-foreground">{t(label)}</p>
                <p className={cn('num mt-0.5 truncate font-heading text-lg font-bold', tn && `text-${tn}-text`)}><bdi dir="auto">{value}</bdi></p>
              </div>
            ))}
          </div>

          <section className="rounded-xl border border-primary/30 bg-primary-soft p-4">
            <p className="flex items-center gap-2 text-sm font-semibold text-primary-text"><Lightbulb className="size-4" aria-hidden />{t('Best next step')}</p>
            <p className={cn('mt-1.5 font-semibold transition-opacity', ai.loading && 'opacity-60')}>{t(r.next.title)}</p>
            <p className="mt-1 text-sm text-muted-foreground">{t(r.next.why)}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" variant="primary" onClick={() => notify(t('Task created and added to your list'))}><ListPlus />{t('Make it a task')}</Button>
              <Button size="sm" variant="ghost" onClick={() => notify(t('Reminder set for tomorrow morning'))}><CalendarClock />{t('Remind me tomorrow')}</Button>
            </div>
          </section>

          <section>
            <h3 className="mb-2 text-sm font-semibold">{t(d.profile === 'shop' ? 'How they shop with you' : d.profile === 'ecommerce' ? 'How they buy from your store' : 'How they work with your company')}</h3>
            <dl className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">{r.ties.map(([k, v]: [string, string]) => <div key={k} className="flex justify-between gap-3 border-b border-border pb-2 text-sm"><dt className="text-muted-foreground">{t(k)}</dt><dd className="text-end font-medium">{t(v)}</dd></div>)}</dl>
          </section>

          {r.products.length > 0 && <section>
            <h3 className="mb-2 text-sm font-semibold">{t(d.profile === 'sme' ? 'Contracts & projects' : 'What they buy most')}</h3>
            <ul className="grid gap-2">{r.products.map((x: any) => <li key={x.name} className="grid grid-cols-[minmax(0,1fr)_96px] items-center gap-3 text-sm"><span className="truncate">{x.name}</span><span className="h-2 rounded-full bg-surface-secondary"><span className="block h-2 rounded-full bg-chart-1" style={{ width: `${x.share}%` }} /></span></li>)}</ul>
          </section>}

          {r.contacts && <section>
            <h3 className="mb-2 text-sm font-semibold">{t('People to talk to')}</h3>
            <ul className="grid gap-2 sm:grid-cols-2">{r.contacts.map((x: any) => <li key={x.name} className="flex items-center gap-3 rounded-lg border border-border px-3 py-2 text-sm"><UserRound className="size-4 text-muted-foreground" aria-hidden /><span className="min-w-0"><span className="block font-medium">{x.name}</span><span className="text-xs text-muted-foreground">{t(x.role)}</span></span></li>)}</ul>
          </section>}

          {r.timeline.length > 0 && <section>
            <h3 className="mb-2 text-sm font-semibold">{t('Recent history')}</h3>
            <ol className="grid gap-2.5">{r.timeline.map((e: any, i: number) => <li key={i} className="grid gap-0.5 border-s-2 border-border ps-3 text-sm"><span>{e.text}</span><span className="num text-xs text-muted-foreground">{new Date(e.date).toLocaleDateString()}</span></li>)}</ol>
          </section>}
        </div>

        {/* ── right: similarity map ── */}
        <aside aria-label={t('Similar clients map')} className="flex min-h-[560px] flex-col border-t border-border bg-surface-secondary lg:min-h-0 lg:border-s lg:border-t-0">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4">
            <div className="min-w-0">
              <h3 className="flex items-center gap-2 font-semibold"><Network className="size-4 text-primary-text" aria-hidden />{t(`${word[0].toUpperCase()}${word.slice(1)}s like this one`)}</h3>
              <p className="text-xs text-muted-foreground">{t('Joined by what they have in common. Click a dot to see why; double-click a person to open them.')}</p>
            </div>
            <div className="inline-flex rounded-md border border-border bg-surface p-0.5 text-sm" role="tablist">
              {(['map', 'list'] as const).map((v) => <button key={v} role="tab" aria-selected={tab === v} onClick={() => setTab(v)} className={cn('min-h-8 cursor-pointer rounded px-3 font-medium', tab === v ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>{t(v === 'map' ? 'Map' : 'List')}</button>)}
            </div>
          </div>
          {tab === 'map'
            ? <SimilarityGraph graph={d.graph} selected={sel} onSelect={setSel} onOpen={onFocus} />
            : <ul className="grid min-h-0 flex-1 content-start gap-2 overflow-y-auto p-5">{d.similar.map((s: any) => <li key={s.id}><SimilarCard s={s} onOpen={onFocus} /></li>)}</ul>}
          {tab === 'map' && <SelectionPanel d={d} sel={sel} onOpen={onFocus} onClear={() => setSel(null)} />}
        </aside>
      </div>
    </>
  );
}

function Ring({ value, tone }: { value: number; tone: string }) {
  const r = 26, c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 64 64" className="size-16 shrink-0" role="img" aria-label={`${value}/100`}>
      <circle cx="32" cy="32" r={r} fill="none" stroke="var(--border)" strokeWidth="6" />
      <circle cx="32" cy="32" r={r} fill="none" stroke={`var(--${tone})`} strokeWidth="6" strokeLinecap="round" strokeDasharray={`${(value / 100) * c} ${c}`} transform="rotate(-90 32 32)" />
      <text x="32" y="37" textAnchor="middle" className="num fill-foreground text-[15px] font-bold">{value}</text>
    </svg>
  );
}

function SimilarCard({ s, onOpen }: { s: any; onOpen: (id: string) => void }) {
  const t = useT();
  const money = useSession().fmt;
  return (
    <div className="grid gap-2 rounded-lg border border-border bg-surface p-3.5">
      <div className="flex items-center gap-3">
        <span className="num grid size-10 shrink-0 place-items-center rounded-full bg-primary-soft text-sm font-bold text-primary-text">{Math.round(s.score * 100)}%</span>
        <div className="min-w-0 flex-1"><p className="truncate font-semibold">{s.name}</p><p className="text-xs text-muted-foreground">{t(SEG[s.segment] ?? '')}{s.city ? ` · ${s.city}` : ''} · <bdi dir="ltr" className="num">{money.num(s.total_spent)} DZD</bdi></p></div>
        <Button size="sm" variant="ghost" onClick={() => onOpen(s.id)} aria-label={`${t('Open')} ${s.name}`}><ArrowRight /></Button>
      </div>
      <div className="flex flex-wrap gap-1.5">{s.reasons.map((x: string) => <span key={x} className="rounded-full bg-primary-soft px-2 py-0.5 text-xs text-primary-text">{t(x.split(': ')[1])}</span>)}</div>
      <p className="flex gap-2 text-[0.8125rem] text-muted-foreground"><Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary-text" aria-hidden />{t(s.lesson)}</p>
    </div>
  );
}

function SelectionPanel({ d, sel, onOpen, onClear }: { d: any; sel: string | null; onOpen: (id: string) => void; onClear: () => void }) {
  const t = useT();
  const node = d.graph.nodes.find((n: any) => n.id === sel);
  if (!node || node.type === 'self') return (
    <div className="border-t border-border bg-surface px-5 py-3 text-sm text-muted-foreground">
      <span className="font-medium text-foreground">{d.similar.length}</span> {t('similar found.')} {t('Closest')}: <button className="cursor-pointer font-medium text-primary-text underline-offset-2 hover:underline" onClick={() => onOpen(d.similar[0].id)}>{d.similar[0]?.name}</button> ({Math.round((d.similar[0]?.score ?? 0) * 100)}%)
    </div>
  );
  if (node.type === 'trait') {
    const who = d.similar.filter((s: any) => s.reasons.some((x: string) => x === `${node.group}: ${node.label}`));
    return (
      <div className="grid gap-2 border-t border-border bg-surface px-5 py-3.5">
        <div className="flex items-center justify-between gap-2"><p className="text-sm"><span className="text-muted-foreground">{t(node.group)}:</span> <span className="font-semibold">{t(node.label)}</span></p><Button size="sm" variant="ghost" onClick={onClear}>{t('Clear')}</Button></div>
        <p className="text-sm text-muted-foreground">{t('Shared with')} {who.length}: {who.map((s: any) => s.name).join(', ')}</p>
      </div>
    );
  }
  const s = d.similar.find((x: any) => x.id === sel);
  return <div className="max-h-[42%] overflow-y-auto border-t border-border bg-surface p-4"><SimilarCard s={s} onOpen={onOpen} />{s.differs.length > 0 && <p className="mt-2 text-xs text-muted-foreground">{t('Different')}: {s.differs.map((x: string) => t(x.split(': ')[1])).join(' · ')}</p>}</div>;
}

// ───────────────────────── Similarity graph (force layout, SVG) ─────────────────────────
type N = { id: string; label: string; type: 'self' | 'client' | 'trait'; score?: number; group?: string; segment?: string; x: number; y: number; vx: number; vy: number; fixed?: boolean };
type E = { source: string; target: string; weight: number; kind: 'similar' | 'trait' | 'peer' };
const W = 800, H = 620;
const SEG_COLOR: Record<string, string> = { loyal: 'var(--chart-1)', returning: 'var(--chart-2)', one_time: 'var(--chart-5)', no_purchases: 'var(--chart-5)' };

function SimilarityGraph({ graph, selected, onSelect, onOpen }: { graph: { nodes: any[]; edges: E[] }; selected: string | null; onSelect: (id: string | null) => void; onOpen: (id: string) => void }) {
  const t = useT();
  const [showTraits, setShowTraits] = useState(true);
  const [strongOnly, setStrongOnly] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const [, tick] = useState(0);
  const svg = useRef<SVGSVGElement>(null);
  const alpha = useRef(1);
  const drag = useRef<{ id: string | null; px: number; py: number; moved: boolean } | null>(null);

  const nodes = useRef<N[]>([]);
  useMemo(() => {
    const clients = graph.nodes.filter((n) => n.type === 'client'), traits = graph.nodes.filter((n) => n.type === 'trait');
    nodes.current = graph.nodes.map((n) => {
      if (n.type === 'self') return { ...n, x: W / 2, y: H / 2, vx: 0, vy: 0, fixed: true };
      const list = n.type === 'client' ? clients : traits, i = list.indexOf(n), a = (i / list.length) * Math.PI * 2 + (n.type === 'trait' ? 0.4 : 0);
      const rad = n.type === 'client' ? 150 + (1 - (n.score ?? 0.5)) * 160 : 270;
      return { ...n, x: W / 2 + Math.cos(a) * rad, y: H / 2 + Math.sin(a) * rad * 0.8, vx: 0, vy: 0 };
    });
    alpha.current = 1;
  }, [graph]);

  const visible = (n: N) => n.type !== 'trait' ? (!strongOnly || n.type === 'self' || (n.score ?? 0) >= 0.5) : showTraits;
  const byId = new Map(nodes.current.map((n) => [n.id, n]));
  const edges = graph.edges.filter((e) => { const a = byId.get(e.source), b = byId.get(e.target); return a && b && visible(a) && visible(b); });

  // Physics: repulsion between all nodes, springs on edges, gentle pull to the centre.
  useEffect(() => {
    let raf = 0;
    const step = () => {
      const ns = nodes.current.filter(visible), a = alpha.current;
      if (a > 0.02) {
        for (let i = 0; i < ns.length; i++) for (let j = i + 1; j < ns.length; j++) {
          const p = ns[i], q = ns[j]; let dx = q.x - p.x, dy = q.y - p.y; const d2 = Math.max(dx * dx + dy * dy, 400); const f = ((p.type === "trait" || q.type === "trait" ? 11000 : 18000) / d2) * a; const d = Math.sqrt(d2); dx /= d; dy /= d;
          p.vx -= dx * f; p.vy -= dy * f; q.vx += dx * f; q.vy += dy * f;
        }
        for (const e of edges) {
          const p = byId.get(e.source)!, q = byId.get(e.target)!; const dx = q.x - p.x, dy = q.y - p.y, d = Math.max(1, Math.hypot(dx, dy));
          const rest = e.kind === 'similar' ? 140 + (1 - e.weight) * 200 : e.kind === 'peer' ? 210 : 120; const k = (e.kind === 'trait' ? 0.015 : 0.03) * a; const f = (d - rest) * k;
          p.vx += (dx / d) * f; p.vy += (dy / d) * f; q.vx -= (dx / d) * f; q.vy -= (dy / d) * f;
        }
        for (const n of ns) {
          if (n.fixed || drag.current?.id === n.id) { n.vx = n.vy = 0; continue; }
          n.vx += (W / 2 - n.x) * 0.0015 * a; n.vy += (H / 2 - n.y) * 0.0015 * a;
          n.vx *= 0.82; n.vy *= 0.82; n.x = Math.min(W - 30, Math.max(30, n.x + n.vx)); n.y = Math.min(H - 30, Math.max(30, n.y + n.vy));
        }
        alpha.current *= 0.985; tick((x) => x + 1);
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [graph, showTraits, strongOnly]);
  useEffect(() => { alpha.current = Math.max(alpha.current, 0.6); }, [showTraits, strongOnly]);

  const toSvg = (cx: number, cy: number) => { const r = svg.current!.getBoundingClientRect(); const s = Math.min(r.width / W, r.height / H); const ox = (r.width - W * s) / 2, oy = (r.height - H * s) / 2; return { x: ((cx - r.left - ox) / s - view.x) / view.k, y: ((cy - r.top - oy) / s - view.y) / view.k }; };
  const down = (e: RPointerEvent, id: string | null) => { e.stopPropagation(); (e.target as Element).setPointerCapture?.(e.pointerId); drag.current = { id, px: e.clientX, py: e.clientY, moved: false }; };
  const move = (e: RPointerEvent) => {
    const g = drag.current; if (!g) return;
    if (Math.hypot(e.clientX - g.px, e.clientY - g.py) > 3) g.moved = true;
    if (g.id) { const n = byId.get(g.id)!; const p = toSvg(e.clientX, e.clientY); n.x = p.x; n.y = p.y; n.fixed = n.type === 'self' || n.fixed; alpha.current = Math.max(alpha.current, 0.35); tick((x) => x + 1); }
    else if (g.moved) { const r = svg.current!.getBoundingClientRect(); const s = Math.min(r.width / W, r.height / H); setView((v) => ({ ...v, x: v.x + (e.clientX - g.px) / s, y: v.y + (e.clientY - g.py) / s })); g.px = e.clientX; g.py = e.clientY; }
  };
  const up = () => { const g = drag.current; drag.current = null; if (g && !g.moved) onSelect(g.id); };
  const zoom = (f: number) => setView((v) => { const k = Math.min(2.5, Math.max(0.5, v.k * f)); return { k, x: W / 2 - ((W / 2 - v.x) / v.k) * k, y: H / 2 - ((H / 2 - v.y) / v.k) * k }; });

  const focusId = hover ?? selected;
  const near = new Set<string>(focusId ? [focusId, ...edges.filter((e) => e.source === focusId || e.target === focusId).flatMap((e) => [e.source, e.target])] : []);
  const dim = (id: string) => focusId && !near.has(id);

  return (
    <div className="relative min-h-0 flex-1">
      <div className="absolute start-4 top-3 z-10 flex flex-wrap gap-x-4 gap-y-1 rounded-lg bg-surface/90 px-3 py-1.5 backdrop-blur">
        <Switch checked={showTraits} onCheckedChange={setShowTraits} label={<span className="text-xs">{t('Show reasons')}</span>} />
        <Switch checked={strongOnly} onCheckedChange={setStrongOnly} label={<span className="text-xs">{t('Strong matches only')}</span>} />
      </div>
      <div className="absolute end-4 top-3 z-10 grid gap-1">
        <Button size="icon-sm" variant="secondary" aria-label={t('Zoom in')} onClick={() => zoom(1.2)}><Plus /></Button>
        <Button size="icon-sm" variant="secondary" aria-label={t('Zoom out')} onClick={() => zoom(1 / 1.2)}><Minus /></Button>
        <Button size="icon-sm" variant="secondary" aria-label={t('Reset view')} onClick={() => { setView({ x: 0, y: 0, k: 1 }); alpha.current = 1; }}><Maximize2 /></Button>
      </div>
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className="size-full touch-none select-none" role="img" aria-label={t('Similarity map')}
        onPointerDown={(e) => down(e, null)} onPointerMove={move} onPointerUp={up} onPointerLeave={() => { drag.current = null; }}
        onWheel={(e) => zoom(e.deltaY < 0 ? 1.08 : 1 / 1.08)}>
        <defs><radialGradient id="ci-self" cx="50%" cy="40%"><stop offset="0%" stopColor="var(--brand-accent)" /><stop offset="100%" stopColor="var(--primary)" /></radialGradient></defs>
        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
          {edges.map((e, i) => {
            const a = byId.get(e.source)!, b = byId.get(e.target)!; const on = focusId && (e.source === focusId || e.target === focusId);
            return <g key={i} opacity={focusId && !on ? 0.12 : 1}>
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={e.kind === 'trait' ? 'var(--chart-4)' : e.kind === 'peer' ? 'var(--chart-2)' : 'var(--primary)'} strokeOpacity={e.kind === 'similar' ? 0.35 + e.weight * 0.6 : 0.45}
                strokeWidth={e.kind === 'similar' ? 1 + e.weight * 4 : 1} strokeDasharray={e.kind === 'trait' ? '3 4' : e.kind === 'peer' ? '6 4' : undefined} />
              {e.kind === 'similar' && (on || !focusId) && <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 4} textAnchor="middle" className="num fill-primary-text text-[11px] font-semibold" style={{ paintOrder: 'stroke', stroke: 'var(--surface-secondary)', strokeWidth: 3 }}>{Math.round(e.weight * 100)}%</text>}
            </g>;
          })}
          {nodes.current.filter(visible).map((n) => {
            const r = n.type === 'self' ? 26 : n.type === 'client' ? 10 + (n.score ?? 0.4) * 14 : 6;
            const isSel = selected === n.id;
            return (
              <g key={n.id} transform={`translate(${n.x} ${n.y})`} opacity={dim(n.id) ? 0.25 : 1} className="cursor-pointer" tabIndex={0} role="button" aria-label={n.label}
                onPointerDown={(e) => down(e, n.id)} onPointerEnter={() => setHover(n.id)} onPointerLeave={() => setHover(null)}
                onDoubleClick={() => n.type === 'client' && onOpen(n.id)} onKeyDown={(e) => { if (e.key === 'Enter') { if (n.type === 'client' && selected === n.id) onOpen(n.id); else onSelect(n.id); } }}>
                {n.type === 'trait'
                  ? <rect x={-r} y={-r} width={r * 2} height={r * 2} rx={2} transform="rotate(45)" fill="var(--surface)" stroke="var(--chart-4)" strokeWidth={2} />
                  : <circle r={r} fill={n.type === 'self' ? 'url(#ci-self)' : SEG_COLOR[n.segment ?? ''] ?? 'var(--chart-5)'} stroke={isSel ? 'var(--foreground)' : 'var(--surface)'} strokeWidth={isSel ? 3 : 2} />}
                {n.type === 'self' && <circle r={r + 7} fill="none" stroke="var(--primary)" strokeOpacity={0.35} strokeWidth={2} className="animate-pulse" />}
                <text y={r + (n.type === 'trait' ? 13 : 15)} textAnchor="middle" className={cn(n.type === 'trait' ? 'fill-muted-foreground text-[10.5px]' : 'fill-foreground text-[12px] font-semibold', n.type === 'self' && 'text-[13.5px] font-bold')}
                  style={{ paintOrder: 'stroke', stroke: 'var(--surface-secondary)', strokeWidth: 4, strokeLinejoin: 'round' }}>{((x) => (x.length > 26 ? x.slice(0, 24) + '…' : x))(n.type === 'trait' ? t(n.label) : n.label)}</text>
              </g>
            );
          })}
        </g>
      </svg>
      <div className="pointer-events-none absolute bottom-2 start-4 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ background: 'var(--chart-1)' }} />{t('Loyal')}</span>
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ background: 'var(--chart-2)' }} />{t('Returning')}</span>
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ background: 'var(--chart-5)' }} />{t('Occasional')}</span>
        <span className="flex items-center gap-1.5"><span className="size-2.5 rotate-45 border-2" style={{ borderColor: 'var(--chart-4)' }} />{t('Shared trait')}</span>
        <span>{t('Thicker line = more alike')}</span>
      </div>
    </div>
  );
}

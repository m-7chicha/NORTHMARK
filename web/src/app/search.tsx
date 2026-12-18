import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Dialog as BDialog } from '@base-ui/react/dialog';
import { Building, FileText, ListChecks, Package, Route, Search, Sprout, User, Users } from 'lucide-react';
import { api } from '../api';
import { useT } from '../i18n';
import { cn } from '../design-system/cn';
import { Spinner } from '../design-system/primitives';

const ICON: Record<string, typeof Search> = { customer: Users, product: Package, opportunity: Sprout, strategy: Route, task: ListChecks, file: FileText, employee: User };
const LABEL: Record<string, string> = { customer: 'Customer', product: 'Product', opportunity: 'Opportunity', strategy: 'Strategy', task: 'Task', file: 'File', employee: 'Team member' };

/** Global search across records the user may see (server filters by permission). */
export function SearchDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [res, setRes] = useState<{ type: string; id: string; title: string; subtitle: string; href: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!open) { setQ(''); setRes([]); } }, [open]);
  useEffect(() => {
    if (q.trim().length < 2) { setRes([]); return; }
    setBusy(true);
    const h = setTimeout(() => { api(`/search?q=${encodeURIComponent(q.trim())}`).then((r) => { setRes(r); setActive(0); }, () => setRes([])).finally(() => setBusy(false)); }, 200);
    return () => clearTimeout(h);
  }, [q]);
  const go = (href: string) => { onOpenChange(false); nav(href); };
  return (
    <BDialog.Root open={open} onOpenChange={onOpenChange}>
      <BDialog.Portal>
        <BDialog.Backdrop className="fixed inset-0 z-50 bg-[#101d1c]/45 transition-opacity data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <BDialog.Popup initialFocus={input} className="fixed start-1/2 top-[12vh] z-50 w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 rtl:translate-x-1/2 overflow-hidden rounded-xl border border-border bg-surface-raised shadow-lg outline-none transition-[opacity,transform] duration-200 data-[ending-style]:opacity-0 data-[starting-style]:scale-[0.98] data-[starting-style]:opacity-0">
          <BDialog.Title className="sr-only">{t('Search your business')}</BDialog.Title>
          <div className="flex items-center gap-3 border-b border-border px-4">
            <Search className="size-5 text-muted-foreground" aria-hidden />
            <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Customers, products, opportunities, tasks, files…')} aria-label={t('Search')}
              onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, res.length - 1)); } if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); } if (e.key === 'Enter' && res[active]) go(res[active].href); }}
              className="h-14 flex-1 bg-transparent text-[0.9375rem] outline-none placeholder:text-muted-foreground" role="combobox" aria-expanded={res.length > 0} aria-controls="search-results" />
            {busy && <Spinner />}
          </div>
          <ul id="search-results" role="listbox" className="max-h-[50vh] overflow-y-auto p-2">
            {q.trim().length < 2 ? <li className="px-3 py-6 text-center text-sm text-muted-foreground">{t('Type at least two letters. You only see what you have access to.')}</li>
              : !busy && !res.length ? <li className="px-3 py-6 text-center text-sm text-muted-foreground">{t('No matches.')}</li>
                : res.map((r, i) => {
                  const I = ICON[r.type] ?? Building;
                  return (
                    <li key={r.type + r.id} role="option" aria-selected={i === active}>
                      <button onClick={() => go(r.href)} onMouseEnter={() => setActive(i)} className={cn('flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-md px-3 text-start', i === active && 'bg-surface-secondary')}>
                        <I className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{r.title}</span>{r.subtitle && <span className="block truncate text-xs text-muted-foreground">{t(r.subtitle.replace(/_/g, ' '))}</span>}</span>
                        <span className="text-xs text-muted-foreground">{t(LABEL[r.type] ?? r.type)}</span>
                      </button>
                    </li>
                  );
                })}
          </ul>
        </BDialog.Popup>
      </BDialog.Portal>
    </BDialog.Root>
  );
}

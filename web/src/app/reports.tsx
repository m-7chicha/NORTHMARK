import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, LayoutList } from 'lucide-react';
import { useT } from '../i18n';
import { cn } from '../design-system/cn';
import { Button, Dialog, Field, Select } from '../design-system/primitives';
import { RangeSwitch } from '../pages/ops/kit';
import { DEFS } from './report-defs';
import { NAV_ITEMS, navLabel, useNav } from './shell';
import { useSession } from './session';

/** Report sections this workspace has: its own sidebar modules that have a report definition (shop ≠ e-commerce ≠ SME). */
export function useReportSections() {
  const { can, mod } = useSession();
  const { groups, profile } = useNav();
  const keyOf = new Map(Object.entries(NAV_ITEMS).map(([k, v]) => [v, k]));
  return groups.flatMap((g) => g.items
    .filter((i) => (!i.perm || can(i.perm)) && (!i.module || mod(i.module)))
    .map((i) => ({ key: keyOf.get(i)!, label: navLabel(i, profile), group: g.group }))
    .filter((x) => x.key && DEFS[x.key]));
}

export function ReportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  const nav = useNavigate();
  const sections = useReportSections();
  const [scope, setScope] = useState<'whole' | 'section'>('whole');
  const [key, setKey] = useState('');
  const [sub, setSub] = useState('');
  const [period, setPeriod] = useState<'7' | '30' | '90'>('30');
  const def = DEFS[key];
  const parts = def ? Object.entries(def.parts) : [];
  const ok = scope === 'whole' || !!key;
  const go = () => {
    const q = new URLSearchParams({ scope: scope === 'whole' ? 'whole' : key, period, ...(scope === 'section' && sub ? { sub } : {}) });
    onOpenChange(false); nav(`/reports?${q}`);
  };
  const Choice = ({ value, icon: I, title, hint }: { value: 'whole' | 'section'; icon: typeof Building2; title: string; hint: string }) => (
    <button type="button" onClick={() => setScope(value)} aria-pressed={scope === value}
      className={cn('flex cursor-pointer items-start gap-3 rounded-lg border p-3.5 text-start transition-colors', scope === value ? 'border-teal bg-primary-soft' : 'border-border hover:bg-surface-secondary')}>
      <I className={cn('mt-0.5 size-5 shrink-0', scope === value ? 'text-teal' : 'text-muted-foreground')} aria-hidden />
      <span><span className="block text-sm font-semibold text-heading">{t(title)}</span><span className="block text-xs text-muted-foreground">{t(hint)}</span></span>
    </button>
  );
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t('Create a report')}
      footer={<><Button variant="ghost" onClick={() => onOpenChange(false)}>{t('Cancel')}</Button><Button variant="primary" disabled={!ok} onClick={go}>{t('Create report')}</Button></>}>
      <div className="grid gap-5">
        <div className="grid gap-2 sm:grid-cols-2">
          <Choice value="whole" icon={Building2} title="Whole business" hint="Key points only: decisions, figures, audit" />
          <Choice value="section" icon={LayoutList} title="One section" hint="A module or one of its tabs, in detail" />
        </div>
        {scope === 'section' && <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('Section')}><Select value={key} onChange={(e) => { setKey(e.target.value); setSub(''); }}>
            <option value="">{t('Choose…')}</option>
            {[...new Set(sections.map((s) => s.group))].map((g) => <optgroup key={g} label={t(g)}>{sections.filter((s) => s.group === g).map((s) => <option key={s.key} value={s.key}>{t(s.label)}</option>)}</optgroup>)}
          </Select></Field>
          {parts.length > 1 && <Field label={t('Tab')}><Select value={sub} onChange={(e) => setSub(e.target.value)}>
            <option value="">{t('Whole section')}</option>{parts.map(([k, p]) => <option key={k} value={k}>{t(p.label)}</option>)}
          </Select></Field>}
        </div>}
        <Field label={t('Period')}><div><RangeSwitch label="Period" value={period} onChange={setPeriod} options={[['7', '7 days'], ['30', '30 days'], ['90', '90 days']]} /></div></Field>
      </div>
    </Dialog>
  );
}

import { useState, type ComponentType } from 'react';
import { BadgeCheck, Bell, Check, CircleHelp, ClipboardList, Eye, Globe2, Target, ListChecks, MessageCircleQuestion, Search, ShieldAlert, Sprout, Tag, TrendingUp, X } from 'lucide-react';
import { useT } from '../../i18n';
import { useSession } from '../../app/session';

/**
 * A visual "what this page does for you" for shop owners: one sentence and three picture steps above the working page.
 * Few words, big icons.
 */
type Icon = ComponentType<{ className?: string }>;
type Section = 'assistant' | 'opportunities' | 'strategies' | 'risks' | 'market';

const JOB: Record<Section, { icon: Icon; title: string; line: string; steps: [Icon, string, string][] }> = {
  assistant: { icon: MessageCircleQuestion, title: 'Your helper for questions', line: 'Ask about your shop in your own words. It looks at what you recorded and answers simply.',
    steps: [[MessageCircleQuestion, 'You ask', 'Type or tap a question'], [ClipboardList, 'It checks', 'Your sales, stock and costs'], [BadgeCheck, 'You get an answer', 'Short, with what to do']] },
  opportunities: { icon: Sprout, title: 'Ideas to earn more', line: 'Ideas found in your own sales. Each one says how much you could gain.',
    steps: [[Search, 'We look', 'At your sales and stock'], [Target, 'You get an idea', 'With the money it can bring'], [Check, 'You choose', 'Try it or skip it']] },
  strategies: { icon: ListChecks, title: 'A simple plan for each idea', line: 'Turn an idea into small steps: what to do, who does it, and by when.',
    steps: [[Target, 'Pick an idea', 'From Ideas to earn more'], [ClipboardList, 'Make the steps', 'Small and clear'], [TrendingUp, 'See the result', 'Did sales go up?']] },
  risks: { icon: ShieldAlert, title: 'Warnings before you lose money', line: 'We watch your shop every day and warn you early: missing stock, price rises, unpaid bills.',
    steps: [[Eye, 'We watch', 'Every day'], [Bell, 'We warn you', 'Red, orange or green'], [Check, 'You act', 'One clear step']] },
  market: { icon: Globe2, title: 'What is happening around your shop', line: 'Prices in other shops, new competitors near you, and what people buy in each season.',
    steps: [[Search, 'You ask', 'About prices or competitors'], [Globe2, 'We search', 'Public websites only'], [Tag, 'You compare', 'With the source shown']] },
};

const Big = ({ icon: I }: { icon: Icon }) => (
  <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary-text"><I className="size-6" aria-hidden /></span>
);

export function SectionGuide({ section }: { section: Section }) {
  const t = useT();
  const { ws } = useSession();
  const key = `guide.hidden.${section}`;
  // Collapsed by default: the working page comes first; the guide opens on request.
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(key) !== '0'; } catch { return true; } });
  if (ws.workspace?.profile !== 'shop') return null;
  const set = (v: boolean) => { setHidden(v); try { localStorage.setItem(key, v ? '1' : '0'); } catch { /* storage unavailable */ } };
  const j = JOB[section];
  if (hidden) return (
    <button onClick={() => set(false)} className="mb-4 inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-md px-2 text-[0.8125rem] font-medium text-muted-foreground hover:bg-surface-secondary hover:text-heading">
      <CircleHelp className="size-4" aria-hidden />{t('How this page works')}
    </button>
  );
  return (
    <section aria-label={t('How this page helps you')} className="mb-6 grid gap-4 rounded-lg border border-border bg-surface p-5">
      <div className="flex items-start gap-4">
        <Big icon={j.icon} />
        <div className="min-w-0 flex-1"><h2 className="text-lg font-bold">{t(j.title)}</h2><p className="mt-1 max-w-[60ch] text-[0.9375rem] text-muted-foreground">{t(j.line)}</p></div>
        <button onClick={() => set(true)} className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-md text-muted-foreground hover:bg-surface-secondary hover:text-foreground" aria-label={t('Hide this guide')}><X className="size-4" /></button>
      </div>
      <ol className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {j.steps.map(([I, label, sub], n) => (
          <li key={label} className="flex items-center gap-3 rounded-lg bg-surface-secondary/60 p-3">
            <span className="relative grid size-11 shrink-0 place-items-center rounded-full bg-surface text-primary-text"><I className="size-5" aria-hidden />
              <span className="num absolute -end-1 -top-1 grid size-5 place-items-center rounded-full bg-primary text-[0.6875rem] font-bold text-primary-foreground">{n + 1}</span></span>
            <span className="grid"><span className="font-semibold">{t(label)}</span><span className="text-sm text-muted-foreground">{t(sub)}</span></span>
          </li>))}
      </ol>
    </section>
  );
}

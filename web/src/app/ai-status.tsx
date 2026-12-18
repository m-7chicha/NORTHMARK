import { Loader2, Sparkles } from 'lucide-react';
import { useT } from '../i18n';
import { cn } from '../design-system/cn';

/** Says where a suggestion came from: being written by the AI, written by the AI, or a quick built-in suggestion when the AI is busy. */
export function AiStatus({ loading, ok, className }: { loading: boolean; ok: boolean; className?: string }) {
  const t = useT();
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium', ok ? 'bg-primary-soft text-primary-text' : 'bg-surface-secondary text-muted-foreground', className)} aria-live="polite">
      {loading ? <><Loader2 className="size-3 animate-spin" aria-hidden />{t('AI is checking your data…')}</>
        : ok ? <><Sparkles className="size-3" aria-hidden />{t('Written by AI from your data')}</>
          : t('Quick suggestion · AI busy right now')}
    </span>
  );
}

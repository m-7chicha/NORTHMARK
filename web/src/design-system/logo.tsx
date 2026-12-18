/**
 * PROVISIONAL brand mark — a placeholder geometric construction, not a finalised logo.
 * Concept: a structured grid with a directional path of connected evidence nodes rising to a
 * Signal Lime growth node. Replace this component's SVG when the final vector logo exists.
 */
import { cn } from './cn';

export function LogoMark({ className, title = 'Growth Intelligence' }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-8 shrink-0', className)} role="img" aria-label={title}>
      <rect width="32" height="32" rx="8" fill="#153B3A" />
      <path d="M8 8v16M16 8v16M24 8v16M8 16h16" stroke="#2B5755" strokeWidth="1" />
      <path d="M8 22.5 13.5 17l4.5 2.5L24 10" fill="none" stroke="#E5EAE5" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="8" cy="22.5" r="2" fill="#167A73" stroke="#E5EAE5" strokeWidth="1.25" />
      <circle cx="13.5" cy="17" r="2" fill="#167A73" stroke="#E5EAE5" strokeWidth="1.25" />
      <circle cx="18" cy="19.5" r="2" fill="#167A73" stroke="#E5EAE5" strokeWidth="1.25" />
      <circle cx="24" cy="10" r="2.75" fill="#BFE66B" />
    </svg>
  );
}

export function Logo({ className, collapsed = false, tone = 'onDark' }: { className?: string; collapsed?: boolean; tone?: 'onDark' | 'onLight' }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark />
      {!collapsed && (
        <span className={cn('font-heading text-[0.9375rem] font-bold leading-none tracking-[-0.01em]', tone === 'onDark' ? 'text-[#f4f5ef]' : 'text-foreground')}>
          Growth<span className={tone === 'onDark' ? 'text-[#bfe66b]' : 'text-primary-text'}> Intelligence</span>
        </span>
      )}
    </span>
  );
}

/**
 * Northmark logo. Symbol: a geometric N inside a compass frame; the N's rising stroke ends in a
 * north point (direction, connected data path, upward momentum). Wordmark: NORTHMARK, Manrope Bold,
 * all caps, +0.04em tracking. Works alone as the app icon and as a horizontal lockup.
 */
import { cn } from './cn';

export function LogoMark({ className, title = 'Northmark' }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-8 shrink-0', className)} role="img" aria-label={title}>
      <rect width="32" height="32" rx="8" fill="#0B192C" />
      {/* compass ticks */}
      <path d="M16 3.5v2.5M16 26v2.5M3.5 16H6M26 16h2.5" stroke="#1E3A5F" strokeWidth="1.5" strokeLinecap="round" />
      {/* N: two uprights joined by the rising diagonal */}
      <path d="M10 23V11l12 12V11" fill="none" stroke="#F7F9FA" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" />
      {/* north point */}
      <path d="M22 5.5 24.5 10h-5Z" fill="#0D9488" />
      <circle cx="10" cy="23" r="1.6" fill="#38BDF8" />
    </svg>
  );
}

export function Logo({ className, collapsed = false, tone = 'onLight' }: { className?: string; collapsed?: boolean; tone?: 'onDark' | 'onLight' }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark />
      {!collapsed && (
        <span className={cn('font-heading text-[0.9375rem] font-bold uppercase leading-none tracking-[0.04em]', tone === 'onDark' ? 'text-[#F7F9FA]' : 'text-heading')}>
          Northmark
        </span>
      )}
    </span>
  );
}

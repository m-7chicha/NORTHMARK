/**
 * Core components (shadcn/ui pattern: owned by the project, built on Base UI primitives,
 * styled only with semantic tokens). Variants are documented in design-system/README.md and
 * rendered live on the /design catalog page.
 */
import { forwardRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Dialog as BDialog } from '@base-ui/react/dialog';
import { Menu as BMenu } from '@base-ui/react/menu';
import { Tabs as BTabs } from '@base-ui/react/tabs';
import { Tooltip as BTooltip } from '@base-ui/react/tooltip';
import { Collapsible } from '@base-ui/react/collapsible';
import { Switch as BSwitch } from '@base-ui/react/switch';
import { AlertTriangle, Check, ChevronDown, CircleAlert, CircleCheck, Info, Loader2, OctagonAlert, X } from 'lucide-react';
import { cn } from './cn';

// ───────────────────────── Button ─────────────────────────
export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-[background-color,border-color,color,box-shadow] duration-150 ease-out-quint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0 cursor-pointer select-none',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-primary-foreground hover:bg-primary-hover shadow-sm',
        secondary: 'border border-border bg-surface text-foreground hover:bg-surface-secondary hover:border-input',
        ghost: 'text-foreground hover:bg-surface-secondary',
        subtle: 'bg-primary-soft text-primary-text hover:bg-primary-soft/70',
        danger: 'bg-critical-strong text-white hover:bg-critical-strong/90',
        'danger-outline': 'border border-critical/50 text-critical-text hover:bg-critical-tint',
        growth: 'bg-accent text-accent-foreground hover:brightness-95 shadow-sm',
        link: 'text-primary-text underline-offset-4 hover:underline px-0 h-auto',
      },
      size: { sm: 'h-8 px-3 text-[0.8125rem]', md: 'h-10 px-4', lg: 'h-11 px-5 text-[0.9375rem]', icon: 'size-10', 'icon-sm': 'size-8' },
    },
    defaultVariants: { variant: 'secondary', size: 'md' },
  },
);
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> { loading?: boolean }
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, loading, children, disabled, type = 'button', ...p }, ref) => (
  <button ref={ref} type={type} className={cn(buttonVariants({ variant, size }), className)} disabled={disabled || loading} aria-busy={loading || undefined} {...p}>
    {loading && <Loader2 className="animate-spin" aria-hidden />}
    {children}
  </button>
));
Button.displayName = 'Button';

// ───────────────────────── Form controls ─────────────────────────
const control = 'w-full rounded-md border border-input bg-surface px-3 text-sm text-foreground placeholder:text-muted-foreground transition-colors duration-150 hover:border-foreground/40 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring focus-visible:border-ring aria-[invalid=true]:border-critical disabled:opacity-60 disabled:cursor-not-allowed';
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => <input ref={ref} className={cn(control, 'h-10', className)} {...p} />);
Input.displayName = 'Input';
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => <textarea ref={ref} className={cn(control, 'min-h-24 py-2 leading-relaxed', className)} {...p} />);
Textarea.displayName = 'Textarea';
/** Native select: fully accessible, correct on mobile, consistent with the input vocabulary. */
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(({ className, children, ...p }, ref) => (
  <div className="relative">
    <select ref={ref} className={cn(control, 'h-10 appearance-none pe-9', className)} {...p}>{children}</select>
    <ChevronDown className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
  </div>
));
Select.displayName = 'Select';

export function Field({ label, hint, error, children, required, className }: { label: ReactNode; hint?: ReactNode; error?: string; children: ReactNode; required?: boolean; className?: string }) {
  return (
    <label className={cn('grid gap-1.5', className)}>
      <span className="text-sm font-medium text-foreground">{label}{required && <span className="text-critical-text" aria-hidden> *</span>}</span>
      {children}
      {hint && !error && <span className="text-[0.8125rem] text-muted-foreground">{hint}</span>}
      {error && <span className="flex items-center gap-1.5 text-[0.8125rem] font-medium text-critical-text" role="alert"><CircleAlert className="size-3.5" aria-hidden />{error}</span>}
    </label>
  );
}

export function Checkbox({ label, description, className, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode; description?: ReactNode }) {
  return (
    <label className={cn('flex min-h-11 cursor-pointer items-start gap-3 py-2', p.disabled && 'cursor-not-allowed opacity-60', className)}>
      <input type="checkbox" className="mt-0.5 size-4.5 shrink-0 cursor-pointer accent-[var(--primary)]" {...p} />
      <span className="grid gap-0.5"><span className="text-sm text-foreground">{label}</span>{description && <span className="text-[0.8125rem] text-muted-foreground">{description}</span>}</span>
    </label>
  );
}

export function Switch({ checked, onCheckedChange, label, description, disabled }: { checked: boolean; onCheckedChange: (v: boolean) => void; label: ReactNode; description?: ReactNode; disabled?: boolean }) {
  return (
    <label className={cn('flex min-h-11 items-center justify-between gap-4 py-2', disabled && 'opacity-60')}>
      <span className="grid gap-0.5"><span className="text-sm font-medium text-foreground">{label}</span>{description && <span className="text-[0.8125rem] text-muted-foreground">{description}</span>}</span>
      <BSwitch.Root checked={checked} onCheckedChange={onCheckedChange} disabled={disabled}
        className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-transparent bg-input transition-colors duration-200 data-[checked]:bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
        <BSwitch.Thumb className="block size-5 rounded-full bg-white shadow-sm transition-transform duration-200 ease-out-quint translate-x-0.5 rtl:-translate-x-0.5 data-[checked]:translate-x-[22px] rtl:data-[checked]:-translate-x-[22px]" />
      </BSwitch.Root>
    </label>
  );
}

// ───────────────────────── Surfaces ─────────────────────────
export function Card({ className, children, as: As = 'section', ...p }: { className?: string; children: ReactNode; as?: 'section' | 'div' | 'article' } & Record<string, unknown>) {
  return <As className={cn('rounded-lg border border-border bg-surface shadow-sm', className)} {...p}>{children}</As>;
}
export function CardHeader({ title, description, actions, className, icon }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; className?: string; icon?: ReactNode }) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-3 px-5 pt-5', className)}>
      <div className="flex min-w-0 items-start gap-3">
        {icon && <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-md bg-primary-soft text-primary-text [&_svg]:size-4">{icon}</span>}
        <div className="min-w-0"><h2 className="text-base font-semibold leading-snug">{title}</h2>{description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}</div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
export const CardBody = ({ className, children }: { className?: string; children: ReactNode }) => <div className={cn('p-5', className)}>{children}</div>;

// ───────────────────────── Status ─────────────────────────
export type Tone = 'success' | 'warning' | 'critical' | 'info' | 'neutral' | 'primary' | 'growth';
const toneClass: Record<Tone, string> = {
  success: 'bg-success-tint text-success-text', warning: 'bg-warning-tint text-warning-text', critical: 'bg-critical-tint text-critical-text',
  info: 'bg-info-tint text-info-text', neutral: 'bg-neutral-tint text-neutral-text', primary: 'bg-primary-soft text-primary-text', growth: 'bg-accent-soft text-foreground',
};
const toneIcon: Partial<Record<Tone, typeof Check>> = { success: CircleCheck, warning: AlertTriangle, critical: OctagonAlert, info: Info };
/** Status is never colour alone: every badge carries text, and state badges carry an icon. */
export function Badge({ tone = 'neutral', children, icon = true, className }: { tone?: Tone; children: ReactNode; icon?: boolean; className?: string }) {
  const I = icon ? toneIcon[tone] : undefined;
  return (
    <span className={cn('inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-xs font-medium', toneClass[tone], className)}>
      {I && <I className="size-3.5" aria-hidden />}
      {tone === 'growth' && <span className="size-1.5 rounded-full bg-[var(--chart-3)]" aria-hidden />}
      {children}
    </span>
  );
}

export function Alert({ tone = 'info', title, children, action, className }: { tone?: Exclude<Tone, 'primary' | 'growth'>; title?: ReactNode; children?: ReactNode; action?: ReactNode; className?: string }) {
  const I = toneIcon[tone] ?? Info;
  return (
    <div role={tone === 'critical' ? 'alert' : 'status'} className={cn('flex gap-3 rounded-lg border px-4 py-3', toneClass[tone], tone === 'neutral' ? 'border-border' : 'border-current/15', className)}>
      <I className="mt-0.5 size-4.5 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1 text-sm">{title && <p className="font-semibold">{title}</p>}{children && <div className={cn(title && 'mt-0.5', 'text-foreground/85 dark:text-foreground/90')}>{children}</div>}</div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  );
}

export const Skeleton = ({ className, style }: { className?: string; style?: React.CSSProperties }) => <div className={cn('animate-pulse rounded-md bg-surface-secondary', className)} style={style} aria-hidden />;
export const Spinner = ({ className, label = 'Loading' }: { className?: string; label?: string }) => <Loader2 className={cn('size-4 animate-spin text-muted-foreground', className)} aria-label={label} />;
export const Separator = ({ className }: { className?: string }) => <hr className={cn('border-0 border-t border-border', className)} />;

export function Progress({ value, label, tone = 'primary' }: { value: number; label: string; tone?: 'primary' | 'growth' | 'warning' | 'critical' }) {
  const fill = { primary: 'bg-primary', growth: 'bg-[var(--chart-3)]', warning: 'bg-warning', critical: 'bg-critical' }[tone];
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100} className="h-2 w-full overflow-hidden rounded-full bg-surface-secondary">
      <div className={cn('h-full rounded-full transition-[width] duration-300 ease-out-quint', fill)} style={{ inlineSize: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

// ───────────────────────── Overlays ─────────────────────────
export function Dialog({ open, onOpenChange, title, description, children, footer, size = 'md' }: { open: boolean; onOpenChange: (o: boolean) => void; title: ReactNode; description?: ReactNode; children: ReactNode; footer?: ReactNode; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <BDialog.Root open={open} onOpenChange={onOpenChange}>
      <BDialog.Portal>
        <BDialog.Backdrop className="fixed inset-0 z-50 bg-[#101d1c]/45 transition-opacity duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <BDialog.Popup className={cn('fixed start-1/2 top-1/2 z-50 flex max-h-[min(88vh,860px)] w-[calc(100vw-2rem)] -translate-x-1/2 rtl:translate-x-1/2 -translate-y-1/2 flex-col rounded-xl border border-border bg-surface-raised shadow-lg outline-none transition-[opacity,transform] duration-200 ease-out-quint data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0 data-[starting-style]:scale-[0.98] data-[starting-style]:opacity-0',
          { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl' }[size])}>
          <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-4">
            <div><BDialog.Title className="font-heading text-lg font-semibold">{title}</BDialog.Title>{description && <BDialog.Description className="mt-1 text-sm text-muted-foreground">{description}</BDialog.Description>}</div>
            <BDialog.Close className={cn(buttonVariants({ variant: 'ghost', size: 'icon-sm' }), '-me-2')} aria-label="Close"><X /></BDialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
          {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-border px-6 py-4">{footer}</div>}
        </BDialog.Popup>
      </BDialog.Portal>
    </BDialog.Root>
  );
}

/** Side drawer for detail and editing without leaving the list (slides from the inline end; flips in RTL). */
export function Drawer({ open, onOpenChange, title, description, children, footer }: { open: boolean; onOpenChange: (o: boolean) => void; title: ReactNode; description?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <BDialog.Root open={open} onOpenChange={onOpenChange}>
      <BDialog.Portal>
        <BDialog.Backdrop className="fixed inset-0 z-50 bg-[#101d1c]/40 transition-opacity duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <BDialog.Popup className="fixed inset-y-0 end-0 z-50 flex w-full max-w-lg flex-col border-s border-border bg-surface-raised shadow-lg outline-none transition-transform duration-200 ease-out-quint data-[ending-style]:translate-x-full data-[starting-style]:translate-x-full rtl:data-[ending-style]:-translate-x-full rtl:data-[starting-style]:-translate-x-full">
          <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-4">
            <div><BDialog.Title className="font-heading text-lg font-semibold">{title}</BDialog.Title>{description && <BDialog.Description className="mt-1 text-sm text-muted-foreground">{description}</BDialog.Description>}</div>
            <BDialog.Close className={cn(buttonVariants({ variant: 'ghost', size: 'icon-sm' }), '-me-2')} aria-label="Close"><X /></BDialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
          {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-border px-6 py-4">{footer}</div>}
        </BDialog.Popup>
      </BDialog.Portal>
    </BDialog.Root>
  );
}

export interface MenuItem { label: ReactNode; onSelect: () => void; icon?: ReactNode; danger?: boolean; disabled?: boolean }
export function Menu({ trigger, items, align = 'end', label }: { trigger: ReactNode; items: (MenuItem | 'separator')[]; align?: 'start' | 'end'; label: string }) {
  return (
    <BMenu.Root>
      <BMenu.Trigger aria-label={label} className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'h-10 data-[popup-open]:bg-surface-secondary')}>{trigger}</BMenu.Trigger>
      <BMenu.Portal>
        <BMenu.Positioner sideOffset={6} align={align} className="z-50">
          <BMenu.Popup className="min-w-52 rounded-lg border border-border bg-surface-raised p-1 shadow-lg outline-none transition-[opacity,transform] duration-150 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0">
            {items.map((it, i) => it === 'separator' ? <BMenu.Separator key={i} className="my-1 h-px bg-border" /> : (
              <BMenu.Item key={i} disabled={it.disabled} onClick={it.onSelect}
                className={cn('flex min-h-10 cursor-pointer items-center gap-2.5 rounded-md px-3 text-sm outline-none data-[highlighted]:bg-surface-secondary data-[disabled]:opacity-50 [&_svg]:size-4 [&_svg]:text-muted-foreground', it.danger && 'text-critical-text [&_svg]:text-critical-text')}>
                {it.icon}{it.label}
              </BMenu.Item>
            ))}
          </BMenu.Popup>
        </BMenu.Positioner>
      </BMenu.Portal>
    </BMenu.Root>
  );
}

export const TooltipProvider = BTooltip.Provider;
export function Tooltip({ content, children }: { content: ReactNode; children: ReactNode }) {
  return (
    <BTooltip.Root>
      <BTooltip.Trigger render={<span className="inline-flex" />}>{children}</BTooltip.Trigger>
      <BTooltip.Portal>
        <BTooltip.Positioner sideOffset={6} className="z-50">
          <BTooltip.Popup className="max-w-64 rounded-md bg-deep px-2.5 py-1.5 text-xs leading-snug text-[#f4f5ef] shadow-md transition-opacity duration-150 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0">{content}</BTooltip.Popup>
        </BTooltip.Positioner>
      </BTooltip.Portal>
    </BTooltip.Root>
  );
}

// ───────────────────────── Navigation within a page ─────────────────────────
export function Tabs({ value, onValueChange, items, className }: { value: string; onValueChange: (v: string) => void; items: { value: string; label: ReactNode; count?: number }[]; className?: string }) {
  return (
    <BTabs.Root value={value} onValueChange={(v) => onValueChange(String(v))} className={className}>
      <BTabs.List className="relative flex gap-1 overflow-x-auto border-b border-border [scrollbar-width:none]">
        {items.map((it) => (
          <BTabs.Tab key={it.value} value={it.value}
            className="relative -mb-px flex h-11 shrink-0 cursor-pointer items-center gap-2 border-b-2 border-transparent px-3 text-sm font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground aria-selected:border-primary aria-selected:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
            {it.label}
            {it.count !== undefined && it.count > 0 && <span className="num rounded-full bg-surface-secondary px-1.5 text-xs text-muted-foreground">{it.count}</span>}
          </BTabs.Tab>
        ))}
      </BTabs.List>
    </BTabs.Root>
  );
}

/** Progressive disclosure for advanced controls ("Advanced settings", "Technical details"). */
export function Disclosure({ title, children, defaultOpen = false, description }: { title: ReactNode; children: ReactNode; defaultOpen?: boolean; description?: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Collapsible.Root open={open} onOpenChange={setOpen} className="rounded-lg border border-border">
      <Collapsible.Trigger className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-4 py-2.5 text-start hover:bg-surface-secondary focus-visible:outline-2 focus-visible:outline-ring">
        <span><span className="text-sm font-medium">{title}</span>{description && <span className="block text-[0.8125rem] text-muted-foreground">{description}</span>}</span>
        <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform duration-200', open && 'rotate-180')} aria-hidden />
      </Collapsible.Trigger>
      <Collapsible.Panel className="border-t border-border px-4 py-4">{children}</Collapsible.Panel>
    </Collapsible.Root>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded border border-border bg-surface-secondary px-1.5 font-sans text-[0.6875rem] text-muted-foreground">{children}</kbd>;
}

/** Key–value list for details panels. */
export function Details({ items, className }: { items: [ReactNode, ReactNode][]; className?: string }) {
  return (
    <dl className={cn('grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-[minmax(9rem,auto)_1fr]', className)}>
      {items.map(([k, v], i) => (
        <div key={i} className="contents"><dt className="text-[0.8125rem] text-muted-foreground sm:pt-px">{k}</dt><dd className="min-w-0 text-sm text-foreground">{v ?? '—'}</dd></div>
      ))}
    </dl>
  );
}

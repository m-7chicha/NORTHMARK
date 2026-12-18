/**
 * Core components. Interactive controls are Astryx components (themed by design-system/theme.ts);
 * this file keeps the project's own props so pages stay unchanged. Native form controls stay native
 * so react-hook-form `register()` keeps working; they are styled to the same Northmark vocabulary.
 */
import { createContext, forwardRef, isValidElement, useContext, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Button as AButton } from '@astryxdesign/core/Button';
import { Badge as ABadge } from '@astryxdesign/core/Badge';
import { Dialog as ADialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Drawer as ADrawer, DrawerHeader } from '@astryxdesign/core/Drawer';
import { DropdownMenu, type DropdownMenuOption } from '@astryxdesign/core/DropdownMenu';
import { Tooltip as ATooltip } from '@astryxdesign/core/Tooltip';
import { TabList, Tab } from '@astryxdesign/core/TabList';
import { Switch as ASwitch } from '@astryxdesign/core/Switch';
import { Spinner as ASpinner } from '@astryxdesign/core/Spinner';
import { ProgressBar } from '@astryxdesign/core/ProgressBar';
import { Collapsible } from '@base-ui/react/collapsible';
import { AlertTriangle, ChevronDown, CircleAlert, CircleCheck, Info, OctagonAlert } from 'lucide-react';
import { useSession } from '../app/session';
import { cn } from './cn';

/** Plain text of a React node: accessible labels for Astryx controls whose visible content is rich. */
export function textOf(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).filter(Boolean).join(' ').trim();
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return '';
}

/** Explanations (header descriptions) show only in the advanced view: the simple view is figures, labels and actions. */
export function useExplain() { return !!useSession()?.advanced; }
/** An explanatory line: rendered only in the advanced view. */
export function Hint({ children, className }: { children: ReactNode; className?: string }) {
  return useExplain() ? <p className={cn('text-xs text-muted-foreground', className)}>{children}</p> : null;
}

// ───────────────────────── Button ─────────────────────────
/** For links styled as buttons (`<Link className={buttonVariants(...)}>`). Matches the Astryx Button. */
export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium no-underline transition-[background-color,border-color,color] duration-150 ease-out-quint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0 cursor-pointer select-none',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-primary-foreground hover:bg-primary-hover',
        secondary: 'border border-border-strong bg-surface text-foreground hover:bg-surface-secondary',
        ghost: 'text-foreground hover:bg-surface-secondary',
        subtle: 'bg-primary-soft text-primary-text hover:bg-primary-soft/70',
        danger: 'bg-critical-strong text-white hover:bg-critical-strong/90',
        'danger-outline': 'border border-critical/50 text-critical-text hover:bg-critical-tint',
        growth: 'bg-primary text-primary-foreground hover:bg-primary-hover',
        link: 'text-primary-text underline-offset-4 hover:underline px-0 h-auto',
      },
      size: { sm: 'h-8 px-3 text-[0.8125rem]', md: 'h-9 px-3.5', lg: 'h-10 px-4', icon: 'size-9', 'icon-sm': 'size-8' },
    },
    defaultVariants: { variant: 'secondary', size: 'md' },
  },
);

type Variant = NonNullable<VariantProps<typeof buttonVariants>['variant']>;
const A_VARIANT: Record<Variant, 'primary' | 'secondary' | 'ghost' | 'destructive'> = {
  primary: 'primary', growth: 'primary', secondary: 'secondary', subtle: 'secondary', ghost: 'ghost', danger: 'destructive', 'danger-outline': 'secondary', link: 'ghost',
};
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> { loading?: boolean }
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, loading, children, disabled, type = 'button', ...p }, ref) => {
  const v = variant ?? 'secondary';
  if (v === 'link') {
    return <button ref={ref} type={type} className={cn(buttonVariants({ variant: 'link' }), className)} disabled={disabled || loading} {...p}>{children}</button>;
  }
  const iconOnly = size === 'icon' || size === 'icon-sm';
  const label = (p['aria-label'] as string | undefined) || textOf(children) || 'Button';
  const { onClick, ...rest } = p;
  return (
    <AButton
      ref={ref}
      label={label}
      variant={A_VARIANT[v]}
      size={size === 'sm' || size === 'icon-sm' ? 'sm' : size === 'lg' ? 'lg' : 'md'}
      type={type as 'button' | 'submit' | 'reset'}
      isDisabled={disabled}
      isLoading={loading}
      isIconOnly={iconOnly}
      icon={iconOnly ? children : undefined}
      onClick={onClick as never}
      className={cn('[&_svg]:size-4 [&_svg]:shrink-0', v === 'subtle' && 'text-primary-text', v === 'danger-outline' && 'text-critical-text', className)}
      {...(rest as object)}
    >
      {iconOnly ? undefined : <span className="inline-flex items-center gap-2">{children}</span>}
    </AButton>
  );
});
Button.displayName = 'Button';

// ───────────────────────── Form controls ─────────────────────────
const control = 'w-full rounded-md border border-input bg-surface px-3 text-sm text-foreground placeholder:text-muted-foreground transition-colors duration-150 hover:border-foreground/40 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring focus-visible:border-ring aria-[invalid=true]:border-critical disabled:opacity-60 disabled:cursor-not-allowed';
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => <input ref={ref} className={cn(control, 'h-9', className)} {...p} />);
Input.displayName = 'Input';
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => <textarea ref={ref} className={cn(control, 'min-h-24 py-2 leading-relaxed', className)} {...p} />);
Textarea.displayName = 'Textarea';
/** Native select: fully accessible, correct on mobile, consistent with the input vocabulary. */
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(({ className, children, ...p }, ref) => (
  <div className="relative">
    <select ref={ref} className={cn(control, 'h-9 appearance-none pe-9', className)} {...p}>{children}</select>
    <ChevronDown className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
  </div>
));
Select.displayName = 'Select';

export function Field({ label, hint, error, children, required, className }: { label: ReactNode; hint?: ReactNode; error?: string; children: ReactNode; required?: boolean; className?: string }) {
  return (
    <label className={cn('grid gap-1.5', className)}>
      <span className="text-[0.8125rem] font-medium text-foreground">{label}{required && <span className="text-critical-text" aria-hidden> *</span>}</span>
      {children}
      {hint && !error && <span className="text-xs text-muted-foreground">{hint}</span>}
      {error && <span className="flex items-center gap-1.5 text-xs font-medium text-critical-text" role="alert"><CircleAlert className="size-3.5" aria-hidden />{error}</span>}
    </label>
  );
}

export function Checkbox({ label, description, className, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode; description?: ReactNode }) {
  return (
    <label className={cn('flex min-h-10 cursor-pointer items-start gap-3 py-2', p.disabled && 'cursor-not-allowed opacity-60', className)}>
      <input type="checkbox" className="mt-0.5 size-4 shrink-0 cursor-pointer accent-[var(--primary)]" {...p} />
      <span className="grid gap-0.5"><span className="text-sm text-foreground">{label}</span>{description && <span className="text-xs text-muted-foreground">{description}</span>}</span>
    </label>
  );
}

export function Switch({ checked, onCheckedChange, label, description, disabled }: { checked: boolean; onCheckedChange: (v: boolean) => void; label: ReactNode; description?: ReactNode; disabled?: boolean }) {
  return (
    <div className="py-2">
      <ASwitch value={checked} onChange={(v) => onCheckedChange(v)} label={textOf(label)} description={description ? textOf(description) : undefined}
        isDisabled={disabled} labelPosition="start" labelSpacing="spread" width="100%" />
    </div>
  );
}

// ───────────────────────── Surfaces ─────────────────────────
export type Tone = 'success' | 'warning' | 'critical' | 'info' | 'neutral' | 'primary' | 'growth';
/** Signal edge: a coloured inline-start border the eye can scan down a column without reading. */
const edge: Partial<Record<Tone, string>> = {
  critical: 'border-s-[3px] border-s-critical', warning: 'border-s-[3px] border-s-warning', success: 'border-s-[3px] border-s-success',
  info: 'border-s-[3px] border-s-info', growth: 'border-s-[3px] border-s-teal', primary: 'border-s-[3px] border-s-teal',
};
/** True inside a Card: figure blocks (Stat, KpiCard) render flat there, so boxes never nest inside boxes. */
const InCard = createContext(false);
export const useInCard = () => useContext(InCard);
export function Card({ className, children, as: As = 'section', tone, ...p }: { className?: string; children: ReactNode; as?: 'section' | 'div' | 'article'; tone?: Tone } & Record<string, unknown>) {
  return <As className={cn('rounded-lg border border-border bg-surface', tone && edge[tone], className)} {...p}><InCard.Provider value>{children}</InCard.Provider></As>;
}
export function CardHeader({ title, description, actions, className, icon }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; className?: string; icon?: ReactNode }) {
  const explain = useExplain();
  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-3 px-5 pt-4', className)}>
      <div className="flex min-w-0 items-center gap-2.5">
        {icon && <span className="grid size-7 shrink-0 place-items-center rounded-md bg-surface-secondary text-heading [&_svg]:size-4">{icon}</span>}
        <div className="min-w-0"><h2 className="text-[0.9375rem] font-semibold leading-snug">{title}</h2>{description && explain && <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">{description}</p>}</div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
export const CardBody = ({ className, children }: { className?: string; children: ReactNode }) => <div className={cn('p-5', className)}>{children}</div>;

// ───────────────────────── Status ─────────────────────────
/** Only critical is a solid fill: in a table of statuses, red is the one thing the eye lands on. Everything else is a soft tint. */
const A_BADGE: Record<Tone, 'error' | 'orange' | 'green' | 'cyan' | 'neutral' | 'teal'> = {
  critical: 'error', warning: 'orange', success: 'green', info: 'cyan', neutral: 'neutral', primary: 'teal', growth: 'green',
};
const toneIcon: Partial<Record<Tone, typeof Info>> = { success: CircleCheck, warning: AlertTriangle, critical: OctagonAlert, info: Info };
/** Status is never colour alone: every badge carries text, and state badges carry an icon. */
export function Badge({ tone = 'neutral', children, icon = true, className }: { tone?: Tone; children: ReactNode; icon?: boolean; className?: string }) {
  const I = icon ? toneIcon[tone] : undefined;
  return <ABadge variant={A_BADGE[tone]} label={children} icon={I ? <I className="size-3.5" aria-hidden /> : undefined} className={cn('shrink-0', className)} />;
}

const toneClass: Record<Exclude<Tone, 'primary' | 'growth'>, string> = {
  success: 'bg-success-tint text-success-text border-s-success', warning: 'bg-warning-tint text-warning-text border-s-warning', critical: 'bg-critical-tint text-critical-text border-s-critical',
  info: 'bg-info-tint text-info-text border-s-info', neutral: 'bg-neutral-tint text-neutral-text border-s-neutral',
};
export function Alert({ tone = 'info', title, children, action, className }: { tone?: Exclude<Tone, 'primary' | 'growth'>; title?: ReactNode; children?: ReactNode; action?: ReactNode; className?: string }) {
  const I = toneIcon[tone] ?? Info;
  return (
    <div role={tone === 'critical' ? 'alert' : 'status'} className={cn('flex gap-3 rounded-md border-s-[3px] px-4 py-3', toneClass[tone], className)}>
      <I className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1 text-sm">{title && <p className="font-semibold">{title}</p>}{children && <div className={cn(title && 'mt-0.5', 'text-foreground/85 dark:text-foreground/90')}>{children}</div>}</div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  );
}

export const Skeleton = ({ className, style }: { className?: string; style?: React.CSSProperties }) => <div className={cn('animate-pulse rounded-md bg-surface-secondary', className)} style={style} aria-hidden />;
export const Spinner = ({ className, label = 'Loading' }: { className?: string; label?: string }) => <ASpinner size="sm" aria-label={label} className={className} />;
export const Separator = ({ className }: { className?: string }) => <hr className={cn('border-0 border-t border-border', className)} />;

export function Progress({ value, label, tone = 'primary' }: { value: number; label: string; tone?: 'primary' | 'growth' | 'warning' | 'critical' }) {
  const variant = ({ primary: 'accent', growth: 'success', warning: 'warning', critical: 'error' } as const)[tone];
  return <ProgressBar label={label} isLabelHidden value={Math.max(0, Math.min(100, value))} variant={variant} />;
}

// ───────────────────────── Overlays ─────────────────────────
export function Dialog({ open, onOpenChange, title, description, children, footer, size = 'md' }: { open: boolean; onOpenChange: (o: boolean) => void; title: ReactNode; description?: ReactNode; children: ReactNode; footer?: ReactNode; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <ADialog isOpen={open} onOpenChange={onOpenChange} width={{ sm: 448, md: 576, lg: 768 }[size]} maxHeight="min(88dvh, 860px)" padding={0} purpose={footer ? 'form' : 'info'}>
      <div className="flex max-h-[inherit] flex-col">
        <div className="border-b border-border px-6 py-4"><DialogHeader title={title} subtitle={description} onOpenChange={onOpenChange} /></div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-border px-6 py-4">{footer}</div>}
      </div>
    </ADialog>
  );
}

/** Side drawer for detail and editing without leaving the list (slides from the inline end; flips in RTL). */
export function Drawer({ open, onOpenChange, title, description, children, footer }: { open: boolean; onOpenChange: (o: boolean) => void; title: ReactNode; description?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <ADrawer isOpen={open} onOpenChange={onOpenChange} label={textOf(title) || 'Details'} width={512} padding={0}>
      <div className="flex h-full flex-col">
        <div className="border-b border-border px-6 py-4"><DrawerHeader title={title} subtitle={description} onOpenChange={onOpenChange} /></div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-border px-6 py-4">{footer}</div>}
      </div>
    </ADrawer>
  );
}

export interface MenuItem { label: ReactNode; onSelect: () => void; icon?: ReactNode; danger?: boolean; disabled?: boolean }
/** `asButton` gives the trigger the secondary-button look (for menus of secondary actions next to a primary button). */
export function Menu({ trigger, items, align = 'end', label, asButton }: { trigger: ReactNode; items: (MenuItem | 'separator')[]; align?: 'start' | 'end'; label: string; asButton?: boolean }) {
  const options: DropdownMenuOption[] = items.map((it) => it === 'separator' ? { type: 'divider' as const } : {
    label: it.label, icon: it.icon, onClick: () => it.onSelect(), isDisabled: it.disabled, variant: it.danger ? 'destructive' as const : 'default' as const,
  });
  return (
    <DropdownMenu items={options} alignment={align} menuWidth={220} menuMaxHeight={520}
      renderTrigger={(tp) => (
        <button type="button" {...tp} aria-label={label}
          className={asButton ? buttonVariants({ variant: 'secondary' }) : 'inline-flex h-9 min-w-0 cursor-pointer items-center gap-2 rounded-md px-2 text-sm text-foreground hover:bg-surface-secondary aria-expanded:bg-surface-secondary focus-visible:outline-2 focus-visible:outline-ring'}>
          {trigger}
        </button>
      )} />
  );
}

/** Astryx tooltips need no provider; kept so the app root stays unchanged. */
export const TooltipProvider = ({ children }: { children: ReactNode; delay?: number }) => <>{children}</>;
export function Tooltip({ content, children }: { content: ReactNode; children: ReactNode }) {
  return <ATooltip content={content} placement="end"><span className="inline-flex">{children}</span></ATooltip>;
}

// ───────────────────────── Navigation within a page ─────────────────────────
export function Tabs({ value, onValueChange, items, className }: { value: string; onValueChange: (v: string) => void; items: { value: string; label: ReactNode; count?: number }[]; className?: string }) {
  return (
    <div className={className}>
      <TabList value={value} onChange={onValueChange} hasDivider edge="outsetStart">
        {items.map((it) => (
          <Tab key={it.value} value={it.value} label={textOf(it.label)}
            endContent={it.count !== undefined && it.count > 0 ? <span className="num rounded-full bg-surface-secondary px-1.5 text-xs font-semibold text-muted-foreground">{it.count}</span> : undefined} />
        ))}
      </TabList>
    </div>
  );
}

/** Progressive disclosure for advanced controls ("Advanced settings", "Technical details"). */
export function Disclosure({ title, children, defaultOpen = false, description }: { title: ReactNode; children: ReactNode; defaultOpen?: boolean; description?: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  if (!useExplain()) description = undefined;
  return (
    <Collapsible.Root open={open} onOpenChange={setOpen} className="rounded-md border border-border">
      <Collapsible.Trigger className="flex min-h-10 w-full cursor-pointer items-center justify-between gap-3 rounded-md px-4 py-2 text-start hover:bg-surface-secondary focus-visible:outline-2 focus-visible:outline-ring">
        <span><span className="text-sm font-medium">{title}</span>{description && <span className="block text-xs text-muted-foreground">{description}</span>}</span>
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
    <dl className={cn('grid grid-cols-1 gap-x-6 gap-y-2.5 sm:grid-cols-[minmax(9rem,auto)_1fr]', className)}>
      {items.map(([k, v], i) => (
        <div key={i} className="contents"><dt className="text-[0.8125rem] text-muted-foreground sm:pt-px">{k}</dt><dd className="min-w-0 text-sm text-foreground">{v ?? '—'}</dd></div>
      ))}
    </dl>
  );
}

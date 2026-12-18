import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Popover } from '@base-ui/react/popover';
import { Bell, CheckCheck, FileText, Lightbulb, ShieldAlert, Truck, Wallet } from 'lucide-react';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { cn } from '../design-system/cn';
import { buttonVariants } from '../design-system/primitives';
import { useSession } from './session';

const ICON: Record<string, typeof Bell> = { risk: ShieldAlert, opportunity: Lightbulb, file: FileText, delivery: Truck, money: Wallet };
const TONE: Record<string, string> = { critical: 'bg-critical-tint text-critical-text', warning: 'bg-warning-tint text-warning-text', info: 'bg-primary-soft text-primary-text', success: 'bg-success-tint text-success-text' };

function useAgo() {
  const { prefs } = useSession();
  const rtf = new Intl.RelativeTimeFormat(prefs.locale ?? 'en', { numeric: 'auto' });
  return (v: string) => {
    const m = Math.round((Date.now() - new Date(v).getTime()) / 60000);
    if (m < 60) return rtf.format(-Math.max(1, m), 'minute');
    if (m < 1440) return rtf.format(-Math.round(m / 60), 'hour');
    return rtf.format(-Math.round(m / 1440), 'day');
  };
}

/** The usual bell: a count on the icon, a panel with the latest notifications, click one to open what it is about. */
export function NotificationBell() {
  const t = useT();
  const nav = useNavigate();
  const ago = useAgo();
  const { counters, refreshCounters } = useSession();
  const [open, setOpen] = useState(false);
  const [only, setOnly] = useState(false);
  const { data, reload } = useApi<any>(open ? '/notifications?limit=30' : null, [open]);
  const items: any[] = (data?.items ?? []).filter((n: any) => !only || !n.read_at);
  const unread = counters.unread;
  const refresh = () => { reload(); refreshCounters(); };
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'relative data-[popup-open]:bg-surface-secondary')} aria-label={`${t('Notifications')}${unread ? `, ${unread} ${t('unread')}` : ''}`}>
        <Bell />{unread > 0 && <span className="num absolute end-1.5 top-1.5 grid min-w-4 place-items-center rounded-full bg-critical-strong px-1 text-[0.625rem] font-bold leading-4 text-white">{unread > 9 ? '9+' : unread}</span>}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner sideOffset={8} align="end" className="z-50">
          <Popover.Popup className="w-[min(92vw,400px)] overflow-hidden rounded-xl border border-border bg-surface-raised shadow-lg outline-none transition-[opacity,transform] duration-150 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0">
            <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
              <Popover.Title className="font-heading text-base font-bold">{t('Notifications')}</Popover.Title>
              {unread > 0 && <button className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-sm font-medium text-primary-text hover:bg-surface-secondary" onClick={async () => { await api('/notifications/read-all', { body: {} }); refresh(); }}><CheckCheck className="size-4" aria-hidden />{t('Mark all as read')}</button>}
            </div>
            <div className="flex gap-1 px-4 pt-3" role="tablist">
              {[[false, 'All'], [true, 'Unread']].map(([v, l]) => (
                <button key={String(v)} role="tab" aria-selected={only === v} onClick={() => setOnly(v as boolean)} className={cn('min-h-8 cursor-pointer rounded-full px-3 text-sm font-medium', only === v ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-surface-secondary')}>{t(l as string)}</button>))}
            </div>
            <ul className="max-h-[min(70vh,480px)] overflow-y-auto p-2">
              {items.length ? items.map((n) => {
                const I = ICON[n.type] ?? Bell;
                return (
                  <li key={n.id}>
                    <button className="flex w-full cursor-pointer items-start gap-3 rounded-lg p-2.5 text-start hover:bg-surface-secondary" onClick={async () => { await api(`/notifications/${n.id}/read`, { body: {} }); refresh(); setOpen(false); if (n.link) nav(n.link); }}>
                      <span className={cn('grid size-9 shrink-0 place-items-center rounded-full', TONE[n.tone] ?? TONE.info)}><I className="size-4" aria-hidden /></span>
                      <span className="grid min-w-0 flex-1 gap-0.5">
                        <span dir="auto" className={cn('text-sm leading-snug', n.read_at ? 'text-muted-foreground' : 'font-semibold text-foreground')}>{n.title}</span>
                        {n.body && <span dir="auto" className="line-clamp-2 text-[0.8125rem] text-muted-foreground">{n.body}</span>}
                        <span className="text-xs text-muted-foreground">{ago(n.created_at)}</span>
                      </span>
                      {!n.read_at && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" role="img" aria-label={t('Unread')} />}
                    </button>
                  </li>
                );
              }) : <li className="grid place-items-center gap-2 px-4 py-10 text-center"><Bell className="size-6 text-muted-foreground" aria-hidden /><span className="text-sm text-muted-foreground">{t(only ? 'No unread notifications' : 'You are all caught up')}</span></li>}
            </ul>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Dialog as BDialog } from '@base-ui/react/dialog';
import {
  Bell, Building2, ChevronsLeft, ChevronsUpDown, CircleUser, Compass, Gauge, Globe2, LayoutGrid, Layers, LineChart, ListChecks, LogOut, Menu as MenuIcon,
  Moon, Package, Plug, Route, Search, Settings, ShieldCheck, SlidersHorizontal, Sprout, Sun, Upload, Users, X,
} from 'lucide-react';
import { api } from '../api';
import { useT } from '../i18n';
import { cn } from '../design-system/cn';
import { Logo } from '../design-system/logo';
import { Button, buttonVariants, Menu, Tooltip } from '../design-system/primitives';
import { useSession } from './session';
import { SearchDialog } from './search';
import { UploadDialog } from './upload';

interface NavItem { to: string; label: string; icon: ComponentType<{ className?: string }>; perm?: string; module?: string; badge?: 'approvals' | 'myTasks' | 'unread' | 'review' | 'opportunities'; end?: boolean }
export const NAV: { group: string; items: NavItem[] }[] = [
  { group: 'Business', items: [
    { to: '/', label: 'Growth Overview', icon: Compass, module: 'overview', end: true },
    { to: '/profile', label: 'Business Profile', icon: Building2, perm: 'profile:read', module: 'profile' },
    { to: '/data', label: 'Business Data', icon: Layers, perm: 'data:read', module: 'data', badge: 'review' },
    { to: '/intelligence', label: 'Business Intelligence', icon: LineChart, perm: 'finance:read', module: 'finance', end: true },
  ] },
  { group: 'Intelligence', items: [
    { to: '/market', label: 'Market Intelligence', icon: Globe2, perm: 'market:read', module: 'market' },
    { to: '/intelligence/customers', label: 'Customer Intelligence', icon: Users, perm: 'customers:read', module: 'customers' },
    { to: '/intelligence/products', label: 'Product & Revenue', icon: Package, perm: 'products:read', module: 'products' },
    { to: '/opportunities', label: 'Opportunities', icon: Sprout, perm: 'opportunities:read', module: 'opportunities', badge: 'opportunities' },
  ] },
  { group: 'Execution', items: [
    { to: '/strategies', label: 'Growth Strategies', icon: Route, perm: 'strategies:read', module: 'strategies' },
    { to: '/execution', label: 'Approvals & Actions', icon: ShieldCheck, badge: 'approvals' },
    { to: '/work', label: 'Tasks & Team', icon: ListChecks, perm: 'tasks:read', module: 'tasks', badge: 'myTasks' },
  ] },
  { group: 'Management', items: [
    { to: '/integrations', label: 'Connected Platforms', icon: Plug, perm: 'integrations:read', module: 'integrations' },
    { to: '/performance', label: 'Performance & Evidence', icon: Gauge, perm: 'performance:read', module: 'performance' },
    { to: '/notifications', label: 'Notifications', icon: Bell, perm: 'notifications:read', badge: 'unread' },
    { to: '/admin', label: 'Administration', icon: Settings, perm: 'admin:read' },
  ] },
];

/** Route → page context shown in the header ("Where am I?"). */
const CONTEXT: [RegExp, string, string][] = [
  [/^\/$/, 'Business', 'Growth Overview'], [/^\/welcome/, 'Getting started', 'Set up your business'], [/^\/profile/, 'Business', 'Business Profile'],
  [/^\/data\/files/, 'Business Data', 'Review a file'], [/^\/data/, 'Business', 'Business Data'], [/^\/intelligence\/customers/, 'Intelligence', 'Customer Intelligence'],
  [/^\/intelligence\/products/, 'Intelligence', 'Product & Revenue'], [/^\/intelligence/, 'Business', 'Business Intelligence'], [/^\/market/, 'Intelligence', 'Market Intelligence'],
  [/^\/opportunities\/./, 'Opportunities', 'Opportunity'], [/^\/opportunities/, 'Intelligence', 'Opportunities'], [/^\/strategies\/./, 'Growth Strategies', 'Strategy'],
  [/^\/strategies/, 'Execution', 'Growth Strategies'], [/^\/execution/, 'Execution', 'Approvals & Actions'], [/^\/work\/tasks/, 'Tasks & Team', 'Task'],
  [/^\/work\/people/, 'Tasks & Team', 'Team member'], [/^\/work\/warnings/, 'Tasks & Team', 'Accountability notice'], [/^\/work/, 'Execution', 'Tasks & Team'],
  [/^\/integrations/, 'Management', 'Connected Platforms'], [/^\/performance/, 'Management', 'Performance & Evidence'], [/^\/notifications/, 'Management', 'Notifications'],
  [/^\/ai\/jobs/, 'Administration', 'AI analysis'], [/^\/admin/, 'Management', 'Administration'], [/^\/design/, 'Developers', 'Design system'],
];

function NavList({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const t = useT();
  const { can, mod, counters } = useSession();
  return (
    <nav aria-label={t('Main')} className="grid gap-6">
      {NAV.map((g) => {
        const items = g.items.filter((i) => (!i.perm || can(i.perm)) && (!i.module || mod(i.module)));
        if (!items.length) return null;
        return (
          <div key={g.group}>
            {!collapsed && <p className="mb-1.5 px-3 text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-nav-muted">{t(g.group)}</p>}
            {collapsed && <div className="mx-3 mb-2 h-px bg-nav-border" aria-hidden />}
            <ul className="grid gap-0.5">
              {items.map((i) => {
                const count = i.badge ? counters[i.badge] : 0;
                const link = (
                  <NavLink to={i.to} end={i.end} onClick={onNavigate}
                    className={({ isActive }) => cn('relative flex min-h-10 items-center gap-3 rounded-md px-3 text-sm font-medium no-underline transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent',
                      isActive ? 'bg-nav-active text-white' : 'text-nav-foreground/85 hover:bg-nav-hover hover:text-white', collapsed && 'justify-center px-0')}>
                    <i.icon className="size-[18px] shrink-0" aria-hidden />
                    {collapsed ? <span className="sr-only">{t(i.label)}</span> : <span className="truncate">{t(i.label)}</span>}
                    {count > 0 && (collapsed
                      ? <span className="absolute end-1.5 top-1.5 size-2 rounded-full bg-accent" aria-label={`${count}`} />
                      : <span className="num ms-auto rounded-full bg-accent px-1.5 text-[0.6875rem] font-bold leading-5 text-accent-foreground">{count > 99 ? '99+' : count}</span>)}
                  </NavLink>
                );
                return <li key={i.to}>{collapsed ? <Tooltip content={t(i.label)}>{link}</Tooltip> : link}</li>;
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

function CompanySwitcher({ collapsed }: { collapsed: boolean }) {
  const t = useT();
  const { me, ws, refresh } = useSession();
  const active = me.tenants.find((x) => x.id === me.activeTenantId);
  const nav = useNavigate();
  if (collapsed) return null;
  const items = me.tenants.filter((x) => x.id !== me.activeTenantId).map((x) => ({ label: x.name, onSelect: async () => { await api('/auth/switch-tenant', { body: { tenantId: x.id } }); await refresh(); nav('/'); } }));
  return (
    <div className="rounded-lg border border-nav-border bg-white/[0.03] px-3 py-2.5">
      <p className="text-[0.6875rem] font-medium uppercase tracking-[0.08em] text-nav-muted">{t('Company')}</p>
      {items.length ? (
        <Menu label={t('Switch company')} align="start" items={items} trigger={<span className="flex w-full min-w-0 items-center gap-2 text-start text-sm font-semibold text-white"><span className="truncate">{active?.name}</span><ChevronsUpDown className="ms-auto size-4 shrink-0 text-nav-muted" /></span>} />
      ) : <p className="truncate text-sm font-semibold text-white">{active?.name}</p>}
      <p className="mt-0.5 truncate text-xs text-nav-muted">{t(ws.edition.name)}</p>
    </div>
  );
}

function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const t = useT();
  return (
    <aside className={cn('sticky top-0 hidden h-dvh shrink-0 flex-col bg-nav transition-[width] duration-200 ease-out-quint lg:flex', collapsed ? 'w-[72px]' : 'w-[264px]')}>
      <div className={cn('flex h-16 items-center px-4', collapsed && 'justify-center px-0')}><Link to="/" className="rounded-md no-underline focus-visible:outline-accent" aria-label={t('Growth Overview')}><Logo collapsed={collapsed} /></Link></div>
      <div className={cn('px-3', collapsed && 'hidden')}><CompanySwitcher collapsed={collapsed} /></div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-5 [scrollbar-color:theme(colors.white/15%)_transparent]"><NavList collapsed={collapsed} /></div>
      <div className="border-t border-nav-border p-3">
        <button onClick={onToggle} className={cn('flex min-h-10 w-full cursor-pointer items-center gap-3 rounded-md px-3 text-sm text-nav-muted hover:bg-nav-hover hover:text-white', collapsed && 'justify-center px-0')} aria-label={collapsed ? t('Expand menu') : t('Collapse menu')} aria-expanded={!collapsed}>
          <ChevronsLeft className={cn('size-4 transition-transform rtl:-scale-x-100', collapsed && 'rotate-180')} aria-hidden />{!collapsed && t('Collapse')}
        </button>
      </div>
    </aside>
  );
}

function MobileNav({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  return (
    <BDialog.Root open={open} onOpenChange={onOpenChange}>
      <BDialog.Portal>
        <BDialog.Backdrop className="fixed inset-0 z-50 bg-black/50 transition-opacity data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 lg:hidden" />
        <BDialog.Popup className="fixed inset-y-0 start-0 z-50 flex w-[86vw] max-w-[300px] flex-col bg-nav outline-none transition-transform duration-200 ease-out-quint data-[ending-style]:-translate-x-full data-[starting-style]:-translate-x-full rtl:data-[ending-style]:translate-x-full rtl:data-[starting-style]:translate-x-full lg:hidden">
          <div className="flex h-16 items-center justify-between px-4">
            <BDialog.Title className="sr-only">{t('Menu')}</BDialog.Title><Logo />
            <BDialog.Close className="grid size-11 cursor-pointer place-items-center rounded-md text-nav-foreground hover:bg-nav-hover" aria-label={t('Close menu')}><X className="size-5" /></BDialog.Close>
          </div>
          <div className="px-3"><CompanySwitcher collapsed={false} /></div>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-5"><NavList collapsed={false} onNavigate={() => onOpenChange(false)} /></div>
        </BDialog.Popup>
      </BDialog.Portal>
    </BDialog.Root>
  );
}

function UserMenu() {
  const t = useT();
  const { me, prefs, setPrefs, advanced } = useSession();
  const nav = useNavigate();
  const initials = me.user.full_name.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  return (
    <Menu label={t('Your account')} trigger={<span className="flex items-center gap-2"><span className="grid size-8 place-items-center rounded-full bg-deep text-xs font-bold text-[#f4f5ef]">{initials}</span><span className="hidden max-w-32 truncate text-sm xl:inline">{me.user.full_name}</span></span>}
      items={[
        { label: <span className="grid"><span className="font-medium">{me.user.full_name}</span><span className="text-xs text-muted-foreground">{me.user.email}</span></span>, icon: <CircleUser />, onSelect: () => {} , disabled: true },
        'separator',
        { label: prefs.theme === 'dark' ? t('Use light theme') : t('Use dark theme'), icon: prefs.theme === 'dark' ? <Sun /> : <Moon />, onSelect: () => setPrefs({ theme: prefs.theme === 'dark' ? 'light' : 'dark' }) },
        { label: advanced ? t('Show simple view') : t('Show advanced details'), icon: <SlidersHorizontal />, onSelect: () => setPrefs({ detail: advanced ? 'simple' : 'advanced' }) },
        { label: 'English', icon: <span className="w-4 text-center text-xs font-bold">EN</span>, onSelect: () => setPrefs({ locale: 'en' }), disabled: prefs.locale === 'en' || !prefs.locale },
        { label: 'Français', icon: <span className="w-4 text-center text-xs font-bold">FR</span>, onSelect: () => setPrefs({ locale: 'fr' }), disabled: prefs.locale === 'fr' },
        { label: 'العربية', icon: <span className="w-4 text-center text-xs font-bold">ع</span>, onSelect: () => setPrefs({ locale: 'ar' }), disabled: prefs.locale === 'ar' },
        ...(advanced ? [{ label: t('Design system'), icon: <LayoutGrid />, onSelect: () => nav('/design') }] : []),
        'separator',
        { label: t('Sign out'), icon: <LogOut />, onSelect: async () => { await api('/auth/logout', { body: {} }); location.href = '/'; } },
      ]} />
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const t = useT();
  const loc = useLocation();
  const { prefs, setPrefs, can, counters, me, notify } = useSession();
  const [mobile, setMobile] = useState(false);
  const [search, setSearch] = useState(false);
  const [upload, setUpload] = useState(false);
  const ctx = CONTEXT.find(([re]) => re.test(loc.pathname));
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearch(true); } };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, []);
  useEffect(() => { document.title = ctx ? `${t(ctx[2])} · Growth Intelligence` : 'Growth Intelligence'; }, [ctx, t]);
  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only z-[60] rounded-md bg-surface px-3 py-2 focus:not-sr-only focus:fixed focus:start-3 focus:top-3">{t('Skip to content')}</a>
      <Sidebar collapsed={!!prefs.sidebarCollapsed} onToggle={() => setPrefs({ sidebarCollapsed: !prefs.sidebarCollapsed })} />
      <MobileNav open={mobile} onOpenChange={setMobile} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-border bg-background/90 px-4 backdrop-blur-md sm:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobile(true)} aria-label={t('Open menu')}><MenuIcon /></Button>
          {ctx && <p className="hidden min-w-0 truncate text-sm sm:block"><span className="text-muted-foreground">{t(ctx[1])}</span><span className="mx-2 text-border" aria-hidden>/</span><span className="font-medium">{t(ctx[2])}</span></p>}
          <div className="ms-auto flex items-center gap-1.5">
            <button onClick={() => setSearch(true)} className="hidden h-10 w-64 cursor-pointer items-center gap-2 rounded-md border border-border bg-surface px-3 text-sm text-muted-foreground hover:border-input md:flex" aria-label={t('Search')}>
              <Search className="size-4" aria-hidden />{t('Search your business…')}<span className="ms-auto text-xs">Ctrl K</span>
            </button>
            <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setSearch(true)} aria-label={t('Search')}><Search /></Button>
            {can('intake:write') && <Button variant="primary" aria-label={t('Add files')} onClick={() => setUpload(true)}><Upload /><span className="hidden sm:inline">{t('Add files')}</span></Button>}
            <Link to="/notifications" className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'relative')} aria-label={`${t('Notifications')}${counters.unread ? `, ${counters.unread} ${t('unread')}` : ''}`}>
              <Bell />{counters.unread > 0 && <span className="absolute end-1.5 top-1.5 grid min-w-4 place-items-center rounded-full bg-critical-strong px-1 text-[0.625rem] font-bold leading-4 text-white">{counters.unread > 9 ? '9+' : counters.unread}</span>}
            </Link>
            <UserMenu />
          </div>
        </header>
        {!me.user.email_verified_at && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-warning/30 bg-warning-tint px-4 py-2 text-[0.8125rem] text-warning-text sm:px-6">
            <span>{t('Please confirm your email address')} ({me.user.email}).</span>
            <button className="cursor-pointer font-semibold underline" onClick={async () => { const r = await api('/auth/resend-verification', { body: {} }); notify(r.alreadyVerified ? t('Already confirmed') : r.sent ? t('Confirmation email sent') : t('Email could not be sent. Ask your administrator to set up email delivery.'), r.sent || r.alreadyVerified ? 'success' : 'error'); }}>{t('Send the link again')}</button>
          </div>
        )}
        <main id="main" className="mx-auto w-full max-w-[1320px] flex-1 px-4 py-8 sm:px-6 lg:px-10 lg:py-10">{children}</main>
      </div>
      <SearchDialog open={search} onOpenChange={setSearch} />
      <UploadDialog open={upload} onOpenChange={setUpload} />
    </div>
  );
}

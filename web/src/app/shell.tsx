import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Dialog as BDialog } from '@base-ui/react/dialog';
import {
  Bell, BriefcaseBusiness, FileBarChart, Building2, ChevronsLeft, ChevronsUpDown, CircleUser, Compass, Factory, FileText, FolderKanban, Gauge, Globe2, Handshake, LayoutGrid, Layers, LineChart, ListChecks, LogOut, Megaphone, Menu as MenuIcon,
  MessagesSquare, Moon, Package, Plug, Receipt, Route, Scale, Search, Settings, ShieldAlert, ShieldCheck, ShoppingBag, SlidersHorizontal, Store, Sprout, Sun, Truck, Upload, Users, UsersRound, Wallet, X,
} from 'lucide-react';
import { api } from '../api';
import { COMPANIES, mockOn, mockPersona, setMockPersona, type ProfileId } from '../mock';
import { useT } from '../i18n';
import { cn } from '../design-system/cn';
import { Logo } from '../design-system/logo';
import { Button, buttonVariants, Menu, Tooltip } from '../design-system/primitives';
import { useSession } from './session';
import { SearchDialog } from './search';
import { NotificationBell } from './notification-bell';
import { UploadDialog } from './upload';
import { ReportDialog } from './reports';

type Profile = 'shop' | 'ecommerce' | 'sme';
interface NavItem { to: string; label: string; labels?: Partial<Record<Profile, string>>; icon: ComponentType<{ className?: string }>; perm?: string; module?: string; badge?: 'approvals' | 'myTasks' | 'unread' | 'review' | 'opportunities' | 'risks'; end?: boolean }

/** Every navigable area. Which ones a company sees, in which group and order, comes from its workspace configuration (server). */
export const NAV_ITEMS: Record<string, NavItem> = {
  overview: { to: '/', label: 'Overview', icon: Compass, module: 'overview', end: true },
  sales: { to: '/sales', label: 'Sales', icon: Receipt, perm: 'sales:read', module: 'sales' },
  stock: { to: '/stock', label: 'Products & Stock', icon: Package, perm: 'stock:read', module: 'stock' },
  customers: { to: '/customers', label: 'Customers', icon: Users, perm: 'customers:read', module: 'customers' },
  suppliers: { to: '/suppliers', label: 'Suppliers', icon: Factory, perm: 'suppliers:read', module: 'suppliers' },
  expenses: { to: '/expenses', label: 'Expenses', icon: Wallet, perm: 'expenses:read', module: 'expenses' },
  orders: { to: '/orders', label: 'Orders', icon: ShoppingBag, perm: 'orders:read', module: 'orders' },
  delivery: { to: '/delivery', label: 'Delivery', icon: Truck, perm: 'delivery:read', module: 'delivery' },
  profitability: { to: '/profitability', label: 'Profitability', icon: Scale, perm: 'expenses:read', module: 'orders' },
  marketing: { to: '/marketing', label: 'Marketing', icon: Megaphone, perm: 'marketing:read', module: 'marketing' },
  assistant: { to: '/assistant', label: 'Assistant', icon: MessagesSquare, perm: 'ai:run' },
  crm: { to: '/crm', label: 'Clients', icon: Handshake, perm: 'crm:read', module: 'crm' },
  projects: { to: '/projects', label: 'Projects', icon: FolderKanban, perm: 'projects:read', module: 'projects' },
  invoicing: { to: '/invoicing', label: 'Invoicing', icon: FileText, perm: 'invoicing:read', module: 'invoicing' },
  services: { to: '/services', label: 'Services', icon: BriefcaseBusiness, perm: 'products:read', module: 'products' },
  hr: { to: '/hr', label: 'HR', icon: UsersRound, perm: 'team:read', module: 'team' },
  risk: { to: '/risks', label: 'Risk Center', icon: ShieldAlert, perm: 'risk:read', module: 'risk', badge: 'risks' },
  profile: { to: '/profile', label: 'Business profile', labels: { shop: 'Shop profile' }, icon: Building2, perm: 'profile:read', module: 'profile' },
  data: { to: '/data', label: 'Data & files', labels: { shop: 'Files & imports' }, icon: Layers, perm: 'data:read', module: 'data', badge: 'review' },
  intelligence: { to: '/intelligence', label: 'Analytics', icon: LineChart, perm: 'finance:read', module: 'finance', end: true },
  market: { to: '/market', label: 'Market', icon: Globe2, perm: 'market:read', module: 'market' },
  opportunities: { to: '/opportunities', label: 'Opportunities', icon: Sprout, perm: 'opportunities:read', module: 'opportunities', badge: 'opportunities' },
  strategies: { to: '/strategies', label: 'Strategies', icon: Route, perm: 'strategies:read', module: 'strategies' },
  approvals: { to: '/execution', label: 'Approvals', icon: ShieldCheck, badge: 'approvals' },
  tasks: { to: '/work', label: 'Tasks', icon: ListChecks, perm: 'tasks:read', module: 'tasks', badge: 'myTasks' },
  integrations: { to: '/integrations', label: 'Connections', icon: Plug, perm: 'integrations:read', module: 'integrations' },
  performance: { to: '/performance', label: 'Performance', icon: Gauge, perm: 'performance:read', module: 'performance' },
  notifications: { to: '/notifications', label: 'Notifications', icon: Bell, perm: 'notifications:read', badge: 'unread' },
  admin: { to: '/admin', label: 'Administration', icon: Settings, perm: 'admin:read' },
};
const FALLBACK_NAV = [
  { group: 'Company', items: ['overview', 'intelligence', 'customers'] },
  { group: 'Insights', items: ['risk', 'opportunities', 'strategies', 'market', 'performance'] },
  { group: 'Team', items: ['approvals', 'tasks'] },
  { group: 'Settings', items: ['profile', 'data', 'integrations', 'notifications', 'admin'] },
];
export const navLabel = (i: NavItem, profile?: Profile) => (profile && i.labels?.[profile]) || i.label;
export function useNav() {
  const { ws } = useSession();
  const profile = ws.workspace?.profile as Profile | undefined;
  return { profile, groups: (ws.workspace?.nav ?? FALLBACK_NAV).map((g) => ({ group: g.group, items: g.items.map((k) => NAV_ITEMS[k]).filter(Boolean) })) };
}

/** Detail-page names under each area. */
const DETAIL: Record<string, string> = { '/stock': 'Product', '/customers': 'Customer', '/suppliers': 'Supplier', '/orders': 'Order', '/risks': 'Risk', '/projects': 'Project', '/marketing': 'Campaign', '/crm': 'Client', '/strategies': 'Strategy', '/opportunities': 'Opportunity', '/work': 'Task', '/data': 'File', '/execution': 'Action' };

/** Route → page context shown in the header ("Where am I?"). */
const CONTEXT: [RegExp, string, string][] = [
  [/^\/$/, 'Company', 'Overview'], [/^\/welcome/, 'Getting started', 'Set up your business'], [/^\/profile/, 'Settings', 'Business profile'],
  [/^\/data\/files/, 'Data & files', 'Review a file'], [/^\/data/, 'Settings', 'Data & files'], [/^\/intelligence\/customers/, 'Analytics', 'Customer analytics'],
  [/^\/intelligence\/products/, 'Analytics', 'Product analytics'], [/^\/intelligence/, 'Company', 'Analytics'], [/^\/market/, 'Insights', 'Market'],
  [/^\/opportunities\/./, 'Opportunities', 'Opportunity'], [/^\/opportunities/, 'Insights', 'Opportunities'], [/^\/strategies\/./, 'Strategies', 'Strategy'],
  [/^\/strategies/, 'Insights', 'Strategies'], [/^\/execution/, 'Team', 'Approvals'], [/^\/work\/tasks/, 'Tasks', 'Task'],
  [/^\/work\/people/, 'Tasks', 'Team member'], [/^\/work\/warnings/, 'Tasks', 'Accountability notice'], [/^\/work/, 'Team', 'Tasks'],
  [/^\/integrations/, 'Settings', 'Connections'], [/^\/performance/, 'Insights', 'Performance'], [/^\/notifications/, 'Settings', 'Notifications'],
  [/^\/ai\/jobs/, 'Administration', 'AI analysis'], [/^\/admin/, 'Settings', 'Administration'], [/^\/design/, 'Developers', 'Design system'], [/^\/reports/, 'Reports', 'Report'],
];

/** Count badges carry meaning by colour: red = risk, orange = waiting on you, green = upside, grey = info. */
const BADGE_TONE: Record<NonNullable<NavItem['badge']>, string> = {
  risks: 'bg-critical text-white dark:text-navy', approvals: 'bg-warning text-white dark:text-navy', review: 'bg-warning text-white dark:text-navy',
  opportunities: 'bg-success text-white dark:text-navy', myTasks: 'bg-navy text-white dark:bg-surface-secondary', unread: 'bg-navy text-white dark:bg-surface-secondary',
};
const DOT_TONE: Record<NonNullable<NavItem['badge']>, string> = {
  risks: 'bg-critical', approvals: 'bg-warning', review: 'bg-warning', opportunities: 'bg-success', myTasks: 'bg-navy dark:bg-foreground', unread: 'bg-navy dark:bg-foreground',
};

function NavItemLink({ i, collapsed, onNavigate, profile }: { i: NavItem; collapsed: boolean; onNavigate?: () => void; profile?: Profile }) {
  const t = useT();
  const { counters } = useSession();
  const count = i.badge ? counters[i.badge] : 0;
  const link = (
    <NavLink to={i.to} end={i.end} onClick={onNavigate}
      className={({ isActive }) => cn('group relative flex min-h-9 items-center gap-3 rounded-md px-3 text-[0.8125rem] no-underline transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring',
        isActive ? 'bg-nav-active font-semibold text-nav-active-foreground before:absolute before:inset-y-1.5 before:start-0 before:w-[3px] before:rounded-full before:bg-teal' : 'font-medium text-nav-foreground hover:bg-nav-hover',
        collapsed && 'justify-center px-0')}>
      {({ isActive }) => (<>
        <i.icon className={cn('size-[18px] shrink-0', isActive ? 'text-teal' : 'text-nav-muted group-hover:text-nav-foreground')} aria-hidden />
        {collapsed ? <span className="sr-only">{t(navLabel(i, profile))}</span> : <span className="truncate">{t(navLabel(i, profile))}</span>}
        {count > 0 && i.badge && (collapsed
          ? <span className={cn('absolute end-1.5 top-1.5 size-2 rounded-full', DOT_TONE[i.badge])} aria-label={`${count}`} />
          : <span className={cn('num ms-auto min-w-5 rounded-full px-1.5 text-center text-[0.6875rem] font-bold leading-5', BADGE_TONE[i.badge])}>{count > 99 ? '99+' : count}</span>)}
      </>)}
    </NavLink>
  );
  return collapsed ? <Tooltip content={t(navLabel(i, profile))}>{link}</Tooltip> : link;
}

/** The Settings group sits at the bottom of the sidebar, apart from daily work. */
const isSettings = (g: string) => g === 'Settings';
function NavList({ collapsed, onNavigate, part = 'all' }: { collapsed: boolean; onNavigate?: () => void; part?: 'all' | 'main' | 'settings' }) {
  const t = useT();
  const { can, mod } = useSession();
  const { groups: all, profile } = useNav();
  const groups = part === 'all' ? all : all.filter((g) => isSettings(g.group) === (part === 'settings'));
  if (!groups.length) return null;
  return (
    <nav aria-label={t(part === 'settings' ? 'Settings' : 'Main')} className="grid gap-5">
      {groups.map((g) => {
        const items = g.items.filter((i) => (!i.perm || can(i.perm)) && (!i.module || mod(i.module)));
        if (!items.length) return null;
        return (
          <div key={g.group}>
            {!collapsed && <p className="mb-1 px-3 text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-nav-muted">{t(g.group)}</p>}
            {collapsed && <div className="mx-3 mb-2 h-px bg-nav-border" aria-hidden />}
            <ul className="grid gap-px">
              {items.map((i) => <li key={i.to + i.label}><NavItemLink i={i} collapsed={collapsed} onNavigate={onNavigate} profile={profile} /></li>)}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

/** Workspace accent only marks the active workspace badge (brand rule). */
const WS_DOT: Record<Profile, string> = { sme: 'bg-ws-sme', shop: 'bg-ws-shop', ecommerce: 'bg-ws-ecommerce' };

function CompanySwitcher({ collapsed }: { collapsed: boolean }) {
  const t = useT();
  const { me, ws, refresh } = useSession();
  const { profile } = useNav();
  const active = me.tenants.find((x) => x.id === me.activeTenantId);
  const nav = useNavigate();
  if (collapsed) return null;
  const items = me.tenants.filter((x) => x.id !== me.activeTenantId).map((x) => ({ label: x.name, onSelect: async () => { await api('/auth/switch-tenant', { body: { tenantId: x.id } }); await refresh(); nav('/'); } }));
  const name = <span className="truncate text-sm font-semibold text-heading">{active?.name}</span>;
  return (
    <div className="rounded-md border border-nav-border px-3 py-2">
      {items.length ? (
        <Menu label={t('Switch company')} align="start" items={items} trigger={<span className="flex w-full min-w-0 items-center gap-2 text-start">{name}<ChevronsUpDown className="ms-auto size-4 shrink-0 text-nav-muted" /></span>} />
      ) : <p className="flex min-w-0">{name}</p>}
      <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-nav-muted">{profile && <span className={cn('size-2 shrink-0 rounded-full', WS_DOT[profile])} aria-hidden />}{t(ws.edition.name)}</p>
    </div>
  );
}

function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const t = useT();
  return (
    <aside className={cn('sticky top-0 hidden h-dvh shrink-0 flex-col print:!hidden border-e border-nav-border bg-nav transition-[width] duration-200 ease-out-quint lg:flex', collapsed ? 'w-[68px]' : 'w-[248px]')}>
      <div className={cn('flex h-14 items-center px-4', collapsed && 'justify-center px-0')}><Link to="/" className="rounded-md no-underline" aria-label={t('Overview')}><Logo collapsed={collapsed} /></Link></div>
      <div className={cn('px-3', collapsed && 'hidden')}><CompanySwitcher collapsed={collapsed} /></div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4"><NavList collapsed={collapsed} part="main" /></div>
      <div className="border-t border-nav-border px-3 pt-3"><NavList collapsed={collapsed} part="settings" /></div>
      <div className="p-2">
        <button onClick={onToggle} className={cn('flex min-h-9 w-full cursor-pointer items-center gap-3 rounded-md px-3 text-[0.8125rem] text-nav-muted hover:bg-nav-hover hover:text-nav-foreground', collapsed && 'justify-center px-0')} aria-label={collapsed ? t('Expand menu') : t('Collapse menu')} aria-expanded={!collapsed}>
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
        <BDialog.Popup className="fixed inset-y-0 start-0 z-50 flex w-[86vw] max-w-[300px] flex-col border-e border-nav-border bg-nav outline-none transition-transform duration-200 ease-out-quint data-[ending-style]:-translate-x-full data-[starting-style]:-translate-x-full rtl:data-[ending-style]:translate-x-full rtl:data-[starting-style]:translate-x-full lg:hidden">
          <div className="flex h-14 items-center justify-between px-4">
            <BDialog.Title className="sr-only">{t('Menu')}</BDialog.Title><Logo />
            <BDialog.Close className="grid size-10 cursor-pointer place-items-center rounded-md text-nav-foreground hover:bg-nav-hover" aria-label={t('Close menu')}><X className="size-5" /></BDialog.Close>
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
    <Menu label={t('Your account')} trigger={<span className="flex items-center gap-2"><span className="grid size-8 place-items-center rounded-full bg-navy text-xs font-bold text-white dark:bg-surface-secondary">{initials}</span><span className="hidden max-w-32 truncate text-sm xl:inline">{me.user.full_name}</span></span>}
      items={[
        { label: <span className="grid"><span className="font-medium">{me.user.full_name}</span><span className="text-xs text-muted-foreground">{me.user.email}</span></span>, icon: <CircleUser />, onSelect: () => {} , disabled: true },
        'separator',
        { label: prefs.theme === 'dark' ? t('Use light theme') : t('Use dark theme'), icon: prefs.theme === 'dark' ? <Sun /> : <Moon />, onSelect: () => setPrefs({ theme: prefs.theme === 'dark' ? 'light' : 'dark' }) },
        { label: advanced ? t('Show simple view') : t('Show advanced details'), icon: <SlidersHorizontal />, onSelect: () => setPrefs({ detail: advanced ? 'simple' : 'advanced' }) },
        { label: 'English', icon: <span className="w-4 text-center text-xs font-bold">EN</span>, onSelect: () => setPrefs({ locale: 'en' }), disabled: prefs.locale === 'en' || !prefs.locale },
        { label: 'Français', icon: <span className="w-4 text-center text-xs font-bold">FR</span>, onSelect: () => setPrefs({ locale: 'fr' }), disabled: prefs.locale === 'fr' },
        { label: 'العربية', icon: <span className="w-4 text-center text-xs font-bold">ع</span>, onSelect: () => setPrefs({ locale: 'ar' }), disabled: prefs.locale === 'ar' },
        ...(advanced ? [{ label: t('Design system'), icon: <LayoutGrid />, onSelect: () => nav('/design') }] : []),
        ...(mockOn() ? ['separator' as const, ...(Object.keys(COMPANIES) as ProfileId[]).map((k) => ({ label: <span className="grid"><span>{t('Switch to')} {COMPANIES[k].name}</span><span className="text-xs text-muted-foreground">{t(COMPANIES[k].editionName)} · {COMPANIES[k].owner}</span></span>, icon: <Store />, disabled: mockPersona() === k, onSelect: () => { setMockPersona(k); location.href = '/'; } }))] : []),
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
  const [report, setReport] = useState(false);
  const { groups, profile } = useNav();
  // Breadcrumb from the workspace navigation: "Group / Area", or "Area / Detail" on a detail page.
  const ctx = ((): [unknown, string, string] | undefined => {
    let best: { group: string; label: string; to: string } | null = null;
    for (const g of groups) for (const i of g.items) {
      const hit = i.to === '/' ? loc.pathname === '/' : loc.pathname === i.to || loc.pathname.startsWith(`${i.to}/`);
      if (hit && (!best || i.to.length > best.to.length)) best = { group: g.group, label: navLabel(i, profile), to: i.to };
    }
    const legacy = CONTEXT.find(([re]) => re.test(loc.pathname));
    if (best && loc.pathname !== best.to && best.to !== '/') return [null, best.label, legacy && legacy[1] === best.label ? legacy[2] : DETAIL[best.to] ?? 'Details'];
    if (best) return [null, best.group, best.label];
    return legacy;
  })();
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearch(true); } };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, []);
  useEffect(() => { document.title = ctx ? `${t(ctx[2])} · Northmark` : 'Northmark'; }, [ctx, t]);
  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only z-[60] rounded-md bg-surface px-3 py-2 focus:not-sr-only focus:fixed focus:start-3 focus:top-3">{t('Skip to content')}</a>
      <Sidebar collapsed={!!prefs.sidebarCollapsed} onToggle={() => setPrefs({ sidebarCollapsed: !prefs.sidebarCollapsed })} />
      <MobileNav open={mobile} onOpenChange={setMobile} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-surface px-4 print:hidden sm:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobile(true)} aria-label={t('Open menu')}><MenuIcon /></Button>
          {ctx && <p className="hidden min-w-0 truncate text-[0.8125rem] sm:block"><span className="text-muted-foreground">{t(ctx[1])}</span><span className="mx-2 text-border-strong" aria-hidden>/</span><span className="font-semibold text-heading">{t(ctx[2])}</span></p>}
          <div className="ms-auto flex items-center gap-1.5">
            <button onClick={() => setSearch(true)} className="hidden h-9 w-60 cursor-pointer items-center gap-2 rounded-md bg-surface-secondary px-3 text-[0.8125rem] text-muted-foreground hover:bg-border md:flex" aria-label={t('Search')}>
              <Search className="size-4" aria-hidden />{t('Search')}<kbd className="ms-auto font-sans text-[0.6875rem]">Ctrl K</kbd>
            </button>
            <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setSearch(true)} aria-label={t('Search')}><Search /></Button>
            <Button variant="secondary" aria-label={t('Report')} onClick={() => setReport(true)}><FileBarChart /><span className="hidden sm:inline">{t('Report')}</span></Button>
            {can('intake:write') && <Button variant="primary" aria-label={t('Add files')} onClick={() => setUpload(true)}><Upload /><span className="hidden sm:inline">{t('Add files')}</span></Button>}
            <NotificationBell />
            <UserMenu />
          </div>
        </header>
        {!me.user.email_verified_at && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-warning/30 bg-warning-tint px-4 py-2 text-[0.8125rem] text-warning-text sm:px-6">
            <span>{t('Please confirm your email address')} ({me.user.email}).</span>
            <button className="cursor-pointer font-semibold underline" onClick={async () => { const r = await api('/auth/resend-verification', { body: {} }); notify(r.alreadyVerified ? t('Already confirmed') : r.sent ? t('Confirmation email sent') : t('Email could not be sent. Ask your administrator to set up email delivery.'), r.sent || r.alreadyVerified ? 'success' : 'error'); }}>{t('Send the link again')}</button>
          </div>
        )}
        <main id="main" className="mx-auto w-full max-w-[1320px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
      <SearchDialog open={search} onOpenChange={setSearch} />
      <UploadDialog open={upload} onOpenChange={setUpload} />
      {report && <ReportDialog open onOpenChange={setReport} />}
    </div>
  );
}

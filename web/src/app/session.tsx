/**
 * Session, permissions and user preferences for the whole app.
 * Preferences (theme, language, simple/advanced detail, sidebar) are saved to the user's account
 * so they follow the person across devices; a local copy only avoids a flash on load.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { api, setCsrf } from '../api';
import { applyDir, LangContext, type Lang } from '../i18n';

export interface Me {
  user: { id: string; email: string; full_name: string; email_verified_at: string | null; preferences: Prefs };
  tenants: { id: string; name: string; role: string | null; edition_id: string }[];
  activeTenantId: string | null;
  csrfToken: string;
}
export interface Prefs { theme?: 'light' | 'dark' | 'system'; locale?: Lang; detail?: 'simple' | 'advanced'; sidebarCollapsed?: boolean }
export interface WorkspaceConfig { profile: 'shop' | 'ecommerce' | 'sme'; nav: { group: string; items: string[] }[]; home: string; kpis: string[]; riskCategories: { key: string; name: string }[]; specialists: string[]; intakeGuidance: { spreadsheets: string; pdf: string; images: string; manual: string }; assistantExamples: string[]; onboardingChecklist: string[] }
export interface WorkspaceCtx { permissions: string[]; role: string; employeeId: string | null; modules: Record<string, boolean>; currency: string; edition: { id: string; name: string; profile?: string }; terminology: Record<string, string>; workspace?: WorkspaceConfig }
/** Arabic currency names for the currencies offered at sign-up. */
const CUR_AR: Record<string, string> = { DZD: 'د.ج', MAD: 'د.م', TND: 'د.ت', AED: 'د.إ', SAR: 'ر.س', XOF: 'فرنك' };

export interface Counters { unread: number; approvals: number; review: number; myTasks: number; opportunities: number; risks: number }

interface SessionValue {
  me: Me; ws: WorkspaceCtx; prefs: Prefs; counters: Counters;
  can: (perm: string) => boolean; mod: (id: string) => boolean; advanced: boolean;
  setPrefs: (p: Partial<Prefs>) => void; refresh: () => Promise<void>; refreshCounters: () => void;
  notify: (message: string, kind?: 'success' | 'error' | 'info') => void;
  fmt: { num: (v: unknown, d?: number) => string; money: (v: unknown, cur?: string | null) => string; date: (v: unknown) => string; dateTime: (v: unknown) => string; pct: (v: unknown) => string };
}
const SessionContext = createContext<SessionValue>(null as unknown as SessionValue);
export const useSession = () => useContext(SessionContext);

const LOCAL = 'sgi.prefs';
export function readLocalPrefs(): Prefs { try { return JSON.parse(localStorage.getItem(LOCAL) ?? '{}'); } catch { return {}; } }
function writeLocalPrefs(p: Prefs) { try { localStorage.setItem(LOCAL, JSON.stringify(p)); } catch { /* private mode */ } }

export function applyTheme(theme: Prefs['theme']) {
  const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
}

/** Language + theme provider that also works before sign-in. */
export function PrefsShell({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => readLocalPrefs().locale ?? 'en');
  useEffect(() => { applyDir(lang); }, [lang]);
  useEffect(() => { applyTheme(readLocalPrefs().theme ?? 'light'); }, []);
  const setLang = useCallback((l: Lang) => { setLangState(l); writeLocalPrefs({ ...readLocalPrefs(), locale: l }); }, []);
  return <LangContext.Provider value={{ lang, setLang }}>{children}</LangContext.Provider>;
}

export function SessionProvider({ me, ws, onRefresh, children }: { me: Me; ws: WorkspaceCtx; onRefresh: () => Promise<void>; children: ReactNode }) {
  const { lang, setLang } = useContext(LangContext);
  const [prefs, setPrefsState] = useState<Prefs>(() => ({ theme: 'light', detail: 'simple', ...readLocalPrefs(), ...me.user.preferences }));
  const [counters, setCounters] = useState<Counters>({ unread: 0, approvals: 0, review: 0, myTasks: 0, opportunities: 0, risks: 0 });

  // Server preferences win on sign-in; keep the local copy in sync.
  useEffect(() => {
    applyTheme(prefs.theme);
    writeLocalPrefs(prefs);
    if (prefs.locale && prefs.locale !== lang) setLang(prefs.locale);
  }, [prefs.theme, prefs.locale]);
  useEffect(() => {
    if (prefs.theme !== 'system') return;
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const on = () => applyTheme('system');
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [prefs.theme]);

  const setPrefs = useCallback((p: Partial<Prefs>) => {
    setPrefsState((cur) => ({ ...cur, ...p }));
    if (p.locale) setLang(p.locale);
    api('/me/preferences', { method: 'PUT', body: p }).catch(() => toast.error('Your preference could not be saved to your account.'));
  }, [setLang]);

  const refreshCounters = useCallback(() => { api<Counters>('/me/counters').then(setCounters, () => {}); }, []);
  useEffect(() => { refreshCounters(); const i = setInterval(refreshCounters, 30000); return () => clearInterval(i); }, [refreshCounters, me.activeTenantId]);

  const value = useMemo<SessionValue>(() => {
    const perms = new Set(ws.permissions);
    const can = (p: string) => perms.has('*') || perms.has(p) || perms.has(`${p.split(':')[0]}:*`);
    // Arabic UI keeps Latin digits for business figures (common in Maghreb/Gulf finance documents).
    const loc = lang === 'ar' ? 'ar-u-nu-latn' : lang === 'fr' ? 'fr-FR' : 'en-GB';
    const nf = (d: number) => new Intl.NumberFormat(loc, { maximumFractionDigits: d });
    return {
      me, ws, prefs, counters, can, mod: (id) => ws.modules[id] !== false, advanced: prefs.detail === 'advanced',
      setPrefs, refresh: onRefresh, refreshCounters,
      notify: (m, kind = 'success') => (kind === 'error' ? toast.error(m) : kind === 'info' ? toast(m) : toast.success(m)),
      fmt: {
        num: (v, d = 0) => (v === null || v === undefined || v === '' ? '—' : nf(d).format(Number(v))),
        // Isolated so a right-to-left page never splits the amount from its currency ("123,262 DZD", never "DZD 123,262").
        money: (v, cur) => (v === null || v === undefined ? '—' : `\u2068${nf(2).format(Number(v))}${cur ? ` ${lang === 'ar' ? (CUR_AR[cur] ?? cur) : cur}` : ''}\u2069`),
        date: (v) => (v ? new Date(String(v)).toLocaleDateString(loc, { day: 'numeric', month: 'short', year: 'numeric' }) : '—'),
        dateTime: (v) => (v ? new Date(String(v)).toLocaleString(loc, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'),
        pct: (v) => (v === null || v === undefined ? '—' : `${nf(1).format(Number(v))}%`),
      },
    };
  }, [me, ws, prefs, counters, lang, setPrefs, onRefresh, refreshCounters]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export async function loadSession(): Promise<{ me: Me; ws: WorkspaceCtx | null } | null> {
  try {
    const me = await api<Me>('/auth/me');
    setCsrf(me.csrfToken);
    const ws = me.activeTenantId ? await api<WorkspaceCtx>('/me/context') : null;
    return { me, ws };
  } catch { return null; }
}

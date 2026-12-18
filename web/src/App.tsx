import { Component, lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { Toaster } from 'sonner';
import { useT } from './i18n';
import { AppShell } from './app/shell';
import { loadSession, PrefsShell, SessionProvider, type Me, type WorkspaceCtx } from './app/session';
import { Alert, Button, Skeleton, TooltipProvider } from './design-system/primitives';
import { AuthScreen, AcceptInvite, VerifyEmail } from './pages/auth';

// Each page is its own chunk (heavy libraries such as charts load only where used).
const Overview = lazy(() => import('./pages/overview'));
const Onboarding = lazy(() => import('./pages/onboarding'));
const Profile = lazy(() => import('./pages/profile'));
const Data = lazy(() => import('./pages/data'));
const FileReview = lazy(() => import('./pages/file-review'));
const Intelligence = lazy(() => import('./pages/intelligence'));
const Market = lazy(() => import('./pages/market'));
const Opportunities = lazy(() => import('./pages/opportunities'));
const OpportunityDetail = lazy(() => import('./pages/opportunity-detail'));
const Strategies = lazy(() => import('./pages/strategies'));
const StrategyDetail = lazy(() => import('./pages/strategy-detail'));
const Execution = lazy(() => import('./pages/execution'));
const Work = lazy(() => import('./pages/work'));
const TaskDetail = lazy(() => import('./pages/task-detail'));
const PersonDetail = lazy(() => import('./pages/person-detail'));
const WarningDetail = lazy(() => import('./pages/warning-detail'));
const Integrations = lazy(() => import('./pages/integrations'));
const Performance = lazy(() => import('./pages/performance'));
const Notifications = lazy(() => import('./pages/notifications'));
const Admin = lazy(() => import('./pages/admin'));
const AiJob = lazy(() => import('./pages/ai-job'));
const Catalog = lazy(() => import('./pages/catalog'));

/** One broken page never blanks the workspace; resets on navigation. */
class ErrorBoundary extends Component<{ children: ReactNode; resetKey: string }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidUpdate(prev: { resetKey: string }) { if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null }); }
  render() {
    return this.state.error
      ? <Alert tone="critical" title="This page could not be displayed" action={<Button onClick={() => location.reload()}>Reload</Button>}>Your data is safe. Reload the page; if it happens again, tell your administrator.</Alert>
      : this.props.children;
  }
}

function PageFallback() {
  return <div className="grid gap-6" aria-busy aria-label="Loading"><Skeleton className="h-10 w-72" /><Skeleton className="h-5 w-[28rem] max-w-full" /><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32" />)}</div><Skeleton className="h-64" /></div>;
}

/** Old addresses (used in existing notifications and bookmarks) keep working. */
const Redirect = ({ to }: { to: (p: Record<string, string>) => string }) => { const p = useParams(); return <Navigate to={to(p as Record<string, string>)} replace />; };

function WorkspaceRoutes() {
  const loc = useLocation();
  return (
    <AppShell>
      <ErrorBoundary resetKey={loc.pathname}>
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/" element={<Overview />} />
            <Route path="/welcome" element={<Onboarding />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/data" element={<Data />} />
            <Route path="/data/files/:id" element={<FileReview />} />
            <Route path="/intelligence" element={<Intelligence area="business" />} />
            <Route path="/intelligence/customers" element={<Intelligence area="customers" />} />
            <Route path="/intelligence/products" element={<Intelligence area="products" />} />
            <Route path="/market" element={<Market />} />
            <Route path="/opportunities" element={<Opportunities />} />
            <Route path="/opportunities/:id" element={<OpportunityDetail />} />
            <Route path="/strategies" element={<Strategies />} />
            <Route path="/strategies/:id" element={<StrategyDetail />} />
            <Route path="/execution" element={<Execution />} />
            <Route path="/work" element={<Work />} />
            <Route path="/work/tasks/:id" element={<TaskDetail />} />
            <Route path="/work/people/:id" element={<PersonDetail />} />
            <Route path="/work/warnings/:id" element={<WarningDetail />} />
            <Route path="/integrations" element={<Integrations />} />
            <Route path="/performance" element={<Performance />} />
            <Route path="/notifications" element={<Notifications />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="/ai/jobs/:id" element={<AiJob />} />
            <Route path="/design" element={<Catalog />} />
            {/* legacy paths */}
            <Route path="/intake" element={<Navigate to="/data?tab=uploads" replace />} />
            <Route path="/intake/:id" element={<Redirect to={(p) => `/data/files/${p.id}`} />} />
            <Route path="/data/imports" element={<Navigate to="/data?tab=history" replace />} />
            <Route path="/approvals" element={<Navigate to="/execution" replace />} />
            <Route path="/tasks" element={<Navigate to="/work" replace />} />
            <Route path="/tasks/:id" element={<Redirect to={(p) => `/work/tasks/${p.id}`} />} />
            <Route path="/team" element={<Navigate to="/work?tab=people" replace />} />
            <Route path="/team/warnings/:id" element={<Redirect to={(p) => `/work/warnings/${p.id}`} />} />
            <Route path="/team/:id" element={<Redirect to={(p) => `/work/people/${p.id}`} />} />
            <Route path="/warnings" element={<Navigate to="/work?tab=accountability" replace />} />
            <Route path="/ai" element={<Navigate to="/admin?tab=ai" replace />} />
            <Route path="/ai-controls" element={<Navigate to="/admin?tab=ai" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </AppShell>
  );
}

function Root() {
  const t = useT();
  const [state, setState] = useState<{ me: Me; ws: WorkspaceCtx | null } | null | 'loading'>('loading');
  const refresh = useCallback(async () => { setState(await loadSession()); }, []);
  useEffect(() => { refresh(); }, [refresh]);
  if (state === 'loading') return <div className="grid min-h-dvh place-items-center"><Skeleton className="h-10 w-48" /></div>;
  if (!state) return <AuthScreen onDone={refresh} />;
  if (!state.ws) return <AuthScreen onDone={refresh} noWorkspace />;
  return (
    <SessionProvider me={state.me} ws={state.ws} onRefresh={refresh}>
      <WorkspaceRoutes />
      <span className="sr-only">{t('Growth Intelligence')}</span>
    </SessionProvider>
  );
}

export default function App() {
  return (
    <PrefsShell>
      <TooltipProvider delay={300}>
        <BrowserRouter>
          <Toaster position="bottom-right" closeButton toastOptions={{ className: 'font-sans' }} />
          <Routes>
            <Route path="/invite" element={<AcceptInvite />} />
            <Route path="/verify" element={<VerifyEmail />} />
            <Route path="*" element={<Root />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </PrefsShell>
  );
}

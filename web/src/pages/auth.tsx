import { useEffect, useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { api, setCsrf } from '../api';
import { COMPANIES, mockOn, setMockPersona, type ProfileId } from '../mock';
import { useT } from '../i18n';
import { readLocalPrefs } from '../app/session';
import { cn } from '../design-system/cn';
import { Logo } from '../design-system/logo';
import { NodeGrid } from '../design-system/patterns';
import { Alert, Button, Field, Input, Select } from '../design-system/primitives';

const EDITIONS = [
  { id: 'universal-starter', label: 'Small or medium business', hint: 'Any sector. Sales, customers, products or services, costs and teams.' },
  { id: 'retail', label: 'Shop or chain of shops', hint: 'Stores, products, stock and point-of-sale data.' },
  { id: 'services', label: 'Services or agency', hint: 'Clients, invoices, projects and retainers.' },
];

function Brand({ children }: { children: ReactNode }) {
  const t = useT();
  return (
    <div className="grid grid-cols-1 min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative hidden overflow-hidden bg-deep p-12 text-[#f4f5ef] lg:flex lg:flex-col">
        <Logo />
        <div className="relative mt-auto max-w-md">
          <p className="font-heading text-[2.25rem] font-bold leading-[1.12] tracking-[-0.02em]">{t('See beyond the numbers.')}</p>
          <p className="mt-5 text-[1.0625rem] leading-relaxed text-[#c9d6d1]">{t('Understand your business, discover opportunities backed by your own records, and turn them into measured growth.')}</p>
          <ul className="mt-8 grid gap-3 text-sm text-[#e5eae5]">
            {['Drop in any business file — we organise it', 'Every recommendation shows its evidence', 'You approve before anything important happens'].map((s) => (
              <li key={s} className="flex gap-3"><span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-[#bfe66b] text-[#153b3a]"><Check className="size-3.5" aria-hidden /></span>{t(s)}</li>
            ))}
          </ul>
        </div>
        <NodeGrid className="pointer-events-none absolute -end-10 top-24 h-[340px] w-[480px] text-[#24504d]" />
      </aside>
      <main className="flex flex-col bg-background px-6 py-10 sm:px-12">
        <div className="lg:hidden"><Logo tone="onLight" /></div>
        <div className="mx-auto my-auto w-full max-w-md py-10">{children}</div>
      </main>
    </div>
  );
}

const loginSchema = z.object({ email: z.string().email('Enter a valid email address'), password: z.string().min(1, 'Enter your password') });
const accountSchema = z.object({ fullName: z.string().trim().min(2, 'Enter your name'), email: z.string().email('Enter a valid email address'), password: z.string().min(10, 'Use at least 10 characters') });
const companySchema = z.object({ companyName: z.string().trim().min(2, 'Enter your business name'), city: z.string().trim().max(80).optional(), country: z.string().trim().max(80).optional(), editionId: z.string(), currency: z.string().regex(/^[A-Z]{3}$/, 'Use a 3-letter code such as EUR, USD, MAD') });

/** Mock mode: one card per demo persona instead of a password form. */
function PersonaPicker({ onDone }: { onDone: () => void }) {
  const t = useT();
  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground">{t('Demo mode: pick a workspace. All data is synthetic.')}</p>
      {(Object.keys(COMPANIES) as ProfileId[]).map((k) => (
        <button key={k} type="button" onClick={() => { setMockPersona(k); onDone(); }} className="grid gap-0.5 rounded-lg border border-border bg-card p-4 text-start transition-colors hover:border-primary hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-primary">
          <span className="font-medium">{COMPANIES[k].name}</span>
          <span className="text-sm text-muted-foreground">{t(COMPANIES[k].editionName)} · {COMPANIES[k].owner}</span>
        </button>))}
    </div>
  );
}

const SignIn = ({ onDone }: { onDone: () => void }) => (mockOn() ? <PersonaPicker onDone={onDone} /> : <PasswordSignIn onDone={onDone} />);

function PasswordSignIn({ onDone }: { onDone: () => void }) {
  const t = useT();
  const [err, setErr] = useState<string | null>(null);
  const f = useForm<z.infer<typeof loginSchema>>({ resolver: zodResolver(loginSchema) });
  return (
    <form noValidate className="grid gap-5" onSubmit={f.handleSubmit(async (v) => { setErr(null); try { const r = await api('/auth/login', { body: v }); setCsrf(r.csrfToken); onDone(); } catch (e) { setErr((e as Error).message); } })}>
      <Field label={t('Email')} error={f.formState.errors.email && t(f.formState.errors.email.message!)}><Input type="email" autoComplete="email" aria-invalid={!!f.formState.errors.email} {...f.register('email')} /></Field>
      <Field label={t('Password')} error={f.formState.errors.password && t(f.formState.errors.password.message!)}><Input type="password" autoComplete="current-password" aria-invalid={!!f.formState.errors.password} {...f.register('password')} /></Field>
      {err && <Alert tone="critical">{t(err)}</Alert>}
      <Button variant="primary" size="lg" type="submit" loading={f.formState.isSubmitting}>{t('Sign in')}</Button>
    </form>
  );
}

function Register({ onDone }: { onDone: () => void }) {
  const t = useT();
  const [step, setStep] = useState(0);
  const [account, setAccount] = useState<z.infer<typeof accountSchema> | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const a = useForm<z.infer<typeof accountSchema>>({ resolver: zodResolver(accountSchema) });
  const c = useForm<z.infer<typeof companySchema>>({ resolver: zodResolver(companySchema), defaultValues: { editionId: 'universal-starter', currency: 'EUR' } });
  const edition = c.watch('editionId');
  return (
    <div className="grid gap-6">
      <ol className="flex items-center gap-2 text-xs font-medium" aria-label={t('Progress')}>
        {[t('About you'), t('Your business')].map((s, i) => (
          <li key={s} className="flex items-center gap-2" aria-current={i === step ? 'step' : undefined}>
            <span className={cn('grid size-6 place-items-center rounded-full', i < step ? 'bg-primary text-primary-foreground' : i === step ? 'bg-primary-soft text-primary-text ring-1 ring-primary' : 'bg-surface-secondary text-muted-foreground')}>{i < step ? <Check className="size-3.5" /> : i + 1}</span>
            <span className={i === step ? 'text-foreground' : 'text-muted-foreground'}>{s}</span>{i === 0 && <span className="h-px w-8 bg-border" aria-hidden />}
          </li>
        ))}
      </ol>
      {step === 0 ? (
        <form key="account" noValidate className="grid gap-5" onSubmit={a.handleSubmit((v) => { setAccount(v); setStep(1); })}>
          <Field label={t('Your name')} error={a.formState.errors.fullName && t(a.formState.errors.fullName.message!)}><Input autoComplete="name" aria-invalid={!!a.formState.errors.fullName} {...a.register('fullName')} /></Field>
          <Field label={t('Work email')} error={a.formState.errors.email && t(a.formState.errors.email.message!)}><Input type="email" autoComplete="email" aria-invalid={!!a.formState.errors.email} {...a.register('email')} /></Field>
          <Field label={t('Password')} hint={t('At least 10 characters.')} error={a.formState.errors.password && t(a.formState.errors.password.message!)}><Input type="password" autoComplete="new-password" aria-invalid={!!a.formState.errors.password} {...a.register('password')} /></Field>
          <Button variant="primary" size="lg" type="submit">{t('Continue')}<ArrowRight className="rtl:-scale-x-100" /></Button>
        </form>
      ) : (
        <form key="company" noValidate className="grid gap-5" onSubmit={c.handleSubmit(async (v) => {
          setErr(null);
          try {
            const r = await api('/auth/register', { body: { ...account, companyName: v.companyName, editionId: v.editionId, currency: v.currency, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', locale: readLocalPrefs().locale ?? 'en' } });
            setCsrf(r.csrfToken);
            if (v.city || v.country) await api('/profile', { method: 'PUT', body: { identity: { legalName: v.companyName, city: v.city || undefined, country: v.country || undefined } } }).catch(() => {});
            window.location.assign('/welcome');
          } catch (e) { setErr((e as Error).message); }
        })}>
          <Field label={t('Business name')} error={c.formState.errors.companyName && t(c.formState.errors.companyName.message!)}><Input autoComplete="organization" aria-invalid={!!c.formState.errors.companyName} {...c.register('companyName')} /></Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={t('City')}><Input autoComplete="address-level2" {...c.register('city')} /></Field>
            <Field label={t('Country')}><Input autoComplete="country-name" {...c.register('country')} /></Field>
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-1.5 text-sm font-medium">{t('Which is closest to your business?')}</legend>
            {EDITIONS.map((e) => (
              <label key={e.id} className={cn('flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border px-4 py-3 transition-colors', edition === e.id ? 'border-primary bg-primary-soft' : 'border-border bg-surface hover:border-input')}>
                <input type="radio" value={e.id} className="mt-1 size-4 accent-[var(--primary)]" {...c.register('editionId')} />
                <span><span className="block text-sm font-semibold">{t(e.label)}</span><span className="block text-[0.8125rem] text-muted-foreground">{t(e.hint)}</span></span>
              </label>
            ))}
            <p className="text-xs text-muted-foreground">{t('You can change this later. It only adjusts wording and suggestions; all features stay available.')}</p>
          </fieldset>
          <Field label={t('Currency you work in')} error={c.formState.errors.currency && t(c.formState.errors.currency.message!)}>
            <Select {...c.register('currency')}>{['EUR', 'USD', 'GBP', 'MAD', 'DZD', 'TND', 'AED', 'SAR', 'CAD', 'CHF', 'XOF'].map((x) => <option key={x}>{x}</option>)}</Select>
          </Field>
          {err && <Alert tone="critical">{t(err)}</Alert>}
          <div className="flex gap-2">
            <Button variant="ghost" size="lg" onClick={() => setStep(0)}><ArrowLeft className="rtl:-scale-x-100" />{t('Back')}</Button>
            <Button variant="primary" size="lg" type="submit" className="flex-1" loading={c.formState.isSubmitting}>{t('Create my workspace')}</Button>
          </div>
        </form>
      )}
    </div>
  );
}

export function AuthScreen({ onDone, noWorkspace }: { onDone: () => void; noWorkspace?: boolean }) {
  const t = useT();
  const [mode, setMode] = useState<'in' | 'up'>('in');
  return (
    <Brand>
      <h1 className="text-[1.75rem] font-bold tracking-[-0.02em]">{mode === 'in' ? t('Welcome back') : t('Create your workspace')}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{mode === 'in' ? t('Sign in to see how your business is doing.') : t('Two short steps. Connecting other tools is optional and can come later.')}</p>
      {noWorkspace && <Alert tone="warning" className="mt-6">{t('Your account is not part of an active company workspace. Ask for an invitation or create a workspace.')}</Alert>}
      <div className="mt-8">{mode === 'in' ? <SignIn onDone={onDone} /> : <Register onDone={onDone} />}</div>
      <p className="mt-8 text-sm text-muted-foreground">
        {mode === 'in' ? t('New here?') : t('Already have an account?')}{' '}
        <button className="cursor-pointer font-semibold text-primary-text underline-offset-4 hover:underline" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>{mode === 'in' ? t('Create a workspace') : t('Sign in')}</button>
      </p>
    </Brand>
  );
}

export function AcceptInvite() {
  const t = useT();
  const [sp] = useSearchParams();
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const schema = z.object({ fullName: z.string().trim().min(2, 'Enter your name'), password: z.string().min(10, 'Use at least 10 characters') });
  const f = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  return (
    <Brand>
      <h1 className="text-[1.75rem] font-bold">{t('Join your team')}</h1>
      {done ? <><p className="mt-3 text-sm text-muted-foreground">{t('Your account is ready.')}</p><a href="/" className="mt-6 inline-flex h-11 items-center rounded-md bg-primary px-5 font-medium text-primary-foreground no-underline">{t('Sign in')}</a></> : (
        <form noValidate className="mt-8 grid gap-5" onSubmit={f.handleSubmit(async (v) => { setErr(null); try { await api('/auth/accept-invite', { body: { ...v, token: sp.get('token') } }); setDone(true); } catch (e) { setErr((e as Error).message); } })}>
          <Field label={t('Your name')} error={f.formState.errors.fullName && t(f.formState.errors.fullName.message!)}><Input {...f.register('fullName')} /></Field>
          <Field label={t('Choose a password')} hint={t('At least 10 characters.')} error={f.formState.errors.password && t(f.formState.errors.password.message!)}><Input type="password" autoComplete="new-password" {...f.register('password')} /></Field>
          {err && <Alert tone="critical">{t(err)}</Alert>}
          <Button variant="primary" size="lg" type="submit" loading={f.formState.isSubmitting}>{t('Join')}</Button>
        </form>
      )}
    </Brand>
  );
}

export function VerifyEmail() {
  const t = useT();
  const [sp] = useSearchParams();
  const [state, setState] = useState<'pending' | 'ok' | string>('pending');
  useEffect(() => { api('/auth/verify', { body: { token: sp.get('token') } }).then(() => setState('ok'), (e) => setState((e as Error).message)); }, [sp]);
  return (
    <Brand>
      <h1 className="text-[1.75rem] font-bold">{t('Email confirmation')}</h1>
      <div className="mt-6">{state === 'pending' ? <p className="text-sm text-muted-foreground">{t('Checking your link…')}</p> : state === 'ok' ? <Alert tone="success" title={t('Your email is confirmed.')} action={<a href="/">{t('Continue')}</a>} /> : <Alert tone="critical">{t(state)}</Alert>}</div>
    </Brand>
  );
}

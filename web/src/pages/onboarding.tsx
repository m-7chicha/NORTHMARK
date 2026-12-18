import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Plus } from 'lucide-react';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { ProcessingList, useUpload, type Uploaded } from '../app/upload';
import { cn } from '../design-system/cn';
import { Alert, Button, Card, Details, Field, Input, Select, Textarea } from '../design-system/primitives';
import { FileDropZone, PageHeader, Stepper } from '../design-system/patterns';

const STEPS = ['What you do', 'Your goals', 'Locations and teams', 'Your business information', 'Invite your team', 'Review your profile'];
const KEYS = ['model', 'objectives', 'structure', 'data', 'team', 'review'];
const CHANNELS = ['Physical shop', 'Website / online shop', 'Marketplaces', 'Phone / WhatsApp', 'Sales team', 'Wholesale / B2B', 'Social media'];
const MODELS = [['b2c', 'We sell to individuals'], ['b2b', 'We sell to other businesses'], ['products', 'We sell products'], ['services', 'We sell services'], ['subscriptions', 'Customers pay regularly (subscriptions, retainers)']];
const HINTS: Record<string, { sell: string; customers: string; goals: string[] }> = {
  shop: { sell: 'Example: “Groceries, dairy, drinks and cleaning products.”', customers: 'Example: “Families in the neighbourhood, a few cafés that buy in bulk.”',
    goals: ['Never run out of best-sellers', 'Stop losing money on stock', 'Improve profit margins', 'Bring customers back more often', 'Reduce costs'] },
  ecommerce: { sell: 'Example: “Phone accessories and small home gadgets, sold on Instagram and TikTok.”', customers: 'Example: “Young adults in the big cities, paying cash on delivery.”',
    goals: ['Deliver more orders, return fewer', 'Collect cash on delivery faster', 'Make ads profitable', 'Improve profit margins', 'Bring customers back more often'] },
  sme: { sell: 'Example: “Air-conditioning installation and maintenance contracts for hotels and clinics.”', customers: 'Example: “Hotels, clinics, schools and factories in Algiers and Oran.”',
    goals: ['Keep enough cash ahead', 'Deliver projects on time and on margin', 'Win and keep key clients', 'Organise the team and follow-up', 'Reduce dependence on one person or supplier'] },
};
const GOALS = ['Win more customers', 'Bring customers back more often', 'Increase average sale value', 'Improve profit margins', 'Reduce costs', 'Launch new products or services', 'Grow into new markets or channels', 'Organise the team and follow-up'];

function Chips({ options, value, onChange }: { options: [string, string][]; value: string[]; onChange: (v: string[]) => void }) {
  const t = useT();
  return (
    <div className="flex flex-wrap gap-2">
      {options.map(([v, l]) => {
        const on = value.includes(v);
        return <button key={v} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== v) : [...value, v])}
          className={cn('inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm transition-colors', on ? 'border-primary bg-primary-soft font-medium text-primary-text' : 'border-border bg-surface hover:border-input')}>
          {on && <Check className="size-4" aria-hidden />}{t(l)}
        </button>;
      })}
    </div>
  );
}

export default function Onboarding() {
  const t = useT();
  const nav = useNavigate();
  const { can, notify, refreshCounters, ws } = useSession();
  const H = HINTS[ws.workspace?.profile ?? ''];
  const profile = useApi<any>('/profile');
  const ob = useApi<any>('/onboarding');
  const branches = useApi<any[]>('/branches');
  const depts = useApi<any[]>('/departments');
  const roles = useApi<any>(can('admin:read') ? '/roles' : null);
  const [step, setStep] = useState(0);
  const [form, setForm] = useState({ productsServices: '', targetCustomers: '', salesChannels: [] as string[], businessModels: [] as string[], objectives: [] as string[], otherGoal: '' });
  const [newBranch, setNewBranch] = useState(''); const [newDept, setNewDept] = useState('');
  const [invite, setInvite] = useState({ email: '', roleId: '' });
  const [invites, setInvites] = useState<{ email: string; url: string; sent: boolean }[]>([]);
  const [files, setFiles] = useState<Uploaded[]>([]);
  const [aiUse, setAiUse] = useState(true);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const { upload, busy } = useUpload();

  useEffect(() => {
    const d = profile.data?.data;
    if (!d) return;
    setForm((f) => ({ ...f, productsServices: d.productsServices ?? '', targetCustomers: d.targetCustomers ?? '', salesChannels: d.salesChannels ?? [], businessModels: d.businessModels ?? profile.data.company.business_models ?? [], objectives: (d.objectives ?? []).map((o: any) => o.title) }));
  }, [profile.data]);
  useEffect(() => { if (ob.data?.steps) { const first = KEYS.findIndex((k) => !ob.data.steps[k]); if (first > 0) setStep(first); } }, [ob.data]);
  useEffect(() => { if (roles.data && !invite.roleId) setInvite((i) => ({ ...i, roleId: roles.data.roles.find((r: any) => r.key === 'manager')?.id ?? '' })); }, [roles.data]);

  const mark = (status: 'done' | 'skipped', finished = false) => api('/onboarding', { method: 'PUT', body: { step: KEYS[step], status, finished } });
  const next = async (status: 'done' | 'skipped' = 'done') => {
    setErr(null); setSaving(true);
    try {
      if (status === 'done' && step === 0) await api('/profile', { method: 'PUT', body: { productsServices: form.productsServices, targetCustomers: form.targetCustomers, salesChannels: form.salesChannels, businessModels: form.businessModels } });
      if (status === 'done' && step === 1) await api('/profile', { method: 'PUT', body: { objectives: [...form.objectives, ...(form.otherGoal.trim() ? [form.otherGoal.trim()] : [])].map((title) => ({ title })) } });
      const last = step === STEPS.length - 1;
      await mark(status, last);
      if (last) { notify(t('Your workspace is ready')); refreshCounters(); nav('/'); } else { setStep(step + 1); profile.reload(); }
    } catch (e) { setErr((e as Error).message); } finally { setSaving(false); }
  };

  const optional = [2, 3, 4].includes(step);
  const d = profile.data?.data ?? {};
  return (
    <div>
      <PageHeader title={t('Set up your business')} description={t('A few short questions so the analysis understands your business. Skip anything that does not apply — you can change everything later in Business Profile.')} />
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[260px_minmax(0,1fr)]">
        <div className="lg:sticky lg:top-24 lg:self-start"><Stepper steps={STEPS} current={step} onStep={setStep} /></div>
        <Card className="min-w-0">
          <div className="grid gap-6 p-6 sm:p-8">
            <div><p className="num text-xs font-medium text-muted-foreground">{t('Step')} {step + 1} {t('of')} {STEPS.length}{optional && ` · ${t('optional')}`}</p><h2 className="mt-1 text-xl font-bold">{t(STEPS[step])}</h2></div>

            {step === 0 && <>
              <Field label={t('What do you sell?')} hint={`${t('In your own words.')} ${t(H?.sell ?? 'Example: “Specialty coffee beans, brewing equipment and barista training.”')}`}><Textarea value={form.productsServices} onChange={(e) => setForm({ ...form, productsServices: e.target.value })} /></Field>
              <Field label={t('Who are your customers?')} hint={t(H?.customers ?? 'Example: “Cafés and offices in the city, plus coffee lovers who order online.”')}><Textarea value={form.targetCustomers} onChange={(e) => setForm({ ...form, targetCustomers: e.target.value })} /></Field>
              <div className="grid gap-2"><p className="text-sm font-medium">{t('How does your business work?')} <span className="font-normal text-muted-foreground">({t('choose all that apply')})</span></p><Chips options={MODELS as [string, string][]} value={form.businessModels} onChange={(v) => setForm({ ...form, businessModels: v })} /></div>
              <div className="grid gap-2"><p className="text-sm font-medium">{t('Where do you sell?')}</p><Chips options={CHANNELS.map((c) => [c, c])} value={form.salesChannels} onChange={(v) => setForm({ ...form, salesChannels: v })} /></div>
            </>}

            {step === 1 && <>
              <p className="text-sm text-muted-foreground">{t('We use your goals to rank opportunities. Pick up to four.')}</p>
              <Chips options={(H?.goals ?? GOALS).map((g) => [g, g])} value={form.objectives} onChange={(v) => setForm({ ...form, objectives: v.slice(0, 4) })} />
              <Field label={t('Another goal (optional)')}><Input value={form.otherGoal} onChange={(e) => setForm({ ...form, otherGoal: e.target.value })} placeholder={t('e.g. Open a second shop next year')} /></Field>
            </>}

            {step === 2 && <>
              <p className="text-sm text-muted-foreground">{t('Add your shops, offices or warehouses, and the teams that work in them. A single location? You can skip this.')}</p>
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <div className="grid content-start gap-3"><p className="text-sm font-semibold">{t('Locations')}</p>
                  <ul className="grid gap-2">{branches.data?.map((b) => <li key={b.id} className="rounded-md border border-border px-3 py-2 text-sm">{b.name}</li>)}</ul>
                  {can('admin:manage') && <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (!newBranch.trim()) return; try { await api('/branches', { body: { name: newBranch.trim() } }); setNewBranch(''); branches.reload(); } catch (x) { notify((x as Error).message, 'error'); } }}>
                    <Input value={newBranch} onChange={(e) => setNewBranch(e.target.value)} placeholder={t('e.g. Downtown store')} aria-label={t('New location')} /><Button type="submit" aria-label={t('Add location')}><Plus /></Button></form>}
                </div>
                <div className="grid content-start gap-3"><p className="text-sm font-semibold">{t('Departments')}</p>
                  <ul className="grid gap-2">{depts.data?.map((x) => <li key={x.id} className="rounded-md border border-border px-3 py-2 text-sm">{x.name}</li>)}</ul>
                  {can('admin:manage') && <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (!newDept.trim()) return; try { await api('/departments', { body: { name: newDept.trim() } }); setNewDept(''); depts.reload(); } catch (x) { notify((x as Error).message, 'error'); } }}>
                    <Input value={newDept} onChange={(e) => setNewDept(e.target.value)} placeholder={t('e.g. Sales')} aria-label={t('New department')} /><Button type="submit" aria-label={t('Add department')}><Plus /></Button></form>}
                </div>
              </div>
            </>}

            {step === 3 && <>
              <p className="text-sm text-muted-foreground">{t('The more you add, the more useful the analysis. Good first files: a sales export, your product list with costs, and your expenses.')}</p>
              <FileDropZone compact busy={busy} aiUse={aiUse} onAiUse={setAiUse} onFiles={async (f) => { const r = await upload(f, aiUse); setFiles((c) => [...r, ...c]); }} />
              <ProcessingList files={files} />
              {can('integrations:read') && <p className="text-sm text-muted-foreground">{t('Use Shopify, Square or Meta Ads?')} <Link to="/integrations">{t('Connect them in Connected Platforms')}</Link> — {t('optional, and you can do it any time.')}</p>}
            </>}

            {step === 4 && <>
              <p className="text-sm text-muted-foreground">{t('Invite the people who will review opportunities, run tasks or upload documents. They only see what their role allows.')}</p>
              {can('admin:manage') && roles.data ? (
                <form className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_200px_auto] sm:items-end" onSubmit={async (e) => { e.preventDefault(); try { const r = await api('/members/invite', { body: invite }); setInvites((c) => [...c, { email: invite.email, url: r.inviteUrl, sent: r.emailSent }]); setInvite({ ...invite, email: '' }); } catch (x) { notify((x as Error).message, 'error'); } }}>
                  <Field label={t('Email')}><Input type="email" required value={invite.email} onChange={(e) => setInvite({ ...invite, email: e.target.value })} /></Field>
                  <Field label={t('Role')}><Select value={invite.roleId} onChange={(e) => setInvite({ ...invite, roleId: e.target.value })}>{roles.data.roles.filter((r: any) => r.key !== 'owner').map((r: any) => <option key={r.id} value={r.id}>{t(r.name)}</option>)}</Select></Field>
                  <Button type="submit" variant="secondary">{t('Invite')}</Button>
                </form>
              ) : <Alert tone="info">{t('Only administrators can invite people.')}</Alert>}
              {invites.length > 0 && <ul className="grid gap-2">{invites.map((i) => (
                <li key={i.email} className="grid gap-1 rounded-md border border-border p-3 text-sm"><span className="font-medium">{i.email}</span>
                  <span className="text-muted-foreground">{i.sent ? t('Invitation email sent.') : t('Email delivery is not set up. Share this one-time link with them:')}</span>
                  {!i.sent && <input readOnly value={i.url} onFocus={(e) => e.target.select()} className="h-9 rounded border border-border bg-surface-secondary px-2 text-xs" aria-label={t('Invitation link')} />}
                </li>
              ))}</ul>}
            </>}

            {step === 5 && profile.data && <>
              <p className="text-sm text-muted-foreground">{t('This is what the platform knows about your business. Correct anything in Business Profile at any time.')}</p>
              <Details items={[
                [t('Business'), profile.data.company.name], [t('Location'), [d.identity?.city, d.identity?.country].filter(Boolean).join(', ') || '—'],
                [t('What you sell'), d.productsServices || '—'], [t('Customers'), d.targetCustomers || '—'],
                [t('How you sell'), (d.salesChannels ?? []).map((c: string) => t(c)).join(', ') || '—'], [t('Goals'), (d.objectives ?? []).map((o: any) => t(o.title)).join(' · ') || '—'],
                [t('Locations'), branches.data?.map((b) => b.name).join(', ') || '—'], [t('Departments'), depts.data?.map((x) => x.name).join(', ') || '—'],
                [t('Currency'), profile.data.company.currency],
              ]} />
              <Link to="/profile" className="text-sm">{t('Edit the full profile')}</Link>
            </>}

            {err && <Alert tone="critical">{err}</Alert>}
            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-5">
              {step > 0 && <Button variant="ghost" onClick={() => setStep(step - 1)}><ArrowLeft className="rtl:-scale-x-100" />{t('Back')}</Button>}
              <div className="ms-auto flex flex-wrap gap-2">
                {(optional || step < 2) && step < STEPS.length - 1 && <Button variant="ghost" onClick={() => next('skipped')} disabled={saving}>{t('Skip for now')}</Button>}
                <Button variant="primary" onClick={() => next('done')} loading={saving}>{step === STEPS.length - 1 ? t('Go to my Growth Overview') : t('Save and continue')}{step < STEPS.length - 1 && <ArrowRight className="rtl:-scale-x-100" />}</Button>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

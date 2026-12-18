import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { History } from 'lucide-react';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { Button, Card, CardBody, CardHeader, Field, Input, Skeleton, Textarea } from '../design-system/primitives';
import { PageHeader } from '../design-system/patterns';

interface ProfileForm { legalName: string; tradingName: string; website: string; city: string; country: string; description: string; industry: string; businessModels: string; salesChannels: string; existingTools: string; productsServices: string; targetCustomers: string; objectives: string }
const list = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);

export default function Profile() {
  const t = useT();
  const { can, fmt, notify, ws } = useSession();
  const { data, loading, reload } = useApi<any>('/profile');
  const f = useForm<ProfileForm>();
  useEffect(() => {
    if (!data) return;
    const d = data.data ?? {};
    f.reset({
      legalName: d.identity?.legalName ?? '', tradingName: d.identity?.tradingName ?? '', website: d.identity?.website ?? '', city: d.identity?.city ?? '', country: d.identity?.country ?? '', description: d.identity?.description ?? '',
      industry: d.industry ?? '', businessModels: (d.businessModels ?? data.company.business_models ?? []).join(', '), salesChannels: (d.salesChannels ?? []).join(', '), existingTools: (d.existingTools ?? []).join(', '),
      productsServices: d.productsServices ?? '', targetCustomers: d.targetCustomers ?? '', objectives: (d.objectives ?? []).map((o: any) => o.title).join('\n'),
    });
  }, [data]);
  if (loading || !data) return <div className="grid gap-4"><Skeleton className="h-10 w-72" /><Skeleton className="h-96" /></div>;
  const ro = !can('profile:write');
  const save = f.handleSubmit(async (v) => {
    await api('/profile', { method: 'PUT', body: {
      identity: { legalName: v.legalName, tradingName: v.tradingName, website: v.website, city: v.city, country: v.country, description: v.description },
      industry: v.industry, businessModels: list(v.businessModels), salesChannels: list(v.salesChannels), existingTools: list(v.existingTools),
      productsServices: v.productsServices, targetCustomers: v.targetCustomers, objectives: v.objectives.split('\n').map((x) => x.trim()).filter(Boolean).map((title) => ({ title: title.slice(0, 200) })),
    } });
    notify(t('Profile saved as a new version'));
    reload();
  });
  return (
    <form onSubmit={save}>
      <PageHeader title={t(ws.workspace?.profile === 'shop' ? 'Shop profile' : 'Business profile')} description={t('How the platform understands your business. It shapes the wording, the analysis and which opportunities are suggested. Every change is kept as a version.')}
        meta={<><span>{t('Version')} {data.version}</span><span>{t('Updated')} {fmt.dateTime(data.updated_at)}</span><span>{data.company.name} · {data.company.currency}</span></>}
        actions={!ro && <Button type="submit" variant="primary" loading={f.formState.isSubmitting} disabled={!f.formState.isDirty}>{t('Save changes')}</Button>} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="grid gap-6">
          <Card><CardHeader title={t('Who you are')} /><CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={t('Legal name')}><Input disabled={ro} {...f.register('legalName')} /></Field>
            <Field label={t('Trading name')}><Input disabled={ro} {...f.register('tradingName')} /></Field>
            <Field label={t('City')}><Input disabled={ro} {...f.register('city')} /></Field>
            <Field label={t('Country')}><Input disabled={ro} {...f.register('country')} /></Field>
            <Field label={t('Website')}><Input disabled={ro} type="url" {...f.register('website')} /></Field>
            <Field label={t('Industry')}><Input disabled={ro} {...f.register('industry')} /></Field>
            <Field label={t('Short description')} className="sm:col-span-2"><Textarea disabled={ro} {...f.register('description')} /></Field>
          </CardBody></Card>
          <Card><CardHeader title={t('What you sell and to whom')} /><CardBody className="grid gap-4">
            <Field label={t('Products and services')}><Textarea disabled={ro} {...f.register('productsServices')} /></Field>
            <Field label={t('Customers')}><Textarea disabled={ro} {...f.register('targetCustomers')} /></Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label={t('Business models')} hint={t('Separate with commas, e.g. b2c, services')}><Input disabled={ro} {...f.register('businessModels')} /></Field>
              <Field label={t('Sales channels')} hint={t('Separate with commas')}><Input disabled={ro} {...f.register('salesChannels')} /></Field>
            </div>
            <Field label={t('Tools you already use')} hint={t('Separate with commas, e.g. Shopify, Excel, QuickBooks')}><Input disabled={ro} {...f.register('existingTools')} /></Field>
          </CardBody></Card>
          <Card><CardHeader title={t('Goals')} description={t('Opportunities that support these goals are ranked higher.')} /><CardBody>
            <Field label={t('One goal per line')}><Textarea disabled={ro} rows={5} {...f.register('objectives')} /></Field>
          </CardBody></Card>
        </div>
        <Card className="h-fit"><CardHeader title={t('Version history')} icon={<History />} /><CardBody>
          <ol className="grid gap-3">{data.versions.map((v: any) => (
            <li key={v.version} className="flex items-center justify-between gap-3 border-b border-border pb-3 text-sm last:border-0"><span className="font-medium">{t('Version')} {v.version}</span><span className="text-muted-foreground">{fmt.dateTime(v.created_at)}</span></li>
          ))}</ol>
        </CardBody></Card>
      </div>
    </form>
  );
}

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Globe2, Search } from 'lucide-react';
import { api, useApi } from '../api';
import { useT } from '../i18n';
import { SectionGuide } from './ops/guide';
import { useSession } from '../app/session';
import { Alert, Button, Card, CardBody, Field, Input } from '../design-system/primitives';
import { EmptyState, FindingCard, PageHeader, Section } from '../design-system/patterns';

const EXAMPLES: Record<string, string[]> = {
  shop: ['What do other shops in my area charge for cooking oil and milk?', 'Which products sell more during Ramadan?', 'Are new supermarkets opening near me?'],
  ecommerce: ['What do other online stores charge for wireless earbuds?', 'Which delivery companies cover Constantine and Sétif best?', 'Which products are trending on TikTok in Algeria?'],
  sme: ['Who are the main HVAC maintenance companies in Algiers?', 'Typical prices for an energy audit of a hotel', 'Which sectors are investing in air conditioning this year?'],
};

export default function Market() {
  const t = useT();
  const nav = useNavigate();
  const { can, notify, advanced, ws } = useSession();
  const examples = EXAMPLES[ws.workspace?.profile ?? 'sme'] ?? EXAMPLES.sme;
  const cfg = useApi<any>(can('ai:read') ? '/ai/config' : null);
  const findings = useApi<any[]>('/findings?module=market&limit=50');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const available = cfg.data?.research.available;
  const ask = async () => { if (q.trim().length < 3) return; setBusy(true); try { const j = await api('/ai/jobs', { body: { taskType: 'research_market', input: { query: q.trim() } } }); if (ws.workspace?.profile === 'shop') { notify(t('Added to your research results')); setQ(''); setBusy(false); findings.reload(); } else nav(`/ai/jobs/${j.id}`); } catch (e) { notify((e as Error).message, 'error'); setBusy(false); } };
  return (
    <div>
      <PageHeader title={t('Market Intelligence')} description={t('Research competitors, prices, demand and market gaps from public sources. Every statement keeps its source link and date; facts, estimates and hypotheses are labelled. Nothing is invented.')} />
      <SectionGuide section="market" />
      {cfg.data && !available && <Alert tone="info" className="mb-6" title={t('Public web research is not switched on yet')}>{t('An administrator needs to add a search provider key. Everything else in the platform works without it.')}</Alert>}
      {can('ai:run') && (
        <Card className="mb-8"><CardBody className="grid gap-4">
          <form className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); ask(); }}>
            <Field label={t('What do you want to know about your market?')}><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Ask in plain words')} maxLength={300} /></Field>
            <Button type="submit" variant="primary" size="lg" loading={busy} disabled={q.trim().length < 3}><Search />{t('Research')}</Button>
          </form>
          <div className="flex flex-wrap gap-2">{examples.map((x) => <button key={x} type="button" onClick={() => setQ(t(x))} className="min-h-9 cursor-pointer rounded-full border border-border px-3 text-[0.8125rem] text-muted-foreground hover:border-input hover:text-foreground">{t(x)}</button>)}</div>
        </CardBody></Card>
      )}
      <Section title={t('Research results')}>
        {findings.data?.length ? <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{findings.data.map((f) => <FindingCard key={f.id} f={f} advanced={advanced} />)}</div>
          : <EmptyState icon={<Globe2 />} title={t('No research yet')} description={t('Ask a question above. Results list each source with its address and the date it was read, so you can check them yourself.')} />}
      </Section>
    </div>
  );
}

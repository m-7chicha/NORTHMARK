import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUp, FileSearch, Upload } from 'lucide-react';
import { api } from '../api';
import { useT } from '../i18n';
import { SectionGuide } from './ops/guide';
import { useSession } from '../app/session';
import { Alert, Button, buttonVariants, Card, CardBody, Spinner, Textarea } from '../design-system/primitives';
import { PageHeader } from '../design-system/patterns';
import { AnswerView, EvidenceTag } from './ops/kit';

interface Turn { q: string; jobId?: string; status: 'running' | 'done' | 'failed' | 'denied'; job?: any; error?: string }

const TITLE: Record<string, string> = { shop: 'AI Shop Assistant', ecommerce: 'AI Marketing & Growth Assistant', sme: 'AI Business Assistant' };
const INTRO: Record<string, string> = {
  shop: 'Ask about your shop in your own words. Answers come only from what you recorded — sales, stock, purchases, expenses — and say clearly what is missing.',
  ecommerce: 'Ask about orders, delivery, cash on delivery, campaigns and profit. The marketing, finance, operations, customer, product and supplier specialists work together; nothing is published or spent without your approval.',
  sme: 'Ask about cash, clients, projects, people and risks. Answers use only the records you are allowed to see and show where each figure comes from.',
};

/** Conversational assistant. Each question becomes an AI job: routed to the right specialist, permission-checked, and evidence-linked. */
export default function Assistant() {
  const t = useT();
  const { ws, notify } = useSession();
  const profile = ws.workspace?.profile ?? 'sme';
  const [turns, setTurns] = useState<Turn[]>([]);
  const [q, setQ] = useState('');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [turns]);

  const ask = async (question: string) => {
    if (question.trim().length < 3) return;
    setQ('');
    const idx = turns.length;
    setTurns((x) => [...x, { q: question, status: 'running' }]);
    try {
      const j = await api('/ai/jobs', { body: { taskType: 'ask', input: { question } } });
      setTurns((x) => x.map((tu, i) => (i === idx ? { ...tu, jobId: j.id } : tu)));
      for (let n = 0; n < 60; n++) {
        await new Promise((r) => setTimeout(r, n < 5 ? 600 : 1500));
        const s = await api(`/ai/jobs/${j.id}`);
        if (['succeeded', 'failed', 'denied'].includes(s.status)) {
          setTurns((x) => x.map((tu, i) => (i === idx ? { ...tu, status: s.status === 'succeeded' ? 'done' : s.status, job: s, error: s.error } : tu)));
          return;
        }
      }
      setTurns((x) => x.map((tu, i) => (i === idx ? { ...tu, status: 'failed', error: t('Still working — open the analysis later from AI history.') } : tu)));
    } catch (e) { setTurns((x) => x.map((tu, i) => (i === idx ? { ...tu, status: 'failed', error: (e as Error).message } : tu))); notify((e as Error).message, 'error'); }
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t(TITLE[profile])} description={t(INTRO[profile])} />
      <SectionGuide section="assistant" />
      {!turns.length && <Card className="mb-6"><CardBody className="grid gap-3">
        <p className="text-sm font-semibold">{t('Try one of these')}</p>
        <div className="flex flex-wrap gap-2">{(ws.workspace?.assistantExamples ?? []).map((e) => <Button key={e} variant="secondary" size="sm" onClick={() => ask(t(e))}>{t(e)}</Button>)}</div>
        <p className="text-xs text-muted-foreground">{t('You can also add a file (receipt, invoice, export) and then ask about it.')} <Link to="/data?tab=uploads" className="font-medium">{t('Add a file')}</Link></p>
      </CardBody></Card>}
      <ol className="grid gap-6" aria-live="polite">
        {turns.map((tu, i) => (
          <li key={i} className="grid gap-3">
            <p className="ms-auto max-w-[85%] rounded-lg rounded-ee-sm bg-primary px-4 py-2.5 text-sm text-primary-foreground">{tu.q}</p>
            <div className="rounded-lg border border-border bg-surface p-4 shadow-sm">
              {tu.status === 'running' && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Spinner />{t('Looking at your records…')}</p>}
              {tu.status === 'denied' && <Alert tone="warning" title={t('The AI was not allowed to do this')}>{tu.error} {t('An administrator can change what the AI may do in Administration › AI assistant.')}</Alert>}
              {tu.status === 'failed' && <Alert tone="critical" title={t('No answer')}>{tu.error}</Alert>}
              {tu.status === 'done' && tu.job && <JobAnswer job={tu.job} />}
            </div>
          </li>
        ))}
      </ol>
      <div ref={end} />
      <form className="sticky bottom-0 mt-6 flex items-end gap-2 bg-background/90 py-4 backdrop-blur" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
        <Textarea aria-label={t('Your question')} placeholder={t('Ask about your business…')} value={q} onChange={(e) => setQ(e.target.value)} className="min-h-12 flex-1" rows={2}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(q); } }} />
        <Link to="/data?tab=uploads" className={buttonVariants({ variant: 'secondary', size: 'icon' })} aria-label={t('Add a file')}><Upload /></Link>
        <Button type="submit" variant="primary" size="icon" aria-label={t('Ask')} disabled={q.trim().length < 3}><ArrowUp /></Button>
      </form>
    </div>
  );
}

function JobAnswer({ job }: { job: any }) {
  const t = useT();
  const a = job.output?.answer;
  return (
    <div className="grid gap-4">
      {a ? <AnswerView a={a} /> : job.findings?.length ? <div className="grid gap-2">{job.findings.map((f: any) => (
        <div key={f.id} className="grid gap-1 rounded-md border border-border px-3.5 py-3 text-sm"><span className="flex flex-wrap items-start justify-between gap-2"><span className="font-medium">{f.title}</span><EvidenceTag cls={f.evidence_class} /></span><span className="text-muted-foreground">{f.summary}</span></div>))}</div>
        : <p className="text-sm text-muted-foreground">{t('No finding: there is not enough recorded data for this question yet.')}</p>}
      {job.output?.narrative && <Alert tone="info" title={t('AI-written summary')}>{job.output.narrative.summary}</Alert>}
      <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><FileSearch className="size-3.5" aria-hidden />{job.specialist_id && <>{t('Routed to')} {job.specialist_id.replace(/_/g, ' ')} · </>}<Link to={`/ai/jobs/${job.id}`}>{t('See the evidence and what the AI was allowed to do')}</Link></p>
    </div>
  );
}

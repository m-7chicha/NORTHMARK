import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CircleCheck, CircleX } from 'lucide-react';
import { useApi } from '../api';
import { useT } from '../i18n';
import { useSession } from '../app/session';
import { cn } from '../design-system/cn';
import { Alert, Badge, buttonVariants, Card, CardBody, CardHeader, Details, Disclosure, Skeleton } from '../design-system/primitives';
import { EmptyState, FindingCard, PageHeader, Section, StatusBadge } from '../design-system/patterns';

const TASK: Record<string, string> = {
  analyze_finance: 'Business analysis', analyze_customers: 'Customer analysis', analyze_products: 'Product analysis', assess_data_quality: 'Data quality check',
  discover_opportunities: 'Opportunity search', draft_strategy: 'Strategy draft', evaluate_strategy: 'Results evaluation', research_market: 'Market research',
  summarize_warning: 'Accountability summary', summarize_team: 'Team summary', classify_file: 'File reading',
};

export default function AiJob() {
  const { id } = useParams();
  const t = useT();
  const { fmt, advanced } = useSession();
  const { data: j, error, loading, reload } = useApi<any>(`/ai/jobs/${id}`);
  useEffect(() => { if (!j || !['queued', 'running'].includes(j.status)) return; const i = setInterval(reload, 1500); return () => clearInterval(i); }, [j, reload]);
  if (loading && !j) return <Skeleton className="h-64" />;
  if (error || !j) return <EmptyState title={t('This analysis could not be found')} description={(error as Error)?.message ?? ''} />;
  const working = ['queued', 'running'].includes(j.status);
  return (
    <div>
      <PageHeader back={{ to: '/', label: 'Growth Overview' }} title={t(TASK[j.task_type] ?? j.task_type)}
        description={working ? t('Working on it. This page updates by itself.') : t('What was analysed, what was found, and what the AI was allowed to do.')}
        meta={<><StatusBadge kind="job" value={j.status} /><span>{fmt.dateTime(j.created_at)}</span>{j.purpose && <span>{j.purpose}</span>}</>} />
      {working && <Card className="mb-6"><CardBody className="grid gap-3"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-1/2" /></CardBody></Card>}
      {j.status === 'denied' && <Alert tone="warning" className="mb-6" title={t('The AI was not allowed to do this')}>{t('Its permissions do not cover this task, or your own role does not. An administrator can change AI permissions in Administration.')} {advanced && j.error}</Alert>}
      {j.status === 'failed' && <Alert tone="critical" className="mb-6" title={t('The analysis could not finish')}>{j.error}</Alert>}

      {j.output?.narrative && <Card className="mb-6"><CardHeader title={j.output.narrative.headline} description={t('Written by the AI from the calculated figures below.')} actions={<Badge tone="warning" icon={false}>{t('AI-written summary')}</Badge>} />
        <CardBody className="grid gap-3"><p className="leading-relaxed">{j.output.narrative.summary}</p>{j.output.narrative.caveats?.length > 0 && <ul className="grid list-disc gap-1 ps-5 text-sm text-muted-foreground">{j.output.narrative.caveats.map((c: string) => <li key={c}>{c}</li>)}</ul>}</CardBody></Card>}
      {j.output?.summary && <Card className="mb-6"><CardHeader title={t('Summary')} /><CardBody><p className="whitespace-pre-line text-sm leading-relaxed">{j.output.summary}</p></CardBody></Card>}
      {j.output?.created && <Alert tone="success" className="mb-6" title={`${j.output.created.length} ${t('new opportunities')}`} action={<Link to="/opportunities" className={buttonVariants({ variant: 'secondary', size: 'sm' }) + ' no-underline'}>{t('See opportunities')}</Link>}>
        {j.output.existing > 0 && `${j.output.existing} ${t('were already open.')} `}{j.output.skipped?.length > 0 && <Disclosure title={t('What was checked but not suggested')}><ul className="grid gap-1 text-sm">{j.output.skipped.map((s: string) => <li key={s}>{s}</li>)}</ul></Disclosure>}
      </Alert>}

      <Section title={t('Findings')}>
        {j.findings.length ? <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{j.findings.map((f: any) => <FindingCard key={f.id} f={f} advanced={advanced} />)}</div>
          : !working && <p className="text-sm text-muted-foreground">{t('This analysis did not record findings.')}</p>}
      </Section>

      <Section title={t('What the AI was allowed to do')} description={t('Every step is checked against the permissions you set. Denied steps are shown too.')}>
        <Card><CardBody>
          <ul className="grid gap-2">{j.toolCalls.map((c: any, i: number) => (
            <li key={i} className={cn('flex flex-wrap items-center gap-3 rounded-md border px-3 py-2 text-sm', c.allowed ? 'border-border' : 'border-warning/40 bg-warning-tint')}>
              {c.allowed ? <CircleCheck className="size-4 text-success" aria-hidden /> : <CircleX className="size-4 text-warning-text" aria-hidden />}
              <span className="font-medium">{t(c.allowed ? 'Allowed' : 'Not allowed')}</span>
              <span>{t(c.level)} · {t(c.module_id)}</span>
              {!c.allowed && <span className="text-muted-foreground">— {c.reason}</span>}
              {advanced && <span className="ms-auto font-mono text-xs text-muted-foreground">{c.tool_id}</span>}
            </li>
          ))}</ul>
        </CardBody></Card>
      </Section>
      {advanced && <Section title={t('Technical details')}><Card><CardBody><Details items={[
        [t('Specialist'), j.specialist_id], [t('Provider'), `${j.provider} / ${j.model}`], [t('Workflow version'), j.workflow_version], [t('Tokens used'), fmt.num((j.usage?.inputTokens ?? 0) + (j.usage?.outputTokens ?? 0))],
        [t('Started'), fmt.dateTime(j.started_at)], [t('Finished'), fmt.dateTime(j.finished_at)], [t('Job ID'), <span className="font-mono text-xs">{j.id}</span>],
      ]} /></CardBody></Card></Section>}
    </div>
  );
}

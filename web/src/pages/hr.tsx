import { Link } from 'react-router-dom';
import { useApi } from '../api';
import { useT } from '../i18n';
import { DataTable } from '../design-system/data-table';
import { Alert, Badge, Card, CardBody, CardHeader, Skeleton } from '../design-system/primitives';
import { PageHeader, Section } from '../design-system/patterns';
import { Stat } from './ops/kit';

/** HR & Team (SME): structure, skills, workload and key-person dependencies. Payroll is out of scope. */
export default function Hr() {
  const t = useT();
  const { data: d, loading } = useApi<any>('/hr/overview');
  if (loading && !d) return <Skeleton className="h-72" />;
  if (!d) return null;
  const single = d.processes.filter((p: any) => p.criticality >= 4 && p.backups === 0);
  return (
    <div>
      <PageHeader title={t('HR & Team')} description={t('Departments, people, skills and who the business depends on. Task counts describe workload, never productivity.')} />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t('People')} value={d.people.length} /><Stat label={t('Departments')} value={d.departments.length} />
        <Stat label={t('Critical processes without backup')} value={single.length} tone={single.length ? 'warning' : undefined} /><Stat label={t('Skills held by one person')} value={d.singlePersonSkills.length} />
      </div>
      {single.length > 0 && <Alert tone="warning" className="mb-6" title={t('Key-person dependency')}>{single.map((p: any) => `${p.name} — ${p.owner}`).join(' · ')}</Alert>}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">{d.departments.map((x: any) => (
        <Card key={x.id}><CardHeader title={x.name} description={`${x.manager ?? t('No manager')} · ${x.people} ${t('people')}`} />
          <CardBody className="text-sm">{x.open_tasks} {t('open tasks')} · {x.stuck_tasks} {t('late or blocked')} · {x.done_30d} {t('done in 30 days')}</CardBody></Card>))}</div>
      <Section title={t('Critical processes')}>
        <DataTable<any> stateKey="proc" data={d.processes} exportName="processes" empty={null as any} columns={[
          { accessorKey: 'name', header: 'Process', size: 300 }, { accessorKey: 'department', header: 'Department', size: 160 },
          { accessorKey: 'criticality', header: 'Criticality', size: 110, cell: ({ getValue }) => <span className="num">{getValue<any>()}/5</span> },
          { accessorKey: 'owner', header: 'Owner', size: 160 },
          { accessorKey: 'backups', header: 'Backups', size: 110, cell: ({ getValue }) => getValue<any>() ? <span className="num">{getValue<any>()}</span> : <Badge tone="warning" icon={false}>{t('None')}</Badge> },
          { accessorKey: 'supplier', header: 'Depends on supplier', size: 200 },
        ]} />
      </Section>
      <Section title={t('People & skills')}>
        <DataTable<any> stateKey="ppl" data={d.people} exportName="people" searchPlaceholder="Search people or skills" empty={null as any} columns={[
          { accessorKey: 'full_name', header: 'Name', size: 180, cell: ({ row: r }) => <Link to={`/work/people/${r.original.id}`}>{r.original.full_name}</Link> },
          { accessorKey: 'job_title', header: 'Role', size: 220 }, { accessorKey: 'department', header: 'Department', size: 150 },
          { id: 'skills', header: 'Skills', size: 300, accessorFn: (r) => (r.skills ?? []).join(', '), cell: ({ row: r }) => <span className="flex flex-wrap gap-1">{(r.original.skills ?? []).map((s: string) => <Badge key={s} tone={d.singlePersonSkills.includes(s) ? 'warning' : 'neutral'} icon={false}>{s}</Badge>)}</span> },
          { accessorKey: 'open_tasks', header: 'Open tasks', size: 110 }, { accessorKey: 'critical_processes', header: 'Critical processes', size: 140 },
        ]} />
        <p className="mt-2 text-xs text-muted-foreground">{t(d.note)}</p>
      </Section>
    </div>
  );
}

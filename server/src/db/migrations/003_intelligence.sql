-- AI orchestration, evidence, KPIs, opportunities, strategies, execution, approvals,
-- tasks and accountability.

CREATE TABLE ai_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  specialist_id text NOT NULL,           -- '*' = all specialists
  module_id text NOT NULL,
  levels text[] NOT NULL DEFAULT '{}' CHECK (levels <@ ARRAY['read','analyze','research','prepare','write','execute','administer']::text[]),
  granted_by uuid REFERENCES users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, specialist_id, module_id)
);

CREATE TABLE ai_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES users(id),
  trigger text NOT NULL DEFAULT 'user' CHECK (trigger IN ('user','system','schedule')),
  specialist_id text NOT NULL,
  task_type text NOT NULL,
  purpose text,
  input jsonb NOT NULL DEFAULT '{}',
  input_refs jsonb NOT NULL DEFAULT '[]',
  permission_checks jsonb NOT NULL DEFAULT '[]',
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','awaiting_approval','succeeded','failed','denied')),
  retry_count int NOT NULL DEFAULT 0,
  provider text, model text, workflow_version text NOT NULL,
  usage jsonb NOT NULL DEFAULT '{}',
  output jsonb, output_refs jsonb NOT NULL DEFAULT '[]',
  error text,
  created_at timestamptz NOT NULL DEFAULT now(), started_at timestamptz, finished_at timestamptz
);
CREATE INDEX ai_jobs_tenant_idx ON ai_jobs(tenant_id, created_at DESC);

CREATE TABLE ai_tool_calls (
  id bigserial PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  ai_job_id uuid NOT NULL REFERENCES ai_jobs(id) ON DELETE CASCADE,
  tool_id text NOT NULL, module_id text NOT NULL, level text NOT NULL,
  allowed boolean NOT NULL, reason text,
  args jsonb, result_summary text,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE ai_findings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  ai_job_id uuid REFERENCES ai_jobs(id) ON DELETE SET NULL,
  module_id text NOT NULL,
  kind text NOT NULL,
  title text NOT NULL, summary text NOT NULL,
  evidence_class text NOT NULL CHECK (evidence_class IN ('verified_internal','external_sourced','calculated','ai_estimate','hypothesis','unknown')),
  confidence numeric(4,3),
  limitations text[] NOT NULL DEFAULT '{}',
  period_start date, period_end date,
  severity text NOT NULL DEFAULT 'info' CHECK (severity IN ('info','positive','warning','critical')),
  data jsonb NOT NULL DEFAULT '{}',
  dedupe_key text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','dismissed','superseded')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ai_findings_tenant_idx ON ai_findings(tenant_id, created_at DESC);
CREATE UNIQUE INDEX ai_findings_dedupe ON ai_findings(tenant_id, dedupe_key) WHERE status = 'active' AND dedupe_key IS NOT NULL;

CREATE TABLE evidence_refs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  owner_type text NOT NULL, owner_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('record','dataset','file','kpi','url','calculation','task')),
  evidence_class text NOT NULL CHECK (evidence_class IN ('verified_internal','external_sourced','calculated','ai_estimate','hypothesis','unknown')),
  ref_type text, ref_id text, url text, accessed_at timestamptz,
  label text NOT NULL, excerpt text,
  period_start date, period_end date,
  calculation jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX evidence_owner_idx ON evidence_refs(tenant_id, owner_type, owner_id);

CREATE TABLE company_facts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  key text NOT NULL, value text NOT NULL,
  source text NOT NULL,
  verified boolean NOT NULL DEFAULT false,
  verified_by uuid REFERENCES users(id),
  ai_job_id uuid REFERENCES ai_jobs(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------- KPIs ----------
CREATE TABLE kpi_observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  kpi_key text NOT NULL, kpi_version int NOT NULL,
  branch_id uuid REFERENCES branches(id),
  period_start date NOT NULL, period_end date NOT NULL,
  value numeric, unit text, currency char(3),
  is_estimate boolean NOT NULL DEFAULT false,
  coverage jsonb NOT NULL DEFAULT '{}',
  computed_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX kpi_obs_unique ON kpi_observations(tenant_id, kpi_key, kpi_version, period_start, period_end, coalesce(branch_id, '00000000-0000-0000-0000-000000000000'::uuid));

-- ---------- approvals ----------
CREATE TABLE approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  subject_type text NOT NULL, subject_id uuid NOT NULL,
  action text NOT NULL,
  risk_level int NOT NULL CHECK (risk_level BETWEEN 0 AND 4),
  summary text NOT NULL,
  target text,
  changes jsonb NOT NULL DEFAULT '{}',
  consequences text, scope text,
  payload_hash char(64) NOT NULL,
  requires_explicit_confirmation boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','expired','cancelled')),
  requested_by_user_id uuid REFERENCES users(id),
  requested_by_ai_job_id uuid REFERENCES ai_jobs(id) ON DELETE SET NULL,
  decided_by uuid REFERENCES users(id), decided_at timestamptz, decision_note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX approvals_pending_idx ON approvals(tenant_id, status, created_at DESC);

-- ---------- opportunities & strategies ----------
CREATE TABLE opportunities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  template_key text NOT NULL, template_version int NOT NULL,
  title text NOT NULL, category text NOT NULL,
  problem text NOT NULL, expected_outcome text NOT NULL,
  impact_low numeric(14,2), impact_high numeric(14,2), impact_currency char(3), impact_basis text,
  effort text NOT NULL CHECK (effort IN ('low','medium','high')),
  cost_estimate text,
  confidence numeric(4,3) NOT NULL,
  risks text[] NOT NULL DEFAULT '{}', assumptions text[] NOT NULL DEFAULT '{}',
  data_limitations text[] NOT NULL DEFAULT '{}',
  next_action text NOT NULL,
  kpi_key text,
  owner_employee_id uuid REFERENCES employees(id),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','under_review','accepted','rejected','converted_to_strategy','in_progress','completed','evaluated')),
  score numeric(6,3) NOT NULL, score_breakdown jsonb NOT NULL,
  dedupe_key text NOT NULL,
  ai_job_id uuid REFERENCES ai_jobs(id) ON DELETE SET NULL,
  data jsonb NOT NULL DEFAULT '{}',
  saved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX opportunities_open_dedupe ON opportunities(tenant_id, dedupe_key) WHERE status IN ('new','under_review','accepted');
CREATE INDEX opportunities_rank_idx ON opportunities(tenant_id, status, score DESC);

CREATE TABLE opportunity_events (
  id bigserial PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  opportunity_id uuid NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  from_status text, to_status text NOT NULL, actor_user_id uuid, note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE strategies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  opportunity_id uuid REFERENCES opportunities(id),
  title text NOT NULL, objective text NOT NULL,
  kpi_key text,
  baseline_value numeric, baseline_period_start date, baseline_period_end date, baseline_captured_at timestamptz,
  target_value numeric,
  budget numeric(14,2), currency char(3),
  start_date date, end_date date,
  expected_result text, risks text[] NOT NULL DEFAULT '{}',
  measurement_method text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','awaiting_approval','approved','in_progress','paused','completed','evaluated','cancelled')),
  approval_id uuid REFERENCES approvals(id),
  created_by uuid REFERENCES users(id), ai_job_id uuid REFERENCES ai_jobs(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE opportunities ADD COLUMN strategy_id uuid REFERENCES strategies(id);

CREATE TABLE strategy_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  strategy_id uuid NOT NULL REFERENCES strategies(id) ON DELETE CASCADE,
  position int NOT NULL,
  title text NOT NULL, description text,
  owner_employee_id uuid REFERENCES employees(id),
  due_offset_days int, due_date date,
  depends_on int[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','task_created','done','cancelled')),
  task_id uuid
);

CREATE TABLE strategy_evaluations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  strategy_id uuid NOT NULL REFERENCES strategies(id) ON DELETE CASCADE,
  kpi_key text NOT NULL,
  baseline_value numeric, baseline_period_start date, baseline_period_end date,
  actual_value numeric, actual_period_start date, actual_period_end date,
  change_abs numeric, change_pct numeric,
  comparable boolean NOT NULL, limitations text[] NOT NULL DEFAULT '{}',
  causality_note text NOT NULL DEFAULT 'Observed change is correlated with the strategy period; causation is not established.',
  evaluated_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------- execution center ----------
CREATE TABLE execution_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  strategy_id uuid REFERENCES strategies(id),
  kind text NOT NULL,
  risk_level int NOT NULL CHECK (risk_level BETWEEN 0 AND 4),
  category text NOT NULL DEFAULT 'general' CHECK (category IN ('general','financial','legal','hr','customer_communication','pricing')),
  irreversible boolean NOT NULL DEFAULT false,
  title text NOT NULL,
  target text NOT NULL,
  connection_id uuid REFERENCES integration_connections(id),
  payload jsonb NOT NULL,
  payload_hash char(64) NOT NULL,
  status text NOT NULL DEFAULT 'prepared' CHECK (status IN ('prepared','pending_approval','approved','running','completed','failed','rejected','cancelled')),
  prepared_by_user_id uuid REFERENCES users(id),
  prepared_by_ai_job_id uuid REFERENCES ai_jobs(id) ON DELETE SET NULL,
  approval_id uuid REFERENCES approvals(id),
  executed_by uuid REFERENCES users(id),
  idempotency_key text NOT NULL,
  result jsonb, provider_confirmation jsonb, rollback jsonb,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(), executed_at timestamptz,
  UNIQUE (tenant_id, idempotency_key)
);

-- ---------- tasks & accountability ----------
CREATE TABLE tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id uuid REFERENCES branches(id),
  title text NOT NULL, description text, expected_outcome text,
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high','critical')),
  creator_user_id uuid REFERENCES users(id),
  created_by_ai_job_id uuid REFERENCES ai_jobs(id) ON DELETE SET NULL,
  assigner_user_id uuid REFERENCES users(id),
  assignee_employee_id uuid REFERENCES employees(id),
  due_at timestamptz,
  status text NOT NULL DEFAULT 'backlog' CHECK (status IN ('backlog','assigned','accepted','in_progress','blocked','submitted_for_review','completed','overdue','missed','cancelled')),
  is_draft boolean NOT NULL DEFAULT false,
  strategy_action_id uuid REFERENCES strategy_actions(id),
  completion_evidence text, blocker text, delay_reason text,
  missed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz, cancelled_at timestamptz
);
CREATE INDEX tasks_assignee_idx ON tasks(tenant_id, assignee_employee_id, status);
CREATE INDEX tasks_due_idx ON tasks(tenant_id, due_at) WHERE status NOT IN ('completed','cancelled','missed');
ALTER TABLE strategy_actions ADD CONSTRAINT strategy_actions_task_fk FOREIGN KEY (task_id) REFERENCES tasks(id);

CREATE TABLE task_events (
  id bigserial PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  task_id uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  type text NOT NULL,
  from_status text, to_status text,
  actor_type text NOT NULL DEFAULT 'user', actor_user_id uuid,
  assignee_employee_id uuid,
  data jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX task_events_task_idx ON task_events(task_id, id);
-- A task produces at most one 'missed' event, even if reopened later.
CREATE UNIQUE INDEX task_events_one_missed ON task_events(task_id) WHERE type = 'missed';
CREATE INDEX task_events_missed_idx ON task_events(tenant_id, assignee_employee_id, created_at) WHERE type = 'missed';

CREATE TABLE accountability_warnings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES employees(id),
  level text NOT NULL CHECK (level IN ('orange','red')),
  rule jsonb NOT NULL,
  period_start timestamptz NOT NULL, period_end timestamptz NOT NULL,
  missed_count int NOT NULL,
  task_ids uuid[] NOT NULL,
  report jsonb,
  ai_summary text, ai_summary_job_id uuid REFERENCES ai_jobs(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','acknowledged','resolved')),
  delivered_at timestamptz,
  acknowledged_by uuid REFERENCES users(id), acknowledged_at timestamptz,
  resolved_by uuid REFERENCES users(id), resolved_at timestamptz, resolution_note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX accountability_one_open ON accountability_warnings(tenant_id, employee_id, level) WHERE status <> 'resolved';

CREATE TABLE employee_explanations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES employees(id),
  task_id uuid REFERENCES tasks(id),
  warning_id uuid REFERENCES accountability_warnings(id),
  body text NOT NULL,
  author_user_id uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (task_id IS NOT NULL OR warning_id IS NOT NULL)
);

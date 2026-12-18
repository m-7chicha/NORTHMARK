-- Three business workspaces (Physical Shop, E-commerce, General SME) on one shared model,
-- plus the shared risk register. Every table is tenant-owned and gets the standard RLS policy.
-- `synthetic` marks development seed data so it is never mistaken for real business records.

-- ---------- shared product / sales extensions ----------
ALTER TABLE products ADD COLUMN min_stock numeric(14,4);
ALTER TABLE products ADD COLUMN variant text;
ALTER TABLE products ADD COLUMN image_url text;
ALTER TABLE products ADD COLUMN status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','draft','archived'));
ALTER TABLE products ADD COLUMN supplier_id uuid REFERENCES suppliers(id);
ALTER TABLE products ADD COLUMN tracks_expiry boolean NOT NULL DEFAULT false;

ALTER TABLE transactions ADD COLUMN payment_method text;
ALTER TABLE transactions ADD COLUMN discount numeric(14,2) NOT NULL DEFAULT 0;
ALTER TABLE transactions ADD COLUMN entry_mode text NOT NULL DEFAULT 'import' CHECK (entry_mode IN ('manual','daily_total','import','integration','order','invoice'));
ALTER TABLE transactions ADD COLUMN created_by uuid REFERENCES users(id);
ALTER TABLE transactions ADD COLUMN synthetic boolean NOT NULL DEFAULT false;
ALTER TABLE transaction_lines ADD COLUMN discount numeric(14,2) NOT NULL DEFAULT 0;

ALTER TABLE expenses ADD COLUMN due_date date;
ALTER TABLE expenses ADD COLUMN paid_at timestamptz;
ALTER TABLE expenses ADD COLUMN payment_method text;
ALTER TABLE expenses ADD COLUMN recurring text CHECK (recurring IN ('monthly','quarterly','yearly'));
ALTER TABLE expenses ADD COLUMN created_by uuid REFERENCES users(id);
ALTER TABLE expenses ADD COLUMN synthetic boolean NOT NULL DEFAULT false;

ALTER TABLE customers ADD COLUMN kind text NOT NULL DEFAULT 'person' CHECK (kind IN ('person','business'));
ALTER TABLE customers ADD COLUMN region text;
ALTER TABLE customers ADD COLUMN synthetic boolean NOT NULL DEFAULT false;
ALTER TABLE suppliers ADD COLUMN contact_name text;
ALTER TABLE suppliers ADD COLUMN payment_terms_days int;
ALTER TABLE suppliers ADD COLUMN lead_time_days int;
ALTER TABLE suppliers ADD COLUMN category text;
ALTER TABLE suppliers ADD COLUMN synthetic boolean NOT NULL DEFAULT false;
ALTER TABLE employees ADD COLUMN skills text[] NOT NULL DEFAULT '{}';
ALTER TABLE tasks ADD COLUMN project_id uuid;
ALTER TABLE tasks ADD COLUMN related_type text;
ALTER TABLE tasks ADD COLUMN related_id uuid;

-- ---------- stock ----------
CREATE TABLE stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id),
  kind text NOT NULL CHECK (kind IN ('opening','in','out','sale','return','adjustment','damaged','expired')),
  quantity numeric(14,4) NOT NULL,              -- signed: + adds to stock, − removes
  unit_cost numeric(14,4),
  reason text,
  ref_type text, ref_id uuid,
  expires_on date,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES users(id),
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','import','sale','order','purchase','count','integration')),
  synthetic boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX stock_movements_product_idx ON stock_movements(tenant_id, product_id, occurred_at);

CREATE TABLE stock_counts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id),
  counted_qty numeric(14,4) NOT NULL,
  recorded_qty numeric(14,4) NOT NULL,
  difference numeric(14,4) GENERATED ALWAYS AS (counted_qty - recorded_qty) STORED,
  status text NOT NULL DEFAULT 'pending_review' CHECK (status IN ('pending_review','confirmed','rejected')),
  note text, review_note text,
  counted_by uuid REFERENCES users(id), reviewed_by uuid REFERENCES users(id),
  counted_at timestamptz NOT NULL DEFAULT now(), reviewed_at timestamptz,
  synthetic boolean NOT NULL DEFAULT false
);

-- ---------- suppliers & purchases (shop purchases, e-commerce purchase orders, SME procurement) ----------
CREATE TABLE purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  supplier_id uuid NOT NULL REFERENCES suppliers(id),
  reference text,
  status text NOT NULL DEFAULT 'ordered' CHECK (status IN ('draft','ordered','partially_received','received','cancelled')),
  ordered_at timestamptz NOT NULL DEFAULT now(),
  expected_at date, received_at timestamptz,
  total numeric(14,2) NOT NULL DEFAULT 0,
  paid_amount numeric(14,2) NOT NULL DEFAULT 0,
  due_date date,
  project_id uuid,
  notes text,
  source_file_id uuid REFERENCES uploaded_files(id) ON DELETE SET NULL,
  created_by uuid REFERENCES users(id),
  synthetic boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX purchases_supplier_idx ON purchases(tenant_id, supplier_id, ordered_at);

CREATE TABLE purchase_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  purchase_id uuid NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
  product_id uuid REFERENCES products(id),
  description text,
  quantity numeric(14,4) NOT NULL,
  unit_cost numeric(14,4) NOT NULL,
  received_qty numeric(14,4) NOT NULL DEFAULT 0,
  expires_on date
);
CREATE INDEX purchase_lines_product_idx ON purchase_lines(tenant_id, product_id);

CREATE TABLE supplier_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  purchase_id uuid NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  paid_at timestamptz NOT NULL DEFAULT now(),
  method text,
  created_by uuid REFERENCES users(id),
  synthetic boolean NOT NULL DEFAULT false
);

-- ---------- cash (shop cash movements and counts; SME cash balance snapshots) ----------
CREATE TABLE cash_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('in','out','count','balance')),
  amount numeric(14,2) NOT NULL,
  method text NOT NULL DEFAULT 'cash',
  account text,
  note text,
  ref_type text, ref_id uuid,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES users(id),
  synthetic boolean NOT NULL DEFAULT false
);
CREATE INDEX cash_entries_idx ON cash_entries(tenant_id, occurred_at);

-- ---------- customer feedback (complaints, refunds requests, reviews) ----------
CREATE TABLE customer_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  customer_id uuid REFERENCES customers(id),
  product_id uuid REFERENCES products(id),
  order_id uuid,
  kind text NOT NULL CHECK (kind IN ('complaint','review','refund','return','praise')),
  rating int CHECK (rating BETWEEN 1 AND 5),
  body text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','dismissed')),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  synthetic boolean NOT NULL DEFAULT false
);

-- ---------- e-commerce: orders, delivery, COD ----------
CREATE TABLE delivery_providers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  contact text,
  cod_supported boolean NOT NULL DEFAULT true,
  settlement_days int NOT NULL DEFAULT 7,
  connection_id uuid REFERENCES integration_connections(id) ON DELETE SET NULL,
  active boolean NOT NULL DEFAULT true,
  synthetic boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, name)
);

CREATE TABLE campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  platform text NOT NULL CHECK (platform IN ('meta','tiktok','google','instagram','other')),
  external_id text,
  name text NOT NULL,
  objective text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('planned','active','paused','ended')),
  daily_budget numeric(14,2),
  started_on date, ended_on date,
  connection_id uuid REFERENCES integration_connections(id) ON DELETE SET NULL,
  plan_id uuid,
  synthetic boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, platform, external_id)
);

CREATE TABLE ad_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  level text NOT NULL CHECK (level IN ('ad_set','ad')),
  parent_id uuid REFERENCES ad_groups(id) ON DELETE CASCADE,
  external_id text,
  name text NOT NULL,
  audience text, format text, hook text,
  product_id uuid REFERENCES products(id),
  synthetic boolean NOT NULL DEFAULT false
);

CREATE TABLE ad_metrics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  ad_group_id uuid REFERENCES ad_groups(id) ON DELETE CASCADE,
  day date NOT NULL,
  spend numeric(14,2) NOT NULL DEFAULT 0,
  impressions bigint NOT NULL DEFAULT 0,
  reach bigint,
  clicks bigint NOT NULL DEFAULT 0,
  video_views bigint,
  reported_conversions numeric(14,2),           -- as reported by the ad platform (attribution model of the platform)
  reported_revenue numeric(14,2),
  source text NOT NULL DEFAULT 'integration' CHECK (source IN ('integration','import','manual')),
  synthetic boolean NOT NULL DEFAULT false,
  UNIQUE (campaign_id, ad_group_id, day)
);
CREATE INDEX ad_metrics_day_idx ON ad_metrics(tenant_id, day);

CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  external_ref text,
  channel text NOT NULL DEFAULT 'manual',
  customer_id uuid REFERENCES customers(id),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','confirmed','preparing','shipped','delivered','cancelled','returned')),
  ordered_at timestamptz NOT NULL DEFAULT now(),
  confirmed_at timestamptz, shipped_at timestamptz, delivered_at timestamptz, cancelled_at timestamptz, returned_at timestamptz,
  confirmation_attempts int NOT NULL DEFAULT 0,
  payment_method text NOT NULL DEFAULT 'cod' CHECK (payment_method IN ('cod','card','transfer','wallet','other')),
  payment_status text NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid','pending_collection','collected','paid','refunded')),
  subtotal numeric(14,2) NOT NULL DEFAULT 0,
  discount numeric(14,2) NOT NULL DEFAULT 0,
  shipping_fee numeric(14,2) NOT NULL DEFAULT 0,   -- charged to the customer
  total numeric(14,2) NOT NULL DEFAULT 0,
  refund_amount numeric(14,2) NOT NULL DEFAULT 0,
  region text, city text, address text,
  cancel_reason text, return_reason text,
  campaign_id uuid REFERENCES campaigns(id) ON DELETE SET NULL,
  transaction_id uuid REFERENCES transactions(id) ON DELETE SET NULL,
  connection_id uuid REFERENCES integration_connections(id) ON DELETE SET NULL,
  created_by uuid REFERENCES users(id),
  synthetic boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, channel, external_ref)
);
CREATE INDEX orders_date_idx ON orders(tenant_id, ordered_at);
CREATE INDEX orders_status_idx ON orders(tenant_id, status);

CREATE TABLE order_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id uuid REFERENCES products(id),
  description text,
  quantity numeric(14,4) NOT NULL,
  unit_price numeric(14,4) NOT NULL,
  unit_cost numeric(14,4),
  discount numeric(14,2) NOT NULL DEFAULT 0,
  line_total numeric(14,2) NOT NULL
);
CREATE INDEX order_lines_order_idx ON order_lines(order_id);
CREATE INDEX order_lines_product_idx ON order_lines(tenant_id, product_id);

CREATE TABLE order_events (
  id bigserial PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  from_status text, to_status text NOT NULL,
  note text,
  actor_user_id uuid,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE cod_settlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  provider_id uuid NOT NULL REFERENCES delivery_providers(id),
  reference text,
  settled_at date NOT NULL,
  amount_reported numeric(14,2) NOT NULL,       -- what the provider says it transferred
  amount_received numeric(14,2),                -- what the merchant confirms arrived
  fees numeric(14,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','reconciled','discrepancy')),
  notes text,
  created_by uuid REFERENCES users(id),
  synthetic boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE shipments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  provider_id uuid NOT NULL REFERENCES delivery_providers(id),
  tracking_number text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','in_transit','delivered','failed','returned')),
  region text,
  shipping_cost numeric(14,2) NOT NULL DEFAULT 0,  -- paid by the merchant to the provider
  attempts int NOT NULL DEFAULT 0,
  shipped_at timestamptz, expected_at date, delivered_at timestamptz,
  failed_reason text,
  cod_expected numeric(14,2) NOT NULL DEFAULT 0,
  cod_collected numeric(14,2),                      -- confirmed collected by the courier
  cod_collected_at timestamptz,
  settlement_id uuid REFERENCES cod_settlements(id) ON DELETE SET NULL,
  synthetic boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id)
);
CREATE INDEX shipments_provider_idx ON shipments(tenant_id, provider_id, status);

-- organic social content and the content studio
CREATE TABLE content_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  platform text NOT NULL CHECK (platform IN ('instagram','facebook','tiktok','other')),
  external_id text,
  format text NOT NULL CHECK (format IN ('post','reel','video','story','carousel')),
  caption text,
  product_id uuid REFERENCES products(id),
  published_at timestamptz NOT NULL,
  reach bigint, impressions bigint, views bigint, likes bigint, comments bigint, shares bigint, saves bigint,
  connection_id uuid REFERENCES integration_connections(id) ON DELETE SET NULL,
  synthetic boolean NOT NULL DEFAULT false,
  UNIQUE (tenant_id, platform, external_id)
);

CREATE TABLE campaign_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  objective text NOT NULL CHECK (objective IN ('awareness','engagement','traffic','leads','sales','launch','retention')),
  stage text NOT NULL DEFAULT 'objective' CHECK (stage IN ('objective','research','strategy','content','budget','execution','monitoring','optimization','impact')),
  product_ids uuid[] NOT NULL DEFAULT '{}',
  audience text, angle text, channels text[] NOT NULL DEFAULT '{}',
  budget numeric(14,2),
  starts_on date, ends_on date,
  kpi_targets jsonb NOT NULL DEFAULT '{}',
  campaign_ids uuid[] NOT NULL DEFAULT '{}',
  notes text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','awaiting_approval','approved','running','completed','cancelled')),
  approval_id uuid,
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE content_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  plan_id uuid REFERENCES campaign_plans(id) ON DELETE SET NULL,
  product_id uuid REFERENCES products(id),
  kind text NOT NULL CHECK (kind IN ('post_idea','caption','ad_copy','reel_concept','video_script','hook','cta','calendar_entry')),
  platform text, language text NOT NULL DEFAULT 'fr' CHECK (language IN ('ar','dz','fr','en')),
  title text NOT NULL,
  body jsonb NOT NULL,
  variant_of uuid REFERENCES content_items(id) ON DELETE SET NULL,
  generated_by text NOT NULL CHECK (generated_by IN ('ai','template','user')),
  ai_job_id uuid REFERENCES ai_jobs(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','scheduled','published','discarded')),
  scheduled_for date,
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------- General SME: CRM, contracts, projects, invoicing ----------
CREATE TABLE contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  name text NOT NULL, role text, email citext, phone text,
  synthetic boolean NOT NULL DEFAULT false
);

CREATE TABLE leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  company text NOT NULL, contact_name text, email citext, phone text,
  source text,
  stage text NOT NULL DEFAULT 'new' CHECK (stage IN ('new','qualified','proposal','negotiation','won','lost')),
  value numeric(14,2),
  service_id uuid REFERENCES products(id),
  owner_employee_id uuid REFERENCES employees(id),
  expected_close date,
  customer_id uuid REFERENCES customers(id),
  lost_reason text,
  synthetic boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE interactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  customer_id uuid REFERENCES customers(id) ON DELETE CASCADE,
  lead_id uuid REFERENCES leads(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('call','meeting','email','visit','note')),
  summary text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  by_user_id uuid REFERENCES users(id),
  synthetic boolean NOT NULL DEFAULT false,
  CHECK (customer_id IS NOT NULL OR lead_id IS NOT NULL)
);

CREATE TABLE contracts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES customers(id),
  service_id uuid REFERENCES products(id),
  title text NOT NULL,
  value numeric(14,2) NOT NULL,
  billing text NOT NULL DEFAULT 'one_off' CHECK (billing IN ('one_off','monthly','quarterly','yearly')),
  starts_on date NOT NULL, ends_on date, renewal_on date,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('draft','active','expired','terminated','renewed')),
  document_id uuid REFERENCES documents(id) ON DELETE SET NULL,
  synthetic boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  customer_id uuid REFERENCES customers(id),
  contract_id uuid REFERENCES contracts(id),
  service_id uuid REFERENCES products(id),
  name text NOT NULL,
  manager_employee_id uuid REFERENCES employees(id),
  department_id uuid REFERENCES departments(id),
  contract_value numeric(14,2) NOT NULL DEFAULT 0,
  estimated_cost numeric(14,2) NOT NULL DEFAULT 0,
  starts_on date, due_on date, completed_on date,
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','active','on_hold','completed','cancelled')),
  blocker text,
  dependency_supplier_id uuid REFERENCES suppliers(id),
  completion_evidence text,
  synthetic boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE tasks ADD CONSTRAINT tasks_project_fk FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL;
ALTER TABLE purchases ADD CONSTRAINT purchases_project_fk FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL;

CREATE TABLE project_milestones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name text NOT NULL,
  due_on date NOT NULL,
  completed_on date,
  evidence text
);

CREATE TABLE project_costs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('labour','materials','subcontract','travel','other')),
  description text,
  amount numeric(14,2) NOT NULL,
  incurred_on date NOT NULL,
  supplier_id uuid REFERENCES suppliers(id),
  synthetic boolean NOT NULL DEFAULT false
);

CREATE TABLE invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES customers(id),
  contract_id uuid REFERENCES contracts(id),
  project_id uuid REFERENCES projects(id),
  number text NOT NULL,
  issued_on date NOT NULL,
  due_on date NOT NULL,
  amount numeric(14,2) NOT NULL CHECK (amount >= 0),
  status text NOT NULL DEFAULT 'issued' CHECK (status IN ('draft','issued','partially_paid','paid','cancelled')),
  paid_amount numeric(14,2) NOT NULL DEFAULT 0,
  description text,
  transaction_id uuid REFERENCES transactions(id) ON DELETE SET NULL,
  created_by uuid REFERENCES users(id),
  synthetic boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, number)
);

CREATE TABLE invoice_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  invoice_id uuid NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  paid_on date NOT NULL,
  method text,
  created_by uuid REFERENCES users(id),
  synthetic boolean NOT NULL DEFAULT false
);

CREATE TABLE business_processes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  department_id uuid REFERENCES departments(id),
  criticality int NOT NULL DEFAULT 3 CHECK (criticality BETWEEN 1 AND 5),
  owner_employee_id uuid REFERENCES employees(id),
  backup_employee_ids uuid[] NOT NULL DEFAULT '{}',
  supplier_id uuid REFERENCES suppliers(id),
  notes text,
  synthetic boolean NOT NULL DEFAULT false
);

CREATE TABLE objectives (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  title text NOT NULL,
  metric text NOT NULL CHECK (metric IN ('revenue','collected_cash','gross_margin_pct','new_customers','project_on_time_pct','orders','delivered_orders','repeat_rate','custom')),
  target_value numeric(14,2) NOT NULL,
  baseline_value numeric(14,2),
  current_value numeric(14,2),                  -- only for metric = custom (entered by a person)
  period_start date NOT NULL, period_end date NOT NULL,
  department_id uuid REFERENCES departments(id),
  owner_employee_id uuid REFERENCES employees(id),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','achieved','missed','cancelled')),
  synthetic boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE document_deadlines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  document_id uuid REFERENCES documents(id) ON DELETE CASCADE,
  contract_id uuid REFERENCES contracts(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('contract_end','renewal','notice_period','licence_expiry','insurance','tax','other')),
  label text NOT NULL,
  due_on date NOT NULL,
  source text NOT NULL CHECK (source IN ('extracted','manual')),
  status text NOT NULL DEFAULT 'needs_verification' CHECK (status IN ('needs_verification','confirmed','dismissed','done')),
  synthetic boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------- shared risk register ----------
CREATE TABLE risks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  key text NOT NULL,                            -- detector + subject: one live record per underlying issue
  detector text NOT NULL,
  category text NOT NULL,
  title text NOT NULL,
  description text NOT NULL,
  module_id text,
  likelihood int CHECK (likelihood BETWEEN 1 AND 5),
  impact int CHECK (impact BETWEEN 1 AND 5),
  score int GENERATED ALWAYS AS (likelihood * impact) STORED,
  severity text NOT NULL CHECK (severity IN ('low','moderate','high','critical','review')),
  confidence text NOT NULL CHECK (confidence IN ('high','medium','low','preliminary')),
  evidence_class text NOT NULL CHECK (evidence_class IN ('observed','calculated','estimate','hypothesis')),
  potential_impact text,
  exposure_amount numeric(14,2),
  recommended_action text NOT NULL,
  limitations text[] NOT NULL DEFAULT '{}',
  period_start date, period_end date,
  ref_type text, ref_id uuid,
  data jsonb NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','under_review','action_required','monitoring','resolved','dismissed')),
  trend text NOT NULL DEFAULT 'new' CHECK (trend IN ('new','increasing','stable','decreasing')),
  owner_user_id uuid REFERENCES users(id),
  task_id uuid REFERENCES tasks(id) ON DELETE SET NULL,
  detected_at timestamptz NOT NULL DEFAULT now(),
  last_evaluated_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  UNIQUE (tenant_id, key)
);
CREATE INDEX risks_status_idx ON risks(tenant_id, status, severity);

CREATE TABLE risk_events (
  id bigserial PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  risk_id uuid NOT NULL REFERENCES risks(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('detected','reassessed','escalated','deescalated','status_changed','note','action','condition_cleared','reopened','assigned')),
  from_status text, to_status text,
  severity text, score int,
  note text,
  actor_type text NOT NULL DEFAULT 'system',
  actor_user_id uuid,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX risk_events_risk_idx ON risk_events(risk_id, id);

-- ---------- RLS + grants for every new tenant table ----------
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['stock_movements','stock_counts','purchases','purchase_lines','supplier_payments','cash_entries','customer_feedback',
    'delivery_providers','campaigns','ad_groups','ad_metrics','orders','order_lines','order_events','cod_settlements','shipments','content_posts',
    'campaign_plans','content_items','contacts','leads','interactions','contracts','projects','project_milestones','project_costs','invoices',
    'invoice_payments','business_processes','objectives','document_deadlines','risks','risk_events'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (tenant_id = app_tenant()) WITH CHECK (tenant_id = app_tenant())', t);
  END LOOP;
END $$;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO sgi_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO sgi_app;
REVOKE UPDATE, DELETE, TRUNCATE ON order_events, risk_events FROM sgi_app;

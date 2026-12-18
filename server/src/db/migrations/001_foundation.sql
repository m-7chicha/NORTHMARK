-- Platform foundation: identity, tenants, RBAC, subscriptions, audit, notifications, jobs.
-- Tenant isolation: every tenant-owned table has tenant_id and an RLS policy bound to
-- the transaction-local setting app.tenant_id. The runtime role (sgi_app) never bypasses RLS.

CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE OR REPLACE FUNCTION app_tenant() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT nullif(current_setting('app.tenant_id', true), '')::uuid $$;
CREATE OR REPLACE FUNCTION app_user() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT nullif(current_setting('app.user_id', true), '')::uuid $$;
CREATE OR REPLACE FUNCTION app_is_worker() RETURNS boolean LANGUAGE sql STABLE AS
$$ SELECT coalesce(current_setting('app.worker', true), '') = 'on' $$;

-- ---------- global identity ----------
CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email citext NOT NULL UNIQUE,
  password_hash text NOT NULL,
  full_name text NOT NULL,
  locale text NOT NULL DEFAULT 'en' CHECK (locale IN ('en','fr','ar')),
  email_verified_at timestamptz,
  verify_token_hash text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  id text PRIMARY KEY,                         -- sha256 of the opaque cookie token
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  active_tenant_id uuid,
  csrf_token text NOT NULL,
  ip text, user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user_idx ON sessions(user_id);

CREATE TABLE plans (
  id text PRIMARY KEY,
  name text NOT NULL,
  entitlements jsonb NOT NULL,
  price_monthly numeric(12,2), price_annual numeric(12,2), currency char(3) NOT NULL DEFAULT 'USD'
);

-- ---------- tenants ----------
CREATE TABLE tenants (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  edition_id text NOT NULL,
  edition_version text NOT NULL,
  business_models text[] NOT NULL DEFAULT '{}',
  currency char(3) NOT NULL,
  timezone text NOT NULL,
  locale text NOT NULL DEFAULT 'en',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','closed')),
  settings jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tenant_modules (
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  module_id text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, module_id)
);

CREATE TABLE subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  plan_id text NOT NULL REFERENCES plans(id),
  status text NOT NULL CHECK (status IN ('trial','active','past_due','cancelled')),
  billing_cycle text NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly','annual')),
  period_start date NOT NULL, period_end date NOT NULL,
  entitlement_overrides jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX subscriptions_one_current ON subscriptions(tenant_id) WHERE status <> 'cancelled';

CREATE TABLE subscription_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  subscription_id uuid NOT NULL REFERENCES subscriptions(id),
  amount numeric(12,2) NOT NULL CHECK (amount >= 0), currency char(3) NOT NULL,
  method text NOT NULL, reference text, paid_at date NOT NULL,
  recorded_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE usage_records (
  id bigserial PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  metric text NOT NULL, quantity numeric NOT NULL,
  ref_type text, ref_id text,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX usage_tenant_metric_idx ON usage_records(tenant_id, metric, occurred_at);

-- ---------- organisation ----------
CREATE TABLE branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name text NOT NULL, code text, address text, timezone text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, name)
);

CREATE TABLE roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  key text NOT NULL, name text NOT NULL,
  permissions text[] NOT NULL DEFAULT '{}',
  is_system boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, key)
);

CREATE TABLE departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id uuid REFERENCES branches(id),
  name text NOT NULL,
  manager_employee_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, name)
);

CREATE TABLE employees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id uuid REFERENCES users(id),
  full_name text NOT NULL, email citext, phone text,
  department_id uuid REFERENCES departments(id),
  branch_id uuid REFERENCES branches(id),
  job_title text, manager_id uuid REFERENCES employees(id),
  responsibilities text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','on_leave','inactive')),
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  UNIQUE (tenant_id, user_id)
);
CREATE INDEX employees_tenant_idx ON employees(tenant_id, status);
ALTER TABLE departments ADD CONSTRAINT departments_manager_fk FOREIGN KEY (manager_employee_id) REFERENCES employees(id);

CREATE TABLE memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id uuid NOT NULL REFERENCES roles(id),
  employee_id uuid REFERENCES employees(id),
  branch_ids uuid[],                            -- NULL = all branches
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','invited','suspended')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, user_id)
);

-- ---------- business profile ----------
CREATE TABLE business_profiles (
  tenant_id uuid PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  data jsonb NOT NULL DEFAULT '{}',
  version int NOT NULL DEFAULT 1,
  updated_by uuid REFERENCES users(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE business_profile_versions (
  id bigserial PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  version int NOT NULL, data jsonb NOT NULL,
  changed_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, version)
);

-- ---------- audit (append-only, hash-chained per tenant) ----------
CREATE TABLE audit_events (
  id bigserial PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  actor_type text NOT NULL CHECK (actor_type IN ('user','ai','system','integration')),
  actor_user_id uuid, ai_job_id uuid, branch_id uuid,
  action text NOT NULL, target_type text, target_id text,
  before jsonb, after jsonb,
  permission text, approval_id uuid, source text, request_id text,
  outcome text NOT NULL DEFAULT 'success' CHECK (outcome IN ('success','denied','failed')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  prev_hash text, hash text NOT NULL
);
CREATE INDEX audit_tenant_time_idx ON audit_events(tenant_id, created_at DESC);
CREATE INDEX audit_target_idx ON audit_events(tenant_id, target_type, target_id);

-- ---------- notifications ----------
CREATE TABLE notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  recipient_user_id uuid NOT NULL REFERENCES users(id),
  type text NOT NULL CHECK (type IN ('ai_alert','task','approval','integration','data_processing','strategy','system','accountability')),
  severity text NOT NULL DEFAULT 'info' CHECK (severity IN ('info','warning','orange','red','critical')),
  title text NOT NULL, body text,
  source_type text, source_id text, link text,
  dedupe_key text,
  delivery_status text NOT NULL DEFAULT 'delivered' CHECK (delivery_status IN ('delivered','failed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz, acknowledged_at timestamptz, resolved_at timestamptz,
  escalated_at timestamptz
);
CREATE INDEX notifications_recipient_idx ON notifications(tenant_id, recipient_user_id, created_at DESC);
CREATE UNIQUE INDEX notifications_dedupe ON notifications(tenant_id, recipient_user_id, dedupe_key) WHERE dedupe_key IS NOT NULL;

CREATE TABLE notification_preferences (
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  muted_types text[] NOT NULL DEFAULT '{}',
  PRIMARY KEY (tenant_id, user_id)
);

-- ---------- background jobs (Postgres queue, SKIP LOCKED) ----------
CREATE TABLE jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES tenants(id) ON DELETE CASCADE,
  type text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','succeeded','failed','dead')),
  attempts int NOT NULL DEFAULT 0, max_attempts int NOT NULL DEFAULT 5,
  run_at timestamptz NOT NULL DEFAULT now(),
  locked_at timestamptz, locked_by text,
  idempotency_key text UNIQUE,
  last_error text, correlation_id text,
  created_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz
);
CREATE INDEX jobs_ready_idx ON jobs(run_at) WHERE status = 'queued';

CREATE TABLE idempotency_keys (
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  scope text NOT NULL, key text NOT NULL,
  result jsonb, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, scope, key)
);

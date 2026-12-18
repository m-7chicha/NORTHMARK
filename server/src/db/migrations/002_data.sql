-- Universal data foundation: files, intake pipeline, datasets, canonical records, integrations.

CREATE TABLE uploaded_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id uuid REFERENCES branches(id),
  uploaded_by uuid REFERENCES users(id),
  source text NOT NULL DEFAULT 'upload' CHECK (source IN ('upload','archive','integration')),
  parent_file_id uuid REFERENCES uploaded_files(id),
  original_name text NOT NULL,
  size_bytes bigint NOT NULL,
  declared_mime text, detected_mime text, detected_format text,
  sha256 char(64) NOT NULL,
  storage_key text NOT NULL,
  status text NOT NULL DEFAULT 'received' CHECK (status IN
    ('received','security_check','format_detection','extracting','classifying','validating',
     'needs_review','ready_to_import','imported','failed','rejected')),
  status_reason text,
  domain text CHECK (domain IN ('finance','sales','customers','products','suppliers','hr','legal',
     'operations','marketing','general','unknown')),
  doc_type text,
  target_entity text,
  confidence numeric(4,3),
  classifier text,
  sensitive boolean NOT NULL DEFAULT false,
  review_reasons text[] NOT NULL DEFAULT '{}',
  ai_use_allowed boolean NOT NULL DEFAULT true,
  update_records_allowed boolean NOT NULL DEFAULT true,
  duplicate_of uuid REFERENCES uploaded_files(id),
  scan_result jsonb,
  mapping jsonb,
  attempts int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
CREATE INDEX uploaded_files_tenant_idx ON uploaded_files(tenant_id, created_at DESC);
CREATE INDEX uploaded_files_hash_idx ON uploaded_files(tenant_id, sha256);
CREATE INDEX uploaded_files_status_idx ON uploaded_files(tenant_id, status);

CREATE TABLE file_events (
  id bigserial PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  file_id uuid NOT NULL REFERENCES uploaded_files(id) ON DELETE CASCADE,
  from_status text, to_status text NOT NULL,
  message text, actor_type text NOT NULL DEFAULT 'system', actor_user_id uuid,
  data jsonb,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX file_events_file_idx ON file_events(file_id, id);

CREATE TABLE file_extractions (
  file_id uuid PRIMARY KEY REFERENCES uploaded_files(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  parser text NOT NULL, parser_version text NOT NULL,
  text text,
  tables jsonb NOT NULL DEFAULT '[]',
  metadata jsonb NOT NULL DEFAULT '{}',
  entities jsonb NOT NULL DEFAULT '{}',
  warnings text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE datasets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  source_type text NOT NULL CHECK (source_type IN ('file','integration','manual')),
  source_file_id uuid REFERENCES uploaded_files(id),
  source_connection_id uuid,
  owner_user_id uuid REFERENCES users(id),
  domain text, target_entity text,
  date_from date, date_to date,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','importing','imported','partially_imported','failed','rolled_back')),
  validation_state jsonb NOT NULL DEFAULT '{}',
  ai_use_allowed boolean NOT NULL DEFAULT true,
  record_count int NOT NULL DEFAULT 0,
  imported_count int NOT NULL DEFAULT 0,
  duplicate_count int NOT NULL DEFAULT 0,
  error_count int NOT NULL DEFAULT 0,
  mapping jsonb, mapping_version text,
  imported_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX datasets_tenant_idx ON datasets(tenant_id, created_at DESC);

CREATE TABLE extracted_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  file_id uuid REFERENCES uploaded_files(id) ON DELETE CASCADE,
  dataset_id uuid REFERENCES datasets(id) ON DELETE CASCADE,
  target_entity text NOT NULL,
  row_index int NOT NULL,
  raw jsonb NOT NULL,
  normalized jsonb NOT NULL,
  confidence numeric(4,3) NOT NULL,
  issues jsonb NOT NULL DEFAULT '[]',
  dedupe_key text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','rejected','imported','duplicate','invalid')),
  canonical_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (dataset_id, row_index)
);
CREATE INDEX extracted_records_dataset_idx ON extracted_records(dataset_id, status);

-- Canonical business entities. dedupe_key enforces idempotent import per tenant.
CREATE TABLE customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id uuid REFERENCES branches(id),
  external_ref text, name text NOT NULL, email citext, phone text, city text, country text,
  attributes jsonb NOT NULL DEFAULT '{}',
  source_dataset_id uuid REFERENCES datasets(id) ON DELETE SET NULL,
  source_file_id uuid REFERENCES uploaded_files(id) ON DELETE SET NULL,
  source_connection_id uuid,
  dedupe_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz,
  UNIQUE (tenant_id, dedupe_key)
);

CREATE TABLE products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  sku text, name text NOT NULL, category text,
  kind text NOT NULL DEFAULT 'product' CHECK (kind IN ('product','service')),
  unit_price numeric(14,4), unit_cost numeric(14,4), currency char(3),
  attributes jsonb NOT NULL DEFAULT '{}',
  source_dataset_id uuid REFERENCES datasets(id) ON DELETE SET NULL,
  source_file_id uuid REFERENCES uploaded_files(id) ON DELETE SET NULL,
  source_connection_id uuid,
  dedupe_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz,
  UNIQUE (tenant_id, dedupe_key)
);

CREATE TABLE suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name text NOT NULL, email citext, phone text, country text,
  attributes jsonb NOT NULL DEFAULT '{}',
  source_dataset_id uuid REFERENCES datasets(id) ON DELETE SET NULL,
  source_file_id uuid REFERENCES uploaded_files(id) ON DELETE SET NULL,
  dedupe_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz,
  UNIQUE (tenant_id, dedupe_key)
);

CREATE TABLE transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id uuid REFERENCES branches(id),
  external_ref text,
  occurred_at timestamptz NOT NULL,
  customer_id uuid REFERENCES customers(id),
  channel text,
  total_amount numeric(14,2) NOT NULL,
  currency char(3) NOT NULL,
  original jsonb NOT NULL DEFAULT '{}',
  source_dataset_id uuid REFERENCES datasets(id) ON DELETE SET NULL,
  source_file_id uuid REFERENCES uploaded_files(id) ON DELETE SET NULL,
  source_connection_id uuid,
  dedupe_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz,
  UNIQUE (tenant_id, dedupe_key)
);
CREATE INDEX transactions_tenant_date_idx ON transactions(tenant_id, occurred_at);
CREATE INDEX transactions_customer_idx ON transactions(tenant_id, customer_id);

CREATE TABLE transaction_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  transaction_id uuid NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  product_id uuid REFERENCES products(id),
  description text,
  quantity numeric(14,4) NOT NULL DEFAULT 1,
  unit_price numeric(14,4), unit_cost numeric(14,4),
  line_total numeric(14,2) NOT NULL
);
CREATE INDEX transaction_lines_tx_idx ON transaction_lines(transaction_id);
CREATE INDEX transaction_lines_product_idx ON transaction_lines(tenant_id, product_id);

CREATE TABLE expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id uuid REFERENCES branches(id),
  occurred_at timestamptz NOT NULL,
  category text, description text,
  amount numeric(14,2) NOT NULL, currency char(3) NOT NULL,
  supplier_id uuid REFERENCES suppliers(id),
  original jsonb NOT NULL DEFAULT '{}',
  source_dataset_id uuid REFERENCES datasets(id) ON DELETE SET NULL,
  source_file_id uuid REFERENCES uploaded_files(id) ON DELETE SET NULL,
  dedupe_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz,
  UNIQUE (tenant_id, dedupe_key)
);
CREATE INDEX expenses_tenant_date_idx ON expenses(tenant_id, occurred_at);

CREATE TABLE inventory_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id uuid REFERENCES branches(id),
  product_id uuid REFERENCES products(id),
  quantity numeric(14,4) NOT NULL, as_of date NOT NULL,
  source_dataset_id uuid REFERENCES datasets(id) ON DELETE SET NULL,
  source_file_id uuid REFERENCES uploaded_files(id) ON DELETE SET NULL,
  dedupe_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, dedupe_key)
);

-- Non-tabular documents (contracts, letters, HR files) keep extracted text and entities.
CREATE TABLE documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  file_id uuid NOT NULL REFERENCES uploaded_files(id) ON DELETE CASCADE,
  domain text NOT NULL, doc_type text, title text NOT NULL,
  entities jsonb NOT NULL DEFAULT '{}',
  sensitive boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (file_id)
);

-- ---------- connected platforms ----------
CREATE TABLE credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  provider_id text NOT NULL,
  ciphertext bytea NOT NULL, iv bytea NOT NULL, tag bytea NOT NULL,
  expires_at timestamptz, revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE integration_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  provider_id text NOT NULL,
  status text NOT NULL CHECK (status IN ('pending_authorization','connected','syncing','error','expired','revoked')),
  credential_id uuid REFERENCES credentials(id),
  external_account text,
  scopes text[] NOT NULL DEFAULT '{}',
  data_types text[] NOT NULL DEFAULT '{}',
  can_read boolean NOT NULL DEFAULT true, can_write boolean NOT NULL DEFAULT false,
  sync_interval_minutes int NOT NULL DEFAULT 360,
  oauth_state_hash text,
  cursor jsonb NOT NULL DEFAULT '{}',
  config jsonb NOT NULL DEFAULT '{}',
  mapping_version text,
  last_sync_at timestamptz, last_success_at timestamptz, last_error text,
  consecutive_failures int NOT NULL DEFAULT 0,
  revoked_at timestamptz,
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX integration_connections_tenant_idx ON integration_connections(tenant_id);

CREATE TABLE sync_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  connection_id uuid NOT NULL REFERENCES integration_connections(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('initial','incremental','webhook')),
  status text NOT NULL CHECK (status IN ('running','succeeded','failed')),
  stats jsonb NOT NULL DEFAULT '{}', error text,
  started_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz
);

CREATE TABLE webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  connection_id uuid NOT NULL REFERENCES integration_connections(id) ON DELETE CASCADE,
  provider_event_id text NOT NULL,
  topic text, payload jsonb NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(), processed_at timestamptz,
  UNIQUE (connection_id, provider_event_id)
);

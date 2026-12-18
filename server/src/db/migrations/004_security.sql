-- Row-level security on every tenant-owned table + least-privilege grants for sgi_app.
DO $$
DECLARE t text;
BEGIN
  FOR t IN
    SELECT c.table_name FROM information_schema.columns c
    JOIN information_schema.tables tb ON tb.table_name = c.table_name AND tb.table_schema = c.table_schema
    WHERE c.table_schema = 'public' AND c.column_name = 'tenant_id' AND tb.table_type = 'BASE TABLE'
      AND c.table_name NOT IN ('memberships','jobs','notifications')
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (tenant_id = app_tenant()) WITH CHECK (tenant_id = app_tenant())', t);
  END LOOP;
END $$;

ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenants FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_self ON tenants USING (id = app_tenant()) WITH CHECK (id = app_tenant());
-- A signed-in user may see the names of tenants they belong to (tenant switcher).
CREATE POLICY tenant_member_read ON tenants FOR SELECT USING (
  EXISTS (SELECT 1 FROM memberships m WHERE m.tenant_id = tenants.id AND m.user_id = app_user() AND m.status = 'active'));

ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE memberships FORCE ROW LEVEL SECURITY;
CREATE POLICY membership_tenant ON memberships USING (tenant_id = app_tenant()) WITH CHECK (tenant_id = app_tenant());
CREATE POLICY membership_self_read ON memberships FOR SELECT USING (user_id = app_user());

-- Notifications: tenant scoped; workers may also write.
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications FORCE ROW LEVEL SECURITY;
CREATE POLICY notifications_tenant ON notifications USING (tenant_id = app_tenant()) WITH CHECK (tenant_id = app_tenant());

-- Jobs: tenant-scoped for API sessions; the worker (app.worker = on) claims across tenants.
ALTER TABLE jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE jobs FORCE ROW LEVEL SECURITY;
CREATE POLICY jobs_access ON jobs USING (app_is_worker() OR tenant_id = app_tenant() OR tenant_id IS NULL)
  WITH CHECK (app_is_worker() OR tenant_id = app_tenant() OR tenant_id IS NULL);

-- Grants: runtime app role gets DML only, audit is insert/select only (append-only).
GRANT USAGE ON SCHEMA public TO sgi_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO sgi_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO sgi_app;
REVOKE UPDATE, DELETE, TRUNCATE ON audit_events, file_events, task_events, strategy_evaluations FROM sgi_app;
REVOKE INSERT, UPDATE, DELETE ON plans FROM sgi_app;

-- Seed subscription plans (entitlements enforced in backend).
INSERT INTO plans (id, name, entitlements, price_monthly, price_annual) VALUES
 ('starter','Starter','{"modules":"*","max_branches":3,"storage_mb":2048,"ai_jobs_per_month":300,"max_integrations":2,"execution":false,"history_months":24,"max_users":10}',49,490),
 ('growth','Growth','{"modules":"*","max_branches":10,"storage_mb":20480,"ai_jobs_per_month":3000,"max_integrations":8,"execution":true,"history_months":60,"max_users":50}',149,1490),
 ('trial','Trial','{"modules":"*","max_branches":2,"storage_mb":512,"ai_jobs_per_month":50,"max_integrations":1,"execution":false,"history_months":12,"max_users":5}',0,0);

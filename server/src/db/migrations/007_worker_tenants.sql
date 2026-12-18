-- The scheduler (worker scope) enumerates active tenants to enqueue per-tenant jobs. It sees ids/status only by convention.
CREATE POLICY tenant_worker_read ON tenants FOR SELECT USING (app_is_worker());
CREATE POLICY connections_worker_read ON integration_connections FOR SELECT USING (app_is_worker());

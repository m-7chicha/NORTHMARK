-- Existing companies get rows for the new modules, enabled according to the profile their edition maps to.
-- Risk Center is core and on for everyone. Nothing previously enabled is switched off.
INSERT INTO tenant_modules (tenant_id, module_id, enabled)
SELECT t.id, m.id,
  m.id = 'risk'
  OR (t.edition_id IN ('retail','shop') AND m.id IN ('sales','stock','suppliers','expenses'))
  OR (t.edition_id = 'ecommerce' AND m.id IN ('orders','delivery','marketing','stock','suppliers','expenses'))
  OR (t.edition_id IN ('universal-starter','services','sme') AND m.id IN ('crm','projects','invoicing','suppliers','expenses'))
FROM tenants t
CROSS JOIN (VALUES ('sales'),('stock'),('suppliers'),('expenses'),('orders'),('delivery'),('marketing'),('crm'),('projects'),('invoicing'),('risk')) AS m(id)
ON CONFLICT DO NOTHING;

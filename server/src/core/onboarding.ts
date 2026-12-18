import { randomUUID } from 'node:crypto';
import { type Db, one } from '../db/pool.js';
import { audit } from './audit.js';
import { DEFAULT_TENANT_SETTINGS, getEdition, MODULES } from './registry.js';

export interface NewTenant {
  name: string; editionId: string; currency: string; timezone: string; locale: string;
  businessModels: string[]; ownerUserId: string; ownerName: string; ownerEmail: string;
}

const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'company';

/** Must run inside tx({ tenantId: id }) where id = the returned tenant id (pre-generated). */
export async function createTenant(db: Db, id: string, t: NewTenant) {
  const ed = getEdition(t.editionId);
  const slug = `${slugify(t.name)}-${id.slice(0, 6)}`;
  await db.query(
    `INSERT INTO tenants (id, name, slug, edition_id, edition_version, business_models, currency, timezone, locale, settings)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [id, t.name, slug, ed.id, ed.version, t.businessModels.length ? t.businessModels : ed.businessModels, t.currency, t.timezone, t.locale, JSON.stringify(DEFAULT_TENANT_SETTINGS)]);
  for (const m of MODULES) {
    await db.query(`INSERT INTO tenant_modules (tenant_id, module_id, enabled) VALUES ($1,$2,$3)`, [id, m.id, ed.modules.includes(m.id) || !!m.core]);
  }
  let ownerRoleId = '';
  for (const [key, perms] of Object.entries(ed.rolePresets)) {
    const r = await one(db, `INSERT INTO roles (tenant_id, key, name, permissions, is_system) VALUES ($1,$2,$3,$4,true) RETURNING id`,
      [id, key, key[0].toUpperCase() + key.slice(1), perms]);
    if (key === 'owner') ownerRoleId = r.id;
  }
  const emp = await one(db, `INSERT INTO employees (tenant_id, user_id, full_name, email, job_title) VALUES ($1,$2,$3,$4,'Owner') RETURNING id`,
    [id, t.ownerUserId, t.ownerName, t.ownerEmail]);
  await db.query(`INSERT INTO memberships (tenant_id, user_id, role_id, employee_id) VALUES ($1,$2,$3,$4)`, [id, t.ownerUserId, ownerRoleId, emp.id]);
  await db.query(
    `INSERT INTO subscriptions (tenant_id, plan_id, status, period_start, period_end) VALUES ($1,'trial','trial',current_date,current_date + 30)`, [id]);
  for (const g of ed.aiDefaults) {
    await db.query(
      `INSERT INTO ai_grants (tenant_id, specialist_id, module_id, levels, granted_by) VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (tenant_id, specialist_id, module_id) DO UPDATE SET levels = EXCLUDED.levels`,
      [id, g.specialist, g.module, g.levels, t.ownerUserId]);
  }
  await db.query(`INSERT INTO business_profiles (tenant_id, data, updated_by) VALUES ($1,$2,$3)`,
    [id, JSON.stringify({ identity: { legalName: t.name }, industry: ed.industry, businessModels: t.businessModels }), t.ownerUserId]);
  await db.query(`INSERT INTO business_profile_versions (tenant_id, version, data, changed_by) SELECT tenant_id, version, data, updated_by FROM business_profiles WHERE tenant_id = $1`, [id]);
  await audit(db, { tenantId: id, actorType: 'user', actorUserId: t.ownerUserId, action: 'tenant.created', targetType: 'tenant', targetId: id,
    after: { name: t.name, edition: `${ed.id}@${ed.version}`, currency: t.currency } });
  return { id, slug };
}

export const newTenantId = () => randomUUID();

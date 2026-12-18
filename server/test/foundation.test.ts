import { describe, expect, it } from 'vitest';
import { pool, tx } from '../src/db/pool.js';
import { call, register, addMember } from './helpers.js';

describe('platform foundation', () => {
  it('registration creates an isolated workspace with owner, roles, modules and trial subscription', async () => {
    const a = await register();
    const me = await call(a, 'GET', '/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.tenants).toHaveLength(1);
    expect(me.body.tenants[0].role).toBe('owner');
    const mods = await call(a, 'GET', '/api/admin/modules');
    expect(mods.body.modules.find((m: any) => m.id === 'intake').enabled).toBe(true);
    const sub = await call(a, 'GET', '/api/admin/subscription');
    expect(sub.body.subscription.plan_id).toBe('trial');
  });

  it('rejects unauthenticated access and missing CSRF', async () => {
    expect((await call(null, 'GET', '/api/branches')).status).toBe(401);
    const a = await register();
    const r = await call({ ...a, csrf: 'nope' }, 'POST', '/api/branches', { name: 'X' });
    expect(r.status).toBe(403);
    expect(r.body.error.code).toBe('csrf');
  });

  it('enforces tenant isolation in the API and at the database (RLS)', async () => {
    const a = await register();
    const b = await register();
    const br = await call(a, 'POST', '/api/branches', { name: 'Downtown' });
    expect(br.status).toBe(201);
    expect((await call(b, 'GET', '/api/branches')).body).toHaveLength(0);
    expect((await call(b, 'PATCH', `/api/branches/${br.body.id}`, { name: 'Hijack' })).status).toBe(404);
    // Switching to a tenant you are not a member of is refused server-side.
    expect((await call(b, 'POST', '/api/auth/switch-tenant', { tenantId: a.tenantId })).status).toBe(403);
    // Direct SQL as the app role: RLS hides other tenants' rows and blocks cross-tenant writes.
    const rows = await tx({ tenantId: b.tenantId }, (db) => db.query('SELECT * FROM branches'));
    expect(rows.rowCount).toBe(0);
    const none = await tx({}, (db) => db.query('SELECT * FROM branches'));
    expect(none.rowCount).toBe(0);
    await expect(tx({ tenantId: b.tenantId }, (db) => db.query(`INSERT INTO branches (tenant_id, name) VALUES ($1, 'x')`, [a.tenantId]))).rejects.toThrow(/row-level security/);
  });

  it('enforces role permissions and prevents privilege escalation', async () => {
    const owner = await register();
    const emp = await addMember(owner, 'employee');
    expect((await call(emp, 'POST', '/api/branches', { name: 'Nope' })).status).toBe(403);
    expect((await call(emp, 'GET', '/api/admin/audit')).status).toBe(403);
    const mgr = await addMember(owner, 'manager');
    // manager lacks admin:manage → cannot create roles at all
    expect((await call(mgr, 'POST', '/api/roles', { key: 'x', name: 'X', permissions: ['*'] })).status).toBe(403);
    const admin = await addMember(owner, 'admin');
    // admin lacks admin:billing → cannot grant it
    const r = await call(admin, 'POST', '/api/roles', { key: 'billing', name: 'Billing', permissions: ['admin:billing'] });
    expect(r.status).toBe(403);
  });

  it('enforces subscription entitlements in the backend', async () => {
    const a = await register();
    expect((await call(a, 'POST', '/api/branches', { name: 'B1' })).status).toBe(201);
    expect((await call(a, 'POST', '/api/branches', { name: 'B2' })).status).toBe(201);
    const third = await call(a, 'POST', '/api/branches', { name: 'B3' });
    expect(third.status).toBe(402);
    expect(third.body.error.code).toBe('entitlement_limit');
  });

  it('keeps a versioned business profile and a verifiable audit chain', async () => {
    const a = await register();
    expect((await call(a, 'PUT', '/api/profile', { industry: 'Bakery', salesChannels: ['store', 'online'] })).body.version).toBe(2);
    const p = await call(a, 'GET', '/api/profile');
    expect(p.body.versions.length).toBe(2);
    const v = await call(a, 'GET', '/api/admin/audit/verify');
    expect(v.body.ok).toBe(true);
    expect(v.body.checked).toBeGreaterThanOrEqual(2);
    // The runtime role cannot rewrite audit history.
    await expect(tx({ tenantId: a.tenantId }, (db) => db.query(`UPDATE audit_events SET action = 'tampered'`))).rejects.toThrow(/permission denied/);
  });

  it('edition switch keeps company data', async () => {
    const a = await register();
    await call(a, 'POST', '/api/branches', { name: 'Main' });
    const r = await call(a, 'POST', '/api/admin/edition', { editionId: 'retail' });
    expect(r.status).toBe(200);
    expect((await call(a, 'GET', '/api/branches')).body).toHaveLength(1);
  });
});

process.on('exit', () => { pool.end().catch(() => {}); });

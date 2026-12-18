import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { tx } from '../src/db/pool.js';
import { evaluateDeadlines } from '../src/team/accountability.js';
import { registerConnector } from '../src/integrations/service.js';
import { mapOrders, verifyOAuthHmac } from '../src/integrations/shopify.js';
import { ConnectorAuthError } from '../src/integrations/contract.js';
import { addMember, call, register, type Sess } from './helpers.js';
import { work } from './fixtures.js';

const past = (h: number) => new Date(Date.now() - h * 3600000).toISOString();

async function missTasks(owner: Sess, employeeId: string, n: number) {
  const ids: string[] = [];
  for (let i = 0; i < n; i++) ids.push((await call(owner, 'POST', '/api/tasks', { title: `Task ${i}`, assigneeEmployeeId: employeeId, dueAt: past(48) })).body.id);
  await tx({ tenantId: owner.tenantId }, (db) => evaluateDeadlines(db));
  return ids;
}

describe('team accountability', () => {
  it('tracks the task lifecycle with events and lets assignees act only on their own tasks', async () => {
    const owner = await register();
    const emp = await addMember(owner, 'employee');
    const other = await addMember(owner, 'employee');
    const t = (await call(owner, 'POST', '/api/tasks', { title: 'Count stock', expectedOutcome: 'Stock sheet', assigneeEmployeeId: emp.employeeId, dueAt: new Date(Date.now() + 86400000).toISOString() })).body;
    expect(t.status).toBe('assigned');
    expect((await call(other, 'POST', `/api/tasks/${t.id}/status`, { status: 'accepted' })).status).toBe(403);
    expect((await call(emp, 'POST', `/api/tasks/${t.id}/status`, { status: 'accepted' })).status).toBe(200);
    expect((await call(emp, 'POST', `/api/tasks/${t.id}/status`, { status: 'blocked' })).status).toBe(400); // blocker required
    await call(emp, 'POST', `/api/tasks/${t.id}/status`, { status: 'blocked', blocker: 'Scanner broken' });
    await call(emp, 'POST', `/api/tasks/${t.id}/status`, { status: 'in_progress' });
    expect((await call(emp, 'POST', `/api/tasks/${t.id}/status`, { status: 'completed' })).status).toBe(400); // evidence needed
    await call(emp, 'POST', `/api/tasks/${t.id}/status`, { status: 'completed', evidence: 'Sheet uploaded' });
    const d = (await call(emp, 'GET', `/api/tasks/${t.id}`)).body;
    expect(d.events.map((e: any) => e.to_status)).toEqual(['backlog', 'assigned', 'accepted', 'blocked', 'in_progress', 'completed']);
    // Employees can view their own record and history.
    expect((await call(emp, 'GET', `/api/employees/${emp.employeeId}`)).status).toBe(200);
    expect((await call(emp, 'GET', `/api/employees/${other.employeeId}`)).status).toBe(403);
  });

  it('overdue is not missed before the grace period; 3 missed → orange; 5 → red + report; no double counting', async () => {
    const owner = await register();
    const emp = await addMember(owner, 'employee');
    const soon = (await call(owner, 'POST', '/api/tasks', { title: 'Late but in grace', assigneeEmployeeId: emp.employeeId, dueAt: past(2) })).body;
    await tx({ tenantId: owner.tenantId }, (db) => evaluateDeadlines(db));
    expect((await call(owner, 'GET', `/api/tasks/${soon.id}`)).body.status).toBe('overdue');

    await missTasks(owner, emp.employeeId, 2);
    expect((await call(owner, 'GET', '/api/warnings')).body).toHaveLength(0);
    const third = await missTasks(owner, emp.employeeId, 1);
    let w = (await call(owner, 'GET', '/api/warnings')).body;
    expect(w).toHaveLength(1);
    expect(w[0].level).toBe('orange');

    // Reopen + miss again must not double count.
    await call(owner, 'POST', `/api/tasks/${third[0]}/assign`, { assigneeEmployeeId: emp.employeeId, dueAt: past(48) });
    await tx({ tenantId: owner.tenantId }, (db) => evaluateDeadlines(db));
    w = (await call(owner, 'GET', '/api/warnings')).body;
    expect(w[0].missed_count).toBe(3);

    // Cancelled tasks are not counted.
    const extra = await missTasks(owner, emp.employeeId, 1);
    const cx = await call(owner, 'POST', `/api/tasks/${extra[0]}/status`, { status: 'cancelled' });
    expect(cx.body).toMatchObject({ status: 'cancelled' });
    await missTasks(owner, emp.employeeId, 2);
    w = (await call(owner, 'GET', '/api/warnings')).body;
    const red = w.find((x: any) => x.level === 'red' && x.status === 'open');
    expect(red.missed_count).toBe(5);
    const detail = (await call(owner, 'GET', `/api/warnings/${red.id}`)).body;
    expect(detail.warning.report.missed.length).toBe(5);
    expect(detail.warning.rule).toMatchObject({ orangeAt: 3, redAt: 5, periodDays: 30 });

    // Employee sees and explains their own warning; manager resolves with a note; all audited.
    expect((await call(emp, 'GET', `/api/warnings/${red.id}`)).status).toBe(200);
    expect((await call(emp, 'POST', `/api/warnings/${red.id}/explanations`, { body: 'Supplier delays outside my control' })).status).toBe(201);
    expect((await call(emp, 'POST', `/api/warnings/${red.id}/resolve`, { note: 'self-resolve' })).status).toBe(403);
    expect((await call(owner, 'POST', `/api/warnings/${red.id}/resolve`, { note: 'Reviewed; workload rebalanced' })).status).toBe(200);
    const notes = (await call(owner, 'GET', '/api/notifications')).body.items;
    expect(notes.some((n: any) => n.severity === 'red')).toBe(true);
    expect(notes.some((n: any) => n.severity === 'orange')).toBe(true);

    // AI summary is informational and AI has no tool to change employee status.
    const s = await call(owner, 'POST', `/api/warnings/${red.id}/ai-summary`, {});
    await work();
    const job = (await call(owner, 'GET', `/api/ai/jobs/${s.body.aiJobId}`)).body;
    expect(job.status).toBe('succeeded');
    expect(job.output.summary).toMatch(/decision remains with authorised managers|decisions remain with authorised managers/);
  });

  it('thresholds are configurable server-side', async () => {
    const owner = await register();
    await call(owner, 'PATCH', '/api/admin/settings', { accountability: { periodDays: 30, orangeAt: 2, redAt: 4, graceHours: 1 } });
    const emp = await addMember(owner, 'employee');
    await missTasks(owner, emp.employeeId, 2);
    expect((await call(owner, 'GET', '/api/warnings')).body[0].level).toBe('orange');
    expect((await call(owner, 'PATCH', '/api/admin/settings', { accountability: { periodDays: 30, orangeAt: 5, redAt: 4, graceHours: 1 } })).status).toBe(400);
  });
});

describe('connected platforms', () => {
  it('maps Shopify orders to canonical lines and verifies OAuth HMAC', () => {
    const b = mapOrders([{ id: 1, created_at: '2026-01-02T10:00:00Z', currency: 'EUR', customer: { email: 'A@x.test', first_name: 'A' }, line_items: [{ title: 'Mug', sku: 'M1', quantity: 2, price: '10.00', discount_allocations: [{ amount: '2.00' }] }] }, { id: 2, cancelled_at: 'x', line_items: [] }]);
    expect(b[0].rows).toEqual([expect.objectContaining({ external_ref: 'shopify:1', amount: 18, customer_email: 'a@x.test', channel: 'shopify' })]);
    const q: Record<string, string> = { code: 'c', shop: 's.myshopify.com', state: 'x', timestamp: '1' };
    q.hmac = createHmac('sha256', 'secret').update('code=c&shop=s.myshopify.com&state=x&timestamp=1').digest('hex');
    expect(verifyOAuthHmac(q, 'secret')).toBe(true);
    expect(verifyOAuthHmac({ ...q, shop: 'evil.myshopify.com' }, 'secret')).toBe(false);
  });

  it('refuses to connect when provider credentials are missing (no fake success)', async () => {
    const s = await register();
    const dir = (await call(s, 'GET', '/api/integrations/directory')).body;
    expect(dir.find((c: any) => c.id === 'shopify').unavailableReason).toMatch(/SHOPIFY_CLIENT_ID/);
    const r = await call(s, 'POST', '/api/integrations/connections', { providerId: 'shopify', account: 'demo' });
    expect(r.status).toBe(400);
  });

  it('syncs through the shared connector contract into canonical records, retries, and revokes', async () => {
    let fail = 0; let revoked = false;
    registerConnector({
      id: 'test_pos', name: 'Test POS', category: 'pos', editions: '*', modules: ['data'], authMethod: 'oauth2', scopes: ['read'], dataTypes: ['transaction'],
      capabilities: { read: true, write: false, webhooks: false }, rateLimit: 'n/a', syncStrategy: 'test', mappingVersion: '1', configured: () => null,
      connect: ({ state }) => ({ authorizeUrl: `https://pos.test/auth?state=${state}` }),
      completeAuthorization: async () => ({ accessToken: 'tok', account: 'shop1', scopes: ['read'] }),
      validateConnection: async () => ({ ok: true }),
      fetchInitialData: async () => {
        if (fail-- > 0) throw new Error('temporary outage');
        return { batches: [{ entity: 'transaction', rows: [{ occurred_at: '2026-03-01T10:00:00Z', external_ref: 'pos:1', amount: 50, currency: 'USD', customer_name: 'Zed', product_name: 'Tea', quantity: 1, unit_price: 50 }] }], cursor: { at: 1 } };
      },
      fetchIncrementalData: async () => { throw new ConnectorAuthError('token revoked by provider'); },
      disconnect: async () => { revoked = true; return { revoked: true }; },
    });
    const s = await register();
    const start = await call(s, 'POST', '/api/integrations/connections', { providerId: 'test_pos', account: 'shop1' });
    expect(start.status).toBe(201);
    const state = new URL(start.body.authorizeUrl).searchParams.get('state')!;
    fail = 1;
    const app = await (await import('./helpers.js')).getApp();
    const cb = await app.inject({ method: 'GET', url: `/api/integrations/oauth/test_pos/callback?state=${state}&code=abc` });
    expect(cb.statusCode).toBe(302);
    await work(); // first attempt fails (retry scheduled with backoff)
    await tx({ worker: true }, (db) => db.query(`UPDATE jobs SET run_at = now() WHERE status = 'queued'`));
    await work();
    const conns = (await call(s, 'GET', '/api/integrations/connections')).body;
    expect(conns[0].status).toBe('connected');
    expect((await call(s, 'GET', '/api/data/transactions')).body.items[0]).toMatchObject({ external_ref: 'pos:1', source_connection_id: conns[0].id });
    // Credentials never reach the client.
    expect(JSON.stringify(conns)).not.toContain('tok');
    // Expired credentials → marked expired + notification.
    await call(s, 'POST', `/api/integrations/connections/${conns[0].id}/sync`, {});
    await work();
    expect((await call(s, 'GET', '/api/integrations/connections')).body[0].status).toBe('expired');
    expect((await call(s, 'GET', '/api/notifications?type=integration')).body.items.length).toBeGreaterThan(0);
    const d = await call(s, 'POST', `/api/integrations/connections/${conns[0].id}/disconnect`, {});
    expect(d.body.revoked).toBe(true);
    expect(revoked).toBe(true);
  });
});

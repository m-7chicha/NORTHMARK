import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import { buildApp } from '../src/app.js';

export interface Sess { cookie: string; csrf: string; tenantId: string; userId: string; email: string }

let appP: Promise<FastifyInstance> | null = null;
export const getApp = () => (appP ??= buildApp());

export async function call(s: Sess | null, method: string, url: string, body?: unknown) {
  const app = await getApp();
  const res = await app.inject({
    method: method as any, url,
    headers: { ...(s && { cookie: s.cookie, 'x-csrf-token': s.csrf }), ...(body !== undefined && { 'content-type': 'application/json' }) },
    payload: body === undefined ? undefined : JSON.stringify(body),
  });
  let json: any = null;
  try { json = res.json(); } catch { /* non-json */ }
  return { status: res.statusCode, body: json, raw: res };
}

export async function register(opts: { editionId?: string; company?: string } = {}): Promise<Sess> {
  const email = `owner-${randomUUID().slice(0, 8)}@example.test`;
  const r = await call(null, 'POST', '/api/auth/register', {
    email, password: 'correct-horse-battery', fullName: 'Owner Person', companyName: opts.company ?? `Co ${email.slice(6, 14)}`,
    editionId: opts.editionId ?? 'universal-starter', currency: 'USD', timezone: 'UTC',
  });
  if (r.status !== 201) throw new Error(`register failed ${r.status} ${JSON.stringify(r.body)}`);
  const cookie = String(r.raw.headers['set-cookie']).split(';')[0];
  return { cookie, csrf: r.body.csrfToken, tenantId: r.body.tenantId, userId: r.body.userId, email };
}

/** Invite a member with the given role key and sign them in. */
export async function addMember(owner: Sess, roleKey: string, opts: { employeeId?: string } = {}): Promise<Sess & { employeeId: string }> {
  const roles = (await call(owner, 'GET', '/api/roles')).body.roles;
  const role = roles.find((r: any) => r.key === roleKey);
  const email = `${roleKey}-${randomUUID().slice(0, 8)}@example.test`;
  const inv = await call(owner, 'POST', '/api/members/invite', { email, roleId: role.id, ...(opts.employeeId && { employeeId: opts.employeeId }) });
  if (inv.status !== 201) throw new Error(`invite failed ${JSON.stringify(inv.body)}`);
  const token = new URL(inv.body.inviteUrl).searchParams.get('token');
  const acc = await call(null, 'POST', '/api/auth/accept-invite', { token, fullName: `${roleKey} person`, password: 'correct-horse-battery' });
  if (acc.status !== 200) throw new Error(`accept failed ${JSON.stringify(acc.body)}`);
  const login = await call(null, 'POST', '/api/auth/login', { email, password: 'correct-horse-battery' });
  const cookie = String(login.raw.headers['set-cookie']).split(';')[0];
  const sess = { cookie, csrf: login.body.csrfToken, tenantId: login.body.tenantId, userId: login.body.userId, email };
  const me = (await call(owner, 'GET', '/api/members')).body.members.find((m: any) => m.email === email);
  return { ...sess, employeeId: me.employee_id };
}

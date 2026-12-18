/**
 * Development-only persona toolkit. Accounts are provisioned through the real HTTP endpoints
 * (sign-up, invitations); history is then written through the same business functions the UI calls,
 * inside an RLS-bound transaction for the persona's tenant. Every record is flagged synthetic.
 */
import pg from 'pg';
import type { FastifyInstance } from 'fastify';
import { type Db, one, tx } from '../../db/pool.js';

if (process.env.NODE_ENV === 'production') { console.error('Refusing to create persona accounts in production'); process.exit(1); }

export type Session = { cookie: string; csrf: string; userId: string; tenantId: string };

export function api(app: FastifyInstance) {
  return async (s: Session | null, method: string, url: string, body?: unknown) => {
    const r = await app.inject({ method: method as any, url, headers: { ...(s && { cookie: s.cookie, 'x-csrf-token': s.csrf }), 'content-type': 'application/json' }, payload: body === undefined ? undefined : JSON.stringify(body) });
    const json = r.body ? (() => { try { return JSON.parse(r.body); } catch { return r.body; } })() : null;
    if (r.statusCode >= 400) throw new Error(`${method} ${url} → ${r.statusCode}: ${typeof json === 'object' ? JSON.stringify(json).slice(0, 400) : json}`);
    return { status: r.statusCode, body: json, headers: r.headers };
  };
}
export type Api = ReturnType<typeof api>;

/** Remove a persona's previous tenant and users so the account can be re-created from scratch (idempotent reset). */
export async function resetPersona(emails: string[]) {
  const c = new pg.Client({ connectionString: process.env.DATABASE_ADMIN_URL });
  await c.connect();
  try {
    await c.query('BEGIN');
    const t = await c.query(`SELECT DISTINCT m.tenant_id FROM memberships m JOIN users u ON u.id = m.user_id JOIN roles r ON r.id = m.role_id WHERE u.email = $1 AND r.key = 'owner'`, [emails[0]]);
    for (const row of t.rows) {
      // Sessions pointing at the tenant are closed; then the tenant and all its rows go (FK cascade).
      await c.query(`UPDATE sessions SET active_tenant_id = NULL WHERE active_tenant_id = $1`, [row.tenant_id]);
      await c.query(`DELETE FROM jobs WHERE tenant_id = $1`, [row.tenant_id]);
      await c.query(`DELETE FROM tenants WHERE id = $1`, [row.tenant_id]);
    }
    await c.query(`DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE email = ANY($1))`, [emails]);
    await c.query(`DELETE FROM users u WHERE u.email = ANY($1) AND NOT EXISTS (SELECT 1 FROM memberships m WHERE m.user_id = u.id)`, [emails]);
    await c.query('COMMIT');
    return t.rows.length;
  } catch (e) { await c.query('ROLLBACK'); throw e; } finally { await c.end(); }
}

export async function signUp(call: Api, p: { email: string; password: string; fullName: string; company: string; edition: string; currency: string; locale: string }): Promise<Session> {
  const r = await call(null, 'POST', '/api/auth/register', { email: p.email, password: p.password, fullName: p.fullName, companyName: p.company, editionId: p.edition, currency: p.currency, timezone: 'Africa/Algiers', locale: p.locale });
  // Development shortcut: the verification e-mail cannot be delivered locally, so the address is marked verified.
  await tx({}, (db) => db.query(`UPDATE users SET email_verified_at = now(), verify_token_hash = NULL WHERE email = $1`, [p.email]));
  return { cookie: String(r.headers['set-cookie']).split(';')[0], csrf: r.body.csrfToken, userId: r.body.userId, tenantId: r.body.tenantId };
}

/** Invite through the real endpoint, then accept with the one-time token as the invitee would. */
export async function addMember(call: Api, owner: Session, m: { email: string; password: string; fullName: string; roleKey: string; employeeId?: string }) {
  const roles = (await call(owner, 'GET', '/api/roles')).body.roles as any[];
  const role = roles.find((r) => r.key === m.roleKey);
  if (!role) throw new Error(`Role ${m.roleKey} missing`);
  const inv = (await call(owner, 'POST', '/api/members/invite', { email: m.email, roleId: role.id, ...(m.employeeId && { employeeId: m.employeeId }) })).body;
  const token = new URL(inv.inviteUrl).searchParams.get('token');
  await call(null, 'POST', '/api/auth/accept-invite', { token, fullName: m.fullName, password: m.password });
}

export const inTenant = <T>(s: Session, fn: (db: Db) => Promise<T>) => tx({ tenantId: s.tenantId, userId: s.userId }, fn);

/** Deterministic pseudo-random numbers so a reset always produces the same data. */
export function prng(seed: number) {
  let s = seed >>> 0;
  const next = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  return { next, int: (a: number, b: number) => a + Math.floor(next() * (b - a + 1)), pick: <T>(a: T[]) => a[Math.floor(next() * a.length)], chance: (p: number) => next() < p,
    poisson: (l: number) => { let k = 0, p = 1; const L = Math.exp(-l); do { k++; p *= next(); } while (p > L); return k - 1; } };
}

export const DAY = 86400000;
export const today = () => new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');
export const daysAgo = (n: number, hour = 12) => new Date(today().getTime() - n * DAY + hour * 3600000);
export const iso = (d: Date) => d.toISOString();
export const ymd = (d: Date) => d.toISOString().slice(0, 10);
export const markSynthetic = (db: Db, table: string, where = 'true') => db.query(`UPDATE ${table} SET synthetic = true WHERE ${where}`);
export async function count(db: Db, table: string) { return (await one(db, `SELECT count(*)::int n FROM ${table}`)).n as number; }

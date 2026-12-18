import { type Db, many, one, tx } from '../db/pool.js';
import { AppError, forbidden, limitReached } from '../lib/errors.js';
import { DEFAULT_TENANT_SETTINGS, moduleById } from './registry.js';

export interface Entitlements {
  modules: '*' | string[]; max_branches: number; storage_mb: number; ai_jobs_per_month: number;
  max_integrations: number; execution: boolean; history_months: number; max_users: number;
}

/** Trusted tenant context, resolved server-side from the session — never from client-supplied ids. */
export interface Ctx {
  requestId: string;
  userId: string;
  tenantId: string;
  roleKey: string;
  permissions: string[];
  branchIds: string[] | null;
  employeeId: string | null;
  enabledModules: Set<string>;
  entitlements: Entitlements;
  settings: typeof DEFAULT_TENANT_SETTINGS;
  editionId: string;
  currency: string;
}

export function hasPerm(ctx: Pick<Ctx, 'permissions'>, perm: string): boolean {
  const [mod] = perm.split(':');
  return ctx.permissions.includes('*') || ctx.permissions.includes(perm) || ctx.permissions.includes(`${mod}:*`);
}

/** Module must be enabled for the tenant and the user must hold the permission. */
export function requirePerm(ctx: Ctx, perm: string) {
  const [mod] = perm.split(':');
  if (!ctx.enabledModules.has(mod)) throw new AppError(403, 'module_disabled', `Module "${mod}" is not enabled for this company`);
  if (!hasPerm(ctx, perm)) throw forbidden(`Missing permission ${perm}`, { permission: perm });
}

export async function loadCtx(db: Db, userId: string, tenantId: string, requestId: string): Promise<Ctx> {
  const m = await one(db,
    `SELECT m.branch_ids, m.employee_id, r.key AS role_key, r.permissions, t.settings, t.edition_id, t.currency, t.status AS tenant_status
       FROM memberships m JOIN roles r ON r.id = m.role_id JOIN tenants t ON t.id = m.tenant_id
      WHERE m.user_id = $1 AND m.tenant_id = $2 AND m.status = 'active'`, [userId, tenantId]);
  if (!m) throw forbidden('You are not a member of this company');
  if (m.tenant_status !== 'active') throw forbidden('This company workspace is not active');
  const mods = await many(db, `SELECT module_id FROM tenant_modules WHERE tenant_id = $1 AND enabled`, [tenantId]);
  const entitlements = await loadEntitlements(db, tenantId);
  const enabled = new Set(mods.map((r) => r.module_id as string));
  if (entitlements.modules !== '*') for (const id of [...enabled]) if (!entitlements.modules.includes(id) && !moduleById(id)?.core) enabled.delete(id);
  return {
    requestId, userId, tenantId,
    roleKey: m.role_key, permissions: m.permissions, branchIds: m.branch_ids, employeeId: m.employee_id,
    enabledModules: enabled, entitlements,
    settings: { ...DEFAULT_TENANT_SETTINGS, ...m.settings },
    editionId: m.edition_id, currency: m.currency,
  };
}

export async function loadEntitlements(db: Db, tenantId: string): Promise<Entitlements> {
  const s = await one(db,
    `SELECT p.entitlements, s.entitlement_overrides, s.status, s.period_end FROM subscriptions s JOIN plans p ON p.id = s.plan_id
      WHERE s.tenant_id = $1 AND s.status <> 'cancelled'`, [tenantId]);
  if (!s) throw new AppError(402, 'no_subscription', 'No active subscription for this company');
  return { ...s.entitlements, ...s.entitlement_overrides };
}

/** Backend entitlement enforcement for countable limits. */
export async function checkLimit(db: Db, ctx: Ctx, kind: 'branches' | 'storage' | 'ai_jobs' | 'integrations' | 'users', adding = 1) {
  const e = ctx.entitlements;
  const q: Record<typeof kind, [string, number]> = {
    branches: [`SELECT count(*)::int AS n FROM branches WHERE active`, e.max_branches],
    storage: [`SELECT coalesce(sum(size_bytes),0)::bigint AS n FROM uploaded_files WHERE deleted_at IS NULL`, e.storage_mb * 1024 * 1024],
    ai_jobs: [`SELECT count(*)::int AS n FROM ai_jobs WHERE created_at >= date_trunc('month', now())`, e.ai_jobs_per_month],
    integrations: [`SELECT count(*)::int AS n FROM integration_connections WHERE status NOT IN ('revoked')`, e.max_integrations],
    users: [`SELECT count(*)::int AS n FROM memberships WHERE status <> 'suspended' AND tenant_id = app_tenant()`, e.max_users],
  };
  const [sql, max] = q[kind];
  const { n } = (await one(db, sql))!;
  if (Number(n) + adding > max) throw limitReached(`Subscription limit reached for ${kind} (${max})`, { kind, max, current: Number(n) });
}

export const withCtx = <T>(ctx: Ctx, fn: (db: Db) => Promise<T>) => tx({ tenantId: ctx.tenantId, userId: ctx.userId }, fn);

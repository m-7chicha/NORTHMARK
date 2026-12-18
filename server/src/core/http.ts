import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z, type ZodType } from 'zod';
import { type Db, one, tx } from '../db/pool.js';
import { sha256 } from '../lib/crypto.js';
import { AppError } from '../lib/errors.js';
import { type Ctx, loadCtx, requirePerm } from './context.js';

export const SESSION_COOKIE = 'sgi_session';

export interface Session { id: string; userId: string; activeTenantId: string | null; csrf: string }

declare module 'fastify' {
  interface FastifyRequest { session?: Session }
}

/** Resolve the session from the opaque cookie token (stored hashed). */
export async function resolveSession(req: FastifyRequest): Promise<Session | null> {
  const token = req.cookies[SESSION_COOKIE];
  if (!token) return null;
  const s = await tx({}, (db) => one(db,
    `SELECT s.id, s.user_id, s.active_tenant_id, s.csrf_token FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.id = $1 AND s.expires_at > now() AND u.status = 'active'`, [sha256(token)]));
  return s ? { id: s.id, userId: s.user_id, activeTenantId: s.active_tenant_id, csrf: s.csrf_token } : null;
}

type Handler<B, Q> = (a: { ctx: Ctx; db: Db; body: B; query: Q; params: Record<string, string>; req: FastifyRequest; reply: FastifyReply }) => Promise<unknown>;

/**
 * Declare a tenant-scoped endpoint: authentication, trusted tenant context, module/permission check,
 * input validation and an RLS-bound transaction are applied before the handler runs.
 */
export function route<B = unknown, Q = unknown>(
  app: FastifyInstance, method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', url: string,
  opts: { perm: string | string[] | null; body?: ZodType<B>; query?: ZodType<Q> },
  handler: Handler<B, Q>,
) {
  app.route({
    method, url,
    handler: async (req, reply) => {
      const session = req.session;
      if (!session) throw new AppError(401, 'unauthenticated', 'Sign in required');
      if (!session.activeTenantId) throw new AppError(409, 'no_tenant', 'Select or create a company workspace first');
      return tx({ tenantId: session.activeTenantId, userId: session.userId }, async (db) => {
        const ctx = await loadCtx(db, session.userId, session.activeTenantId!, req.id);
        const perms = opts.perm === null ? [] : Array.isArray(opts.perm) ? opts.perm : [opts.perm];
        for (const p of perms) requirePerm(ctx, p);
        const body = opts.body ? parse(opts.body, req.body) : (req.body as B);
        const query = opts.query ? parse(opts.query, req.query) : (req.query as Q);
        return handler({ ctx, db, body, query, params: req.params as Record<string, string>, req, reply });
      });
    },
  });
}

export function parse<T>(schema: ZodType<T>, data: unknown): T {
  const r = schema.safeParse(data ?? {});
  if (!r.success) throw new AppError(400, 'validation_error', 'Invalid input', r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
  return r.data;
}

export const uuid = z.string().uuid();
export const idParam = (params: Record<string, string>, key = 'id') => parse(uuid, params[key]);
export const paging = z.object({ limit: z.coerce.number().int().min(1).max(200).default(50), offset: z.coerce.number().int().min(0).default(0) });

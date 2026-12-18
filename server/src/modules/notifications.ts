import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { many, one } from '../db/pool.js';
import { notFound } from '../lib/errors.js';
import { idParam, paging, route } from '../core/http.js';

export function notificationRoutes(app: FastifyInstance) {
  route(app, 'GET', '/api/notifications', { perm: 'notifications:read', query: paging.extend({ unread: z.coerce.boolean().optional(), type: z.string().max(40).optional() }) }, async ({ ctx, db, query }) => ({
    items: await many(db, `SELECT * FROM notifications WHERE recipient_user_id = $1 AND ($4::boolean IS NOT TRUE OR read_at IS NULL) AND ($5::text IS NULL OR type = $5)
      ORDER BY created_at DESC LIMIT $2 OFFSET $3`, [ctx.userId, query.limit, query.offset, query.unread ?? null, query.type ?? null]),
    unread: (await one(db, `SELECT count(*)::int n FROM notifications WHERE recipient_user_id = $1 AND read_at IS NULL`, [ctx.userId])).n,
  }));
  const mark = (col: 'read_at' | 'acknowledged_at' | 'resolved_at') => async ({ ctx, db, params }: any) => {
    const r = await one(db, `UPDATE notifications SET ${col} = coalesce(${col}, now()), read_at = coalesce(read_at, now()) WHERE id = $1 AND recipient_user_id = $2 RETURNING *`, [idParam(params), ctx.userId]);
    if (!r) throw notFound('Notification');
    return r;
  };
  route(app, 'POST', '/api/notifications/:id/read', { perm: 'notifications:read' }, mark('read_at'));
  route(app, 'POST', '/api/notifications/:id/acknowledge', { perm: 'notifications:read' }, mark('acknowledged_at'));
  route(app, 'POST', '/api/notifications/:id/resolve', { perm: 'notifications:read' }, mark('resolved_at'));
  route(app, 'POST', '/api/notifications/read-all', { perm: 'notifications:read' }, async ({ ctx, db }) => {
    const r = await db.query(`UPDATE notifications SET read_at = now() WHERE recipient_user_id = $1 AND read_at IS NULL`, [ctx.userId]);
    return { updated: r.rowCount };
  });
  route(app, 'GET', '/api/notifications/preferences', { perm: 'notifications:read' }, async ({ ctx, db }) =>
    (await one(db, `SELECT muted_types FROM notification_preferences WHERE user_id = $1`, [ctx.userId])) ?? { muted_types: [] });
  route(app, 'PUT', '/api/notifications/preferences', { perm: 'notifications:read', body: z.object({ mutedTypes: z.array(z.enum(['ai_alert', 'task', 'approval', 'integration', 'data_processing', 'strategy', 'system', 'accountability'])) }) }, async ({ ctx, db, body }) => {
    await db.query(`INSERT INTO notification_preferences (tenant_id, user_id, muted_types) VALUES ($1,$2,$3) ON CONFLICT (tenant_id, user_id) DO UPDATE SET muted_types = EXCLUDED.muted_types`, [ctx.tenantId, ctx.userId, body.mutedTypes]);
    return { muted_types: body.mutedTypes };
  });
}

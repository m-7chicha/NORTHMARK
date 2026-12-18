import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { many, one, tx } from '../db/pool.js';
import { AppError, notFound } from '../lib/errors.js';
import { logger } from '../lib/logger.js';
import { config } from '../config.js';
import { checkLimit } from '../core/context.js';
import { idParam, route } from '../core/http.js';
import { enqueue } from '../core/queue.js';
import { completeConnection, disconnect, getConnector, listConnectors, startConnection } from '../integrations/service.js';

export function integrationRoutes(app: FastifyInstance) {
  route(app, 'GET', '/api/integrations/directory', { perm: 'integrations:read' }, async ({ ctx }) => listConnectors()
    .filter((c) => c.editions === '*' || c.editions.includes(ctx.editionId))
    .map((c) => ({ id: c.id, name: c.name, category: c.category, authMethod: c.authMethod, scopes: c.scopes, dataTypes: c.dataTypes, capabilities: c.capabilities, rateLimit: c.rateLimit, syncStrategy: c.syncStrategy, mappingVersion: c.mappingVersion, unavailableReason: c.configured() })));

  route(app, 'GET', '/api/integrations/connections', { perm: 'integrations:read' }, async ({ db }) => many(db,
    `SELECT c.id, c.provider_id, c.status, c.external_account, c.scopes, c.data_types, c.can_read, c.can_write, c.sync_interval_minutes, c.last_sync_at, c.last_success_at, c.last_error, c.revoked_at, c.created_at, c.config->'resources' AS resources,
       (SELECT json_agg(r ORDER BY r.started_at DESC) FROM (SELECT id, kind, status, stats, error, started_at, finished_at FROM sync_runs s WHERE s.connection_id = c.id ORDER BY started_at DESC LIMIT 10) r) AS runs
       FROM integration_connections c ORDER BY c.created_at DESC`));

  route(app, 'POST', '/api/integrations/connections', { perm: 'integrations:manage', body: z.object({ providerId: z.string().max(40), account: z.string().min(2).max(200) }) }, async ({ ctx, db, body, reply }) => {
    await checkLimit(db, ctx, 'integrations');
    reply.code(201);
    return startConnection(db, ctx.tenantId, ctx.userId, body.providerId, body.account);
  });

  // OAuth redirect target. Tenant comes from the connection referenced by the signed state, never from the browser.
  app.get('/api/integrations/oauth/:provider/callback', async (req, reply) => {
    const q = req.query as Record<string, string>;
    const [connectionId, token] = String(q.state ?? '').split('.');
    if (!/^[0-9a-f-]{36}$/.test(connectionId ?? '') || !token) throw new AppError(400, 'invalid_state', 'Invalid authorization state');
    const conn = await tx({ worker: true }, (db) => one(db, `SELECT tenant_id, provider_id FROM integration_connections WHERE id = $1`, [connectionId]));
    if (!conn || conn.provider_id !== (req.params as any).provider) throw new AppError(400, 'invalid_state', 'Invalid authorization state');
    let result: { ok: boolean; error?: string };
    try { result = await tx({ tenantId: conn.tenant_id }, (db) => completeConnection(db, connectionId, token, q)); }
    catch (e) { result = { ok: false, error: (e as Error).message }; }
    return reply.redirect(`${config.appOrigin}/integrations?connection=${connectionId}&result=${result.ok ? 'connected' : 'error'}`);
  });

  route(app, 'POST', '/api/integrations/connections/:id/sync', { perm: 'integrations:manage' }, async ({ ctx, db, params, reply }) => {
    const c = await one(db, `SELECT * FROM integration_connections WHERE id = $1`, [idParam(params)]);
    if (!c) throw notFound('Connection');
    if (!['connected', 'error'].includes(c.status)) throw new AppError(409, 'conflict', `Connection is ${c.status}`);
    await enqueue(db, 'integrations.sync', { connectionId: c.id, kind: c.last_success_at ? 'incremental' : 'initial' }, { tenantId: ctx.tenantId, idempotencyKey: `sync:${c.id}:manual:${Math.floor(Date.now() / 60000)}` });
    reply.code(202); return { queued: true };
  });
  route(app, 'PATCH', '/api/integrations/connections/:id', { perm: 'integrations:manage', body: z.object({ syncIntervalMinutes: z.number().int().min(15).max(10080) }) }, async ({ db, params, body }) => {
    const c = await one(db, `UPDATE integration_connections SET sync_interval_minutes = $2 WHERE id = $1 RETURNING id, sync_interval_minutes`, [idParam(params), body.syncIntervalMinutes]);
    if (!c) throw notFound('Connection');
    return c;
  });
  route(app, 'POST', '/api/integrations/connections/:id/disconnect', { perm: 'integrations:manage' }, async ({ ctx, db, params }) => disconnect(db, ctx.tenantId, ctx.userId, idParam(params)));

  // Webhooks: raw body for signature verification, idempotent per provider event id.
  app.register(async (scope) => {
    scope.addContentTypeParser('application/json', { parseAs: 'buffer' }, (_req, body, done) => done(null, body));
    scope.post('/api/webhooks/:provider/:connectionId', { config: { rateLimit: { max: 1200, timeWindow: '1 minute' } } }, async (req, reply) => {
      const { provider, connectionId } = req.params as { provider: string; connectionId: string };
      const c = getConnector(provider);
      if (!c?.verifyWebhook || !/^[0-9a-f-]{36}$/.test(connectionId)) throw new AppError(404, 'not_found', 'Unknown webhook');
      const raw = req.body as Buffer;
      if (!Buffer.isBuffer(raw) || !c.verifyWebhook(raw, req.headers, `${config.publicApiUrl}/api/webhooks/${provider}/${connectionId}`)) { logger.warn('webhook.signature_invalid', { provider, connectionId }); throw new AppError(401, 'invalid_signature', 'Invalid signature'); }
      const conn = await tx({ worker: true }, (db) => one(db, `SELECT tenant_id, status, provider_id FROM integration_connections WHERE id = $1`, [connectionId]));
      if (!conn || conn.provider_id !== provider || conn.status === 'revoked') throw new AppError(404, 'not_found', 'Unknown webhook');
      let payload: unknown;
      try { payload = JSON.parse(raw.toString('utf8')); } catch { throw new AppError(400, 'bad_request', 'Invalid JSON'); }
      const evInfo = c.webhookEvent?.(req.headers, payload) ?? { id: String(req.headers['x-event-id'] ?? ''), topic: String(req.headers['x-event-topic'] ?? 'unknown') };
      const eventId = evInfo.id;
      if (!eventId) throw new AppError(400, 'bad_request', 'Missing event id');
      await tx({ tenantId: conn.tenant_id }, async (db) => {
        const ev = await one(db, `INSERT INTO webhook_events (tenant_id, connection_id, provider_event_id, topic, payload) VALUES (app_tenant(), $1, $2, $3, $4) ON CONFLICT (connection_id, provider_event_id) DO NOTHING RETURNING id`,
          [connectionId, eventId.slice(0, 200), evInfo.topic.slice(0, 100), JSON.stringify(payload)]);
        if (ev) await enqueue(db, 'integrations.webhook', { eventId: ev.id }, { tenantId: conn.tenant_id, idempotencyKey: `webhook:${ev.id}` });
      });
      reply.code(200); return { received: true };
    });
  });
}

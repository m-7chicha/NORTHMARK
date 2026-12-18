import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { many, one } from '../db/pool.js';
import { badRequest, forbidden, notFound } from '../lib/errors.js';
import { audit } from '../core/audit.js';
import { hasPerm } from '../core/context.js';
import { idParam, paging, route } from '../core/http.js';
import { enqueue } from '../core/queue.js';
import { AI_LEVELS, MODULES } from '../core/registry.js';
import { createAiJob, SPECIALISTS } from '../ai/orchestrator.js';
import { userPermsForLevel } from '../ai/permissions.js';
import { getProvider } from '../ai/provider.js';
import { config } from '../config.js';

export function aiRoutes(app: FastifyInstance) {
  route(app, 'GET', '/api/ai/config', { perm: 'ai:read' }, async ({ ctx, db }) => {
    const p = getProvider();
    return {
      provider: { id: p.id, model: p.model, available: p.available, reason: p.unavailableReason ?? null },
      research: { available: !!config.braveKey, reason: config.braveKey ? null : 'BRAVE_SEARCH_API_KEY not configured' },
      levels: AI_LEVELS, specialists: SPECIALISTS,
      modules: MODULES.filter((m) => m.aiLevels.length).map((m) => ({ id: m.id, name: m.name, aiLevels: m.aiLevels, sensitive: !!m.sensitive })),
      grants: await many(db, `SELECT g.specialist_id, g.module_id, g.levels, g.updated_at, u.full_name AS granted_by FROM ai_grants g LEFT JOIN users u ON u.id = g.granted_by ORDER BY 1, 2`),
      fullAccess: ctx.settings.ai?.fullAccess ?? null,
    };
  });

  // Grant/revoke AI levels per specialist and module. A user cannot grant beyond their own authority.
  route(app, 'PUT', '/api/ai/grants', { perm: 'ai:manage', body: z.object({ specialistId: z.string().max(40), moduleId: z.string().max(40), levels: z.array(z.enum(AI_LEVELS)).max(7) }) }, async ({ ctx, db, body }) => {
    const mod = MODULES.find((m) => m.id === body.moduleId);
    if (!mod) throw notFound('Module');
    if (body.specialistId !== '*' && !SPECIALISTS.some((s) => s.id === body.specialistId)) throw notFound('Specialist');
    for (const l of body.levels) {
      if (!mod.aiLevels.includes(l)) throw badRequest(`Level ${l} is not available on ${mod.name}`);
      const need = userPermsForLevel(mod.id, l);
      if (!need.some((p) => hasPerm(ctx, p))) throw forbidden(`You cannot grant ${l} on ${mod.name} because you do not hold ${need.join(' or ')}`);
    }
    const before = await one(db, `SELECT levels FROM ai_grants WHERE specialist_id = $1 AND module_id = $2`, [body.specialistId, body.moduleId]);
    if (body.levels.length) {
      await db.query(`INSERT INTO ai_grants (tenant_id, specialist_id, module_id, levels, granted_by) VALUES (app_tenant(), $1, $2, $3, $4)
        ON CONFLICT (tenant_id, specialist_id, module_id) DO UPDATE SET levels = EXCLUDED.levels, granted_by = EXCLUDED.granted_by, updated_at = now()`, [body.specialistId, body.moduleId, body.levels, ctx.userId]);
    } else await db.query(`DELETE FROM ai_grants WHERE specialist_id = $1 AND module_id = $2`, [body.specialistId, body.moduleId]);
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'ai.grant_changed', targetType: 'ai_grant', targetId: `${body.specialistId}:${body.moduleId}`, before: before?.levels ?? [], after: body.levels, permission: 'ai:manage', requestId: ctx.requestId });
    return { specialistId: body.specialistId, moduleId: body.moduleId, levels: body.levels };
  });

  // Full access: only owners, only with an explicit acknowledgement of the warning.
  route(app, 'PUT', '/api/ai/full-access', { perm: 'ai:manage', body: z.object({ enabled: z.boolean(), acknowledgeWarning: z.boolean().optional() }) }, async ({ ctx, db, body }) => {
    if (!ctx.permissions.includes('*')) throw forbidden('Only the owner can change AI full access');
    if (body.enabled && body.acknowledgeWarning !== true) throw badRequest('Full access lets AI act without asking: add, edit and delete within your authority. Explicit acknowledgement is required.');
    const settings = { ...ctx.settings, ai: { fullAccess: body.enabled ? { enabledBy: ctx.userId, acknowledgedAt: new Date().toISOString() } : null } };
    await db.query(`UPDATE tenants SET settings = $1`, [JSON.stringify(settings)]);
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: body.enabled ? 'ai.full_access_enabled' : 'ai.full_access_disabled', targetType: 'tenant', targetId: ctx.tenantId, after: settings.ai, permission: 'owner', requestId: ctx.requestId });
    return settings.ai;
  });

  route(app, 'POST', '/api/ai/jobs', { perm: 'ai:run', body: z.object({ taskType: z.string().max(40), input: z.record(z.string(), z.unknown()).optional(), purpose: z.string().max(300).optional() }) }, async ({ ctx, db, body, reply }) => {
    if (body.taskType === 'classify_file') throw badRequest('File classification runs inside Universal Intake');
    const job = await createAiJob(db, ctx, ctx.tenantId, { taskType: body.taskType, input: body.input, purpose: body.purpose, trigger: 'user' });
    await enqueue(db, 'ai.run', { aiJobId: job.id }, { tenantId: ctx.tenantId, idempotencyKey: `ai:${job.id}`, correlationId: ctx.requestId });
    reply.code(202);
    return { id: job.id, status: job.status, specialist: job.specialist_id, taskType: job.task_type, routing: job.purpose };
  });

  route(app, 'GET', '/api/ai/jobs', { perm: 'ai:read', query: paging }, async ({ ctx, db, query }) => many(db,
    `SELECT j.id, j.specialist_id, j.task_type, j.trigger, j.status, j.error, j.provider, j.model, j.usage, j.created_at, j.finished_at, u.full_name AS actor_name
       FROM ai_jobs j LEFT JOIN users u ON u.id = j.actor_user_id WHERE ($3 OR j.actor_user_id = $4 OR j.actor_user_id IS NULL) ORDER BY j.created_at DESC LIMIT $1 OFFSET $2`,
    [query.limit, query.offset, hasPerm(ctx, 'ai:manage'), ctx.userId]));

  route(app, 'GET', '/api/ai/jobs/:id', { perm: 'ai:read' }, async ({ ctx, db, params }) => {
    const j = await one(db, `SELECT * FROM ai_jobs WHERE id = $1`, [idParam(params)]);
    if (!j || (j.actor_user_id && j.actor_user_id !== ctx.userId && !hasPerm(ctx, 'ai:manage'))) throw notFound('AI job');
    const calls = await many(db, `SELECT tool_id, module_id, level, allowed, reason, created_at FROM ai_tool_calls WHERE ai_job_id = $1 ORDER BY id`, [j.id]);
    const findings = await many(db, `SELECT f.id, f.title, f.summary, f.evidence_class, f.confidence, f.limitations, f.severity, f.module_id,
        (SELECT json_agg(e.*) FROM evidence_refs e WHERE e.owner_type = 'finding' AND e.owner_id = f.id) AS evidence FROM ai_findings f WHERE f.ai_job_id = $1`, [j.id]);
    return { ...j, toolCalls: calls, findings };
  });

  // Complete AI activity log (tool calls incl. denials) for administrators.
  route(app, 'GET', '/api/ai/activity', { perm: 'ai:manage', query: paging.extend({ denied: z.coerce.boolean().optional() }) }, async ({ db, query }) => many(db,
    `SELECT c.id, c.ai_job_id, j.specialist_id, c.tool_id, c.module_id, c.level, c.allowed, c.reason, c.created_at FROM ai_tool_calls c JOIN ai_jobs j ON j.id = c.ai_job_id
      WHERE ($3::boolean IS NOT TRUE OR NOT c.allowed) ORDER BY c.id DESC LIMIT $1 OFFSET $2`, [query.limit, query.offset, query.denied ?? null]));

  // Company context/memory: inspectable, correctable, deletable. AI conclusions start unverified.
  route(app, 'GET', '/api/ai/facts', { perm: 'ai:read' }, async ({ db }) => many(db, `SELECT f.*, u.full_name AS verified_by_name FROM company_facts f LEFT JOIN users u ON u.id = f.verified_by ORDER BY f.created_at DESC LIMIT 500`));
  route(app, 'POST', '/api/ai/facts', { perm: 'profile:write', body: z.object({ key: z.string().min(1).max(120), value: z.string().min(1).max(2000) }) }, async ({ ctx, db, body, reply }) => {
    const f = await one(db, `INSERT INTO company_facts (tenant_id, key, value, source, verified, verified_by) VALUES (app_tenant(), $1, $2, 'user', true, $3) RETURNING *`, [body.key, body.value, ctx.userId]);
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'fact.created', targetType: 'company_fact', targetId: f.id, after: body, requestId: ctx.requestId });
    reply.code(201); return f;
  });
  route(app, 'PATCH', '/api/ai/facts/:id', { perm: 'profile:write', body: z.object({ value: z.string().min(1).max(2000).optional(), verified: z.boolean().optional() }) }, async ({ ctx, db, params, body }) => {
    const before = await one(db, `SELECT * FROM company_facts WHERE id = $1`, [idParam(params)]);
    if (!before) throw notFound('Fact');
    const f = await one(db, `UPDATE company_facts SET value = coalesce($2, value), verified = coalesce($3, verified), verified_by = CASE WHEN $3 THEN $4 ELSE verified_by END WHERE id = $1 RETURNING *`, [before.id, body.value ?? null, body.verified ?? null, ctx.userId]);
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'fact.updated', targetType: 'company_fact', targetId: f.id, before, after: f, requestId: ctx.requestId });
    return f;
  });
  route(app, 'DELETE', '/api/ai/facts/:id', { perm: 'profile:write' }, async ({ ctx, db, params }) => {
    const r = await db.query(`DELETE FROM company_facts WHERE id = $1`, [idParam(params)]);
    if (!r.rowCount) throw notFound('Fact');
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'fact.deleted', targetType: 'company_fact', targetId: params.id, requestId: ctx.requestId });
    return { deleted: true };
  });
}

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { many, one, tx } from '../db/pool.js';
import { sha256 } from '../lib/crypto.js';
import { AppError, badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { config } from '../config.js';
import { audit } from '../core/audit.js';
import { checkLimit, hasPerm, loadCtx, requirePerm, type Ctx } from '../core/context.js';
import { idParam, paging, route } from '../core/http.js';
import { enqueue } from '../core/queue.js';
import { applyClassification, setStatus } from '../intake/pipeline.js';
import { ENTITIES, entityDomain, mapHeaders, SCHEMAS, type Entity } from '../intake/mapping.js';
import { DOMAINS } from '../intake/classify.js';
import { storage } from '../intake/storage.js';

/** Sensitive files are visible to their uploader and to reviewers only. */
const canSeeSensitive = (ctx: Ctx) => hasPerm(ctx, 'intake:review');
// Static SQL fragments only; the user id comes from the transaction-bound app.user_id setting.
const visibility = (ctx: Ctx) => (canSeeSensitive(ctx) ? 'true' : '(NOT f.sensitive OR f.uploaded_by = app_user())');

export function intakeRoutes(app: FastifyInstance) {
  // Universal drop zone: no category is asked for; format and meaning are detected server-side.
  app.post('/api/intake/files', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (req, reply) => {
    const s = req.session;
    if (!s?.activeTenantId) throw new AppError(401, 'unauthenticated', 'Sign in required');
    const ctx = await tx({ tenantId: s.activeTenantId, userId: s.userId }, async (db) => {
      const c = await loadCtx(db, s.userId, s.activeTenantId!, req.id);
      requirePerm(c, 'intake:write');
      return c;
    });
    const files: { name: string; mime: string; data: Buffer }[] = [];
    const fields: Record<string, string> = {};
    for await (const part of req.parts()) {
      if (part.type === 'file') {
        const data = await part.toBuffer(); // throws FST_REQ_FILE_TOO_LARGE above the limit
        if (!data.length) throw badRequest(`${part.filename} is empty`);
        files.push({ name: (part.filename || 'upload').replace(/[\\/\0]/g, '_').slice(0, 250), mime: part.mimetype, data });
      } else fields[part.fieldname] = String(part.value).slice(0, 200);
    }
    if (!files.length) throw badRequest('No file received');
    const aiUse = fields.aiUseAllowed !== 'false';
    const updateRecords = fields.updateRecordsAllowed !== 'false';
    const branchId = fields.branchId && /^[0-9a-f-]{36}$/.test(fields.branchId) ? fields.branchId : null;
    const created = await tx({ tenantId: ctx.tenantId, userId: ctx.userId }, async (db) => {
      await checkLimit(db, ctx, 'storage', files.reduce((n, f) => n + f.data.length, 0));
      const out = [];
      for (const f of files) {
        const hash = sha256(f.data);
        const key = storage.key(ctx.tenantId, hash);
        await storage.put(key, f.data); // original preserved before any processing
        const row = await one(db, `INSERT INTO uploaded_files (tenant_id, branch_id, uploaded_by, original_name, size_bytes, declared_mime, sha256, storage_key, ai_use_allowed, update_records_allowed)
          VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id, original_name, size_bytes, status, created_at`,
          [branchId, ctx.userId, f.name, f.data.length, f.mime, hash, key, aiUse, updateRecords]);
        await setStatus(db, row.id, 'received', 'Upload received', { actorUserId: ctx.userId });
        await enqueue(db, 'intake.process', { fileId: row.id, actorUserId: ctx.userId }, { tenantId: ctx.tenantId, idempotencyKey: `intake:${row.id}:1`, correlationId: req.id });
        await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'intake.uploaded', targetType: 'file', targetId: row.id, after: { name: f.name, size: f.data.length, sha256: hash }, requestId: req.id });
        out.push(row);
      }
      return out;
    });
    reply.code(202);
    return { files: created };
  });

  route(app, 'GET', '/api/intake/files', { perm: 'intake:read', query: paging.extend({ status: z.string().max(30).optional(), domain: z.string().max(30).optional(), q: z.string().max(100).optional() }) }, async ({ ctx, db, query }) => ({
    items: await many(db, `SELECT f.id, f.original_name, f.size_bytes, f.detected_format, f.status, f.status_reason, f.domain, f.doc_type, f.target_entity, f.confidence, f.sensitive,
        f.review_reasons, f.duplicate_of, f.parent_file_id, f.created_at, f.updated_at, u.full_name AS uploaded_by_name,
        (SELECT count(*)::int FROM extracted_records r WHERE r.file_id = f.id) AS record_count
      FROM uploaded_files f LEFT JOIN users u ON u.id = f.uploaded_by
      WHERE f.deleted_at IS NULL AND ${visibility(ctx)} AND ($3::text IS NULL OR f.status = $3) AND ($4::text IS NULL OR f.domain = $4) AND ($5::text IS NULL OR f.original_name ILIKE '%' || $5 || '%')
      ORDER BY f.created_at DESC LIMIT $1 OFFSET $2`, [query.limit, query.offset, query.status ?? null, query.domain ?? null, query.q ?? null]),
    counts: await many(db, `SELECT status, count(*)::int n FROM uploaded_files f WHERE f.deleted_at IS NULL AND ${visibility(ctx)} GROUP BY 1`),
  }));

  const loadFile = async (db: any, ctx: Ctx, id: string) => {
    const f = await one(db, `SELECT f.* FROM uploaded_files f WHERE f.id = $1 AND f.deleted_at IS NULL AND ${visibility(ctx)}`, [id]);
    if (!f) throw notFound('File');
    return f;
  };

  route(app, 'GET', '/api/intake/files/:id', { perm: 'intake:read' }, async ({ ctx, db, params }) => {
    const f = await loadFile(db, ctx, idParam(params));
    const ex = await one(db, `SELECT parser, parser_version, left(text, 20000) AS text, length(text) AS text_length, (SELECT jsonb_agg(jsonb_build_object('name', t->'name', 'headers', t->'headers', 'rowCount', jsonb_array_length(t->'rows'), 'sample', (SELECT jsonb_agg(x) FROM (SELECT x FROM jsonb_array_elements(t->'rows') x LIMIT 10) s))) FROM jsonb_array_elements(tables) t) AS tables, metadata, entities, warnings FROM file_extractions WHERE file_id = $1`, [f.id]);
    const events = await many(db, `SELECT e.from_status, e.to_status, e.message, e.actor_type, u.full_name AS actor_name, e.data, e.created_at FROM file_events e LEFT JOIN users u ON u.id = e.actor_user_id WHERE e.file_id = $1 ORDER BY e.id`, [f.id]);
    const recordStats = await many(db, `SELECT status, count(*)::int n FROM extracted_records WHERE file_id = $1 GROUP BY 1`, [f.id]);
    const children = await many(db, `SELECT id, original_name, status FROM uploaded_files WHERE parent_file_id = $1`, [f.id]);
    const datasets = await many(db, `SELECT id, name, status, imported_count, duplicate_count, imported_at FROM datasets WHERE source_file_id = $1`, [f.id]);
    const { storage_key: _k, ...safe } = f;
    return { ...safe, extraction: ex, events, recordStats, children, datasets, entitySchemas: Object.fromEntries(ENTITIES.map((e) => [e, SCHEMAS[e].fields.map((x) => ({ key: x.key, type: x.type, required: !!x.required }))])), domains: DOMAINS };
  });

  route(app, 'GET', '/api/intake/files/:id/records', { perm: 'intake:read', query: paging.extend({ status: z.string().max(20).optional() }) }, async ({ ctx, db, params, query }) => {
    const f = await loadFile(db, ctx, idParam(params));
    return many(db, `SELECT id, row_index, raw, normalized, confidence, issues, status, canonical_id FROM extracted_records WHERE file_id = $1 AND ($4::text IS NULL OR status = $4) ORDER BY row_index LIMIT $2 OFFSET $3`, [f.id, query.limit, query.offset, query.status ?? null]);
  });

  route(app, 'GET', '/api/intake/files/:id/original', { perm: 'intake:read' }, async ({ ctx, db, params, reply }) => {
    const f = await loadFile(db, ctx, idParam(params));
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'intake.original_downloaded', targetType: 'file', targetId: f.id, requestId: ctx.requestId });
    reply.header('content-type', 'application/octet-stream');
    reply.header('content-disposition', `attachment; filename="${encodeURIComponent(f.original_name)}"`);
    reply.header('content-security-policy', "default-src 'none'; sandbox");
    return storage.get(f.storage_key);
  });

  // User corrections: category, entity, mapping and AI/record-use flags. Re-validates from stored extraction.
  route(app, 'PATCH', '/api/intake/files/:id', { perm: 'intake:write', body: z.object({
    domain: z.enum(DOMAINS).optional(), targetEntity: z.enum([...ENTITIES, 'none'] as unknown as [string, ...string[]]).optional(),
    mapping: z.record(z.string(), z.string()).optional(), tableIndex: z.number().int().min(0).optional(),
    aiUseAllowed: z.boolean().optional(), updateRecordsAllowed: z.boolean().optional(), sensitive: z.boolean().optional(),
  }) }, async ({ ctx, db, params, body }) => {
    const f = await loadFile(db, ctx, idParam(params));
    if (['imported', 'received', 'security_check', 'format_detection', 'extracting', 'classifying'].includes(f.status) && (body.targetEntity || body.mapping || body.domain)) throw conflict(`File is ${f.status}; it cannot be re-mapped now`);
    if (body.sensitive === false && f.sensitive && !hasPerm(ctx, 'intake:review')) throw forbidden('Only reviewers can clear the sensitive flag');
    await db.query(`UPDATE uploaded_files SET ai_use_allowed = coalesce($2, ai_use_allowed), update_records_allowed = coalesce($3, update_records_allowed), sensitive = coalesce($4, sensitive) WHERE id = $1`,
      [f.id, body.aiUseAllowed ?? null, body.updateRecordsAllowed ?? null, body.sensitive ?? null]);
    if (body.aiUseAllowed !== undefined) await db.query(`UPDATE datasets SET ai_use_allowed = $2 WHERE source_file_id = $1`, [f.id, body.aiUseAllowed]);
    if (body.domain || body.targetEntity || body.mapping) {
      const ex = await one(db, `SELECT text, tables FROM file_extractions WHERE file_id = $1`, [f.id]);
      if (!ex) throw conflict('No extraction available to re-map');
      const entity: Entity | null = body.targetEntity && body.targetEntity !== 'none' ? (body.targetEntity as Entity) : body.targetEntity === 'none' ? null : f.target_entity;
      const tableIndex = body.tableIndex ?? f.mapping?.tableIndex ?? 0;
      let mapping: Record<string, string> | null = null; let missing: string[] = [];
      if (entity) {
        const table = ex.tables[tableIndex];
        if (!table) throw badRequest('Selected table does not exist');
        const fields = new Set(SCHEMAS[entity].fields.map((x) => x.key));
        mapping = body.mapping ?? mapHeaders(entity, table.headers).mapping;
        for (const [h, k] of Object.entries(mapping)) if (!table.headers.includes(h) || !fields.has(k)) throw badRequest(`Invalid mapping ${h} → ${k}`);
        missing = SCHEMAS[entity].fields.filter((x) => x.required && !Object.values(mapping!).includes(x.key)).map((x) => x.key);
        if (missing.length) throw badRequest(`Required fields not mapped: ${missing.join(', ')}`);
      }
      const t = await one(db, `SELECT currency, locale FROM tenants`);
      const fresh = await one(db, `SELECT * FROM uploaded_files WHERE id = $1`, [f.id]);
      await applyClassification(db, fresh, { text: ex.text ?? '', tables: ex.tables, metadata: {}, warnings: [] }, {
        domain: (body.domain ?? (entity ? entityDomain(entity) : f.domain ?? 'general')) as any, docType: entity ? `${entity}_records` : f.doc_type ?? 'document',
        targetEntity: entity, tableIndex: entity ? tableIndex : null, mapping, confidence: 1, sensitive: body.sensitive ?? f.sensitive, classifier: 'user_correction',
        rationale: ['Corrected by user'], missingRequired: missing,
      }, t, f.sensitive && body.sensitive !== false ? [] : []);
      await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'intake.corrected', targetType: 'file', targetId: f.id, before: { domain: f.domain, entity: f.target_entity, mapping: f.mapping }, after: body, requestId: ctx.requestId });
    } else {
      await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'intake.flags_updated', targetType: 'file', targetId: f.id, after: body, requestId: ctx.requestId });
    }
    return one(db, `SELECT id, status, domain, target_entity, mapping, review_reasons, ai_use_allowed, update_records_allowed, sensitive FROM uploaded_files WHERE id = $1`, [f.id]);
  });

  // Record-level review: accept/reject a row or correct its normalised values.
  route(app, 'PATCH', '/api/intake/records/:id', { perm: 'intake:review', body: z.object({ status: z.enum(['accepted', 'rejected']).optional(), normalized: z.record(z.string(), z.unknown()).optional() }) }, async ({ ctx, db, params, body }) => {
    const r = await one(db, `SELECT r.*, f.status AS file_status FROM extracted_records r JOIN uploaded_files f ON f.id = r.file_id WHERE r.id = $1`, [idParam(params)]);
    if (!r) throw notFound('Record');
    if (r.status === 'imported' || r.file_status === 'imported') throw conflict('Record already imported');
    let normalized = r.normalized; let dedupe = r.dedupe_key; let status = body.status ?? r.status;
    if (body.normalized) {
      const { normalizeRow } = await import('../intake/mapping.js');
      const fields = SCHEMAS[r.target_entity as Entity].fields.map((x) => x.key);
      const merged = { ...r.normalized, ...Object.fromEntries(Object.entries(body.normalized).filter(([k]) => fields.includes(k) || k === 'currency')) };
      const t = await one(db, `SELECT currency FROM tenants`);
      const n = normalizeRow(r.target_entity, merged, Object.fromEntries(Object.keys(merged).map((k) => [k, k])), { currency: t.currency, dateOrder: 'dmy', dateAmbiguous: false });
      if (n.issues.some((i) => i.severity === 'error')) throw badRequest('Corrected values are still invalid', n.issues);
      normalized = n.normalized; dedupe = n.dedupeKey; status = body.status ?? 'accepted';
    }
    if (status === 'accepted' && !dedupe) throw badRequest('Invalid rows must be corrected before they can be accepted');
    const u = await one(db, `UPDATE extracted_records SET status = $2, normalized = $3, dedupe_key = $4 WHERE id = $1 RETURNING id, status, normalized, issues`, [r.id, status, JSON.stringify(normalized), dedupe]);
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'intake.record_reviewed', targetType: 'extracted_record', targetId: r.id, before: { status: r.status, normalized: r.normalized }, after: { status, normalized }, requestId: ctx.requestId });
    return u;
  });

  // Import: ready files need intake:write; files that required review need intake:review (checked again in the job).
  route(app, 'POST', '/api/intake/files/:id/import', { perm: 'intake:write', body: z.object({ confirm: z.boolean().optional() }).optional() }, async ({ ctx, db, params, reply }) => {
    const f = await loadFile(db, ctx, idParam(params));
    if (!['ready_to_import', 'needs_review'].includes(f.status)) throw conflict(`File is ${f.status}`);
    if (f.status === 'needs_review') requirePerm(ctx, 'intake:review');
    if (f.target_entity && !f.update_records_allowed) throw conflict('Updating business records from this file is disabled');
    const jobId = await enqueue(db, 'intake.import', { fileId: f.id, actorUserId: ctx.userId }, { tenantId: ctx.tenantId, idempotencyKey: `import:${f.id}:${f.attempts}`, correlationId: ctx.requestId });
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: f.status === 'needs_review' ? 'intake.review_approved' : 'intake.import_requested', targetType: 'file', targetId: f.id, permission: f.status === 'needs_review' ? 'intake:review' : 'intake:write', requestId: ctx.requestId });
    reply.code(202); return { queued: !!jobId };
  });

  route(app, 'POST', '/api/intake/files/:id/reject', { perm: 'intake:review', body: z.object({ reason: z.string().min(3).max(500) }) }, async ({ ctx, db, params, body }) => {
    const f = await loadFile(db, ctx, idParam(params));
    if (f.status === 'imported') throw conflict('Imported files must be rolled back from Import History');
    await setStatus(db, f.id, 'rejected', body.reason, { actorUserId: ctx.userId, reason: body.reason });
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'intake.rejected', targetType: 'file', targetId: f.id, after: { reason: body.reason }, requestId: ctx.requestId });
    return { status: 'rejected' };
  });

  route(app, 'POST', '/api/intake/files/:id/retry', { perm: 'intake:write' }, async ({ ctx, db, params, reply }) => {
    const f = await loadFile(db, ctx, idParam(params));
    if (!['failed', 'needs_review', 'rejected'].includes(f.status)) throw conflict(`File is ${f.status}`);
    if (f.status === 'rejected' && !hasPerm(ctx, 'intake:review')) throw forbidden('Only reviewers can reprocess rejected files');
    await setStatus(db, f.id, 'received', 'Reprocessing requested', { actorUserId: ctx.userId });
    await enqueue(db, 'intake.process', { fileId: f.id, actorUserId: ctx.userId }, { tenantId: ctx.tenantId, idempotencyKey: `intake:${f.id}:${f.attempts + 1}:${Date.now()}`, correlationId: ctx.requestId });
    reply.code(202); return { queued: true };
  });

  route(app, 'DELETE', '/api/intake/files/:id', { perm: 'data:delete' }, async ({ ctx, db, params }) => {
    const f = await loadFile(db, ctx, idParam(params));
    if (f.status === 'imported' && f.target_entity) throw conflict('Roll back the imported dataset first');
    await db.query(`UPDATE uploaded_files SET deleted_at = now() WHERE id = $1`, [f.id]);
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'intake.deleted', targetType: 'file', targetId: f.id, requestId: ctx.requestId });
    return { deleted: true, note: `Original is purged after the retention period (${ctx.settings.retention.deletedFileRetentionDays} days)` };
  });

  // Integrity reference for the UI and API clients.
  app.get('/api/intake/limits', async () => ({ maxUploadBytes: config.maxUploadBytes, ocr: !!config.tesseractBin, malwareScanner: config.clamav ? 'clamav+heuristics' : 'heuristics-only' }));
}

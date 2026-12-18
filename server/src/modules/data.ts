import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { many, one } from '../db/pool.js';
import { conflict, notFound } from '../lib/errors.js';
import { audit } from '../core/audit.js';
import { hasPerm } from '../core/context.js';
import { idParam, paging, route } from '../core/http.js';
import * as M from '../intelligence/metrics.js';

const ENTITY_SQL: Record<string, { perm: string; sql: string; search: string }> = {
  transactions: { perm: 'data:read', search: `coalesce(t.external_ref,'') || ' ' || coalesce(c.name,'')`, sql: `SELECT t.id, t.external_ref, t.occurred_at, t.total_amount, t.currency, t.channel, c.name AS customer, b.name AS branch, t.source_file_id, t.source_dataset_id, t.source_connection_id,
      (SELECT count(*)::int FROM transaction_lines l WHERE l.transaction_id = t.id) AS lines FROM transactions t LEFT JOIN customers c ON c.id = t.customer_id LEFT JOIN branches b ON b.id = t.branch_id WHERE t.deleted_at IS NULL` },
  customers: { perm: 'data:read', search: `t.name || ' ' || coalesce(t.email,'')`, sql: `SELECT t.id, t.name, t.email, t.phone, t.city, t.country, t.created_at, t.source_file_id, t.source_connection_id FROM customers t WHERE t.deleted_at IS NULL` },
  products: { perm: 'data:read', search: `t.name || ' ' || coalesce(t.sku,'')`, sql: `SELECT t.id, t.name, t.sku, t.category, t.kind, t.unit_price, t.unit_cost, t.currency, t.source_file_id, t.source_connection_id FROM products t WHERE t.deleted_at IS NULL` },
  expenses: { perm: 'finance:read', search: `coalesce(t.category,'') || ' ' || coalesce(t.description,'')`, sql: `SELECT t.id, t.occurred_at, t.category, t.description, t.amount, t.currency, s.name AS supplier, t.source_file_id FROM expenses t LEFT JOIN suppliers s ON s.id = t.supplier_id WHERE t.deleted_at IS NULL` },
  suppliers: { perm: 'data:read', search: `t.name`, sql: `SELECT t.id, t.name, t.email, t.phone, t.country, t.source_file_id FROM suppliers t WHERE t.deleted_at IS NULL` },
  inventory: { perm: 'data:read', search: `p.name`, sql: `SELECT t.id, p.name AS product, p.sku, t.quantity, t.as_of, b.name AS branch, t.source_file_id FROM inventory_items t LEFT JOIN products p ON p.id = t.product_id LEFT JOIN branches b ON b.id = t.branch_id WHERE true` },
  documents: { perm: 'data:read', search: `t.title`, sql: `SELECT t.id, t.title, t.domain, t.doc_type, t.sensitive, t.entities, t.file_id, t.created_at FROM documents t WHERE true` },
};
const ORDER: Record<string, string> = { transactions: 't.occurred_at DESC', expenses: 't.occurred_at DESC', inventory: 't.as_of DESC', documents: 't.created_at DESC' };

export function dataRoutes(app: FastifyInstance) {
  route(app, 'GET', '/api/data/:entity', { perm: 'data:read', query: paging.extend({ q: z.string().max(100).optional() }) }, async ({ ctx, db, params, query }) => {
    const e = ENTITY_SQL[params.entity];
    if (!e) throw notFound('Dataset type');
    if (!hasPerm(ctx, e.perm)) throw notFound('Dataset type');
    // Sensitive documents follow the same rule as sensitive files.
    const extra = params.entity === 'documents' && !hasPerm(ctx, 'intake:review') ? ' AND NOT t.sensitive' : '';
    const items = await many(db, `${e.sql}${extra} AND ($3::text IS NULL OR ${e.search} ILIKE '%' || $3 || '%') ORDER BY ${ORDER[params.entity] ?? 't.name'} LIMIT $1 OFFSET $2`, [query.limit, query.offset, query.q ?? null]);
    const total = (await one(db, `SELECT count(*)::int n FROM (${e.sql}${extra}) x`)).n;
    return { items, total };
  });

  route(app, 'GET', '/api/data/transactions/:id', { perm: 'data:read' }, async ({ db, params }) => {
    const t = await one(db, `SELECT t.*, c.name AS customer FROM transactions t LEFT JOIN customers c ON c.id = t.customer_id WHERE t.id = $1`, [idParam(params)]);
    if (!t) throw notFound('Transaction');
    const lines = await many(db, `SELECT l.*, p.name AS product FROM transaction_lines l LEFT JOIN products p ON p.id = l.product_id WHERE l.transaction_id = $1`, [t.id]);
    const source = t.source_file_id ? await one(db, `SELECT id, original_name, created_at FROM uploaded_files WHERE id = $1`, [t.source_file_id]) : null;
    return { ...t, lines, source };
  });

  // Import history (datasets) with lineage.
  route(app, 'GET', '/api/data/imports/history', { perm: 'data:read', query: paging }, async ({ db, query }) => many(db,
    `SELECT d.*, f.original_name AS file_name, c.provider_id, u.full_name AS owner_name FROM datasets d LEFT JOIN uploaded_files f ON f.id = d.source_file_id
       LEFT JOIN integration_connections c ON c.id = d.source_connection_id LEFT JOIN users u ON u.id = d.owner_user_id ORDER BY d.created_at DESC LIMIT $1 OFFSET $2`, [query.limit, query.offset]));

  route(app, 'PATCH', '/api/data/imports/:id', { perm: 'data:write', body: z.object({ aiUseAllowed: z.boolean() }) }, async ({ ctx, db, params, body }) => {
    const d = await one(db, `UPDATE datasets SET ai_use_allowed = $2 WHERE id = $1 RETURNING id, ai_use_allowed`, [idParam(params), body.aiUseAllowed]);
    if (!d) throw notFound('Dataset');
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'dataset.ai_use_changed', targetType: 'dataset', targetId: d.id, after: body, requestId: ctx.requestId });
    return d;
  });

  // Retention/deletion: roll back the records a dataset created (soft delete, auditable).
  route(app, 'POST', '/api/data/imports/:id/rollback', { perm: 'data:delete', body: z.object({ reason: z.string().min(3).max(500) }) }, async ({ ctx, db, params, body }) => {
    const d = await one(db, `SELECT * FROM datasets WHERE id = $1 FOR UPDATE`, [idParam(params)]);
    if (!d) throw notFound('Dataset');
    if (d.status === 'rolled_back') throw conflict('Already rolled back');
    const counts: Record<string, number> = {};
    for (const t of ['transactions', 'expenses', 'customers', 'products', 'suppliers']) {
      const r = await db.query(`UPDATE ${t} SET deleted_at = now() WHERE source_dataset_id = $1 AND deleted_at IS NULL`, [d.id]);
      counts[t] = r.rowCount ?? 0;
    }
    counts.inventory_items = (await db.query(`DELETE FROM inventory_items WHERE source_dataset_id = $1`, [d.id])).rowCount ?? 0;
    // Free dedupe keys so a corrected re-import is possible.
    for (const t of ['transactions', 'expenses', 'customers', 'products', 'suppliers']) await db.query(`UPDATE ${t} SET dedupe_key = dedupe_key || ':rolled_back:' || id WHERE source_dataset_id = $1 AND deleted_at IS NOT NULL AND dedupe_key NOT LIKE '%:rolled_back:%'`, [d.id]);
    await db.query(`UPDATE datasets SET status = 'rolled_back' WHERE id = $1`, [d.id]);
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'dataset.rolled_back', targetType: 'dataset', targetId: d.id, after: { reason: body.reason, counts }, permission: 'data:delete', requestId: ctx.requestId });
    return { rolledBack: true, counts };
  });

  route(app, 'GET', '/api/data/quality/summary', { perm: 'data:read' }, async ({ db }) => M.dataQuality(db));
}

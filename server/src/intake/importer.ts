import { type Db, many, one } from '../db/pool.js';
import { audit } from '../core/audit.js';
import { hasPerm, loadCtx } from '../core/context.js';
import { notify } from '../core/notify.js';
import { enqueue, PermanentError } from '../core/queue.js';
import { dedupeKey, MAPPING_VERSION, type Entity } from './mapping.js';

const n = (s: unknown) => String(s ?? '').toLowerCase().trim();

/** Find-or-create helpers keep provenance (source file/dataset) on records they create. */
async function upsertRef(db: Db, table: 'customers' | 'products' | 'suppliers', data: Record<string, unknown>, src: { fileId: string | null; datasetId: string | null; connectionId?: string | null }) {
  const entity = table === 'customers' ? 'customer' : table === 'products' ? 'product' : 'supplier';
  const key = dedupeKey(entity as Entity, data);
  const found = await one(db, `SELECT id FROM ${table} WHERE dedupe_key = $1`, [key]);
  if (found) return { id: found.id as string, created: false };
  const cols = Object.keys(data).filter((k) => data[k] !== undefined && data[k] !== null);
  const conn = table !== 'suppliers' ? ', source_connection_id' : '';
  const r = await one(db,
    `INSERT INTO ${table} (tenant_id, ${cols.join(', ')}, source_file_id, source_dataset_id${conn}, dedupe_key)
     VALUES (app_tenant(), ${cols.map((_, i) => `$${i + 1}`).join(', ')}, $${cols.length + 1}, $${cols.length + 2}${conn ? `, $${cols.length + 4}` : ''}, $${cols.length + 3})
     ON CONFLICT (tenant_id, dedupe_key) DO UPDATE SET dedupe_key = EXCLUDED.dedupe_key RETURNING id, (xmax = 0) AS created`,
    [...cols.map((c) => data[c]), src.fileId, src.datasetId, key, ...(conn ? [src.connectionId ?? null] : [])]);
  return { id: r.id as string, created: r.created as boolean };
}

async function branchId(db: Db, name: unknown, cache: Map<string, string | null>) {
  if (!name) return null;
  const k = n(name);
  if (!cache.has(k)) cache.set(k, (await one(db, `SELECT id FROM branches WHERE lower(name) = $1 OR lower(code) = $1`, [k]))?.id ?? null);
  return cache.get(k)!;
}

export interface CanonicalWriteResult { imported: number; duplicates: number; created: Record<string, number>; dateFrom: string | null; dateTo: string | null; unmatchedBranches: string[] }

/**
 * Write normalised rows into canonical tables. Shared by file intake and integration sync so
 * domain modules only ever see canonical schemas. Idempotent through per-tenant dedupe keys.
 */
export async function writeCanonical(db: Db, entity: Entity, rows: { id?: string; normalized: Record<string, any>; dedupe_key: string }[], src: { fileId: string | null; datasetId: string | null; connectionId?: string | null }): Promise<CanonicalWriteResult & { canonicalIds: Map<string, string> }> {
  const res = { imported: 0, duplicates: 0, created: {} as Record<string, number>, dateFrom: null as string | null, dateTo: null as string | null, unmatchedBranches: [] as string[], canonicalIds: new Map<string, string>() };
  const bump = (k: string) => { res.created[k] = (res.created[k] ?? 0) + 1; };
  const branches = new Map<string, string | null>();
  const trackDate = (d: string | null) => { if (!d) return; const day = d.slice(0, 10); if (!res.dateFrom || day < res.dateFrom) res.dateFrom = day; if (!res.dateTo || day > res.dateTo) res.dateTo = day; };
  const setId = (r: { id?: string; dedupe_key: string }, id: string) => res.canonicalIds.set(r.id ?? r.dedupe_key, id);

  if (entity === 'transaction') {
    const groups = new Map<string, typeof rows>();
    for (const r of rows) groups.set(r.dedupe_key, [...(groups.get(r.dedupe_key) ?? []), r]);
    for (const [key, lines] of groups) {
      const h = lines[0].normalized;
      let customerId: string | null = null;
      if (h.customer_email || h.customer_name) {
        const c = await upsertRef(db, 'customers', { name: h.customer_name ?? h.customer_email, email: h.customer_email ?? null }, src);
        customerId = c.id; if (c.created) bump('customers');
      }
      const bid = await branchId(db, h.branch, branches);
      if (h.branch && !bid && !res.unmatchedBranches.includes(h.branch)) res.unmatchedBranches.push(h.branch);
      const total = Math.round(lines.reduce((s, l) => s + Number(l.normalized.amount ?? 0), 0) * 100) / 100;
      const tx = await one(db,
        `INSERT INTO transactions (tenant_id, branch_id, external_ref, occurred_at, customer_id, channel, total_amount, currency, original, source_dataset_id, source_file_id, source_connection_id, dedupe_key)
         VALUES (app_tenant(), $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) ON CONFLICT (tenant_id, dedupe_key) DO NOTHING RETURNING id`,
        [bid, h.external_ref, h.occurred_at, customerId, h.channel, total, h.currency, JSON.stringify({ branch: h.branch ?? null, lines: lines.length }), src.datasetId, src.fileId, src.connectionId ?? null, key]);
      if (!tx) { res.duplicates += lines.length; continue; }
      trackDate(h.occurred_at);
      for (const l of lines) {
        const v = l.normalized;
        let productId: string | null = null;
        if (v.sku || v.product_name) {
          const p = await upsertRef(db, 'products', { name: v.product_name ?? v.sku, sku: v.sku ?? null, unit_price: v.unit_price ?? null, unit_cost: v.unit_cost ?? null, currency: v.currency }, src);
          productId = p.id; if (p.created) bump('products');
        }
        await db.query(`INSERT INTO transaction_lines (tenant_id, transaction_id, product_id, description, quantity, unit_price, unit_cost, line_total) VALUES (app_tenant(), $1, $2, $3, $4, $5, $6, $7)`,
          [tx.id, productId, v.product_name ?? null, v.quantity ?? 1, v.unit_price ?? null, v.unit_cost ?? null, v.amount ?? 0]);
        setId(l, tx.id);
        res.imported++;
      }
      bump('transactions');
    }
    return res;
  }

  for (const r of rows) {
    const v = r.normalized;
    let id: string | null = null;
    if (entity === 'customer' || entity === 'product' || entity === 'supplier') {
      const table = `${entity}s` as 'customers' | 'products' | 'suppliers';
      const data = entity === 'customer' ? { name: v.name, email: v.email, phone: v.phone, city: v.city, country: v.country, external_ref: v.external_ref }
        : entity === 'product' ? { name: v.name, sku: v.sku, category: v.category, unit_price: v.unit_price, unit_cost: v.unit_cost, currency: v.currency }
          : { name: v.name, email: v.email, phone: v.phone, country: v.country };
      const u = await upsertRef(db, table, data, src);
      if (!u.created) { res.duplicates++; continue; }
      id = u.id; bump(table);
    } else if (entity === 'expense') {
      let supplierId: string | null = null;
      if (v.supplier_name) { const s = await upsertRef(db, 'suppliers', { name: v.supplier_name }, src); supplierId = s.id; if (s.created) bump('suppliers'); }
      const bid = await branchId(db, v.branch, branches);
      // Integration rows flagged _upsert (e.g. restated ad spend) update in place; file imports never overwrite.
      const e = await one(db, `INSERT INTO expenses (tenant_id, branch_id, occurred_at, category, description, amount, currency, supplier_id, original, source_dataset_id, source_file_id, dedupe_key)
        VALUES (app_tenant(), $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) ON CONFLICT (tenant_id, dedupe_key) ${v._upsert ? 'DO UPDATE SET amount = EXCLUDED.amount, original = EXCLUDED.original WHERE expenses.amount IS DISTINCT FROM EXCLUDED.amount' : 'DO NOTHING'} RETURNING id`,
        [bid, v.occurred_at, v.category, v.description, v.amount, v.currency, supplierId, JSON.stringify({ branch: v.branch ?? null, ...(v._attributes ?? {}) }), src.datasetId, src.fileId, r.dedupe_key]);
      if (!e) { res.duplicates++; continue; }
      id = e.id; bump('expenses'); trackDate(v.occurred_at);
    } else if (entity === 'inventory') {
      const p = await upsertRef(db, 'products', { name: v.product_name ?? v.sku, sku: v.sku ?? null }, src);
      if (p.created) bump('products');
      const asOf = (v.as_of ?? new Date().toISOString()).slice(0, 10);
      const i = await one(db, `INSERT INTO inventory_items (tenant_id, branch_id, product_id, quantity, as_of, source_dataset_id, source_file_id, dedupe_key)
        VALUES (app_tenant(), $1, $2, $3, $4, $5, $6, $7) ON CONFLICT (tenant_id, dedupe_key) DO NOTHING RETURNING id`,
        [await branchId(db, v.branch, branches), p.id, v.quantity, asOf, src.datasetId, src.fileId, r.dedupe_key]);
      if (!i) { res.duplicates++; continue; }
      id = i.id; bump('inventory_items'); trackDate(asOf);
    }
    if (id) { setId(r, id); res.imported++; }
  }
  return res;
}

/** Stage 14–16: import validated records for a file into canonical storage, with lineage. */
export async function importRecords(db: Db, p: { fileId: string; actorUserId: string; reviewed?: boolean }, jobId: string) {
  const f = await one(db, `SELECT * FROM uploaded_files WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`, [p.fileId]);
  if (!f || f.status === 'imported') return; // idempotent
  if (!['ready_to_import', 'needs_review'].includes(f.status)) throw new PermanentError(`File is ${f.status}, not importable`);
  // Re-check permissions before writing business records.
  const actor = await loadCtx(db, p.actorUserId, f.tenant_id, jobId).catch(() => null);
  if (!actor || !hasPerm(actor, 'intake:write') || (f.status === 'needs_review' && !hasPerm(actor, 'intake:review'))) {
    await audit(db, { tenantId: f.tenant_id, actorType: 'user', actorUserId: p.actorUserId, action: 'intake.import', targetType: 'file', targetId: f.id, outcome: 'denied', permission: 'intake:review' });
    throw new PermanentError('Importing user no longer has the required permission');
  }

  const ds = await one(db, `INSERT INTO datasets (tenant_id, name, source_type, source_file_id, owner_user_id, domain, target_entity, status, ai_use_allowed, mapping, mapping_version)
    VALUES (app_tenant(), $1, 'file', $2, $3, $4, $5, 'importing', $6, $7, $8) RETURNING id`,
    [f.original_name, f.id, p.actorUserId, f.domain, f.target_entity, f.ai_use_allowed, f.mapping ? JSON.stringify(f.mapping) : null, MAPPING_VERSION]);

  let result: CanonicalWriteResult = { imported: 0, duplicates: 0, created: {}, dateFrom: null, dateTo: null, unmatchedBranches: [] };
  if (f.target_entity) {
    if (!f.update_records_allowed) throw new PermanentError('This file is not allowed to update business records');
    const rows = await many(db, `SELECT id, normalized, dedupe_key FROM extracted_records WHERE file_id = $1 AND status IN ('pending','accepted') ORDER BY row_index`, [f.id]);
    const w = await writeCanonical(db, f.target_entity, rows, { fileId: f.id, datasetId: ds.id });
    result = w;
    for (const r of rows) {
      const cid = w.canonicalIds.get(r.id);
      await db.query(`UPDATE extracted_records SET status = $2, canonical_id = $3, dataset_id = $4 WHERE id = $1`, [r.id, cid ? 'imported' : 'duplicate', cid ?? null, ds.id]);
    }
    await db.query(`UPDATE extracted_records SET dataset_id = $2 WHERE file_id = $1 AND dataset_id IS NULL`, [f.id, ds.id]);
  } else {
    const ex = await one(db, `SELECT entities FROM file_extractions WHERE file_id = $1`, [f.id]);
    await db.query(`INSERT INTO documents (tenant_id, file_id, domain, doc_type, title, entities, sensitive) VALUES (app_tenant(), $1, $2, $3, $4, $5, $6)
      ON CONFLICT (file_id) DO UPDATE SET domain = EXCLUDED.domain, doc_type = EXCLUDED.doc_type, entities = EXCLUDED.entities, sensitive = EXCLUDED.sensitive`,
      [f.id, f.domain ?? 'general', f.doc_type, f.original_name, JSON.stringify(ex?.entities ?? {}), f.sensitive]);
    result.imported = 1; result.created = { documents: 1 };
  }

  const total = (await one(db, `SELECT count(*)::int n FROM extracted_records WHERE file_id = $1`, [f.id])).n;
  const errors = (await one(db, `SELECT count(*)::int n FROM extracted_records WHERE file_id = $1 AND status IN ('invalid','rejected')`, [f.id])).n;
  await db.query(`UPDATE datasets SET status = $2, record_count = $3, imported_count = $4, duplicate_count = $5, error_count = $6, date_from = $7, date_to = $8, imported_at = now(),
    validation_state = $9 WHERE id = $1`,
    [ds.id, errors ? 'partially_imported' : 'imported', total || result.imported, result.imported, result.duplicates, errors, result.dateFrom, result.dateTo,
      JSON.stringify({ created: result.created, unmatchedBranches: result.unmatchedBranches, reviewReasons: f.review_reasons })]);
  const { setStatus } = await import('./pipeline.js');
  await setStatus(db, f.id, 'imported', `Imported ${result.imported} records (${result.duplicates} duplicates skipped)`, { actorUserId: p.actorUserId, data: result });
  await audit(db, { tenantId: f.tenant_id, actorType: 'user', actorUserId: p.actorUserId, action: 'intake.imported', targetType: 'file', targetId: f.id, after: { datasetId: ds.id, ...result }, permission: f.status === 'needs_review' ? 'intake:review' : 'intake:write' });
  if (f.target_entity) await enqueue(db, 'intelligence.refresh', { reason: 'import', datasetId: ds.id }, { tenantId: f.tenant_id, idempotencyKey: `refresh:${ds.id}` });
  await notify(db, [f.uploaded_by, p.actorUserId], { tenantId: f.tenant_id, type: 'data_processing', title: `${f.original_name}: imported`, body: `${result.imported} records imported, ${result.duplicates} duplicates skipped`, sourceType: 'dataset', sourceId: ds.id, link: `/data/imports` });
}

import JSZip from 'jszip';
import { type Db, many, one } from '../db/pool.js';
import { sha256 } from '../lib/crypto.js';
import { audit } from '../core/audit.js';
import { hasPerm, loadCtx } from '../core/context.js';
import { notify } from '../core/notify.js';
import { enqueue, registerJob } from '../core/queue.js';
import { getEdition } from '../core/registry.js';
import { refineClassificationWithAI } from '../ai/file-analyst.js';
import { classifyExtraction, detectInjection, extractEntities, type Classification } from './classify.js';
import { detectFormat } from './detect.js';
import { inferDateOrder, MAPPING_VERSION, normalizeRow, SCHEMAS, type Entity, type Mapping } from './mapping.js';
import { parserFor, UnsupportedFormat, type Extraction } from './parsers.js';
import { ARCHIVE_LIMITS, securityScan } from './scan.js';
import { storage } from './storage.js';
import { importRecords } from './importer.js';

export const REVIEW_CONFIDENCE = 0.75;
const CANONICAL_TABLE: Record<Entity, string> = { transaction: 'transactions', customer: 'customers', product: 'products', expense: 'expenses', supplier: 'suppliers', inventory: 'inventory_items' };

export async function setStatus(db: Db, fileId: string, to: string, message?: string, extra: { actorUserId?: string; data?: unknown; reason?: string | null } = {}) {
  const f = await one(db, `SELECT status FROM uploaded_files WHERE id = $1`, [fileId]);
  await db.query(`UPDATE uploaded_files SET status = $2, status_reason = coalesce($3, CASE WHEN $2 IN ('failed','rejected','needs_review') THEN status_reason END), updated_at = now() WHERE id = $1`, [fileId, to, extra.reason ?? null]);
  await db.query(`INSERT INTO file_events (tenant_id, file_id, from_status, to_status, message, actor_type, actor_user_id, data) VALUES (app_tenant(), $1, $2, $3, $4, $5, $6, $7)`,
    [fileId, f?.status ?? null, to, message ?? null, extra.actorUserId ? 'user' : 'system', extra.actorUserId ?? null, extra.data ? JSON.stringify(extra.data) : null]);
}

/** Stages 2–13 of the intake pipeline. Idempotent: re-running rebuilds extraction for the file. */
export async function processFile(db: Db, payload: { fileId: string; actorUserId: string }, jobId: string) {
  const f = await one(db, `SELECT * FROM uploaded_files WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`, [payload.fileId]);
  if (!f || ['imported', 'rejected'].includes(f.status)) return;
  const tenant = await one(db, `SELECT edition_id, currency, locale FROM tenants`);
  const notifyUploader = (title: string, severity: 'info' | 'warning' = 'info', body?: string) =>
    notify(db, [f.uploaded_by], { tenantId: f.tenant_id, type: 'data_processing', severity, title, body, sourceType: 'file', sourceId: f.id, link: `/intake/${f.id}`, dedupeKey: `file:${f.id}:${title}` });
  const fail = async (status: 'failed' | 'rejected', reason: string) => {
    await setStatus(db, f.id, status, reason, { reason });
    await audit(db, { tenantId: f.tenant_id, actorType: 'system', action: `intake.${status}`, targetType: 'file', targetId: f.id, after: { reason } });
    await notifyUploader(`${f.original_name}: ${status === 'failed' ? 'processing failed' : 'rejected'}`, 'warning', reason);
  };

  // Permission re-check at run time: the uploader must still be an active member allowed to upload.
  try {
    const actor = await loadCtx(db, payload.actorUserId, f.tenant_id, jobId);
    if (!hasPerm(actor, 'intake:write')) return fail('rejected', 'Uploader no longer has permission to add data');
  } catch { return fail('rejected', 'Uploader is no longer an active member of this company'); }

  await db.query(`UPDATE uploaded_files SET attempts = attempts + 1, review_reasons = '{}', status_reason = NULL WHERE id = $1`, [f.id]);
  await setStatus(db, f.id, 'security_check');
  const buf = await storage.get(f.storage_key);
  if (sha256(buf) !== f.sha256) return fail('failed', 'Stored original failed integrity check (hash mismatch)');

  const det = await detectFormat(buf, f.original_name);
  const scan = await securityScan(buf, det.format);
  await db.query(`UPDATE uploaded_files SET detected_format = $2, detected_mime = $3, scan_result = $4 WHERE id = $1`, [f.id, det.format, det.mime, JSON.stringify(scan)]);
  if (scan.verdict === 'malicious') return fail('rejected', `Security check failed: ${scan.findings.filter((x) => !x.startsWith('ClamAV not')).join('; ')}`);

  await setStatus(db, f.id, 'format_detection', `${det.format} — ${det.reason}`);
  const reviewReasons = [...scan.reviewReasons];
  const ext = f.original_name.toLowerCase().split('.').pop();
  if (ext && !extMatches(ext, det.format)) reviewReasons.push(`File extension .${ext} does not match detected format (${det.format})`);

  const dup = await one(db, `SELECT id, original_name FROM uploaded_files WHERE sha256 = $1 AND id <> $2 AND deleted_at IS NULL AND status NOT IN ('rejected','failed') ORDER BY created_at LIMIT 1`, [f.sha256, f.id]);
  if (dup) {
    await db.query(`UPDATE uploaded_files SET duplicate_of = $2 WHERE id = $1`, [f.id, dup.id]);
    reviewReasons.push(`Identical file already uploaded (${dup.original_name})`);
  }

  if (det.format === 'zip') return expandArchive(db, f, buf, payload.actorUserId);
  if (det.format === 'unknown') return fail('failed', `Unsupported format: ${det.reason}`);

  await setStatus(db, f.id, 'extracting');
  const parser = parserFor(det.format)!;
  let ex: Extraction;
  try { ex = await parser.parse(buf, f.original_name); } catch (e) {
    if (e instanceof UnsupportedFormat) return fail('failed', e.message);
    return fail('failed', `Could not read ${det.format.toUpperCase()} content: ${(e as Error).message.slice(0, 200)}`);
  }
  const entities = ex.text ? extractEntities(ex.text) : {};
  await db.query(
    `INSERT INTO file_extractions (file_id, tenant_id, parser, parser_version, text, tables, metadata, entities, warnings)
     VALUES ($1, app_tenant(), $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (file_id) DO UPDATE SET parser = EXCLUDED.parser, parser_version = EXCLUDED.parser_version, text = EXCLUDED.text, tables = EXCLUDED.tables,
       metadata = EXCLUDED.metadata, entities = EXCLUDED.entities, warnings = EXCLUDED.warnings, created_at = now()`,
    [f.id, parser.id, parser.version, ex.text, JSON.stringify(ex.tables), JSON.stringify(ex.metadata), JSON.stringify(entities), ex.warnings]);

  await setStatus(db, f.id, 'classifying');
  const ed = getEdition(tenant.edition_id);
  let cls = classifyExtraction(ex, { synonyms: ed.fieldSynonyms, name: f.original_name });
  if (cls.confidence < REVIEW_CONFIDENCE && f.ai_use_allowed) cls = await refineClassificationWithAI(db, { file: f, extraction: ex, rules: cls, actorUserId: payload.actorUserId });
  if (detectInjection(ex.text + JSON.stringify(ex.tables).slice(0, 100_000))) reviewReasons.push('Contains text addressed to AI systems — treated strictly as data');

  await applyClassification(db, f, ex, cls, tenant, reviewReasons);
}

/** Validation stage (re-run after user corrections). Builds extracted records and decides review vs ready. */
export async function applyClassification(db: Db, f: any, ex: Extraction, cls: Classification, tenant: { currency: string; locale: string }, reviewReasons: string[]) {
  await db.query(`UPDATE uploaded_files SET domain = $2, doc_type = $3, target_entity = $4, confidence = $5, sensitive = $6, classifier = $7, mapping = $8 WHERE id = $1`,
    [f.id, cls.domain, cls.docType, cls.targetEntity, cls.confidence, cls.sensitive, cls.classifier, cls.mapping ? JSON.stringify({ tableIndex: cls.tableIndex, columns: cls.mapping, rationale: cls.rationale }) : JSON.stringify({ rationale: cls.rationale })]);
  await setStatus(db, f.id, 'validating', `${cls.domain}/${cls.docType} (confidence ${cls.confidence.toFixed(2)}, ${cls.classifier})`, { data: { rationale: cls.rationale } });

  await db.query(`DELETE FROM extracted_records WHERE file_id = $1 AND status <> 'imported'`, [f.id]);
  const stats = { rows: 0, valid: 0, errors: 0, duplicates: 0 };
  if (cls.targetEntity && cls.mapping && cls.tableIndex !== null) {
    const table = ex.tables[cls.tableIndex];
    const entity = cls.targetEntity;
    const dateField = SCHEMAS[entity].fields.find((x) => x.type === 'date');
    const dateHeader = dateField && Object.entries(cls.mapping).find(([, k]) => k === dateField.key)?.[0];
    const { order, ambiguous } = inferDateOrder(dateHeader ? table.rows.map((r) => r[dateHeader]) : [], tenant.locale);
    const keys: string[] = []; const rows: any[] = [];
    table.rows.forEach((raw, i) => {
      const n = normalizeRow(entity, raw, cls.mapping!, { currency: tenant.currency, dateOrder: order, dateAmbiguous: ambiguous });
      rows.push({ i, raw, n });
      if (n.dedupeKey) keys.push(n.dedupeKey);
    });
    const existing = new Set((await many(db, `SELECT dedupe_key FROM ${CANONICAL_TABLE[entity]} WHERE dedupe_key = ANY($1)`, [keys])).map((r) => r.dedupe_key));
    const seenInFile = new Set<string>();
    for (const { i, raw, n } of rows) {
      let status = n.dedupeKey ? 'pending' : 'invalid';
      // Transaction rows sharing a reference are lines of one transaction, not duplicates.
      if (n.dedupeKey && existing.has(n.dedupeKey)) { status = 'duplicate'; n.issues.push({ field: '*', issue: 'already exists in business records (not overwritten)', severity: 'warning' }); }
      else if (n.dedupeKey && entity !== 'transaction' && seenInFile.has(n.dedupeKey)) { status = 'duplicate'; n.issues.push({ field: '*', issue: 'repeated within this file', severity: 'warning' }); }
      if (n.dedupeKey) seenInFile.add(n.dedupeKey);
      stats.rows++; if (status === 'pending') stats.valid++; if (status === 'invalid') stats.errors++; if (status === 'duplicate') stats.duplicates++;
      await db.query(`INSERT INTO extracted_records (tenant_id, file_id, target_entity, row_index, raw, normalized, confidence, issues, dedupe_key, status)
        VALUES (app_tenant(), $1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [f.id, entity, i, JSON.stringify(raw), JSON.stringify(n.normalized), n.confidence, JSON.stringify(n.issues), n.dedupeKey, status]);
    }
    if (stats.errors) reviewReasons.push(`${stats.errors} of ${stats.rows} rows have errors and will not be imported unless corrected`);
    if (stats.duplicates) reviewReasons.push(`${stats.duplicates} rows match existing records and will be skipped`);
    if (!stats.valid && !stats.duplicates) reviewReasons.push('No valid rows to import');
    if (ambiguous) reviewReasons.push('Date day/month order is ambiguous');
  } else if (cls.missingRequired.length) {
    reviewReasons.push(`Looks like structured data but required fields are missing: ${cls.missingRequired.join(', ')} — correct the mapping`);
  }
  if (cls.confidence < REVIEW_CONFIDENCE) reviewReasons.push(`Low classification confidence (${cls.confidence.toFixed(2)})`);
  if (cls.sensitive) reviewReasons.push('Sensitive content (finance/HR/legal) requires review');
  if (cls.domain === 'unknown') reviewReasons.push('Could not determine business meaning');
  if (!f.update_records_allowed && cls.targetEntity) reviewReasons.push('Uploader disallowed updating business records from this file');

  const unique = [...new Set(reviewReasons)];
  await db.query(`UPDATE uploaded_files SET review_reasons = $2 WHERE id = $1`, [f.id, unique]);
  const next = unique.length ? 'needs_review' : 'ready_to_import';
  await setStatus(db, f.id, next, unique.length ? unique.join('; ') : `Validated ${stats.valid} records`, { data: stats, reason: unique.length ? unique[0] : null });
  await audit(db, { tenantId: f.tenant_id, actorType: 'system', action: 'intake.processed', targetType: 'file', targetId: f.id, after: { status: next, domain: cls.domain, entity: cls.targetEntity, confidence: cls.confidence, ...stats } });
  await notify(db, [f.uploaded_by], { tenantId: f.tenant_id, type: 'data_processing', severity: unique.length ? 'warning' : 'info',
    title: `${f.original_name}: ${next === 'needs_review' ? 'needs review' : 'ready to import'}`, body: unique.join('; ') || undefined, sourceType: 'file', sourceId: f.id, link: `/intake/${f.id}`, dedupeKey: `file:${f.id}:${next}:${f.attempts}` });
}

function extMatches(ext: string, fmt: string) {
  const map: Record<string, string[]> = { pdf: ['pdf'], docx: ['docx'], xlsx: ['xlsx', 'xlsm'], pptx: ['pptx'], csv: ['csv', 'txt'], tsv: ['tsv', 'txt', 'tab'], txt: ['txt', 'log', 'text'], markdown: ['md', 'markdown', 'txt'], json: ['json'], xml: ['xml'], image: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'tif', 'tiff', 'bmp', 'heic'], zip: ['zip'], doc: ['doc'], xls: ['xls'], ppt: ['ppt'] };
  return !map[fmt] || map[fmt].includes(ext);
}

/** Safe archive handling: no disk extraction by path, entry count/size limits, no nested archives. */
async function expandArchive(db: Db, f: any, buf: Buffer, actorUserId: string) {
  if (f.source === 'archive') return failArchive(db, f, 'Nested archives are not processed');
  const zip = await JSZip.loadAsync(buf);
  const entries = Object.values(zip.files).filter((e) => !e.dir && !/(^|\/)(__MACOSX|\.DS_Store)/.test(e.name));
  if (entries.length > ARCHIVE_LIMITS.maxEntries) return failArchive(db, f, `Archive has ${entries.length} files (limit ${ARCHIVE_LIMITS.maxEntries})`);
  let total = 0; const children: string[] = [];
  for (const e of entries) {
    const data = await e.async('nodebuffer');
    total += data.length;
    if (total > ARCHIVE_LIMITS.maxTotalBytes) return failArchive(db, f, 'Archive expands beyond the size limit');
    const sha = sha256(data);
    const key = storage.key(f.tenant_id, sha);
    await storage.put(key, data);
    const name = e.name.split('/').pop()!.slice(0, 250);
    const c = await one(db, `INSERT INTO uploaded_files (tenant_id, branch_id, uploaded_by, source, parent_file_id, original_name, size_bytes, sha256, storage_key, ai_use_allowed, update_records_allowed)
      VALUES (app_tenant(), $1, $2, 'archive', $3, $4, $5, $6, $7, $8, $9) RETURNING id`, [f.branch_id, f.uploaded_by, f.id, name, data.length, sha, key, f.ai_use_allowed, f.update_records_allowed]);
    await setStatus(db, c.id, 'received', `Extracted from archive ${f.original_name}`);
    await enqueue(db, 'intake.process', { fileId: c.id, actorUserId }, { tenantId: f.tenant_id, idempotencyKey: `intake:${c.id}:1` });
    children.push(c.id);
  }
  await db.query(`UPDATE uploaded_files SET domain = 'general', doc_type = 'archive', confidence = 1 WHERE id = $1`, [f.id]);
  await setStatus(db, f.id, 'imported', `Archive expanded into ${children.length} files, each processed separately`, { data: { children } });
}
async function failArchive(db: Db, f: any, reason: string) {
  await setStatus(db, f.id, 'rejected', reason, { reason });
}

export function registerIntakeJobs() {
  registerJob('intake.process', (db, p, job) => processFile(db, p, job.id));
  registerJob('intake.process:dead', async (db, p) => {
    await setStatus(db, p.fileId, 'failed', `Processing failed after retries: ${String(p.error).slice(0, 300)}`, { reason: 'Processing failed after retries — use Retry' });
  });
  registerJob('intake.import', (db, p, job) => importRecords(db, p, job.id));
  registerJob('intake.import:dead', async (db, p) => {
    await setStatus(db, p.fileId, 'failed', `Import failed: ${String(p.error).slice(0, 300)}`, { reason: 'Import failed — use Retry' });
  });
}

export { MAPPING_VERSION, type Mapping };

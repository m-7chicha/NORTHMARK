import { type Db, one } from '../db/pool.js';
import { canonicalJson, sha256 } from '../lib/crypto.js';

export interface AuditInput {
  tenantId: string;
  actorType: 'user' | 'ai' | 'system' | 'integration';
  actorUserId?: string | null;
  aiJobId?: string | null;
  branchId?: string | null;
  action: string;
  targetType?: string;
  targetId?: string | null;
  before?: unknown;
  after?: unknown;
  permission?: string;
  approvalId?: string | null;
  source?: string;
  requestId?: string;
  outcome?: 'success' | 'denied' | 'failed';
}

/**
 * Append a tamper-evident audit event: each row's hash covers its content and the previous
 * row's hash for the tenant. A per-tenant advisory lock serialises chain appends.
 */
export async function audit(db: Db, e: AuditInput) {
  await db.query(`SELECT pg_advisory_xact_lock(hashtext('audit:' || $1))`, [e.tenantId]);
  const prev = await one(db, `SELECT hash FROM audit_events WHERE tenant_id = $1 ORDER BY id DESC LIMIT 1`, [e.tenantId]);
  const body = {
    tenantId: e.tenantId, actorType: e.actorType, actorUserId: e.actorUserId ?? null, aiJobId: e.aiJobId ?? null,
    action: e.action, targetType: e.targetType ?? null, targetId: e.targetId ?? null,
    before: e.before ?? null, after: e.after ?? null, outcome: e.outcome ?? 'success',
  };
  const hash = sha256((prev?.hash ?? '') + canonicalJson(body));
  await db.query(
    `INSERT INTO audit_events (tenant_id, actor_type, actor_user_id, ai_job_id, branch_id, action, target_type, target_id,
       before, after, permission, approval_id, source, request_id, outcome, prev_hash, hash)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
    [e.tenantId, e.actorType, e.actorUserId ?? null, e.aiJobId ?? null, e.branchId ?? null, e.action, e.targetType ?? null,
      e.targetId ?? null, e.before === undefined ? null : JSON.stringify(e.before), e.after === undefined ? null : JSON.stringify(e.after),
      e.permission ?? null, e.approvalId ?? null, e.source ?? null, e.requestId ?? null, e.outcome ?? 'success', prev?.hash ?? null, hash],
  );
}

/** Recompute the chain; returns the first broken event id or null when intact. */
export async function verifyAuditChain(db: Db, tenantId: string): Promise<{ ok: boolean; brokenAt: number | null; checked: number }> {
  const rows = (await db.query(`SELECT * FROM audit_events WHERE tenant_id = $1 ORDER BY id`, [tenantId])).rows;
  let prev = '';
  for (const r of rows) {
    const body = {
      tenantId: r.tenant_id, actorType: r.actor_type, actorUserId: r.actor_user_id, aiJobId: r.ai_job_id,
      action: r.action, targetType: r.target_type, targetId: r.target_id, before: r.before, after: r.after, outcome: r.outcome,
    };
    if ((r.prev_hash ?? '') !== prev || sha256(prev + canonicalJson(body)) !== r.hash) return { ok: false, brokenAt: r.id, checked: rows.length };
    prev = r.hash;
  }
  return { ok: true, brokenAt: null, checked: rows.length };
}

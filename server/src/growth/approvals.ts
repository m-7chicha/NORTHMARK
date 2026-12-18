import { type Db, one } from '../db/pool.js';
import { payloadHash } from '../lib/crypto.js';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { audit } from '../core/audit.js';
import { type Ctx, hasPerm } from '../core/context.js';
import { notify, recipientsWith } from '../core/notify.js';

export interface ApprovalRequest {
  subjectType: 'strategy' | 'execution_action' | 'campaign_plan';
  subjectId: string;
  action: string;
  riskLevel: 0 | 1 | 2 | 3 | 4;
  summary: string;
  target: string;
  changes: unknown;
  consequences: string;
  scope: string;
  payload: unknown;
  requiresExplicitConfirmation: boolean;
  requestedByUserId: string | null;
  requestedByAiJobId?: string | null;
}

const APPROVER_PERM: Record<ApprovalRequest['subjectType'], string> = { strategy: 'strategies:approve', execution_action: 'execution:approve', campaign_plan: 'marketing:approve' };

export async function requestApproval(db: Db, tenantId: string, r: ApprovalRequest) {
  const a = await one(db, `INSERT INTO approvals (tenant_id, subject_type, subject_id, action, risk_level, summary, target, changes, consequences, scope, payload_hash,
      requires_explicit_confirmation, requested_by_user_id, requested_by_ai_job_id)
    VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
    [r.subjectType, r.subjectId, r.action, r.riskLevel, r.summary, r.target, JSON.stringify(r.changes), r.consequences, r.scope, payloadHash(r.payload),
      r.requiresExplicitConfirmation, r.requestedByUserId, r.requestedByAiJobId ?? null]);
  await audit(db, { tenantId, actorType: r.requestedByAiJobId ? 'ai' : 'user', actorUserId: r.requestedByUserId, aiJobId: r.requestedByAiJobId, action: 'approval.requested', targetType: r.subjectType, targetId: r.subjectId, approvalId: a.id, after: { action: r.action, risk: r.riskLevel, hash: a.payload_hash } });
  const who = await recipientsWith(db, APPROVER_PERM[r.subjectType]);
  await notify(db, who.filter((u) => u !== r.requestedByUserId || who.length === 1), { tenantId, type: 'approval', severity: r.riskLevel >= 4 ? 'warning' : 'info', title: `Approval needed: ${r.summary}`, sourceType: 'approval', sourceId: a.id, link: `/approvals` });
  return a;
}

/** Decide an approval. The decision binds to the payload hash shown on the approval screen. */
export async function decideApproval(db: Db, ctx: Ctx, id: string, d: { decision: 'approve' | 'reject'; note?: string; confirm?: boolean; payloadHash?: string }) {
  const a = await one(db, `SELECT * FROM approvals WHERE id = $1 FOR UPDATE`, [id]);
  if (!a) throw notFound('Approval');
  if (a.status !== 'pending') throw conflict(`Approval already ${a.status}`);
  const perm = APPROVER_PERM[a.subject_type as ApprovalRequest['subjectType']];
  if (!hasPerm(ctx, perm)) throw forbidden(`Missing permission ${perm}`);
  if (d.decision === 'approve') {
    if (d.payloadHash && d.payloadHash !== a.payload_hash) throw conflict('The action changed after you reviewed it; reload before approving');
    if (a.requires_explicit_confirmation && d.confirm !== true) throw badRequest('This is a financial, legal, HR or irreversible action: explicit confirmation is required');
  }
  const status = d.decision === 'approve' ? 'approved' : 'rejected';
  const u = await one(db, `UPDATE approvals SET status = $2, decided_by = $3, decided_at = now(), decision_note = $4 WHERE id = $1 RETURNING *`, [id, status, ctx.userId, d.note ?? null]);
  if (a.subject_type === 'campaign_plan') await db.query(`UPDATE campaign_plans SET status = $2, updated_at = now() WHERE id = $1 AND approval_id = $3`, [a.subject_id, status === 'approved' ? 'approved' : 'draft', id]);
  await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: `approval.${status}`, targetType: a.subject_type, targetId: a.subject_id, approvalId: id, permission: perm, requestId: ctx.requestId, after: { note: d.note ?? null, hash: a.payload_hash } });
  if (a.requested_by_user_id && a.requested_by_user_id !== ctx.userId) await notify(db, [a.requested_by_user_id], { tenantId: ctx.tenantId, type: 'approval', title: `${a.summary}: ${status}`, sourceType: 'approval', sourceId: id, link: '/approvals' });
  return u;
}

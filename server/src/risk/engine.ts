import { type Db, many, one } from '../db/pool.js';
import { enqueue, registerJob } from '../core/queue.js';
import { audit } from '../core/audit.js';
import { notify, recipientsWith } from '../core/notify.js';
import { DEFAULT_TENANT_SETTINGS, getEdition, type Profile } from '../core/registry.js';
import { sendMail } from '../lib/mailer.js';
import type { EvidenceInput } from '../ai/orchestrator.js';
import { DETECTORS } from './detectors.js';
import { extractDocumentDeadlines } from '../ops/company.js';

/**
 * Shared risk engine used by all three workspaces. Each workspace runs the detectors of its profile;
 * every detection is assessed with the same likelihood × impact model and upserted into one record
 * per underlying issue (`key`). Repeated detections update the record instead of creating new alerts;
 * notifications go out only for new risks or a genuine increase in severity.
 */

export type Severity = 'low' | 'moderate' | 'high' | 'critical' | 'review';
export interface Detection {
  key: string; detector: string; category: string; title: string; description: string; module?: string;
  likelihood: number | null; impact: number | null;            // null ⇒ not enough evidence to score: "review required"
  confidence: 'high' | 'medium' | 'low' | 'preliminary';
  evidenceClass: 'observed' | 'calculated' | 'estimate' | 'hypothesis';
  potentialImpact: string; exposure?: number | null; recommendedAction: string; limitations?: string[];
  period?: { from: string; to: string } | null; ref?: { type: string; id: string } | null; data?: Record<string, unknown>;
  evidence: EvidenceInput[];
}
export interface DataCheck { area: string; status: 'ok' | 'missing' | 'stale' | 'partial'; note: string }
export interface DetectorResult { detector: string; ran: boolean; detections: Detection[]; checks?: DataCheck[] }
export type DetectorFn = (db: Db, s: RiskSettings) => Promise<DetectorResult>;
export type RiskSettings = typeof DEFAULT_TENANT_SETTINGS['risk'] & { currency: string };

const RANK: Record<Severity, number> = { review: 0, low: 1, moderate: 2, high: 3, critical: 4 };
export function severityOf(score: number | null, t = DEFAULT_TENANT_SETTINGS.risk.thresholds): Severity {
  if (score === null) return 'review';
  return score >= t.critical ? 'critical' : score >= t.high ? 'high' : score >= t.moderate ? 'moderate' : 'low';
}
const clamp = (n: number | null) => (n === null ? null : Math.max(1, Math.min(5, Math.round(n))));
const OPEN = ['new', 'under_review', 'action_required', 'monitoring'];

async function tenantId(db: Db): Promise<string> { return (await one(db, `SELECT app_tenant() AS t`)).t; }

/** Debounced background re-evaluation after a business event (sale, order, payment, count…). */
export async function enqueueRiskScan(db: Db, reason: string) {
  const t = await tenantId(db);
  if (!t) return;
  const bucket = Math.floor(Date.now() / 120000);
  await enqueue(db, 'risk.evaluate', { reason }, { tenantId: t, idempotencyKey: `risk:${t}:${bucket}`, runAt: new Date(Date.now() + 15000), maxAttempts: 3 });
}

async function replaceEvidence(db: Db, riskId: string, items: EvidenceInput[]) {
  await db.query(`DELETE FROM evidence_refs WHERE owner_type = 'risk' AND owner_id = $1`, [riskId]);
  for (const e of items) await db.query(`INSERT INTO evidence_refs (tenant_id, owner_type, owner_id, kind, evidence_class, ref_type, ref_id, url, accessed_at, label, excerpt, period_start, period_end, calculation)
    VALUES (app_tenant(), 'risk', $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [riskId, e.kind, e.evidenceClass, e.refType ?? null, e.refId ?? null, e.url ?? null, e.accessedAt ?? null, e.label.slice(0, 500), e.excerpt?.slice(0, 2000) ?? null, e.periodStart ?? null, e.periodEnd ?? null, e.calculation ? JSON.stringify(e.calculation) : null]);
}

async function event(db: Db, riskId: string, type: string, x: { from?: string | null; to?: string | null; severity?: string; score?: number | null; note?: string | null; actorType?: string; userId?: string | null } = {}) {
  await db.query(`INSERT INTO risk_events (tenant_id, risk_id, type, from_status, to_status, severity, score, note, actor_type, actor_user_id) VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [riskId, type, x.from ?? null, x.to ?? null, x.severity ?? null, x.score ?? null, x.note ?? null, x.actorType ?? 'system', x.userId ?? null]);
}

async function alert(db: Db, t: string, r: { id: string; title: string; severity: Severity; recommended_action: string; category: string }, s: RiskSettings, escalated: boolean) {
  const from = RANK[s.notifyFrom as Severity] ?? RANK.high;
  if (RANK[r.severity] < from && r.severity !== 'review') return;
  const who = await recipientsWith(db, 'risk:read');
  const sev = r.severity === 'critical' ? 'critical' : r.severity === 'high' ? 'warning' : 'info';
  await notify(db, who, { tenantId: t, type: 'risk', severity: sev, title: `${escalated ? 'Risk increased' : 'New risk'}: ${r.title}`, body: r.recommended_action, sourceType: 'risk', sourceId: r.id, link: `/risks/${r.id}`, dedupeKey: `risk:${r.id}:${r.severity}` });
  const emailFrom = s.emailFrom === 'never' ? 99 : RANK[s.emailFrom as Severity] ?? RANK.critical;
  if (RANK[r.severity] >= emailFrom) {
    const users = await many(db, `SELECT email FROM users WHERE id = ANY($1::uuid[]) AND email_verified_at IS NOT NULL`, [who]).catch(() => [] as any[]);
    for (const u of users) await sendMail(u.email, `[Risk ${r.severity}] ${r.title}`, `${r.title}\n\nWhat to do: ${r.recommended_action}\n\nOpen the Risk Center to see the evidence.`).catch(() => undefined);
  }
}

export async function riskSettings(db: Db): Promise<{ s: RiskSettings; profile: Profile }> {
  const t = await one(db, `SELECT settings, edition_id, currency FROM tenants`);
  const risk = { ...DEFAULT_TENANT_SETTINGS.risk, ...(t.settings?.risk ?? {}), shop: { ...DEFAULT_TENANT_SETTINGS.risk.shop, ...(t.settings?.risk?.shop ?? {}) } };
  return { s: { ...risk, currency: t.currency }, profile: getEdition(t.edition_id).profile };
}

/** Run the profile's detectors and reconcile the register. Returns a run summary (also used for reports). */
export async function evaluateRisks(db: Db, actorUserId: string | null = null) {
  const t = await tenantId(db);
  const { s, profile } = await riskSettings(db);
  const allowed = new Set(getEdition((await one(db, `SELECT edition_id FROM tenants`)).edition_id).riskCategories.map((c) => c.key));
  await extractDocumentDeadlines(db).catch(() => 0); // step 1 (collection): dated obligations found in documents
  const results: DetectorResult[] = [];
  for (const d of DETECTORS[profile]) {
    try { results.push(await d(db, s)); }
    catch (e) { results.push({ detector: d.name, ran: false, detections: [], checks: [{ area: d.name, status: 'missing', note: `Could not run: ${(e as Error).message}` }] }); }
  }
  const seen = new Set<string>();
  const stats = { new: 0, escalated: 0, updated: 0, cleared: 0, reopened: 0 };
  for (const r of results) for (const d of r.detections) {
    if (!allowed.has(d.category)) continue; // a detector may only report into this workspace's taxonomy
    seen.add(d.key);
    const L = clamp(d.likelihood), I = clamp(d.impact);
    const score = L !== null && I !== null ? L * I : null;
    const sev = severityOf(score, s.thresholds);
    const cur = await one(db, `SELECT * FROM risks WHERE key = $1 FOR UPDATE`, [d.key]);
    const vals = [d.detector, d.category, d.title, d.description, d.module ?? null, L, I, sev, d.confidence, d.evidenceClass, d.potentialImpact, d.exposure ?? null, d.recommendedAction, d.limitations ?? [],
      d.period?.from ?? null, d.period?.to ?? null, d.ref?.type ?? null, d.ref?.id ?? null, JSON.stringify(d.data ?? {})];
    if (!cur) {
      const row = await one(db, `INSERT INTO risks (tenant_id, key, detector, category, title, description, module_id, likelihood, impact, severity, confidence, evidence_class, potential_impact, exposure_amount, recommended_action, limitations, period_start, period_end, ref_type, ref_id, data)
        VALUES (app_tenant(), $1, $2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20) RETURNING *`, [d.key, ...vals]);
      await replaceEvidence(db, row.id, d.evidence);
      await event(db, row.id, 'detected', { to: 'new', severity: sev, score, note: d.description });
      await audit(db, { tenantId: t, actorType: 'system', action: 'risk.detected', targetType: 'risk', targetId: row.id, after: { title: d.title, severity: sev, score } });
      await alert(db, t, row, s, false);
      stats.new++;
      continue;
    }
    const before = cur.severity as Severity;
    const trend = score === null || cur.score === null ? 'stable' : score > cur.score ? 'increasing' : score < cur.score ? 'decreasing' : 'stable';
    const reopen = cur.status === 'resolved' || (cur.status === 'dismissed' && RANK[sev] > RANK[before]);
    const status = reopen ? 'new' : cur.status;
    const row = await one(db, `UPDATE risks SET detector = $2, category = $3, title = $4, description = $5, module_id = $6, likelihood = $7, impact = $8, severity = $9, confidence = $10, evidence_class = $11, potential_impact = $12,
        exposure_amount = $13, recommended_action = $14, limitations = $15, period_start = $16, period_end = $17, ref_type = $18, ref_id = $19, data = $20, trend = $21, status = $22, last_evaluated_at = now(),
        resolved_at = CASE WHEN $22 = 'new' THEN NULL ELSE resolved_at END WHERE id = $1 RETURNING *`, [cur.id, ...vals, trend, status]);
    await replaceEvidence(db, cur.id, d.evidence);
    if (reopen) { await event(db, cur.id, 'reopened', { from: cur.status, to: 'new', severity: sev, score, note: 'Detected again in the latest data' }); await alert(db, t, row, s, true); stats.reopened++; }
    else if (RANK[sev] > RANK[before]) { await event(db, cur.id, 'escalated', { severity: sev, score, note: `${before} → ${sev}` }); if (cur.status !== 'dismissed') await alert(db, t, row, s, true); stats.escalated++; }
    else if (RANK[sev] < RANK[before]) { await event(db, cur.id, 'deescalated', { severity: sev, score, note: `${before} → ${sev}` }); stats.updated++; }
    else if (score !== cur.score) { await event(db, cur.id, 'reassessed', { severity: sev, score }); stats.updated++; }
  }
  // Monitoring: open risks from detectors that ran with data, which were not detected this time, are cleared.
  const ran = results.filter((r) => r.ran).map((r) => r.detector);
  const stale = await many(db, `SELECT id, title, status FROM risks WHERE detector = ANY($1) AND status = ANY($2) AND NOT (key = ANY($3))`, [ran, OPEN, [...seen]]);
  for (const r of stale) {
    await db.query(`UPDATE risks SET status = 'resolved', resolved_at = now(), trend = 'decreasing', last_evaluated_at = now() WHERE id = $1`, [r.id]);
    await event(db, r.id, 'condition_cleared', { from: r.status, to: 'resolved', note: 'No longer detected in the latest data' });
    stats.cleared++;
  }
  const checks = results.flatMap((r) => r.checks ?? []);
  await db.query(`UPDATE tenants SET settings = jsonb_set(settings, '{riskLastRun}', $1::jsonb)`, [JSON.stringify({ at: new Date().toISOString(), stats, checks, by: actorUserId })]);
  return { at: new Date().toISOString(), profile, stats, checks, detectors: results.map((r) => ({ detector: r.detector, ran: r.ran, found: r.detections.length })) };
}

/** Periodic report: register state, movements in the period and remaining exposure. */
export async function riskReport(db: Db, days = 7) {
  const [bySeverity, byCategory, opened, closed, escalations, open, actions] = await Promise.all([
    many(db, `SELECT severity, count(*)::int AS n FROM risks WHERE status = ANY($1) GROUP BY 1`, [OPEN]),
    many(db, `SELECT category, count(*)::int AS n, max(score)::int AS max_score FROM risks WHERE status = ANY($1) GROUP BY 1 ORDER BY 3 DESC NULLS LAST`, [OPEN]),
    many(db, `SELECT id, title, severity FROM risks WHERE detected_at >= now() - ($1::int * interval '1 day') ORDER BY score DESC NULLS LAST`, [days]),
    many(db, `SELECT r.id, r.title, e.type, e.created_at FROM risk_events e JOIN risks r ON r.id = e.risk_id WHERE e.type IN ('condition_cleared','status_changed') AND e.to_status IN ('resolved','dismissed') AND e.created_at >= now() - ($1::int * interval '1 day')`, [days]),
    many(db, `SELECT r.id, r.title, e.note, e.created_at FROM risk_events e JOIN risks r ON r.id = e.risk_id WHERE e.type = 'escalated' AND e.created_at >= now() - ($1::int * interval '1 day')`, [days]),
    many(db, `SELECT id, title, category, severity, score, status, exposure_amount::float AS exposure, trend, owner_user_id FROM risks WHERE status = ANY($1) ORDER BY score DESC NULLS LAST`, [OPEN]),
    many(db, `SELECT r.id, r.title, e.note, e.created_at FROM risk_events e JOIN risks r ON r.id = e.risk_id WHERE e.type = 'action' AND e.created_at >= now() - ($1::int * interval '1 day')`, [days]),
  ]);
  return { periodDays: days, generatedAt: new Date().toISOString(), bySeverity, byCategory, opened, closed, escalations, actionsTaken: actions, open,
    exposure: Math.round(open.reduce((s, r) => s + (r.exposure ?? 0), 0)) };
}

export function registerRiskJobs() {
  registerJob('risk.evaluate', async (db) => { await evaluateRisks(db); });
  registerJob('risk.weekly_summary', async (db) => {
    const { s } = await riskSettings(db);
    if (!s.weeklySummary) return;
    const t = await tenantId(db);
    const r = await riskReport(db, 7);
    const crit = r.open.filter((x) => x.severity === 'critical' || x.severity === 'high').length;
    await notify(db, await recipientsWith(db, 'risk:read'), { tenantId: t, type: 'risk', severity: crit ? 'warning' : 'info',
      title: `Weekly risk summary: ${r.open.length} open, ${crit} high or critical`, body: `${r.opened.length} new, ${r.closed.length} closed, ${r.escalations.length} increased this week.`,
      link: '/risks?tab=report', dedupeKey: `risk-weekly:${new Date().toISOString().slice(0, 10)}` });
  });
}

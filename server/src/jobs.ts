import { many, tx } from './db/pool.js';
import { enqueue, registerJob } from './core/queue.js';
import { registerIntakeJobs } from './intake/pipeline.js';
import { registerIntelligenceJobs } from './modules/intelligence.js';
import { enqueueDueSyncs, registerIntegrationJobs } from './integrations/service.js';
import { evaluateDeadlines } from './team/accountability.js';
import { notify, recipientsWith } from './core/notify.js';
import { storage } from './intake/storage.js';
import { registerRiskJobs } from './risk/engine.js';

let registered = false;
export function registerJobs() {
  if (registered) return;
  registered = true;
  registerIntakeJobs();
  registerIntelligenceJobs();
  registerIntegrationJobs();
  registerRiskJobs();
  registerJob('tasks.evaluate_deadlines', async (db) => { await evaluateDeadlines(db); });
  // Escalate unresolved critical/red alerts older than 24h to everyone with tasks:manage (once).
  registerJob('notifications.escalate', async (db) => {
    const rows = await many(db, `UPDATE notifications SET escalated_at = now() WHERE severity IN ('critical','red') AND resolved_at IS NULL AND acknowledged_at IS NULL AND escalated_at IS NULL AND created_at < now() - interval '24 hours' RETURNING tenant_id, title, source_type, source_id, link`);
    for (const r of rows) await notify(db, await recipientsWith(db, 'admin:manage'), { tenantId: r.tenant_id, type: 'system', severity: 'critical', title: `Unacknowledged alert: ${r.title}`, sourceType: r.source_type, sourceId: r.source_id, link: r.link, dedupeKey: `escalate:${r.source_type}:${r.source_id}` });
  });
  // Retention: purge originals of files deleted longer ago than the company's retention period (if no other live row uses them).
  registerJob('retention.purge', async (db) => {
    const rows = await many(db, `SELECT f.id, f.storage_key FROM uploaded_files f JOIN tenants t ON t.id = f.tenant_id
      WHERE f.deleted_at < now() - make_interval(days => coalesce((t.settings->'retention'->>'deletedFileRetentionDays')::int, 30))
        AND NOT EXISTS (SELECT 1 FROM uploaded_files g WHERE g.storage_key = f.storage_key AND g.deleted_at IS NULL)`);
    for (const r of rows) await storage.remove(r.storage_key);
  });
}

/** Scheduler tick: enqueue per-tenant periodic jobs. Idempotency keys make concurrent schedulers safe. */
export async function schedulerTick() {
  const bucket10 = Math.floor(Date.now() / 600000);
  const bucketHour = Math.floor(Date.now() / 3600000);
  await tx({ worker: true }, async (db) => {
    const tenants = await many(db, `SELECT id FROM tenants WHERE status = 'active'`);
    for (const t of tenants) {
      await enqueue(db, 'tasks.evaluate_deadlines', {}, { tenantId: t.id, idempotencyKey: `deadlines:${t.id}:${bucket10}`, maxAttempts: 3 });
      await enqueue(db, 'notifications.escalate', {}, { tenantId: t.id, idempotencyKey: `escalate:${t.id}:${bucketHour}`, maxAttempts: 3 });
      await enqueue(db, 'risk.evaluate', { reason: 'schedule' }, { tenantId: t.id, idempotencyKey: `risk-hourly:${t.id}:${bucketHour}`, maxAttempts: 3 });
      if (new Date().getUTCDay() === 1) await enqueue(db, 'risk.weekly_summary', {}, { tenantId: t.id, idempotencyKey: `risk-weekly:${t.id}:${Math.floor(bucketHour / 168)}`, maxAttempts: 3 });
      await enqueue(db, 'retention.purge', {}, { tenantId: t.id, idempotencyKey: `purge:${t.id}:${Math.floor(bucketHour / 24)}`, maxAttempts: 3 });
    }
    await enqueueDueSyncs(db);
  });
}

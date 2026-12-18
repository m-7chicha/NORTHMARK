import { hostname } from 'node:os';
import { type Db, one, pool, tx } from '../db/pool.js';
import { logger } from '../lib/logger.js';

/**
 * Postgres-backed job queue: SKIP LOCKED claiming, exponential backoff, dead-letter status,
 * idempotency keys. Handlers always run inside the job's tenant RLS scope.
 */
export type JobHandler = (db: Db, payload: any, job: { id: string; tenantId: string | null; attempts: number }) => Promise<void>;

const handlers = new Map<string, JobHandler>();
export const registerJob = (type: string, h: JobHandler) => handlers.set(type, h);

export async function enqueue(db: Db, type: string, payload: Record<string, unknown>, opts: {
  tenantId: string | null; idempotencyKey?: string; runAt?: Date; maxAttempts?: number; correlationId?: string;
}) {
  const r = await one(db,
    `INSERT INTO jobs (tenant_id, type, payload, idempotency_key, run_at, max_attempts, correlation_id)
     VALUES ($1,$2,$3,$4,coalesce($5, now()),$6,$7)
     ON CONFLICT (idempotency_key) DO NOTHING RETURNING id`,
    [opts.tenantId, type, JSON.stringify(payload), opts.idempotencyKey ?? null, opts.runAt ?? null, opts.maxAttempts ?? 5, opts.correlationId ?? null]);
  return r?.id as string | undefined;
}

const workerId = `${hostname()}:${process.pid}`;

/** Claim and run one job. Returns false when the queue is empty. */
export async function runOnce(): Promise<boolean> {
  const job = await tx({ worker: true }, (db) => one(db,
    `UPDATE jobs SET status = 'running', locked_at = now(), locked_by = $1, attempts = attempts + 1
      WHERE id = (SELECT id FROM jobs WHERE status = 'queued' AND run_at <= now() ORDER BY run_at LIMIT 1 FOR UPDATE SKIP LOCKED)
      RETURNING *`, [workerId]));
  if (!job) return false;
  const h = handlers.get(job.type);
  const started = Date.now();
  try {
    if (!h) throw new Error(`No handler registered for job type ${job.type}`);
    await tx({ tenantId: job.tenant_id, worker: !job.tenant_id }, (db) => h(db, job.payload, { id: job.id, tenantId: job.tenant_id, attempts: job.attempts }));
    await tx({ worker: true }, (db) => db.query(`UPDATE jobs SET status = 'succeeded', finished_at = now(), last_error = NULL WHERE id = $1`, [job.id]));
    logger.info('job.succeeded', { jobId: job.id, type: job.type, tenantId: job.tenant_id, ms: Date.now() - started, correlationId: job.correlation_id });
  } catch (e) {
    const err = (e as Error).message?.slice(0, 2000) ?? String(e);
    const permanent = (e as any)?.permanent === true;
    const dead = permanent || job.attempts >= job.max_attempts;
    const delaySec = Math.min(3600, 2 ** job.attempts * 5);
    await tx({ worker: true }, (db) => db.query(
      `UPDATE jobs SET status = $2, last_error = $3, locked_at = NULL, locked_by = NULL,
         run_at = now() + make_interval(secs => $4), finished_at = CASE WHEN $2 = 'dead' THEN now() END WHERE id = $1`,
      [job.id, dead ? 'dead' : 'queued', err, delaySec]));
    logger.error('job.failed', { jobId: job.id, type: job.type, tenantId: job.tenant_id, attempt: job.attempts, dead, error: err });
    const onDead = handlers.get(`${job.type}:dead`);
    if (dead && onDead) await tx({ tenantId: job.tenant_id }, (db) => onDead(db, { ...job.payload, error: err }, { id: job.id, tenantId: job.tenant_id, attempts: job.attempts })).catch(() => {});
  }
  return true;
}

/** Drain the queue (used by tests and the dev worker). */
export async function drain(max = 500) {
  let n = 0;
  while (n < max && (await runOnce())) n++;
  return n;
}

/** Recover jobs stuck in running after a worker crash. */
export async function requeueStale(minutes = 15) {
  await tx({ worker: true }, (db) => db.query(
    `UPDATE jobs SET status = 'queued', locked_at = NULL, locked_by = NULL WHERE status = 'running' AND locked_at < now() - make_interval(mins => $1)`, [minutes]));
}

export const closePool = () => pool.end();

export class PermanentError extends Error { permanent = true; }

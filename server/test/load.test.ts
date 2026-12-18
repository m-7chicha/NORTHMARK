import { describe, expect, it } from 'vitest';
import { tx } from '../src/db/pool.js';
import { runOnce } from '../src/core/queue.js';
import { call, register } from './helpers.js';
import { salesCsv, upload } from './fixtures.js';

/** Several workers draining the same queue concurrently (SKIP LOCKED) until it is empty. */
async function parallelDrain(workers: number) {
  const counts = await Promise.all(Array.from({ length: workers }, async () => { let n = 0; while (await runOnce()) n++; return n; }));
  return counts.reduce((a, b) => a + b, 0);
}

describe('load and queue behaviour', () => {
  it('processes many concurrent uploads across tenants with parallel workers, each job exactly once', async () => {
    const tenants = await Promise.all(Array.from({ length: 4 }, () => register()));
    const started = Date.now();
    const files = 6;
    const ups = await Promise.all(tenants.flatMap((t, ti) => Array.from({ length: files }, (_, i) =>
      upload(t, [{ name: `sales-${ti}-${i}.csv`, data: salesCsv({ months: 3, endDate: new Date(Date.UTC(2026, i, 28)) }) }]))));
    expect(ups.every((u) => u.status === 202)).toBe(true);
    const processed = await parallelDrain(4);
    const elapsed = Date.now() - started;
    const jobs = await tx({ worker: true }, (db) => db.query(`SELECT type, status, attempts FROM jobs WHERE tenant_id = ANY($1)`, [tenants.map((t) => t.tenantId)]));
    const proc = jobs.rows.filter((j) => j.type === 'intake.process');
    expect(proc).toHaveLength(tenants.length * files);
    expect(proc.every((j) => j.status === 'succeeded' && j.attempts === 1)).toBe(true); // no double processing
    expect(processed).toBeGreaterThanOrEqual(tenants.length * files);
    for (const t of tenants) {
      const list = (await call(t, 'GET', '/api/intake/files?limit=100')).body.items;
      expect(list).toHaveLength(files); // isolation holds under concurrency
      expect(list.every((f: any) => ['ready_to_import', 'needs_review'].includes(f.status))).toBe(true);
    }
    process.stderr.write(`[load] ${tenants.length * files} uploads processed by 4 workers in ${elapsed} ms\n`);
    expect(elapsed).toBeLessThan(60000);
  }, 120000);

  it('keeps API latency reasonable under 100 concurrent dashboard requests', async () => {
    const s = await register();
    const up = await upload(s, [{ name: 'sales.csv', data: salesCsv({ months: 6 }) }]);
    await parallelDrain(2);
    await call(s, 'POST', `/api/intake/files/${up.body.files[0].id}/import`, {});
    await parallelDrain(2);
    const times: number[] = [];
    await Promise.all(Array.from({ length: 100 }, async () => { const t0 = performance.now(); const r = await call(s, 'GET', '/api/overview'); times.push(performance.now() - t0); expect(r.status).toBe(200); }));
    times.sort((a, b) => a - b);
    const p95 = times[Math.floor(times.length * 0.95)];
    process.stderr.write(`[load] /api/overview x100 concurrent: p50 ${Math.round(times[50])} ms, p95 ${Math.round(p95)} ms\n`);
    expect(p95).toBeLessThan(10000);
  }, 120000);
});

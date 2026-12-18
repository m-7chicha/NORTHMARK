import { setTimeout as sleep } from 'node:timers/promises';
import { pool } from './db/pool.js';
import { requeueStale, runOnce } from './core/queue.js';
import { registerJobs, schedulerTick } from './jobs.js';
import { logger } from './lib/logger.js';

registerJobs();
let stopping = false;
process.on('SIGTERM', () => { stopping = true; });
process.on('SIGINT', () => { stopping = true; });

logger.info('worker.started', { pid: process.pid });
let lastTick = 0;
while (!stopping) {
  try {
    if (Date.now() - lastTick > 60000) { await requeueStale(); await schedulerTick(); lastTick = Date.now(); }
    const worked = await runOnce();
    if (!worked) await sleep(1000);
  } catch (e) {
    logger.error('worker.loop_error', { error: (e as Error).message });
    await sleep(5000);
  }
}
await pool.end();
logger.info('worker.stopped');

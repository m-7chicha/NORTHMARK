import { mkdir, readFile, rm, writeFile, access } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { config } from '../config.js';

/**
 * Private object storage (local driver). Originals are content-addressed per tenant and never
 * served from a web root. shortcut: local disk only; add an S3-compatible driver behind this
 * same interface for multi-node deployments.
 */
export const storage = {
  key: (tenantId: string, sha: string) => `${tenantId}/${sha.slice(0, 2)}/${sha}`,
  path(key: string) {
    const p = resolve(config.storageDir, key);
    if (!p.startsWith(resolve(config.storageDir) + sep)) throw new Error('Invalid storage key');
    return p;
  },
  async put(key: string, data: Buffer) {
    const p = this.path(key);
    try { await access(p); return; } catch { /* write */ }
    await mkdir(dirname(p), { recursive: true, mode: 0o700 });
    await writeFile(p, data, { mode: 0o600 });
  },
  get(key: string) { return readFile(this.path(key)); },
  async remove(key: string) { await rm(this.path(key), { force: true }); },
  join,
};

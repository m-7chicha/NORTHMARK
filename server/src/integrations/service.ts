import { type Db, many, one } from '../db/pool.js';
import { decrypt, encrypt, randomToken, sha256 } from '../lib/crypto.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { audit } from '../core/audit.js';
import { notify, recipientsWith } from '../core/notify.js';
import { enqueue, PermanentError, registerJob } from '../core/queue.js';
import { config } from '../config.js';
import { dedupeKey, entityDomain, MAPPING_VERSION, SCHEMAS, type Entity } from '../intake/mapping.js';
import { writeCanonical } from '../intake/importer.js';
import { ConnectorAuthError, type CanonicalBatch, type ConnectorCredentials, type ConnectorDef } from './contract.js';
import { shopify } from './shopify.js';
import { square } from './square.js';
import { metaAds } from './meta-ads.js';
import { SANDBOX_CONNECTORS } from './sandbox.js';

const csvExcel: ConnectorDef = {
  id: 'csv_excel', name: 'CSV / Excel files', category: 'files', editions: '*', modules: ['data', 'intake'], authMethod: 'file_upload', scopes: [],
  dataTypes: ['transaction', 'customer', 'product', 'expense', 'supplier', 'inventory'], capabilities: { read: true, write: false, webhooks: false },
  rateLimit: 'n/a', syncStrategy: 'on upload via Universal AI Intake', mappingVersion: MAPPING_VERSION, configured: () => null,
};

const REGISTRY = new Map<string, ConnectorDef>([csvExcel, shopify, square, metaAds, ...SANDBOX_CONNECTORS].map((c) => [c.id, c]));
/** Extension point: future connectors (accounting, POS, ads) register here with the same contract. */
export const registerConnector = (c: ConnectorDef) => REGISTRY.set(c.id, c);
export const getConnector = (id: string) => REGISTRY.get(id);
export const listConnectors = () => [...REGISTRY.values()];

const redirectUri = (id: string) => `${config.publicApiUrl}/api/integrations/oauth/${id}/callback`;

export async function saveCredentials(db: Db, providerId: string, c: ConnectorCredentials) {
  const e = encrypt(JSON.stringify(c));
  const r = await one(db, `INSERT INTO credentials (tenant_id, provider_id, ciphertext, iv, tag, expires_at) VALUES (app_tenant(), $1, $2, $3, $4, $5) RETURNING id`,
    [providerId, e.ciphertext, e.iv, e.tag, c.expiresAt ?? null]);
  return r.id as string;
}
export async function loadCredentials(db: Db, credentialId: string): Promise<ConnectorCredentials> {
  const r = await one(db, `SELECT ciphertext, iv, tag, revoked_at FROM credentials WHERE id = $1`, [credentialId]);
  if (!r || r.revoked_at) throw new ConnectorAuthError('Credentials revoked');
  return JSON.parse(decrypt({ ciphertext: r.ciphertext, iv: r.iv, tag: r.tag }));
}

export async function startConnection(db: Db, tenantId: string, userId: string, providerId: string, account: string) {
  const c = getConnector(providerId);
  if (!c) throw notFound('Connector');
  if (c.authMethod === 'sandbox') {
    // Sandbox: no external account, no credentials. Clearly labelled; produces synthetic data only.
    const conn = await one(db, `INSERT INTO integration_connections (tenant_id, provider_id, status, scopes, data_types, can_read, can_write, created_by, mapping_version, external_account, sync_interval_minutes)
      VALUES (app_tenant(), $1, 'connected', $2, $3, true, false, $4, $5, $6, 360) RETURNING id`, [c.id, c.scopes, c.dataTypes, userId, c.mappingVersion, `Sandbox — ${account}`]);
    await audit(db, { tenantId, actorType: 'user', actorUserId: userId, action: 'integration.sandbox_connected', targetType: 'integration', targetId: conn.id, after: { provider: c.id } });
    await enqueue(db, 'integrations.sync', { connectionId: conn.id, kind: 'initial' }, { tenantId, idempotencyKey: `sync:${conn.id}:initial` });
    return { connectionId: conn.id, authorizeUrl: null, scopes: c.scopes, explanation: `${c.name} creates synthetic test data only. No real account is connected.` };
  }
  if (c.authMethod !== 'oauth2' || !c.connect) throw badRequest(`${c.name} is used through Universal AI Intake; no account connection is needed`);
  const missing = c.configured();
  if (missing) throw badRequest(missing);
  const state = randomToken();
  const conn = await one(db, `INSERT INTO integration_connections (tenant_id, provider_id, status, scopes, data_types, can_read, can_write, oauth_state_hash, created_by, mapping_version, external_account)
    VALUES (app_tenant(), $1, 'pending_authorization', $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
    [c.id, c.scopes, c.dataTypes, c.capabilities.read, c.capabilities.write, sha256(state), userId, c.mappingVersion, account]);
  const { authorizeUrl } = c.connect({ state: `${conn.id}.${state}`, redirectUri: redirectUri(c.id), account });
  await audit(db, { tenantId, actorType: 'user', actorUserId: userId, action: 'integration.authorization_started', targetType: 'integration', targetId: conn.id, after: { provider: c.id, scopes: c.scopes } });
  return { connectionId: conn.id, authorizeUrl, scopes: c.scopes, explanation: `${c.name} will grant read access to: ${c.dataTypes.join(', ')}. Your password is never shared with this platform.` };
}

/** OAuth callback: verify state, exchange code, store encrypted token reference, validate, discover, start initial sync. */
export async function completeConnection(db: Db, connectionId: string, stateToken: string, query: Record<string, string>) {
  const conn = await one(db, `SELECT * FROM integration_connections WHERE id = $1 FOR UPDATE`, [connectionId]);
  if (!conn || conn.status !== 'pending_authorization' || conn.oauth_state_hash !== sha256(stateToken)) throw badRequest('Authorization request is invalid or expired');
  const c = getConnector(conn.provider_id)!;
  const creds = await c.completeAuthorization!({ query, redirectUri: redirectUri(c.id) });
  const v = await c.validateConnection!(creds);
  if (!v.ok) {
    await db.query(`UPDATE integration_connections SET status = 'error', last_error = $2, oauth_state_hash = NULL WHERE id = $1`, [connectionId, v.error]);
    return { ok: false, error: v.error };
  }
  const credId = await saveCredentials(db, c.id, creds);
  const resources = await c.getAvailableResources?.(creds).catch(() => []) ?? [];
  const scopes = (await c.getGrantedScopes?.(creds)) ?? creds.scopes;
  await db.query(`UPDATE integration_connections SET status = 'connected', credential_id = $2, scopes = $3, external_account = $4, oauth_state_hash = NULL, last_error = NULL, config = config || $5 WHERE id = $1`,
    [connectionId, credId, scopes, creds.account, JSON.stringify({ resources })]);
  await audit(db, { tenantId: conn.tenant_id, actorType: 'user', actorUserId: conn.created_by, action: 'integration.connected', targetType: 'integration', targetId: connectionId, after: { provider: c.id, account: creds.account, scopes } });
  await enqueue(db, 'integrations.sync', { connectionId, kind: 'initial' }, { tenantId: conn.tenant_id, idempotencyKey: `sync:${connectionId}:initial` });
  return { ok: true };
}

/** Write a canonical batch with lineage to a dataset for this sync run. */
async function ingestBatches(db: Db, conn: any, batches: CanonicalBatch[], label: string) {
  const main = batches.find((b) => b.entity === 'transaction' || b.entity === 'expense')?.entity ?? batches[0]?.entity ?? 'transaction';
  const ds = await one(db, `INSERT INTO datasets (tenant_id, name, source_type, source_connection_id, owner_user_id, domain, target_entity, status, mapping_version) VALUES (app_tenant(), $1, 'integration', $2, $3, $4, $5, 'importing', $6) RETURNING id`,
    [label, conn.id, conn.created_by, entityDomain(main), main, conn.mapping_version]);
  const stats: Record<string, number> = {}; let imported = 0; let duplicates = 0; let invalid = 0; let from: string | null = null; let to: string | null = null;
  // Customers and products first so transactions link to them.
  const order: Entity[] = ['customer', 'product', 'supplier', 'expense', 'inventory', 'transaction'];
  for (const entity of order) {
    for (const b of batches.filter((x) => x.entity === entity)) {
      const rows = b.rows.filter((r) => {
        // Same required fields as file intake (canonical schema); rows missing them are counted, not imported.
        const ok = SCHEMAS[entity].fields.filter((f) => f.required).every((f) => r[f.key] !== null && r[f.key] !== undefined && r[f.key] !== '' && (!['money', 'number'].includes(f.type) || Number.isFinite(Number(r[f.key]))));
        if (!ok) invalid++;
        return ok;
      }).map((r) => ({ normalized: r as Record<string, any>, dedupe_key: (r._dedupe as string) ?? dedupeKey(entity, r as Record<string, any>) }));
      const w = await writeCanonical(db, entity, rows, { fileId: null, datasetId: ds.id, connectionId: conn.id });
      imported += w.imported; duplicates += w.duplicates;
      for (const [k, v] of Object.entries(w.created)) stats[k] = (stats[k] ?? 0) + v;
      if (w.dateFrom && (!from || w.dateFrom < from)) from = w.dateFrom;
      if (w.dateTo && (!to || w.dateTo > to)) to = w.dateTo;
    }
  }
  await db.query(`UPDATE datasets SET status = 'imported', record_count = $2, imported_count = $3, duplicate_count = $4, error_count = $5, date_from = $6, date_to = $7, imported_at = now(), validation_state = $8 WHERE id = $1`,
    [ds.id, imported + duplicates + invalid, imported, duplicates, invalid, from, to, JSON.stringify({ created: stats })]);
  return { datasetId: ds.id, imported, duplicates, invalid, created: stats };
}

export async function runSync(db: Db, p: { connectionId: string; kind: 'initial' | 'incremental' }) {
  const conn = await one(db, `SELECT * FROM integration_connections WHERE id = $1 FOR UPDATE`, [p.connectionId]);
  if (!conn || ['revoked', 'pending_authorization'].includes(conn.status)) return;
  if (conn.status === 'expired') throw new PermanentError('Credentials expired; reconnect required');
  const c = getConnector(conn.provider_id);
  if (c?.syncNative) {
    const run = await one(db, `INSERT INTO sync_runs (tenant_id, connection_id, kind, status) VALUES (app_tenant(), $1, $2, 'running') RETURNING id`, [conn.id, p.kind]);
    const stats = await c.syncNative(db, conn);
    await db.query(`UPDATE sync_runs SET status = 'succeeded', stats = $2, finished_at = now() WHERE id = $1`, [run.id, JSON.stringify(stats)]);
    await db.query(`UPDATE integration_connections SET status = 'connected', last_sync_at = now(), last_success_at = now(), last_error = NULL, consecutive_failures = 0, cursor = $2 WHERE id = $1`, [conn.id, JSON.stringify({ lastDay: new Date().toISOString().slice(0, 10) })]);
    await audit(db, { tenantId: conn.tenant_id, actorType: 'integration', action: 'integration.synced', targetType: 'integration', targetId: conn.id, after: stats });
    return stats;
  }
  if (!c?.fetchInitialData) throw new PermanentError('Connector does not support sync');
  const run = await one(db, `INSERT INTO sync_runs (tenant_id, connection_id, kind, status) VALUES (app_tenant(), $1, $2, 'running') RETURNING id`, [conn.id, p.kind]);
  await db.query(`UPDATE integration_connections SET status = 'syncing', last_sync_at = now() WHERE id = $1`, [conn.id]);
  try {
    let creds = await loadCredentials(db, conn.credential_id);
    if (creds.expiresAt && Date.parse(creds.expiresAt) < Date.now() + 60000 && c.refreshCredentials) {
      creds = await c.refreshCredentials(creds);
      const newId = await saveCredentials(db, c.id, creds);
      await db.query(`UPDATE credentials SET revoked_at = now() WHERE id = $1`, [conn.credential_id]);
      await db.query(`UPDATE integration_connections SET credential_id = $2 WHERE id = $1`, [conn.id, newId]);
    }
    const r = p.kind === 'initial' ? await c.fetchInitialData(creds, conn.cursor) : await c.fetchIncrementalData!(creds, conn.cursor);
    const stats = await ingestBatches(db, conn, r.batches, `${c.name} ${p.kind} sync ${new Date().toISOString().slice(0, 16)}`);
    await db.query(`UPDATE sync_runs SET status = 'succeeded', stats = $2, finished_at = now() WHERE id = $1`, [run.id, JSON.stringify(stats)]);
    await db.query(`UPDATE integration_connections SET status = 'connected', cursor = $2, last_success_at = now(), last_error = NULL, consecutive_failures = 0 WHERE id = $1`, [conn.id, JSON.stringify(r.cursor)]);
    await audit(db, { tenantId: conn.tenant_id, actorType: 'integration', action: 'integration.synced', targetType: 'integration', targetId: conn.id, after: stats });
    if (stats.imported) await enqueue(db, 'intelligence.refresh', { reason: 'sync', datasetId: stats.datasetId }, { tenantId: conn.tenant_id, idempotencyKey: `refresh:${stats.datasetId}` });
    return stats;
  } catch (e) {
    const msg = (e as Error).message;
    const auth = e instanceof ConnectorAuthError;
    // The sync failure is recorded in a separate transaction by the dead-letter / failure handler below when we rethrow;
    // auth failures are permanent: mark expired and notify immediately.
    if (auth) {
      await db.query(`UPDATE sync_runs SET status = 'failed', error = $2, finished_at = now() WHERE id = $1`, [run.id, msg]);
      await db.query(`UPDATE integration_connections SET status = 'expired', last_error = $2, consecutive_failures = consecutive_failures + 1 WHERE id = $1`, [conn.id, msg]);
      await notifyFailure(db, conn, `${c.name}: reconnection required`, msg);
      return;
    }
    throw e; // transient → retried with backoff by the queue
  }
}

async function notifyFailure(db: Db, conn: any, title: string, body: string) {
  const who = await recipientsWith(db, 'integrations:manage');
  await notify(db, who, { tenantId: conn.tenant_id, type: 'integration', severity: 'warning', title, body, sourceType: 'integration', sourceId: conn.id, link: '/integrations', dedupeKey: `int-fail:${conn.id}:${new Date().toISOString().slice(0, 13)}` });
}

export async function disconnect(db: Db, tenantId: string, userId: string, connectionId: string) {
  const conn = await one(db, `SELECT * FROM integration_connections WHERE id = $1 FOR UPDATE`, [connectionId]);
  if (!conn) throw notFound('Connection');
  if (conn.status === 'revoked') throw conflict('Already disconnected');
  let providerRevocation: unknown = 'not applicable';
  if (conn.credential_id) {
    const c = getConnector(conn.provider_id);
    const creds = await loadCredentials(db, conn.credential_id).catch(() => null);
    if (creds && c?.disconnect) providerRevocation = await c.disconnect(creds);
    // Local credential material is destroyed regardless of provider result.
    await db.query(`UPDATE credentials SET revoked_at = now(), ciphertext = '\\x00', iv = '\\x00', tag = '\\x00' WHERE id = $1`, [conn.credential_id]);
  }
  await db.query(`UPDATE integration_connections SET status = 'revoked', revoked_at = now() WHERE id = $1`, [connectionId]);
  await db.query(`UPDATE jobs SET status = 'dead', last_error = 'connection revoked' WHERE status = 'queued' AND type LIKE 'integrations.%' AND payload->>'connectionId' = $1`, [connectionId]);
  await audit(db, { tenantId, actorType: 'user', actorUserId: userId, action: 'integration.disconnected', targetType: 'integration', targetId: connectionId, after: { providerRevocation } });
  return { revoked: true, providerRevocation };
}

export async function processWebhook(db: Db, p: { eventId: string }) {
  const ev = await one(db, `SELECT w.*, c.provider_id, c.status AS conn_status, c.created_by, c.mapping_version, c.tenant_id AS t FROM webhook_events w JOIN integration_connections c ON c.id = w.connection_id WHERE w.id = $1 FOR UPDATE`, [p.eventId]);
  if (!ev || ev.processed_at || ev.conn_status === 'revoked') return;
  const c = getConnector(ev.provider_id)!;
  if (c.webhookTriggersSync) {
    await enqueue(db, 'integrations.sync', { connectionId: ev.connection_id, kind: 'incremental' }, { tenantId: ev.tenant_id, idempotencyKey: `sync:${ev.connection_id}:wh:${Math.floor(Date.now() / 60000)}` });
    await db.query(`UPDATE webhook_events SET processed_at = now() WHERE id = $1`, [ev.id]);
    return;
  }
  const batches = c.receiveWebhook?.(ev.topic, ev.payload) ?? [];
  if (batches.some((b) => b.rows.length)) await ingestBatches(db, { id: ev.connection_id, tenant_id: ev.tenant_id, created_by: ev.created_by, mapping_version: ev.mapping_version }, batches, `${c.name} webhook ${ev.topic}`);
  await db.query(`UPDATE webhook_events SET processed_at = now() WHERE id = $1`, [ev.id]);
}

export function registerIntegrationJobs() {
  registerJob('integrations.sync', (db, p) => runSync(db, p).then(() => {}));
  registerJob('integrations.sync:dead', async (db, p) => {
    const conn = await one(db, `UPDATE integration_connections SET status = 'error', last_error = $2, consecutive_failures = consecutive_failures + 1 WHERE id = $1 RETURNING *`, [p.connectionId, String(p.error).slice(0, 500)]);
    await db.query(`UPDATE sync_runs SET status = 'failed', error = $2, finished_at = now() WHERE connection_id = $1 AND status = 'running'`, [p.connectionId, String(p.error).slice(0, 500)]);
    if (conn) await notifyFailure(db, conn, `${getConnector(conn.provider_id)?.name ?? 'Integration'} sync failed`, String(p.error).slice(0, 300));
  });
  registerJob('integrations.webhook', (db, p) => processWebhook(db, p));
}

/** Scheduler: enqueue incremental syncs that are due (idempotent per connection per interval bucket). */
export async function enqueueDueSyncs(db: Db) {
  const due = await many(db, `SELECT id, tenant_id, sync_interval_minutes FROM integration_connections WHERE status IN ('connected','error') AND credential_id IS NOT NULL
     AND (last_sync_at IS NULL OR last_sync_at < now() - make_interval(mins => sync_interval_minutes))`);
  for (const d of due) {
    const bucket = Math.floor(Date.now() / (d.sync_interval_minutes * 60000));
    await enqueue(db, 'integrations.sync', { connectionId: d.id, kind: 'incremental' }, { tenantId: d.tenant_id, idempotencyKey: `sync:${d.id}:inc:${bucket}` });
  }
  return due.length;
}

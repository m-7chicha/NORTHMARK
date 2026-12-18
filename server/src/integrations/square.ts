import { createHmac, timingSafeEqual } from 'node:crypto';
import { config } from '../config.js';
import { ConnectorAuthError, type CanonicalBatch, type ConnectorCredentials, type ConnectorDef, type SyncResult } from './contract.js';

/** Square (POS) connector: OAuth 2 code flow, orders/catalog/customers sync, refresh tokens, webhooks → incremental sync. */
const base = () => (config.square.env === 'production' ? 'https://connect.squareup.com' : 'https://connect.squareupsandbox.com');
const VERSION = '2025-01-23';
const SCOPES = ['MERCHANT_PROFILE_READ', 'ORDERS_READ', 'ITEMS_READ', 'CUSTOMERS_READ', 'PAYMENTS_READ'];

async function sq(c: ConnectorCredentials, path: string, init: { method?: string; body?: unknown } = {}) {
  const res = await fetch(`${base()}${path}`, {
    method: init.method ?? 'GET', signal: AbortSignal.timeout(30000),
    headers: { authorization: `Bearer ${c.accessToken}`, 'square-version': VERSION, 'content-type': 'application/json', accept: 'application/json' },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  if (res.status === 401 || res.status === 403) throw new ConnectorAuthError('Square rejected the access token (revoked or expired)');
  if (res.status === 429) throw new Error('Square rate limit reached; will retry with backoff');
  if (!res.ok) throw new Error(`Square API error ${res.status}`);
  return res.json() as Promise<any>;
}

const money = (m: any) => (m?.amount === undefined || m?.amount === null ? null : Number(m.amount) / 100);

export function mapSquare(d: { orders: any[]; customers: any[]; items: any[]; locations: any[] }): CanonicalBatch[] {
  const cust = new Map(d.customers.map((c) => [c.id, c]));
  const loc = new Map(d.locations.map((l) => [l.id, l.name]));
  const sku = new Map<string, string>();
  const products: Record<string, unknown>[] = [];
  for (const it of d.items) {
    for (const v of it.item_data?.variations ?? []) {
      const vd = v.item_variation_data ?? {};
      if (vd.sku) sku.set(v.id, vd.sku);
      products.push({ name: (it.item_data.variations.length > 1 ? `${it.item_data.name} — ${vd.name}` : it.item_data.name), sku: vd.sku || `square:${v.id}`, category: null, unit_price: money(vd.price_money), unit_cost: null, currency: vd.price_money?.currency ?? null });
      if (!vd.sku) sku.set(v.id, `square:${v.id}`);
    }
  }
  const tx: Record<string, unknown>[] = [];
  for (const o of d.orders) {
    if (o.state !== 'COMPLETED') continue;
    const c = o.customer_id ? cust.get(o.customer_id) : null;
    for (const li of o.line_items ?? []) {
      tx.push({
        occurred_at: new Date(o.closed_at ?? o.created_at).toISOString(), external_ref: `square:${o.id}`,
        customer_name: c ? [c.given_name, c.family_name].filter(Boolean).join(' ') || c.company_name || c.email_address : null,
        customer_email: c?.email_address?.toLowerCase() ?? null, product_name: li.variation_name && li.variation_name !== 'Regular' ? `${li.name} — ${li.variation_name}` : li.name,
        sku: li.catalog_object_id ? sku.get(li.catalog_object_id) ?? null : null, quantity: Number(li.quantity ?? 1), unit_price: money(li.base_price_money), unit_cost: null,
        amount: money(li.total_money) ?? 0, currency: li.total_money?.currency ?? o.total_money?.currency, channel: 'square_pos', branch: loc.get(o.location_id) ?? null,
      });
    }
  }
  return [
    { entity: 'customer', rows: d.customers.map((c) => ({ name: [c.given_name, c.family_name].filter(Boolean).join(' ') || c.company_name || c.email_address || `Square customer ${c.id}`, email: c.email_address?.toLowerCase() ?? null, phone: c.phone_number ?? null, city: c.address?.locality ?? null, country: c.address?.country ?? null, external_ref: `square:${c.id}` })) },
    { entity: 'product', rows: products },
    { entity: 'transaction', rows: tx },
  ];
}

async function paged(c: ConnectorCredentials, path: string, key: string, max = 200) {
  const out: any[] = []; let cursor: string | undefined; let n = 0;
  do {
    const r = await sq(c, `${path}${path.includes('?') ? '&' : '?'}${cursor ? `cursor=${encodeURIComponent(cursor)}` : ''}`);
    out.push(...(r[key] ?? [])); cursor = r.cursor;
  } while (cursor && ++n < max);
  return out;
}

async function pull(c: ConnectorCredentials, cursor: Record<string, unknown>, incremental: boolean): Promise<SyncResult> {
  const started = new Date().toISOString();
  const locations = (await sq(c, '/v2/locations')).locations ?? [];
  // shortcut: customers and catalog are fetched in full each sync (needed to label orders); switch to their search endpoints with updated_at filters for very large merchants.
  const customers = await paged(c, '/v2/customers?limit=100', 'customers');
  const items = await paged(c, '/v2/catalog/list?types=ITEM', 'objects');
  const orders: any[] = []; let oc: string | undefined; let n = 0;
  const filter: any = { state_filter: { states: ['COMPLETED'] } };
  if (incremental && cursor.updatedAt) filter.date_time_filter = { updated_at: { start_at: cursor.updatedAt } };
  do {
    const r = await sq(c, '/v2/orders/search', { method: 'POST', body: { location_ids: locations.map((l: any) => l.id), limit: 500, cursor: oc, query: { filter, sort: { sort_field: incremental ? 'UPDATED_AT' : 'CREATED_AT', sort_order: 'ASC' } } } });
    orders.push(...(r.orders ?? [])); oc = r.cursor;
  } while (oc && ++n < 200 && locations.length);
  return { batches: mapSquare({ orders, customers, items, locations }), cursor: { updatedAt: started } };
}

export const square: ConnectorDef = {
  id: 'square', name: 'Square POS', category: 'pos', editions: '*', modules: ['data', 'customers', 'products'], authMethod: 'oauth2', scopes: SCOPES,
  dataTypes: ['transaction', 'product', 'customer'], capabilities: { read: true, write: false, webhooks: true }, rateLimit: 'Square per-application limits; 429 retried with backoff',
  syncStrategy: 'initial full pull, incremental by order updated_at every 6h; order webhooks trigger a sync', mappingVersion: '1.0',
  configured: () => (config.square.clientId && config.square.clientSecret ? null : 'Square app credentials are not configured (set SQUARE_CLIENT_ID and SQUARE_CLIENT_SECRET)'),
  connect({ state, redirectUri }) {
    const q = new URLSearchParams({ client_id: config.square.clientId!, scope: SCOPES.join(' '), session: 'false', state, redirect_uri: redirectUri });
    return { authorizeUrl: `${base()}/oauth2/authorize?${q}` };
  },
  async completeAuthorization({ query, redirectUri }) {
    if (query.error) throw new ConnectorAuthError(`Square authorization was declined (${query.error})`);
    const res = await fetch(`${base()}/oauth2/token`, { method: 'POST', signal: AbortSignal.timeout(20000), headers: { 'content-type': 'application/json', 'square-version': VERSION },
      body: JSON.stringify({ client_id: config.square.clientId, client_secret: config.square.clientSecret, code: query.code, grant_type: 'authorization_code', redirect_uri: redirectUri }) });
    if (!res.ok) throw new ConnectorAuthError(`Square token exchange failed (${res.status})`);
    const b = (await res.json()) as any;
    return { accessToken: b.access_token, refreshToken: b.refresh_token, expiresAt: b.expires_at, account: b.merchant_id, scopes: SCOPES };
  },
  async validateConnection(c) { try { await sq(c, '/v2/locations'); return { ok: true }; } catch (e) { return { ok: false, error: (e as Error).message }; } },
  async getAvailableResources(c) { const l = (await sq(c, '/v2/locations')).locations ?? []; return [{ type: 'locations', count: l.length }]; },
  async getGrantedScopes(c) { return c.scopes; },
  fetchInitialData: (c, cur) => pull(c, cur, false),
  fetchIncrementalData: (c, cur) => pull(c, cur, true),
  async refreshCredentials(c) {
    const res = await fetch(`${base()}/oauth2/token`, { method: 'POST', signal: AbortSignal.timeout(20000), headers: { 'content-type': 'application/json', 'square-version': VERSION },
      body: JSON.stringify({ client_id: config.square.clientId, client_secret: config.square.clientSecret, grant_type: 'refresh_token', refresh_token: c.refreshToken }) });
    if (!res.ok) throw new ConnectorAuthError(`Square token refresh failed (${res.status})`);
    const b = (await res.json()) as any;
    return { ...c, accessToken: b.access_token, refreshToken: b.refresh_token ?? c.refreshToken, expiresAt: b.expires_at };
  },
  verifyWebhook(raw, headers, url) {
    const sig = String(headers['x-square-hmacsha256-signature'] ?? '');
    if (!sig || !config.square.webhookKey || !url) return false;
    const expected = createHmac('sha256', config.square.webhookKey).update(url + raw.toString('utf8')).digest('base64');
    return expected.length === sig.length && timingSafeEqual(Buffer.from(expected), Buffer.from(sig));
  },
  webhookEvent: (_h, p) => ({ id: String(p?.event_id ?? ''), topic: String(p?.type ?? 'unknown') }),
  webhookTriggersSync: true,
  validatePayload: (_r, p) => (Array.isArray(p) ? [] : ['payload must be an array']),
  async disconnect(c) {
    const res = await fetch(`${base()}/oauth2/revoke`, { method: 'POST', signal: AbortSignal.timeout(20000), headers: { 'content-type': 'application/json', authorization: `Client ${config.square.clientSecret}`, 'square-version': VERSION },
      body: JSON.stringify({ client_id: config.square.clientId, access_token: c.accessToken }) }).catch((e) => e as Error);
    if (res instanceof Error) return { revoked: false, error: res.message };
    return res.ok ? { revoked: true } : { revoked: false, error: `Square revoke returned ${res.status}` };
  },
};

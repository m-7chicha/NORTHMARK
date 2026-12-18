import { createHmac, timingSafeEqual } from 'node:crypto';
import { config } from '../config.js';
import { ConnectorAuthError, type CanonicalBatch, type ConnectorCredentials, type ConnectorDef, type SyncResult } from './contract.js';

const API = '2025-01';
const SHOP_RE = /^[a-z0-9][a-z0-9-]{0,60}\.myshopify\.com$/;

export const normalizeShop = (s: string) => {
  const shop = s.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  const full = shop.endsWith('.myshopify.com') ? shop : `${shop}.myshopify.com`;
  if (!SHOP_RE.test(full)) throw new ConnectorAuthError('Invalid Shopify store domain');
  return full;
};

function safeEq(a: string, b: string) {
  const x = Buffer.from(a); const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Shopify OAuth callback HMAC: hex HMAC-SHA256 over sorted query params (excluding hmac). */
export function verifyOAuthHmac(query: Record<string, string>, secret: string) {
  const { hmac, signature: _s, ...rest } = query;
  if (!hmac) return false;
  const msg = Object.keys(rest).sort().map((k) => `${k}=${rest[k]}`).join('&');
  return safeEq(createHmac('sha256', secret).update(msg).digest('hex'), hmac);
}

async function shopifyGet(c: ConnectorCredentials, path: string): Promise<{ body: any; next: string | null }> {
  const res = await fetch(path.startsWith('https://') ? path : `https://${c.account}/admin/api/${API}/${path}`, {
    headers: { 'x-shopify-access-token': c.accessToken, accept: 'application/json' }, signal: AbortSignal.timeout(30000),
  });
  if (res.status === 401 || res.status === 403) throw new ConnectorAuthError('Shopify rejected the access token (revoked or expired)');
  if (res.status === 429) throw new Error('Shopify rate limit reached; will retry with backoff');
  if (!res.ok) throw new Error(`Shopify API error ${res.status}`);
  const link = res.headers.get('link') ?? '';
  const next = link.split(',').find((l) => l.includes('rel="next"'))?.match(/<([^>]+)>/)?.[1] ?? null;
  return { body: await res.json(), next };
}

export function mapOrders(orders: any[]): CanonicalBatch[] {
  const rows: Record<string, unknown>[] = [];
  for (const o of orders) {
    if (o.cancelled_at || o.test) continue;
    const customerName = [o.customer?.first_name, o.customer?.last_name].filter(Boolean).join(' ') || o.customer?.email || null;
    for (const li of o.line_items ?? []) {
      const qty = Number(li.quantity ?? 1); const price = Number(li.price ?? 0);
      const discount = (li.discount_allocations ?? []).reduce((s: number, d: any) => s + Number(d.amount ?? 0), 0);
      rows.push({
        occurred_at: new Date(o.created_at).toISOString(), external_ref: `shopify:${o.id}`, customer_name: customerName, customer_email: o.customer?.email?.toLowerCase() ?? o.email?.toLowerCase() ?? null,
        product_name: li.title ?? li.name, sku: li.sku || null, quantity: qty, unit_price: price, unit_cost: null,
        amount: Math.round((price * qty - discount) * 100) / 100, currency: o.currency, channel: 'shopify', branch: null,
      });
    }
  }
  return [{ entity: 'transaction', rows }];
}
export function mapProducts(products: any[]): CanonicalBatch[] {
  return [{ entity: 'product', rows: products.flatMap((p) => (p.variants ?? [{}]).map((v: any) => ({
    name: p.variants?.length > 1 ? `${p.title} — ${v.title}` : p.title, sku: v.sku || null, category: p.product_type || null,
    unit_price: v.price ? Number(v.price) : null, unit_cost: null, currency: null,
  }))) }];
}
export function mapCustomers(customers: any[]): CanonicalBatch[] {
  return [{ entity: 'customer', rows: customers.map((c) => ({
    name: [c.first_name, c.last_name].filter(Boolean).join(' ') || c.email || `Shopify customer ${c.id}`, email: c.email?.toLowerCase() ?? null, phone: c.phone ?? null,
    city: c.default_address?.city ?? null, country: c.default_address?.country ?? null, external_ref: `shopify:${c.id}`,
  })) }];
}

async function pull(c: ConnectorCredentials, cursor: Record<string, unknown>, incremental: boolean): Promise<SyncResult> {
  const since = incremental && cursor.updatedAtMin ? `&updated_at_min=${encodeURIComponent(String(cursor.updatedAtMin))}` : '';
  const started = new Date().toISOString();
  const all = async (path: string, key: string) => {
    const out: any[] = []; let next: string | null = path; let pages = 0;
    while (next && pages++ < 200) { const r = await shopifyGet(c, next); out.push(...(r.body[key] ?? [])); next = r.next; }
    return out;
  };
  const batches = [
    ...mapCustomers(await all(`customers.json?limit=250${since}`, 'customers')),
    ...mapProducts(await all(`products.json?limit=250${since}`, 'products')),
    ...mapOrders(await all(`orders.json?status=any&limit=250${since}`, 'orders')),
  ];
  return { batches, cursor: { updatedAtMin: started } };
}

export const shopify: ConnectorDef = {
  id: 'shopify', name: 'Shopify', category: 'ecommerce', editions: '*', modules: ['data', 'customers', 'products'],
  authMethod: 'oauth2', scopes: config.shopify.scopes, dataTypes: ['transaction', 'product', 'customer'],
  capabilities: { read: true, write: false, webhooks: true }, rateLimit: 'REST leaky bucket 2 req/s', syncStrategy: 'initial full pull, then incremental by updated_at_min every 6h + order webhooks', mappingVersion: '1.0',
  configured: () => (config.shopify.clientId && config.shopify.clientSecret ? null : 'Shopify app credentials are not configured (set SHOPIFY_CLIENT_ID and SHOPIFY_CLIENT_SECRET)'),

  connect({ state, redirectUri, account }) {
    const shop = normalizeShop(account);
    const q = new URLSearchParams({ client_id: config.shopify.clientId!, scope: config.shopify.scopes.join(','), redirect_uri: redirectUri, state });
    return { authorizeUrl: `https://${shop}/admin/oauth/authorize?${q}` };
  },
  async completeAuthorization({ query }) {
    if (!verifyOAuthHmac(query, config.shopify.clientSecret!)) throw new ConnectorAuthError('Shopify callback signature is invalid');
    const shop = normalizeShop(query.shop);
    const res = await fetch(`https://${shop}/admin/oauth/access_token`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(20000),
      body: JSON.stringify({ client_id: config.shopify.clientId, client_secret: config.shopify.clientSecret, code: query.code }),
    });
    if (!res.ok) throw new ConnectorAuthError(`Shopify token exchange failed (${res.status})`);
    const b = (await res.json()) as any;
    return { accessToken: b.access_token, account: shop, scopes: String(b.scope ?? '').split(',').filter(Boolean) };
  },
  async validateConnection(c) {
    try { await shopifyGet(c, 'shop.json'); return { ok: true }; } catch (e) { return { ok: false, error: (e as Error).message }; }
  },
  async getAvailableResources(c) {
    const count = async (p: string) => (await shopifyGet(c, p).catch(() => ({ body: { count: null } }))).body.count ?? null;
    return [{ type: 'orders', count: await count('orders/count.json?status=any') }, { type: 'products', count: await count('products/count.json') }, { type: 'customers', count: await count('customers/count.json') }];
  },
  async getGrantedScopes(c) { return c.scopes; },
  fetchInitialData: (c, cur) => pull(c, cur, false),
  fetchIncrementalData: (c, cur) => pull(c, cur, true),
  verifyWebhook(raw, headers) {
    const sig = String(headers['x-shopify-hmac-sha256'] ?? '');
    if (!sig || !config.shopify.clientSecret) return false;
    return safeEq(createHmac('sha256', config.shopify.clientSecret).update(raw).digest('base64'), sig);
  },
  webhookEvent: (h) => ({ id: String(h['x-shopify-webhook-id'] ?? ''), topic: String(h['x-shopify-topic'] ?? 'unknown') }),
  receiveWebhook(topic, payload) {
    if (topic.startsWith('orders/')) return mapOrders([payload]);
    if (topic.startsWith('products/')) return mapProducts([payload]);
    if (topic.startsWith('customers/')) return mapCustomers([payload]);
    return [];
  },
  mapToCanonicalSchema(resource, payload) {
    return resource === 'orders' ? mapOrders(payload) : resource === 'products' ? mapProducts(payload) : resource === 'customers' ? mapCustomers(payload) : [];
  },
  validatePayload(resource, payload) {
    if (!Array.isArray(payload)) return ['payload must be an array'];
    return resource === 'orders' ? payload.filter((o: any) => !o.id || !o.created_at).map((o: any) => `order ${o.id ?? '?'} missing id/created_at`) : [];
  },
  async disconnect(c) {
    const res = await fetch(`https://${c.account}/admin/api_permissions/current.json`, { method: 'DELETE', headers: { 'x-shopify-access-token': c.accessToken }, signal: AbortSignal.timeout(20000) }).catch((e) => e as Error);
    if (res instanceof Error) return { revoked: false, error: res.message };
    return res.ok || res.status === 401 ? { revoked: true } : { revoked: false, error: `Shopify revoke returned ${res.status}` };
  },
};

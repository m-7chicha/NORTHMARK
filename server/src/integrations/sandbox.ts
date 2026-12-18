import { type Db, many, one } from '../db/pool.js';
import type { ConnectorDef } from './contract.js';
import { createOrder, transitionOrder } from '../modules/commerce.js';

/**
 * Sandbox connectors: clearly labelled test connections that generate SYNTHETIC data through the same
 * sync framework as real connectors (sync runs, connection status, audit, stale-sync detection).
 * They exist so a workspace can be exercised without real accounts. Every record they write has
 * `synthetic = true` and the connection's account name says "Sandbox".
 */
export interface NativeSyncStats { created: Record<string, number>; note: string }

// Small deterministic generator so the same connection and day always produce the same data.
function rng(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; };
}
const day = (d: Date) => d.toISOString().slice(0, 10);
const daysSince = (cursor: Record<string, unknown>, max: number) => {
  const today = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');
  const from = cursor.lastDay ? new Date(new Date(String(cursor.lastDay) + 'T00:00:00Z').getTime() + 86400000) : new Date(today.getTime() - (max - 1) * 86400000);
  const out: Date[] = [];
  for (let d = from; d <= today && out.length < max; d = new Date(d.getTime() + 86400000)) out.push(d);
  return out;
};

const base = (id: string, name: string, category: ConnectorDef['category'], editions: string[], dataTypes: string[], blurb: string): ConnectorDef => ({
  id, name: `${name} (sandbox)`, category, editions, modules: ['data'], authMethod: 'sandbox', scopes: ['sandbox:read'], dataTypes: dataTypes as any,
  capabilities: { read: true, write: false, webhooks: false }, rateLimit: 'n/a', syncStrategy: `${blurb} Synthetic data for testing only.`, mappingVersion: 'sandbox-1', configured: () => null,
});

const ECOM = ['ecommerce'];

export const sandboxStore: ConnectorDef & { syncNative: (db: Db, conn: any) => Promise<NativeSyncStats> } = {
  ...base('sandbox_store', 'Demo online store', 'ecommerce', ECOM, ['transaction', 'customer', 'product'], 'New orders and status updates each sync.'),
  async syncNative(db, conn) {
    const products = await many(db, `SELECT id, unit_price FROM products WHERE kind = 'product' AND status = 'active' AND deleted_at IS NULL AND unit_price IS NOT NULL`);
    const customers = await many(db, `SELECT id, region FROM customers WHERE deleted_at IS NULL LIMIT 200`);
    const campaigns = await many(db, `SELECT id FROM campaigns WHERE status = 'active'`);
    const owner = conn.created_by;
    const created = { orders: 0, confirmed: 0, shipped: 0 };
    if (!products.length || !customers.length) return { created, note: 'No products or customers to build orders from.' };
    const regions = ['Alger', 'Oran', 'Constantine', 'Blida', 'Sétif'];
    for (const d of daysSince(conn.cursor ?? {}, 3)) {
      const r = rng(`${conn.id}:${day(d)}`);
      const n = 1 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++) {
        const c = customers[Math.floor(r() * customers.length)], p = products[Math.floor(r() * products.length)];
        await createOrder(db, owner, { channel: 'sandbox_store', externalRef: `SBX-${day(d).replace(/-/g, '')}-${i + 1}`, customerId: c.id, orderedAt: new Date(d.getTime() + (9 + i * 3) * 3600000).toISOString(),
          paymentMethod: r() < 0.8 ? 'cod' : 'card', shippingFee: 400, region: c.region ?? regions[Math.floor(r() * regions.length)], campaignId: campaigns.length && r() < 0.6 ? campaigns[Math.floor(r() * campaigns.length)].id : null,
          connectionId: conn.id, lines: [{ productId: p.id, quantity: 1 + Math.floor(r() * 2) }], synthetic: true }).then(() => created.orders++).catch(() => undefined);
      }
    }
    // Move older sandbox orders along their lifecycle, the way a store would report them.
    const cur = (await one(db, `SELECT currency FROM tenants`)).currency;
    const provider = await one(db, `SELECT id FROM delivery_providers WHERE active ORDER BY name LIMIT 1`);
    for (const o of await many(db, `SELECT id, status FROM orders WHERE connection_id = $1 AND status IN ('new','confirmed') AND ordered_at < now() - interval '1 day' LIMIT 50`, [conn.id])) {
      const r = rng(`${o.id}:advance`);
      if (o.status === 'new') { await transitionOrder(db, owner, cur, o.id, r() < 0.85 ? { to: 'confirmed' } : { to: 'cancelled', reason: 'Customer unreachable' }, true); created.confirmed++; }
      else if (provider) { await transitionOrder(db, owner, cur, o.id, { to: 'shipped', providerId: provider.id, shippingCost: 450, trackingNumber: `SBX${o.id.slice(0, 6)}`, expectedAt: day(new Date(Date.now() + 3 * 86400000)) }, true); created.shipped++; }
    }
    return { created, note: 'Synthetic orders from the sandbox store.' };
  },
};

export const sandboxDelivery: ConnectorDef & { syncNative: (db: Db, conn: any) => Promise<NativeSyncStats> } = {
  ...base('sandbox_delivery', 'Demo delivery company', 'inventory', ECOM, ['transaction'], 'Shipment status and COD collection updates.'),
  async syncNative(db, conn) {
    const cur = (await one(db, `SELECT currency FROM tenants`)).currency;
    const created = { delivered: 0, failed: 0, collected: 0 };
    for (const s of await many(db, `SELECT s.id, s.order_id, s.cod_expected FROM shipments s JOIN orders o ON o.id = s.order_id WHERE s.status = 'in_transit' AND s.shipped_at < now() - interval '2 days' AND o.synthetic LIMIT 100`)) {
      const r = rng(`${s.id}:deliver`);
      if (r() < 0.85) {
        await transitionOrder(db, conn.created_by, cur, s.order_id, { to: 'delivered' }, true); created.delivered++;
        if (Number(s.cod_expected) > 0) { await db.query(`UPDATE shipments SET cod_collected = cod_expected, cod_collected_at = now() WHERE id = $1`, [s.id]); await db.query(`UPDATE orders SET payment_status = 'collected' WHERE id = $1`, [s.order_id]); created.collected++; }
      } else { await transitionOrder(db, conn.created_by, cur, s.order_id, { to: 'returned', reason: 'Recipient refused', failedDelivery: true }, true); created.failed++; }
    }
    return { created, note: 'Synthetic delivery outcomes.' };
  },
};

const adsSync = (platform: 'meta' | 'tiktok') => async (db: Db, conn: any): Promise<NativeSyncStats> => {
  const camps = await many(db, `SELECT c.id, (SELECT avg(spend) FROM ad_metrics m WHERE m.campaign_id = c.id AND m.ad_group_id IS NULL AND m.day >= current_date - 14)::float AS spend,
      (SELECT avg(impressions) FROM ad_metrics m WHERE m.campaign_id = c.id AND m.ad_group_id IS NULL AND m.day >= current_date - 14)::float AS imp,
      (SELECT avg(clicks) FROM ad_metrics m WHERE m.campaign_id = c.id AND m.ad_group_id IS NULL AND m.day >= current_date - 14)::float AS clicks
    FROM campaigns c WHERE c.platform = $1 AND c.status = 'active'`, [platform]);
  let rows = 0;
  const yesterday = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z').getTime() - 86400000;
  for (const d of daysSince(conn.cursor ?? {}, 7).filter((x) => x.getTime() <= yesterday)) for (const c of camps) {
    const r = rng(`${c.id}:${day(d)}`); const k = 0.85 + r() * 0.3;
    const spend = Math.round((c.spend ?? 3000) * k), imp = Math.round((c.imp ?? 20000) * k), clicks = Math.round((c.clicks ?? 300) * k);
    await db.query(`INSERT INTO ad_metrics (tenant_id, campaign_id, ad_group_id, day, spend, impressions, clicks, reported_conversions, source, synthetic) VALUES (app_tenant(), $1, NULL, $2,$3,$4,$5,$6,'integration', true)
      ON CONFLICT (campaign_id, ad_group_id, day) DO NOTHING`, [c.id, day(d), spend, imp, clicks, Math.round(clicks * 0.02)]);
    rows++;
  }
  return { created: { ad_days: rows }, note: `Synthetic ${platform} ad reporting.` };
};

export const sandboxMetaAds = { ...base('sandbox_meta_ads', 'Demo Meta Ads account', 'social_ads', ECOM, ['expense'], 'Daily campaign spend, impressions, clicks and platform-reported conversions.'), syncNative: adsSync('meta') };
export const sandboxTiktokAds = { ...base('sandbox_tiktok_ads', 'Demo TikTok Ads account', 'social_ads', ECOM, ['expense'], 'Daily campaign reporting.'), syncNative: adsSync('tiktok') };

export const sandboxMeta = {
  ...base('sandbox_meta', 'Demo Instagram & Facebook page', 'social_ads', ECOM, ['customer'], 'Organic post and Reel insights.'),
  async syncNative(db: Db, conn: any): Promise<NativeSyncStats> {
    const products = await many(db, `SELECT id, name FROM products WHERE kind = 'product' AND deleted_at IS NULL LIMIT 20`);
    let n = 0;
    for (const d of daysSince(conn.cursor ?? {}, 6)) {
      const r = rng(`${conn.id}:post:${day(d)}`);
      if (r() > 0.4 || !products.length) continue;
      const fmt = r() < 0.55 ? 'reel' : 'post', p = products[Math.floor(r() * products.length)];
      const reach = Math.round((fmt === 'reel' ? 9000 : 3500) * (0.6 + r()));
      await db.query(`INSERT INTO content_posts (tenant_id, platform, external_id, format, caption, product_id, published_at, reach, impressions, views, likes, comments, shares, saves, connection_id, synthetic)
        VALUES (app_tenant(), 'instagram', $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, true) ON CONFLICT DO NOTHING`,
        [`sbx-${day(d)}`, fmt, `${p.name} — sandbox post`, p.id, new Date(d.getTime() + 18 * 3600000), reach, Math.round(reach * 1.4), fmt === 'reel' ? Math.round(reach * 1.8) : null,
          Math.round(reach * (fmt === 'reel' ? 0.06 : 0.035)), Math.round(reach * 0.004), Math.round(reach * 0.003), Math.round(reach * 0.005), conn.id]);
      n++;
    }
    return { created: { posts: n }, note: 'Synthetic organic insights.' };
  },
};

export const sandboxAccounting = {
  ...base('sandbox_accounting', 'Demo accounting export', 'accounting', ['sme', 'universal-starter', 'services'], ['expense'], 'Monthly expense export.'),
  async syncNative(db: Db, conn: any): Promise<NativeSyncStats> {
    // The accounting export only reports new recurring expenses that are not recorded yet for this month.
    const r = await db.query(`INSERT INTO expenses (tenant_id, occurred_at, category, description, amount, currency, recurring, dedupe_key, synthetic)
      SELECT app_tenant(), date_trunc('month', current_date) + interval '4 days', category, description, amount, currency, recurring, 'sbx:' || coalesce(description, category) || ':' || to_char(current_date, 'YYYY-MM'), true
        FROM (SELECT DISTINCT ON (category, coalesce(description,'')) category, description, amount, currency, recurring FROM expenses WHERE recurring = 'monthly' AND deleted_at IS NULL ORDER BY category, coalesce(description,''), occurred_at DESC) x
      ON CONFLICT (tenant_id, dedupe_key) DO NOTHING`);
    return { created: { expenses: r.rowCount ?? 0 }, note: `Synthetic accounting export (${conn.external_account}).` };
  },
};

export const SANDBOX_CONNECTORS = [sandboxStore, sandboxDelivery, sandboxMetaAds, sandboxTiktokAds, sandboxMeta, sandboxAccounting];

import { type Db, many, one } from '../db/pool.js';
import { badRequest, notFound } from '../lib/errors.js';

/**
 * Stock is the sum of signed stock movements — never a typed-in number. Every sale, received purchase,
 * order shipment, return, damage and confirmed count adjustment is a movement, so the history explains
 * the current quantity. Velocity uses sale movements, so it works the same for shop sales and online orders.
 */

export type MovementKind = 'opening' | 'in' | 'out' | 'sale' | 'return' | 'adjustment' | 'damaged' | 'expired';
export interface MovementInput {
  productId: string; kind: MovementKind; quantity: number; unitCost?: number | null; reason?: string | null;
  refType?: string | null; refId?: string | null; expiresOn?: string | null; occurredAt?: string | Date | null;
  userId?: string | null; source?: 'manual' | 'import' | 'sale' | 'order' | 'purchase' | 'count' | 'integration'; synthetic?: boolean;
}

const SIGN: Record<MovementKind, 1 | -1 | 0> = { opening: 1, in: 1, return: 1, out: -1, sale: -1, damaged: -1, expired: -1, adjustment: 0 };

/** Record a movement. Quantity is given as a positive amount, except adjustments which are signed. */
export async function recordMovement(db: Db, m: MovementInput) {
  if (!Number.isFinite(m.quantity) || m.quantity === 0) throw badRequest('Quantity must be a non-zero number');
  const sign = SIGN[m.kind];
  const qty = sign === 0 ? m.quantity : sign * Math.abs(m.quantity);
  const r = await one(db, `INSERT INTO stock_movements (tenant_id, product_id, kind, quantity, unit_cost, reason, ref_type, ref_id, expires_on, occurred_at, created_by, source, synthetic)
    VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7,$8, coalesce($9::timestamptz, now()), $10, $11, $12) RETURNING *`,
    [m.productId, m.kind, qty, m.unitCost ?? null, m.reason ?? null, m.refType ?? null, m.refId ?? null, m.expiresOn ?? null, m.occurredAt ?? null, m.userId ?? null, m.source ?? 'manual', m.synthetic ?? false]);
  return r;
}

export async function onHand(db: Db, productId: string): Promise<number> {
  const r = await one(db, `SELECT coalesce(sum(quantity),0)::float AS q FROM stock_movements WHERE product_id = $1`, [productId]);
  return r.q;
}

export interface StockOptions { slowDays?: number; coverDays?: number; weakMargin?: number; productId?: string }

/** One row per product with stock position, demand, value and plain flags. */
export async function stockLevels(db: Db, o: StockOptions = {}) {
  const slowDays = o.slowDays ?? 45, coverDays = o.coverDays ?? 7, weak = o.weakMargin ?? 0.15;
  const rows = await many(db, `
    WITH mv AS (
      SELECT product_id, sum(quantity)::float AS qty, max(occurred_at) AS last_movement_at,
             max(occurred_at) FILTER (WHERE kind = 'sale') AS last_sale_at,
             (-sum(quantity) FILTER (WHERE kind = 'sale' AND occurred_at >= now() - interval '30 days'))::float AS sold_30,
             (-sum(quantity) FILTER (WHERE kind = 'sale' AND occurred_at >= now() - interval '90 days'))::float AS sold_90,
             (-sum(quantity) FILTER (WHERE kind = 'sale' AND occurred_at >= now() - interval '60 days' AND occurred_at < now() - interval '30 days'))::float AS sold_prev_30,
             count(*) FILTER (WHERE kind = 'sale')::int AS sale_movements,
             min(occurred_at) AS first_movement_at
        FROM stock_movements GROUP BY product_id)
    SELECT p.id, p.sku, p.name, p.category, p.variant, p.image_url, p.status, p.unit_price::float AS price, p.unit_cost::float AS cost,
           p.min_stock::float AS min_stock, p.tracks_expiry, p.supplier_id, s.name AS supplier,
           coalesce(mv.qty, 0) AS qty, mv.last_movement_at, mv.last_sale_at, coalesce(mv.sold_30,0) AS sold_30, coalesce(mv.sold_90,0) AS sold_90,
           coalesce(mv.sold_prev_30,0) AS sold_prev_30, mv.first_movement_at, (mv.product_id IS NOT NULL) AS tracked
      FROM products p LEFT JOIN mv ON mv.product_id = p.id LEFT JOIN suppliers s ON s.id = p.supplier_id
     WHERE p.deleted_at IS NULL AND p.kind = 'product' AND ($1::uuid IS NULL OR p.id = $1)
     ORDER BY p.name`, [o.productId ?? null]);
  return rows.map((r) => {
    const perDay = r.sold_30 / 30;
    const daysCover = perDay > 0 ? Math.round((r.qty / perDay) * 10) / 10 : null;
    const margin = r.price && r.cost !== null && r.price > 0 ? (r.price - r.cost) / r.price : null;
    const idleDays = r.last_sale_at ? Math.floor((Date.now() - new Date(r.last_sale_at).getTime()) / 86400000) : r.first_movement_at ? Math.floor((Date.now() - new Date(r.first_movement_at).getTime()) / 86400000) : null;
    const flags: string[] = [];
    if (r.tracked && r.qty <= 0) flags.push('out_of_stock');
    else if (r.tracked && ((r.min_stock !== null && r.qty <= r.min_stock) || (daysCover !== null && daysCover < coverDays))) flags.push('low_stock');
    if (r.tracked && r.qty > 0 && idleDays !== null && idleDays >= slowDays) flags.push('slow_moving');
    if (margin !== null && margin < weak) flags.push('weak_margin');
    // Suggested reorder: two weeks of demand plus the minimum, minus what is on hand. Only when demand is known.
    const reorderQty = perDay > 0 ? Math.max(0, Math.ceil(perDay * 14 + (r.min_stock ?? 0) - r.qty)) : null;
    return {
      ...r, perDay: Math.round(perDay * 100) / 100, daysCover, marginPct: margin === null ? null : Math.round(margin * 1000) / 10,
      stockValue: r.cost !== null ? Math.round(r.qty * r.cost * 100) / 100 : null, idleDays, flags,
      reorderQty: flags.includes('low_stock') || flags.includes('out_of_stock') ? reorderQty : null,
      demandChangePct: r.sold_prev_30 > 0 ? Math.round(((r.sold_30 - r.sold_prev_30) / r.sold_prev_30) * 1000) / 10 : null,
    };
  });
}

/**
 * Batches with a recorded expiry date that may still be on the shelf. Remaining quantity is a FIFO
 * estimate: what is on hand now, minus everything received after this batch, capped at the batch size.
 */
export async function expiringBatches(db: Db, withinDays = 14) {
  const rows = await many(db, `
    SELECT m.id, m.product_id, p.name, m.expires_on, m.quantity::float AS received, (m.expires_on - current_date) AS days_left, p.unit_cost::float AS cost,
           greatest(0, least(m.quantity,
             (SELECT coalesce(sum(quantity),0) FROM stock_movements x WHERE x.product_id = m.product_id)
             - (SELECT coalesce(sum(quantity),0) FROM stock_movements y WHERE y.product_id = m.product_id AND y.quantity > 0 AND y.kind IN ('in','opening') AND y.occurred_at > m.occurred_at)))::float AS possibly_left
      FROM stock_movements m JOIN products p ON p.id = m.product_id
     WHERE m.expires_on IS NOT NULL AND m.quantity > 0 AND m.expires_on <= current_date + $1::int AND m.expires_on >= current_date - 30
     ORDER BY m.expires_on`, [withinDays]);
  return rows.filter((r) => r.possibly_left > 0);
}

/**
 * Supplier cost changes per product and supplier: the current purchase cost against the last different
 * cost before it (the price before the change), so a rise stays visible after several orders at the new price.
 */
export async function supplierPriceChanges(db: Db, minChangePct = 5) {
  const rows = await many(db, `
    WITH h AS (
      SELECT pl.product_id, pu.supplier_id, pl.unit_cost::float AS cost, pu.ordered_at
        FROM purchase_lines pl JOIN purchases pu ON pu.id = pl.purchase_id
       WHERE pl.product_id IS NOT NULL AND pu.status <> 'cancelled' AND pu.ordered_at >= now() - interval '180 days'),
    latest AS (SELECT DISTINCT ON (product_id, supplier_id) * FROM h ORDER BY product_id, supplier_id, ordered_at DESC)
    SELECT l.product_id, l.supplier_id, l.cost, l.ordered_at, b.cost AS prev_cost, b.ordered_at AS prev_at,
           (SELECT min(x.ordered_at) FROM h x WHERE x.product_id = l.product_id AND x.supplier_id = l.supplier_id AND x.ordered_at > b.ordered_at) AS changed_at,
           p.name AS product, p.unit_price::float AS price, s.name AS supplier,
           round(((l.cost - b.cost) / nullif(b.cost,0) * 100)::numeric, 1)::float AS change_pct
      FROM latest l
      JOIN LATERAL (SELECT cost, ordered_at FROM h WHERE h.product_id = l.product_id AND h.supplier_id = l.supplier_id AND h.ordered_at < l.ordered_at AND h.cost <> l.cost ORDER BY ordered_at DESC LIMIT 1) b ON true
      JOIN products p ON p.id = l.product_id JOIN suppliers s ON s.id = l.supplier_id`);
  return rows.filter((r) => Math.abs(r.change_pct) >= minChangePct).map((r) => ({
    ...r, marginBefore: r.price ? Math.round(((r.price - r.prev_cost) / r.price) * 1000) / 10 : null,
    marginAfter: r.price ? Math.round(((r.price - r.cost) / r.price) * 1000) / 10 : null,
  }));
}

/** Best current offer per product across suppliers (latest purchase cost from each). */
export async function supplierComparison(db: Db) {
  return many(db, `
    WITH latest AS (
      SELECT DISTINCT ON (pl.product_id, pu.supplier_id) pl.product_id, pu.supplier_id, pl.unit_cost::float AS cost, pu.ordered_at
        FROM purchase_lines pl JOIN purchases pu ON pu.id = pl.purchase_id
       WHERE pl.product_id IS NOT NULL AND pu.status <> 'cancelled'
       ORDER BY pl.product_id, pu.supplier_id, pu.ordered_at DESC)
    SELECT p.id AS product_id, p.name AS product, json_agg(json_build_object('supplierId', s.id, 'supplier', s.name, 'cost', l.cost, 'at', l.ordered_at) ORDER BY l.cost) AS offers
      FROM latest l JOIN products p ON p.id = l.product_id JOIN suppliers s ON s.id = l.supplier_id
     GROUP BY p.id, p.name HAVING count(*) > 1 ORDER BY p.name`);
}

/** Supplier reliability from purchase records: on-time share, average delay and share of product spend. */
export async function supplierScorecard(db: Db) {
  return many(db, `
    WITH sp AS (SELECT sum(total)::float AS all_spend FROM purchases WHERE status <> 'cancelled' AND ordered_at >= now() - interval '180 days')
    SELECT s.id, s.name, s.contact_name, s.phone, s.email, s.category, s.payment_terms_days, s.lead_time_days,
           count(pu.*)::int AS purchases, coalesce(sum(pu.total),0)::float AS spend,
           round((coalesce(sum(pu.total) FILTER (WHERE pu.ordered_at >= now() - interval '180 days'),0) / nullif((SELECT all_spend FROM sp),0) * 100)::numeric, 1)::float AS spend_share_pct,
           count(pu.*) FILTER (WHERE pu.received_at IS NOT NULL AND pu.expected_at IS NOT NULL)::int AS deliveries_with_date,
           count(pu.*) FILTER (WHERE pu.received_at IS NOT NULL AND pu.expected_at IS NOT NULL AND pu.received_at::date > pu.expected_at)::int AS late_deliveries,
           round(avg(GREATEST(pu.received_at::date - pu.expected_at, 0)) FILTER (WHERE pu.received_at IS NOT NULL AND pu.expected_at IS NOT NULL)::numeric, 1)::float AS avg_delay_days,
           coalesce(sum(pu.total - pu.paid_amount) FILTER (WHERE pu.status <> 'cancelled'),0)::float AS outstanding,
           min(pu.due_date) FILTER (WHERE pu.total > pu.paid_amount AND pu.status <> 'cancelled') AS next_due,
           (SELECT count(*)::int FROM products p WHERE p.supplier_id = s.id AND p.deleted_at IS NULL) AS products
      FROM suppliers s LEFT JOIN purchases pu ON pu.supplier_id = s.id
     WHERE s.deleted_at IS NULL GROUP BY s.id ORDER BY spend DESC`);
}

export async function requireProduct(db: Db, id: string) {
  const p = await one(db, `SELECT * FROM products WHERE id = $1 AND deleted_at IS NULL`, [id]);
  if (!p) throw notFound('Product');
  return p;
}

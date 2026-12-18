import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { type Db, many, one } from '../db/pool.js';
import { badRequest, notFound } from '../lib/errors.js';
import { audit } from '../core/audit.js';
import type { Ctx } from '../core/context.js';
import { hasPerm } from '../core/context.js';
import { idParam, route } from '../core/http.js';
import { expiringBatches, onHand, recordMovement, requireProduct, stockLevels, supplierPriceChanges } from '../ops/stock.js';
import { enqueueRiskScan } from '../risk/engine.js';

const money = z.coerce.number().min(0).max(1e12);
const qty = z.coerce.number().positive().max(1e9);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}/);
export const PAYMENT_METHODS = ['cash', 'card', 'transfer', 'cheque', 'mobile', 'credit', 'other'] as const;

export const act = (db: Db, ctx: Ctx, action: string, targetType: string, targetId: string | null, after?: unknown, permission?: string, before?: unknown) =>
  audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action, targetType, targetId, before, after, permission, requestId: ctx.requestId });

const productSchema = z.object({
  name: z.string().trim().min(1).max(200), sku: z.string().trim().max(60).nullish(), category: z.string().trim().max(80).nullish(),
  variant: z.string().trim().max(120).nullish(), imageUrl: z.string().url().max(500).nullish(),
  unitPrice: money.nullish(), unitCost: money.nullish(), minStock: z.coerce.number().min(0).max(1e9).nullish(),
  supplierId: z.string().uuid().nullish(), tracksExpiry: z.boolean().optional(), status: z.enum(['active', 'draft', 'archived']).optional(),
  kind: z.enum(['product', 'service']).optional(),
});

/** Register a sale with lines: one transaction, its lines (cost captured at sale time), stock out movements and, for cash, a cash entry. */
export async function recordSale(db: Db, ctx: Pick<Ctx, 'userId' | 'currency'>, b: { occurredAt?: string | null; paymentMethod: string; discount?: number; customerId?: string | null; note?: string | null; lines: { productId: string; quantity: number; unitPrice?: number | null; discount?: number }[]; synthetic?: boolean; source?: 'manual' | 'import' }) {
  if (!b.lines.length) throw badRequest('Add at least one product');
  const at = b.occurredAt ?? new Date().toISOString();
  const lines = [];
  for (const l of b.lines) {
    const p = await requireProduct(db, l.productId);
    const price = l.unitPrice ?? (p.unit_price === null ? null : Number(p.unit_price));
    if (price === null) throw badRequest(`${p.name} has no selling price — enter the price for this sale`);
    const total = Math.round((price * l.quantity - (l.discount ?? 0)) * 100) / 100;
    lines.push({ p, price, total, ...l });
  }
  const subtotal = lines.reduce((s, l) => s + l.total, 0);
  const total = Math.round((subtotal - (b.discount ?? 0)) * 100) / 100;
  if (total < 0) throw badRequest('The discount is larger than the sale');
  const t = await one(db, `INSERT INTO transactions (tenant_id, occurred_at, customer_id, channel, total_amount, currency, payment_method, discount, entry_mode, created_by, dedupe_key, original, synthetic)
    VALUES (app_tenant(), $1, $2, 'shop', $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
    [at, b.customerId ?? null, total, ctx.currency, b.paymentMethod, b.discount ?? 0, b.source === 'import' ? 'import' : 'manual', ctx.userId, `manual:${randomUUID()}`, JSON.stringify({ note: b.note ?? null }), b.synthetic ?? false]);
  for (const l of lines) {
    await db.query(`INSERT INTO transaction_lines (tenant_id, transaction_id, product_id, description, quantity, unit_price, unit_cost, line_total, discount) VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7,$8)`,
      [t.id, l.p.id, l.p.name, l.quantity, l.price, l.p.unit_cost, l.total, l.discount ?? 0]);
    await recordMovement(db, { productId: l.p.id, kind: 'sale', quantity: l.quantity, unitCost: l.p.unit_cost, refType: 'transaction', refId: t.id, occurredAt: at, userId: ctx.userId, source: 'sale', synthetic: b.synthetic });
  }
  // Every paid sale is a money movement (cash or bank); sales on credit are collected later.
  if (b.paymentMethod !== 'credit') await db.query(`INSERT INTO cash_entries (tenant_id, kind, amount, method, note, ref_type, ref_id, occurred_at, created_by, synthetic) VALUES (app_tenant(), 'in', $1, $2, 'Sale', 'transaction', $3, $4, $5, $6)`, [total, b.paymentMethod, t.id, at, ctx.userId, b.synthetic ?? false]);
  return { id: t.id as string, total };
}

const rangeOf = (range: string, ref = new Date()) => {
  const d = (x: Date) => x.toISOString().slice(0, 10);
  const today = new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), ref.getUTCDate()));
  const days = range === 'today' ? 1 : range === 'week' ? 7 : 30;
  const from = new Date(today.getTime() - (days - 1) * 86400000);
  const pTo = new Date(from.getTime() - 86400000); const pFrom = new Date(pTo.getTime() - (days - 1) * 86400000);
  return { from: d(from), to: d(today), prevFrom: d(pFrom), prevTo: d(pTo), days };
};
export { rangeOf };

export function stockSalesRoutes(app: FastifyInstance) {
  // ---------------- products & stock ----------------
  route(app, 'GET', '/api/stock/products', { perm: 'stock:read' }, async ({ db, ctx }) => {
    const s = ctx.settings.risk?.shop ?? { slowMoverDays: 45, minStockDaysCover: 7, expiryWarningDays: 14 };
    const [items, expiring, pendingCounts] = await Promise.all([
      stockLevels(db, { slowDays: s.slowMoverDays, coverDays: s.minStockDaysCover }),
      expiringBatches(db, s.expiryWarningDays),
      many(db, `SELECT c.*, p.name FROM stock_counts c JOIN products p ON p.id = c.product_id WHERE c.status = 'pending_review' ORDER BY c.counted_at DESC`),
    ]);
    const categories = [...new Set(items.map((i) => i.category).filter(Boolean))].sort();
    return { items, expiring, pendingCounts, categories, totals: {
      products: items.length, stockValue: Math.round(items.reduce((a, i) => a + (i.stockValue ?? 0), 0)),
      low: items.filter((i) => i.flags.includes('low_stock') || i.flags.includes('out_of_stock')).length,
      slow: items.filter((i) => i.flags.includes('slow_moving')).length, weakMargin: items.filter((i) => i.flags.includes('weak_margin')).length,
      withoutCost: items.filter((i) => i.cost === null).length } };
  });

  route(app, 'POST', '/api/stock/products', { perm: 'stock:write', body: productSchema.extend({ openingQty: z.coerce.number().min(0).max(1e9).optional(), expiresOn: date.nullish() }) }, async ({ ctx, db, body: b }) => {
    const p = await one(db, `INSERT INTO products (tenant_id, sku, name, category, kind, unit_price, unit_cost, currency, min_stock, variant, image_url, supplier_id, tracks_expiry, status, dedupe_key)
      VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
      [b.sku ?? null, b.name, b.category ?? null, b.kind ?? 'product', b.unitPrice ?? null, b.unitCost ?? null, ctx.currency, b.minStock ?? null, b.variant ?? null, b.imageUrl ?? null, b.supplierId ?? null, b.tracksExpiry ?? false, b.status ?? 'active',
        b.sku ? `sku:${b.sku.toLowerCase()}` : `manual:${randomUUID()}`]).catch((e) => { if (e.code === '23505') throw badRequest('A product with this SKU already exists'); throw e; });
    if (b.openingQty) await recordMovement(db, { productId: p.id, kind: 'opening', quantity: b.openingQty, unitCost: b.unitCost ?? null, reason: 'Opening stock', expiresOn: b.expiresOn ?? null, userId: ctx.userId });
    await act(db, ctx, 'product.created', 'product', p.id, b, 'stock:write');
    return p;
  });

  route(app, 'PATCH', '/api/stock/products/:id', { perm: 'stock:write', body: productSchema.partial() }, async ({ ctx, db, body: b, params }) => {
    const id = idParam(params); const before = await requireProduct(db, id);
    const cols: Record<string, string> = { name: 'name', sku: 'sku', category: 'category', variant: 'variant', imageUrl: 'image_url', unitPrice: 'unit_price', unitCost: 'unit_cost', minStock: 'min_stock', supplierId: 'supplier_id', tracksExpiry: 'tracks_expiry', status: 'status' };
    const sets: string[] = []; const vals: unknown[] = [];
    for (const [k, c] of Object.entries(cols)) if (k in b) { vals.push((b as any)[k]); sets.push(`${c} = $${vals.length + 1}`); }
    if (!sets.length) return before;
    const p = await one(db, `UPDATE products SET ${sets.join(', ')} WHERE id = $1 RETURNING *`, [id, ...vals]);
    await act(db, ctx, 'product.updated', 'product', id, b, 'stock:write', { unit_price: before.unit_price, unit_cost: before.unit_cost, min_stock: before.min_stock });
    return p;
  });

  route(app, 'GET', '/api/stock/products/:id', { perm: 'stock:read' }, async ({ db, params }) => {
    const id = idParam(params);
    const [level] = await stockLevels(db, { productId: id });
    if (!level) throw notFound('Product');
    const [movements, costHistory, weekly, counts] = await Promise.all([
      many(db, `SELECT m.*, u.full_name AS by_name FROM stock_movements m LEFT JOIN users u ON u.id = m.created_by WHERE m.product_id = $1 ORDER BY m.occurred_at DESC LIMIT 200`, [id]),
      many(db, `SELECT pu.ordered_at, s.name AS supplier, pl.unit_cost::float AS cost, pl.quantity::float AS qty FROM purchase_lines pl JOIN purchases pu ON pu.id = pl.purchase_id JOIN suppliers s ON s.id = pu.supplier_id WHERE pl.product_id = $1 AND pu.status <> 'cancelled' ORDER BY pu.ordered_at DESC LIMIT 50`, [id]),
      many(db, `SELECT to_char(date_trunc('week', occurred_at), 'YYYY-MM-DD') AS week, (-sum(quantity))::float AS units FROM stock_movements WHERE product_id = $1 AND kind = 'sale' AND occurred_at >= now() - interval '13 weeks' GROUP BY 1 ORDER BY 1`, [id]),
      many(db, `SELECT * FROM stock_counts WHERE product_id = $1 ORDER BY counted_at DESC LIMIT 20`, [id]),
    ]);
    return { product: level, movements, costHistory, weekly, counts };
  });

  route(app, 'POST', '/api/stock/movements', { perm: 'stock:write', body: z.object({
    productId: z.string().uuid(), kind: z.enum(['in', 'out', 'return', 'damaged', 'expired']), quantity: qty, unitCost: money.nullish(),
    reason: z.string().max(300).nullish(), expiresOn: date.nullish(), occurredAt: z.string().datetime({ offset: true }).nullish() }) }, async ({ ctx, db, body: b }) => {
    await requireProduct(db, b.productId);
    if (['out', 'damaged', 'expired'].includes(b.kind) && !b.reason) throw badRequest('Say why stock is leaving (for example: damaged, given away, own use)');
    const m = await recordMovement(db, { ...b, userId: ctx.userId, source: 'manual' });
    await act(db, ctx, `stock.${b.kind}`, 'product', b.productId, { quantity: b.quantity, reason: b.reason }, 'stock:write');
    await enqueueRiskScan(db, 'stock_change');
    return { movement: m, onHand: await onHand(db, b.productId) };
  });

  // Physical count: a matching count is confirmed straight away; a difference waits for a person to review it.
  route(app, 'POST', '/api/stock/counts', { perm: 'stock:write', body: z.object({ productId: z.string().uuid(), countedQty: z.coerce.number().min(0).max(1e9), note: z.string().max(500).nullish() }) }, async ({ ctx, db, body: b }) => {
    await requireProduct(db, b.productId);
    const recorded = await onHand(db, b.productId);
    const same = Math.abs(recorded - b.countedQty) < 1e-6;
    const c = await one(db, `INSERT INTO stock_counts (tenant_id, product_id, counted_qty, recorded_qty, status, note, counted_by, reviewed_by, reviewed_at)
      VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [b.productId, b.countedQty, recorded, same ? 'confirmed' : 'pending_review', b.note ?? null, ctx.userId, same ? ctx.userId : null, same ? new Date() : null]);
    await act(db, ctx, 'stock.counted', 'stock_count', c.id, { counted: b.countedQty, recorded }, 'stock:write');
    if (!same) await enqueueRiskScan(db, 'stock_count');
    return c;
  });

  route(app, 'POST', '/api/stock/counts/:id/review', { perm: 'stock:review', body: z.object({ decision: z.enum(['confirm', 'reject']), note: z.string().max(500).nullish() }) }, async ({ ctx, db, body: b, params }) => {
    const id = idParam(params);
    const c = await one(db, `SELECT * FROM stock_counts WHERE id = $1 FOR UPDATE`, [id]);
    if (!c) throw notFound('Stock count');
    if (c.status !== 'pending_review') throw badRequest('This count has already been reviewed');
    if (b.decision === 'confirm') {
      // Adjust by the difference to the quantity recorded *now*, so sales since the count are not lost.
      const diff = Number(c.counted_qty) - Number(c.recorded_qty);
      if (diff !== 0) await recordMovement(db, { productId: c.product_id, kind: 'adjustment', quantity: diff, reason: `Count confirmed${b.note ? `: ${b.note}` : ''}`, refType: 'stock_count', refId: id, userId: ctx.userId, source: 'count' });
    }
    const r = await one(db, `UPDATE stock_counts SET status = $2, review_note = $3, reviewed_by = $4, reviewed_at = now() WHERE id = $1 RETURNING *`, [id, b.decision === 'confirm' ? 'confirmed' : 'rejected', b.note ?? null, ctx.userId]);
    await act(db, ctx, `stock.count_${b.decision}ed`, 'stock_count', id, { difference: c.difference, note: b.note }, 'stock:review');
    await enqueueRiskScan(db, 'stock_count_reviewed');
    return r;
  });

  route(app, 'GET', '/api/stock/price-changes', { perm: 'stock:read' }, async ({ db }) => supplierPriceChanges(db, 3));

  // ---------------- sales (shop) ----------------
  route(app, 'POST', '/api/sales/quick', { perm: 'sales:write', body: z.object({ date, amount: money.refine((x) => x > 0, 'Enter the amount'), paymentMethod: z.enum(PAYMENT_METHODS), count: z.coerce.number().int().min(1).max(100000).nullish(), note: z.string().max(300).nullish() }) },
    async ({ ctx, db, body: b }) => {
      // A daily total has no product lines: it counts as revenue but cannot update stock or margins.
      const t = await one(db, `INSERT INTO transactions (tenant_id, occurred_at, channel, total_amount, currency, payment_method, entry_mode, created_by, dedupe_key, original)
        VALUES (app_tenant(), ($1::date + time '20:00'), 'shop', $2, $3, $4, 'daily_total', $5, $6, $7) RETURNING id`,
        [b.date.slice(0, 10), b.amount, ctx.currency, b.paymentMethod, ctx.userId, `daily:${randomUUID()}`, JSON.stringify({ note: b.note ?? null, count: b.count ?? null })]);
      if (b.paymentMethod !== 'credit') await db.query(`INSERT INTO cash_entries (tenant_id, kind, amount, method, note, ref_type, ref_id, occurred_at, created_by) VALUES (app_tenant(), 'in', $1, $2, 'Daily sales total', 'transaction', $3, ($4::date + time '20:00'), $5)`, [b.amount, b.paymentMethod, t.id, b.date.slice(0, 10), ctx.userId]);
      await act(db, ctx, 'sale.daily_total', 'transaction', t.id, b, 'sales:write');
      return { id: t.id };
    });

  route(app, 'POST', '/api/sales', { perm: 'sales:write', body: z.object({
    occurredAt: z.string().datetime({ offset: true }).nullish(), paymentMethod: z.enum(PAYMENT_METHODS), discount: money.optional(), customerId: z.string().uuid().nullish(), note: z.string().max(300).nullish(),
    lines: z.array(z.object({ productId: z.string().uuid(), quantity: qty, unitPrice: money.nullish(), discount: money.optional() })).min(1).max(200) }) },
    async ({ ctx, db, body: b }) => {
      const r = await recordSale(db, ctx, b);
      await act(db, ctx, 'sale.recorded', 'transaction', r.id, { total: r.total, lines: b.lines.length, payment: b.paymentMethod }, 'sales:write');
      await enqueueRiskScan(db, 'sale');
      return r;
    });

  route(app, 'DELETE', '/api/sales/:id', { perm: 'sales:write' }, async ({ ctx, db, params }) => {
    const id = idParam(params);
    const t = await one(db, `UPDATE transactions SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL AND entry_mode IN ('manual','daily_total') RETURNING *`, [id]);
    if (!t) throw notFound('Manually recorded sale');
    // Reverse the stock and cash effects so the record stays explainable.
    for (const m of await many(db, `SELECT * FROM stock_movements WHERE ref_type = 'transaction' AND ref_id = $1 AND kind = 'sale'`, [id]))
      await recordMovement(db, { productId: m.product_id, kind: 'return', quantity: -Number(m.quantity), reason: 'Sale removed (entered by mistake)', refType: 'transaction', refId: id, userId: ctx.userId });
    await db.query(`INSERT INTO cash_entries (tenant_id, kind, amount, method, note, ref_type, ref_id, created_by) SELECT app_tenant(), 'out', amount, method, 'Sale removed', 'transaction', ref_id, $2 FROM cash_entries WHERE ref_type = 'transaction' AND ref_id = $1 AND kind = 'in'`, [id, ctx.userId]);
    await act(db, ctx, 'sale.removed', 'transaction', id, null, 'sales:write', { total: t.total_amount });
    return { ok: true };
  });

  route(app, 'GET', '/api/sales/days', { perm: 'sales:read', query: z.object({ days: z.coerce.number().int().min(1).max(366).default(30) }) }, async ({ db, query }) =>
    many(db, `SELECT occurred_at::date AS day, count(*)::int AS sales, sum(total_amount)::float AS total,
        count(*) FILTER (WHERE entry_mode = 'daily_total')::int AS daily_totals, count(*) FILTER (WHERE entry_mode <> 'daily_total')::int AS itemised,
        coalesce(sum(total_amount) FILTER (WHERE payment_method = 'cash'),0)::float AS cash, coalesce(sum(total_amount) FILTER (WHERE payment_method IS DISTINCT FROM 'cash'),0)::float AS other,
        coalesce(sum(discount),0)::float AS discounts
      FROM transactions WHERE deleted_at IS NULL AND occurred_at >= current_date - ($1::int - 1) GROUP BY 1 ORDER BY 1 DESC`, [query.days]));

  route(app, 'GET', '/api/sales', { perm: 'sales:read', query: z.object({ day: date.optional(), limit: z.coerce.number().int().min(1).max(500).default(100) }) }, async ({ db, query }) =>
    many(db, `SELECT t.id, t.occurred_at, t.total_amount::float AS total, t.payment_method, t.discount::float AS discount, t.entry_mode, t.synthetic, c.name AS customer, u.full_name AS recorded_by,
        coalesce((SELECT json_agg(json_build_object('product', l.description, 'productId', l.product_id, 'quantity', l.quantity::float, 'unitPrice', l.unit_price::float, 'total', l.line_total::float)) FROM transaction_lines l WHERE l.transaction_id = t.id), '[]') AS lines
      FROM transactions t LEFT JOIN customers c ON c.id = t.customer_id LEFT JOIN users u ON u.id = t.created_by
     WHERE t.deleted_at IS NULL AND ($1::date IS NULL OR t.occurred_at::date = $1) ORDER BY t.occurred_at DESC LIMIT $2`, [query.day ?? null, query.limit]));

  // ---------------- shop overview ----------------
  route(app, 'GET', '/api/shop/overview', { perm: 'overview:read', query: z.object({ range: z.enum(['today', 'week', 'month']).default('week') }) }, async ({ ctx, db, query }) => {
    const r = rangeOf(query.range);
    const canSales = hasPerm(ctx, 'sales:read'), canMoney = hasPerm(ctx, 'expenses:read'), canStock = hasPerm(ctx, 'stock:read');
    const sales = (f: string, t: string) => one(db, `SELECT coalesce(sum(total_amount),0)::float AS total, count(*)::int AS n,
        count(*) FILTER (WHERE entry_mode = 'daily_total')::int AS daily_totals FROM transactions WHERE deleted_at IS NULL AND occurred_at::date BETWEEN $1 AND $2`, [f, t]);
    const [cur, prev, margin, exp, pur, best, stock, attention, trend] = await Promise.all([
      canSales ? sales(r.from, r.to) : null, canSales ? sales(r.prevFrom, r.prevTo) : null,
      canSales ? one(db, `SELECT coalesce(sum(l.line_total) FILTER (WHERE l.unit_cost IS NOT NULL),0)::float AS sales_with_cost, coalesce(sum(l.unit_cost * l.quantity),0)::float AS cogs, coalesce(sum(l.line_total),0)::float AS itemised
          FROM transaction_lines l JOIN transactions t ON t.id = l.transaction_id WHERE t.deleted_at IS NULL AND t.occurred_at::date BETWEEN $1 AND $2`, [r.from, r.to]) : null,
      canMoney ? one(db, `SELECT coalesce(sum(amount),0)::float AS total, count(*)::int AS n FROM expenses WHERE deleted_at IS NULL AND occurred_at::date BETWEEN $1 AND $2`, [r.from, r.to]) : null,
      canMoney || hasPerm(ctx, 'suppliers:read') ? one(db, `SELECT coalesce(sum(total),0)::float AS total, count(*)::int AS n FROM purchases WHERE status <> 'cancelled' AND ordered_at::date BETWEEN $1 AND $2`, [r.from, r.to]) : null,
      canSales ? many(db, `SELECT l.product_id AS id, l.description AS name, sum(l.quantity)::float AS units, sum(l.line_total)::float AS revenue FROM transaction_lines l JOIN transactions t ON t.id = l.transaction_id
          WHERE t.deleted_at IS NULL AND t.occurred_at::date BETWEEN $1 AND $2 GROUP BY 1,2 ORDER BY units DESC LIMIT 5`, [r.from, r.to]) : [],
      canStock ? stockLevels(db, { slowDays: ctx.settings.risk?.shop?.slowMoverDays, coverDays: ctx.settings.risk?.shop?.minStockDaysCover }) : [],
      hasPerm(ctx, 'risk:read') ? many(db, `SELECT id, title, severity, category, recommended_action FROM risks WHERE status NOT IN ('resolved','dismissed') ORDER BY score DESC NULLS LAST, detected_at DESC LIMIT 5`) : [],
      canSales ? many(db, `SELECT occurred_at::date AS day, sum(total_amount)::float AS total FROM transactions WHERE deleted_at IS NULL AND occurred_at >= current_date - 29 GROUP BY 1 ORDER BY 1`) : [],
    ]);
    const change = cur && prev && prev.total > 0 ? Math.round(((cur.total - prev.total) / prev.total) * 1000) / 10 : null;
    const grossMarginPct = margin && margin.sales_with_cost > 0 ? Math.round(((margin.sales_with_cost - margin.cogs) / margin.sales_with_cost) * 1000) / 10 : null;
    const explain: string[] = [];
    if (change !== null) explain.push(`Recorded sales are ${change >= 0 ? 'up' : 'down'} ${Math.abs(change)}% compared with the previous ${r.days === 1 ? 'day' : `${r.days} days`} (${Math.round(prev!.total)} → ${Math.round(cur!.total)} ${ctx.currency}). The records do not say why.`);
    if (cur?.daily_totals) explain.push(`${cur.daily_totals} of the recorded sales are daily totals without products, so they count in sales but not in margins or stock.`);
    return {
      range: r, currency: ctx.currency,
      sales: cur && { total: cur.total, count: cur.n, previous: prev!.total, changePct: change, dailyTotals: cur.daily_totals },
      grossMargin: margin && { pct: grossMarginPct, coveragePct: margin.itemised > 0 ? Math.round((margin.sales_with_cost / Math.max(cur!.total, 1)) * 1000) / 10 : 0 },
      expenses: exp, purchases: pur, bestSellers: best,
      lowStock: (stock as any[]).filter((s) => s.flags.includes('low_stock') || s.flags.includes('out_of_stock')).slice(0, 8),
      slowMoving: (stock as any[]).filter((s) => s.flags.includes('slow_moving')).sort((a, b) => (b.stockValue ?? 0) - (a.stockValue ?? 0)).slice(0, 5),
      attention, trend, explain,
      access: { sales: canSales, money: canMoney, stock: canStock },
    };
  });
}

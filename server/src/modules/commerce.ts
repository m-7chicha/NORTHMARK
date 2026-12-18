import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { type Db, many, one } from '../db/pool.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import type { Ctx } from '../core/context.js';
import { hasPerm } from '../core/context.js';
import { idParam, route } from '../core/http.js';
import { recordMovement, requireProduct } from '../ops/stock.js';
import { campaignPerformance, codReconciliation, deliveryPerformance, lastDays, orderAnomalies, orderFunnel, orderSources, profitability } from '../ops/commerce.js';
import { enqueueRiskScan } from '../risk/engine.js';
import { act } from './stock-sales.js';

const money = z.coerce.number().min(0).max(1e12);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const ORDER_STATUSES = ['new', 'confirmed', 'preparing', 'shipped', 'delivered', 'cancelled', 'returned'] as const;
type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Allowed lifecycle moves. Anything else is refused server-side. */
const NEXT: Record<OrderStatus, OrderStatus[]> = {
  new: ['confirmed', 'cancelled'], confirmed: ['preparing', 'shipped', 'cancelled'], preparing: ['shipped', 'cancelled'],
  shipped: ['delivered', 'returned'], delivered: ['returned'], cancelled: [], returned: [],
};

async function orderEvent(db: Db, orderId: string, from: string | null, to: string, note: string | null, userId: string | null) {
  await db.query(`INSERT INTO order_events (tenant_id, order_id, from_status, to_status, note, actor_user_id) VALUES (app_tenant(), $1,$2,$3,$4,$5)`, [orderId, from, to, note, userId]);
}

export interface NewOrder {
  channel: string; externalRef?: string | null; customerId?: string | null; orderedAt?: string | null; paymentMethod: 'cod' | 'card' | 'transfer' | 'wallet' | 'other';
  shippingFee?: number; discount?: number; region?: string | null; city?: string | null; address?: string | null; campaignId?: string | null; connectionId?: string | null;
  lines: { productId: string; quantity: number; unitPrice?: number | null; discount?: number }[]; synthetic?: boolean;
}

export async function createOrder(db: Db, userId: string | null, o: NewOrder) {
  if (!o.lines.length) throw badRequest('An order needs at least one product');
  const lines = [];
  for (const l of o.lines) {
    const p = await requireProduct(db, l.productId);
    const price = l.unitPrice ?? (p.unit_price === null ? null : Number(p.unit_price));
    if (price === null) throw badRequest(`${p.name} has no selling price`);
    lines.push({ ...l, p, price, total: Math.round((price * l.quantity - (l.discount ?? 0)) * 100) / 100 });
  }
  const subtotal = lines.reduce((s, l) => s + l.total, 0);
  const total = Math.round((subtotal - (o.discount ?? 0) + (o.shippingFee ?? 0)) * 100) / 100;
  const r = await one(db, `INSERT INTO orders (tenant_id, external_ref, channel, customer_id, ordered_at, payment_method, payment_status, subtotal, discount, shipping_fee, total, region, city, address, campaign_id, connection_id, created_by, synthetic)
    VALUES (app_tenant(), $1,$2,$3, coalesce($4::timestamptz, now()), $5, $6, $7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) RETURNING *`,
    [o.externalRef ?? `M-${randomUUID().slice(0, 8).toUpperCase()}`, o.channel, o.customerId ?? null, o.orderedAt ?? null, o.paymentMethod, o.paymentMethod === 'card' ? 'paid' : 'unpaid',
      subtotal, o.discount ?? 0, o.shippingFee ?? 0, total, o.region ?? null, o.city ?? null, o.address ?? null, o.campaignId ?? null, o.connectionId ?? null, userId, o.synthetic ?? false])
    .catch((e) => { if (e.code === '23505') throw conflict('An order with this reference already exists for this channel'); throw e; });
  for (const l of lines) await db.query(`INSERT INTO order_lines (tenant_id, order_id, product_id, description, quantity, unit_price, unit_cost, discount, line_total) VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7,$8)`,
    [r.id, l.p.id, l.p.name + (l.p.variant ? ` (${l.p.variant})` : ''), l.quantity, l.price, l.p.unit_cost, l.discount ?? 0, l.total]);
  await orderEvent(db, r.id, null, 'new', null, userId);
  // Prepaid orders are money in now (card/wallet); cash-on-delivery money arrives with the courier settlement.
  if (o.paymentMethod === 'card') await db.query(`INSERT INTO cash_entries (tenant_id, kind, amount, method, account, note, ref_type, ref_id, occurred_at, created_by, synthetic) VALUES (app_tenant(), 'in', $1, 'card', 'payment provider', 'Online payment', 'order', $2, $3, $4, $5)`, [total, r.id, r.ordered_at, userId, o.synthetic ?? false]);
  return r;
}

export interface TransitionInput { to: OrderStatus; note?: string | null; at?: string | null; providerId?: string | null; trackingNumber?: string | null; shippingCost?: number | null; expectedAt?: string | null; reason?: string | null; refundAmount?: number | null; failedDelivery?: boolean }

/** Move an order through its lifecycle with all side effects: shipment, stock, delivered revenue, refunds. */
export async function transitionOrder(db: Db, userId: string | null, currency: string, id: string, t: TransitionInput, synthetic = false) {
  const o = await one(db, `SELECT * FROM orders WHERE id = $1 FOR UPDATE`, [id]);
  if (!o) throw notFound('Order');
  if (!NEXT[o.status as OrderStatus].includes(t.to)) throw badRequest(`An order that is ${o.status} cannot become ${t.to}`);
  const at = t.at ?? new Date().toISOString();
  const lines = await many(db, `SELECT * FROM order_lines WHERE order_id = $1`, [id]);
  const sets: string[] = ['status = $2']; const vals: unknown[] = [id, t.to];
  const set = (col: string, v: unknown) => { vals.push(v); sets.push(`${col} = $${vals.length}`); };
  if (t.to === 'confirmed') set('confirmed_at', at);
  if (t.to === 'cancelled') {
    if (!t.reason) throw badRequest('Give the cancellation reason');
    set('cancelled_at', at); set('cancel_reason', t.reason);
    if (o.payment_status === 'paid') { set('payment_status', 'refunded'); set('refund_amount', o.total); await db.query(`INSERT INTO cash_entries (tenant_id, kind, amount, method, note, ref_type, ref_id, occurred_at, created_by, synthetic) VALUES (app_tenant(), 'out', $1, 'card', 'Refund of cancelled order', 'order', $2, $3, $4, $5)`, [o.total, id, at, userId, synthetic]); }
  }
  if (t.to === 'shipped') {
    if (!t.providerId) throw badRequest('Choose the delivery company');
    const dp = await one(db, `SELECT * FROM delivery_providers WHERE id = $1 AND active`, [t.providerId]);
    if (!dp) throw notFound('Delivery company');
    if (o.payment_method === 'cod' && !dp.cod_supported) throw badRequest(`${dp.name} does not collect cash on delivery`);
    set('shipped_at', at); if (!o.confirmed_at) set('confirmed_at', at);
    await db.query(`INSERT INTO shipments (tenant_id, order_id, provider_id, tracking_number, status, region, shipping_cost, shipped_at, expected_at, cod_expected, attempts, synthetic)
      VALUES (app_tenant(), $1,$2,$3,'in_transit',$4,$5,$6,$7,$8,0,$9)`,
      [id, t.providerId, t.trackingNumber ?? null, o.region, t.shippingCost ?? 0, at, t.expectedAt ?? null, o.payment_method === 'cod' ? o.total : 0, synthetic]);
    for (const l of lines) if (l.product_id) await recordMovement(db, { productId: l.product_id, kind: 'sale', quantity: Number(l.quantity), unitCost: l.unit_cost, refType: 'order', refId: id, occurredAt: at, userId, source: 'order', synthetic });
  }
  if (t.to === 'delivered') {
    set('delivered_at', at);
    set('payment_status', o.payment_method === 'cod' ? 'pending_collection' : o.payment_status === 'paid' ? 'paid' : 'unpaid');
    await db.query(`UPDATE shipments SET status = 'delivered', delivered_at = $2, attempts = attempts + 1 WHERE order_id = $1`, [id, at]);
    // Delivered sales become revenue in the shared intelligence engine (one transaction per delivered order).
    const tr = await one(db, `INSERT INTO transactions (tenant_id, external_ref, occurred_at, customer_id, channel, total_amount, currency, payment_method, discount, entry_mode, created_by, dedupe_key, synthetic)
      VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7,$8,'order',$9,$10,$11) RETURNING id`,
      [o.external_ref, at, o.customer_id, o.channel, o.total, currency, o.payment_method, o.discount, userId, `order:${id}`, synthetic]);
    for (const l of lines) await db.query(`INSERT INTO transaction_lines (tenant_id, transaction_id, product_id, description, quantity, unit_price, unit_cost, line_total, discount) VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7,$8)`,
      [tr.id, l.product_id, l.description, l.quantity, l.unit_price, l.unit_cost, l.line_total, l.discount]);
    set('transaction_id', tr.id);
  }
  if (t.to === 'returned') {
    set('returned_at', at); set('return_reason', t.reason ?? (t.failedDelivery ? 'Delivery failed' : null));
    const wasDelivered = o.status === 'delivered';
    if (!wasDelivered) await db.query(`UPDATE shipments SET status = $2, failed_reason = $3, attempts = attempts + 1 WHERE order_id = $1`, [id, t.failedDelivery === false ? 'returned' : 'failed', t.reason ?? null]);
    if (wasDelivered && t.refundAmount) {
      set('refund_amount', t.refundAmount); set('payment_status', 'refunded');
      await db.query(`INSERT INTO cash_entries (tenant_id, kind, amount, method, note, ref_type, ref_id, occurred_at, created_by, synthetic) VALUES (app_tenant(), 'out', $1, 'transfer', 'Customer refund', 'order', $2, $3, $4, $5)`, [t.refundAmount, id, at, userId, synthetic]);
    }
    for (const l of lines) if (l.product_id) await recordMovement(db, { productId: l.product_id, kind: 'return', quantity: Number(l.quantity), unitCost: l.unit_cost, reason: wasDelivered ? 'Customer return' : 'Returned to sender', refType: 'order', refId: id, occurredAt: at, userId, source: 'order', synthetic });
    if (wasDelivered && o.transaction_id) await db.query(`UPDATE transactions SET deleted_at = $2 WHERE id = $1`, [o.transaction_id, at]);
  }
  const updated = await one(db, `UPDATE orders SET ${sets.join(', ')} WHERE id = $1 RETURNING *`, vals);
  await orderEvent(db, id, o.status, t.to, t.note ?? t.reason ?? null, userId);
  return updated;
}

const orderBody = z.object({
  channel: z.string().max(40).default('manual'), externalRef: z.string().max(80).nullish(), customerId: z.string().uuid().nullish(),
  newCustomer: z.object({ name: z.string().min(1).max(200), phone: z.string().max(40).nullish() }).nullish(),
  orderedAt: z.string().datetime({ offset: true }).nullish(), paymentMethod: z.enum(['cod', 'card', 'transfer', 'wallet', 'other']),
  shippingFee: money.optional(), discount: money.optional(), region: z.string().max(80).nullish(), city: z.string().max(80).nullish(), address: z.string().max(300).nullish(), campaignId: z.string().uuid().nullish(),
  lines: z.array(z.object({ productId: z.string().uuid(), quantity: z.coerce.number().positive(), unitPrice: money.nullish(), discount: money.optional() })).min(1).max(100),
});

export function commerceRoutes(app: FastifyInstance) {
  // ---------------- orders ----------------
  route(app, 'GET', '/api/orders', { perm: 'orders:read', query: z.object({ status: z.enum(ORDER_STATUSES).optional(), from: date.optional(), to: date.optional() }) }, async ({ db, query }) =>
    many(db, `SELECT o.id, o.external_ref, o.channel, o.status, o.ordered_at, o.payment_method, o.payment_status, o.total::float AS total, o.region, o.city, o.synthetic,
        o.confirmation_attempts, c.name AS customer, c.phone, cp.name AS campaign, cp.platform AS campaign_platform, dp.name AS provider, s.status AS shipment_status, s.tracking_number,
        (SELECT count(*)::int FROM order_lines l WHERE l.order_id = o.id) AS items
      FROM orders o LEFT JOIN customers c ON c.id = o.customer_id LEFT JOIN campaigns cp ON cp.id = o.campaign_id LEFT JOIN shipments s ON s.order_id = o.id LEFT JOIN delivery_providers dp ON dp.id = s.provider_id
     WHERE ($1::text IS NULL OR o.status = $1) AND ($2::date IS NULL OR o.ordered_at::date >= $2) AND ($3::date IS NULL OR o.ordered_at::date <= $3)
     ORDER BY o.ordered_at DESC LIMIT 2000`, [query.status ?? null, query.from ?? null, query.to ?? null]));

  route(app, 'GET', '/api/orders/:id', { perm: 'orders:read' }, async ({ db, params }) => {
    const id = idParam(params);
    const o = await one(db, `SELECT o.*, c.name AS customer, c.phone, c.email, cp.name AS campaign FROM orders o LEFT JOIN customers c ON c.id = o.customer_id LEFT JOIN campaigns cp ON cp.id = o.campaign_id WHERE o.id = $1`, [id]);
    if (!o) throw notFound('Order');
    const [lines, events, shipment] = await Promise.all([
      many(db, `SELECT l.*, l.quantity::float AS quantity, l.unit_price::float AS unit_price, l.unit_cost::float AS unit_cost, l.line_total::float AS line_total, p.sku, p.image_url FROM order_lines l LEFT JOIN products p ON p.id = l.product_id WHERE l.order_id = $1`, [id]),
      many(db, `SELECT e.*, u.full_name AS by_name FROM order_events e LEFT JOIN users u ON u.id = e.actor_user_id WHERE e.order_id = $1 ORDER BY e.id`, [id]),
      one(db, `SELECT s.*, dp.name AS provider, st.reference AS settlement_ref, st.status AS settlement_status FROM shipments s JOIN delivery_providers dp ON dp.id = s.provider_id LEFT JOIN cod_settlements st ON st.id = s.settlement_id WHERE s.order_id = $1`, [id]),
    ]);
    const cogs = lines.reduce((s, l) => s + (l.unit_cost ?? 0) * l.quantity, 0);
    const costKnown = lines.every((l) => l.unit_cost !== null);
    const contribution = o.status === 'delivered' ? Number(o.total) - cogs - Number(shipment?.shipping_cost ?? 0) - Number(o.refund_amount) : null;
    return { order: o, lines, events, shipment, economics: { productCost: Math.round(cogs * 100) / 100, costKnown, shippingCost: shipment ? Number(shipment.shipping_cost) : null, contribution: contribution === null ? null : Math.round(contribution * 100) / 100,
      note: 'Contribution here is before advertising: ad spend is shared across orders and measured per campaign.' } };
  });

  route(app, 'POST', '/api/orders', { perm: 'orders:write', body: orderBody }, async ({ ctx, db, body: b }) => {
    let customerId = b.customerId ?? null;
    if (!customerId && b.newCustomer) {
      const key = b.newCustomer.phone ? `phone:${b.newCustomer.phone.replace(/\D/g, '')}` : `manual:${randomUUID()}`;
      customerId = (await one(db, `INSERT INTO customers (tenant_id, name, phone, region, dedupe_key) VALUES (app_tenant(), $1,$2,$3,$4) ON CONFLICT (tenant_id, dedupe_key) DO UPDATE SET name = customers.name RETURNING id`,
        [b.newCustomer.name, b.newCustomer.phone ?? null, b.region ?? null, key])).id;
    }
    const o = await createOrder(db, ctx.userId, { ...b, customerId });
    await act(db, ctx, 'order.created', 'order', o.id, { ref: o.external_ref, total: o.total, channel: b.channel }, 'orders:write');
    return o;
  });

  route(app, 'POST', '/api/orders/:id/transition', { perm: 'orders:write', body: z.object({
    to: z.enum(ORDER_STATUSES), note: z.string().max(500).nullish(), reason: z.string().max(300).nullish(), providerId: z.string().uuid().nullish(), trackingNumber: z.string().max(80).nullish(),
    shippingCost: money.nullish(), expectedAt: date.nullish(), refundAmount: money.nullish(), failedDelivery: z.boolean().optional() }) },
    async ({ ctx, db, body: b, params }) => {
      const id = idParam(params);
      if (b.to === 'shipped' && !hasPerm(ctx, 'delivery:write')) throw badRequest('Shipping an order needs permission to manage deliveries');
      const o = await transitionOrder(db, ctx.userId, ctx.currency, id, b);
      await act(db, ctx, `order.${b.to}`, 'order', id, b, 'orders:write');
      await enqueueRiskScan(db, 'order');
      return o;
    });

  route(app, 'POST', '/api/orders/:id/confirmation-attempt', { perm: 'orders:write', body: z.object({ outcome: z.enum(['no_answer', 'call_back', 'wrong_number']), note: z.string().max(300).nullish() }) }, async ({ ctx, db, body: b, params }) => {
    const id = idParam(params);
    const o = await one(db, `UPDATE orders SET confirmation_attempts = confirmation_attempts + 1 WHERE id = $1 AND status = 'new' RETURNING *`, [id]);
    if (!o) throw badRequest('Only new orders wait for confirmation');
    await db.query(`INSERT INTO order_events (tenant_id, order_id, from_status, to_status, note, actor_user_id) VALUES (app_tenant(), $1, 'new', 'new', $2, $3)`, [id, `Confirmation attempt: ${b.outcome.replace('_', ' ')}${b.note ? ` — ${b.note}` : ''}`, ctx.userId]);
    await act(db, ctx, 'order.confirmation_attempt', 'order', id, b, 'orders:write');
    return o;
  });

  // ---------------- delivery ----------------
  route(app, 'GET', '/api/delivery/providers', { perm: 'delivery:read' }, async ({ db }) => many(db, `SELECT * FROM delivery_providers ORDER BY name`));
  route(app, 'POST', '/api/delivery/providers', { perm: 'delivery:write', body: z.object({ name: z.string().min(1).max(120), contact: z.string().max(200).nullish(), codSupported: z.boolean().default(true), settlementDays: z.coerce.number().int().min(0).max(90).default(7) }) },
    async ({ ctx, db, body: b }) => {
      const p = await one(db, `INSERT INTO delivery_providers (tenant_id, name, contact, cod_supported, settlement_days) VALUES (app_tenant(), $1,$2,$3,$4) RETURNING *`, [b.name, b.contact ?? null, b.codSupported, b.settlementDays])
        .catch((e) => { if (e.code === '23505') throw conflict('This delivery company already exists'); throw e; });
      await act(db, ctx, 'delivery_provider.created', 'delivery_provider', p.id, b, 'delivery:write');
      return p;
    });

  route(app, 'GET', '/api/delivery/shipments', { perm: 'delivery:read', query: z.object({ status: z.string().optional(), providerId: z.string().uuid().optional() }) }, async ({ db, query }) =>
    many(db, `SELECT s.*, s.shipping_cost::float AS shipping_cost, s.cod_expected::float AS cod_expected, s.cod_collected::float AS cod_collected, dp.name AS provider, o.external_ref, o.status AS order_status, c.name AS customer,
        ((s.status = 'in_transit' AND s.expected_at < current_date) OR (s.status = 'delivered' AND s.delivered_at::date > s.expected_at)) AS late
      FROM shipments s JOIN delivery_providers dp ON dp.id = s.provider_id JOIN orders o ON o.id = s.order_id LEFT JOIN customers c ON c.id = o.customer_id
     WHERE ($1::text IS NULL OR s.status = $1) AND ($2::uuid IS NULL OR s.provider_id = $2) ORDER BY s.shipped_at DESC NULLS LAST LIMIT 2000`, [query.status ?? null, query.providerId ?? null]));

  route(app, 'GET', '/api/delivery/performance', { perm: 'delivery:read', query: z.object({ days: z.coerce.number().int().min(7).max(366).default(90) }) }, async ({ db, query }) => deliveryPerformance(db, await lastDays(db, query.days)));

  // Courier confirms the cash it collected for a delivered COD order.
  route(app, 'POST', '/api/delivery/shipments/:id/collected', { perm: 'delivery:reconcile', body: z.object({ amount: money }) }, async ({ ctx, db, body: b, params }) => {
    const id = idParam(params);
    const s = await one(db, `UPDATE shipments SET cod_collected = $2, cod_collected_at = now() WHERE id = $1 AND status = 'delivered' AND cod_expected > 0 RETURNING *`, [id, b.amount]);
    if (!s) throw badRequest('Only delivered cash-on-delivery shipments can be marked as collected');
    await db.query(`UPDATE orders SET payment_status = 'collected' WHERE id = $1 AND payment_status = 'pending_collection'`, [s.order_id]);
    await act(db, ctx, 'cod.collected', 'shipment', id, { amount: b.amount, expected: s.cod_expected }, 'delivery:reconcile');
    await enqueueRiskScan(db, 'cod');
    return s;
  });

  // ---------------- COD reconciliation ----------------
  route(app, 'GET', '/api/cod/reconciliation', { perm: 'delivery:read' }, async ({ db }) => codReconciliation(db));

  /** Record a courier settlement and attach the shipments it covers. Money is confirmed in a separate step. */
  route(app, 'POST', '/api/cod/settlements', { perm: 'delivery:reconcile', body: z.object({ providerId: z.string().uuid(), reference: z.string().max(80).nullish(), settledAt: date, amountReported: money, fees: money.default(0), shipmentIds: z.array(z.string().uuid()).min(1).max(2000), notes: z.string().max(500).nullish() }) },
    async ({ ctx, db, body: b }) => {
      const ships = await many(db, `SELECT s.* FROM shipments s JOIN orders o ON o.id = s.order_id WHERE s.id = ANY($1::uuid[]) AND s.provider_id = $2 AND s.status = 'delivered' AND o.payment_method = 'cod' AND s.settlement_id IS NULL`, [b.shipmentIds, b.providerId]);
      if (ships.length !== b.shipmentIds.length) throw badRequest('Some shipments are not delivered COD shipments of this company, or are already in a settlement');
      const st = await one(db, `INSERT INTO cod_settlements (tenant_id, provider_id, reference, settled_at, amount_reported, fees, notes, created_by) VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7) RETURNING *`,
        [b.providerId, b.reference ?? null, b.settledAt, b.amountReported, b.fees, b.notes ?? null, ctx.userId]);
      await db.query(`UPDATE shipments SET settlement_id = $1 WHERE id = ANY($2::uuid[])`, [st.id, b.shipmentIds]);
      const expected = ships.reduce((s, x) => s + Number(x.cod_collected ?? x.cod_expected), 0) - b.fees;
      await act(db, ctx, 'cod.settlement_recorded', 'cod_settlement', st.id, { shipments: ships.length, reported: b.amountReported, expectedAfterFees: Math.round(expected * 100) / 100 }, 'delivery:reconcile');
      return { settlement: st, expectedAfterFees: Math.round(expected * 100) / 100, differenceReported: Math.round((b.amountReported - expected) * 100) / 100 };
    });

  /** Confirm the money that actually arrived. Matching amounts reconcile and mark orders paid; any gap is kept as a discrepancy. */
  route(app, 'POST', '/api/cod/settlements/:id/confirm', { perm: 'delivery:reconcile', body: z.object({ amountReceived: money, account: z.string().max(80).default('bank'), note: z.string().max(500).nullish() }) }, async ({ ctx, db, body: b, params }) => {
    const id = idParam(params);
    const st = await one(db, `SELECT * FROM cod_settlements WHERE id = $1 FOR UPDATE`, [id]);
    if (!st) throw notFound('Settlement');
    if (st.status === 'reconciled') throw badRequest('This settlement is already reconciled');
    const ships = await many(db, `SELECT * FROM shipments WHERE settlement_id = $1`, [id]);
    const expected = Math.round((ships.reduce((s, x) => s + Number(x.cod_collected ?? x.cod_expected), 0) - Number(st.fees)) * 100) / 100;
    const ok = Math.abs(b.amountReceived - expected) <= 0.5 && Math.abs(b.amountReceived - Number(st.amount_reported)) <= 0.5;
    await db.query(`UPDATE cod_settlements SET amount_received = $2, status = $3, notes = concat_ws(' · ', notes, $4::text) WHERE id = $1`, [id, b.amountReceived, ok ? 'reconciled' : 'discrepancy', b.note ?? null]);
    if (ok) await db.query(`UPDATE orders SET payment_status = 'paid' WHERE id IN (SELECT order_id FROM shipments WHERE settlement_id = $1)`, [id]);
    await db.query(`INSERT INTO cash_entries (tenant_id, kind, amount, method, account, note, ref_type, ref_id, occurred_at, created_by) VALUES (app_tenant(), 'in', $1, 'transfer', $2, 'COD settlement received', 'cod_settlement', $3, now(), $4)`, [b.amountReceived, b.account, id, ctx.userId]);
    await act(db, ctx, ok ? 'cod.reconciled' : 'cod.discrepancy', 'cod_settlement', id, { received: b.amountReceived, expected, reported: st.amount_reported }, 'delivery:reconcile');
    await enqueueRiskScan(db, 'cod');
    return { status: ok ? 'reconciled' : 'discrepancy', expected, received: b.amountReceived, reported: Number(st.amount_reported), difference: Math.round((b.amountReceived - expected) * 100) / 100 };
  });

  // ---------------- e-commerce overview & profitability ----------------
  route(app, 'GET', '/api/commerce/overview', { perm: 'overview:read', query: z.object({ days: z.coerce.number().int().min(7).max(366).default(30) }) }, async ({ ctx, db, query }) => {
    const p = await lastDays(db, query.days);
    const prevTo = new Date(new Date(`${p.from}T00:00:00Z`).getTime() - 86400000).toISOString().slice(0, 10);
    const prev = { from: new Date(new Date(`${prevTo}T00:00:00Z`).getTime() - (query.days - 1) * 86400000).toISOString().slice(0, 10), to: prevTo };
    const canOrders = hasPerm(ctx, 'orders:read'), canMoney = hasPerm(ctx, 'expenses:read') || hasPerm(ctx, 'finance:read'), canDelivery = hasPerm(ctx, 'delivery:read'), canMk = hasPerm(ctx, 'marketing:read');
    const [funnel, prevFunnel, money, delivery, cod, ads, alerts, daily, sources] = await Promise.all([
      canOrders ? orderFunnel(db, p) : null, canOrders ? orderFunnel(db, prev) : null,
      canMoney ? profitability(db, p) : null,
      canDelivery ? deliveryPerformance(db, p) : null,
      canDelivery ? codReconciliation(db).then((r) => r.summary) : null,
      canMk ? one(db, `SELECT coalesce(sum(spend),0)::float AS spend, coalesce(sum(clicks),0)::int AS clicks FROM ad_metrics WHERE ad_group_id IS NULL AND day BETWEEN $1 AND $2`, [p.from, p.to]) : null,
      hasPerm(ctx, 'risk:read') ? many(db, `SELECT id, title, severity, category, recommended_action FROM risks WHERE status NOT IN ('resolved','dismissed') ORDER BY score DESC NULLS LAST, detected_at DESC LIMIT 6`) : [],
      canOrders ? many(db, `SELECT ordered_at::date AS day, count(*)::int AS orders, count(*) FILTER (WHERE status = 'delivered')::int AS delivered, coalesce(sum(total),0)::float AS value FROM orders WHERE ordered_at::date BETWEEN $1 AND $2 GROUP BY 1 ORDER BY 1`, [p.from, p.to]) : [],
      canOrders ? orderSources(db, p) : [],
    ]);
    return { period: p, previous: prev, currency: ctx.currency, funnel, previousFunnel: prevFunnel,
      money: money && { waterfall: money.waterfall, contribution: money.contribution, costs: money.costs, costCoveragePct: money.costCoveragePct },
      delivery: delivery && { overall: delivery.overall, byProvider: delivery.byProvider }, cod, ads, alerts, daily, sources,
      access: { orders: canOrders, money: canMoney, delivery: canDelivery, marketing: canMk } };
  });

  route(app, 'GET', '/api/commerce/profitability', { perm: ['orders:read', 'expenses:read'], query: z.object({ from: date.optional(), to: date.optional(), days: z.coerce.number().int().min(7).max(366).default(90) }) }, async ({ db, query }) =>
    profitability(db, query.from && query.to ? { from: query.from, to: query.to } : await lastDays(db, query.days)));

  route(app, 'GET', '/api/commerce/anomalies', { perm: 'orders:read' }, async ({ db }) => orderAnomalies(db));
  route(app, 'GET', '/api/commerce/campaigns', { perm: 'marketing:read', query: z.object({ days: z.coerce.number().int().min(7).max(366).default(90) }) }, async ({ db, query }) => campaignPerformance(db, await lastDays(db, query.days)));
}

export type { Ctx };

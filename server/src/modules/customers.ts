import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { many, one } from '../db/pool.js';
import { badRequest, notFound } from '../lib/errors.js';
import { hasPerm } from '../core/context.js';
import { idParam, route } from '../core/http.js';
import { enqueueRiskScan } from '../risk/engine.js';
import { act } from './stock-sales.js';

const customerSchema = z.object({
  name: z.string().trim().min(1).max(200), email: z.string().email().max(200).nullish().or(z.literal('')), phone: z.string().max(40).nullish(),
  city: z.string().max(80).nullish(), region: z.string().max(80).nullish(), kind: z.enum(['person', 'business']).optional(), notes: z.string().max(2000).nullish(),
});

/**
 * Customer records shared by all workspaces. Purchase history comes from whatever the business records:
 * shop sales, online orders (not cancelled) and issued invoices. Registering a customer is always optional.
 */
export function customerRoutes(app: FastifyInstance) {
  route(app, 'GET', '/api/customers', { perm: 'customers:read', query: z.object({ q: z.string().max(100).optional() }) }, async ({ db, query }) =>
    many(db, `
      WITH buys AS (
        SELECT customer_id, occurred_at AS at, total_amount::float AS amount FROM transactions WHERE deleted_at IS NULL AND customer_id IS NOT NULL AND entry_mode NOT IN ('order','invoice')
        UNION ALL SELECT customer_id, ordered_at, total::float FROM orders WHERE customer_id IS NOT NULL AND status NOT IN ('cancelled')
        UNION ALL SELECT customer_id, issued_on::timestamptz, amount::float FROM invoices WHERE status NOT IN ('draft','cancelled'))
      SELECT c.id, c.name, c.email, c.phone, c.city, c.region, c.kind, c.synthetic, c.created_at,
             count(b.*)::int AS purchases, coalesce(sum(b.amount),0)::float AS total_spent, max(b.at) AS last_purchase,
             round(avg(b.amount)::numeric, 2)::float AS avg_purchase,
             (SELECT count(*)::int FROM customer_feedback f WHERE f.customer_id = c.id AND f.kind IN ('complaint','refund','return')) AS complaints,
             CASE WHEN count(b.*) >= 4 THEN 'loyal' WHEN count(b.*) >= 2 THEN 'returning' WHEN count(b.*) = 1 THEN 'one_time' ELSE 'no_purchases' END AS segment
        FROM customers c LEFT JOIN buys b ON b.customer_id = c.id
       WHERE c.deleted_at IS NULL AND ($1::text IS NULL OR c.name ILIKE '%' || $1 || '%' OR c.phone ILIKE '%' || $1 || '%' OR c.email ILIKE '%' || $1 || '%')
       GROUP BY c.id ORDER BY total_spent DESC, c.name LIMIT 2000`, [query.q ?? null]));

  route(app, 'POST', '/api/customers', { perm: 'customers:write', body: customerSchema }, async ({ ctx, db, body: b }) => {
    const key = b.phone ? `phone:${b.phone.replace(/\D/g, '')}` : b.email ? `email:${b.email.toLowerCase()}` : `manual:${randomUUID()}`;
    const c = await one(db, `INSERT INTO customers (tenant_id, name, email, phone, city, region, kind, attributes, dedupe_key) VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [b.name, b.email || null, b.phone ?? null, b.city ?? null, b.region ?? null, b.kind ?? (ctx.editionId === 'sme' ? 'business' : 'person'), JSON.stringify({ notes: b.notes ?? null }), key])
      .catch((e) => { if (e.code === '23505') throw badRequest('A customer with this phone or email already exists'); throw e; });
    await act(db, ctx, 'customer.created', 'customer', c.id, { name: b.name }, 'customers:write');
    return c;
  });

  route(app, 'PATCH', '/api/customers/:id', { perm: 'customers:write', body: customerSchema.partial() }, async ({ ctx, db, body: b, params }) => {
    const id = idParam(params);
    const c = await one(db, `UPDATE customers SET name = coalesce($2, name), email = CASE WHEN $3::boolean THEN $4 ELSE email END, phone = coalesce($5, phone), city = coalesce($6, city), region = coalesce($7, region),
        attributes = CASE WHEN $8::text IS NULL THEN attributes ELSE attributes || jsonb_build_object('notes', $8::text) END WHERE id = $1 AND deleted_at IS NULL RETURNING *`,
      [id, b.name ?? null, 'email' in b, b.email || null, b.phone ?? null, b.city ?? null, b.region ?? null, b.notes ?? null]);
    if (!c) throw notFound('Customer');
    await act(db, ctx, 'customer.updated', 'customer', id, b, 'customers:write');
    return c;
  });

  route(app, 'GET', '/api/customers/:id', { perm: 'customers:read' }, async ({ ctx, db, params }) => {
    const id = idParam(params);
    const c = await one(db, `SELECT * FROM customers WHERE id = $1 AND deleted_at IS NULL`, [id]);
    if (!c) throw notFound('Customer');
    const [sales, orders, invoices, feedback, contacts, interactions, contracts] = await Promise.all([
      many(db, `SELECT id, occurred_at, total_amount::float AS total, payment_method FROM transactions WHERE customer_id = $1 AND deleted_at IS NULL AND entry_mode NOT IN ('order','invoice') ORDER BY occurred_at DESC LIMIT 100`, [id]),
      hasPerm(ctx, 'orders:read') ? many(db, `SELECT id, external_ref, ordered_at, status, total::float AS total, payment_status FROM orders WHERE customer_id = $1 ORDER BY ordered_at DESC LIMIT 100`, [id]) : [],
      hasPerm(ctx, 'invoicing:read') ? many(db, `SELECT id, number, issued_on, due_on, amount::float AS amount, paid_amount::float AS paid, status FROM invoices WHERE customer_id = $1 ORDER BY issued_on DESC LIMIT 100`, [id]) : [],
      many(db, `SELECT f.*, p.name AS product FROM customer_feedback f LEFT JOIN products p ON p.id = f.product_id WHERE f.customer_id = $1 ORDER BY occurred_at DESC`, [id]),
      hasPerm(ctx, 'crm:read') ? many(db, `SELECT * FROM contacts WHERE customer_id = $1 ORDER BY name`, [id]) : [],
      hasPerm(ctx, 'crm:read') ? many(db, `SELECT i.*, u.full_name AS by_name FROM interactions i LEFT JOIN users u ON u.id = i.by_user_id WHERE i.customer_id = $1 ORDER BY occurred_at DESC LIMIT 100`, [id]) : [],
      hasPerm(ctx, 'crm:read') ? many(db, `SELECT * FROM contracts WHERE customer_id = $1 ORDER BY starts_on DESC`, [id]) : [],
    ]);
    const products = await many(db, `SELECT coalesce(p.name, l.description) AS name, sum(l.quantity)::float AS units FROM transaction_lines l JOIN transactions t ON t.id = l.transaction_id LEFT JOIN products p ON p.id = l.product_id
        WHERE t.customer_id = $1 AND t.deleted_at IS NULL GROUP BY 1
      UNION ALL SELECT coalesce(p.name, l.description), sum(l.quantity)::float FROM order_lines l JOIN orders o ON o.id = l.order_id LEFT JOIN products p ON p.id = l.product_id
        WHERE o.customer_id = $1 AND o.status <> 'cancelled' GROUP BY 1 ORDER BY 2 DESC LIMIT 10`, [id]);
    return { customer: c, sales, orders, invoices, feedback, contacts, interactions, contracts, favouriteProducts: products };
  });

  route(app, 'GET', '/api/feedback', { perm: 'customers:read' }, async ({ db }) =>
    many(db, `SELECT f.*, c.name AS customer, p.name AS product FROM customer_feedback f LEFT JOIN customers c ON c.id = f.customer_id LEFT JOIN products p ON p.id = f.product_id ORDER BY f.occurred_at DESC LIMIT 500`));

  route(app, 'POST', '/api/feedback', { perm: 'customers:write', body: z.object({
    customerId: z.string().uuid().nullish(), productId: z.string().uuid().nullish(), orderId: z.string().uuid().nullish(),
    kind: z.enum(['complaint', 'review', 'refund', 'return', 'praise']), rating: z.coerce.number().int().min(1).max(5).nullish(), body: z.string().max(2000).nullish() }) }, async ({ ctx, db, body: b }) => {
    const f = await one(db, `INSERT INTO customer_feedback (tenant_id, customer_id, product_id, order_id, kind, rating, body) VALUES (app_tenant(), $1,$2,$3,$4,$5,$6) RETURNING *`,
      [b.customerId ?? null, b.productId ?? null, b.orderId ?? null, b.kind, b.rating ?? null, b.body ?? null]);
    await act(db, ctx, 'feedback.recorded', 'customer_feedback', f.id, { kind: b.kind }, 'customers:write');
    await enqueueRiskScan(db, 'feedback');
    return f;
  });

  route(app, 'POST', '/api/feedback/:id/status', { perm: 'customers:write', body: z.object({ status: z.enum(['open', 'resolved', 'dismissed']) }) }, async ({ ctx, db, body: b, params }) => {
    const id = idParam(params);
    const f = await one(db, `UPDATE customer_feedback SET status = $2 WHERE id = $1 RETURNING *`, [id, b.status]);
    if (!f) throw notFound('Feedback');
    await act(db, ctx, 'feedback.status', 'customer_feedback', id, b, 'customers:write');
    return f;
  });
}

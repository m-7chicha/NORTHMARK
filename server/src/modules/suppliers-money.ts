import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { type Db, many, one } from '../db/pool.js';
import { badRequest, notFound } from '../lib/errors.js';
import { hasPerm } from '../core/context.js';
import { idParam, route } from '../core/http.js';
import { recordMovement, requireProduct, supplierComparison, supplierPriceChanges, supplierScorecard } from '../ops/stock.js';
import { enqueueRiskScan } from '../risk/engine.js';
import { act, PAYMENT_METHODS } from './stock-sales.js';

const money = z.coerce.number().min(0).max(1e12);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const supplierSchema = z.object({
  name: z.string().trim().min(1).max(200), contactName: z.string().max(160).nullish(), email: z.string().email().max(200).nullish().or(z.literal('')),
  phone: z.string().max(40).nullish(), country: z.string().max(80).nullish(), category: z.string().max(80).nullish(),
  paymentTermsDays: z.coerce.number().int().min(0).max(365).nullish(), leadTimeDays: z.coerce.number().int().min(0).max(365).nullish(),
});

export const EXPENSE_CATEGORIES = ['rent', 'utilities', 'wages', 'purchases', 'transport', 'marketing', 'advertising', 'delivery', 'maintenance', 'supplies', 'taxes', 'insurance', 'bank_fees', 'software', 'subcontracting', 'other'] as const;

/** Receive purchase lines into stock; the latest purchase cost becomes the product's cost. */
async function receiveLines(db: Db, userId: string, purchaseId: string, lines: { lineId: string; quantity: number; expiresOn?: string | null }[], at?: string) {
  for (const r of lines) {
    if (r.quantity <= 0) continue;
    const l = await one(db, `SELECT * FROM purchase_lines WHERE id = $1 AND purchase_id = $2`, [r.lineId, purchaseId]);
    if (!l) throw notFound('Purchase line');
    if (Number(l.received_qty) + r.quantity > Number(l.quantity) + 1e-6) throw badRequest('You cannot receive more than was ordered');
    await db.query(`UPDATE purchase_lines SET received_qty = received_qty + $2, expires_on = coalesce($3, expires_on) WHERE id = $1`, [l.id, r.quantity, r.expiresOn ?? null]);
    if (l.product_id) {
      await recordMovement(db, { productId: l.product_id, kind: 'in', quantity: r.quantity, unitCost: Number(l.unit_cost), reason: 'Purchase received', refType: 'purchase', refId: purchaseId, expiresOn: r.expiresOn ?? l.expires_on ?? null, occurredAt: at ?? null, userId, source: 'purchase' });
      await db.query(`UPDATE products SET unit_cost = $2 WHERE id = $1`, [l.product_id, l.unit_cost]);
    }
  }
  const s = await one(db, `SELECT bool_and(received_qty >= quantity) AS all_in, bool_or(received_qty > 0) AS any_in FROM purchase_lines WHERE purchase_id = $1`, [purchaseId]);
  await db.query(`UPDATE purchases SET status = $2, received_at = CASE WHEN $2 = 'received' THEN coalesce($3::timestamptz, now()) ELSE received_at END WHERE id = $1`, [purchaseId, s.all_in ? 'received' : s.any_in ? 'partially_received' : 'ordered', at ?? null]);
}

export function suppliersMoneyRoutes(app: FastifyInstance) {
  // ---------------- suppliers ----------------
  route(app, 'GET', '/api/suppliers', { perm: 'suppliers:read' }, async ({ db }) => supplierScorecard(db));
  route(app, 'POST', '/api/suppliers', { perm: 'suppliers:write', body: supplierSchema }, async ({ ctx, db, body: b }) => {
    const s = await one(db, `INSERT INTO suppliers (tenant_id, name, contact_name, email, phone, country, category, payment_terms_days, lead_time_days, dedupe_key)
      VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`, [b.name, b.contactName ?? null, b.email || null, b.phone ?? null, b.country ?? null, b.category ?? null, b.paymentTermsDays ?? null, b.leadTimeDays ?? null, `name:${b.name.toLowerCase()}`])
      .catch((e) => { if (e.code === '23505') throw badRequest('A supplier with this name already exists'); throw e; });
    await act(db, ctx, 'supplier.created', 'supplier', s.id, b, 'suppliers:write');
    return s;
  });
  route(app, 'PATCH', '/api/suppliers/:id', { perm: 'suppliers:write', body: supplierSchema.partial() }, async ({ ctx, db, body: b, params }) => {
    const id = idParam(params);
    const cols: Record<string, string> = { name: 'name', contactName: 'contact_name', email: 'email', phone: 'phone', country: 'country', category: 'category', paymentTermsDays: 'payment_terms_days', leadTimeDays: 'lead_time_days' };
    const sets: string[] = []; const vals: unknown[] = [];
    for (const [k, c] of Object.entries(cols)) if (k in b) { vals.push((b as any)[k] || null); sets.push(`${c} = $${vals.length + 1}`); }
    const s = sets.length ? await one(db, `UPDATE suppliers SET ${sets.join(', ')} WHERE id = $1 AND deleted_at IS NULL RETURNING *`, [id, ...vals]) : await one(db, `SELECT * FROM suppliers WHERE id = $1`, [id]);
    if (!s) throw notFound('Supplier');
    await act(db, ctx, 'supplier.updated', 'supplier', id, b, 'suppliers:write');
    return s;
  });
  route(app, 'GET', '/api/suppliers/:id', { perm: 'suppliers:read' }, async ({ db, params }) => {
    const id = idParam(params);
    const card = (await supplierScorecard(db)).find((s) => s.id === id);
    if (!card) throw notFound('Supplier');
    const [purchases, products, prices] = await Promise.all([
      many(db, `SELECT pu.*, (SELECT count(*)::int FROM purchase_lines l WHERE l.purchase_id = pu.id) AS lines FROM purchases pu WHERE pu.supplier_id = $1 ORDER BY pu.ordered_at DESC LIMIT 100`, [id]),
      many(db, `SELECT id, name, unit_cost::float AS cost, unit_price::float AS price FROM products WHERE supplier_id = $1 AND deleted_at IS NULL ORDER BY name`, [id]),
      many(db, `SELECT p.name AS product, pl.unit_cost::float AS cost, pu.ordered_at FROM purchase_lines pl JOIN purchases pu ON pu.id = pl.purchase_id JOIN products p ON p.id = pl.product_id WHERE pu.supplier_id = $1 AND pu.status <> 'cancelled' ORDER BY p.name, pu.ordered_at`, [id]),
    ]);
    return { supplier: card, purchases, products, prices };
  });
  route(app, 'GET', '/api/suppliers-insights', { perm: 'suppliers:read' }, async ({ db }) => ({ priceChanges: await supplierPriceChanges(db, 3), comparison: await supplierComparison(db) }));

  // ---------------- purchases / purchase orders ----------------
  route(app, 'GET', '/api/purchases', { perm: 'suppliers:read', query: z.object({ status: z.string().optional() }) }, async ({ db, query }) =>
    many(db, `SELECT pu.*, pu.total::float AS total, pu.paid_amount::float AS paid_amount, s.name AS supplier,
        coalesce((SELECT json_agg(json_build_object('id', l.id, 'productId', l.product_id, 'product', coalesce(p.name, l.description), 'quantity', l.quantity::float, 'unitCost', l.unit_cost::float, 'received', l.received_qty::float, 'expiresOn', l.expires_on) ORDER BY p.name)
           FROM purchase_lines l LEFT JOIN products p ON p.id = l.product_id WHERE l.purchase_id = pu.id), '[]') AS lines
      FROM purchases pu JOIN suppliers s ON s.id = pu.supplier_id
     WHERE ($1::text IS NULL OR pu.status = $1) ORDER BY pu.ordered_at DESC LIMIT 300`, [query.status ?? null]));

  route(app, 'POST', '/api/purchases', { perm: 'suppliers:write', body: z.object({
    supplierId: z.string().uuid(), reference: z.string().max(80).nullish(), orderedAt: date.nullish(), expectedAt: date.nullish(), dueDate: date.nullish(),
    projectId: z.string().uuid().nullish(), notes: z.string().max(1000).nullish(), receivedNow: z.boolean().default(false),
    lines: z.array(z.object({ productId: z.string().uuid().nullish(), description: z.string().max(200).nullish(), quantity: z.coerce.number().positive(), unitCost: money, expiresOn: date.nullish() })).min(1).max(300) }) },
    async ({ ctx, db, body: b }) => {
      const sup = await one(db, `SELECT * FROM suppliers WHERE id = $1 AND deleted_at IS NULL`, [b.supplierId]);
      if (!sup) throw notFound('Supplier');
      for (const l of b.lines) { if (l.productId) await requireProduct(db, l.productId); else if (!l.description) throw badRequest('Each line needs a product or a description'); }
      const total = Math.round(b.lines.reduce((s, l) => s + l.quantity * l.unitCost, 0) * 100) / 100;
      const due = b.dueDate ?? (sup.payment_terms_days !== null ? new Date(Date.now() + sup.payment_terms_days * 86400000).toISOString().slice(0, 10) : null);
      const p = await one(db, `INSERT INTO purchases (tenant_id, supplier_id, reference, status, ordered_at, expected_at, due_date, total, project_id, notes, created_by)
        VALUES (app_tenant(), $1,$2,'ordered', coalesce($3::date::timestamptz, now()), $4,$5,$6,$7,$8,$9) RETURNING *`,
        [b.supplierId, b.reference ?? null, b.orderedAt ?? null, b.expectedAt ?? null, due, total, b.projectId ?? null, b.notes ?? null, ctx.userId]);
      const ids: string[] = [];
      for (const l of b.lines) ids.push((await one(db, `INSERT INTO purchase_lines (tenant_id, purchase_id, product_id, description, quantity, unit_cost, expires_on) VALUES (app_tenant(), $1,$2,$3,$4,$5,$6) RETURNING id`, [p.id, l.productId ?? null, l.description ?? null, l.quantity, l.unitCost, l.expiresOn ?? null])).id);
      if (b.receivedNow) await receiveLines(db, ctx.userId, p.id, b.lines.map((l, i) => ({ lineId: ids[i], quantity: l.quantity, expiresOn: l.expiresOn })), b.orderedAt ? `${b.orderedAt}T12:00:00Z` : undefined);
      await act(db, ctx, 'purchase.created', 'purchase', p.id, { supplier: sup.name, total, lines: b.lines.length, receivedNow: b.receivedNow }, 'suppliers:write');
      await enqueueRiskScan(db, 'purchase');
      return one(db, `SELECT * FROM purchases WHERE id = $1`, [p.id]);
    });

  route(app, 'POST', '/api/purchases/:id/receive', { perm: 'suppliers:write', body: z.object({ lines: z.array(z.object({ lineId: z.string().uuid(), quantity: z.coerce.number().min(0), expiresOn: date.nullish() })).min(1) }) }, async ({ ctx, db, body: b, params }) => {
    const id = idParam(params);
    const p = await one(db, `SELECT * FROM purchases WHERE id = $1 FOR UPDATE`, [id]);
    if (!p) throw notFound('Purchase');
    if (['received', 'cancelled'].includes(p.status)) throw badRequest(`This purchase is already ${p.status}`);
    await receiveLines(db, ctx.userId, id, b.lines);
    await act(db, ctx, 'purchase.received', 'purchase', id, b, 'suppliers:write');
    await enqueueRiskScan(db, 'purchase_received');
    return one(db, `SELECT * FROM purchases WHERE id = $1`, [id]);
  });

  route(app, 'POST', '/api/purchases/:id/cancel', { perm: 'suppliers:write' }, async ({ ctx, db, params }) => {
    const id = idParam(params);
    const p = await one(db, `UPDATE purchases SET status = 'cancelled' WHERE id = $1 AND status IN ('draft','ordered') RETURNING *`, [id]);
    if (!p) throw badRequest('Only purchases that have not been received can be cancelled');
    await act(db, ctx, 'purchase.cancelled', 'purchase', id, null, 'suppliers:write');
    return p;
  });

  route(app, 'POST', '/api/purchases/:id/payments', { perm: 'suppliers:pay', body: z.object({ amount: money.refine((x) => x > 0), method: z.enum(PAYMENT_METHODS), paidAt: date.nullish() }) }, async ({ ctx, db, body: b, params }) => {
    const id = idParam(params);
    const p = await one(db, `SELECT * FROM purchases WHERE id = $1 FOR UPDATE`, [id]);
    if (!p || p.status === 'cancelled') throw notFound('Purchase');
    if (Number(p.paid_amount) + b.amount > Number(p.total) + 0.009) throw badRequest(`Only ${(Number(p.total) - Number(p.paid_amount)).toFixed(2)} is still owed on this purchase`);
    const at = b.paidAt ? `${b.paidAt}T12:00:00Z` : new Date().toISOString();
    await db.query(`INSERT INTO supplier_payments (tenant_id, purchase_id, amount, paid_at, method, created_by) VALUES (app_tenant(), $1,$2,$3,$4,$5)`, [id, b.amount, at, b.method, ctx.userId]);
    await db.query(`UPDATE purchases SET paid_amount = paid_amount + $2 WHERE id = $1`, [id, b.amount]);
    if (b.method !== 'credit') await db.query(`INSERT INTO cash_entries (tenant_id, kind, amount, method, note, ref_type, ref_id, occurred_at, created_by) VALUES (app_tenant(), 'out', $1, $2, 'Supplier payment', 'purchase', $3, $4, $5)`, [b.amount, b.method, id, at, ctx.userId]);
    await act(db, ctx, 'supplier.paid', 'purchase', id, b, 'suppliers:pay');
    await enqueueRiskScan(db, 'supplier_payment');
    return one(db, `SELECT * FROM purchases WHERE id = $1`, [id]);
  });

  // ---------------- expenses & obligations ----------------
  route(app, 'GET', '/api/expenses', { perm: 'expenses:read', query: z.object({ from: date.optional(), to: date.optional(), unpaid: z.coerce.boolean().optional() }) }, async ({ db, query }) =>
    many(db, `SELECT e.id, e.occurred_at, e.category, e.description, e.amount::float AS amount, e.due_date, e.paid_at, e.payment_method, e.recurring, e.synthetic, s.name AS supplier,
        CASE WHEN e.source_file_id IS NOT NULL THEN 'file' WHEN e.source_dataset_id IS NOT NULL THEN 'import' ELSE 'manual' END AS source
      FROM expenses e LEFT JOIN suppliers s ON s.id = e.supplier_id
     WHERE e.deleted_at IS NULL AND ($1::date IS NULL OR e.occurred_at::date >= $1) AND ($2::date IS NULL OR e.occurred_at::date <= $2)
       AND (NOT coalesce($3, false) OR (e.paid_at IS NULL AND e.due_date IS NOT NULL)) ORDER BY e.occurred_at DESC LIMIT 1000`, [query.from ?? null, query.to ?? null, query.unpaid ?? null]));

  const expenseSchema = z.object({ occurredAt: date, category: z.enum(EXPENSE_CATEGORIES), description: z.string().max(300).nullish(), amount: money.refine((x) => x > 0, 'Enter the amount'),
    supplierId: z.string().uuid().nullish(), dueDate: date.nullish(), paid: z.boolean().default(true), paymentMethod: z.enum(PAYMENT_METHODS).nullish(), recurring: z.enum(['monthly', 'quarterly', 'yearly']).nullish() });
  route(app, 'POST', '/api/expenses', { perm: 'expenses:write', body: expenseSchema }, async ({ ctx, db, body: b }) => {
    const at = `${b.occurredAt}T12:00:00Z`;
    const e = await one(db, `INSERT INTO expenses (tenant_id, occurred_at, category, description, amount, currency, supplier_id, due_date, paid_at, payment_method, recurring, created_by, dedupe_key)
      VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
      [at, b.category, b.description ?? null, b.amount, ctx.currency, b.supplierId ?? null, b.dueDate ?? null, b.paid ? at : null, b.paymentMethod ?? null, b.recurring ?? null, ctx.userId, `manual:${randomUUID()}`]);
    if (b.paid && b.paymentMethod && b.paymentMethod !== 'credit') await db.query(`INSERT INTO cash_entries (tenant_id, kind, amount, method, note, ref_type, ref_id, occurred_at, created_by) VALUES (app_tenant(), 'out', $1, $2, $3, 'expense', $4, $5, $6)`, [b.amount, b.paymentMethod, `Expense: ${b.category}`, e.id, at, ctx.userId]);
    await act(db, ctx, 'expense.recorded', 'expense', e.id, b, 'expenses:write');
    await enqueueRiskScan(db, 'expense');
    return e;
  });
  route(app, 'POST', '/api/expenses/:id/pay', { perm: 'expenses:write', body: z.object({ paymentMethod: z.enum(PAYMENT_METHODS), paidAt: date.nullish() }) }, async ({ ctx, db, body: b, params }) => {
    const id = idParam(params);
    const at = b.paidAt ? `${b.paidAt}T12:00:00Z` : new Date().toISOString();
    const e = await one(db, `UPDATE expenses SET paid_at = $2, payment_method = $3 WHERE id = $1 AND paid_at IS NULL AND deleted_at IS NULL RETURNING *`, [id, at, b.paymentMethod]);
    if (!e) throw badRequest('This expense is already paid');
    if (b.paymentMethod !== 'credit') await db.query(`INSERT INTO cash_entries (tenant_id, kind, amount, method, note, ref_type, ref_id, occurred_at, created_by) VALUES (app_tenant(), 'out', $1, $2, $3, 'expense', $4, $5, $6)`, [e.amount, b.paymentMethod, `Expense: ${e.category}`, id, at, ctx.userId]);
    await act(db, ctx, 'expense.paid', 'expense', id, b, 'expenses:write');
    return e;
  });
  route(app, 'DELETE', '/api/expenses/:id', { perm: 'expenses:write' }, async ({ ctx, db, params }) => {
    const id = idParam(params);
    const e = await one(db, `UPDATE expenses SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL RETURNING amount, category`, [id]);
    if (!e) throw notFound('Expense');
    await act(db, ctx, 'expense.removed', 'expense', id, null, 'expenses:write', e);
    return { ok: true };
  });

  // ---------------- cash book ----------------
  route(app, 'GET', '/api/cash', { perm: 'expenses:read' }, async ({ db }) => {
    const entries = await many(db, `SELECT c.*, c.amount::float AS amount, u.full_name AS by_name FROM cash_entries c LEFT JOIN users u ON u.id = c.created_by ORDER BY occurred_at DESC LIMIT 300`);
    const pos = await cashPosition(db);
    return { entries, position: pos };
  });
  route(app, 'POST', '/api/cash', { perm: 'expenses:write', body: z.object({ kind: z.enum(['in', 'out', 'count', 'balance']), amount: money, method: z.string().max(30).default('cash'), account: z.string().max(80).nullish(), note: z.string().max(300).nullish(), occurredAt: date.nullish() }) }, async ({ ctx, db, body: b }) => {
    const c = await one(db, `INSERT INTO cash_entries (tenant_id, kind, amount, method, account, note, occurred_at, created_by) VALUES (app_tenant(), $1,$2,$3,$4,$5, coalesce($6::date::timestamptz + interval '18 hours', now()), $7) RETURNING *`,
      [b.kind, b.amount, b.method, b.account ?? null, b.note ?? null, b.occurredAt ?? null, ctx.userId]);
    await act(db, ctx, `cash.${b.kind}`, 'cash_entry', c.id, b, 'expenses:write');
    await enqueueRiskScan(db, 'cash');
    return c;
  });

  // ---------------- simple finance overview (shop & shared) ----------------
  route(app, 'GET', '/api/money/summary', { perm: 'expenses:read', query: z.object({ from: date, to: date }) }, async ({ ctx, db, query: { from, to } }) => {
    const [sales, lines, exp, byCat, purchases, cash, upcoming] = await Promise.all([
      one(db, `SELECT coalesce(sum(total_amount),0)::float AS total, count(*)::int AS n FROM transactions WHERE deleted_at IS NULL AND occurred_at::date BETWEEN $1 AND $2`, [from, to]),
      one(db, `SELECT coalesce(sum(l.line_total),0)::float AS itemised, coalesce(sum(l.line_total) FILTER (WHERE l.unit_cost IS NOT NULL),0)::float AS with_cost, coalesce(sum(l.unit_cost*l.quantity),0)::float AS cogs
         FROM transaction_lines l JOIN transactions t ON t.id = l.transaction_id WHERE t.deleted_at IS NULL AND t.occurred_at::date BETWEEN $1 AND $2`, [from, to]),
      one(db, `SELECT coalesce(sum(amount),0)::float AS total, count(*)::int AS n FROM expenses WHERE deleted_at IS NULL AND occurred_at::date BETWEEN $1 AND $2 AND category <> 'purchases'`, [from, to]),
      many(db, `SELECT category, sum(amount)::float AS total FROM expenses WHERE deleted_at IS NULL AND occurred_at::date BETWEEN $1 AND $2 GROUP BY 1 ORDER BY 2 DESC`, [from, to]),
      one(db, `SELECT coalesce(sum(total),0)::float AS total, coalesce(sum(paid_amount),0)::float AS paid FROM purchases WHERE status <> 'cancelled' AND ordered_at::date BETWEEN $1 AND $2`, [from, to]),
      one(db, `SELECT coalesce(sum(amount) FILTER (WHERE kind = 'in'),0)::float AS cash_in, coalesce(sum(amount) FILTER (WHERE kind = 'out'),0)::float AS cash_out FROM cash_entries WHERE occurred_at::date BETWEEN $1 AND $2`, [from, to]),
      upcomingObligations(db, 30),
    ]);
    const grossProfit = lines.with_cost - lines.cogs;
    return {
      period: { from, to }, currency: ctx.currency,
      revenue: { recorded: sales.total, count: sales.n, itemised: lines.itemised },
      grossMargin: { profit: Math.round(grossProfit), pct: lines.with_cost > 0 ? Math.round((grossProfit / lines.with_cost) * 1000) / 10 : null, coveragePct: sales.total > 0 ? Math.round((lines.with_cost / sales.total) * 1000) / 10 : 0 },
      expenses: { ...exp, byCategory: byCat }, purchases, cash, position: hasPerm(ctx, 'expenses:read') ? await cashPosition(db) : null, upcoming,
      notes: ['Gross margin uses only sales lines with a known purchase cost.', 'This is not a full accounting statement; net profit is not calculated because taxes, depreciation and owner drawings are not recorded.'],
    };
  });
}

/**
 * Money available (cash and bank together): the latest recorded balance plus every money movement since.
 * Till counts ("count") are kept to check the cash drawer and do not replace the balance.
 * Without any recorded balance, the position is only the net of recorded movements (low confidence).
 */
export async function cashPosition(db: Db) {
  const anchor = await one(db, `SELECT amount::float AS amount, occurred_at FROM cash_entries WHERE kind = 'balance' ORDER BY occurred_at DESC LIMIT 1`);
  const since = await one(db, `SELECT coalesce(sum(amount) FILTER (WHERE kind = 'in'),0)::float - coalesce(sum(amount) FILTER (WHERE kind = 'out'),0)::float AS net,
      coalesce(sum(amount) FILTER (WHERE kind = 'in' AND method = 'cash'),0)::float - coalesce(sum(amount) FILTER (WHERE kind = 'out' AND method = 'cash'),0)::float AS cash_net
    FROM cash_entries WHERE kind IN ('in','out') AND occurred_at <= now() AND ($1::timestamptz IS NULL OR occurred_at > $1)`, [anchor?.occurred_at ?? null]);
  const lastCount = await one(db, `SELECT amount::float AS amount, occurred_at FROM cash_entries WHERE kind = 'count' ORDER BY occurred_at DESC LIMIT 1`);
  return { amount: Math.round(((anchor?.amount ?? 0) + since.net) * 100) / 100, anchoredAt: anchor?.occurred_at ?? null,
    basis: anchor ? 'last recorded balance plus money movements since' : 'recorded money movements only (no balance recorded yet)', confidence: anchor ? 'medium' : 'low', lastTillCount: lastCount };
}

/** Unpaid obligations due within N days: expenses with a due date and supplier purchases still owed. */
export async function upcomingObligations(db: Db, days: number) {
  const items = await many(db, `
    SELECT 'expense' AS type, e.id, coalesce(e.description, e.category) AS label, e.amount::float AS amount, e.due_date AS due FROM expenses e
     WHERE e.deleted_at IS NULL AND e.paid_at IS NULL AND e.due_date IS NOT NULL AND e.due_date <= current_date + $1::int
    UNION ALL
    SELECT 'purchase', pu.id, s.name || coalesce(' · ' || pu.reference, ''), (pu.total - pu.paid_amount)::float, coalesce(pu.due_date, pu.ordered_at::date + coalesce(s.payment_terms_days, 30))
      FROM purchases pu JOIN suppliers s ON s.id = pu.supplier_id
     WHERE pu.status <> 'cancelled' AND pu.total > pu.paid_amount AND coalesce(pu.due_date, pu.ordered_at::date + coalesce(s.payment_terms_days, 30)) <= current_date + $1::int
    ORDER BY due`, [days]);
  return { total: Math.round(items.reduce((s, i) => s + i.amount, 0) * 100) / 100, overdue: items.filter((i) => new Date(i.due) < new Date(new Date().toISOString().slice(0, 10))).length, items };
}

import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { type Db, many, one } from '../db/pool.js';
import { badRequest, notFound } from '../lib/errors.js';
import { hasPerm } from '../core/context.js';
import { idParam, route } from '../core/http.js';
import { cashForecast, contractRenewals, customerConcentration, departmentPerformance, keyPersonDependencies, objectivesProgress, pipeline, projectHealth, receivables, serviceRevenue } from '../ops/company.js';
import { enqueueRiskScan } from '../risk/engine.js';
import { act, PAYMENT_METHODS } from './stock-sales.js';
import { cashPosition, upcomingObligations } from './suppliers-money.js';

const money = z.coerce.number().min(0).max(1e12);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const uuidN = z.string().uuid().nullish();

/** Issue an invoice: it becomes invoiced revenue (one transaction) — collection is tracked separately through payments. */
export async function issueInvoice(db: Db, userId: string | null, currency: string, b: { customerId: string; contractId?: string | null; projectId?: string | null; number?: string | null; issuedOn: string; dueOn: string; amount: number; description?: string | null; synthetic?: boolean }) {
  const c = await one(db, `SELECT id FROM customers WHERE id = $1 AND deleted_at IS NULL`, [b.customerId]);
  if (!c) throw notFound('Client');
  if (b.dueOn < b.issuedOn) throw badRequest('The due date is before the issue date');
  const number = b.number ?? `INV-${new Date(b.issuedOn).getUTCFullYear()}-${String(((await one(db, `SELECT count(*)::int n FROM invoices`)).n + 1)).padStart(4, '0')}`;
  const tr = await one(db, `INSERT INTO transactions (tenant_id, external_ref, occurred_at, customer_id, channel, total_amount, currency, entry_mode, created_by, dedupe_key, synthetic)
    VALUES (app_tenant(), $1, $2::date + time '09:00', $3, 'invoice', $4, $5, 'invoice', $6, $7, $8) RETURNING id`, [number, b.issuedOn, b.customerId, b.amount, currency, userId, `invoice:${number}`, b.synthetic ?? false])
    .catch((e) => { if (e.code === '23505') throw badRequest('This invoice number already exists'); throw e; });
  const inv = await one(db, `INSERT INTO invoices (tenant_id, customer_id, contract_id, project_id, number, issued_on, due_on, amount, description, transaction_id, created_by, synthetic)
    VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
    [b.customerId, b.contractId ?? null, b.projectId ?? null, number, b.issuedOn, b.dueOn, b.amount, b.description ?? null, tr.id, userId, b.synthetic ?? false]);
  return inv;
}

export async function recordInvoicePayment(db: Db, userId: string | null, invoiceId: string, amount: number, paidOn: string, method: string, synthetic = false) {
  const inv = await one(db, `SELECT * FROM invoices WHERE id = $1 FOR UPDATE`, [invoiceId]);
  if (!inv || inv.status === 'cancelled' || inv.status === 'draft') throw notFound('Issued invoice');
  const open = Number(inv.amount) - Number(inv.paid_amount);
  if (amount > open + 0.009) throw badRequest(`Only ${open.toFixed(2)} is still due on this invoice`);
  await db.query(`INSERT INTO invoice_payments (tenant_id, invoice_id, amount, paid_on, method, created_by, synthetic) VALUES (app_tenant(), $1,$2,$3,$4,$5,$6)`, [invoiceId, amount, paidOn, method, userId, synthetic]);
  const paid = Number(inv.paid_amount) + amount;
  const status = paid >= Number(inv.amount) - 0.009 ? 'paid' : 'partially_paid';
  await db.query(`UPDATE invoices SET paid_amount = $2, status = $3 WHERE id = $1`, [invoiceId, paid, status]);
  await db.query(`INSERT INTO cash_entries (tenant_id, kind, amount, method, account, note, ref_type, ref_id, occurred_at, created_by, synthetic) VALUES (app_tenant(), 'in', $1, $2, 'bank', $3, 'invoice', $4, $5::date + time '10:00', $6, $7)`,
    [amount, method, `Payment ${inv.number}`, invoiceId, paidOn, userId, synthetic]);
  return { status, paid };
}

export function companyRoutes(app: FastifyInstance) {
  // ---------------- CRM: leads, contacts, interactions ----------------
  route(app, 'GET', '/api/crm/overview', { perm: 'crm:read' }, async ({ db }) => {
    const [stages, leads, concentration, renewals, quiet] = await Promise.all([
      pipeline(db),
      many(db, `SELECT l.*, l.value::float AS value, s.name AS service, e.full_name AS owner FROM leads l LEFT JOIN products s ON s.id = l.service_id LEFT JOIN employees e ON e.id = l.owner_employee_id ORDER BY l.updated_at DESC LIMIT 500`),
      customerConcentration(db), contractRenewals(db, 120),
      many(db, `SELECT c.id, c.name, max(i.occurred_at) AS last_contact FROM customers c LEFT JOIN interactions i ON i.customer_id = c.id WHERE c.deleted_at IS NULL AND c.kind = 'business'
        GROUP BY c.id HAVING max(i.occurred_at) IS NULL OR max(i.occurred_at) < now() - interval '60 days' ORDER BY last_contact NULLS FIRST LIMIT 20`),
    ]);
    return { stages, leads, concentration, renewals, quietClients: quiet };
  });

  const leadSchema = z.object({ company: z.string().min(1).max(200), contactName: z.string().max(160).nullish(), email: z.string().email().nullish().or(z.literal('')), phone: z.string().max(40).nullish(), source: z.string().max(80).nullish(),
    stage: z.enum(['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost']).optional(), value: money.nullish(), serviceId: uuidN, ownerEmployeeId: uuidN, expectedClose: date.nullish(), lostReason: z.string().max(300).nullish() });
  route(app, 'POST', '/api/crm/leads', { perm: 'crm:write', body: leadSchema }, async ({ ctx, db, body: b }) => {
    const l = await one(db, `INSERT INTO leads (tenant_id, company, contact_name, email, phone, source, stage, value, service_id, owner_employee_id, expected_close) VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [b.company, b.contactName ?? null, b.email || null, b.phone ?? null, b.source ?? null, b.stage ?? 'new', b.value ?? null, b.serviceId ?? null, b.ownerEmployeeId ?? null, b.expectedClose ?? null]);
    await act(db, ctx, 'lead.created', 'lead', l.id, b, 'crm:write');
    return l;
  });
  route(app, 'PATCH', '/api/crm/leads/:id', { perm: 'crm:write', body: leadSchema.partial() }, async ({ ctx, db, body: b, params }) => {
    const id = idParam(params);
    const cur = await one(db, `SELECT * FROM leads WHERE id = $1 FOR UPDATE`, [id]);
    if (!cur) throw notFound('Lead');
    if (b.stage === 'lost' && !b.lostReason && !cur.lost_reason) throw badRequest('Say why the lead was lost');
    const cols: Record<string, string> = { company: 'company', contactName: 'contact_name', email: 'email', phone: 'phone', source: 'source', stage: 'stage', value: 'value', serviceId: 'service_id', ownerEmployeeId: 'owner_employee_id', expectedClose: 'expected_close', lostReason: 'lost_reason' };
    const sets: string[] = []; const vals: unknown[] = [];
    for (const [k, c] of Object.entries(cols)) if (k in b) { vals.push((b as any)[k] || null); sets.push(`${c} = $${vals.length + 1}`); }
    let l = await one(db, `UPDATE leads SET ${[...sets, 'updated_at = now()'].join(', ')} WHERE id = $1 RETURNING *`, [id, ...vals]);
    // Winning a lead creates (or links) the client record so contracts and invoices can follow.
    if (b.stage === 'won' && !l.customer_id) {
      const c = await one(db, `INSERT INTO customers (tenant_id, name, email, phone, kind, dedupe_key) VALUES (app_tenant(), $1,$2,$3,'business',$4) ON CONFLICT (tenant_id, dedupe_key) DO UPDATE SET name = customers.name RETURNING id`,
        [l.company, l.email, l.phone, `company:${l.company.toLowerCase()}`]);
      l = await one(db, `UPDATE leads SET customer_id = $2 WHERE id = $1 RETURNING *`, [id, c.id]);
      if (l.contact_name) await db.query(`INSERT INTO contacts (tenant_id, customer_id, name, email, phone) VALUES (app_tenant(), $1,$2,$3,$4)`, [c.id, l.contact_name, l.email, l.phone]);
    }
    await act(db, ctx, 'lead.updated', 'lead', id, b, 'crm:write', { stage: cur.stage });
    return l;
  });
  route(app, 'POST', '/api/crm/interactions', { perm: 'crm:write', body: z.object({ customerId: uuidN, leadId: uuidN, kind: z.enum(['call', 'meeting', 'email', 'visit', 'note']), summary: z.string().min(2).max(2000), occurredAt: z.string().datetime({ offset: true }).nullish() }) }, async ({ ctx, db, body: b }) => {
    if (!b.customerId && !b.leadId) throw badRequest('Choose a client or a lead');
    const i = await one(db, `INSERT INTO interactions (tenant_id, customer_id, lead_id, kind, summary, occurred_at, by_user_id) VALUES (app_tenant(), $1,$2,$3,$4, coalesce($5::timestamptz, now()), $6) RETURNING *`, [b.customerId ?? null, b.leadId ?? null, b.kind, b.summary, b.occurredAt ?? null, ctx.userId]);
    await act(db, ctx, 'interaction.recorded', 'interaction', i.id, { kind: b.kind }, 'crm:write');
    return i;
  });
  route(app, 'POST', '/api/crm/contacts', { perm: 'crm:write', body: z.object({ customerId: z.string().uuid(), name: z.string().min(1).max(160), role: z.string().max(120).nullish(), email: z.string().email().nullish().or(z.literal('')), phone: z.string().max(40).nullish() }) }, async ({ ctx, db, body: b }) => {
    const c = await one(db, `INSERT INTO contacts (tenant_id, customer_id, name, role, email, phone) VALUES (app_tenant(), $1,$2,$3,$4,$5) RETURNING *`, [b.customerId, b.name, b.role ?? null, b.email || null, b.phone ?? null]);
    await act(db, ctx, 'contact.created', 'contact', c.id, { name: b.name }, 'crm:write');
    return c;
  });

  // ---------------- contracts ----------------
  route(app, 'GET', '/api/contracts', { perm: 'crm:read' }, async ({ db }) =>
    many(db, `SELECT ct.*, ct.value::float AS value, c.name AS customer, s.name AS service, coalesce(ct.renewal_on, ct.ends_on) - current_date AS days_to_renewal FROM contracts ct JOIN customers c ON c.id = ct.customer_id LEFT JOIN products s ON s.id = ct.service_id ORDER BY ct.status, coalesce(ct.renewal_on, ct.ends_on) NULLS LAST`));
  route(app, 'POST', '/api/contracts', { perm: 'crm:write', body: z.object({ customerId: z.string().uuid(), serviceId: uuidN, title: z.string().min(1).max(200), value: money, billing: z.enum(['one_off', 'monthly', 'quarterly', 'yearly']), startsOn: date, endsOn: date.nullish(), renewalOn: date.nullish() }) },
    async ({ ctx, db, body: b }) => {
      const c = await one(db, `INSERT INTO contracts (tenant_id, customer_id, service_id, title, value, billing, starts_on, ends_on, renewal_on) VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
        [b.customerId, b.serviceId ?? null, b.title, b.value, b.billing, b.startsOn, b.endsOn ?? null, b.renewalOn ?? null]);
      if (b.renewalOn || b.endsOn) await db.query(`INSERT INTO document_deadlines (tenant_id, contract_id, kind, label, due_on, source, status) VALUES (app_tenant(), $1, $2, $3, $4, 'manual', 'confirmed')`, [c.id, b.renewalOn ? 'renewal' : 'contract_end', `${b.title}: ${b.renewalOn ? 'renewal' : 'end'}`, b.renewalOn ?? b.endsOn]);
      await act(db, ctx, 'contract.created', 'contract', c.id, b, 'crm:write');
      return c;
    });
  route(app, 'POST', '/api/contracts/:id/status', { perm: 'crm:write', body: z.object({ status: z.enum(['active', 'expired', 'terminated', 'renewed']), renewalOn: date.nullish(), endsOn: date.nullish() }) }, async ({ ctx, db, body: b, params }) => {
    const id = idParam(params);
    const c = await one(db, `UPDATE contracts SET status = $2, renewal_on = coalesce($3, renewal_on), ends_on = coalesce($4, ends_on) WHERE id = $1 RETURNING *`, [id, b.status, b.renewalOn ?? null, b.endsOn ?? null]);
    if (!c) throw notFound('Contract');
    await act(db, ctx, 'contract.status', 'contract', id, b, 'crm:write');
    await enqueueRiskScan(db, 'contract');
    return c;
  });

  // ---------------- services ----------------
  route(app, 'GET', '/api/services', { perm: 'products:read' }, async ({ db }) => serviceRevenue(db));
  route(app, 'POST', '/api/services', { perm: 'crm:write', body: z.object({ name: z.string().min(1).max(200), category: z.string().max(80).nullish(), unitPrice: money.nullish(), unitCost: money.nullish() }) }, async ({ ctx, db, body: b }) => {
    const s = await one(db, `INSERT INTO products (tenant_id, name, category, kind, unit_price, unit_cost, currency, dedupe_key) VALUES (app_tenant(), $1,$2,'service',$3,$4,$5,$6) RETURNING *`, [b.name, b.category ?? null, b.unitPrice ?? null, b.unitCost ?? null, ctx.currency, `service:${randomUUID()}`]);
    await act(db, ctx, 'service.created', 'product', s.id, b, 'crm:write');
    return s;
  });

  // ---------------- projects ----------------
  route(app, 'GET', '/api/projects', { perm: 'projects:read' }, async ({ db }) => projectHealth(db));
  route(app, 'GET', '/api/projects/:id', { perm: 'projects:read' }, async ({ ctx, db, params }) => {
    const id = idParam(params);
    const p = (await projectHealth(db)).find((x) => x.id === id);
    if (!p) throw notFound('Project');
    const [milestones, costs, tasks, invoices, purchases] = await Promise.all([
      many(db, `SELECT * FROM project_milestones WHERE project_id = $1 ORDER BY due_on`, [id]),
      many(db, `SELECT pc.*, pc.amount::float AS amount, s.name AS supplier FROM project_costs pc LEFT JOIN suppliers s ON s.id = pc.supplier_id WHERE project_id = $1 ORDER BY incurred_on DESC`, [id]),
      hasPerm(ctx, 'tasks:read') ? many(db, `SELECT t.id, t.title, t.status, t.due_at, t.blocker, e.full_name AS assignee FROM tasks t LEFT JOIN employees e ON e.id = t.assignee_employee_id WHERE t.project_id = $1 ORDER BY t.due_at NULLS LAST`, [id]) : [],
      hasPerm(ctx, 'invoicing:read') ? many(db, `SELECT id, number, issued_on, due_on, amount::float AS amount, paid_amount::float AS paid, status FROM invoices WHERE project_id = $1 ORDER BY issued_on`, [id]) : [],
      hasPerm(ctx, 'suppliers:read') ? many(db, `SELECT pu.id, pu.reference, pu.status, pu.total::float AS total, pu.expected_at, pu.received_at, s.name AS supplier FROM purchases pu JOIN suppliers s ON s.id = pu.supplier_id WHERE pu.project_id = $1`, [id]) : [],
    ]);
    return { project: p, milestones, costs, tasks, invoices, purchases };
  });
  const projectSchema = z.object({ name: z.string().min(1).max(200), customerId: uuidN, contractId: uuidN, serviceId: uuidN, managerEmployeeId: uuidN, departmentId: uuidN, contractValue: money.default(0), estimatedCost: money.default(0),
    startsOn: date.nullish(), dueOn: date.nullish(), status: z.enum(['planned', 'active', 'on_hold', 'completed', 'cancelled']).optional(), blocker: z.string().max(500).nullish(), dependencySupplierId: uuidN, completionEvidence: z.string().max(2000).nullish() });
  route(app, 'POST', '/api/projects', { perm: 'projects:write', body: projectSchema }, async ({ ctx, db, body: b }) => {
    const p = await one(db, `INSERT INTO projects (tenant_id, name, customer_id, contract_id, service_id, manager_employee_id, department_id, contract_value, estimated_cost, starts_on, due_on, status, blocker, dependency_supplier_id) VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
      [b.name, b.customerId ?? null, b.contractId ?? null, b.serviceId ?? null, b.managerEmployeeId ?? null, b.departmentId ?? null, b.contractValue, b.estimatedCost, b.startsOn ?? null, b.dueOn ?? null, b.status ?? 'planned', b.blocker ?? null, b.dependencySupplierId ?? null]);
    await act(db, ctx, 'project.created', 'project', p.id, b, 'projects:write');
    return p;
  });
  route(app, 'PATCH', '/api/projects/:id', { perm: 'projects:write', body: projectSchema.partial() }, async ({ ctx, db, body: b, params }) => {
    const id = idParam(params);
    if (b.status === 'completed' && !b.completionEvidence) {
      const cur = await one(db, `SELECT completion_evidence FROM projects WHERE id = $1`, [id]);
      if (!cur?.completion_evidence) throw badRequest('Add completion evidence (what was delivered and where it is recorded)');
    }
    const cols: Record<string, string> = { name: 'name', customerId: 'customer_id', contractId: 'contract_id', serviceId: 'service_id', managerEmployeeId: 'manager_employee_id', departmentId: 'department_id', contractValue: 'contract_value', estimatedCost: 'estimated_cost', startsOn: 'starts_on', dueOn: 'due_on', status: 'status', blocker: 'blocker', dependencySupplierId: 'dependency_supplier_id', completionEvidence: 'completion_evidence' };
    const sets: string[] = []; const vals: unknown[] = [];
    for (const [k, c] of Object.entries(cols)) if (k in b) { vals.push((b as any)[k] ?? null); sets.push(`${c} = $${vals.length + 1}`); }
    if (b.status === 'completed') sets.push('completed_on = current_date');
    const p = await one(db, `UPDATE projects SET ${sets.join(', ')} WHERE id = $1 RETURNING *`, [id, ...vals]);
    if (!p) throw notFound('Project');
    await act(db, ctx, 'project.updated', 'project', id, b, 'projects:write');
    await enqueueRiskScan(db, 'project');
    return p;
  });
  route(app, 'POST', '/api/projects/:id/milestones', { perm: 'projects:write', body: z.object({ name: z.string().min(1).max(200), dueOn: date }) }, async ({ ctx, db, body: b, params }) => {
    const id = idParam(params);
    const m = await one(db, `INSERT INTO project_milestones (tenant_id, project_id, name, due_on) VALUES (app_tenant(), $1,$2,$3) RETURNING *`, [id, b.name, b.dueOn]);
    await act(db, ctx, 'milestone.created', 'project', id, b, 'projects:write');
    return m;
  });
  route(app, 'POST', '/api/projects/milestones/:id/complete', { perm: 'projects:write', body: z.object({ evidence: z.string().min(3).max(2000) }) }, async ({ ctx, db, body: b, params }) => {
    const id = idParam(params);
    const m = await one(db, `UPDATE project_milestones SET completed_on = current_date, evidence = $2 WHERE id = $1 AND completed_on IS NULL RETURNING *`, [id, b.evidence]);
    if (!m) throw badRequest('Milestone not found or already completed');
    await act(db, ctx, 'milestone.completed', 'project', m.project_id, b, 'projects:write');
    return m;
  });
  route(app, 'POST', '/api/projects/:id/costs', { perm: 'projects:write', body: z.object({ kind: z.enum(['labour', 'materials', 'subcontract', 'travel', 'other']), description: z.string().max(300).nullish(), amount: money.refine((x) => x > 0), incurredOn: date, supplierId: uuidN }) },
    async ({ ctx, db, body: b, params }) => {
      const id = idParam(params);
      const c = await one(db, `INSERT INTO project_costs (tenant_id, project_id, kind, description, amount, incurred_on, supplier_id) VALUES (app_tenant(), $1,$2,$3,$4,$5,$6) RETURNING *`, [id, b.kind, b.description ?? null, b.amount, b.incurredOn, b.supplierId ?? null]);
      await act(db, ctx, 'project.cost_recorded', 'project', id, b, 'projects:write');
      await enqueueRiskScan(db, 'project_cost');
      return c;
    });

  // ---------------- invoicing & cash ----------------
  route(app, 'GET', '/api/invoices', { perm: 'invoicing:read' }, async ({ db }) =>
    many(db, `SELECT i.*, i.amount::float AS amount, i.paid_amount::float AS paid_amount, c.name AS customer, p.name AS project, (current_date - i.due_on) AS days_overdue
      FROM invoices i JOIN customers c ON c.id = i.customer_id LEFT JOIN projects p ON p.id = i.project_id ORDER BY i.issued_on DESC LIMIT 2000`));
  route(app, 'POST', '/api/invoices', { perm: 'invoicing:write', body: z.object({ customerId: z.string().uuid(), contractId: uuidN, projectId: uuidN, number: z.string().max(40).nullish(), issuedOn: date, dueOn: date, amount: money.refine((x) => x > 0), description: z.string().max(500).nullish() }) },
    async ({ ctx, db, body: b }) => {
      const inv = await issueInvoice(db, ctx.userId, ctx.currency, b);
      await act(db, ctx, 'invoice.issued', 'invoice', inv.id, { number: inv.number, amount: b.amount }, 'invoicing:write');
      await enqueueRiskScan(db, 'invoice');
      return inv;
    });
  route(app, 'POST', '/api/invoices/:id/payments', { perm: 'invoicing:write', body: z.object({ amount: money.refine((x) => x > 0), paidOn: date, method: z.enum(PAYMENT_METHODS) }) }, async ({ ctx, db, body: b, params }) => {
    const id = idParam(params);
    const r = await recordInvoicePayment(db, ctx.userId, id, b.amount, b.paidOn, b.method);
    await act(db, ctx, 'invoice.payment', 'invoice', id, b, 'invoicing:write');
    await enqueueRiskScan(db, 'payment');
    return r;
  });
  route(app, 'POST', '/api/invoices/:id/cancel', { perm: 'invoicing:write', body: z.object({ reason: z.string().min(3).max(300) }) }, async ({ ctx, db, body: b, params }) => {
    const id = idParam(params);
    const inv = await one(db, `UPDATE invoices SET status = 'cancelled', description = concat_ws(' · ', description, 'Cancelled: ' || $2::text) WHERE id = $1 AND status = 'issued' AND paid_amount = 0 RETURNING *`, [id, b.reason]);
    if (!inv) throw badRequest('Only unpaid issued invoices can be cancelled');
    if (inv.transaction_id) await db.query(`UPDATE transactions SET deleted_at = now() WHERE id = $1`, [inv.transaction_id]);
    await act(db, ctx, 'invoice.cancelled', 'invoice', id, b, 'invoicing:write');
    return inv;
  });
  route(app, 'GET', '/api/finance/company', { perm: 'invoicing:read' }, async ({ ctx, db }) => {
    const [rec, forecast, monthly, expenses, obligations, projects, services] = await Promise.all([
      receivables(db), hasPerm(ctx, 'expenses:read') ? cashForecast(db, 60) : null,
      many(db, `SELECT to_char(m, 'YYYY-MM') AS month,
          coalesce((SELECT sum(amount) FROM invoices WHERE status <> 'cancelled' AND date_trunc('month', issued_on) = m),0)::float AS invoiced,
          coalesce((SELECT sum(amount) FROM invoice_payments WHERE date_trunc('month', paid_on) = m),0)::float AS collected,
          coalesce((SELECT sum(amount) FROM expenses WHERE deleted_at IS NULL AND date_trunc('month', occurred_at) = m),0)::float AS expenses
        FROM generate_series(date_trunc('month', current_date) - interval '5 months', date_trunc('month', current_date), interval '1 month') m ORDER BY 1`),
      hasPerm(ctx, 'expenses:read') ? many(db, `SELECT category, sum(amount)::float AS total FROM expenses WHERE deleted_at IS NULL AND occurred_at >= current_date - 180 GROUP BY 1 ORDER BY 2 DESC`) : [],
      hasPerm(ctx, 'expenses:read') ? upcomingObligations(db, 60) : null,
      hasPerm(ctx, 'projects:read') ? projectHealth(db) : [],
      serviceRevenue(db),
    ]);
    return { receivables: rec, forecast, monthly, expenses, obligations, projectMargins: projects.map((p: any) => ({ id: p.id, name: p.name, contract_value: p.contract_value, planned: p.plannedMarginPct, forecast: p.forecastMarginPct, erosion: p.marginErosionPts })), services,
      definitions: { invoiced: 'Invoices issued (revenue billed).', collected: 'Client payments received.', expected: 'Open invoices with the date each client usually pays.', estimate: 'Forecasts are estimates based on recorded history.' } };
  });

  // ---------------- people: processes, skills, departments ----------------
  route(app, 'GET', '/api/hr/overview', { perm: 'team:read' }, async ({ db }) => {
    const [processes, departments, people] = await Promise.all([
      keyPersonDependencies(db), departmentPerformance(db),
      many(db, `SELECT e.id, e.full_name, e.job_title, e.skills, d.name AS department, e.status,
          (SELECT count(*)::int FROM tasks t WHERE t.assignee_employee_id = e.id AND t.status NOT IN ('completed','cancelled','missed')) AS open_tasks,
          (SELECT count(*)::int FROM business_processes bp WHERE bp.owner_employee_id = e.id AND bp.criticality >= 4) AS critical_processes
        FROM employees e LEFT JOIN departments d ON d.id = e.department_id WHERE e.deleted_at IS NULL ORDER BY d.name NULLS LAST, e.full_name`),
    ]);
    const skills = new Map<string, number>();
    for (const p of people) for (const s of p.skills ?? []) skills.set(s, (skills.get(s) ?? 0) + 1);
    return { processes, departments, people, singlePersonSkills: [...skills].filter(([, n]) => n === 1).map(([s]) => s),
      note: 'Task counts describe workload, not productivity. Payroll is out of scope.' };
  });
  route(app, 'POST', '/api/hr/processes', { perm: 'team:write', body: z.object({ name: z.string().min(1).max(200), departmentId: uuidN, criticality: z.coerce.number().int().min(1).max(5), ownerEmployeeId: uuidN, backupEmployeeIds: z.array(z.string().uuid()).max(10).default([]), supplierId: uuidN, notes: z.string().max(1000).nullish() }) },
    async ({ ctx, db, body: b }) => {
      const p = await one(db, `INSERT INTO business_processes (tenant_id, name, department_id, criticality, owner_employee_id, backup_employee_ids, supplier_id, notes) VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7) RETURNING *`,
        [b.name, b.departmentId ?? null, b.criticality, b.ownerEmployeeId ?? null, b.backupEmployeeIds, b.supplierId ?? null, b.notes ?? null]);
      await act(db, ctx, 'process.created', 'business_process', p.id, b, 'team:write');
      await enqueueRiskScan(db, 'process');
      return p;
    });
  route(app, 'PATCH', '/api/hr/processes/:id', { perm: 'team:write', body: z.object({ backupEmployeeIds: z.array(z.string().uuid()).max(10).optional(), ownerEmployeeId: uuidN, criticality: z.coerce.number().int().min(1).max(5).optional() }) }, async ({ ctx, db, body: b, params }) => {
    const id = idParam(params);
    const p = await one(db, `UPDATE business_processes SET backup_employee_ids = coalesce($2, backup_employee_ids), owner_employee_id = coalesce($3, owner_employee_id), criticality = coalesce($4, criticality) WHERE id = $1 RETURNING *`, [id, b.backupEmployeeIds ?? null, b.ownerEmployeeId ?? null, b.criticality ?? null]);
    if (!p) throw notFound('Process');
    await act(db, ctx, 'process.updated', 'business_process', id, b, 'team:write');
    await enqueueRiskScan(db, 'process');
    return p;
  });
  route(app, 'PUT', '/api/hr/employees/:id/skills', { perm: 'team:write', body: z.object({ skills: z.array(z.string().trim().min(1).max(60)).max(30) }) }, async ({ ctx, db, body: b, params }) => {
    const id = idParam(params);
    const e = await one(db, `UPDATE employees SET skills = $2 WHERE id = $1 AND deleted_at IS NULL RETURNING id, skills`, [id, b.skills]);
    if (!e) throw notFound('Employee');
    await act(db, ctx, 'employee.skills', 'employee', id, b, 'team:write');
    return e;
  });

  // ---------------- strategic objectives ----------------
  route(app, 'GET', '/api/objectives', { perm: 'strategies:read' }, async ({ db }) => objectivesProgress(db));
  route(app, 'POST', '/api/objectives', { perm: 'strategies:write', body: z.object({ title: z.string().min(2).max(200), metric: z.enum(['revenue', 'collected_cash', 'gross_margin_pct', 'new_customers', 'project_on_time_pct', 'orders', 'delivered_orders', 'repeat_rate', 'custom']),
    targetValue: z.coerce.number(), baselineValue: z.coerce.number().nullish(), periodStart: date, periodEnd: date, departmentId: uuidN, ownerEmployeeId: uuidN }) }, async ({ ctx, db, body: b }) => {
    const o = await one(db, `INSERT INTO objectives (tenant_id, title, metric, target_value, baseline_value, period_start, period_end, department_id, owner_employee_id) VALUES (app_tenant(), $1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [b.title, b.metric, b.targetValue, b.baselineValue ?? null, b.periodStart, b.periodEnd, b.departmentId ?? null, b.ownerEmployeeId ?? null]);
    await act(db, ctx, 'objective.created', 'objective', o.id, b, 'strategies:write');
    return o;
  });
  route(app, 'PATCH', '/api/objectives/:id', { perm: 'strategies:write', body: z.object({ currentValue: z.coerce.number().nullish(), status: z.enum(['active', 'achieved', 'missed', 'cancelled']).optional(), targetValue: z.coerce.number().optional() }) }, async ({ ctx, db, body: b, params }) => {
    const id = idParam(params);
    const o = await one(db, `UPDATE objectives SET current_value = CASE WHEN $2::boolean THEN $3 ELSE current_value END, status = coalesce($4, status), target_value = coalesce($5, target_value) WHERE id = $1 RETURNING *`, [id, 'currentValue' in b, b.currentValue ?? null, b.status ?? null, b.targetValue ?? null]);
    if (!o) throw notFound('Objective');
    await act(db, ctx, 'objective.updated', 'objective', id, b, 'strategies:write');
    return o;
  });

  // ---------------- deadlines from contracts & documents ----------------
  route(app, 'GET', '/api/deadlines', { perm: 'data:read' }, async ({ db }) =>
    many(db, `SELECT dd.*, (dd.due_on - current_date) AS days_left, d.title AS document, ct.title AS contract FROM document_deadlines dd LEFT JOIN documents d ON d.id = dd.document_id LEFT JOIN contracts ct ON ct.id = dd.contract_id WHERE dd.status <> 'dismissed' ORDER BY dd.due_on`));
  route(app, 'POST', '/api/deadlines', { perm: 'data:write', body: z.object({ label: z.string().min(2).max(200), kind: z.enum(['contract_end', 'renewal', 'notice_period', 'licence_expiry', 'insurance', 'tax', 'other']), dueOn: date, documentId: uuidN, contractId: uuidN }) }, async ({ ctx, db, body: b }) => {
    const d = await one(db, `INSERT INTO document_deadlines (tenant_id, document_id, contract_id, kind, label, due_on, source, status) VALUES (app_tenant(), $1,$2,$3,$4,$5,'manual','confirmed') RETURNING *`, [b.documentId ?? null, b.contractId ?? null, b.kind, b.label, b.dueOn]);
    await act(db, ctx, 'deadline.created', 'document_deadline', d.id, b, 'data:write');
    await enqueueRiskScan(db, 'deadline');
    return d;
  });
  route(app, 'POST', '/api/deadlines/:id/review', { perm: 'data:write', body: z.object({ status: z.enum(['confirmed', 'dismissed', 'done']), dueOn: date.nullish() }) }, async ({ ctx, db, body: b, params }) => {
    const id = idParam(params);
    const d = await one(db, `UPDATE document_deadlines SET status = $2, due_on = coalesce($3, due_on) WHERE id = $1 RETURNING *`, [id, b.status, b.dueOn ?? null]);
    if (!d) throw notFound('Deadline');
    await act(db, ctx, `deadline.${b.status}`, 'document_deadline', id, b, 'data:write');
    await enqueueRiskScan(db, 'deadline');
    return d;
  });

  // ---------------- company-wide overview (CEO view) ----------------
  route(app, 'GET', '/api/company/overview', { perm: 'overview:read' }, async ({ ctx, db }) => {
    const can = (p: string) => hasPerm(ctx, p);
    const [money, cash, rec, projects, crm, depts, objectives, risks, decisions, opps] = await Promise.all([
      can('invoicing:read') ? one(db, `SELECT coalesce(sum(amount) FILTER (WHERE issued_on >= current_date - 90),0)::float AS invoiced_90,
          coalesce(sum(amount) FILTER (WHERE issued_on < current_date - 90 AND issued_on >= current_date - 180),0)::float AS invoiced_prev_90,
          (SELECT coalesce(sum(amount),0)::float FROM invoice_payments WHERE paid_on >= current_date - 90) AS collected_90,
          (SELECT coalesce(sum(amount),0)::float FROM expenses WHERE deleted_at IS NULL AND occurred_at >= current_date - 90) AS expenses_90
        FROM invoices WHERE status <> 'cancelled'`) : null,
      can('expenses:read') ? cashForecast(db, 60).then((f) => ({ position: f.start, lowest: f.lowest, weeks: f.weeks })) : null,
      can('invoicing:read') ? receivables(db).then((r) => ({ total: r.total, overdueTotal: r.overdueTotal, overdueCount: r.overdueCount, paymentTrend: r.paymentTrend })) : null,
      can('projects:read') ? projectHealth(db) : null,
      can('crm:read') ? Promise.all([pipeline(db), contractRenewals(db, 90), customerConcentration(db)]).then(([stages, renewals, conc]) => ({ stages, renewals, top2SharePct: conc.top2SharePct, activeContracts: null })) : null,
      can('team:read') ? departmentPerformance(db) : null,
      can('strategies:read') ? objectivesProgress(db) : null,
      can('risk:read') ? many(db, `SELECT id, title, severity, category, recommended_action, trend FROM risks WHERE status NOT IN ('resolved','dismissed') ORDER BY score DESC NULLS LAST LIMIT 6`) : null,
      one(db, `SELECT count(*)::int n FROM approvals WHERE status = 'pending'`),
      can('opportunities:read') ? many(db, `SELECT id, title, impact_low::float, impact_high::float, impact_currency, confidence::float, status FROM opportunities WHERE status IN ('new','under_review','accepted') ORDER BY score DESC LIMIT 4`) : null,
    ]);
    const active = projects?.filter((p: any) => p.status === 'active') ?? [];
    return { currency: ctx.currency, money, cash, receivables: rec,
      projects: projects && { active: active.length, late: active.filter((p: any) => p.schedule === 'late').length, blocked: active.filter((p: any) => p.blocker).length,
        eroding: active.filter((p: any) => (p.marginErosionPts ?? 0) >= 5).length, list: active.slice(0, 8) },
      crm, departments: depts, objectives, risks, pendingDecisions: decisions?.n ?? 0, opportunities: opps,
      access: Object.fromEntries(['invoicing:read', 'expenses:read', 'projects:read', 'crm:read', 'team:read', 'strategies:read', 'risk:read'].map((p) => [p, can(p)])) };
  });

  route(app, 'GET', '/api/company/cash-forecast', { perm: ['invoicing:read', 'expenses:read'], query: z.object({ days: z.coerce.number().int().min(14).max(180).default(60) }) }, async ({ db, query }) => cashForecast(db, query.days));
  route(app, 'GET', '/api/company/cash-position', { perm: 'expenses:read' }, async ({ db }) => cashPosition(db));
}

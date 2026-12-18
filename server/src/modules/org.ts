import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { many, one, tx } from '../db/pool.js';
import { hashPassword, randomToken, sha256 } from '../lib/crypto.js';
import { AppError, badRequest, forbidden, notFound } from '../lib/errors.js';
import { config } from '../config.js';
import { sendMail } from '../lib/mailer.js';
import { audit } from '../core/audit.js';
import { checkLimit, hasPerm } from '../core/context.js';
import { idParam, parse, route } from '../core/http.js';
import { ALL_PERMISSIONS } from '../core/registry.js';

const branchSchema = z.object({ name: z.string().trim().min(1).max(120), code: z.string().max(20).optional(), address: z.string().max(300).optional(), timezone: z.string().max(64).optional(), active: z.boolean().optional() });
const deptSchema = z.object({ name: z.string().trim().min(1).max(120), branchId: z.string().uuid().nullable().optional(), managerEmployeeId: z.string().uuid().nullable().optional() });
const employeeSchema = z.object({
  fullName: z.string().trim().min(1).max(160), email: z.string().email().max(200).nullable().optional(), phone: z.string().max(40).nullable().optional(),
  departmentId: z.string().uuid().nullable().optional(), branchId: z.string().uuid().nullable().optional(), jobTitle: z.string().max(120).nullable().optional(),
  managerId: z.string().uuid().nullable().optional(), responsibilities: z.string().max(4000).nullable().optional(),
  status: z.enum(['active', 'on_leave', 'inactive']).optional(),
});
const profileSchema = z.object({
  identity: z.object({ legalName: z.string().max(200).optional(), tradingName: z.string().max(200).optional(), website: z.string().max(300).optional(), country: z.string().max(80).optional(), city: z.string().max(80).optional(), openingHours: z.string().max(200).optional(), staffCount: z.coerce.number().int().min(0).max(100000).optional(), founded: z.string().max(10).optional(), description: z.string().max(4000).optional() }).optional(),
  industry: z.string().max(120).optional(),
  businessModels: z.array(z.string().max(60)).max(10).optional(),
  productsServices: z.string().max(4000).optional(),
  targetCustomers: z.string().max(4000).optional(),
  salesChannels: z.array(z.string().max(60)).max(20).optional(),
  objectives: z.array(z.object({ title: z.string().max(200), metric: z.string().max(60).optional(), target: z.string().max(60).optional(), due: z.string().max(20).optional() })).max(20).optional(),
  existingTools: z.array(z.string().max(80)).max(40).optional(),
});

const empCols: Record<string, string> = { fullName: 'full_name', email: 'email', phone: 'phone', departmentId: 'department_id', branchId: 'branch_id', jobTitle: 'job_title', managerId: 'manager_id', responsibilities: 'responsibilities', status: 'status' };

export function orgRoutes(app: FastifyInstance) {
  // ---------- business profile (versioned) ----------
  route(app, 'GET', '/api/profile', { perm: 'profile:read' }, async ({ db }) => {
    const p = await one(db, `SELECT data, version, updated_at FROM business_profiles`);
    const versions = await many(db, `SELECT version, changed_by, created_at FROM business_profile_versions ORDER BY version DESC LIMIT 50`);
    const t = await one(db, `SELECT name, edition_id, edition_version, business_models, currency, timezone, locale FROM tenants`);
    return { ...p, company: t, versions };
  });
  route(app, 'PUT', '/api/profile', { perm: 'profile:write', body: profileSchema }, async ({ ctx, db, body }) => {
    const cur = await one(db, `SELECT data, version FROM business_profiles FOR UPDATE`);
    const data = { ...cur.data, ...body };
    const v = cur.version + 1;
    await db.query(`UPDATE business_profiles SET data = $1, version = $2, updated_by = $3, updated_at = now()`, [JSON.stringify(data), v, ctx.userId]);
    await db.query(`INSERT INTO business_profile_versions (tenant_id, version, data, changed_by) VALUES ($1,$2,$3,$4)`, [ctx.tenantId, v, JSON.stringify(data), ctx.userId]);
    if (body.businessModels) await db.query(`UPDATE tenants SET business_models = $1`, [body.businessModels]);
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'profile.updated', targetType: 'business_profile', targetId: String(v), before: cur.data, after: data, permission: 'profile:write', requestId: ctx.requestId });
    return { version: v, data };
  });
  route(app, 'GET', '/api/profile/versions/:v', { perm: 'profile:read' }, async ({ db, params }) => {
    const r = await one(db, `SELECT * FROM business_profile_versions WHERE version = $1`, [Number(params.v)]);
    if (!r) throw notFound('Profile version');
    return r;
  });

  // ---------- branches ----------
  route(app, 'GET', '/api/branches', { perm: null }, async ({ db }) => many(db, `SELECT * FROM branches ORDER BY name`));
  route(app, 'POST', '/api/branches', { perm: 'admin:manage', body: branchSchema }, async ({ ctx, db, body, reply }) => {
    await checkLimit(db, ctx, 'branches');
    const b = await one(db, `INSERT INTO branches (tenant_id, name, code, address, timezone) VALUES ($1,$2,$3,$4,$5) RETURNING *`, [ctx.tenantId, body.name, body.code ?? null, body.address ?? null, body.timezone ?? null]);
    // Link previously imported records whose source named this branch (kept in original.branch).
    const linked = { transactions: 0, expenses: 0 };
    for (const t of ['transactions', 'expenses'] as const) {
      linked[t] = (await db.query(`UPDATE ${t} SET branch_id = $1 WHERE branch_id IS NULL AND lower(original->>'branch') IN (lower($2), lower(coalesce($3, $2)))`, [b.id, b.name, b.code])).rowCount ?? 0;
    }
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'branch.created', targetType: 'branch', targetId: b.id, after: { ...b, linked }, requestId: ctx.requestId });
    reply.code(201); return { ...b, linked };
  });
  route(app, 'PATCH', '/api/branches/:id', { perm: 'admin:manage', body: branchSchema.partial() }, async ({ ctx, db, body, params }) => {
    const id = idParam(params);
    const before = await one(db, `SELECT * FROM branches WHERE id = $1`, [id]);
    if (!before) throw notFound('Branch');
    if (body.active === true && !before.active) await checkLimit(db, ctx, 'branches');
    const b = await one(db, `UPDATE branches SET name = coalesce($2,name), code = coalesce($3,code), address = coalesce($4,address), timezone = coalesce($5,timezone), active = coalesce($6,active) WHERE id = $1 RETURNING *`,
      [id, body.name, body.code, body.address, body.timezone, body.active]);
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'branch.updated', targetType: 'branch', targetId: id, before, after: b, requestId: ctx.requestId });
    return b;
  });

  // ---------- departments ----------
  route(app, 'GET', '/api/departments', { perm: null }, async ({ db }) => many(db,
    `SELECT d.*, e.full_name AS manager_name, b.name AS branch_name, (SELECT count(*)::int FROM employees x WHERE x.department_id = d.id AND x.deleted_at IS NULL) AS employee_count
       FROM departments d LEFT JOIN employees e ON e.id = d.manager_employee_id LEFT JOIN branches b ON b.id = d.branch_id ORDER BY d.name`));
  route(app, 'POST', '/api/departments', { perm: 'admin:manage', body: deptSchema }, async ({ ctx, db, body, reply }) => {
    const d = await one(db, `INSERT INTO departments (tenant_id, name, branch_id, manager_employee_id) VALUES ($1,$2,$3,$4) RETURNING *`, [ctx.tenantId, body.name, body.branchId ?? null, body.managerEmployeeId ?? null]);
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'department.created', targetType: 'department', targetId: d.id, after: d, requestId: ctx.requestId });
    reply.code(201); return d;
  });
  route(app, 'PATCH', '/api/departments/:id', { perm: 'admin:manage', body: deptSchema.partial() }, async ({ ctx, db, body, params }) => {
    const id = idParam(params);
    const before = await one(db, `SELECT * FROM departments WHERE id = $1`, [id]);
    if (!before) throw notFound('Department');
    const d = await one(db, `UPDATE departments SET name = coalesce($2,name), branch_id = CASE WHEN $5 THEN $3 ELSE branch_id END, manager_employee_id = CASE WHEN $6 THEN $4 ELSE manager_employee_id END WHERE id = $1 RETURNING *`,
      [id, body.name, body.branchId ?? null, body.managerEmployeeId ?? null, 'branchId' in body, 'managerEmployeeId' in body]);
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'department.updated', targetType: 'department', targetId: id, before, after: d, requestId: ctx.requestId });
    return d;
  });

  // ---------- employees ----------
  route(app, 'GET', '/api/employees', { perm: 'team:read' }, async ({ ctx, db }) => {
    const sensitive = ctx.permissions.includes('*') || ctx.permissions.includes('team:read_sensitive');
    return many(db,
      `SELECT e.id, e.full_name, e.job_title, e.status, e.department_id, e.branch_id, e.manager_id, e.user_id,
              ${sensitive ? 'e.email, e.phone,' : 'NULL AS email, NULL AS phone,'}
              d.name AS department, m.full_name AS manager_name,
              count(t.*) FILTER (WHERE t.status NOT IN ('completed','cancelled','missed'))::int AS open_tasks,
              count(t.*) FILTER (WHERE t.status = 'completed')::int AS completed_tasks,
              count(t.*) FILTER (WHERE t.status = 'overdue')::int AS overdue_tasks,
              count(t.*) FILTER (WHERE t.missed_at IS NOT NULL)::int AS missed_tasks,
              (SELECT level FROM accountability_warnings w WHERE w.employee_id = e.id AND w.status <> 'resolved' ORDER BY (level = 'red') DESC LIMIT 1) AS warning_level
         FROM employees e LEFT JOIN departments d ON d.id = e.department_id LEFT JOIN employees m ON m.id = e.manager_id
         LEFT JOIN tasks t ON t.assignee_employee_id = e.id
        WHERE e.deleted_at IS NULL GROUP BY e.id, d.name, m.full_name ORDER BY e.full_name`);
  });
  route(app, 'GET', '/api/employees/:id', { perm: null }, async ({ ctx, db, params }) => {
    const id = idParam(params);
    // Employees can view their own record and task history; others need team:read.
    if (id !== ctx.employeeId && !hasPerm(ctx, 'team:read')) throw forbidden();
    const e = await one(db, `SELECT e.*, d.name AS department, m.full_name AS manager_name FROM employees e LEFT JOIN departments d ON d.id = e.department_id LEFT JOIN employees m ON m.id = e.manager_id WHERE e.id = $1 AND e.deleted_at IS NULL`, [id]);
    if (!e) throw notFound('Employee');
    if (id !== ctx.employeeId && !hasPerm(ctx, 'team:read_sensitive')) { e.email = null; e.phone = null; }
    const tasks = await many(db, `SELECT id, title, status, priority, due_at, completed_at, missed_at FROM tasks WHERE assignee_employee_id = $1 ORDER BY coalesce(due_at, created_at) DESC LIMIT 100`, [id]);
    const activity = await many(db, `SELECT te.type, te.from_status, te.to_status, te.created_at, t.title FROM task_events te JOIN tasks t ON t.id = te.task_id WHERE te.assignee_employee_id = $1 ORDER BY te.id DESC LIMIT 100`, [id]);
    const warnings = await many(db, `SELECT id, level, missed_count, status, period_start, period_end, created_at FROM accountability_warnings WHERE employee_id = $1 ORDER BY created_at DESC`, [id]);
    const approvals = await many(db, `SELECT a.id, a.summary, a.decided_at, a.status FROM approvals a WHERE a.decided_by = $1 ORDER BY a.decided_at DESC LIMIT 50`, [e.user_id]);
    return { ...e, tasks, activity, warnings, approvedActions: approvals };
  });
  route(app, 'POST', '/api/employees', { perm: 'team:write', body: employeeSchema }, async ({ ctx, db, body, reply }) => {
    const e = await one(db,
      `INSERT INTO employees (tenant_id, full_name, email, phone, department_id, branch_id, job_title, manager_id, responsibilities, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,coalesce($10,'active')) RETURNING *`,
      [ctx.tenantId, body.fullName, body.email ?? null, body.phone ?? null, body.departmentId ?? null, body.branchId ?? null, body.jobTitle ?? null, body.managerId ?? null, body.responsibilities ?? null, body.status ?? null]);
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'employee.created', targetType: 'employee', targetId: e.id, after: { fullName: e.full_name, jobTitle: e.job_title }, requestId: ctx.requestId });
    reply.code(201); return e;
  });
  route(app, 'PATCH', '/api/employees/:id', { perm: 'team:write', body: employeeSchema.partial() }, async ({ ctx, db, body, params }) => {
    const id = idParam(params);
    const before = await one(db, `SELECT * FROM employees WHERE id = $1 AND deleted_at IS NULL`, [id]);
    if (!before) throw notFound('Employee');
    if (body.managerId === id) throw badRequest('An employee cannot manage themselves');
    const sets: string[] = []; const vals: unknown[] = [id];
    for (const [k, col] of Object.entries(empCols)) if (k in body) { vals.push((body as any)[k] ?? null); sets.push(`${col} = $${vals.length}`); }
    if (!sets.length) return before;
    const e = await one(db, `UPDATE employees SET ${sets.join(', ')} WHERE id = $1 RETURNING *`, vals);
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'employee.updated', targetType: 'employee', targetId: id, before, after: e, requestId: ctx.requestId });
    return e;
  });
  route(app, 'DELETE', '/api/employees/:id', { perm: 'team:write' }, async ({ ctx, db, params }) => {
    const id = idParam(params);
    const r = await db.query(`UPDATE employees SET deleted_at = now(), status = 'inactive' WHERE id = $1 AND deleted_at IS NULL`, [id]);
    if (!r.rowCount) throw notFound('Employee');
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'employee.archived', targetType: 'employee', targetId: id, requestId: ctx.requestId });
    return { archived: true };
  });

  // ---------- roles & members ----------
  route(app, 'GET', '/api/roles', { perm: 'admin:read' }, async ({ db }) => ({ roles: await many(db, `SELECT * FROM roles ORDER BY is_system DESC, name`), allPermissions: ALL_PERMISSIONS }));
  const roleSchema = z.object({ key: z.string().regex(/^[a-z][a-z0-9_]{1,30}$/), name: z.string().min(1).max(80), permissions: z.array(z.string()).max(300) });
  const assertGrantable = (ctx: any, perms: string[]) => {
    for (const p of perms) {
      if (p !== '*' && !ALL_PERMISSIONS.includes(p) && !/^[a-z]+:\*$/.test(p)) throw badRequest(`Unknown permission ${p}`);
      // A user cannot grant access beyond their own authority.
      if (!hasPerm(ctx, p === '*' ? '*:*' : p) && !ctx.permissions.includes('*')) throw forbidden(`You cannot grant ${p}`);
    }
  };
  route(app, 'POST', '/api/roles', { perm: 'admin:manage', body: roleSchema }, async ({ ctx, db, body, reply }) => {
    assertGrantable(ctx, body.permissions);
    const r = await one(db, `INSERT INTO roles (tenant_id, key, name, permissions) VALUES ($1,$2,$3,$4) RETURNING *`, [ctx.tenantId, body.key, body.name, body.permissions]);
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'role.created', targetType: 'role', targetId: r.id, after: r, requestId: ctx.requestId });
    reply.code(201); return r;
  });
  route(app, 'PATCH', '/api/roles/:id', { perm: 'admin:manage', body: roleSchema.pick({ name: true, permissions: true }).partial() }, async ({ ctx, db, body, params }) => {
    const id = idParam(params);
    const before = await one(db, `SELECT * FROM roles WHERE id = $1`, [id]);
    if (!before) throw notFound('Role');
    if (before.key === 'owner') throw forbidden('The owner role cannot be modified');
    if (body.permissions) assertGrantable(ctx, body.permissions);
    const r = await one(db, `UPDATE roles SET name = coalesce($2,name), permissions = coalesce($3,permissions) WHERE id = $1 RETURNING *`, [id, body.name, body.permissions]);
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'role.updated', targetType: 'role', targetId: id, before, after: r, permission: 'admin:manage', requestId: ctx.requestId });
    return r;
  });

  route(app, 'GET', '/api/members', { perm: 'admin:read' }, async ({ db }) => ({
    members: await many(db, `SELECT m.id, m.user_id, m.status, m.branch_ids, m.employee_id, u.email, u.full_name, r.key AS role_key, r.name AS role_name, r.id AS role_id
       FROM memberships m JOIN users u ON u.id = m.user_id JOIN roles r ON r.id = m.role_id WHERE m.tenant_id = app_tenant() ORDER BY u.full_name`),
    invitations: await many(db, `SELECT i.id, i.email, i.expires_at, i.accepted_at, r.name AS role_name FROM invitations i JOIN roles r ON r.id = i.role_id ORDER BY i.created_at DESC LIMIT 100`),
  }));
  route(app, 'POST', '/api/members/invite', { perm: 'admin:manage', body: z.object({ email: z.string().email(), roleId: z.string().uuid(), employeeId: z.string().uuid().optional() }) }, async ({ ctx, db, body, reply }) => {
    await checkLimit(db, ctx, 'users');
    const role = await one(db, `SELECT * FROM roles WHERE id = $1`, [body.roleId]);
    if (!role) throw notFound('Role');
    assertGrantable(ctx, role.permissions);
    const token = randomToken();
    const inv = await one(db, `INSERT INTO invitations (tenant_id, email, role_id, employee_id, token_hash, invited_by, expires_at) VALUES ($1,$2,$3,$4,$5,$6, now() + interval '7 days') RETURNING id, email, expires_at`,
      [ctx.tenantId, body.email, body.roleId, body.employeeId ?? null, sha256(token), ctx.userId]);
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'member.invited', targetType: 'invitation', targetId: inv.id, after: { email: body.email, role: role.key }, requestId: ctx.requestId });
    const inviteUrl = `${config.appOrigin}/invite?token=${token}`;
    const mail = await sendMail(body.email, 'You are invited to Growth Intelligence', `You have been invited to join a company workspace.\n\nAccept the invitation (valid 7 days):\n${inviteUrl}`);
    reply.code(201);
    // The inviter may also share the one-time link directly (shown once, to the inviter only).
    return { ...inv, inviteUrl, emailSent: mail.delivered };
  });
  route(app, 'PATCH', '/api/members/:id', { perm: 'admin:manage', body: z.object({ roleId: z.string().uuid().optional(), status: z.enum(['active', 'suspended']).optional(), branchIds: z.array(z.string().uuid()).nullable().optional(), employeeId: z.string().uuid().nullable().optional() }) }, async ({ ctx, db, body, params }) => {
    const id = idParam(params);
    const before = await one(db, `SELECT m.*, r.key AS role_key FROM memberships m JOIN roles r ON r.id = m.role_id WHERE m.id = $1 AND m.tenant_id = app_tenant()`, [id]);
    if (!before) throw notFound('Member');
    if (before.role_key === 'owner' && !ctx.permissions.includes('*')) throw forbidden('Only an owner can change an owner membership');
    if (before.user_id === ctx.userId && body.status === 'suspended') throw badRequest('You cannot suspend yourself');
    if (body.roleId) { const role = await one(db, `SELECT permissions FROM roles WHERE id = $1`, [body.roleId]); if (!role) throw notFound('Role'); assertGrantable(ctx, role.permissions); }
    const m = await one(db, `UPDATE memberships SET role_id = coalesce($2, role_id), status = coalesce($3, status),
        branch_ids = CASE WHEN $5 THEN $4::uuid[] ELSE branch_ids END, employee_id = CASE WHEN $7 THEN $6::uuid ELSE employee_id END WHERE id = $1 RETURNING *`,
      [id, body.roleId ?? null, body.status ?? null, body.branchIds ?? null, 'branchIds' in body, body.employeeId ?? null, 'employeeId' in body]);
    if (body.status === 'suspended') await db.query(`DELETE FROM sessions WHERE user_id = $1 AND active_tenant_id = $2`, [before.user_id, ctx.tenantId]);
    await audit(db, { tenantId: ctx.tenantId, actorType: 'user', actorUserId: ctx.userId, action: 'member.updated', targetType: 'membership', targetId: id, before, after: m, permission: 'admin:manage', requestId: ctx.requestId });
    return m;
  });

  // Invitation acceptance (unauthenticated): resolves tenant through a narrow SECURITY DEFINER lookup by token hash.
  app.post('/api/auth/accept-invite', async (req) => {
    const b = parse(z.object({ token: z.string().min(10), fullName: z.string().min(2).max(120), password: z.string().min(10).max(200) }), req.body);
    const th = sha256(b.token);
    const tenantId = (await tx({}, (db) => one(db, `SELECT invitation_tenant($1) AS t`, [th])))?.t;
    if (!tenantId) throw new AppError(400, 'invalid_token', 'Invitation is invalid or expired');
    return tx({ tenantId }, async (db) => {
      const inv = await one(db, `SELECT * FROM invitations WHERE token_hash = $1 FOR UPDATE`, [th]);
      let user = await one(db, `SELECT id FROM users WHERE email = $1`, [inv.email]);
      if (!user) user = await one(db, `INSERT INTO users (email, password_hash, full_name, email_verified_at) VALUES ($1,$2,$3, now()) RETURNING id`, [inv.email, await hashPassword(b.password), b.fullName]);
      let employeeId = inv.employee_id;
      if (!employeeId) employeeId = (await one(db, `INSERT INTO employees (tenant_id, user_id, full_name, email) VALUES ($1,$2,$3,$4) ON CONFLICT (tenant_id, user_id) DO UPDATE SET full_name = EXCLUDED.full_name RETURNING id`, [tenantId, user.id, b.fullName, inv.email])).id;
      else await db.query(`UPDATE employees SET user_id = $2 WHERE id = $1`, [employeeId, user.id]);
      await db.query(`INSERT INTO memberships (tenant_id, user_id, role_id, employee_id) VALUES ($1,$2,$3,$4) ON CONFLICT (tenant_id, user_id) DO UPDATE SET role_id = EXCLUDED.role_id, status = 'active'`, [tenantId, user.id, inv.role_id, employeeId]);
      await db.query(`UPDATE invitations SET accepted_at = now() WHERE id = $1`, [inv.id]);
      await audit(db, { tenantId, actorType: 'user', actorUserId: user.id, action: 'member.joined', targetType: 'invitation', targetId: inv.id });
      return { accepted: true, email: inv.email };
    });
  });
}

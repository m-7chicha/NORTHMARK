import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { many, one, tx } from '../db/pool.js';
import { hashPassword, randomToken, sha256, verifyPassword } from '../lib/crypto.js';
import { AppError, conflict } from '../lib/errors.js';
import { logger } from '../lib/logger.js';
import { sendMail } from '../lib/mailer.js';
import { config } from '../config.js';
import { parse, SESSION_COOKIE } from '../core/http.js';
import { createTenant, newTenantId } from '../core/onboarding.js';
import { EDITIONS } from '../core/registry.js';
import { audit } from '../core/audit.js';

const SESSION_DAYS = 14;
const companySchema = z.object({
  companyName: z.string().trim().min(2).max(120),
  editionId: z.enum(EDITIONS.map((e) => e.id) as [string, ...string[]]).default('sme'),
  currency: z.string().regex(/^[A-Z]{3}$/).default('USD'),
  timezone: z.string().min(2).max(64).default('UTC'),
  locale: z.enum(['en', 'fr', 'ar']).default('en'),
  businessModels: z.array(z.string().max(40)).max(10).default([]),
});
const registerSchema = companySchema.extend({
  email: z.string().email().max(200),
  password: z.string().min(10).max(200),
  fullName: z.string().trim().min(2).max(120),
});

export function authRoutes(app: FastifyInstance) {
  async function startSession(reply: any, userId: string, tenantId: string | null, ip: string, ua?: string) {
    const token = randomToken();
    const csrf = randomToken(18);
    await tx({}, (db) => db.query(
      `INSERT INTO sessions (id, user_id, active_tenant_id, csrf_token, ip, user_agent, expires_at) VALUES ($1,$2,$3,$4,$5,$6, now() + make_interval(days => $7))`,
      [sha256(token), userId, tenantId, csrf, ip, ua?.slice(0, 300) ?? null, SESSION_DAYS]));
    reply.setCookie(SESSION_COOKIE, token, {
      httpOnly: true, sameSite: 'lax', secure: config.env === 'production', path: '/', maxAge: SESSION_DAYS * 86400,
    });
    return csrf;
  }

  app.post('/api/auth/register', { config: { rateLimit: { max: 10, timeWindow: '1 hour' } } }, async (req, reply) => {
    const b = parse(registerSchema, req.body);
    const existing = await tx({}, (db) => one(db, `SELECT 1 FROM users WHERE email = $1`, [b.email]));
    if (existing) throw conflict('An account with this email already exists');
    const verifyToken = randomToken();
    const user = await tx({}, async (db) => one(db,
      `INSERT INTO users (email, password_hash, full_name, locale, verify_token_hash) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
      [b.email, await hashPassword(b.password), b.fullName, b.locale, sha256(verifyToken)]));
    const tenantId = newTenantId();
    await tx({ tenantId, userId: user.id }, (db) => createTenant(db, tenantId, {
      name: b.companyName, editionId: b.editionId, currency: b.currency, timezone: b.timezone, locale: b.locale,
      businessModels: b.businessModels, ownerUserId: user.id, ownerName: b.fullName, ownerEmail: b.email,
    }));
    const mail = await sendVerification(b.email, verifyToken);
    const csrf = await startSession(reply, user.id, tenantId, req.ip, req.headers['user-agent']);
    reply.code(201);
    return { userId: user.id, tenantId, csrfToken: csrf, emailVerificationPending: true, verificationEmailSent: mail.delivered };
  });

  async function sendVerification(email: string, token: string) {
    const link = `${config.appOrigin}/verify?token=${token}`;
    const r = await sendMail(email, 'Verify your email', `Confirm your email address for Growth Intelligence:\n\n${link}\n\nIf you did not create an account, ignore this message.`);
    // Development only, without SMTP: log the link so a local operator can complete verification.
    if (!r.delivered && config.env === 'development') logger.info('auth.verification_link_dev', { url: link });
    return r;
  }

  app.post('/api/auth/resend-verification', { config: { rateLimit: { max: 5, timeWindow: '1 hour' } } }, async (req) => {
    const s = req.session;
    if (!s) throw new AppError(401, 'unauthenticated', 'Sign in required');
    const token = randomToken();
    const u = await tx({}, (db) => one(db, `UPDATE users SET verify_token_hash = $2 WHERE id = $1 AND email_verified_at IS NULL RETURNING email`, [s.userId, sha256(token)]));
    if (!u) return { alreadyVerified: true };
    const r = await sendVerification(u.email, token);
    return { sent: r.delivered, reason: r.delivered ? undefined : r.error };
  });

  app.post('/api/auth/verify', async (req) => {
    const { token } = parse(z.object({ token: z.string().min(10) }), req.body);
    const r = await tx({}, (db) => db.query(
      `UPDATE users SET email_verified_at = now(), verify_token_hash = NULL WHERE verify_token_hash = $1 AND email_verified_at IS NULL`, [sha256(token)]));
    if (!r.rowCount) throw new AppError(400, 'invalid_token', 'Verification link is invalid or already used');
    return { verified: true };
  });

  app.post('/api/auth/login', { config: { rateLimit: { max: 20, timeWindow: '15 minutes' } } }, async (req, reply) => {
    const b = parse(z.object({ email: z.string().email(), password: z.string().min(1).max(200) }), req.body);
    const u = await tx({}, (db) => one(db, `SELECT id, password_hash, status FROM users WHERE email = $1`, [b.email]));
    // Constant-ish work on unknown email to limit user enumeration via timing.
    const ok = u ? await verifyPassword(b.password, u.password_hash) : (await hashPassword(b.password), false);
    if (!u || !ok || u.status !== 'active') throw new AppError(401, 'invalid_credentials', 'Email or password is incorrect');
    const tenants = await tx({ userId: u.id }, (db) => many(db, `SELECT tenant_id FROM memberships WHERE user_id = $1 AND status = 'active' ORDER BY created_at`, [u.id]));
    const csrf = await startSession(reply, u.id, tenants[0]?.tenant_id ?? null, req.ip, req.headers['user-agent']);
    if (tenants[0]) await tx({ tenantId: tenants[0].tenant_id, userId: u.id }, (db) => audit(db, { tenantId: tenants[0].tenant_id, actorType: 'user', actorUserId: u.id, action: 'auth.login', source: req.ip, requestId: req.id }));
    return { userId: u.id, tenantId: tenants[0]?.tenant_id ?? null, csrfToken: csrf };
  });

  app.post('/api/auth/logout', async (req, reply) => {
    if (req.session) await tx({}, (db) => db.query(`DELETE FROM sessions WHERE id = $1`, [req.session!.id]));
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  });

  app.get('/api/auth/me', async (req) => {
    const s = req.session;
    if (!s) throw new AppError(401, 'unauthenticated', 'Sign in required');
    return tx({ userId: s.userId, tenantId: s.activeTenantId }, async (db) => {
      const user = await one(db, `SELECT id, email, full_name, locale, email_verified_at, preferences FROM users WHERE id = $1`, [s.userId]);
      const tenants = await many(db,
        `SELECT t.id, t.name, t.edition_id, r.key AS role FROM memberships m JOIN tenants t ON t.id = m.tenant_id LEFT JOIN roles r ON r.id = m.role_id
          WHERE m.user_id = $1 AND m.status = 'active' ORDER BY t.name`, [s.userId]).catch(() => []);
      return { user, tenants, activeTenantId: s.activeTenantId, csrfToken: s.csrf };
    });
  });

  app.post('/api/auth/switch-tenant', async (req) => {
    const s = req.session;
    if (!s) throw new AppError(401, 'unauthenticated', 'Sign in required');
    const { tenantId } = parse(z.object({ tenantId: z.string().uuid() }), req.body);
    // Server-side membership verification; client-supplied tenant ids are never trusted blindly.
    const m = await tx({ userId: s.userId }, (db) => one(db, `SELECT 1 FROM memberships WHERE user_id = $1 AND tenant_id = $2 AND status = 'active'`, [s.userId, tenantId]));
    if (!m) throw new AppError(403, 'forbidden', 'You are not a member of this company');
    await tx({}, (db) => db.query(`UPDATE sessions SET active_tenant_id = $2 WHERE id = $1`, [s.id, tenantId]));
    return { activeTenantId: tenantId };
  });

  app.post('/api/companies', async (req, reply) => {
    const s = req.session;
    if (!s) throw new AppError(401, 'unauthenticated', 'Sign in required');
    const b = parse(companySchema, req.body);
    const u = await tx({}, (db) => one(db, `SELECT full_name, email FROM users WHERE id = $1`, [s.userId]));
    const tenantId = newTenantId();
    await tx({ tenantId, userId: s.userId }, (db) => createTenant(db, tenantId, {
      name: b.companyName, editionId: b.editionId, currency: b.currency, timezone: b.timezone, locale: b.locale,
      businessModels: b.businessModels, ownerUserId: s.userId, ownerName: u.full_name, ownerEmail: u.email,
    }));
    await tx({}, (db) => db.query(`UPDATE sessions SET active_tenant_id = $2 WHERE id = $1`, [s.id, tenantId]));
    reply.code(201);
    return { tenantId };
  });

  app.get('/api/editions', async () => EDITIONS.filter((e) => e.selectable).map((e) => ({ id: e.id, version: e.version, name: e.name, profile: e.profile, description: e.description, industry: e.industry, businessModels: e.businessModels })));
}

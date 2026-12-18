import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import { randomUUID } from 'node:crypto';
import { config } from './config.js';
import { pool } from './db/pool.js';
import { AppError } from './lib/errors.js';
import { logger } from './lib/logger.js';
import { resolveSession } from './core/http.js';
import { authRoutes } from './modules/auth.js';
import { registerModules } from './modules/index.js';

const UNSAFE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const CSRF_EXEMPT = new Set(['/api/auth/login', '/api/auth/register', '/api/auth/verify']);

export async function buildApp() {
  const app = Fastify({
    logger: false,
    genReqId: (req) => (req.headers['x-request-id'] as string)?.slice(0, 64) || randomUUID(),
    bodyLimit: 2 * 1024 * 1024,
    trustProxy: config.env === 'production',
  });
  await app.register(cookie);
  await app.register(multipart, { limits: { fileSize: config.maxUploadBytes, files: 20, fields: 10 } });
  await app.register(rateLimit, { max: 600, timeWindow: '1 minute', keyGenerator: (r) => r.cookies?.sgi_session?.slice(0, 16) || r.ip });

  app.addHook('onRequest', async (req, reply) => {
    reply.header('x-request-id', req.id);
    reply.header('x-content-type-options', 'nosniff');
    reply.header('referrer-policy', 'no-referrer');
    reply.header('x-frame-options', 'DENY');
    if (!req.url.startsWith('/api/')) return;
    req.session = (await resolveSession(req)) ?? undefined;
    // CSRF: double-submit token bound to the session for state-changing requests (webhooks/OAuth callbacks are signature-verified instead).
    if (UNSAFE.has(req.method) && req.session && !CSRF_EXEMPT.has(req.url.split('?')[0]) && !req.url.startsWith('/api/webhooks/')) {
      if (req.headers['x-csrf-token'] !== req.session.csrf) throw new AppError(403, 'csrf', 'Invalid or missing CSRF token');
    }
  });

  app.addHook('onResponse', async (req, reply) => {
    if (req.url.startsWith('/api/')) logger.info('http', { reqId: req.id, method: req.method, url: req.url.split('?')[0], status: reply.statusCode, ms: Math.round(reply.elapsedTime) });
  });

  app.setErrorHandler((err: any, req, reply) => {
    if (err instanceof AppError) return reply.code(err.status).send({ error: { code: err.code, message: err.message, details: err.details } });
    if (err.statusCode === 429) return reply.code(429).send({ error: { code: 'rate_limited', message: 'Too many requests' } });
    if (err.code === 'FST_REQ_FILE_TOO_LARGE') return reply.code(413).send({ error: { code: 'file_too_large', message: `File exceeds ${config.maxUploadBytes / 1048576} MB` } });
    if (err.code === '23505') return reply.code(409).send({ error: { code: 'conflict', message: 'A record with these values already exists' } });
    if (err.code === '23503') return reply.code(400).send({ error: { code: 'invalid_reference', message: 'Referenced record does not exist' } });
    if (err.code === '42501') return reply.code(403).send({ error: { code: 'forbidden', message: 'Access denied' } });
    if (err.validation || err.statusCode === 400) return reply.code(400).send({ error: { code: 'bad_request', message: err.message } });
    logger.error('http.unhandled', { reqId: req.id, url: req.url, error: err.message, stack: err.stack?.split('\n').slice(0, 5).join(' | ') });
    return reply.code(500).send({ error: { code: 'internal', message: 'Unexpected error', requestId: req.id } });
  });

  app.get('/api/health', async () => {
    await pool.query('SELECT 1');
    return { status: 'ok', time: new Date().toISOString() };
  });

  authRoutes(app);
  registerModules(app);
  return app;
}

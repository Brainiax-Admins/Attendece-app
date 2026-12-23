import Fastify from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import { authRoutes } from './auth.js';
import { attendanceRoutes } from './attendance.js';
import {
  createMockPortalStore,
  makePortalAuth,
  portalAdminRoutes,
  portalSyncRoutes,
  type PortalAuth,
  type PortalStore,
} from './portal.js';
export { createPgPortalStore } from './portalStore.js';
import { Fault, parseOrigins, requestIp, trustProxy, type Tokens } from './common.js';

declare module 'fastify' {
  interface FastifyRequest {
    clientIp: string;
  }
}
import type { State } from './cache.js';

export async function buildApp(o: {
  pool: pg.Pool;
  state: State;
  tokens: Tokens;
  trustedProxies?: string;
  production?: boolean;
  logging?: boolean;
  androidBuild?: number;
  apkUrl?: string;
  allowedOrigins?: string;
  portalToken?: string;
  portalPassword?: string;
  portalAuth?: PortalAuth;
  portalStore?: PortalStore;
}) {
  const trusted = trustProxy(o.trustedProxies ?? '');
  const origins = parseOrigins(o.allowedOrigins ?? '');
  const app = Fastify({
    trustProxy: trusted,
    bodyLimit: 96 * 1024,
    requestTimeout: 15000,
    connectionTimeout: 15000,
    logger: o.logging
      ? { redact: ['req.headers.authorization', 'req.headers.cookie', 'req.body', 'res.headers["set-cookie"]'] }
      : false,
  });
  app.setErrorHandler((err, req, reply) => {
    if (err instanceof Fault) return reply.code(err.status).send({ error: { code: err.code, message: err.message, ...err.extra } });
    if (err instanceof z.ZodError) return reply.code(400).send({ error: { code: 'INVALID_INPUT', message: 'Invalid request fields.' } });
    const e = err as { statusCode?: number; code?: string; name?: string };
    if (e.statusCode && e.statusCode >= 400 && e.statusCode <= 499)
      return reply.code(e.statusCode).send({ error: { code: 'INVALID_REQUEST', message: 'Invalid request.' } });
    if (e.code === '23505') return reply.code(409).send({ error: { code: 'CONFLICT', message: 'This record already exists.' } });
    req.log.error({ class: e.name, code: e.code }, 'Request failed');
    return reply.code(503).send({ error: { code: 'SERVICE_UNAVAILABLE', message: 'Service temporarily unavailable. Please try again.' } });
  });
  app.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Endpoint not found.' } }));
  app.decorateRequest('clientIp', '');
  app.addHook('onRequest', async (req, reply) => {
    reply
      .header('Cache-Control', 'no-store')
      .header('X-Content-Type-Options', 'nosniff')
      .header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'")
      .header('X-Frame-Options', 'DENY');
    if (o.production) reply.header('Strict-Transport-Security', 'max-age=31536000');
    if (req.url === '/healthz' || req.url === '/readyz') return;
    if (o.production) {
      const peer = req.raw.socket.remoteAddress,
        proto = req.headers['x-forwarded-proto'];
      const tls =
        ('encrypted' in req.raw.socket && req.raw.socket.encrypted === true) ||
        (!!peer && trusted(peer, 0) && proto === 'https');
      if (!tls) throw new Fault(403, 'HTTPS_REQUIRED', 'Use HTTPS.');
    }
    const origin = req.headers.origin;
    const originOk =
      !!origin &&
      (origins.has(origin) ||
        (!o.production && origins.size === 0 && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)));
    if (origin) {
      if (!originOk) throw new Fault(403, 'ORIGIN_DENIED', 'Cross-origin access is disabled.');
      reply
        .header('Access-Control-Allow-Origin', origin)
        .header('Vary', 'Origin')
        .header('Access-Control-Allow-Headers', 'Authorization, Content-Type, Idempotency-Key, X-Browser-Id')
        .header('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      if (!originOk) throw new Fault(403, 'ORIGIN_DENIED', 'Cross-origin access is disabled.');
      return reply.code(204).send();
    }
    let ip: string;
    try {
      ip = requestIp(req, trusted);
      req.clientIp = ip;
    } catch {
      throw new Fault(400, 'INVALID_IP', 'Invalid connection address.');
    }
    await o.state.limit('all:' + ip, 3600, 60);
  });
  app.get('/healthz', async () => ({ ok: true }));
  app.get('/readyz', async () => {
    await Promise.all([o.pool.query('SELECT 1 FROM attendance.employees LIMIT 0'), o.state.ping()]);
    return { ok: true };
  });
  await app.register(
    async (api) => {
      const access = await authRoutes(api, o.pool, o.state, o.tokens);
      attendanceRoutes(api, o.pool, o.state, access);
      if (o.portalToken) portalSyncRoutes(api, o.pool, o.state, o.portalToken);
      if (o.portalPassword && o.portalAuth) {
        portalAdminRoutes(api, {
          store: o.portalStore ?? createMockPortalStore(),
          password: o.portalPassword,
          auth: o.portalAuth,
          state: o.state,
          syncToken: o.portalToken,
          pool: o.pool,
        });
      }
      api.get('/app/version', async () => ({ androidBuild: o.androidBuild ?? 0, apkUrl: o.apkUrl ?? null }));
    },
    { prefix: '/api/v1' },
  );
  return app;
}

/** Portal-only Fastify app (no Postgres / Redis required). */
export async function buildPortalApp(o: {
  portalPassword: string;
  portalAuth: PortalAuth;
  portalStore?: PortalStore;
  allowedOrigins?: string;
  production?: boolean;
  logging?: boolean;
}) {
  const origins = parseOrigins(o.allowedOrigins ?? '');
  const store = o.portalStore ?? createMockPortalStore();
  const app = Fastify({
    bodyLimit: 96 * 1024,
    requestTimeout: 15000,
    connectionTimeout: 15000,
    logger: o.logging ?? false,
  });
  app.setErrorHandler((err, req, reply) => {
    if (err instanceof Fault) return reply.code(err.status).send({ error: { code: err.code, message: err.message, ...err.extra } });
    if (err instanceof z.ZodError) return reply.code(400).send({ error: { code: 'INVALID_INPUT', message: 'Invalid request fields.' } });
    req.log?.error?.({ err }, 'Request failed');
    return reply.code(503).send({ error: { code: 'SERVICE_UNAVAILABLE', message: 'Service temporarily unavailable.' } });
  });
  app.addHook('onRequest', async (req, reply) => {
    reply.header('Cache-Control', 'no-store').header('X-Content-Type-Options', 'nosniff');
    const origin = req.headers.origin;
    const originOk =
      !!origin &&
      (origins.has(origin) ||
        (!o.production && origins.size === 0 && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)));
    if (origin) {
      if (!originOk) throw new Fault(403, 'ORIGIN_DENIED', 'Cross-origin access is disabled.');
      reply
        .header('Access-Control-Allow-Origin', origin)
        .header('Vary', 'Origin')
        .header('Access-Control-Allow-Headers', 'Authorization, Content-Type')
        .header('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      if (!originOk) throw new Fault(403, 'ORIGIN_DENIED', 'Cross-origin access is disabled.');
      return reply.code(204).send();
    }
  });
  app.get('/healthz', async () => ({ ok: true, mode: 'portal-mock' }));
  await app.register(
    async (api) => {
      portalAdminRoutes(api, {
        store,
        password: o.portalPassword,
        auth: o.portalAuth,
      });
    },
    { prefix: '/api/v1' },
  );
  return app;
}

// re-export for callers that built portal auth externally
export { makePortalAuth, createMockPortalStore };

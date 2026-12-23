import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { timingSafeEqual, randomUUID } from 'node:crypto';
import { SignJWT, jwtVerify, importPKCS8, importSPKI } from 'jose';
import { z } from 'zod';
import { PORTAL_CHANNEL, type State } from './cache.js';
import { Fault } from './common.js';
import { createMockPortalStore, type PortalStore } from './portalStore.js';
export type { PortalStore } from './portalStore.js';

function syncTokenAuth(req: { headers: Record<string, unknown> }, secret: string) {
  const header = String(req.headers.authorization ?? '');
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!secret || !token) throw new Fault(401, 'PORTAL_UNAUTHORIZED', 'Portal credentials required.');
  const a = Buffer.from(token), b = Buffer.from(secret);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    throw new Fault(401, 'PORTAL_UNAUTHORIZED', 'Portal credentials required.');
  }
}

export type PortalAuth = {
  issue: () => Promise<string>;
  parse: (token: string) => Promise<void>;
};

export async function makePortalAuth(privatePem: string, publicPem: string): Promise<PortalAuth> {
  const priv = await importPKCS8(privatePem.replace(/\\n/g, '\n'), 'EdDSA');
  const pub = await importSPKI(publicPem.replace(/\\n/g, '\n'), 'EdDSA');
  const issuer = 'office-attendance';
  const audience = 'portal-admin';
  const issue = () =>
    new SignJWT({ role: 'portal' })
      .setProtectedHeader({ alg: 'EdDSA', typ: 'JWT' })
      .setIssuer(issuer)
      .setAudience(audience)
      .setSubject('portal-hr')
      .setJti(randomUUID())
      .setIssuedAt()
      .setExpirationTime('8h')
      .sign(priv);
  const parse = async (token: string) => {
    try {
      const { payload } = await jwtVerify(token, pub, {
        issuer,
        audience,
        algorithms: ['EdDSA'],
        typ: 'JWT',
        requiredClaims: ['sub', 'exp', 'iat', 'role'],
      });
      if (payload.role !== 'portal') throw Error();
    } catch {
      throw new Fault(401, 'PORTAL_UNAUTHORIZED', 'Portal session expired. Sign in again.');
    }
  };
  await parse(await issue());
  return { issue, parse };
}

function bearer(req: FastifyRequest) {
  const h = req.headers.authorization;
  if (!h?.startsWith('Bearer ')) throw new Fault(401, 'PORTAL_UNAUTHORIZED', 'Portal session required.');
  return h.slice(7);
}

function passwordOk(provided: string, expected: string) {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) {
    timingSafeEqual(b, b);
    return false;
  }
  return timingSafeEqual(a, b);
}

export type PortalOptions = {
  store: PortalStore;
  password: string;
  auth: PortalAuth;
  state?: State;
  /** Legacy machine sync token (optional). */
  syncToken?: string;
  pool?: pg.Pool;
};

/** HR portal APIs — mock store by default; Postgres later via PortalStore. */
export function portalAdminRoutes(api: FastifyInstance, o: PortalOptions) {
  api.post('/portal/login', async (req) => {
    const { password } = z.strictObject({ password: z.string().min(1).max(256) }).parse(req.body);
    if (!passwordOk(password, o.password)) {
      throw new Fault(401, 'PORTAL_UNAUTHORIZED', 'Invalid portal password.');
    }
    return {
      accessToken: await o.auth.issue(),
      role: 'portal',
      expiresInSeconds: 8 * 60 * 60,
    };
  });

  api.get('/portal/me', async (req) => {
    await o.auth.parse(bearer(req));
    return { role: 'portal', label: 'HR admin' };
  });

  api.get('/portal/dashboard', async (req) => {
    await o.auth.parse(bearer(req));
    const q = z
      .strictObject({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      })
      .parse(req.query);
    const date =
      q.date ??
      new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Karachi',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());
    return o.store.dashboard(date);
  });

  api.get('/portal/employees', async (req) => {
    await o.auth.parse(bearer(req));
    return { employees: await o.store.listEmployees() };
  });

  api.post('/portal/employees', async (req) => {
    await o.auth.parse(bearer(req));
    const body = z
      .strictObject({
        code: z.string().regex(/^[A-Za-z0-9._-]{1,64}$/),
        name: z.string().trim().min(1).max(160),
        email: z.email().max(254),
        department: z.string().trim().min(1).max(120),
        shift: z.string().trim().min(1).max(64).optional(),
      })
      .parse(req.body);
    try {
      return await o.store.createEmployee(body);
    } catch (e) {
      const err = e as { code?: string; message?: string };
      if (err.code === 'CONFLICT') throw new Fault(409, 'CONFLICT', err.message ?? 'Already exists.');
      throw e;
    }
  });

  /** Live feed for portal UI (portal JWT). */
  api.get('/portal/stream', async (req, reply) => {
    await o.auth.parse(bearer(req));
    reply.hijack();
    const raw = reply.raw;
    raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    raw.write(': ok\n\n');
    const heartbeat = setInterval(() => {
      try {
        raw.write(': ping\n\n');
      } catch {
        /* closed */
      }
    }, 15000);
    let stop = async () => {};
    if (o.state) {
      try {
        stop = await o.state.subscribe(PORTAL_CHANNEL, (message) => {
          try {
            raw.write(`event: attendance\ndata: ${message}\n\n`);
          } catch {
            /* closed */
          }
        });
      } catch {
        clearInterval(heartbeat);
        try {
          raw.end();
        } catch {
          /* ignore */
        }
        return;
      }
    }
    req.raw.on('close', () => {
      clearInterval(heartbeat);
      void stop();
    });
  });
}

/** Realtime + catch-up feeds for external sync clients (shared sync token). */
export function portalSyncRoutes(api: FastifyInstance, pool: pg.Pool, state: State, portalToken: string) {
  api.get('/portal/events', async (req, reply) => {
    syncTokenAuth(req, portalToken);
    reply.hijack();
    const raw = reply.raw;
    raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    raw.write(': ok\n\n');
    const heartbeat = setInterval(() => {
      try {
        raw.write(': ping\n\n');
      } catch {
        /* closed */
      }
    }, 15000);
    let stop = async () => {};
    try {
      stop = await state.subscribe(PORTAL_CHANNEL, (message) => {
        try {
          raw.write(`event: attendance\ndata: ${message}\n\n`);
        } catch {
          /* closed */
        }
      });
    } catch {
      clearInterval(heartbeat);
      try {
        raw.end();
      } catch {
        /* ignore */
      }
      return;
    }
    req.raw.on('close', () => {
      clearInterval(heartbeat);
      void stop();
    });
  });

  api.get('/portal/attendance/since', async (req) => {
    syncTokenAuth(req, portalToken);
    const q = z
      .strictObject({
        after: z.string().datetime().optional(),
        limit: z.coerce.number().int().min(1).max(100).default(50),
      })
      .parse(req.query);
    const after = q.after ? new Date(q.after) : new Date(Date.now() - 24 * 60 * 60 * 1000);
    const { rows } = await pool.query(
      `SELECT pe.id, pe.employee_id AS "employeeId", e.employee_code AS "employeeCode", e.full_name AS name,
              pe.event_type AS type, pe.attendance_date AS "attendanceDate", pe.occurred_at AS "occurredAt",
              pe.source_ip::text AS "sourceIp"
       FROM attendance.punch_events pe
       JOIN attendance.employees e ON e.id=pe.employee_id
       WHERE pe.occurred_at > $1 AND pe.event_type IN ('in','out')
       ORDER BY pe.occurred_at ASC
       LIMIT $2`,
      [after, q.limit],
    );
    return { events: rows, serverTime: new Date().toISOString() };
  });
}

/** @deprecated use portalSyncRoutes / portalAdminRoutes */
export function portalRoutes(api: FastifyInstance, pool: pg.Pool, state: State, portalToken: string) {
  portalSyncRoutes(api, pool, state, portalToken);
}

export { createMockPortalStore };

import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { digest, Fault, type DB } from './common.js';

export const browserIdSchema = z.string().uuid();

const locked = () =>
  new Fault(
    403,
    'BROWSER_LOCKED',
    'This phone or computer is already used by another employee today. Only one account per device per day — use their own device, or try again tomorrow.',
  );

export function browserHash(browserId: string) {
  return digest(`browser-lock:${browserId}`).toString('hex');
}

export function readBrowserId(req: FastifyRequest) {
  const raw = req.headers['x-browser-id'];
  const value = typeof raw === 'string' ? raw : Array.isArray(raw) ? raw[0] : undefined;
  const parsed = browserIdSchema.safeParse(value);
  if (!parsed.success) {
    throw new Fault(400, 'BROWSER_ID_REQUIRED', 'This browser must send a stable browser id.');
  }
  return parsed.data;
}

/** True when another employee already claimed this browser for the attendance day. */
export async function browserLockedToOther(
  db: DB,
  browserId: string,
  employeeId: string,
  attendanceDate: string,
) {
  const { rows: [row] } = await db.query(
    `SELECT employee_id FROM browser_day_locks
     WHERE browser_hash=$1 AND attendance_date=$2`,
    [browserHash(browserId), attendanceDate],
  );
  return Boolean(row && row.employee_id !== employeeId);
}

/** Reject login/punch when this browser is bound to a different employee for the day. */
export async function assertBrowserFreeForEmployee(
  db: DB,
  browserId: string,
  employeeId: string,
  attendanceDate: string,
) {
  if (await browserLockedToOther(db, browserId, employeeId, attendanceDate)) throw locked();
}

/** After a successful punch-in, bind this browser to the employee for the attendance date. */
export async function lockBrowserToEmployee(
  db: DB,
  browserId: string,
  employeeId: string,
  attendanceDate: string,
) {
  await assertBrowserFreeForEmployee(db, browserId, employeeId, attendanceDate);
  await db.query(
    `INSERT INTO browser_day_locks(browser_hash, attendance_date, employee_id)
     VALUES($1,$2,$3)
     ON CONFLICT (browser_hash, attendance_date) DO NOTHING`,
    [browserHash(browserId), attendanceDate, employeeId],
  );
}

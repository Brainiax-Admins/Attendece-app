import { createHash, createPublicKey, randomBytes } from 'node:crypto';
import { hash, verify, Algorithm } from '@node-rs/argon2';
import { SignJWT, jwtVerify, importPKCS8, importSPKI } from 'jose';
import ipaddr from 'ipaddr.js';
import { z } from 'zod';
import pg from 'pg';
import type { EmployeeProfile } from './contract.js';

export class Fault extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly extra?: Record<string, unknown>) { super(message); }
}
export const invalidSession = () => new Fault(401, 'SESSION_EXPIRED', 'Your session has expired. Sign in again.');
export const loginFailure = () => new Fault(401, 'INVALID_CREDENTIALS', 'Invalid credentials or account unavailable.');
export const digest = (x: string | Buffer) => createHash('sha256').update(x).digest();
export const nonce = () => randomBytes(32).toString('base64url');
export function readKey(key: string) {
  try {
    const raw = Buffer.from(key, 'base64');
    const pub = createPublicKey({ key: raw, type: 'spki', format: 'der' });
    if (pub.asymmetricKeyType !== 'ec' || pub.asymmetricKeyDetails?.namedCurve !== 'prime256v1' ||
      raw.toString('base64') !== key || !pub.export({ type: 'spki', format: 'der' }).equals(raw)) throw Error();
    return { pub, fingerprint: digest(raw).toString('hex') };
  } catch { throw new Fault(400, 'INVALID_PUBLIC_KEY', 'Expected a base64 X.509 SPKI P-256 public key.'); }
}
const commonPasswords = new Set(['password123','password1234','password12345','password123456','password123!','passw0rd123','p@ssw0rd123','qwerty12345','qwertyuiop','1234567890','12345678901','123456789012','abcdefghij','abc123456789','iloveyou123','welcome123','welcome1234','changeme123','administrator','letmein123','letmein1234','admin123456']);
export function checkPassword(s: string) {
  if ([...s].length < 10 || commonPasswords.has(s.trim().toLowerCase()) || /^(.)\1+$/.test(s))
    throw new Fault(400, 'WEAK_PASSWORD', 'Choose at least 10 characters and avoid common passwords.');
}
export const hashPassword = (s: string) => hash(s, { algorithm: Algorithm.Argon2id, memoryCost: 65536, timeCost: 3, parallelism: 1 });
export const matchesPassword = (encoded: string, s: string) => verify(encoded, s);
export const keySchema = z.string().min(64).max(256);
export const passSchema = z.string().min(1).max(256);
export const platformSchema = z.enum(['android','ios','web']);
export const evidenceSchema = z.union([z.string().max(60000), z.record(z.string(),z.unknown()), z.null()]);
export type Platform = z.infer<typeof platformSchema>;
export function parseOrigins(raw:string) {
  return new Set(raw.split(',').map(s=>s.trim()).filter(Boolean));
}
export type Actor = { sub: string; family: string; keyHash: string };
export async function makeTokens(privatePem: string, publicPem: string) {
  const priv = await importPKCS8(privatePem.replace(/\\n/g,'\n'), 'EdDSA');
  const pub = await importSPKI(publicPem.replace(/\\n/g,'\n'), 'EdDSA');
  const issuer = 'office-attendance';
  const audience = 'employee-mobile';
  const issue = (a: Actor) => new SignJWT({ role:'employee', device_id:a.keyHash, sid:a.family })
    .setProtectedHeader({ alg:'EdDSA', typ:'JWT' }).setIssuer(issuer).setAudience(audience).setSubject(a.sub)
    .setIssuedAt().setExpirationTime('15m').sign(priv);
  const parse = async (token: string): Promise<Actor> => {
    try {
      const { payload:p } = await jwtVerify(token,pub,{ issuer,audience,algorithms:['EdDSA'],typ:'JWT',requiredClaims:['sub','exp','iat','sid','device_id'] });
      if (p.role !== 'employee' || !z.uuid().safeParse(p.sub).success || !z.uuid().safeParse(p.sid).success ||
        typeof p.device_id !== 'string' || !/^[0-9a-f]{64}$/.test(p.device_id)) throw Error();
      return { sub:p.sub!,family:p.sid as string,keyHash:p.device_id };
    } catch { throw invalidSession(); }
  };
  // Detect a mismatched secret/key pair at startup, not on the first employee login.
  await parse(await issue({sub:'11111111-1111-4111-8111-111111111111',family:'22222222-2222-4222-8222-222222222222',keyHash:'0'.repeat(64)}));
  return { issue,parse };
}
export type Tokens = Awaited<ReturnType<typeof makeTokens>>;
export function cleanIp(ip: string) { return ipaddr.process(ip).toString(); }
export function trustProxy(list: string) {
  const ranges = list.split(',').map(s=>s.trim()).filter(Boolean).map(s=>ipaddr.parseCIDR(s));
  if(ranges.some(r=>r[1]===0)) throw new Error('Trust individual reverse proxies, never all addresses');
  return (addr: string, hop: number) => hop === 0 && ranges.some(([range,bits])=>{
    const peer=ipaddr.process(addr);
    return peer.kind()===range.kind() && peer.match(range,bits);
  });
}
export function requestIp(
  req: { ip: string; headers: Record<string, unknown>; raw: { socket: { remoteAddress?: string } } },
  trusted: (addr: string, hop: number) => boolean,
) {
  const peer = req.raw.socket.remoteAddress;
  if (peer && trusted(peer, 0)) {
    const connecting = req.headers['cf-connecting-ip'];
    if (typeof connecting === 'string' && connecting.trim()) return cleanIp(connecting.trim());
  }
  return cleanIp(req.ip);
}
export function poolFor(url: string,max=20, ca?:string) {
  const opts: pg.PoolConfig={connectionString:url,max,options:'-c search_path=attendance,pg_catalog -c timezone=UTC -c statement_timeout=10000 -c idle_in_transaction_session_timeout=15000'};
  if (process.env.NODE_ENV==='production' || ca) {
    // URL SSL options otherwise override node-postgres's explicit verification settings.
    const u=new URL(url);
    for (const k of [...u.searchParams.keys()]) if(k.startsWith('ssl') || k==='options') throw Error('Configure TLS via DATABASE_CA, not connection URL options');
    opts.ssl={rejectUnauthorized:true,...(ca?{ca:ca.replace(/\\n/g,'\n')}:{})};
  }
  const pool=new pg.Pool(opts);
  pool.on('error',()=>console.error('Idle PostgreSQL connection lost'));
  return pool;
}
export type DB = Pick<pg.PoolClient,'query'>;
export async function tx<T>(pool:pg.Pool, f:(db:pg.PoolClient)=>Promise<T>): Promise<T> {
  const c=await pool.connect();
  try { await c.query('BEGIN'); const r=await f(c); await c.query('COMMIT'); return r; }
  catch(e) { await c.query('ROLLBACK').catch(()=>{}); throw e; }
  finally { c.release(); }
}
export async function audit(db:DB,id:string|null,action:string,ip:string|null,details:Record<string,unknown>={}) {
  await db.query('INSERT INTO audit_logs(employee_id,action,ip,details) VALUES($1,$2,$3,$4)',[id,action,ip,details]);
}
export async function profile(db:DB,id:string):Promise<EmployeeProfile> {
  const {rows:[r]}=await db.query<EmployeeProfile>(`SELECT e.id,e.employee_code AS "employeeCode",e.full_name AS name,e.email,e.department,
    json_build_object('name',s.name,'start',to_char(s.start_time,'HH24:MI'),'end',to_char(s.end_time,'HH24:MI'),'breakMinutes',s.break_minutes) AS shift
    FROM employees e JOIN shifts s ON s.id=e.shift_id WHERE e.id=$1`,[id]);
  return r;
}
export async function active(db:DB,a:Actor,requireChanged=true,lock=false) {
  const {rows:[r]}=await db.query(`SELECT e.must_change_password FROM employees e JOIN session_families f ON f.employee_id=e.id
    WHERE e.id=$1 AND f.id=$2 AND f.key_hash=$3 AND f.revoked_at IS NULL AND e.is_active ${lock?'FOR UPDATE OF e,f':''}`,[a.sub,a.family,a.keyHash]);
  if(!r) throw invalidSession();
  if(requireChanged && r.must_change_password) throw new Fault(403,'PASSWORD_CHANGE_REQUIRED','Change your temporary password first.');
}

import { readdir,readFile } from 'node:fs/promises';
import type pg from 'pg';
import { audit,digest,hashPassword,tx,type DB } from './common.js';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';

export async function migrate(pool:pg.Pool,login?:string) {
  const dir=new URL('../migrations/',import.meta.url);
  const files=(await readdir(dir)).filter(n=>/^\d{3}_[a-z_]+\.sql$/.test(n)).sort();
  await tx(pool,async db=>{
    await db.query('SELECT pg_advisory_xact_lock(74261580)');
    await db.query(`CREATE SCHEMA IF NOT EXISTS attendance_meta; REVOKE ALL ON SCHEMA attendance_meta FROM PUBLIC;
      CREATE TABLE IF NOT EXISTS attendance_meta.migrations(name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())`);
    for(const file of files) {
      const sql=await readFile(new URL(file,dir),'utf8'),sum=digest(sql.replaceAll('\r\n','\n')).toString('hex');
      const {rows:[done]}=await db.query('SELECT checksum FROM attendance_meta.migrations WHERE name=$1',[file]);
      if(done) {if(done.checksum!==sum) throw Error(`Applied migration changed: ${file}`);continue;}
      await db.query(sql);
      await db.query('INSERT INTO attendance_meta.migrations(name,checksum) VALUES($1,$2)',[file,sum]);
    }
    if(login) {
      const {rows:[identifier]}=await db.query('SELECT quote_ident(rolname) AS name FROM pg_roles WHERE rolname=$1 AND rolcanlogin AND NOT rolsuper AND NOT rolcreaterole AND NOT rolcreatedb',[login]);
      if(!identifier) throw Error('RUNTIME_DB_USER must be an existing unprivileged login');
      await db.query(`GRANT attendance_runtime TO ${identifier.name}`);
    }
  });
}
export async function verifyLedger(db:DB) {
  const {rows}=await db.query(`WITH chain AS (SELECT *,lag(row_hash) OVER(PARTITION BY employee_id ORDER BY seq) AS expected_prev FROM punch_events)
    SELECT id,employee_id AS "employeeId" FROM chain WHERE expected_prev IS DISTINCT FROM prev_hash OR
    row_hash IS DISTINCT FROM event_digest(prev_hash,employee_id,event_type,occurred_at,source_ip,attendance_date,device_id) ORDER BY seq`);
  return rows;
}
export const employeeInput=z.strictObject({code:z.string().regex(/^[A-Za-z0-9._-]{1,64}$/),name:z.string().trim().min(1).max(160),email:z.email().max(254),
  department:z.string().trim().max(120),shift:z.string().min(1).default('Day'),startDate:z.iso.date().optional()});
export async function provision(pool:pg.Pool,input:z.input<typeof employeeInput>) {
  const e=employeeInput.parse(input);
  const password=randomBytes(18).toString('base64url'),encoded=await hashPassword(password);
  const employee=await tx(pool,async db=>{
    const {rows:[shift]}=await db.query('SELECT id FROM shifts WHERE name=$1',[e.shift]);
    if(!shift) throw Error('Unknown shift');
    const {rows:[result]}=await db.query(`INSERT INTO employees(employee_code,full_name,email,department,shift_id,password_hash,start_date)
      VALUES($1,$2,$3,$4,$5,$6,coalesce($7::date,(now() AT TIME ZONE 'Asia/Karachi')::date)) RETURNING id,employee_code AS "employeeCode"`,
      [e.code,e.name,e.email,e.department,shift.id,encoded,e.startDate??null]);
    await audit(db,result.id,'employee_provisioned',null);
    return result;
  });
  return {...employee,temporaryPassword:password};
}

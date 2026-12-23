import type pg from 'pg';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { browserIdSchema, lockBrowserToEmployee, readBrowserId } from './browserLock.js';
import { clock } from './calendar.js';
import { active, audit, checkPassword, cleanIp, digest, Fault, hashPassword, invalidSession, loginFailure, matchesPassword, nonce, passSchema, profile, tx, type Actor, type DB, type Tokens } from './common.js';
import type { State } from './cache.js';
import type { Session } from './contract.js';

export type Access = (req:FastifyRequest, requireChanged?:boolean)=>Promise<Actor>;

export async function authRoutes(api:FastifyInstance, pool:pg.Pool,state:State,tokens:Tokens):Promise<Access> {
  const dummy=await hashPassword(nonce());
  const access:Access=async(req,requireChanged=true)=>{
    const h=req.headers.authorization;
    if(!h?.startsWith('Bearer ')) throw invalidSession();
    const a=await tokens.parse(h.slice(7));
    await active(pool,a,requireChanged);
    await state.limit('employee:'+a.sub,240,60);
    return a;
  };

  async function session(db:DB,id:string,keyHash:string,mustChangePassword:boolean,family?:string):Promise<Session> {
    const fid=family??(await db.query('INSERT INTO session_families(employee_id,key_hash) VALUES($1,$2) RETURNING id',[id,keyHash])).rows[0].id as string;
    const refreshToken=nonce();
    await db.query(`INSERT INTO refresh_tokens(family_id,token_hash,expires_at) VALUES($1,$2,now()+interval '30 days')`,[fid,digest(refreshToken)]);
    return {accessToken:await tokens.issue({sub:id,keyHash,family:fid}),refreshToken,mustChangePassword,profile:await profile(db,id)};
  }

  api.post('/auth/login',async req=>{
    const ip=cleanIp(req.ip);
    await state.limit('login:'+ip,120,60);
    const browserId=readBrowserId(req);
    const b=z.strictObject({
      identifier:z.string().trim().min(1).max(254),
      password:passSchema,
      browserId:browserIdSchema.optional(),
    }).parse(req.body);
    if(b.browserId && b.browserId!==browserId) {
      throw new Fault(400,'BROWSER_ID_MISMATCH','Browser id header and body do not match.');
    }
    // Browser session binding (not a phone key): random per login.
    const keyHash=digest(nonce()).toString('hex');
    const result=await tx(pool,async db=>{
      const {rows:[e]}=await db.query(`SELECT id,is_active,locked_until,failed_logins,password_hash,must_change_password,
        coalesce(locked_until > now(),false) AS locked FROM employees
        WHERE lower(employee_code)=lower($1) OR lower(email)=lower($1) FOR UPDATE`,[b.identifier]);
      const valid=await matchesPassword(e?.password_hash??dummy,b.password);
      if(!e || !valid || e.locked || !e.is_active) {
        if(e && !e.locked && e.is_active) {
          const n=(e.locked_until?0:e.failed_logins)+1;
          await db.query(`UPDATE employees SET failed_logins=$2,locked_until=CASE WHEN $2>=5 THEN now()+interval '15 minutes' END WHERE id=$1`,[e.id,n]);
        }
        await audit(db,e?.id??null,'login_failed',ip);
        return null;
      }
      const c=await clock(db,e.id);
      // First successful login claims this phone/PC for the attendance day.
      await lockBrowserToEmployee(db,browserId,e.id,c.date);
      await db.query('UPDATE employees SET failed_logins=0,locked_until=NULL WHERE id=$1',[e.id]);
      await audit(db,e.id,'login',ip,{channel:'browser'});
      return session(db,e.id,keyHash,e.must_change_password);
    });
    if(!result) throw loginFailure();
    return result;
  });

  api.post('/auth/refresh',async req=>{
    const ip=cleanIp(req.ip);
    await state.limit('refresh:'+ip,600,60);
    const {refreshToken}=z.strictObject({refreshToken:z.string().regex(/^[A-Za-z0-9_-]{43}$/)}).parse(req.body);
    const h=digest(refreshToken);
    const result=await tx(pool,async db=>{
      const {rows:[owner]}=await db.query('SELECT f.employee_id FROM refresh_tokens t JOIN session_families f ON f.id=t.family_id WHERE t.token_hash=$1',[h]);
      if(!owner) return null;
      const {rows:[e]}=await db.query('SELECT is_active,must_change_password FROM employees WHERE id=$1 FOR UPDATE',[owner.employee_id]);
      const {rows:[t]}=await db.query(`SELECT t.id,t.family_id,t.spent_at,t.expires_at<=clock_timestamp() AS expired,f.key_hash,f.revoked_at
        FROM refresh_tokens t JOIN session_families f ON f.id=t.family_id WHERE t.token_hash=$1 FOR UPDATE OF t,f`,[h]);
      if(t.revoked_at || !e.is_active) return null;
      if(t.spent_at) {
        await db.query('UPDATE session_families SET revoked_at=now() WHERE id=$1',[t.family_id]);
        await audit(db,owner.employee_id,'refresh_reuse',ip);
        return null;
      }
      if(t.expired) return null;
      await db.query('UPDATE refresh_tokens SET spent_at=now() WHERE id=$1',[t.id]);
      return session(db,owner.employee_id,t.key_hash,e.must_change_password,t.family_id);
    });
    if(!result) throw invalidSession();
    return result;
  });

  api.post('/auth/change-password',async req=>{
    const a=await access(req,false);
    await state.limit('change:'+a.sub,10,15*60);
    const b=z.strictObject({currentPassword:passSchema,newPassword:passSchema}).parse(req.body);
    checkPassword(b.newPassword);
    if(b.currentPassword===b.newPassword) throw new Fault(400,'SAME_PASSWORD','Choose a different password.');
    return tx(pool,async db=>{
      await active(db,a,false,true);
      const {rows:[e]}=await db.query('SELECT password_hash FROM employees WHERE id=$1',[a.sub]);
      if(!await matchesPassword(e.password_hash,b.currentPassword)) throw loginFailure();
      await db.query('UPDATE employees SET password_hash=$2,must_change_password=false,failed_logins=0,locked_until=NULL WHERE id=$1',[a.sub,await hashPassword(b.newPassword)]);
      await audit(db,a.sub,'password_changed',cleanIp(req.ip));
      return session(db,a.sub,a.keyHash,false);
    });
  });

  api.post('/auth/logout',async (req,reply)=>{
    const a=await access(req,false);
    z.strictObject({refreshToken:z.string().max(128).optional()}).optional().parse(req.body);
    await tx(pool,async db=>{
      await db.query('UPDATE session_families SET revoked_at=now() WHERE id=$1',[a.family]);
      await audit(db,a.sub,'logout',cleanIp(req.ip));
    });
    return reply.code(204).send();
  });

  api.get('/me',async req=>profile(pool,(await access(req)).sub));
  return access;
}

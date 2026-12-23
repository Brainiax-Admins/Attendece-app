import type pg from 'pg';
import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import type { Access } from './auth.js';
import {
  assertBrowserFreeForEmployee,
  browserLockedToOther,
  lockBrowserToEmployee,
  readBrowserId,
} from './browserLock.js';
import { PORTAL_CHANNEL, type State } from './cache.js';
import { active,audit,cleanIp,digest,Fault,tx,type Actor,type DB } from './common.js';
import { arrival,clock,dayRow,history,minutesWorked,today } from './calendar.js';

const outside=()=>new Fault(403,'OUTSIDE_OFFICE','Connect to the office network to punch.');
const invalidChallenge=()=>new Fault(409,'CHALLENGE_EXPIRED','The punch challenge expired. Refresh and try again.');
const keyBinding=(a:Actor,ip:string,date:string,type:string)=>JSON.stringify([a.sub,a.family,a.keyHash,ip,date,type]);

async function onNetwork(db:DB,ip:string):Promise<boolean> {
  return (await db.query('SELECT EXISTS(SELECT 1 FROM office_networks WHERE is_active AND $1::inet <<= cidr) AS yes',[ip])).rows[0].yes;
}

/** Browser-first attendance: session + office IP. No native app / device crypto required. */
export function attendanceRoutes(api:FastifyInstance,pool:pg.Pool,state:State,access:Access) {
  api.get('/attendance/eligibility',async req=>{
    const a=await access(req),ip=cleanIp(req.ip);
    const browserId=readBrowserId(req);
    const [office,c]=await Promise.all([onNetwork(pool,ip),clock(pool,a.sub)]);
    const browserTaken=await browserLockedToOther(pool,browserId,a.sub,c.date);
    const reasonCode=!office?'outside_office'
      :c.date<c.startDate?'not_started'
      :browserTaken?'browser_locked'
      :'verified';
    const reason=reasonCode==='outside_office'?outside().message
      :reasonCode==='not_started'?'Your employment has not started yet.'
      :reasonCode==='browser_locked'
        ?'This phone or computer is already used by another employee today.'
        :null;
    const row=reason?null:await dayRow(pool,a.sub,c.date);
    const challenge=reason?null:await state.challenge(keyBinding(a,ip,c.date,row?'out':'in'));
    return {allowed:reason===null,reason:reason??'On office network',reasonCode,serverTime:c.now.toISOString(),challenge};
  });

  api.post('/attendance/punch',async req=>{
    const a=await access(req),ip=cleanIp(req.ip);
    const browserId=readBrowserId(req);
    await state.limit('punch:'+a.sub,40,60);
    const key=z.uuid().parse(req.headers['idempotency-key']);
    const b=z.strictObject({
      type:z.enum(['in','out']),
      challenge:z.string().regex(/^[A-Za-z0-9_-]{43}$/),
    }).parse(req.body);
    const hash=digest(JSON.stringify([b.type,b.challenge,a.keyHash])).toString('hex');
    return tx(pool,async db=>{
      await active(db,a,true,true);
      if(!await onNetwork(db,ip)) throw outside();
      const {rows:[receipt]}=await db.query('SELECT request_hash,response FROM punch_receipts WHERE employee_id=$1 AND request_id=$2',[a.sub,key]);
      if(receipt) {
        if(receipt.request_hash!==hash) throw new Fault(409,'IDEMPOTENCY_CONFLICT','This request key belongs to a different punch.');
        return receipt.response;
      }
      const c=await clock(db,a.sub);
      if(c.date<c.startDate) throw new Fault(403,'NOT_STARTED','Your employment has not started yet.');
      await assertBrowserFreeForEmployee(db,browserId,a.sub,c.date);
      const row=await dayRow(db,a.sub,c.date);
      const original=b.type==='in'?row?.check_in:row?.check_out;
      if(original) throw new Fault(409,'ALREADY_PUNCHED','That punch has already been recorded.',{originalTime:original.toISOString()});
      if(b.type==='out' && !row) throw new Fault(409,'NOT_CHECKED_IN','Check in before checking out.');
      if(!await onNetwork(db,ip)) throw outside();
      if(!await state.consume(b.challenge,keyBinding(a,ip,c.date,b.type))) throw invalidChallenge();
      await db.query(
        `INSERT INTO punch_events(employee_id,device_id,event_type,source_ip,attendance_date,occurred_at)
         VALUES($1,NULL,$2,$3,$4,$5)`,[a.sub,b.type,ip,c.date,c.now]);
      if(b.type==='in') {
        const mark=arrival(c);
        await db.query(`INSERT INTO attendance_days(employee_id,attendance_date,check_in,arrival_label,late_minutes,break_minutes,target_minutes)
          VALUES($1,$2,$3,$4,$5,$6,$7)`,[a.sub,c.date,c.now,mark.label,mark.late,c.break,c.target]);
        await lockBrowserToEmployee(db,browserId,a.sub,c.date);
      } else {
        const worked=minutesWorked(row.check_in,c.now,row.break_minutes);
        await db.query('UPDATE attendance_days SET check_out=$3,worked_minutes=$4,overtime_minutes=$5 WHERE employee_id=$1 AND attendance_date=$2',
          [a.sub,c.date,c.now,worked,Math.max(0,worked-row.target_minutes)]);
      }
      const result={type:b.type,recordedAt:c.now.toISOString(),...await today(db,a.sub,c)};
      await db.query('INSERT INTO punch_receipts(employee_id,request_id,request_hash,response) VALUES($1,$2,$3,$4)',[a.sub,key,hash,result]);
      try {
        await state.publish(PORTAL_CHANNEL,JSON.stringify({
          type:'punch_committed',employeeId:a.sub,attendanceDate:c.date,occurredAt:c.now.toISOString(),
          punch:b.type,state:result.state??null,
        }));
      } catch { /* portal fan-out must not roll back a committed punch */ }
      await audit(db,a.sub,'punch_'+b.type,ip,{attendanceDate:c.date});
      return result;
    });
  });

  api.get('/attendance/today',async req=>{
    const a=await access(req);
    return tx(pool,async db=>today(db,a.sub,await clock(db,a.sub)));
  });

  api.get('/attendance/history',async req=>{
    const a=await access(req);
    const q=z.strictObject({
      month:z.string().regex(/^(?:[1-9]\d{3})-(?:0[1-9]|1[0-2])$/),
      limit:z.coerce.number().int().min(1).max(100).optional(),
      cursor:z.iso.date().optional(),
    }).parse(req.query);
    const all=await tx(pool,async db=>history(db,a.sub,q.month,await clock(db,a.sub)));
    if(!q.limit && !q.cursor) return all;
    const after=all.days.filter(d=>!q.cursor || d.date>q.cursor);
    const days=after.slice(0,q.limit??100);
    return {...all,days,nextCursor:after.length>days.length?days.at(-1)?.date:null};
  });
}

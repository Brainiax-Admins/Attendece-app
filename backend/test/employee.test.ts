import { before,after,test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync,randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdtemp,rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import EmbeddedPostgres from 'embedded-postgres';
import type pg from 'pg';
import type { FastifyInstance,HTTPMethods } from 'fastify';
import { buildApp } from '../src/app.js';
import { arrival,clock,history,minutesWorked } from '../src/calendar.js';
import { connectState,type State } from '../src/cache.js';
import { makeTokens,nonce,poolFor } from '../src/common.js';
import { migrate,provision,verifyLedger } from '../src/database.js';

const ip='203.0.113.17',pwd='A long independent phrase 23!';
let server:EmbeddedPostgres,owner:pg.Pool,runtime:pg.Pool,app:FastifyInstance,ipCache:Awaited<ReturnType<typeof connectState>>|undefined;
let databaseDir:string;
let employee:{id:string;temporaryPassword:string};
const challenges=new Map<string,{b:string;exp:number}>();
const memory:State={async limit(){},async ping(){},async publish(){},async subscribe(){return async()=>{};},async challenge(b){const k=nonce();challenges.set(k,{b,exp:Date.now()+60000});return k;},
  async consume(k,b){const x=challenges.get(k);return !!x && x.exp>Date.now() && x.b===b && challenges.delete(k);}};
async function port():Promise<number> {
  const listener=createServer();await new Promise<void>(r=>listener.listen(0,'127.0.0.1',r));
  const p=(listener.address() as {port:number}).port;await new Promise<void>(r=>listener.close(()=>r()));return p;
}
before(async()=>{
  const p=await port(),pw=nonce();databaseDir=await mkdtemp(join(tmpdir(),'office-attendance-pg-'));
  server=new EmbeddedPostgres({databaseDir,port:p,user:'postgres',password:pw,authMethod:'scram-sha-256',persistent:true,
    initdbFlags:['--locale=C','--encoding=UTF8'],onLog:s=>{if(process.env.TEST_DB_LOGS)console.log(s);}});
  await server.initialise();await server.start();
  owner=poolFor(`postgresql://postgres:${pw}@127.0.0.1:${p}/postgres`);
  const clientPw=nonce();
  await owner.query(`CREATE ROLE etest LOGIN PASSWORD '${clientPw}'`);
  await migrate(owner,'etest');await migrate(owner,'etest');
  runtime=poolFor(`postgresql://etest:${clientPw}@127.0.0.1:${p}/postgres`);
  await owner.query("INSERT INTO office_networks(label,cidr) VALUES ('Test','203.0.113.0/24'),('Test6','2001:db8:abcd::/48')");
  employee=await provision(owner,{code:'E101',name:'Test Employee',email:'employee@example.test',department:'Ops',startDate:'2020-01-01'});
  const jwt=generateKeyPairSync('ed25519');
  const tokens=await makeTokens(jwt.privateKey.export({type:'pkcs8',format:'pem'}).toString(),jwt.publicKey.export({type:'spki',format:'pem'}).toString());
  if(process.env.TEST_REDIS_URL) ipCache=await connectState(process.env.TEST_REDIS_URL);
  app=await buildApp({pool:runtime,state:ipCache?.state??memory,tokens,
    trustedProxies:'192.0.2.15/32',logging:!!process.env.TEST_DB_LOGS});
});
after(async()=>{
  await app?.close();await ipCache?.close();await runtime?.end();await owner?.end();await server?.stop();
  if(databaseDir) await rm(databaseDir,{recursive:true,force:true,maxRetries:12,retryDelay:200});
});
const deviceA=randomUUID(),deviceB=randomUUID();
function call(method:HTTPMethods,path:string,body?:Record<string,unknown>,token?:string,remoteAddress=ip,headers:Record<string,string>={}) {
  return app.inject({method,url:'/api/v1'+path,remoteAddress,payload:body,headers:{
    'x-browser-id':deviceA,
    ...(token?{authorization:'Bearer '+token}:{}),
    ...headers,
  }});
}
const login=(password:string,identifier='e101',browserId=deviceA)=>
  call('POST','/auth/login',{identifier,password,browserId},undefined,ip,{'x-browser-id':browserId});
const getChallenge=async(t:string,browserId=deviceA)=>
  (await call('GET','/attendance/eligibility',undefined,t,ip,{'x-browser-id':browserId})).json().challenge as string;
let token='',rt='';

test('provision, sign in with temporary password and force change',async()=>{
  assert.equal((await login('wrong password')).statusCode,401);
  assert.equal((await login('anything','ghost')).body,(await login('incorrect')).body);
  const first=await login(employee.temporaryPassword,'EMPLOYEE@example.test');assert.equal(first.statusCode,200,first.body);
  const f=first.json();assert.equal(f.mustChangePassword,true);assert.equal(f.profile.employeeCode,'E101');
  assert.equal((await call('POST','/auth/change-password',{currentPassword:employee.temporaryPassword,newPassword:'password123'},f.accessToken)).statusCode,400);
  const changed=await call('POST','/auth/change-password',{currentPassword:employee.temporaryPassword,newPassword:pwd},f.accessToken);
  assert.equal(changed.statusCode,200,changed.body);token=changed.json().accessToken;rt=changed.json().refreshToken;
  assert.equal((await call('GET','/me',undefined,f.accessToken)).statusCode,401);
  assert.equal((await call('GET','/me',undefined,token)).json().shift.start,'08:00');
  assert.equal((await call('GET','/attendance/eligibility',undefined,token)).json().allowed,true);
});

test('ignore untrusted forwarded IPs; handle a single trusted proxy and mapped IPv4/IPv6',async()=>{
  const eligible=(remote:string,forwarded?:string)=>call('GET','/attendance/eligibility',undefined,token,remote,forwarded?{'x-forwarded-for':forwarded}:{});
  assert.equal((await eligible('198.51.100.5',ip)).json().allowed,false);
  assert.equal((await eligible('192.0.2.15',`${ip}, 198.51.100.5`)).json().allowed,false);
  assert.equal((await eligible('192.0.2.15',ip)).json().allowed,true);
  assert.equal((await eligible('::ffff:'+ip)).json().allowed,true);
  assert.equal((await eligible('2001:db8:abcd::15')).json().allowed,true);
});

test('office IP, concurrent punches and idempotent retry',async()=>{
  assert.equal((await call('GET','/attendance/today',undefined,token)).json().state,'ready');
  const c=await getChallenge(token),b={type:'in',challenge:c},key=randomUUID();
  const punch=(body:Record<string,unknown>,k:string=key,remote=ip)=>call('POST','/attendance/punch',body,token,remote,{'idempotency-key':k});
  assert.equal((await punch({...b,occurredAt:'2000-01-01'})).statusCode,400);
  assert.equal((await punch(b,key,'198.51.100.33')).statusCode,403);
  assert.equal((await punch({type:'in',challenge:nonce()})).json().error.code,'CHALLENGE_EXPIRED');
  await owner.query('UPDATE office_networks SET is_active=false');
  assert.equal((await punch(b)).json().error.code,'OUTSIDE_OFFICE');
  await owner.query('UPDATE office_networks SET is_active=true');
  const attempts=await Promise.all([punch(b),punch(b)]);
  assert.equal(attempts[0].statusCode,200,attempts[0].body);assert.deepEqual(attempts[0].json(),attempts[1].json());
  assert.equal(attempts[0].json().state,'working');
  const dup=await punch(b,randomUUID());assert.equal(dup.statusCode,409);
  assert.equal(dup.json().error.originalTime,attempts[0].json().checkIn);
  assert.equal((await punch({type:'out',challenge:c},randomUUID())).json().error.code,'CHALLENGE_EXPIRED');
  const co={type:'out',challenge:await getChallenge(token)};
  assert.equal((await punch(co)).json().error.code,'IDEMPOTENCY_CONFLICT');
  const out=await punch(co,randomUUID());assert.equal(out.statusCode,200,out.body);assert.equal(out.json().state,'completed');
  const month=out.json().attendanceDate.slice(0,7);
  const res=await call('GET',`/attendance/history?month=${month}&limit=31`,undefined,token);assert.equal(res.statusCode,200,res.body);
  assert.equal(res.json().days.at(-1).checkIn,attempts[0].json().checkIn);
  assert.equal((await owner.query('SELECT count(*) FROM punch_events')).rows[0].count,'2');
});

test('refresh replay invalidates the entire original family',async()=>{
  const other=(await login(pwd)).json();
  assert.equal((await call('GET','/attendance/eligibility',undefined,other.accessToken)).json().allowed,true);
  const newer=await call('POST','/auth/refresh',{refreshToken:rt});assert.equal(newer.statusCode,200,newer.body);
  assert.equal((await call('POST','/auth/refresh',{refreshToken:rt})).statusCode,401);
  assert.equal((await call('POST','/auth/refresh',{refreshToken:newer.json().refreshToken})).statusCode,401);
  assert.equal((await call('GET','/me',undefined,newer.json().accessToken)).statusCode,401);
  assert.equal((await call('POST','/auth/logout',{},other.accessToken)).statusCode,204);
  assert.equal((await call('GET','/me',undefined,other.accessToken)).statusCode,401);
});

test('one account and one punch-in per device per day',async()=>{
  const deviceC=randomUUID();
  const buddy=await provision(owner,{code:'E202',name:'Buddy Punch',email:'buddy@example.test',department:'Ops',startDate:'2020-01-01'});
  // First login on a fresh device claims it — no punch required yet.
  assert.equal((await login(pwd,'e101',deviceC)).statusCode,200);
  const blockedBeforePunch=await login(buddy.temporaryPassword,'buddy@example.test',deviceC);
  assert.equal(blockedBeforePunch.statusCode,403);
  assert.equal(blockedBeforePunch.json().error.code,'BROWSER_LOCKED');

  const buddySession=await login(buddy.temporaryPassword,'buddy@example.test',deviceB);
  assert.equal(buddySession.statusCode,200,buddySession.body);
  const changed=await call('POST','/auth/change-password',
    {currentPassword:buddy.temporaryPassword,newPassword:pwd},buddySession.json().accessToken,ip,{'x-browser-id':deviceB});
  assert.equal(changed.statusCode,200,changed.body);
  const buddyToken=changed.json().accessToken as string;

  const lockedLogin=await login(pwd,'buddy@example.test',deviceA);
  assert.equal(lockedLogin.statusCode,403);
  assert.equal(lockedLogin.json().error.code,'BROWSER_LOCKED');

  const elig=await call('GET','/attendance/eligibility',undefined,buddyToken,ip,{'x-browser-id':deviceA});
  assert.equal(elig.json().allowed,false);
  assert.equal(elig.json().reasonCode,'browser_locked');

  const challenge=await getChallenge(buddyToken,deviceB);
  const punch=await call('POST','/attendance/punch',{type:'in',challenge},buddyToken,ip,{
    'x-browser-id':deviceB,'idempotency-key':randomUUID(),
  });
  assert.equal(punch.statusCode,200,punch.body);
  assert.equal((await login(pwd,'e101',deviceB)).statusCode,403);
});

test('runtime SQL permissions, immutable events and hash-chain verification',async()=>{
  await assert.rejects(runtime.query("UPDATE punch_events SET source_ip='127.0.0.1'"),/permission denied/);
  await assert.rejects(runtime.query('DELETE FROM punch_events'),/permission denied/);
  await assert.rejects(runtime.query('TRUNCATE punch_events'),/permission denied/);
  await assert.rejects(runtime.query('CREATE TABLE attendance.invalid(x int)'),/permission denied/);
  await assert.rejects(owner.query("UPDATE punch_events SET source_ip='127.0.0.1'"),/immutable/);
  assert.deepEqual(await verifyLedger(runtime),[]);
  const c=await owner.connect();
  try {await c.query('BEGIN');await c.query('ALTER TABLE punch_events DISABLE TRIGGER immutable_events');
    await c.query("UPDATE punch_events SET source_ip='127.0.0.1'");
    assert.ok((await verifyLedger(c)).length>=2);
  } finally {await c.query('ROLLBACK');c.release();}
});

test('working-day calendar, holidays, missing check-outs, absence, no future days',async()=>{
  await owner.query("INSERT INTO holidays(date,name) VALUES('2025-03-07','Test holiday')");
  await owner.query(`INSERT INTO attendance_days(employee_id,attendance_date,check_in,arrival_label,late_minutes,break_minutes,target_minutes)
    VALUES($1,'2025-03-03','2025-03-03 04:00Z','Late',60,60,480)`,[employee.id]);
  const c=await clock(runtime,employee.id),h=await history(runtime,employee.id,'2025-03',c);
  for(const [date,status] of [['03','missing'],['04','absent'],['07','holiday'],['08','holiday']])
    assert.equal(h.days.find(d=>d.date==='2025-03-'+date)?.status,status);
  assert.deepEqual(await history(runtime,employee.id,'2999-01',c),{days:[],totalMinutes:0});
});

test('five failures lock account',async()=>{
  const fresh=(await login(pwd)).json();
  for(let i=0;i<5;i++)assert.equal((await login('wrong')).statusCode,401);
  assert.equal((await login(pwd)).statusCode,401);
  assert.ok((await owner.query('SELECT locked_until>now() AS locked FROM employees WHERE id=$1',[employee.id])).rows[0].locked);
  assert.equal((await call('GET','/me',undefined,fresh.accessToken)).statusCode,200);
});

test('overnight shifts retain their start date, with exact grace and net-hours boundaries',async()=>{
  const c=await owner.connect();
  try {
    await c.query('BEGIN');
    await c.query(`UPDATE shifts SET start_time='22:00',end_time='06:00',break_minutes=30 WHERE name='Day'`);
    const overnight=await clock(c,employee.id,new Date('2026-02-01T04:30:00+05:00'));
    assert.equal(overnight.date,'2026-01-31');assert.equal(overnight.target,450);
    assert.equal(overnight.ends.toISOString(),'2026-02-01T01:00:00.000Z');
    for(const [delta,label] of [[-1,'Early'],[300000,'On time'],[300001,'Late']] as const)
      assert.equal(arrival({...overnight,now:new Date(+overnight.starts+delta)}).label,label);
    assert.equal(minutesWorked(overnight.starts,overnight.ends,30),450);
    assert.equal(minutesWorked(overnight.starts,new Date(+overnight.starts+60_000),30),0);
    const early=await clock(c,employee.id,new Date('2026-02-01T21:40:00+05:00'));assert.equal(early.date,'2026-02-01');
  }finally{await c.query('ROLLBACK');c.release();}
});

import { parseArgs } from 'node:util';
import { generateKeyPairSync } from 'node:crypto';
import { z } from 'zod';
import { audit,poolFor,tx } from './common.js';
import { migrate,provision,verifyLedger } from './database.js';

const command=process.argv[2];
if(command==='keys') {
  const {publicKey,privateKey}=generateKeyPairSync('ed25519');
  for(const [name,value] of [['JWT_PRIVATE_KEY',privateKey.export({type:'pkcs8',format:'pem'})],['JWT_PUBLIC_KEY',publicKey.export({type:'spki',format:'pem'})]])
    console.log(`${name}=${String(value).trim().replaceAll('\n','\\n')}`);
} else {
  const url=command==='verify'?process.env.DATABASE_URL:process.env.MIGRATION_DATABASE_URL;
  if(!url) throw Error(command==='verify'?'Set DATABASE_URL':'Set the separate owner credential MIGRATION_DATABASE_URL');
  const pool=poolFor(url,2,process.env.DATABASE_CA);
  const args=parseArgs({args:process.argv.slice(3),options:{code:{type:'string'},name:{type:'string'},email:{type:'string'},department:{type:'string'},
    shift:{type:'string'},'start-date':{type:'string'},label:{type:'string'},cidr:{type:'string'},'device-id':{type:'string'}}}).values;
  try {
    if(command==='migrate'){await migrate(pool,process.env.RUNTIME_DB_USER);console.log('Migrations current.');}
    else if(command==='employee') {
      const e=await provision(pool,{code:args.code!,name:args.name!,email:args.email!,department:args.department??'',shift:args.shift,startDate:args['start-date']});
      console.log(JSON.stringify(e)); // intentional one-time credential display; never logged by API
    } else if(command==='network') {
      const cidr=z.string().min(1).parse(args.cidr),label=z.string().min(1).max(120).parse(args.label);
      if(!cidr.includes('/') || Number(cidr.split('/')[1])===0) throw Error('Provide an explicit office CIDR, never a catch-all');
      await tx(pool,async db=>{
        await db.query(`INSERT INTO office_networks(label,cidr) VALUES($1,$2::cidr)
          ON CONFLICT(cidr) DO UPDATE SET label=excluded.label,is_active=true`,[label,cidr]);
        await audit(db,null,'office_network_enabled',null,{label,cidr});
      });
      console.log('Office CIDR enabled.');
    } else if(command==='approve-device') {
      const code=z.string().min(1).parse(args.code),deviceId=z.uuid().parse(args['device-id']);
      await tx(pool,async db=>{
        const {rows:[e]}=await db.query('SELECT id FROM employees WHERE lower(employee_code)=lower($1) AND is_active FOR UPDATE',[code]);
        if(!e) throw Error('Employee unavailable');
        const {rows:[d]}=await db.query(`SELECT status FROM devices WHERE employee_id=$1 AND id=$2 FOR UPDATE`,[e.id,deviceId]);
        if(d?.status==='active') return;
        if(d?.status!=='pending') throw Error('No matching pending device');
        await db.query(`UPDATE devices SET status='revoked' WHERE employee_id=$1 AND status='active'`,[e.id]);
        await db.query(`UPDATE devices SET status='active' WHERE id=$1`,[deviceId]);
        await audit(db,e.id,'device_replacement_approved',null,{deviceId});
      });console.log('Device approved; employee must sign in again.');
    } else if(command==='verify') {
      const broken=await verifyLedger(pool);
      if(broken.length){console.error(JSON.stringify(broken));process.exitCode=1;}else console.log('Attendance hash chains verified.');
    } else throw Error('Unknown command');
  } finally {await pool.end();}
}

import { randomBytes,generateKeyPairSync } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
const secret=()=>randomBytes(24).toString('base64url');
const db=secret(),app=secret(),redis=secret();
const { privateKey,publicKey }=generateKeyPairSync('ed25519');
const pem=(k,t)=>String(k.export({type:t,format:'pem'})).trim().replaceAll('\n','\\n');
const env=[
  '# Local only. Never copy these credentials or development attestation mode to production.',
  'NODE_ENV=development','HOST=127.0.0.1','PORT=3000','TRUSTED_PROXY_CIDRS=','ATTESTATION_MODE=development',
  `DEV_DB_OWNER_PASSWORD=${db}`,`DEV_DB_APP_PASSWORD=${app}`,`DEV_REDIS_PASSWORD=${redis}`,
  `MIGRATION_DATABASE_URL=postgresql://attendance_owner:${db}@127.0.0.1:55432/attendance`,
  'RUNTIME_DB_USER=attendance_app',`DATABASE_URL=postgresql://attendance_app:${app}@127.0.0.1:55432/attendance`,
  `REDIS_URL=redis://:${redis}@127.0.0.1:56379/0`,
  `JWT_PRIVATE_KEY=${pem(privateKey,'pkcs8')}`,`JWT_PUBLIC_KEY=${pem(publicKey,'spki')}`,
].join('\n')+'\n';
try {await writeFile(new URL('../.env',import.meta.url),env,{flag:'wx',mode:0o600});console.log('Created backend/.env with local-only credentials.');}
catch(e){if(e.code!=='EEXIST')throw e;console.log('Kept existing backend/.env; no credentials changed.');}

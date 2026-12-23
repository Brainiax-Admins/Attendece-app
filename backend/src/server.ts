import { z } from 'zod';
import { buildApp, makePortalAuth } from './app.js';
import { createPgPortalStore } from './portalStore.js';
import { connectState } from './cache.js';
import { makeTokens,poolFor } from './common.js';
const env=z.object({NODE_ENV:z.enum(['production','development','test']).default('production'),DATABASE_URL:z.url(),REDIS_URL:z.url(),
  JWT_PRIVATE_KEY:z.string().min(1),JWT_PUBLIC_KEY:z.string().min(1),PORT:z.coerce.number().int().min(1).max(65535).default(3000),
  HOST:z.string().default('127.0.0.1'),DATABASE_CA:z.string().optional(),TRUSTED_PROXY_CIDRS:z.string().default(''),
  ALLOWED_ORIGINS:z.string().default(''),PORTAL_SYNC_TOKEN:z.string().min(32).optional(),
  PORTAL_PASSWORD:z.string().min(8).optional(),
  ANDROID_BUILD:z.coerce.number().int().nonnegative().optional(),APK_URL:z.url({protocol:/^https$/}).optional()}).parse(process.env);
process.env.NODE_ENV=env.NODE_ENV;
const tokens=await makeTokens(env.JWT_PRIVATE_KEY,env.JWT_PUBLIC_KEY);
const portalAuth=env.PORTAL_PASSWORD?await makePortalAuth(env.JWT_PRIVATE_KEY,env.JWT_PUBLIC_KEY):undefined;
const pool=poolFor(env.DATABASE_URL,20,env.DATABASE_CA);
const perms=await pool.query(`SELECT has_table_privilege(current_user,'attendance.punch_events','UPDATE,DELETE,TRUNCATE') OR
  has_schema_privilege(current_user,'attendance','CREATE') OR has_database_privilege(current_user,current_database(),'CREATE') AS elevated`);
if(perms.rows[0].elevated) throw Error('DATABASE_URL must use the restricted runtime login, not the migration owner');
const cache=await connectState(env.REDIS_URL);
const app=await buildApp({pool,state:cache.state,tokens,trustedProxies:env.TRUSTED_PROXY_CIDRS,production:env.NODE_ENV==='production',
  logging:true,androidBuild:env.ANDROID_BUILD,apkUrl:env.APK_URL,allowedOrigins:env.ALLOWED_ORIGINS,portalToken:env.PORTAL_SYNC_TOKEN,
  portalPassword:env.PORTAL_PASSWORD,portalAuth,portalStore:env.PORTAL_PASSWORD?createPgPortalStore(pool):undefined});
app.addHook('onClose',async()=>{await Promise.all([pool.end(),cache.close()]);});
let stopping=false;
for(const sig of ['SIGINT','SIGTERM']) process.on(sig,()=>{if(!stopping){stopping=true;void app.close();}});
await app.listen({host:env.HOST,port:env.PORT});

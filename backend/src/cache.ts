import { createClient, type RedisClientType } from 'redis';
import { digest, Fault, nonce } from './common.js';

export const PORTAL_CHANNEL = 'att:portal';

export interface State {
  limit(key:string,max:number,seconds:number):Promise<void>;
  challenge(binding:string,ttl?:number):Promise<string>;
  consume(token:string,binding:string):Promise<boolean>;
  publish(channel:string,message:string):Promise<void>;
  subscribe(channel:string,onMessage:(message:string)=>void):Promise<()=>Promise<void>>;
  ping():Promise<void>;
}
const rateScript=`local v=redis.call('INCR',KEYS[1]); if v==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end; return v`;
const takeScript=`if redis.call('GET',KEYS[1])==ARGV[1] then redis.call('DEL',KEYS[1]); return 1 end; return 0`;

export async function connectState(url:string) {
  if(process.env.NODE_ENV==='production' && new URL(url).protocol!=='rediss:') throw Error('Production Redis requires rediss://');
  const client=createClient({url,disableOfflineQueue:true,socket:{connectTimeout:4000,reconnectStrategy:n=>Math.min(3000,100+n*100)}});
  client.on('error',()=>console.error('Redis connection unavailable'));
  await client.connect();
  const state:State={
    async limit(key,max,seconds) {
      const count=Number(await client.eval(rateScript,{keys:['att:rate:'+digest(key).toString('hex')],arguments:[String(seconds)]}));
      if(count>max) throw new Fault(429,'RATE_LIMITED','Too many requests. Try again shortly.');
    },
    async challenge(binding,ttl=60) {
      const token=nonce();
      await client.set('att:nonce:'+token,binding,{EX:ttl});
      return token;
    },
    async consume(token,binding) {
      return Number(await client.eval(takeScript,{keys:['att:nonce:'+token],arguments:[binding]}))===1;
    },
    async publish(channel,message) {
      await client.publish(channel,message);
    },
    async subscribe(channel,onMessage) {
      const sub=client.duplicate() as RedisClientType;
      sub.on('error',()=>console.error('Redis subscriber unavailable'));
      await sub.connect();
      await sub.subscribe(channel,(message)=>{ onMessage(message); });
      return async()=>{ try { await sub.unsubscribe(channel); await sub.close(); } catch { /* ignore */ } };
    },
    async ping() { await client.ping(); }
  };
  return {state,close:()=>client.close()};
}

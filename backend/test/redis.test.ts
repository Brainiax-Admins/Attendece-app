import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout } from 'node:timers/promises';
import { connectState } from '../src/cache.js';
import { Fault,nonce } from '../src/common.js';

test('Redis enforces challenge TTL, binding and atomic single consumption; rate limit counts concurrent requests',
  {skip:!process.env.TEST_REDIS_URL},async()=>{
    const cache=await connectState(process.env.TEST_REDIS_URL!);
    try {
      const state=cache.state,binding=nonce(),tok=await state.challenge(binding);
      assert.equal(await state.consume(tok,'wrong'),false);
      const results=await Promise.all(Array.from({length:8},()=>state.consume(tok,binding)));
      assert.equal(results.filter(Boolean).length,1);
      const expires=await state.challenge(binding,1);
      await setTimeout(1150);assert.equal(await state.consume(expires,binding),false);
      const key=nonce(),attempts=await Promise.allSettled(Array.from({length:7},()=>state.limit(key,3,10)));
      assert.equal(attempts.filter(x=>x.status==='fulfilled').length,3);
      assert.ok(attempts.every(x=>x.status==='fulfilled' || (x.reason instanceof Fault && x.reason.status===429)));
    } finally {await cache.close();}
});

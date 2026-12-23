import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Fault,digest,type DB } from '../src/common.js';
import { integrityFrom } from '../src/integrity.js';

// Public signed assertion vector from node-app-attest (MIT), test/verifyAssertion.test.js.
// Simulates a previously enrolled verifier key; no Apple signing key or credentials are used.
test('Apple verifies an authentic offline assertion, its payload and monotonic counter',async()=>{
  const pub='-----BEGIN PUBLIC KEY-----\nMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEg69t2YzgcPTLUx8Zgu+rbcikeaEL\n8Ppb+HG0QTIulz8YUB9tgv1pDRruWk87nZC3our56pzIWaqXEbaWyamdzA==\n-----END PUBLIC KEY-----\n';
  const keyId=digest('test-lookup-id').toString('base64');
  const assertion='omlzaWduYXR1cmVYRzBFAiBB8BGAwkmFCg1M5J0mOYEun0SUN1/lse79/7ypG9WiMQIhAIHvqj7eg59B1PMFX1CN4GMGlsgfFtdL30pHCf7G/dNRcWF1dGhlbnRpY2F0b3JEYXRhWCXKPdw7T3iujcFZbHVrHX0mDSMrNms5PzEbrFbQPRA6rEAAAAAB';
  let count=0;
  const db={query:async(sql:string,params:unknown[])=>{
    if(sql.startsWith('SELECT'))return {rows:[{public_key:pub,key_id:keyId,sign_count:count}]};
    assert.ok(sql.startsWith('UPDATE apple_keys'));count=Number(params[1]);return {rows:[]};
  }} as DB;
  const verify=integrityFrom({NODE_ENV:'production',APPLE_TEAM_ID:'V8H6LQ9448',APPLE_BUNDLE_ID:'io.uebelacker.AppAttestExample'});
  const p={platform:'ios' as const,purpose:'punch' as const,deviceId:randomUUID(),
    binding:'{"subject":"Lorem ipsum","message":"Lorem ipsum dolor sit amet, consectetur adipiscing elit."}',
    evidence:{provider:'app_attest',keyId,assertion}};
  await assert.rejects(verify(db,{...p,binding:'wrong binding'}),Fault);assert.equal(count,0);
  await verify(db,p);assert.equal(count,1);
  await assert.rejects(verify(db,p),Fault);
});

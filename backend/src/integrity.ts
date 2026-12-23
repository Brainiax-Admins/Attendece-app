import { GoogleAuth } from 'google-auth-library';
import { verifyAttestation, verifyAssertion } from 'node-app-attest';
import {
  verifyRegistrationResponse,
  verifyAuthenticationResponse,
} from '@simplewebauthn/server';
import cbor from 'cbor';
import { X509Certificate } from 'node:crypto';
import { z } from 'zod';
import { digest, Fault, type DB, type Platform } from './common.js';

export type Proof = {platform:Platform; binding:string; purpose:'register'|'punch'; evidence:unknown; deviceId:string};
export type Integrity = (db:DB,p:Proof)=>Promise<void>;
const denied = ()=>new Fault(403,'ATTESTATION_REJECTED','The app or device integrity proof was not accepted.');
const unavailable = ()=>new Fault(503,'ATTESTATION_UNAVAILABLE','Device verification is unavailable. Try again later.');
const bytes=z.string().min(1).max(60000).base64();
const android=z.object({provider:z.literal('play_integrity'),token:z.string().min(1).max(60000)});
const ios=z.object({provider:z.literal('app_attest'),keyId:bytes,assertion:bytes,attestationObject:bytes.optional()});
const web=z.object({
  provider:z.literal('webauthn'),
  credentialId:z.string().min(16).max(512),
  clientDataJSON:z.string().min(16).max(20000),
  attestationObject:z.string().min(16).max(60000).optional(),
  authenticatorData:z.string().min(16).max(20000).optional(),
  signature:z.string().min(16).max(20000).optional(),
  userHandle:z.string().max(512).nullish(),
});
type Verdict = {requestDetails?:{requestPackageName?:string;requestHash?:string;timestampMillis?:string};
  appIntegrity?:{appRecognitionVerdict?:string;packageName?:string;certificateSha256Digest?:string[]};
  deviceIntegrity?:{deviceRecognitionVerdict?:string[]}};
export function validPlay(v:Verdict,pkg:string,certs:string[],binding:string,now=Date.now()) {
  const r=v.requestDetails,a=v.appIntegrity,t=Number(r?.timestampMillis);
  return r?.requestPackageName===pkg && r.requestHash===digest(binding).toString('base64url') &&
    Number.isFinite(t) && now-t<=120000 && t-now<=5000 && a?.packageName===pkg &&
    a.appRecognitionVerdict==='PLAY_RECOGNIZED' && !!a.certificateSha256Digest?.some(pin=>certs.includes(pin)) &&
    !!v.deviceIntegrity?.deviceRecognitionVerdict?.includes('MEETS_DEVICE_INTEGRITY');
}

function rpSettings(env:NodeJS.ProcessEnv) {
  const rpID=env.WEBAUTHN_RP_ID?.trim();
  const origins=(env.WEBAUTHN_ORIGINS??env.ALLOWED_ORIGINS??'').split(',').map(s=>s.trim()).filter(Boolean);
  if(!rpID || !origins.length) return null;
  return {rpID,origins};
}

export function integrityFrom(env:NodeJS.ProcessEnv):Integrity {
  if(env.ATTESTATION_MODE==='development') {
    if(env.NODE_ENV!=='development' && env.NODE_ENV!=='test') throw Error('Development attestation is forbidden outside explicit development/test');
    return async()=>{};
  }
  if(env.ATTESTATION_MODE && env.ATTESTATION_MODE!=='enforce') throw Error('Unknown ATTESTATION_MODE');
  const google=new GoogleAuth({scopes:['https://www.googleapis.com/auth/playintegrity']});
  const pkg=env.PLAY_PACKAGE_NAME, pins=(env.PLAY_CERT_SHA256??'').split(',').map(p=>p.trim()).filter(Boolean);
  const bundleIdentifier=env.APPLE_BUNDLE_ID,teamIdentifier=env.APPLE_TEAM_ID;
  const rp=rpSettings(env);
  return async(db,p)=>{
    if(p.platform==='web') {
      if(!rp) throw unavailable();
      const e=web.safeParse(p.evidence);
      if(!e.success) throw denied();
      // binding is the server-issued WebAuthn challenge (begin or eligibility nonce).
      const expectedChallenge=p.binding;
      const {rows:[saved]}=await db.query(
        'SELECT credential_id, public_key, sign_count FROM webauthn_credentials WHERE device_id=$1 FOR UPDATE',[p.deviceId]);
      try {
        if(p.purpose==='register') {
          if(!e.data.attestationObject) throw denied();
          const verified=await verifyRegistrationResponse({
            response:{
              id:e.data.credentialId,
              rawId:e.data.credentialId,
              type:'public-key',
              response:{
                clientDataJSON:e.data.clientDataJSON,
                attestationObject:e.data.attestationObject,
              },
              clientExtensionResults:{},
            },
            expectedChallenge,
            expectedOrigin:rp.origins,
            expectedRPID:rp.rpID,
            requireUserVerification:true,
          });
          if(!verified.verified || !verified.registrationInfo) throw denied();
          const info=verified.registrationInfo;
          const publicKey=Buffer.from(info.credential.publicKey).toString('base64');
          if(saved) {
            if(saved.credential_id!==e.data.credentialId) throw denied();
            await db.query('UPDATE webauthn_credentials SET sign_count=$2 WHERE device_id=$1',
              [p.deviceId,info.credential.counter]);
          } else {
            await db.query(
              'INSERT INTO webauthn_credentials(device_id,credential_id,public_key,sign_count) VALUES($1,$2,$3,$4)',
              [p.deviceId,e.data.credentialId,publicKey,info.credential.counter]);
          }
          return;
        }
        if(!saved || saved.credential_id!==e.data.credentialId) throw denied();
        if(!e.data.authenticatorData || !e.data.signature) throw denied();
        const verified=await verifyAuthenticationResponse({
          response:{
            id:e.data.credentialId,
            rawId:e.data.credentialId,
            type:'public-key',
            response:{
              clientDataJSON:e.data.clientDataJSON,
              authenticatorData:e.data.authenticatorData,
              signature:e.data.signature,
              userHandle:e.data.userHandle??undefined,
            },
            clientExtensionResults:{},
          },
          expectedChallenge,
          expectedOrigin:rp.origins,
          expectedRPID:rp.rpID,
          requireUserVerification:true,
          credential:{
            id:saved.credential_id,
            publicKey:Buffer.from(saved.public_key,'base64'),
            counter:Number(saved.sign_count),
          },
        });
        if(!verified.verified || !verified.authenticationInfo) throw denied();
        const next=verified.authenticationInfo.newCounter;
        if(next < Number(saved.sign_count)) throw denied();
        await db.query('UPDATE webauthn_credentials SET sign_count=$2 WHERE device_id=$1',[p.deviceId,next]);
        return;
      } catch(err) {
        if(err instanceof Fault) throw err;
        throw denied();
      }
    }
    if(p.platform==='android') {
      if(!pkg || !pins.length) throw unavailable();
      const e=android.safeParse(p.evidence);
      if(!e.success) throw denied();
      let payload:Verdict|undefined;
      try {
        const client=await google.getClient();
        const r=await client.request<{tokenPayloadExternal?:Verdict}>({
          url:`https://playintegrity.googleapis.com/v1/${encodeURIComponent(pkg)}:decodeIntegrityToken`,method:'POST',
          data:{integrityToken:e.data.token},timeout:4500,retry:false
        });
        payload=r.data.tokenPayloadExternal;
      } catch(error) {
        if((error as {response?:{status:number}}).response?.status===400) throw denied();
        throw unavailable();
      }
      if(!payload || !validPlay(payload,pkg,pins,p.binding)) throw denied();
      return;
    }
    if(!bundleIdentifier || !teamIdentifier) throw unavailable();
    const parsed=ios.safeParse(p.evidence);
    if(!parsed.success) throw denied();
    const e=parsed.data;
    const {rows:[saved]}=await db.query('SELECT public_key,key_id,sign_count FROM apple_keys WHERE device_id=$1 FOR UPDATE',[p.deviceId]);
    let pub:string,signCount:number;
    try {
      if(saved) {
        if(e.keyId!==saved.key_id) throw denied();
        pub=saved.public_key;
      } else {
        if(p.purpose!=='register' || !e.attestationObject) throw denied();
        const attestation=Buffer.from(e.attestationObject,'base64');
        const decoded=cbor.decodeFirstSync(attestation,{max_depth:12,preventDuplicateKeys:true});
        if(decoded?.attStmt?.x5c?.length!==2) throw denied();
        const [leaf,issuer]=decoded.attStmt.x5c.map((x:Buffer)=>new X509Certificate(x)) as X509Certificate[];
        if(leaf.ca || !issuer.ca || !leaf.checkIssued(issuer) ||
          [leaf,issuer].some(cert=>Date.now()<Date.parse(cert.validFrom) || Date.now()>Date.parse(cert.validTo))) throw denied();
        pub=verifyAttestation({attestation,challenge:p.binding,keyId:e.keyId,
          teamIdentifier,bundleIdentifier,allowDevelopmentEnvironment:false}).publicKey;
      }
      const assertion=Buffer.from(e.assertion,'base64');
      const assertionData=cbor.decodeFirstSync(assertion,{max_depth:8,preventDuplicateKeys:true});
      if(!Buffer.isBuffer(assertionData.authenticatorData) || !Buffer.isBuffer(assertionData.signature)) throw denied();
      signCount=verifyAssertion({assertion,payload:p.binding,publicKey:pub,
        teamIdentifier,bundleIdentifier,signCount:Number(saved?.sign_count??0)}).signCount;
      if(!Number.isSafeInteger(signCount) || signCount<=Number(saved?.sign_count??0)) throw denied();
    } catch { throw denied(); }
    if(saved) await db.query('UPDATE apple_keys SET sign_count=$2 WHERE device_id=$1',[p.deviceId,signCount]);
    else await db.query('INSERT INTO apple_keys(device_id,key_id,public_key,sign_count) VALUES($1,$2,$3,$4)',[p.deviceId,e.keyId,pub,signCount]);
  };
}

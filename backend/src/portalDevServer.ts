/**
 * Portal API with mock data — no Postgres or Redis required.
 * Default password: portal-admin (override with PORTAL_PASSWORD).
 */
import { generateKeyPairSync } from 'node:crypto';
import { z } from 'zod';
import { buildPortalApp, makePortalAuth } from './app.js';

const env = z
  .object({
    PORTAL_PASSWORD: z.string().min(8).default('portal-admin'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    HOST: z.string().default('127.0.0.1'),
    ALLOWED_ORIGINS: z.string().default('http://localhost:5174'),
    JWT_PRIVATE_KEY: z.string().optional(),
    JWT_PUBLIC_KEY: z.string().optional(),
  })
  .parse(process.env);

let privatePem = env.JWT_PRIVATE_KEY;
let publicPem = env.JWT_PUBLIC_KEY;
if (!privatePem || !publicPem) {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  privatePem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  publicPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
}

const portalAuth = await makePortalAuth(privatePem, publicPem);
const app = await buildPortalApp({
  portalPassword: env.PORTAL_PASSWORD,
  portalAuth,
  allowedOrigins: env.ALLOWED_ORIGINS,
  logging: true,
});

await app.listen({ host: env.HOST, port: env.PORT });
console.log(`Portal mock API http://${env.HOST}:${env.PORT}  (password from PORTAL_PASSWORD)`);

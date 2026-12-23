# Deploy (free, browser-only)

## Architecture

1. Buy a domain (optional but recommended).
2. Deploy `web/` to **Vercel** and attach the domain.
3. Run `backend/` on **Render**, PostgreSQL on **Supabase**, and Redis on **Upstash**.
4. Set `ALLOWED_ORIGINS` on the API to the Vercel employee and portal origins.
5. Set `VITE_API_BASE_URL=https://your-api.onrender.com/api/v1` when building the web and portal apps.
6. Add the office public IP: `npm run network -- --label Office --cidr x.x.x.x/32`.
7. On Render, set `HOST=0.0.0.0` and `TRUSTED_PROXY_CIDRS` so the API can read the real client IP behind the proxy.

## Security model

- Employees sign in with ID/email + password in the browser.
- Every punch is accepted only if the request’s public IP matches an active `office_networks` CIDR.
- Each phone/PC is locked to the first employee who successfully logs in that attendance day (Karachi date). Only that account may punch in (once); other accounts cannot log in or punch from the same device until the next day.
- Server clock records punch time; the phone clock is ignored.
- Sessions use short-lived access tokens + rotating refresh tokens.

## Not in this product path

- App Store / Play Store / Flutter installs
- Paid Apple Developer account
- Device biometric Keystore / App Attest / Play Integrity

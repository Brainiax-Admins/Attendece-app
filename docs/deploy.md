# Deploy (free, browser-only)

## Architecture

1. Buy a domain (optional but recommended).
2. Deploy `web/` to **Vercel** and attach the domain.
3. Run `backend/` + PostgreSQL + Redis on an **always-on free VM** (Oracle Cloud Always Free is a common choice). Do **not** use sleeping free DBaaS tiers for live punches.
4. Set `ALLOWED_ORIGINS=https://your-domain` on the API.
5. Set `VITE_API_BASE_URL=https://api.your-domain/api/v1` when building the web app.
6. Add the office public IP: `npm run network -- --label Office --cidr x.x.x.x/32`.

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

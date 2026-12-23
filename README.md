# Office Attendance (browser-only)

Employees open a **website URL** on any phone or computer browser. There is **no app store install**, no Flutter SDK, and no paid Apple/Google developer account required. HR uses a separate **admin portal**.

## What you use

| Piece | Tech | Free deploy idea |
|--------|------|------------------|
| Employee UI | React + Vite in `web/` | **Vercel** + your domain |
| Admin portal | React + Vite in `portal/` | Separate Vercel project / subdomain |
| API | Fastify + TypeScript in `backend/` | Always-on free VM (e.g. Oracle Cloud Always Free) |
| Database | PostgreSQL + Redis | Same VM or always-on managed Postgres (not a sleeping free tier) |

Punch security is **server-side office public IP** + login session + one-device-per-day lock. Until Postgres is wired for portal writes, the portal uses an **in-memory mock store**.

## Try the employee UI

```powershell
cd web
npm install
npm run dev
```

Open the printed localhost URL → **Try preview** (sample data, no API needed).

## Try the admin portal (no database required)

Terminal 1 — mock portal API:

```powershell
cd backend
npm install
npm run dev:portal
```

Default password: `portal-admin` (override with `PORTAL_PASSWORD`).

Terminal 2 — portal UI:

```powershell
cd portal
npm install
npm run dev
```

Open http://localhost:5174 and sign in. API base is `portal/.env` → `VITE_API_BASE_URL=http://127.0.0.1:3001/api/v1`.

## Connect employee app to a live API

1. Run the full backend (`backend/README.md`) when Postgres/Redis are ready.
2. Create `web/.env`:

```
VITE_API_BASE_URL=http://127.0.0.1:3000/api/v1
```

3. Set API `ALLOWED_ORIGINS=http://localhost:5173,http://localhost:5174` (add Vercel domains in production).
4. Optional: `PORTAL_PASSWORD=...` on the full API to expose the same portal routes with the mock store until `PgPortalStore` is added.

## Deploy frontend to Vercel

Point a project at this repo. `vercel.json` builds `web/` and serves `web/dist`. Deploy `portal/` as a second project with its own `VITE_API_BASE_URL`.

## Project layout

- `web/` — employee site (login, punch, history, profile)
- `portal/` — HR admin portal (dashboard, employees, shell for more)
- `backend/` — employee API + portal mock/admin routes + sync SSE
- `docs/deploy.md` — hosting notes
- `docs/portal-sync.md` — portal API notes

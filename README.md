# Office Attendance (browser-only)

Employees open a **website URL** on any phone or computer browser. There is **no app store install**, no Flutter SDK, and no paid Apple/Google developer account required. HR uses a separate **admin portal**.

## What you use

| Piece | Tech | Free deploy idea |
|--------|------|------------------|
| Employee UI | React + Vite in `web/` | **Vercel** + your domain |
| Admin portal | React + Vite in `portal/` | Separate Vercel project / subdomain |
| API | Fastify + TypeScript in `backend/` | **Render** |
| Database | PostgreSQL + Redis | **Supabase** + **Upstash** |

Punch security is **server-side office public IP** + login session + one-device-per-day lock. The live API reads and writes portal employees and dashboard rows in PostgreSQL.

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

Open http://localhost:5174 and sign in. For mock mode, API base is `portal/.env` → `VITE_API_BASE_URL=http://127.0.0.1:3001/api/v1`. For live Postgres, run the full API on port 3000 and set `VITE_API_BASE_URL=http://127.0.0.1:3000/api/v1`.

## Connect employee app to a live API

1. Run the full backend (`backend/README.md`) when Postgres/Redis are ready.
2. Create `web/.env`:

```
VITE_API_BASE_URL=http://127.0.0.1:3000/api/v1
```

3. Set API `ALLOWED_ORIGINS=http://localhost:5173,http://localhost:5174` (add Vercel domains in production).
4. Set `PORTAL_PASSWORD=...` on the full API to expose portal routes against Postgres.

## Deploy

1. Push this repo to GitHub.
2. Create a Render web service from `render.yaml` (root `backend/`). Set the secret env vars from `backend/.env.example`.
3. Create two Vercel projects from this repo: Root Directory `web` and Root Directory `portal`. Set `VITE_API_BASE_URL=https://YOUR-RENDER-SERVICE.onrender.com/api/v1` on both.
4. After Vercel gives the two site URLs, set Render `ALLOWED_ORIGINS` to those HTTPS origins.

## Project layout

- `web/` — employee site (login, punch, history, profile)
- `portal/` — HR admin portal (dashboard, employees, shell for more)
- `backend/` — employee API + portal mock/admin routes + sync SSE
- `docs/deploy.md` — hosting notes
- `docs/portal-sync.md` — portal API notes

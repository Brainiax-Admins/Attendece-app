# Portal architecture

The employee app never talks to the admin portal. Both share the API (and later PostgreSQL).

## HR portal (password login)

1. Portal UI (`portal/`) posts the shared password to `POST /api/v1/portal/login`.
2. API returns an 8-hour JWT (`role: portal`, audience `portal-admin`).
3. Dashboard / employees / stream use `Authorization: Bearer <jwt>`.
4. Data currently comes from **`MockPortalStore`** (in-memory). Swap to `PgPortalStore` later via the `PortalStore` interface without redesigning the UI.

Run without Postgres:

```sh
cd backend && npm run dev:portal
cd portal && npm run dev
```

Default password: `portal-admin` (`PORTAL_PASSWORD`).

## Machine sync (optional)

With `PORTAL_SYNC_TOKEN` set on the full API:

1. Employee punch commits in PostgreSQL (append-only `punch_events`).
2. API publishes Redis channel `att:portal` after commit (`type: punch_committed`).
3. External clients may use:
   - SSE `GET /api/v1/portal/events`
   - Catch-up `GET /api/v1/portal/attendance/since?after=ISO`

Office punch IP remains in `office_networks` — add your static public IP when ready (`npm run network`). See [deploy.md](deploy.md).

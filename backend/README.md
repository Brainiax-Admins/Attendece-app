# Employee attendance API (browser)

Node 22.12+ / TypeScript / Fastify, PostgreSQL 15+ and Redis.

Employees use the React site in `../web`. Punches are allowed only from configured office public IPs. Each phone/PC may be used by **one employee account per day** (lock starts at first successful login). That account may punch in once; other accounts cannot log in or punch in from the same device until the next day. There is no native app / device attestation requirement in this path.

## Run locally

```sh
npm ci
npm run setup:dev
docker compose up -d --wait
npm run migrate
npm run provision -- --code E001 --name "Ayesha Khan" --email ayesha@example.test --department Operations
npm run network -- --label "Local API tests" --cidr 127.0.0.1/32
npm run dev
```

Set `ALLOWED_ORIGINS=http://localhost:5173` (or leave empty in development to allow localhost origins).

Add the real office static IP later:

```sh
npm run network -- --label "Office" --cidr YOUR.PUBLIC.IP/32
```

## Admin portal API (mock, no Postgres)

```sh
npm run dev:portal
```

Listens on port **3001** by default. Password: `PORTAL_PASSWORD` (default `portal-admin`).

Routes (Bearer portal JWT after login):

- `POST /api/v1/portal/login`
- `GET /api/v1/portal/me`
- `GET /api/v1/portal/dashboard?date=YYYY-MM-DD`
- `GET /api/v1/portal/employees`
- `POST /api/v1/portal/employees`
- `GET /api/v1/portal/stream` (SSE)

On the full API, set `PORTAL_PASSWORD` to enable the same admin routes (still mock store until Postgres portal store is wired). Allow `http://localhost:5174` in `ALLOWED_ORIGINS`.

## Portal sync (machine token)

With `PORTAL_SYNC_TOKEN` set:

- `GET /api/v1/portal/events` (SSE)
- `GET /api/v1/portal/attendance/since?after=ISO`

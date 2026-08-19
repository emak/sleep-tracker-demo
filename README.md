# sleep-tracker

A first-shot sleep monitoring application. Web dashboard with a REST API backend
for manually logging sleep sessions, viewing weekly trends, and exporting/deleting
your data.

This is an MVP / "first shot" — see [What's deferred](#whats-deferred) below for
the gap between this and a real product.

## Architecture

```
sleep-tracker/
├── backend/    Node + Express + TypeScript + node:sqlite + JWT auth
└── frontend/   Next.js (App Router) + TypeScript + Tailwind + Recharts
```

The backend persists to a local SQLite file (`backend/sleep.db`). No external
services required — you can run the whole stack locally with two terminals.

## Quick start

Requires Node 22.5+ (uses the built-in `node:sqlite` module — no native compile step).

```bash
# Install dependencies for both packages
cd backend && npm install
cd ../frontend && npm install

# Terminal 1: run the API on http://localhost:4000
cd backend && npm run dev

# Terminal 2: run the web app on http://localhost:3000
cd frontend && npm run dev
```

Open http://localhost:3000, register an account, and log a sleep session.

## Tests

Both packages use [Vitest](https://vitest.dev). The backend suite exercises the
API through supertest against a throwaway SQLite file (`DB_PATH` is pointed at a
temp directory), so it needs no running server.

```bash
cd backend  && npm test   # or: npm run test:coverage
cd frontend && npm test   # or: npm run test:coverage
```

`backend/npm run typecheck:test` type-checks the test sources, which live
outside the `src` rootDir used by the build.

## Configuration

Backend (`backend/.env`, optional — defaults work for local dev):

```
PORT=4000
JWT_SECRET=change-me-in-production
DB_PATH=./sleep.db
CORS_ORIGIN=http://localhost:3000
```

Frontend (`frontend/.env.local`, optional):

```
NEXT_PUBLIC_API_URL=http://localhost:4000
```

## API surface

| Method | Path                  | Auth | Purpose                           |
|--------|-----------------------|------|-----------------------------------|
| POST   | `/auth/register`      | no   | Create account                    |
| POST   | `/auth/login`         | no   | Get JWT                           |
| GET    | `/sessions`           | yes  | List sleep sessions               |
| POST   | `/sessions`           | yes  | Create sleep session              |
| GET    | `/sessions/:id`       | yes  | Get one session                   |
| DELETE | `/sessions/:id`       | yes  | Delete one session                |
| GET    | `/summary`            | yes  | Last 14 days of daily summary     |
| GET    | `/account/export`     | yes  | Download all your data as JSON    |
| DELETE | `/account`            | yes  | Permanently delete your account   |

## Data model

```
users
  id, email (unique), password_hash, timezone, created_at, deleted_at

sleep_sessions
  id, user_id, started_at, ended_at, quality_rating (1-5), notes,
  source (manual|healthkit|health_connect), created_at
```

All timestamps stored as ISO 8601 UTC strings. Daily summaries are computed
on the fly from `sleep_sessions` (no materialized view at this scale).

## Privacy notes

Sleep data is health data. Even at MVP scope, this build:

- Hashes passwords with bcrypt (10 rounds).
- Scopes every query by `user_id` — users can never see each other's data.
- Exposes a one-click data export endpoint (`GET /account/export`).
- Exposes a one-click account deletion endpoint (`DELETE /account`) that hard-deletes the user row and cascades to sessions.
- Stores nothing in third-party analytics.

## What's deferred

Things a real product would need that are NOT in this first shot:

- **httpOnly cookie auth.** JWT is currently stored in `localStorage` for
  simplicity — vulnerable to XSS. Production should use httpOnly + Secure
  + SameSite cookies set by the backend.
- **Email verification + password reset.** No SMTP integration.
- **Rate limiting.** No protection against brute-force login attempts.
- **HTTPS / TLS.** Local dev only.
- **Mobile client.** Web only — see plan for the React Native client.
- **Sensor-based sleep detection.** All entries are manual; the original plan
  calls for HealthKit / Health Connect read integration in phase 2.
- **Privacy policy & ToS.** Required before public launch.
- **Audit logging.** No record of who accessed what.
- **Encrypted-at-rest database.** SQLite file is plain on disk.
- **Soft delete + grace period.** Account deletion is immediate and irreversible.

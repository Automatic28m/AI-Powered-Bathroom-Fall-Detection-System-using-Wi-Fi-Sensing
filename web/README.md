# web — FallWatch. Next.js App

Web app and API for **FallWatch.**, a bathroom fall detection system that uses Wi-Fi CSI, with no cameras
and no wearables (Project C2, 1/2569). Admins manage accounts, houses, bathrooms and watchers and see every
fall live. Users see their own house and choose which bathrooms send them email alerts.

```
ESP32 Tx ~~Wi-Fi~~> ESP32 Rx ─serial─> Pi gateway ─UDP─> AI service (DAPD + VLM) ─> PostgreSQL ─> this web app + email
```

**Owner:** พลกฤต สมทรง · **Team:** พัลลภ บุญเหลือ (AI, deployment), ศักดา เบ้าคำ (IoT) · **Advisors:** ดร.พชร ศรีมุกข์, ดร.อนุรักษ์ พรหมโคตร
Docs: [`PRD`](../docs/PRD.md) · [`Design`](../docs/Design.md) · [`Schedule`](../docs/Schedule.md) · [`GIT_FLOW`](../docs/GIT_FLOW.md) · [`CONVENTIONS`](../docs/CONVENTIONS.md) · [`DesignSystem`](../docs/DesignSystem.md) · [`Wireframes`](../docs/Wireframes.md) · [**`WebProgress`**](../docs/WebProgress.md) (full progress and test log)

## Status (2026-12-01)

| Week    | Task (Schedule.md §2, พลกฤต)                                                   | Status                                                                     |
| ------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| W1–W2   | `GIT_FLOW.md`, `CONVENTIONS.md`, repo setup, `DesignSystem.md`, wireframes     | ✅ Done                                                                    |
| W2–W3   | Prisma schema + migrations → M2                                                | ✅ Done. `0002` + `0003` wait for review by พัลลภ, then M2 is frozen        |
| W3–W7   | Login, roles, accounts, houses, bathrooms, baselines, watchers (WA-1 to WA-15) | ✅ Done, committed. M5 once the PR is merged                               |
| W8–W10  | Fall dashboard, history, chart, heatmap, SSE live updates (WA-16)              | ✅ Done on fake fall data, not committed yet                               |
| W9–W10  | User pages (WU-1 to WU-4)                                                      | ✅ Done, not committed yet                                                 |
| W10     | Audit log page (WA-17)                                                         | ✅ Done, committed                                                         |
| W10–W11 | Test plan + web testing                                                        | 🟡 `npm run test:e2e`: 112/112 pass; the test plan document is not written |
| W1–W15  | Report chapters                                                                | 🟡 Chapter 1 done; chapter 2 overdue; chapters 3–5 to do                   |
| W13–W15 | Slides                                                                         | ⬜ Not due yet                                                             |

Every web requirement in the PRD is built. The fall data is fake until ai-service writes real `fall_events`
(see [Fake falls](#fake-falls-for-testing)); the web needs no change when it does. Email alerts (WU-5) are sent by ai-service.

## Stack

Next.js 15.5 (App Router, JavaScript + JSDoc) · Better Auth 1.7 · Prisma 6.19 + PostgreSQL 16 · zod 4 ·
Tailwind CSS + Sedap template (MIT) · Recharts · SSE over PostgreSQL `LISTEN/NOTIFY` (`pg`)

| Folder        | What                                                                                 |
| ------------- | ------------------------------------------------------------------------------------ |
| `app/admin/`  | Admin pages: dashboard, falls, accounts, houses, bathrooms, watchers, audit-log      |
| `app/home/`   | User pages: my house, alerts                                                         |
| `app/api/`    | JSON API (Design.md §6.2) + `events/stream` (SSE). Every route checks login and role |
| `components/` | UI; `falls/` holds the SSE provider, alert banner, dashboard and heatmap modal       |
| `lib/`        | Auth, session, API helpers, audit, validators (zod), fall stream                     |
| `prisma/`     | `schema.prisma`, migrations, seeds and test-data scripts                             |
| `tests/`      | `e2e.mjs`, the end-to-end test (`npm run test:e2e`)                                  |

## How to run

Needs Node.js 20+ and Docker Desktop.

```bash
npm install
cp .env.example .env                 # then fill it in, see below
docker run -d --name fallwatch-db -p 5432:5432 \
  -e POSTGRES_USER=user -e POSTGRES_PASSWORD=password -e POSTGRES_DB=fallwatch postgres:16
npx prisma migrate dev               # tables
npx prisma db seed                   # default settings + first admin from SEED_ADMIN_*
npm run db:seed:test                 # test accounts, test house and fake falls (local only)
npm run dev                          # → http://localhost:3000
```

After a restart: open Docker Desktop, `docker start fallwatch-db`, then `npm run dev`. Stop with Ctrl+C.
Don't run `npm run build` while `npm run dev` is running: they share `.next/`. If you see
`Cannot find module './...js'`, stop the server, delete `.next/` and start again.

| Role  | Username    | Password    | Lands on |
| ----- | ----------- | ----------- | -------- |
| Admin | `testadmin` | `123456789` | `/admin` |
| User  | `testuser`  | `123456789` | `/home`  |

Log in with the username or the email (`testadmin@fallwatch.local`). Five wrong tries lock login for a minute.
The test accounts are for local development only: the script refuses to run with `NODE_ENV=production`.

### Fake falls for testing

`npm run db:seed:test` makes 15 fake falls over the last 7 days, with heatmap-like PNGs in
`DATA_DIR/heatmaps/`. `npm run db:fall:test` adds one fall **now**: keep `/admin` or `/home` open to see the red
banner arrive live. Fake rows have `model_version = 'test-seed'` and are the only rows these scripts remove.

**End-to-end test:** with the app running and the test accounts seeded, `npm run test:e2e` runs 112 checks
(WU-1 to WU-4, WA-1 to WA-17, roles, SSE, security) and removes everything it creates. It locks login for a minute at the end.

## Environment variables (`.env`)

| Variable              | Value                                                                      |
| --------------------- | -------------------------------------------------------------------------- |
| `DATABASE_URL`        | `postgresql://user:password@localhost:5432/fallwatch`                      |
| `BETTER_AUTH_SECRET`  | Random, 32+ characters (`openssl rand -hex 32`)                            |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` locally; the public HTTPS URL on the server        |
| `DATA_DIR`            | `./data` on Windows; `/data` (volume shared with ai-service) on the server |
| `SEED_ADMIN_*`        | Username, password, email (+ optional full name, phone) of the first admin |

## Rules

Branch off `develop`, Conventional Commits (`feat(web): ...`), PR into `develop` ([`GIT_FLOW.md`](../docs/GIT_FLOW.md)).
Changes to `prisma/` need พัลลภ + พลกฤต. Run `npm run lint` and `npm run format` before committing. Check the role
on the server in every route, validate input with zod, and write an `audit_logs` row in the same transaction as each change.

**Credits:** UI adapted from the **Sedap** template, © 2026 Hummingbird UI, distributed by ThemeWagon (MIT). The free
version requires credit, so the ThemeWagon link in the sidebar and login page must stay. License: [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

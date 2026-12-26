# web — FallSense Next.js App

Web app and API for **FallSense**, a bathroom fall detection system that uses Wi-Fi CSI, with no cameras
and no wearables (Project C2, 1/2569). Admins manage accounts, houses, bathrooms and watchers and see every
fall live. Users see their own house and choose which bathrooms send them email alerts.

```
ESP32 Tx ~~Wi-Fi~~> ESP32 Rx ─serial─> Pi gateway ─UDP─> AI service (DAPD + VLM) ─> PostgreSQL ─> this web app + email
```

**Owner:** พลกฤต สมทรง · **Team:** พัลลภ บุญเหลือ (AI, deployment), ศักดา เบ้าคำ (IoT) · **Advisors:** ดร.พชร ศรีมุกข์, ดร.อนุรักษ์ พรหมโคตร
Docs: [`PRD`](../docs/PRD.md) · [`Design`](../docs/Design.md) · [`Schedule`](../docs/Schedule.md) · [`GIT_FLOW`](../docs/GIT_FLOW.md) · [`CONVENTIONS`](../docs/CONVENTIONS.md) · [`DesignSystem`](../docs/DesignSystem.md) · [`Wireframes`](../docs/Wireframes.md) · [`ScopeChecklist`](../docs/ScopeChecklist.md)

## Status (2026-12-10)

| Week    | Task (Schedule.md §2, พลกฤต)                                                   | Status                                                                  |
| ------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| W1–W2   | `GIT_FLOW.md`, `CONVENTIONS.md`, repo setup, `DesignSystem.md`, wireframes     | ✅ Done; product renamed **FallWatch → FallSense** (2026-12-10)         |
| W2–W3   | Prisma schema + migrations → M2                                                | ✅ Done. `0002` + `0003` wait for review by พัลลภ, then M2 is frozen     |
| W3–W7   | Login, roles, accounts, houses, bathrooms, baselines, watchers (WA-1 to WA-15) | ✅ Done. M5 once the PR is merged                                       |
| W8–W10  | Fall dashboard, history, chart, heatmap, SSE live updates (WA-16)              | ✅ Done on fake fall data; status cards, alarm sound, 7/14/30-day chart |
| W9–W10  | User pages (WU-1 to WU-4)                                                      | ✅ Done (`7ae4272`)                                                     |
| W10     | Audit log page (WA-17)                                                         | ✅ Done                                                                 |
| W10–W11 | Test plan + web testing                                                        | 🟡 `npm run test:e2e`: 113/113 pass (2026-12-12); test plan not written |
| W1–W15  | Report chapters                                                                | 🟡 Chapter 1 done; chapter 2 overdue; chapters 3–5 to do                |
| W13–W15 | Slides                                                                         | ⬜ Not due yet                                                          |

Every web requirement in the PRD is built on `docs/web-design-system`. Fall data is fake until ai-service
writes real `fall_events` ([Fake falls](#fake-falls-for-testing)); the web needs no change then. Emails (WU-5) come from ai-service.
Scope against chapter 1 §1.3: [`ScopeChecklist.md`](../docs/ScopeChecklist.md).

**Changed on 2026-12-10 (not committed yet):**

- Name: **FallSense** in the UI, docs, gateway and infra. Technical names (`fallwatch` database, Docker project,
  `fallwatch-theme` key) stay as they are.
- Admin dashboard: a status card per bathroom (latest fall, falls in the chosen period, calibration status), fed by `bathrooms` in `/api/stats/falls`.
- Fall alerts: alarm sound (on/off in the top bar), desktop notification and a flashing tab title on top of the red banner ([`lib/alert-effects.js`](lib/alert-effects.js)).
- Heatmap modal: full-screen view with zoom, and a confidence bar.
- UI: toast messages that can be closed, skeletons while pages and tables load, 404 page (`app/not-found.js`) and error page (`app/error.js`).
- Bathrooms list: "date added" shows the time as well (scope §1.3.6).
- Validation: names and addresses that arrive as `????` (Thai sent from a non-UTF-8 terminal) are refused with 400 (`textSchema` in `lib/validators/common.js`).

**Changed on 2026-12-20 (not committed yet):**

- Users edit their own profile and password (`/home/profile`), and mark each fall as real or a false alarm, with a note. This adds the table `fall_reviews`: run `npx prisma migrate dev` (migration `0004`, to be reviewed by พัลลภ). False alarms leave the counts and the matrix, not the history.
- First aid guide (`/home/first-aid`), linked from the red banner. Alarm settings per device (`/home/alerts`): sound, volume, ring until acknowledged.
- Falls by day and time: 7 days × 4 parts of the day (was 8 three-hour slots), over 7/14/30 days. On the admin dashboard it comes after the falls-per-day bar chart (the chart in the scope, WA-16; 7 days first).
- Phones: tables become cards (`.card-table` in `app/globals.css`), users get a bottom menu.
- Accounts: admins edit a user's name, phone, email and address, and set a new password for a user who forgot theirs (logs the user out everywhere). User accounts only.
- Fall history: CSV file and a printable report (`/admin/falls/report`, print → save as PDF), both with the filters of the page. `&real=1` leaves out test and simulated falls: use it for any number that goes into the thesis.
- Bathrooms page: Tx/Rx device status (green / yellow / red) and a 3D room per bathroom. **Mock data** made in the browser ([`lib/mock-devices.js`](lib/mock-devices.js)) until the gateway reports device status.
- Demo button "จำลองการล้ม" on the admin dashboard, only with `ALLOW_FALL_SIMULATION=1`. Test and simulated falls carry a "ข้อมูลทดสอบ" badge everywhere.

**Next:** (1) Run `npm run test:e2e`, commit the changes above and open a PR into `develop`. (2) Agree with พัลลภ on
relative `heatmap_path`, the `result` JSON, `alerts_enabled` and `NOTIFY baseline_changed`. (3) Chapter 2 (overdue), test plan, chapter 3.

## Stack

Next.js 15.5 (App Router, JavaScript + JSDoc) · Better Auth 1.7 · Prisma 6.19 + PostgreSQL 16 · zod 4 ·
Tailwind CSS (light/dark theme, [`DesignSystem.md`](../docs/DesignSystem.md)) · SSE over PostgreSQL `LISTEN/NOTIFY` (`pg`)

| Folder        | What                                                                                                  |
| ------------- | ----------------------------------------------------------------------------------------------------- |
| `app/admin/`  | Admin pages: dashboard, falls, accounts, houses, bathrooms, watchers, audit-log                       |
| `app/home/`   | User pages: my house, alerts, first aid, own account                                                  |
| `app/api/`    | JSON API (Design.md §6.2) + `events/stream` (SSE). Every route checks login and role                  |
| `components/` | UI; `falls/` holds the SSE provider, alert banner, dashboard, bathroom status cards and heatmap modal |
| `lib/`        | Auth, session, API helpers, audit, validators (zod), fall stream, alert sound/notifications           |
| `prisma/`     | `schema.prisma`, migrations, seeds and test-data scripts                                              |
| `tests/`      | `e2e.mjs` (`npm run test:e2e`, APIs) and `screen.mjs` (`npm run test:screen`, what the pages show)    |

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
Don't run `npm run build` while `npm run dev` is running (they share `.next/`). On `Cannot find module './...js'`, stop, delete `.next/`, start again.

| Role  | Username    | Password    | Lands on |
| ----- | ----------- | ----------- | -------- |
| Admin | `testadmin` | `123456789` | `/admin` |
| User  | `testuser`  | `123456789` | `/home`  |

Username or email (`testadmin@fallwatch.local`) both work; 5 wrong tries lock login for a minute. Local development only.

### Fake falls for testing

`npm run db:seed:test` makes 55 fake falls over the last 88 days (15 of them in the last 7 days), with heatmap-like PNGs in
`DATA_DIR/heatmaps/`. `npm run db:fall:test` adds one fall **now**: keep `/admin` or `/home` open to see the red
banner arrive live. Fake rows have `model_version = 'test-seed'` and are the only rows these scripts remove.

With `ALLOW_FALL_SIMULATION=1` the admin dashboard has a button that does the same for any bathroom
(`model_version = 'simulated'`), and removes those rows again. To the rest of the system such a fall is real: if
`python -m service.alerts watch` is running, the watchers get real emails, and a real fall in the same bathroom within
the next 60 s (`ALERT_COOLDOWN_S`) sends no email. Keep it off on the real server, except for a demo, and remove the simulated falls before turning it off.

**Screen test:** `npm run test:screen` opens the pages in Edge or Chrome and checks that the items of the project scope are shown. Run it before the end-to-end test, which locks login for a minute. CI does not run it yet.

**End-to-end test:** with the app running and the test accounts seeded, `npm run test:e2e` runs 158 checks
(WU-1 to WU-4, WA-1 to WA-17, fall reviews, own profile and password, account editing, export, demo button, roles, SSE, security) and removes everything it creates. It waits up to a minute when it reaches the login limit, and locks login for a minute at the end.

## On the server

The edge server runs Ubuntu with rootless Docker, and our host ports are 8100–8199 ([`Design.md`](../docs/Design.md) §9).
The commands above are for local development. On the server the web app is published on `127.0.0.1:8100`
(public at `https://aiotserver.tail8b4adf.ts.net:8443`) and PostgreSQL on `127.0.0.1:8132`.
The deployment files are in [`infra/`](../infra). On the server, copy `infra/.env.example` to `infra/.env`, fill it in,
then run from `infra/`:

```bash
docker compose up -d --wait postgres
docker compose run --rm tools        # creates the tables and the first admin
docker compose up -d --build web
```

After pulling new code that has database migrations, build the tools image again first: `docker compose build tools`.

## Environment variables (`.env`)

| Variable                | Value                                                                      |
| ----------------------- | -------------------------------------------------------------------------- |
| `DATABASE_URL`          | `postgresql://user:password@localhost:5432/fallwatch`                      |
| `BETTER_AUTH_SECRET`    | Random, 32+ characters (`openssl rand -hex 32`)                            |
| `NEXT_PUBLIC_APP_URL`   | `http://localhost:3000` locally; the public HTTPS URL on the server        |
| `DATA_DIR`              | `./data` on Windows; `/data` (volume shared with ai-service) on the server |
| `ALLOW_FALL_SIMULATION` | `1` shows the demo button; leave it out on the server                      |
| `SEED_ADMIN_*`          | Username, password, email (+ optional full name, phone) of the first admin |

## Rules

Branch off `develop`, Conventional Commits (`feat(web): ...`), PR into `develop` ([`GIT_FLOW.md`](../docs/GIT_FLOW.md)).
Changes to `prisma/` need พัลลภ + พลกฤต. Run `npm run lint` and `npm run format` before committing. Check the role
on the server in every route, validate input with zod, and write an `audit_logs` row in the same transaction as each change.

**CI** ([`.github/workflows/web-ci.yml`](../.github/workflows/web-ci.yml)) runs on every PR and on pushes to `develop`/`main`
that touch `web/`: ESLint, `prettier --check`, `prisma validate` and `npm run build`, then the end-to-end test against a
fresh PostgreSQL 16 (migrate, seed, `npm start`, `npm run test:e2e`). A red check means the PR should not be merged.

**Credits:** UI adapted from the **Sedap** template, © 2026 Hummingbird UI, distributed by ThemeWagon (MIT). The MIT
copyright notice is kept in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

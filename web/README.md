# web — FallWatch. Next.js App

The web app and API for **FallWatch.**, the bathroom fall detection system that uses Wi-Fi CSI
(ระบบตรวจจับการล้มอัจฉริยะด้วยปัญญาประดิษฐ์จากคลื่นไวไฟ, Project C2, 1/2569).
Admins manage accounts, houses, bathrooms and watchers. Users see their house and get email alerts when a fall happens.

**Owner:** พลกฤต สมทรง

## About the project

Real-time bathroom fall detection with no cameras and no wearables. Two ESP32 boards measure Wi-Fi
Channel State Information (CSI) across the room. A server turns it into DAPD heatmaps, and a Vision
Language Model decides between "normal" and "fall". This web app shows the status live and emails
caregivers when someone falls.

```
ESP32 Tx ~~Wi-Fi~~> ESP32 Rx ─serial─> Pi gateway ─UDP─> AI service (DAPD + VLM) ─> PostgreSQL ─> Next.js web + email
```

See [`System Diagram.png`](../System%20Diagram.png) and [`docs/Design.md`](../docs/Design.md) for the full design.

| Folder                      | What                                        | Owner |
| --------------------------- | ------------------------------------------- | ----- |
| [`firmware/`](../firmware/) | ESP32 Tx/Rx CSI firmware + host check tools | ศักดา  |
| `gateway/`                  | Pi Zero 2 W: serial → UDP                   | ศักดา  |
| `ai/`                       | AI service (ingest, DAPD, VLM) + training   | พัลลภ  |
| [`web/`](./)                | Next.js web app + API, Prisma schema        | พลกฤต |
| `infra/`                    | Docker Compose, Cloudflare Tunnel, WSL2     | พัลลภ  |
| [`docs/`](../docs/)         | PRD, design, conventions, schedule          | all   |

| Doc                                          | What it covers                                        |
| -------------------------------------------- | ----------------------------------------------------- |
| [`PRD.md`](../docs/PRD.md)                   | Requirements and feature IDs (WA-\*, WU-\*)           |
| [`Design.md`](../docs/Design.md)             | Architecture, database, interfaces, deployment        |
| [`Schedule.md`](../docs/Schedule.md)         | Week-by-week plan and milestones                      |
| [`GIT_FLOW.md`](../docs/GIT_FLOW.md)         | Branches, commits, pull requests                      |
| [`CONVENTIONS.md`](../docs/CONVENTIONS.md)   | Code style for C, Python, JavaScript and the database |
| [`DesignSystem.md`](../docs/DesignSystem.md) | Colors, type and components for the web UI            |
| [`Wireframes.md`](../docs/Wireframes.md)     | Layout of every web page                              |
| [`Contract.md`](../docs/Contract.md)         | Team, roles and how we work                           |

**Team:** พัลลภ บุญเหลือ (AI, AI service, deployment), ศักดา เบ้าคำ (IoT: hardware, firmware, gateway),
พลกฤต สมทรง (web app, documentation). **Advisors:** ดร.พชร ศรีมุกข์, ดร.อนุรักษ์ พรหมโคตร

**Contributing:** branch off `develop`, commit with Conventional Commits (`feat(web): ...`), and open a PR
into `develop` using the template in `.github/` ([`GIT_FLOW.md`](../docs/GIT_FLOW.md)). Changes to
`web/prisma/` need พัลลภ + พลกฤต.

## Progress

Plan from [`docs/Schedule.md`](../docs/Schedule.md) §2 (พลกฤต: web app + docs).
**W1–W7 are done and waiting for the PR into `develop` (→ M2 + M5).** Started early, not waiting on ai-service: the audit log page (WA-17, W10), done and tested but not committed yet.

| Week    | Task                                                                              | Status                                                                                                                                                         |
| ------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| W1      | `GIT_FLOW.md`, `CONVENTIONS.md`, repo setup                                       | ✅ Done. This README (now the project README; the root one was removed), `web/.editorconfig`, `web/.gitattributes` and the PR template, waiting for PR review. |
| W1–W2   | `DesignSystem.md` + wireframes of the main pages                                  | ✅ Done                                                                                                                                                        |
| W2–W3   | Prisma schema + migrations → **M2**                                               | ✅ `0001_init` merged into `develop` (PR #4). `0002_auth_serial_ids` + `0003_watcher_and_baseline_indexes` waiting for review by พัลลภ → then M2 is frozen.     |
| W3–W5   | Next.js setup, Better Auth (login, roles), accounts pages (WA-1 to WA-5)          | ✅ Done and tested end to end. Waiting for PR review.                                                                                                          |
| W5–W7   | Houses, bathrooms, baseline upload, watchers (WA-6 to WA-15) + audit logging → M5 | ✅ Done and tested end to end (42/42). M5 once it's merged.                                                                                                    |
| W8–W10  | Fall dashboard, history, chart, heatmap view, SSE (WA-16)                         | ⬜ Not started                                                                                                                                                 |
| W9–W10  | User pages (WU-1 to WU-4)                                                         | ⬜ Not started                                                                                                                                                 |
| W10     | Audit log page (WA-17)                                                            | ✅ Done early and tested end to end (24/24). Not committed yet.                                                                                                |
| W10–W11 | Test plan + web testing                                                           | ⬜ Not started                                                                                                                                                 |

### What's done

**W1: repo setup and team docs**

- [`GIT_FLOW.md`](../docs/GIT_FLOW.md) and [`CONVENTIONS.md`](../docs/CONVENTIONS.md) are written. The code follows them, and TODOs are written as `TODO(name): ...`.
- `GIT_FLOW.md` now matches how the repo really works: feature branches start from and merge into **`develop`** (the default branch). `main` only gets `develop` at milestones, and milestone tags go on `main`.
- Config lives inside each folder, not at the repo root. `web/` has `.editorconfig` (UTF-8, LF, 2 spaces), `.gitattributes` (LF on every OS) and `.gitignore`. `firmware/` keeps its own `.gitignore`. Only `.github/pull_request_template.md` stays at the root, because GitHub reads it from there.
- Prettier, ESLint and `jsconfig.json` (the `@/` import path) are set up.

**W1–W2: design**

- [`DesignSystem.md`](../docs/DesignSystem.md) covers colors, fonts (Noto Sans Thai, Barlow, Poppins), layout, buttons, badges, stat cards, tables and the fall alert banner. It's adapted from the **Sedap** template (MIT), which sits in `sedap/` for reference and isn't committed.
- [`Wireframes.md`](../docs/Wireframes.md) has a layout for every page: login, admin dashboard, accounts, houses, bathrooms, watchers, audit log, user home, alert settings and the heatmap modal.

**W2–W3: database (M2)**

- [`prisma/schema.prisma`](prisma/schema.prisma) has all 9 tables from [`Design.md`](../docs/Design.md) §5.1: `accounts`, `houses`, `bathrooms`, `baselines`, `bathroom_watchers`, `fall_events`, `alert_deliveries`, `audit_logs` and `settings`. It also has the Better Auth tables `sessions`, `auth_accounts` and `verifications`.
- [`prisma/migrations/0001_init`](prisma/migrations/0001_init/migration.sql) creates the tables, the indexes on `fall_events(bathroom_id, detected_at DESC)` and `audit_logs(created_at DESC)`, and the `pg_notify('fall_events', id)` trigger used for real-time updates (SSE).
- [`prisma/seed.mjs`](prisma/seed.mjs) adds the default settings: `window_s`, `hop_s`, `confidence_threshold`, `cooldown_s` and `recalibration_months` = 6.
- Differences from the first draft of `Design.md` §5.1 (Design.md is now updated to match):
  - Passwords are hashed by Better Auth and stored in `auth_accounts.password`, not in `accounts`.
  - An admin can delete another admin (WA-2). `audit_logs.actor_id` and `baselines.uploaded_by` become NULL instead of blocking the delete, and each audit row keeps `details.actorUsername`.
  - Calibration status isn't stored. It's worked out from `last_calibrated_at` + `recalibration_months` (WA-11).

**W3–W5: login, roles and accounts**

- **Next.js setup:** Next.js 15.5.29 (was 15.1.0, which has a known middleware auth-bypass bug), Better Auth 1.7.21, zod 4 and Prisma 6.19.3, all pinned to exact versions.
- **Better Auth** ([`lib/auth.js`](lib/auth.js)) is mapped onto our tables (`accounts`, `auth_accounts`, `sessions`, `verifications`) with numeric IDs.
  - Login works with a username or an email (WU-1), with a show/hide password button (Wireframes.md §1).
  - Public sign-up is off.
  - Login is rate-limited to 5 tries per minute (Design.md §10).
  - A turned-off account can't log in (WA-5).
- **Roles:**
  - [`middleware.js`](middleware.js) sends anyone without a session to `/login`.
  - The real check runs on the server in every layout and API route ([`lib/session.js`](lib/session.js)).
  - Admins land on `/admin`, users on `/home`, and each role is sent back if it opens the other's pages.
  - There's a logout button in the topbar.
- **Accounts API**: `GET`/`POST /api/accounts` and `PATCH`/`DELETE /api/accounts/:id` (Design.md §6.2).
  - Errors use one JSON shape ([`lib/api.js`](lib/api.js)), and every input is validated with zod ([`lib/validators/account.js`](lib/validators/account.js)).
  - Every change writes an `audit_logs` row in the same transaction ([`lib/audit.js`](lib/audit.js)).
- **Accounts page** `/admin/accounts` (Wireframes.md §3):

  | PRD  | What you can do                                                                                                                         |
  | ---- | --------------------------------------------------------------------------------------------------------------------------------------- |
  | WA-1 | "+ เพิ่ม Admin": username, password, full name, phone, email                                                                              |
  | WA-2 | Delete another admin. There's no delete button on your own row, and the API refuses with 403. History stays in the audit log.           |
  | WA-3 | "+ เพิ่ม User": the same fields plus an address                                                                                           |
  | WA-4 | Table of username, email, role, linked house, bathrooms watched, date added and status. Has search, a role filter and 20 rows per page. |
  | WA-5 | On/off switch for user accounts. Turning one off logs that user out everywhere.                                                         |

- **First admin:** `npx prisma db seed` creates it from the `SEED_ADMIN_*` variables, but only when no admin exists yet.
- **Migration [`0002_auth_serial_ids`](prisma/migrations/0002_auth_serial_ids/migration.sql):** the 3 Better Auth tables now use `SERIAL` IDs, and `schema.prisma` matches (`prisma migrate diff` shows no drift). Better Auth's numeric-ID mode applies to every auth table, so text IDs would break login. The IDs are internal to Better Auth and Python never reads these tables. Applying it logs everyone out once. **พัลลภ needs to review this (it's in `prisma/`).**
- **Migration [`0003_watcher_and_baseline_indexes`](prisma/migrations/0003_watcher_and_baseline_indexes/migration.sql)** (from the M2 schema review):
  - an index on `bathroom_watchers(bathroom_id)`, because ai-service asks "who watches this bathroom?" on every fall and the primary key starts with `account_id`;
  - a partial unique index so a bathroom has at most one `baselines` row with `is_current = true`.
  - Indexes only: no data changes, and Python code is not affected.

### End-to-end test (W3–W5)

Run against a production build (`npm run build` + `next start`) and a real PostgreSQL 16 (last run 2026-11-27, test accounts removed afterwards): **29/29 passed.** Lint and build are clean.

| Area          | Checks                                                                                                                                                                                       |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Not logged in | `/admin`, `/home` and `/` go to `/login`. The API returns 401. Public sign-up is blocked.                                                                                                    |
| Login (WU-1)  | Works with a username or an email. A wrong password gets 401. The 7th wrong try in a minute gets 429.                                                                                        |
| Roles         | An admin opening `/home` goes to `/admin`. A user opening `/admin` goes to `/home`. A user calling `/api/accounts` gets 403.                                                                 |
| WA-1 / WA-3   | Admin and user are created, with the username lowercased and the phone normalized. A user with no address, a bad phone or a short password gets 400. A duplicate username or email gets 409. |
| WA-4          | List, role filter and search work. No password data is ever returned.                                                                                                                        |
| WA-5          | Turning a user off ends their session and blocks login (`ACCOUNT_DISABLED`). Turning them back on lets them log in. Turning an admin on or off gets 403.                                     |
| WA-2          | Deleting yourself gets 403 (`CANNOT_DELETE_SELF`). Deleting a user gets 403. Deleting another admin gets 204 and ends their session. An unknown ID gets 404.                                 |
| Audit         | Each create, update and delete has its `audit_logs` row with `actorUsername`.                                                                                                                |

Re-checked 2026-11-27 on `npm run dev` after adding `0003`. The same areas were checked over HTTP (login by username and email, roles, WA-1 to WA-5, audit rows, hashed passwords) and all passed. ESLint and Prettier are clean, and `prisma migrate diff` shows no drift between the database and `schema.prisma`.

### Scope check (Chapter 1 §1.3.3 and §1.3.6)

The schema was tested on PostgreSQL 16. Each scope item was run as real queries, inside a transaction that was rolled back afterwards. **20/20 passed.**

| Scope (Chapter 1)                                                                                | Covered by                                                                                | Test |
| ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- | ---- |
| Add admin: username, password, full name, phone, email                                           | `accounts` + `auth_accounts.password`                                                     | ✅   |
| Delete another admin, but not yourself                                                           | Deleting works and history is kept (`SET NULL`). The "not yourself" rule goes in the API. | ✅   |
| Add user, also with an address                                                                   | `accounts.address`                                                                        | ✅   |
| List users: username, email, house, number of bathrooms watched, date added                      | `accounts` + `house` + count of `bathroom_watchers`                                       | ✅   |
| Turn a user account on or off                                                                    | `accounts.is_active`                                                                      | ✅   |
| Add, view and edit a house: name, address, date added, number of bathrooms, users                | `houses`                                                                                  | ✅   |
| Add and edit a bathroom: name, Rx MAC, baseline file. A MAC can't be used twice.                 | `bathrooms.rx_mac` (unique) + `baselines`                                                 | ✅   |
| "ควรปรับเทียบใหม่" after 6 months                                                                   | `last_calibrated_at` + `settings.recalibration_months`                                    | ✅   |
| Link a user to a house, choose which bathrooms they watch, change or remove a pairing            | `accounts.house_id`, `bathroom_watchers`                                                  | ✅   |
| Dashboard: at least 10 latest falls, 7-day chart, history with date, house, bathroom and heatmap | `fall_events` + index `(bathroom_id, detected_at DESC)`                                   | ✅   |
| View and filter the audit log by who, action type and date                                       | `audit_logs` + index `(created_at DESC)`                                                  | ✅   |
| User logs in with username or email                                                              | `username` and `email` are both unique                                                    | ✅   |
| User overview: bathrooms watched, family in the same house, at least 10 latest falls             | `bathroom_watchers`, `accounts.house_id`, `fall_events`                                   | ✅   |
| User sees alert status per bathroom and turns it on or off                                       | `bathroom_watchers.alerts_enabled`                                                        | ✅   |
| Email alert when a fall happens                                                                  | `alert_deliveries` (`channel` = `email`)                                                  | ✅   |
| VLM result: 2 states with a confidence value (§1.3.3)                                            | `fall_events.confidence`, `result`, `model_version`                                       | ✅   |
| Real-time dashboard updates                                                                      | trigger `pg_notify('fall_events', id)`: notification received on insert                   | ✅   |

### Left to finish M2

- [x] Run `npx prisma migrate dev` against a real PostgreSQL. The migration applied, and the database matches `schema.prisma` with no drift (re-checked 2026-11-27 with `prisma migrate diff`).
- [x] `0001_init` merged into `develop` (PR #4).
- [ ] Open the PR for `0002` + `0003` into `develop` and get it reviewed by **พัลลภ + พลกฤต** (required for `prisma/`, `GIT_FLOW.md` §4). Once merged, M2 is done.

### Pull request

All W1–W5 work is on one branch, **`docs/web-design-system`**, and goes into `develop` as **one PR**:
`feat(web): add better auth login, roles and accounts pages` (repo setup, `0002` + `0003` migrations, WA-1 to WA-5, WU-1).
Reviewers: **พัลลภ + พลกฤต** (the PR touches `prisma/`).

**W5–W7: houses, bathrooms, baseline upload, watchers (→ M5)**

- **Houses** `/admin/houses` (Wireframes.md §4), API `GET`/`POST /api/houses`, `GET`/`PATCH /api/houses/:id`:

  | PRD  | What you can do                                                                                                                                                           |
  | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | WA-6 | "+ เพิ่มบ้านใหม่": name and address. The date added is set automatically.                                                                                                     |
  | WA-7 | Table of name, address, number of bathrooms, number of users and date added, with search. The eye button shows the house's bathrooms (with calibration status) and users. |
  | WA-8 | Edit the name and address.                                                                                                                                                |

  There's no delete: the PRD has no "delete a house" requirement.

- **Bathrooms** `/admin/bathrooms` (Wireframes.md §5), API `GET`/`POST /api/bathrooms`, `GET`/`PATCH /api/bathrooms/:id`, `POST /api/bathrooms/:id/baseline`:

  | PRD   | What you can do                                                                                                                                |
  | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
  | WA-9  | "+ เพิ่มห้องน้ำ": house, room name, Rx MAC and an optional first baseline (`.npy`). The room and its baseline are saved together.                  |
  | WA-10 | Table of name, house, Rx MAC, last calibration, calibration status, number of watchers and date added. House filter and search.                |
  | WA-11 | Status "ปกติ", "⚠️ ควรปรับเทียบใหม่" (once `recalibration_months` have passed, default 6) or "ยังไม่ได้ปรับเทียบ" (no baseline yet), with the due date. |
  | WA-12 | "แก้ไข / Baseline": change the name or Rx MAC, and upload a new baseline.                                                                       |
  - Rx MAC is stored lowercase with colons. `AA-BB-CC-DD-EE-FF` and `aabbccddeeff` are accepted too. A MAC already used by another room gets 409.
  - The house of a bathroom can't be changed, because watchers must stay inside one house.
  - **Baseline upload** ([`lib/baselines.js`](lib/baselines.js)): only real NumPy files (checked by the `\x93NUMPY` header), up to 20 MB. The file goes to `DATA_DIR/baselines/<bathroom_id>/<timestamp>.npy`, and `baselines.file_path` stores the path **relative to `DATA_DIR`** (`baselines/3/20261128T074205123Z.npy`). In one transaction: the old baseline gets `is_current = false`, the new row is added, `last_calibrated_at` is set to the recording time, `NOTIFY baseline_changed` (payload = bathroom id) is sent for ai-service, and the audit row is written. If anything fails, the file is deleted again. Old baselines stay as history.
  - "Recorded at" can be set when the baseline was recorded earlier. It defaults to now and can't be in the future.

- **Watchers** `/admin/watchers` (Wireframes.md §6), API `GET`/`POST`/`DELETE /api/watchers`:

  | PRD   | What you can do                                                                                                       |
  | ----- | --------------------------------------------------------------------------------------------------------------------- |
  | WA-13 | "+ จับคู่ผู้ใช้งานกับห้องน้ำ" or the pencil button: pick the user's house.                                                     |
  | WA-14 | Tick the bathrooms of that house the user watches. New pairings start with alerts on.                                 |
  | WA-15 | Untick to remove, or the bin button to remove one pairing. Rooms that stay keep the user's own alerts on/off setting. |
  - A user can only watch bathrooms in their own house; the API refuses anything else with 400. Moving a user to another house removes their pairings in the old house.
  - `POST /api/watchers` takes `{ accountId, houseId, bathroomIds }`, the full list of bathrooms the user should watch. `DELETE /api/watchers?accountId=&bathroomId=` removes one pairing.
  - The accounts table (WA-4) now shows the linked house and the number of bathrooms watched.

- **Audit logging:** every create, update and delete writes its `audit_logs` row in the same transaction. Entity types: `house`, `bathroom`, `baseline`, `bathroom_watcher` (id `<accountId>:<bathroomId>`) and `account` (house link). Updates store only the fields that changed, as `{ from, to }`. The page that shows them is WA-17 below.
- **Shared UI pieces** for the admin pages: `Notice`, `Pagination`, `TableStates`, `Field`, [`lib/client-api.js`](lib/client-api.js) (fetch that never throws) and [`lib/use-list.js`](lib/use-list.js) (paged list + search box). The accounts page still has its own copies; it can move onto them later.

### End-to-end test (W5–W7)

Run on `npm run dev` with PostgreSQL 16 on 2026-11-28, logged in as `testadmin`. Test data, audit rows and files were removed afterwards. **42/42 passed.** ESLint and Prettier are clean.

| Area           | Checks                                                                                                                                                                                                                                                                           |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| WA-6 to WA-8   | Add, list, search, details, edit. Empty fields or bad JSON get 400; an unknown id gets 404; an empty edit gets 400.                                                                                                                                                              |
| WA-9           | Add with and without a baseline. MAC normalised. Duplicate MAC 409, bad MAC 400, unknown house 404, JSON instead of a form 400. A fake `.npy` or a wrong extension gets 400, **and no bathroom is saved**.                                                                       |
| WA-10 / WA-11  | House filter. A baseline recorded 6.5 months ago shows `due`; after a new upload it shows `ok`.                                                                                                                                                                                  |
| WA-12          | Edit name and MAC; a MAC of another room gets 409. A new baseline: one current row, the old one kept, `last_calibrated_at` updated, file written under `DATA_DIR/baselines/<id>/`. A future date or a missing file gets 400.                                                     |
| WA-13 to WA-15 | Link a house and two bathrooms; house details then show the user. A bathroom of another house, bathrooms without a house, or an admin account get 400. Changing the list keeps the alerts setting of rooms that stay. Delete one pairing (204, then 404). Move to another house. |
| Roles          | A user gets 403 on all three APIs; no login gets 401. The three admin pages render for an admin.                                                                                                                                                                                 |
| Audit          | Rows for `house`, `bathroom`, `baseline`, `bathroom_watcher` (create/delete) and `account` (house link). A failed create writes no row.                                                                                                                                          |

**W10 (done early): audit log page (WA-17)**

- **Page** `/admin/audit-log` (Wireframes.md §7), API `GET /api/audit-logs`. The log is read-only: there is no POST, PATCH or DELETE (405).
- Table of date and time (Asia/Bangkok), who did it, action (เพิ่ม / แก้ไข / ลบ), kind of data and what it was done to, 25 rows per page, newest first. The arrow button opens every detail; an update shows each changed field as "old → new".
- **Filters:** action, kind of data (บัญชี, บ้าน, ห้องน้ำ, Baseline, การจับคู่ผู้ติดตาม), a date range in Bangkok days (`from`/`to` = `YYYY-MM-DD`), and a search box that matches who did it (`details.actorUsername`), the name of what changed (also the old and new name of a rename) or the entity id. A reset button clears them.
- If the admin who did it was deleted later, the row still shows their username from `details.actorUsername`, marked "บัญชีถูกลบแล้ว". Rows from `prisma db seed` show "ระบบ (seed)".
- Labels and summaries live in [`lib/audit-display.js`](lib/audit-display.js); the filters in [`lib/validators/audit.js`](lib/validators/audit.js).

### End-to-end test (WA-17)

Run on `npm run dev` with PostgreSQL 16 on 2026-11-30, logged in as `testadmin`. Test data and audit rows were removed afterwards. **24/24 passed.** ESLint and Prettier are clean.

| Area    | Checks                                                                                                                                                                                                      |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| List    | Newest first, each row has who, action, kind, id and time. Paging works.                                                                                                                                    |
| Filters | Action, kind and both together. Search by who (any letter case) and by the name of a house, including the old and new name of a rename. Today's Bangkok date range finds the rows; a past range finds none. |
| Errors  | A bad action, a bad date, or a start date after the end date get 400. POST and DELETE get 405.                                                                                                              |
| History | A row whose admin was deleted is still found by `actorUsername`, with `actor` = null.                                                                                                                       |
| Roles   | A user gets 403 and is sent away from the page; no login gets 401. The page renders for an admin (no more 404).                                                                                             |
| Display | A rename shows the new name; a pairing shows "user → bathroom"; a change shows "เปิด → ปิด"; `actorUsername` isn't repeated in the details.                                                                   |

## Stack

| Item      | Choice                                                                     |
| --------- | -------------------------------------------------------------------------- |
| Framework | Next.js 15.5, App Router                                                   |
| Language  | JavaScript (no TypeScript). JSDoc + zod 4 for types.                       |
| Auth      | Better Auth 1.7 (email/username + password, username plugin)               |
| ORM       | Prisma 6.19 (schema in `prisma/schema.prisma`)                             |
| UI        | Tailwind CSS + components adapted from the Sedap template (MIT) + Recharts |
| Real-time | Server-Sent Events (SSE) via PostgreSQL LISTEN/NOTIFY                      |

## Folder layout

```
web/
├─ app/
│  ├─ (auth)/login/      Login page + LoginForm (WU-1)
│  ├─ admin/             Admin pages (WA-*), admin only
│  │  ├─ accounts/       Accounts page (WA-1 to WA-5)
│  │  ├─ houses/         Houses page (WA-6 to WA-8)
│  │  ├─ bathrooms/      Bathrooms + baseline upload (WA-9 to WA-12)
│  │  ├─ watchers/       Who watches which bathroom (WA-13 to WA-15)
│  │  └─ audit-log/      Audit log page (WA-17)
│  ├─ home/              User pages (WU-*), user only
│  └─ api/
│     ├─ auth/[...all]/  Better Auth endpoints (sign-in, sign-out, session)
│     ├─ accounts/       Accounts API (WA-1 to WA-5)
│     ├─ houses/         Houses API (WA-6 to WA-8)
│     ├─ bathrooms/      Bathrooms API + [id]/baseline upload (WA-9 to WA-12)
│     ├─ watchers/       Watchers API (WA-13 to WA-15)
│     └─ audit-logs/     Audit log API, read-only (WA-17)
├─ components/
│  ├─ AppShell, Sidebar, Topbar (logout)
│  ├─ Modal, ConfirmDialog, Notice, Pagination, TableStates, Field
│  ├─ accounts/          AccountsManager, AccountFormModal
│  ├─ houses/            HousesManager, HouseFormModal, HouseDetailModal, useHouseOptions
│  ├─ bathrooms/         BathroomsManager, BathroomFormModal, CalibrationBadge
│  ├─ watchers/          WatchersManager, WatcherFormModal
│  └─ audit/             AuditLogViewer
├─ lib/
│  ├─ db.js              Prisma client singleton
│  ├─ auth.js            Better Auth server config
│  ├─ auth-client.js     Better Auth browser client
│  ├─ session.js         getCurrentUser, requirePageRole, requireApiRole
│  ├─ api.js             JSON errors, withApi wrapper, paging, body readers
│  ├─ audit.js           writeAudit + changesOf (same transaction as the change)
│  ├─ audit-display.js   Thai labels + summaries for audit rows (WA-17)
│  ├─ accounts.js        Account list shape
│  ├─ houses.js          House list shape
│  ├─ bathrooms.js       Bathroom list shape + calibration status (WA-11)
│  ├─ baselines.js       Baseline file check + save (DATA_DIR, NOTIFY baseline_changed)
│  ├─ client-api.js      Browser fetch helper (never throws)
│  ├─ use-list.js        Paged list + debounced search hooks
│  ├─ format.js          Date/time formatters (Asia/Bangkok)
│  └─ validators/        zod schemas for API inputs
├─ middleware.js         No session cookie on /admin or /home → /login
├─ prisma/
│  ├─ schema.prisma      Single source of truth for the DB schema
│  ├─ migrations/        SQL migrations
│  └─ seed.mjs           Default settings + first admin (from SEED_ADMIN_*)
├─ public/               Static assets only (never heatmaps)
└─ sedap/                Sedap template, for reference only (git-ignored)
```

## How to run

Needs Node.js 20+ and PostgreSQL 16 (local, or in Docker).

```bash
# Install dependencies
npm install

# Set up environment variables
cp .env.example .env
# → fill in DATABASE_URL, BETTER_AUTH_SECRET and the SEED_ADMIN_* values

# Create the tables, the default settings and the first admin
npx prisma migrate dev
npx prisma db seed

# Start the dev server → http://localhost:3000
npm run dev
```

`npm run build` and `npm run dev` share the `.next/` folder. If you build while the dev server is running, the dev server starts failing with `Cannot find module './vendor-chunks/...'`: stop it (Ctrl+C) and run `npm run dev` again.

A quick local database with Docker:

```bash
docker run -d --name fallwatch-db -p 5432:5432 \
  -e POSTGRES_USER=user -e POSTGRES_PASSWORD=password -e POSTGRES_DB=fallwatch postgres:16
```

After a computer restart the container is stopped. Start Docker Desktop, then run `docker start fallwatch-db`.

### How to log in

Open **http://localhost:3000**. It sends you to `/login`. Type a **username or an email** and the password.

**Test accounts (local development only).** Create them once with:

```bash
npm run db:seed:test
```

| Role  | Username    | Email                       | Password    | Lands on |
| ----- | ----------- | --------------------------- | ----------- | -------- |
| Admin | `testadmin` | `testadmin@fallwatch.local` | `123456789` | `/admin` |
| User  | `testuser`  | `testuser@fallwatch.local`  | `123456789` | `/home`  |

- Running the command again resets both passwords to `123456789` and turns the accounts back on. Use it if you turned `testuser` off while testing WA-5.
- It also adds **บ้านทดสอบ** with two bathrooms (`02:00:00:00:00:01`, `02:00:00:00:00:02`, no baseline yet). If `testuser` has no house, it's linked to บ้านทดสอบ and watches the first bathroom. Changes you make in the pages are kept on the next run.
- **Never run it on the public server.** The password is in this README, so anyone could log in. The script ([`prisma/seed-test-accounts.mjs`](prisma/seed-test-accounts.mjs)) refuses to run when `NODE_ENV=production`.

**Your own admin:** `SEED_ADMIN_USERNAME` (or `SEED_ADMIN_EMAIL`) and `SEED_ADMIN_PASSWORD` from `.env`, created by `npx prisma db seed`. Create the other accounts at `/admin/accounts`.

If you type a wrong password more than 5 times in a minute, wait a minute before trying again.

### Quick review checklist (W3–W5)

1. Open `/login` and log in as `testadmin` / `123456789` (or the seed admin), once with the username and once with the email.
2. Go to **บัญชีผู้ใช้งาน** (`/admin/accounts`). Add an admin (WA-1) and a user with an address (WA-3).
3. Check the table (WA-4): search, the role filter, linked house, bathrooms watched and date added.
4. Turn the user off (WA-5), then try to log in as that user in a private window. You should see "บัญชีนี้ถูกปิดการใช้งาน". Turn it back on and log in: the user lands on `/home`, and opening `/admin` sends them back.
5. Delete the other admin (WA-2). Your own row has no delete button.

### Quick review checklist (W5–W7)

Set `DATA_DIR="./data"` in `web/.env` first (see [Environment variables](#environment-variables)), then restart `npm run dev`.

1. **ข้อมูลบ้าน** (`/admin/houses`): add a house (WA-6), open its details with the eye button (WA-7), edit it (WA-8).
2. **ข้อมูลห้องน้ำ** (`/admin/bathrooms`): add a bathroom to it with a Rx MAC like `A4-CF-12-3B-9E-01` (WA-9) and see it saved as `a4:cf:12:3b:9e:01`. Try the same MAC again: "Rx MAC นี้ถูกใช้กับห้องน้ำอื่นแล้ว".
3. Upload a baseline with "แก้ไข / Baseline" (WA-12). Any `.npy` file works, e.g. from Python: `numpy.save('base.npy', numpy.zeros((10, 64)))`. Set "วันเวลาที่บันทึก" to 7 months ago and the status turns "⚠️ ควรปรับเทียบใหม่" (WA-11); upload again with no date and it's "ปกติ".
4. **ผู้ติดตามห้องน้ำ** (`/admin/watchers`): pair a user with the house and tick bathrooms (WA-13, WA-14), then untick one or use the bin button (WA-15). The accounts page now shows the house and the count.

### Quick review checklist (WA-17)

1. Make a few changes first (add a house, rename it, pair a user), then open **บันทึกการใช้งาน** (`/admin/audit-log`).
2. The newest rows are at the top with your username, the action badge and what changed. Open a rename with the arrow: it shows "old → new".
3. Filter by action "แก้ไข" and kind "บ้าน", search for the old house name, and pick today in both date boxes. Press the reset button to clear.

The only sidebar page left is alert settings (`/home/alerts`, WU-3/WU-4, W9–W10), so it shows 404 for now.

**Changing the schema:** edit `schema.prisma`, run `npx prisma migrate dev --name <change>`, and open a PR reviewed by พัลลภ + พลกฤต. Never edit a migration after it's merged.

## Environment variables

See `.env.example` for the full list. Required:

| Variable                                                         | Description                                                                                                                  |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                   | PostgreSQL connection string                                                                                                 |
| `BETTER_AUTH_SECRET`                                             | Random secret for session signing (32+ characters, e.g. `openssl rand -hex 32`)                                              |
| `NEXT_PUBLIC_APP_URL`                                            | Public base URL (e.g. https://your-domain.com). Better Auth only accepts requests from this origin.                          |
| `SEED_ADMIN_USERNAME`, `SEED_ADMIN_PASSWORD`, `SEED_ADMIN_EMAIL` | First admin, created by `npx prisma db seed` if no admin exists. `SEED_ADMIN_FULL_NAME` and `SEED_ADMIN_PHONE` are optional. |

## Code conventions

See [`docs/CONVENTIONS.md`](../docs/CONVENTIONS.md) §4 (JavaScript) and §5 (Database). Run `npm run lint` and `npm run format` before each commit.

Key rules:

- Server Components by default. `"use client"` only for state, events or SSE.
- Check the session and role on the server in every API route handler.
- Validate all inputs with zod.
- Every DB write includes an `audit_logs` row in the same transaction.
- Never put secrets in `NEXT_PUBLIC_*` env vars.

## Credits

The UI is adapted from the **Sedap** admin dashboard template, Copyright (c) 2026 Hummingbird UI, distributed by ThemeWagon under the MIT License.
The free version requires credit, so the app shows a ThemeWagon credit link in the sidebar and on the login page. Don't remove it.
The full license text is in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md). The template itself (`sedap/`) is kept for reference only and isn't committed.

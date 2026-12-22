# Design System

Visual and component rules for the **FallSense** Next.js web app. Theme: **"Glass Bathroom"**: frosted glass
cards over a picture of a bathroom, a lavender brand color, light and dark mode. The login page follows the
pastel "Mimo" look (pill buttons, gradient text); the signed-in app follows the "Crestly" look (floating glass
sidebar, a "today" tile grid). All UI must use the tokens below. Never write a hex color in a component: it
would not follow dark mode.

---

## 1. Brand identity (CI)

This section is the brand guide (corporate identity): what FallSense looks and sounds like, wherever it
appears (web app, slides, report figures, posters).

| Item           | Value                                                                                                                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Product name   | `FallSense` (written with a lavender full stop in the logo: **FallSense.**)                                                                                                                 |
| Tagline        | ระบบตรวจจับการล้มอัจฉริยะด้วยคลื่นไวไฟ                                                                                                                                                             |
| Logo mark      | Rounded square (radius 18 of 64) with the brand gradient, two white Wi-Fi arcs and the mascot's two dark eyes. `components/Logo.jsx` (`LogoMark`), same drawing as `web/app/icon.svg`       |
| Word mark      | "FallSense" in Wix Madefor Display, bold, tight tracking, then a lavender "." (`LogoText`)                                                                                                  |
| Brand gradient | `#5fd9e3` (aqua) → `#8fb8ff` (sky) → `#a78bfa` (lavender), 135°. Logo, mascot, avatars, gradient text (`.brand-gradient`, `.text-gradient`)                                                 |
| Mascot         | **น้องเวฟ**: a round gradient blob with a Wi-Fi antenna, dark eyes and pink cheeks. `components/Mascot.jsx`. **Temporary drawing**: replace the SVG in that one file to change it everywhere |
| Fonts          | Wix Madefor Display (Latin letters, numbers) + IBM Plex Sans Thai (Thai). See §3                                                                                                            |
| Audience       | Thai caregivers (ญาติ/ผู้ดูแล) and system admins (ผู้ดูแลระบบ)                                                                                                                                     |
| Tone           | Calm, friendly, trustworthy. Soft pastel when all is well; one clear red when a fall happens.                                                                                               |
| Language       | UI text in Thai. Code, comments, commits in English.                                                                                                                                        |

**Do:** keep the logo on a light or glass background with space around it; use the gradient only on brand
elements. **Don't:** stretch or recolor the logo, put the gradient on buttons or alerts, or use red for anything
that is not a fall or a delete.

### 1.1 How light/dark works

- Every color is a CSS variable holding an `R G B` triplet, set in `app/globals.css`: light values on `:root`,
  dark values on `.dark`.
- `tailwind.config.js` maps each token to `rgb(var(--c-<name>) / <alpha-value>)`, so opacity still works:
  `bg-accent/15`.
- `darkMode: 'class'`: dark mode is on when `<html>` has the `dark` class.
- `lib/theme.js` → `THEME_INIT_SCRIPT` runs in `<head>` (from `app/layout.js`) before the first paint. It reads
  `localStorage['fallwatch-theme']` (`light` / `dark`). With nothing saved, it follows the operating system.
  The same script restores the folded sidebar (`localStorage['fallsense-rail']` → `<html data-rail>`). This
  stops the page flashing the wrong theme or layout.
- **One toggle button** (`components/ThemeToggle.jsx`): the sun turns into the moon, and in browsers with the
  View Transitions API the new theme spreads out as a circle from the button.
- Recharts colors use the same variables: `fill="rgb(var(--c-danger))"`.

### 1.2 Background picture

The bathroom behind the app, the login stage and the error pages comes from two files:

| Mode                                    | File                                        |
| --------------------------------------- | ------------------------------------------- |
| Light (daytime, sun through the window) | `web/public/backgrounds/bathroom-light.svg` |
| Dark (night, moon)                      | `web/public/backgrounds/bathroom-dark.svg`  |

They are placeholder drawings. To use another picture (a photo works too), put it in `web/public/backgrounds/`
and change `--scene-image` in `app/globals.css`: once under `:root` (light) and once under `.dark`. If text gets
hard to read, raise `--scene-wash` (the tint over the picture) or `--glass-alpha` (how solid the cards are).
The picture is drawn by the `.scene` layer, fixed behind the page and slightly blurred.

---

## 2. Color tokens

Use the Tailwind class names on the left. Hex values are for reference only.

### 2.1 Surfaces and borders

| Token (Tailwind)     | Light     | Dark      | Usage                                                            |
| -------------------- | --------- | --------- | ---------------------------------------------------------------- |
| `bg-page`            | `#eceff6` | `#0c0f18` | Page background (under the picture)                              |
| `bg-surface`         | `#fbfbfe` | `#171a27` | Glass cards (at `--glass-alpha`), inputs, active nav item        |
| `bg-subtle`          | `#f2f1f9` | `#1f2233` | Table header, hover, segmented control track, empty placeholders |
| `border-line`        | `#deddec` | `#2c2f42` | Input borders, table dividers                                    |
| `border-line-strong` | `#c8c6dc` | `#3e415a` | Input hover                                                      |

Glass cards have their own edge: `--glass-edge` (white 75 % in light, white 8 % in dark).

### 2.2 Text

| Token             | Light     | Dark      | Usage                                         |
| ----------------- | --------- | --------- | --------------------------------------------- |
| `text-ink`        | `#17162a` | `#f3f2fb` | Body text, headings, KPI numbers, table cells |
| `text-ink-muted`  | `#26253a` | `#e4e2f2` | Secondary text, nav items                     |
| `text-ink-subtle` | `#434158` | `#c4c2d8` | Subtitles, timestamps, table headers, units   |
| `text-page`       | —         | —         | Text on the dark pill button (`bg-ink`)       |
| `text-on-danger`  | `#ffffff` | `#2a0d08` | Text on a filled red button or badge          |

### 2.3 Brand and status

Use the `-strong` shade for **text** on a light tint (`bg-primary/15 text-primary-strong`). Use the plain shade for
fills (dots, chart bars, switches).

| Token            | Light     | Dark      | Usage                                                                         |
| ---------------- | --------- | --------- | ----------------------------------------------------------------------------- |
| `accent`         | `#6a4fe0` | `#a996ff` | **Brand:** active nav icon, switches "on", focus rings, links, the logo's "." |
| `accent-strong`  | `#5236c9` | `#c9bfff` | Lavender text and links                                                       |
| `primary`        | `#0d7566` | `#63d6bf` | **"OK / normal":** live dot, calibration "ปกติ", success toasts                |
| `primary-strong` | `#095e52` | `#8ce6d2` | Green text on a green tint                                                    |
| `danger`         | `#c2331f` | `#ff9b88` | Fall alert, delete, fall chart bars, "falls today" when > 0                   |
| `danger-strong`  | `#a32816` | `#ffb6a8` | Red text on a red tint                                                        |
| `warning`        | `#d29628` | `#f2c072` | "ควรปรับเทียบใหม่" fills and counter badge                                       |
| `warning-strong` | `#855600` | `#f2c072` | Amber text                                                                    |
| `info`           | `#178f9d` | `#6fdbe6` | Info notices, privacy note icon                                               |
| `secondary`      | `#6b6984` | `#9694af` | Neutral badges, "ยังไม่ได้ปรับเทียบ"                                               |

---

## 3. Typography

Font stack (`font-sans` and `font-brand`): `'Wix Madefor Display', 'IBM Plex Sans Thai', system-ui, sans-serif`.
Wix Madefor Display has no Thai letters, so Thai text falls through to IBM Plex Sans Thai. Both are loaded in
`app/layout.js` with `next/font/google`. Headings use `font-brand` with slightly tight tracking.

| Role        | Tailwind                                                                                      | Usage                     |
| ----------- | --------------------------------------------------------------------------------------------- | ------------------------- |
| Logo        | `LogoText` (`font-brand font-bold tracking-tight`), `text-xl` sidebar, `text-2xl`–`3xl` login | "FallSense."              |
| Page title  | `font-brand text-2xl font-bold text-ink sm:text-3xl`                                          | The page `<h1>`           |
| Card title  | `font-brand text-base font-bold text-ink` + an 18 px `text-ink-subtle` icon                   | Card headers              |
| Modal title | `text-xl font-semibold text-ink`                                                              | Modal headers             |
| Clock       | `font-brand text-6xl sm:text-7xl font-bold tracking-[-0.05em] tabular-nums`                   | Greeting tile             |
| KPI number  | `font-brand text-[2rem] font-bold tabular-nums` + unit `text-xs text-ink-subtle`              | Stat tiles                |
| Body        | `text-sm text-ink`                                                                            | Table cells, descriptions |
| Caption     | `text-xs text-ink-subtle`                                                                     | Timestamps, helper text   |
| Label       | `text-sm font-semibold text-ink` (login), `text-xs font-medium text-ink-muted` (forms)        | Form labels               |
| Button      | `text-sm font-semibold`                                                                       | All buttons               |

---

## 4. Spacing, radii, and layout

| Token          | Value                                                                                                                 | Usage                                                                                                                      |
| -------------- | --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Card           | `.sedap-card` = glass (`--glass-alpha`, `backdrop-filter: blur(24px) saturate(1.4)`) + `rounded-card p-6 shadow-card` | Every card                                                                                                                 |
| Card radius    | `rounded-card` (22 px)                                                                                                | Cards, sidebar. Inputs, tiles inside cards and icon buttons use `rounded-2xl` (16 px). Buttons are pills (`rounded-full`). |
| Card shadow    | `shadow-card` (soft drop + inner top highlight), `shadow-pop` for modals and hover                                    |                                                                                                                            |
| Section gap    | `gap-4`–`gap-5` (tiles), `space-y-5` (page sections)                                                                  |                                                                                                                            |
| Control height | `h-11` / `h-12` (44–48 px)                                                                                            | Buttons, inputs, topbar icon buttons                                                                                       |

> **Glass and `position: fixed`.** An element with `backdrop-filter` (or a kept `transform`) becomes the box
> that fixed children are placed in. Modals, the full-screen heatmap and toasts therefore render through
> `components/Portal.jsx` into `<body>`. Entry animations end on `transform: none` for the same reason.

### 4.1 App shell (signed in)

```
┌───────────────┐  date · time                  ● เชื่อมต่อสด 🔔 🔊 ☀ 🔔 ⚠
│ ▣ FallSense.  ‹  สวัสดี, ชื่อ
│   Admin       │ ┌────────────────────────────────────────────────────────┐
│               │ │ Fall alert banner (only when a new fall arrives)       │
│ ผู้ดูแลระบบ      │ └────────────────────────────────────────────────────────┘
│ [ภาพรวมระบบ]   │  Page title + subtitle
│  ประวัติการล้ม   │ ┌──────────────────────────────┐ ┌──────┐ ┌──────┐
│  …            │ │ 14:46  สวัสดีตอนบ่าย   (mascot)│ │ KPI  │ │ KPI  │
│ [privacy]     │ └──────────────────────────────┘ └──────┘ └──────┘
│ [👤 name ⎋]   │  Cards…            (bathroom picture behind everything)
└───────────────┘
```

- **Sidebar** (`components/Sidebar.jsx`): a floating glass card inset 14 px, sticky full height on desktop,
  slide-out drawer on mobile. Logo, nav items, privacy note, then the signed-in user card with the **logout**
  button. The round **‹** button on its edge folds it to a 6.5 rem icon rail (labels fade out, tooltips stay);
  the grid column animates.
- **Active nav item:** `bg-surface font-semibold text-ink shadow-card` + `text-accent` icon,
  `aria-current="page"`.
- **Topbar** (`components/Topbar.jsx`): left, the Bangkok date and time over "สวัสดี, <first name>". Right, the
  live pill ("เชื่อมต่อสด" when the page's SSE stream is open **and** the server is listening to the database,
  else amber "กำลังเชื่อมต่อ…"; it does not show sensor or ai-service health), desktop notifications (while
  undecided), alarm sound on/off, the theme toggle, the new-fall bell (red count badge that bumps) and, for
  admins, the recalibration button (amber count badge). All are `.icon-btn` glass buttons.

### 4.2 Dashboards

- **Admin `/admin`:** greeting tile (`components/GreetingTile.jsx`: clock, "สวัสดีตอนเช้า/บ่าย/เย็น/ค่ำ", date,
  one status line, mascot) beside four stat tiles; falls per day (7 / 30 / 90 days) beside the calibration
  donut; the falls matrix (own 7 / 30 / 90 days); bathroom status cards; latest falls table.
- **User `/home`:** same greeting tile (falls today in the user's house), two stat tiles (bathrooms watched,
  members), latest falls table.
- The mascot is happy when there is no fall today and worried (frown, sweat drop) when there is.

### 4.3 Login

- **Left stage** (desktop only): a rounded card showing the background picture, the logo, a floating "เฝ้าระวัง
  แบบเรียลไทม์" glass chip, the mascot (its eyes follow the mouse), the headline with "แบบเรียลไทม์" in gradient
  text, and three glass pills.
- **Right:** heading, the username/email + password form, a dark pill submit button, the "contact an admin"
  note and the footer credit. **No sign-up link** (admins create all accounts). The theme toggle sits in the
  top right corner. On phones only the right side shows, with a small mascot above it.

---

## 5. Components

### 5.1 Buttons

| Variant       | Class                                                                                     | When                                   |
| ------------- | ----------------------------------------------------------------------------------------- | -------------------------------------- |
| Primary       | `.sedap-btn-primary` (dark pill `bg-ink text-page`, lifts on hover; inverts in dark mode) | Main action (เข้าสู่ระบบ, บันทึก, เพิ่มข้อมูล)  |
| Outline       | `.sedap-btn-outline` (glass pill)                                                         | Cancel, secondary actions, "ดู Heatmap" |
| Destructive   | `rounded-full bg-danger text-on-danger hover:bg-danger-strong`                            | Delete, turn an account off            |
| Icon          | `.icon-btn` + `aria-label`                                                                | Topbar actions                         |
| Period switch | `components/PeriodSwitch.jsx` (`role="radiogroup"`, white pill slides to the choice)      | Chart period                           |

### 5.2 Badges

```jsx
// Fall
<span className="rounded-full bg-danger/15 px-3 py-1 text-xs font-semibold text-danger-strong">พบการล้ม</span>
// Needs recalibration
<span className="rounded-full bg-warning/20 px-3 py-1 text-xs font-semibold text-warning-strong">ควรปรับเทียบใหม่</span>
// Normal
<span className="rounded-full bg-primary/15 px-3 py-1 text-xs font-semibold text-primary-strong">ปกติ</span>
// Off
<span className="rounded-full bg-secondary/15 px-3 py-1 text-xs font-semibold text-secondary">ปิดการใช้งาน</span>
```

### 5.3 Stat tiles (KPI)

```jsx
<StatTile
  label="เหตุการณ์ล้มวันนี้"
  value={stats?.totals.today}
  unit="ครั้ง"
  icon={AlertTriangle}
  tone="bg-danger/10 text-danger-strong"
  hot
/>
```

`components/StatTile.jsx`: icon chip, number that counts up, unit, label, optional extra line (children).
The number is `text-ink`. With `hot`, **only the number** turns `text-danger` while the value is above 0, so
"ล้มวันนี้ 0" stays black and "ล้มวันนี้ 2" is red.

### 5.4 Tables

- Inside a `.sedap-card p-0`.
- Header: `bg-subtle/60 text-xs font-semibold text-ink-muted uppercase`
- Row hover: `hover:bg-subtle/50`
- Pagination: `?page=1&pageSize=20` (see `CONVENTIONS.md`).

### 5.5 Alert banner (real-time fall over SSE)

`components/falls/FallAlertBanner.jsx`: a glass card tinted red (`bg-danger/10 border-danger/30`) that pops in,
with a filled red icon square that pulses, the bathroom and house, the time and confidence, a "ดู Heatmap" pill
and a close button ("ปิดการแจ้งเตือนนี้"). It shows on every page. At the same time
(`lib/alert-effects.js`): an alarm (three two-tone beeps; browsers allow it only after the user has clicked the
page once), a desktop notification when the tab is not in focus, and a flashing tab title while it is hidden.

### 5.6 Charts

- **Falls per day** (`FallsPerDayChart`, admin only): `danger` bars; a day with no falls is a short grey stub. This is
  the chart the project scope asks for, so it comes before the matrix and opens on 7 days.
- **Falls by day and time** (`FallMatrix`): 7 weekdays × 4 parts of the day, one sentence above it naming the
  busiest part. Cells show the count on three steps of `danger`; a cell with no falls is empty `subtle`.
- **Calibration** (`CalibrationDonut`): ring with "ok / total" in the middle; ปกติ `primary`, ควรปรับเทียบใหม่
  `warning`, ยังไม่ได้ปรับเทียบ `secondary`.

---

## 6. Motion

| Where                  | What                                                                                |
| ---------------------- | ----------------------------------------------------------------------------------- |
| Route change           | Page content rises in (`app/admin/template.js`, `app/home/template.js`)             |
| Dashboard              | Cards rise in one after another (`.stagger`), numbers count up, tiles lift on hover |
| Theme toggle           | Sun ↔ moon turn, circle reveal of the new theme                                     |
| Sidebar                | Folds to a rail; the ‹ flips                                                        |
| Mascot                 | Floats, blinks, Wi-Fi waves; wiggles when clicked; eyes follow the mouse on login   |
| Modals, toasts, banner | Pop in; modal backdrop blurs                                                        |
| Bell                   | Badge bumps on a new fall                                                           |

All of it switches off for people whose system asks for reduced motion (`prefers-reduced-motion`).

---

## 7. Navigation structure

### Admin sidebar (`/admin`)

- ภาพรวมระบบ (`/admin`)
- ประวัติการล้ม (`/admin/falls`)
- บัญชีผู้ใช้งาน (`/admin/accounts`)
- ข้อมูลบ้าน (`/admin/houses`)
- ข้อมูลห้องน้ำ (`/admin/bathrooms`)
- ผู้ติดตามห้องน้ำ (`/admin/watchers`)
- บันทึกการใช้งาน (`/admin/audit-log`)

### User sidebar (`/home`)

- บ้านของฉัน (`/home`)
- ตั้งค่าการแจ้งเตือน (`/home/alerts`)

---

## 8. Date and time display

Store UTC in the database (see `CONVENTIONS.md`). Display in `Asia/Bangkok` using `lib/format.js`.

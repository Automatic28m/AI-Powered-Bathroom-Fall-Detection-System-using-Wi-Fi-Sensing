# Design System

Visual and component rules for the **FallSense** Next.js web app. Theme: **"Night Hub"**: a dark navy console in
a rounded metal frame, solid cards, a violet accent and a moving picture of a bathroom at night. A light (daytime)
version uses the same layout. All UI must use the tokens below. Never write a hex color in a component: it would not
follow the light/dark switch.

---

## 1. Brand identity (CI)

This section is the brand guide (corporate identity): what FallSense looks and sounds like, wherever it
appears (web app, slides, report figures, posters).

| Item         | Value                                                                                                                         |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Product name | `FallSense`                                                                                                                   |
| Tagline      | เฝ้าระวังการล้มในห้องน้ำ                                                                                                           |
| Logo mark    | A house outline with a Wi-Fi sign inside, in `accent`. `components/Logo.jsx` (`LogoMark`), same drawing as `web/app/icon.svg` |
| Logo         | The mark, "FallSense" in Figtree semibold and the tagline under it (`Logo`)                                                   |
| Fonts        | Figtree (Latin letters, numbers) + IBM Plex Sans Thai (Thai). See §3                                                          |
| Audience     | Thai caregivers (ญาติ/ผู้ดูแล) and system admins (ผู้ดูแลระบบ)                                                                       |
| Tone         | Calm, plain, trustworthy. Quiet blue and violet when all is well; one clear red when a fall happens.                          |
| Language     | UI text in Thai. Code, comments, commits in English.                                                                          |

**Do:** keep space around the logo and draw it in one color. **Don't:** stretch the logo, add a mascot or decorative
drawings, or use red for anything that is not a fall, a lost device or a delete.

### 1.1 How light/dark works

- Every color is a CSS variable holding an `R G B` triplet, set in `app/globals.css`: light values on `:root`,
  dark values on `.dark`.
- `tailwind.config.js` maps each token to `rgb(var(--c-<name>) / <alpha-value>)`, so opacity still works:
  `bg-accent/15`.
- `darkMode: 'class'`: dark mode is on when `<html>` has the `dark` class.
- `lib/theme.js` → `THEME_INIT_SCRIPT` runs in `<head>` (from `app/layout.js`) before the first paint. It reads
  `localStorage['fallwatch-theme']` (`light` / `dark`). With nothing saved, the page is dark.
  The same script restores the folded sidebar (`localStorage['fallsense-rail']` → `<html data-rail>`). This
  stops the page flashing the wrong theme or layout.
- **One slider** (`components/ThemeToggle.jsx`): a violet knob on the moon or the sun. In browsers with the View
  Transitions API the new theme spreads out as a circle from it.
- Charts use the same tokens: `rgb(var(--c-danger))`.

### 1.2 Pictures

Rendered pictures of one bathroom, in `web/public/backgrounds/`:

| CSS variable         | Files                                | Where                                   |
| -------------------- | ------------------------------------ | --------------------------------------- |
| `--room-image`       | `room-night.webp`, `room-day.webp`   | Dashboards                              |
| `--room-alert-image` | `room-*-alert.webp` (red light)      | Dashboards, for 10 minutes after a fall |
| `--suite-image`      | `suite-night.webp`, `suite-day.webp` | Login, page headers, error pages        |

To use another picture, change the variable in `app/globals.css`, once under `:root` (light) and once under `.dark`,
and the places of the lamp, candle, tub, Tx, Rx and city lights in `components/hub/RoomStage.jsx`.

---

## 2. Color tokens

Use the Tailwind class names on the left. Hex values are for reference only.

### 2.1 Surfaces and borders

| Token (Tailwind)     | Light     | Dark      | Usage                                                            |
| -------------------- | --------- | --------- | ---------------------------------------------------------------- |
| `bg-page`            | `#eef0f8` | `#040817` | Page background (under the picture)                              |
| `bg-surface`         | `#ffffff` | `#0b1126` | Cards                                                            |
| `bg-subtle`          | `#eceff9` | `#151d3b` | Table header, hover, segmented control track, empty placeholders |
| `border-line`        | `#dee2f0` | `#1b2340` | Input borders, table dividers                                    |
| `border-line-strong` | `#bac1db` | `#3a4364` | Input hover                                                      |

Cards have their own thin edge: `--glass-edge`. Things that sit on a picture use `.glass` or `.hub-chip`
(see-through, `--glass-alpha`). The violet of buttons and filled tiles is the gradient `--violet`, with white text.

### 2.2 Text

| Token             | Light     | Dark      | Usage                                         |
| ----------------- | --------- | --------- | --------------------------------------------- |
| `text-ink`        | `#12162b` | `#f3f4fc` | Body text, headings, KPI numbers, table cells |
| `text-ink-muted`  | `#2e3452` | `#d7dbee` | Secondary text, nav items                     |
| `text-ink-subtle` | `#505876` | `#a3aac6` | Subtitles, timestamps, table headers, units   |
| `text-on-danger`  | `#ffffff` | `#2b0410` | Text on a filled red button or badge          |

### 2.3 Brand and status

Use the `-strong` shade for **text** on a light tint (`bg-primary/15 text-primary-strong`). Use the plain shade for
fills (dots, chart bars, switches).

| Token            | Light     | Dark      | Usage                                                                   |
| ---------------- | --------- | --------- | ----------------------------------------------------------------------- |
| `accent`         | `#6050ec` | `#7c6efa` | **Brand:** active nav icon, switches "on", focus rings, links, the logo |
| `accent-strong`  | `#4c3cd4` | `#aaa0ff` | Lavender text and links                                                 |
| `primary`        | `#0a8454` | `#46dd8d` | **"OK / normal":** live dot, calibration "ปกติ", success toasts          |
| `primary-strong` | `#06643e` | `#68e8a4` | Green text on a green tint                                              |
| `danger`         | `#cc284e` | `#ff6b81` | Fall alert, delete, fall chart bars, "falls today" when > 0             |
| `danger-strong`  | `#ac1a3c` | `#ff92a2` | Red text on a red tint                                                  |
| `warning`        | `#e08228` | `#ff9f59` | "ควรปรับเทียบใหม่" fills and counter badge                                 |
| `warning-strong` | `#924604` | `#ffb278` | Amber text                                                              |
| `info`           | `#1c78be` | `#6ebefa` | Info notices, privacy note icon                                         |
| `secondary`      | `#626a88` | `#8c94b4` | Neutral badges, "ยังไม่ได้ปรับเทียบ"                                         |

---

## 3. Typography

Font stack (`font-sans` and `font-brand`): `'Figtree', 'IBM Plex Sans Thai', system-ui, sans-serif`.
Figtree has no Thai letters, so Thai text falls through to IBM Plex Sans Thai. Both are loaded in
`app/layout.js` with `next/font/google`. Headings use `font-brand`.
Never set a negative `letter-spacing` on Thai text: it pulls tone marks off their letters.

| Role       | Size                                  | Usage                                  |
| ---------- | ------------------------------------- | -------------------------------------- |
| Logo       | `text-xl font-semibold`               | "FallSense"                            |
| Page title | `.hub-ph h1`                          | The page `<h1>`, on the picture        |
| Dashboard  | 34 px (28 px on phones), medium       | User name and room name on the picture |
| Card title | `text-[17px] font-semibold`           | `components/hub/Card.jsx`, room table  |
| Body       | 15.5 px (set on `body`)               | Table cells, descriptions              |
| Caption    | `text-sm` / 13.5 px `text-ink-subtle` | Second lines, table headers, helpers   |
| Button     | 14.5–15.5 px medium                   | All buttons                            |

---

## 4. Spacing, radii, and layout

| Token          | Value                                                                    | Usage                                                     |
| -------------- | ------------------------------------------------------------------------ | --------------------------------------------------------- |
| Card           | `.sedap-card` = solid `surface`, thin edge, light that follows the mouse | Every card                                                |
| Card radius    | `rounded-card` (16 px)                                                   | Cards. Buttons, inputs and tiles use `rounded-xl` (12 px) |
| Card shadow    | `shadow-card`, `shadow-pop`                                              | Cards; modals                                             |
| Gap            | 12–14 px between cards                                                   |                                                           |
| Control height | `h-11` (44 px), `h-9` inside a table                                     | Buttons, inputs                                           |

> **Glass and `position: fixed`.** An element with `backdrop-filter` (or a kept `transform`) becomes the box
> that fixed children are placed in. Modals, the full-screen heatmap and toasts therefore render through
> `components/Portal.jsx` into `<body>`. Entry animations end on `transform: none` for the same reason.

### 4.1 App shell (signed in)

Styles are in `app/hub.css`. From `lg` (1024 px) the app is a rounded frame that fills the screen: sidebar on the
left, a page area on the right that scrolls by itself. Below `lg` there is no frame and the page scrolls as usual.

- **Sidebar** (`components/Sidebar.jsx`): logo, nav items, fold button, then the signed-in user with the
  **logout** button. It folds to an icon rail (tooltips stay). On phones it is a drawer for admins; users have the
  bottom menu. A violet mark slides to the open page. Numbers show new falls (ประวัติการล้ม) and bathrooms to
  recalibrate (ข้อมูลห้องน้ำ).
  The dot on the avatar is green while the live connection works.
- **Topbar** (`components/Topbar.jsx`): tools only, top right on the picture: desktop notifications (while undecided),
  alarm sound, the new-fall bell and the theme slider. A chip "ยังไม่ได้รับแจ้งเตือนสด…" appears only while the live
  connection is down. It does not show sensor or ai-service health.
- **Page header** (`components/PageHeader.jsx`): every page except the dashboards. Title and one line on the picture, then
  a short note (how many items) on the left and the page's buttons on the right.

### 4.2 Dashboards

Two columns when the page area is 1020 px or wider, else one (container queries).

- **Both:** `HubHero` (moving picture, greeting, one status line, the chosen bathroom with ‹ ›)
  and `RoomTable`. Choosing a row changes the picture; a new fall chooses its bathroom and turns the light
  red. Row colours come from fall events, not from the sensors.
- **Admin `/admin`:** right column: calibration dial with the baseline button, falls, Wi-Fi signal and Tx/Rx (**mock
  data, always labelled "ข้อมูลจำลอง"**), shortcuts. Below: falls per day beside falls by day and time (each with its own
  period, one house filter), latest falls beside the calibration ring.
- **User `/home`:** the table has the email switch of each watched bathroom. Right column: days without a fall, falls,
  1669 and first aid, alarm sound. Below: falls per day, falls by day and time, latest falls.

### 4.3 Login

- The logo, the headline "รู้ทันทีเมื่อมีคนล้มในห้องน้ำ" and the theme slider lie on the moving picture; the form asks for the
  username or email and the password. **No sign-up link** (admins create all accounts). On phones the picture is a strip
  above the form.

---

## 5. Components

### 5.1 Buttons

| Variant       | Class                                                                                 | When                                  |
| ------------- | ------------------------------------------------------------------------------------- | ------------------------------------- |
| Primary       | `.sedap-btn-primary` (violet gradient, white text, a light sweeps across on hover)    | Main action (เข้าสู่ระบบ, บันทึก, เพิ่มข้อมูล) |
| Outline       | `.sedap-btn-outline` (`bg-subtle`)                                                    | Secondary actions, buttons in tables  |
| Destructive   | `bg-danger text-on-danger`                                                            | Delete, turn an account off           |
| Icon          | `.icon-act` in tables and windows, `.icon-btn` on the picture, both with `aria-label` |                                       |
| Period switch | `components/PeriodSwitch.jsx` (`role="radiogroup"`, violet mark slides to the choice) | Chart period                          |

### 5.2 Status

`components/StatusText.jsx`: a colored dot and words, no filled pill. Tones: `ok`, `warn`, `bad`, `accent`, `off`.
Used by `ReviewBadge`, `CalibrationBadge` and the tables. Color never stands alone: the words say the same.

### 5.3 Cards

`components/hub/Card.jsx` (title, one line under it, tools on the right) for page cards and
`components/hub/SideCard.jsx` for the right column of the dashboards.

### 5.4 Tables

- `.card-table` inside a `.sedap-card`: search and filters above, plain header in `ink-subtle`, thin lines between rows.
- When its card is narrower than 800 px each row becomes a small block with labels (`data-label`). Falls
  (`.fall-cards`) stay a table down to 690 px.
- Loading, error and empty rows: `components/TableStates.jsx`. Pages: `components/Pagination.jsx`.

### 5.5 Alert banner (real-time fall over SSE)

`components/falls/FallAlertBanner.jsx`: a solid red bar (`.hub-alert`) that pops in,
with the bathroom and house, the time and confidence, a button to open the event (users also get "วิธีช่วยเหลือ")
and a close button ("ปิดการแจ้งเตือนนี้"). It shows on every page. At the same time
(`lib/alert-effects.js`): an alarm (three two-tone beeps; browsers allow it only after the user has clicked the
page once), a desktop notification when the tab is not in focus, and a flashing tab title while it is hidden.

### 5.6 Charts

Drawn with CSS and SVG in `components/falls/FallCharts.jsx`, no chart library.

- **Falls per day** (`FallsPerDayChart`): violet bars with the count on top; a day with no falls is a short grey stub.
  One line above compares with the period before.
- **Falls by day and time** (`FallMatrix`): 7 weekdays × 4 parts of the day; a cell opens the events in it. Cells show the count on three steps of `danger`; a cell with no falls is empty `subtle`.
- **Calibration** (`CalibrationDonut`): ring with "ok / total" in the middle; ปกติ `primary`, ควรปรับเทียบใหม่
  `warning`, ยังไม่ได้ปรับเทียบ `secondary`.
- **Side cards** (`components/hub/`): `Dial` (gauge) and `AreaSpark` (small area chart).

---

## 6. Motion

| Where                  | What                                                                                                                                                                   |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Route change           | Page content rises in (`app/admin/template.js`, `app/home/template.js`)                                                                                                |
| Dashboard              | Cards rise in one after another (`.stagger`), numbers count up, tiles lift on hover                                                                                    |
| Picture                | Moves a little against the mouse; city lights, lamp, candle, steam; Wi-Fi waves from the Tx, a dotted line to the Rx (admin and login); zooms in when the room changes |
| Side cards             | Dial and area charts draw themselves; the newest point pulses                                                                                                          |
| Theme slider           | The knob slides, circle reveal of the new theme                                                                                                                        |
| Sidebar                | Folds to a rail; the violet mark slides to the open page                                                                                                               |
| Modals, toasts, banner | Pop in; modal backdrop blurs                                                                                                                                           |
| Bell                   | Badge bumps on a new fall                                                                                                                                              |

Endless animations move only `transform` and `opacity` (the dotted line is the exception). All of it switches off for people whose system asks for reduced motion (`prefers-reduced-motion`).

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
- คู่มือปฐมพยาบาล (`/home/first-aid`)
- บัญชีของฉัน (`/home/profile`)

---

## 8. Date and time display

Store UTC in the database (see `CONVENTIONS.md`). Display in `Asia/Bangkok` using `lib/format.js`.

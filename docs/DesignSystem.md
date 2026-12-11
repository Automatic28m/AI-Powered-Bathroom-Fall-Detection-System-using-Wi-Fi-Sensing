# Design System

Visual and component rules for the **FallSense** Next.js web app. Theme: **"Midnight Sidebar"**: a dark navy
sidebar, light or dark content area, emerald brand color. All UI must use the tokens below. Never write a hex
color in a component: it would not follow dark mode.

---

## 1. Brand and tone

| Item | Value |
|---|---|
| Product name | `FallSense` |
| Tagline | ระบบตรวจจับการล้มอัจฉริยะด้วยคลื่นไวไฟ |
| Logo | Emerald rounded square with a white Wi-Fi icon (`lucide-react` `Wifi`), then "FallSense" in `font-brand` |
| App icon | `web/app/icon.svg` |
| Audience | Thai caregivers (ญาติ/ผู้ดูแล) and system admins (ผู้ดูแลระบบ) |
| Tone | Clean, calm, trustworthy. Clear alert hierarchy when a fall happens. |
| Theme mode | **Light and dark.** The sun/moon button (`components/ThemeToggle.jsx`) in the topbar and on the login page switches it. |
| Language | UI text in Thai. Code, comments, commits in English. |

### 1.1 How light/dark works

- Every color is a CSS variable holding an `R G B` triplet, set in `app/globals.css`: light values on `:root`,
  dark values on `.dark`.
- `tailwind.config.js` maps each token to `rgb(var(--c-<name>) / <alpha-value>)`, so opacity still works:
  `bg-primary/15`.
- `darkMode: 'class'`: dark mode is on when `<html>` has the `dark` class.
- `lib/theme.js` → `THEME_INIT_SCRIPT` runs in `<head>` (from `app/layout.js`) before the first paint. It reads
  `localStorage['fallwatch-theme']` (`light` / `dark`). With nothing saved, it follows the operating system.
  This stops the page flashing the wrong theme.
- Recharts colors use the same variables: `fill="rgb(var(--c-primary))"`.

---

## 2. Color tokens

Use the Tailwind class names on the left. Hex values are for reference only.

### 2.1 Surfaces and borders

| Token (Tailwind) | Light | Dark | Usage |
|---|---|---|---|
| `bg-page` | `#eef1f5` | `#090e16` | Page background |
| `bg-surface` | `#ffffff` | `#111926` | Cards, modals, inputs, topbar buttons |
| `bg-subtle` | `#f4f6f9` | `#182232` | Table header, hover, empty placeholders |
| `border-line` | `#e3e7ee` | `#1f2a3a` | Card borders, input borders, table dividers |
| `border-line-strong` | `#cfd6e0` | `#2c3a4f` | Input hover, vertical dividers |

### 2.2 Text

| Token | Light | Dark | Usage |
|---|---|---|---|
| `text-ink` | `#1c2433` | `#e6edf3` | Body text, page and card headings, KPI numbers |
| `text-ink-muted` | `#3b4456` | `#c4cede` | Form labels, secondary text |
| `text-ink-subtle` | `#626c7d` | `#8a97ab` | Subtitles, timestamps, placeholders, units |
| `text-white` | — | — | Text on primary/danger buttons and on the navy sidebar |

### 2.3 Brand and status

Use the `-strong` shade for **text** on a light tint (`bg-primary/15 text-primary-strong`). Use the plain shade for
fills (buttons, dots, chart bars).

| Token | Light | Dark | Usage |
|---|---|---|---|
| `primary` | `#0e9f6e` | `#10aa78` | Primary buttons, live dot, chart bars, "ปกติ" |
| `primary-strong` | `#0a7a55` | `#3ddc97` | Green text and links, primary button hover |
| `danger` | `#e5484d` | `#ff6b6b` | Fall alert, delete, fall counter badge |
| `danger-strong` | `#b42323` | `#ff9a9a` | Red text on a red tint |
| `warning` | `#e8b400` | `#f5c542` | "ควรปรับเทียบใหม่" fills and counter badge |
| `warning-strong` | `#8a6a00` | `#f5c542` | Amber text |
| `info` | `#2d8fd5` | `#4fb0ec` | Info notices, bathroom stat icon |
| `secondary` | `#5b6a8a` | `#9aa7c0` | Neutral badges, "ยังไม่ได้ปรับเทียบ" |

### 2.4 Sidebar (navy in both modes)

| Token | Light | Dark | Usage |
|---|---|---|---|
| `bg-nav` | `#0f1b2b` | `#0b121e` | Sidebar, login brand panel |
| `bg-nav-hover` | `#1c2c42` | `#182436` | Active item, hover, user card |
| `text-nav-text` | `#c4cede` | same | Nav item text |
| `text-nav-muted` | `#8a97ab` | same | Section labels, captions |
| `text-emerald-400` | `#34d399` | same | Active icon and its left bar (`shadow-[inset_3px_0_0_#34d399]`) |

---

## 3. Typography

Font stack: `'IBM Plex Sans Thai', system-ui, sans-serif`. Logo and KPI numbers use `font-brand`
(`'Space Grotesk'`, falling back to IBM Plex Sans Thai for Thai). Loaded in `app/layout.js` with `next/font/google`.

| Role | Tailwind | Usage |
|---|---|---|
| Logo | `font-brand text-xl font-bold text-white` (sidebar), `text-3xl` (login) | "FallSense" |
| Page title | `text-2xl font-bold text-ink sm:text-3xl` | The page `<h1>` |
| Card title | `text-base font-bold text-ink` | Card headers |
| Modal title | `text-xl font-semibold text-ink` | Modal headers |
| KPI number | `font-brand text-4xl font-bold leading-none text-ink` + unit `text-xs text-ink-subtle` | Stat cards |
| Body | `text-sm text-ink` | Table cells, descriptions |
| Caption | `text-xs text-ink-subtle` | Timestamps, helper text |
| Label | `text-xs font-medium text-ink-muted` | Form labels |
| Button | `text-sm font-semibold` | All buttons |

---

## 4. Spacing, radii, and layout

| Token | Value | Usage |
|---|---|---|
| Card | `.sedap-card` = `rounded-card border border-line bg-surface p-6 shadow-card` | Every card |
| Card radius | `rounded-card` (16 px) | Cards. Inputs, buttons and icon buttons use `rounded-xl` (12 px). |
| Card shadow | `shadow-card` | A light 1 px shadow; the border does most of the work |
| Section gap | `gap-4` (cards), `space-y-6` (page sections) | |
| Control height | `h-11` / `h-12` (44–48 px) | Buttons, inputs, topbar icon buttons |

### 4.1 App shell (signed in)

```
┌──────────────┬───────────────────────────────────────────────────────┐
│ ▣ FallSense  │  date · time                 ● เชื่อมต่อสด ☾ 🔔 ⚠    │
│   Admin      │  สวัสดี, ชื่อ                                          │
│              ├───────────────────────────────────────────────────────┤
│ เมนูหลัก      │  Fall alert banner (only when a new fall arrives)    │
│ ▌ภาพรวมระบบ  │  Page title + subtitle + filter                       │
│  ประวัติการล้ม │  Cards…                                              │
│  …           │                                                       │
│ [privacy]    │                                                       │
│ [👤 name ⎋]  │                                                       │
└──────────────┴───────────────────────────────────────────────────────┘
```

- **Sidebar** (`components/Sidebar.jsx`): `bg-nav`, `w-64`, sticky full height on desktop, slide-out drawer on
  mobile. Logo at the top, nav items, privacy note, then the signed-in user card with the **logout** button.
- **Active nav item:** `bg-nav-hover font-semibold text-white` + emerald left bar + `text-emerald-400` icon,
  `aria-current="page"`.
- **Topbar** (`components/Topbar.jsx`): left, the Bangkok date and time over "สวัสดี, <first name>". Right, the
  live pill ("เชื่อมต่อสด" when the page's SSE stream is open **and** the server is listening to the database,
  else amber "กำลังเชื่อมต่อ…"; it does not show sensor or ai-service health), the theme toggle, the new-fall bell
  (red count badge) and, for admins, the recalibration button (amber count badge). All are `size-11 rounded-xl
  border border-line bg-surface` buttons.

### 4.2 Login

- **Left panel** (desktop only, `lg:grid-cols-[minmax(0,34rem)_1fr]`): `bg-nav`, logo, headline with the second
  line in `text-emerald-400`, three check-mark points, footer credit.
- **Right:** a `.sedap-card` with the username/email + password form. **No sign-up link** (admins create all
  accounts). The theme toggle sits in the top right corner.

---

## 5. Components

### 5.1 Buttons

| Variant | Class | When |
|---|---|---|
| Primary | `.sedap-btn-primary` | Main action (เข้าสู่ระบบ, บันทึก, เพิ่มข้อมูล) |
| Outline | `.sedap-btn-outline` | Cancel, secondary actions, "ดู Heatmap" |
| Destructive | `bg-danger text-white hover:bg-danger-strong rounded-xl` | Delete, turn an account off |
| Icon | `size-11 rounded-xl border border-line bg-surface shadow-card hover:bg-subtle` + `aria-label` | Topbar actions |

### 5.2 Badges

```jsx
// Fall
<span className="rounded-full bg-danger/15 px-3 py-1 text-xs font-semibold text-danger-strong">พบการล้ม</span>
// Needs recalibration
<span className="rounded-full bg-warning/15 px-3 py-1 text-xs font-semibold text-warning-strong">ควรปรับเทียบใหม่</span>
// Normal / alerts on
<span className="rounded-full bg-primary/15 px-3 py-1 text-xs font-semibold text-primary-strong">เปิดการแจ้งเตือน</span>
// Off
<span className="rounded-full bg-secondary/15 px-3 py-1 text-xs font-semibold text-secondary">ปิดการใช้งาน</span>
```

### 5.3 Stat cards (KPI)

```jsx
<div className="sedap-card p-5">
  <div className="flex items-start justify-between gap-3">
    <p className="text-sm text-ink-subtle">เหตุการณ์ล้มวันนี้</p>
    <span className="flex size-10 items-center justify-center rounded-xl bg-danger/15 text-danger-strong">
      <AlertTriangle className="size-5" />
    </span>
  </div>
  <p className="mt-2 flex items-baseline gap-2">
    <span className="font-brand text-4xl font-bold leading-none text-danger-strong">2</span>
    <span className="text-xs text-ink-subtle">ครั้ง</span>
  </p>
</div>
```

The number is `text-ink`, except "ล้มวันนี้" (`text-danger-strong`) and "ควรปรับเทียบใหม่" (`text-warning-strong`).

### 5.4 Tables

- Inside a `.sedap-card p-0`.
- Header: `bg-subtle/60 text-xs font-semibold text-ink-muted uppercase`
- Row hover: `hover:bg-subtle/50`
- Pagination: `?page=1&pageSize=20` (see `CONVENTIONS.md`).

### 5.5 Alert banner (real-time fall over SSE)

```jsx
<div className="flex items-start gap-3 rounded-xl border border-danger/30 bg-danger/10 p-4 shadow-card">
  <AlertTriangle className="mt-0.5 size-5 shrink-0 text-danger-strong" />
  <div className="flex-1">
    <p className="text-sm font-bold text-danger-strong">พบการล้ม — ห้องน้ำ A, บ้านสมชาย</p>
    <p className="mt-0.5 text-xs text-danger-strong">14:32:01 น. · ความเชื่อมั่น 91%</p>
  </div>
  <button className="text-xs font-semibold text-danger-strong hover:underline">ดู Heatmap</button>
</div>
```

---

## 6. Navigation structure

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

## 7. Date and time display

Store UTC in the database (see `CONVENTIONS.md`). Display in `Asia/Bangkok` using `lib/format.js`.

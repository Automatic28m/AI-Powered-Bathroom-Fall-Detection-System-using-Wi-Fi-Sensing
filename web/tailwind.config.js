/** @type {import('tailwindcss').Config} */

// Every color is a CSS variable (an "R G B" triplet set in app/globals.css), so one
// class works in light and dark mode and still takes opacity: bg-primary/15.
/** @param {string} name */
const v = (name) => `rgb(var(--c-${name}) / <alpha-value>)`

module.exports = {
  content: ['./app/**/*.{js,jsx}', './components/**/*.{js,jsx}'],
  // Dark mode follows the "dark" class on <html>, set by ThemeToggle (see app/layout.js)
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        // Wix Madefor Display has no Thai letters, so Thai text falls through to IBM Plex Sans Thai
        sans: ['var(--font-wix)', 'var(--font-plex-thai)', 'system-ui', 'sans-serif'],
        brand: ['var(--font-wix)', 'var(--font-plex-thai)', 'sans-serif'],
      },
      colors: {
        page: v('page'),
        surface: v('surface'),
        subtle: v('subtle'),
        line: { DEFAULT: v('line'), strong: v('line-strong') },
        ink: { DEFAULT: v('ink'), muted: v('ink-muted'), subtle: v('ink-subtle') },
        // primary = "ok / normal" (teal green): calibration ok, live, success
        primary: { DEFAULT: v('primary'), strong: v('primary-strong') },
        // accent = brand lavender: active menu, switches, focus rings, links
        accent: { DEFAULT: v('accent'), strong: v('accent-strong') },
        danger: { DEFAULT: v('danger'), strong: v('danger-strong') },
        warning: { DEFAULT: v('warning'), strong: v('warning-strong') },
        info: v('info'),
        secondary: v('secondary'),
        // Text on a filled danger / ink button: white in light mode, dark in dark mode
        'on-danger': v('on-danger'),
        // Tx/Rx device lights (components/bathrooms/DeviceStatus.jsx)
        state: {
          ok: v('state-ok'),
          'ok-bg': v('state-ok-bg'),
          warn: v('state-warn'),
          'warn-bg': v('state-warn-bg'),
          bad: v('state-bad'),
          'bad-bg': v('state-bad-bg'),
          unknown: v('state-unknown'),
          'unknown-bg': v('state-unknown-bg'),
        },
      },
      borderRadius: {
        card: '22px',
      },
      boxShadow: {
        card: '0 1px 0 0 rgb(255 255 255 / 0.5) inset, 0 12px 32px -14px rgb(30 28 70 / 0.22)',
        pop: '0 24px 60px -20px rgb(30 28 70 / 0.35)',
      },
      keyframes: {
        'toast-in': {
          from: { opacity: '0', transform: 'translateY(0.75rem)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'rise-in': {
          from: { opacity: '0', transform: 'translateY(14px)' },
          to: { opacity: '1', transform: 'none' },
        },
        'pop-in': {
          from: { opacity: '0', transform: 'translateY(10px) scale(0.97)' },
          to: { opacity: '1', transform: 'none' },
        },
        bump: {
          '0%,100%': { transform: 'scale(1)' },
          '40%': { transform: 'scale(1.25)' },
        },
      },
      animation: {
        'toast-in': 'toast-in 200ms ease-out',
        'fade-in': 'fade-in 150ms ease-out',
        'rise-in': 'rise-in 520ms cubic-bezier(.2,.8,.2,1) both',
        'pop-in': 'pop-in 260ms cubic-bezier(.2,.8,.2,1) both',
        bump: 'bump 420ms ease-out',
      },
    },
  },
  plugins: [],
}

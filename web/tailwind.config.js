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
        sans: ['var(--font-plex-thai)', 'system-ui', 'sans-serif'],
        brand: ['var(--font-grotesk)', 'var(--font-plex-thai)', 'sans-serif'],
      },
      colors: {
        page: v('page'),
        surface: v('surface'),
        subtle: v('subtle'),
        line: { DEFAULT: v('line'), strong: v('line-strong') },
        ink: { DEFAULT: v('ink'), muted: v('ink-muted'), subtle: v('ink-subtle') },
        primary: { DEFAULT: v('primary'), strong: v('primary-strong') },
        danger: { DEFAULT: v('danger'), strong: v('danger-strong') },
        warning: { DEFAULT: v('warning'), strong: v('warning-strong') },
        info: v('info'),
        secondary: v('secondary'),
        // Sidebar: dark navy in both modes (A2 "Midnight Sidebar")
        nav: {
          DEFAULT: v('nav'),
          hover: v('nav-hover'),
          text: v('nav-text'),
          muted: v('nav-muted'),
        },
      },
      borderRadius: {
        card: '16px',
      },
      boxShadow: {
        card: '0 1px 2px 0 rgb(15 27 43 / 0.06)',
      },
      keyframes: {
        'toast-in': {
          from: { opacity: '0', transform: 'translateY(0.75rem)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
      },
      animation: {
        'toast-in': 'toast-in 200ms ease-out',
        'fade-in': 'fade-in 150ms ease-out',
      },
    },
  },
  plugins: [],
}

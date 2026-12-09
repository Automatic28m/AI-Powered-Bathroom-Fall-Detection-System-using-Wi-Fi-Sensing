// Light/dark theme. The choice is kept in localStorage under THEME_KEY; with no choice
// saved, the page follows the operating system. Only the "dark" class on <html> matters:
// every color in app/globals.css switches on it.

export const THEME_KEY = 'fallwatch-theme'

/** Runs in <head> before the first paint (app/layout.js). Kept tiny and dependency-free. */
export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('${THEME_KEY}');var d=t?t==='dark':window.matchMedia('(prefers-color-scheme: dark)').matches;document.documentElement.classList.toggle('dark',d)}catch(e){}})()`

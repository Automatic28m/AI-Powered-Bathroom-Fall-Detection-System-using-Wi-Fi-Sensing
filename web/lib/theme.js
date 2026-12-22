// Light/dark theme. The choice is kept in localStorage under THEME_KEY; with no choice
// saved, the page follows the operating system. Only the "dark" class on <html> matters:
// every color in app/globals.css switches on it.
// The folded sidebar (icon rail) is kept under RAIL_KEY and shown as <html data-rail>.

export const THEME_KEY = 'fallwatch-theme'
export const RAIL_KEY = 'fallsense-rail'

/** Runs in <head> before the first paint (app/layout.js). Kept tiny and dependency-free. */
export const THEME_INIT_SCRIPT = `(function(){try{var h=document.documentElement;var t=localStorage.getItem('${THEME_KEY}');var d=t?t==='dark':window.matchMedia('(prefers-color-scheme: dark)').matches;h.classList.toggle('dark',d);if(localStorage.getItem('${RAIL_KEY}')==='1')h.setAttribute('data-rail','')}catch(e){}})()`

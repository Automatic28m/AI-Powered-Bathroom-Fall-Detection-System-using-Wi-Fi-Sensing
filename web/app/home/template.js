// Re-mounts on every route change in this section, so each page rises in softly
// (the "rise-in" animation, tailwind.config.js). The animation ends on transform:none,
// so modals inside the page still cover the whole screen.

/** @param {{ children: React.ReactNode }} props */
export default function Template({ children }) {
  return <div className="animate-rise-in">{children}</div>
}

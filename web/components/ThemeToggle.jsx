'use client'

// Light/dark mode button. Reads the current mode from <html class="dark">, which
// THEME_INIT_SCRIPT (lib/theme.js) set before the page painted.
import { useEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import { THEME_KEY } from '@/lib/theme'

/** @param {{ className?: string }} props */
export default function ThemeToggle({ className = '' }) {
  // null until mounted: the server cannot know the saved mode
  const [dark, setDark] = useState(/** @type {boolean | null} */ (null))

  useEffect(() => {
    setDark(document.documentElement.classList.contains('dark'))
  }, [])

  function toggle() {
    const next = !document.documentElement.classList.contains('dark')
    document.documentElement.classList.toggle('dark', next)
    try {
      localStorage.setItem(THEME_KEY, next ? 'dark' : 'light')
    } catch {
      // Private mode or storage blocked: the mode still changes for this page
    }
    setDark(next)
  }

  const label = dark ? 'เปลี่ยนเป็นโหมดสว่าง' : 'เปลี่ยนเป็นโหมดมืด'
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className={`flex size-11 items-center justify-center rounded-xl border border-line bg-surface text-ink-muted shadow-card transition-colors hover:bg-subtle ${className}`}
    >
      {dark ? <Sun className="size-5" /> : <Moon className="size-5" />}
    </button>
  )
}

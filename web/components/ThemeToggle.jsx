'use client'

// Light/dark slider: a violet knob on the moon or the sun (CSS in app/hub.css). In
// browsers with the View Transitions API the new theme spreads out as a circle from the
// button. With no saved choice the page is dark (lib/theme.js).
import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { ChevronRight, Moon, Sun } from 'lucide-react'
import { THEME_KEY } from '@/lib/theme'

/** @param {{ className?: string }} props */
export default function ThemeToggle({ className = '' }) {
  // null until mounted: the server cannot know the saved mode
  const [dark, setDark] = useState(/** @type {boolean | null} */ (null))

  useEffect(() => {
    setDark(document.documentElement.classList.contains('dark'))
  }, [])

  /** @param {React.MouseEvent<HTMLButtonElement>} event */
  function toggle(event) {
    const root = document.documentElement
    const next = !root.classList.contains('dark')
    const apply = () => {
      root.classList.toggle('dark', next)
      try {
        localStorage.setItem(THEME_KEY, next ? 'dark' : 'light')
      } catch {
        // Private mode or storage blocked: the mode still changes for this page
      }
      flushSync(() => setDark(next))
    }

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!document.startViewTransition || reduce) {
      apply()
      return
    }
    const box = event.currentTarget.getBoundingClientRect()
    const x = box.left + box.width / 2
    const y = box.top + box.height / 2
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
    document.startViewTransition(apply).ready.then(() => {
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        {
          duration: 650,
          easing: 'cubic-bezier(.4,0,.2,1)',
          pseudoElement: '::view-transition-new(root)',
        }
      )
    })
  }

  const label = dark ? 'เปลี่ยนเป็นโหมดสว่าง' : 'เปลี่ยนเป็นโหมดมืด'
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className={`hub-theme ${className}`}
    >
      <Moon className="hub-theme-moon size-5" />
      <span className="hub-theme-way" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <ChevronRight key={i} className="size-3.5" />
        ))}
      </span>
      <Sun className="hub-theme-sun size-5" />
    </button>
  )
}

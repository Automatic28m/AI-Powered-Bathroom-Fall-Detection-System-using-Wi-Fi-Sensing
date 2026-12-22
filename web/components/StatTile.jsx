'use client'

// Small number tile (KPI). The number counts up when it first appears or changes.
// `hot` turns the number (only the number) red while it is above 0: "falls today".
import { useEffect, useRef, useState } from 'react'

/**
 * @param {{
 *   label: string,
 *   value: number | undefined,
 *   unit?: string,
 *   icon: React.ComponentType<{ className?: string }>,
 *   tone: string,
 *   hot?: boolean,
 *   children?: React.ReactNode,
 * }} props  tone: classes for the icon chip; children: an extra line under the label
 */
export default function StatTile({ label, value, unit, icon: Icon, tone, hot = false, children }) {
  const shown = useCountUp(value)
  const red = hot && (value ?? 0) > 0
  return (
    <div className="sedap-card group flex flex-col items-start gap-3 p-4 transition-transform duration-300 hover:-translate-y-1 sm:flex-row sm:items-center sm:gap-4 sm:p-5">
      <span
        className={`flex size-10 shrink-0 items-center justify-center rounded-2xl transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6 sm:size-12 ${tone}`}
      >
        <Icon className="size-[22px]" />
      </span>
      <div className="w-full min-w-0">
        <p className="flex items-baseline gap-1.5">
          <span
            className={`font-brand text-[2rem] font-bold leading-none tracking-tight tabular-nums ${
              red ? 'text-danger' : 'text-ink'
            }`}
          >
            {value === undefined ? '—' : shown}
          </span>
          {unit && <span className="text-xs text-ink-subtle">{unit}</span>}
        </p>
        <p className="mt-1.5 text-sm leading-snug text-ink-muted">{label}</p>
        {children}
      </div>
    </div>
  )
}

/** Animates from the previous number to the new one in about 0.6 s. @param {number | undefined} target */
function useCountUp(target) {
  const [shown, setShown] = useState(0)
  const from = useRef(0)
  useEffect(() => {
    if (target === undefined) return undefined
    const start = from.current
    if (start === target || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      from.current = target
      setShown(target)
      return undefined
    }
    const t0 = performance.now()
    let frame = 0
    const step = (/** @type {number} */ t) => {
      const p = Math.min(1, (t - t0) / 600)
      const eased = 1 - (1 - p) ** 3
      setShown(Math.round(start + (target - start) * eased))
      if (p < 1) frame = requestAnimationFrame(step)
      else from.current = target
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [target])
  return shown
}

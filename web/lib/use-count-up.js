'use client'

import { useEffect, useRef, useState } from 'react'

const MS = 800

/**
 * Animates a whole number from the previous value to the new one.
 * @param {number | undefined} target  undefined = still loading
 */
export function useCountUp(target) {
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
      const p = Math.min(1, Math.max(0, (t - t0) / MS))
      const value = Math.round(start + (target - start) * (1 - (1 - p) ** 3))
      // Kept every frame, so a change halfway goes on from the number on screen
      from.current = value
      setShown(value)
      if (p < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [target])
  return shown
}

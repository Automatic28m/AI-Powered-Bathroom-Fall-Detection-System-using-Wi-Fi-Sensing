'use client'

// Bangkok clock for the dashboards
import { useEffect, useState } from 'react'

const TZ = 'Asia/Bangkok'

/**
 * The current time, updated at the start of each minute. null on the server and
 * before the first render in the browser, so server and browser HTML match.
 */
export function useNow() {
  const [now, setNow] = useState(/** @type {Date | null} */ (null))
  useEffect(() => {
    /** @type {ReturnType<typeof setTimeout>} */
    let timer
    const tick = () => {
      const d = new Date()
      setNow(d)
      timer = setTimeout(tick, 60_000 - (d.getTime() % 60_000) + 50)
    }
    tick()
    return () => clearTimeout(timer)
  }, [])
  return now
}

/** Greeting for the time of day @param {Date | null} d */
export function greetingOf(d) {
  if (!d) return 'สวัสดี'
  const h = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: 'numeric', hourCycle: 'h23' }).format(d)
  )
  if (h < 12) return 'สวัสดีตอนเช้า'
  if (h < 17) return 'สวัสดีตอนบ่าย'
  if (h < 21) return 'สวัสดีตอนเย็น'
  return 'สวัสดีตอนค่ำ'
}

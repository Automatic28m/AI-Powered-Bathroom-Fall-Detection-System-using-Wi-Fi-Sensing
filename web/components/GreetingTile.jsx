'use client'

// Big greeting tile at the top of both dashboards (Crestly "Today" tile): Bangkok time,
// "สวัสดีตอนเช้า/บ่าย/เย็น", the date, one status line, and the mascot, which looks
// worried when a fall happened today.
import { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import Mascot from '@/components/Mascot'

const TZ = 'Asia/Bangkok'

/** @param {number} h */
function partOfDay(h) {
  if (h < 12) return 'สวัสดีตอนเช้า'
  if (h < 17) return 'สวัสดีตอนบ่าย'
  if (h < 21) return 'สวัสดีตอนเย็น'
  return 'สวัสดีตอนค่ำ'
}

/**
 * @param {{
 *   name: string,
 *   alert?: boolean,
 *   status: React.ReactNode,
 *   className?: string,
 * }} props  alert: a fall today (red line, worried mascot)
 */
export default function GreetingTile({ name, alert = false, status, className = '' }) {
  const now = useNow()
  const hour = now
    ? Number(
        new Intl.DateTimeFormat('en-GB', {
          timeZone: TZ,
          hour: 'numeric',
          hourCycle: 'h23',
        }).format(now)
      )
    : 9
  const time = now
    ? new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(
        now
      )
    : '--:--'
  const date = now
    ? new Intl.DateTimeFormat('th-TH', { timeZone: TZ, dateStyle: 'full' }).format(now)
    : ' '

  return (
    <section
      className={`sedap-card relative flex items-center gap-4 overflow-hidden p-6 sm:p-7 ${className}`}
    >
      <div className="min-w-0 flex-1">
        <p
          className="font-brand text-6xl font-bold leading-none tracking-[-0.05em] text-ink tabular-nums sm:text-7xl"
          suppressHydrationWarning
        >
          {time}
        </p>
        <p className="mt-4 font-brand text-xl font-bold text-ink">
          {partOfDay(hour)}, {name}
        </p>
        <p className="mt-1 text-sm text-ink-subtle" suppressHydrationWarning>
          {date}
        </p>
        <p
          className={`mt-4 inline-flex max-w-full items-start gap-2 rounded-2xl px-3.5 py-2.5 text-sm ${
            alert ? 'bg-danger/10 text-danger-strong' : 'bg-subtle/80 text-ink-muted'
          }`}
        >
          {alert ? (
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          ) : (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary-strong" />
          )}
          <span>{status}</span>
        </p>
      </div>
      <Mascot
        mood={alert ? 'worried' : 'happy'}
        className="hidden w-32 shrink-0 sm:block xl:w-36"
        label={alert ? 'น้องเวฟกังวล: วันนี้มีการล้ม' : 'น้องเวฟ: ทุกอย่างปกติ'}
      />
    </section>
  )
}

/** Current time, updated at the start of each minute; null until mounted. */
function useNow() {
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

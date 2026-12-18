'use client'

// Bathroom status cards on the admin dashboard (like Figure 3.8 in the report):
// one card per bathroom with its latest fall and calibration status.
// The colour comes from fall events only. It does NOT say whether the sensor is online.
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, ShowerHead } from 'lucide-react'
import CalibrationBadge from '@/components/bathrooms/CalibrationBadge'
import { formatAgo } from '@/lib/fall-display'

const SHOWN = 8
const RECENT_MS = 10 * 60 * 1000

/**
 * @typedef {object} BathroomStatus
 * @property {number} id
 * @property {string} name
 * @property {{ id: number, name: string }} house
 * @property {import('@/lib/bathrooms').Calibration} calibration
 * @property {string | null} lastFallAt
 * @property {number} fallsInPeriod
 */

const TONES = {
  recent: {
    label: 'เพิ่งพบการล้ม',
    card: 'border-danger/50 bg-danger/5',
    dot: 'bg-danger',
    text: 'text-danger-strong',
  },
  today: {
    label: 'มีการล้มวันนี้',
    card: 'border-warning/50',
    dot: 'bg-warning',
    text: 'text-warning-strong',
  },
  calm: {
    label: 'ไม่มีการล้มวันนี้',
    card: 'border-line',
    dot: 'bg-primary',
    text: 'text-primary-strong',
  },
}

/** @param {BathroomStatus} b @param {Date} now */
function toneOf(b, now) {
  if (!b.lastFallAt) return 'calm'
  const at = new Date(b.lastFallAt)
  if (now.getTime() - at.getTime() < RECENT_MS) return 'recent'
  const day = (/** @type {Date} */ d) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(d)
  return day(at) === day(now) ? 'today' : 'calm'
}

/** @param {{ bathrooms: BathroomStatus[] | undefined, days: number }} props */
export default function BathroomStatusGrid({ bathrooms, days }) {
  const now = useMinuteClock()

  // Bathrooms with the newest fall first, then the rest by house and name
  const sorted = (bathrooms ?? []).slice().sort((a, b) => {
    if (a.lastFallAt && b.lastFallAt) return b.lastFallAt.localeCompare(a.lastFallAt)
    if (a.lastFallAt) return -1
    if (b.lastFallAt) return 1
    return 0
  })

  return (
    <section className="sedap-card">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="font-brand text-base font-bold text-ink">สถานะห้องน้ำ</h2>
          <p className="mt-0.5 text-xs text-ink-subtle">
            สีบอกการล้มล่าสุดของแต่ละห้อง (ไม่ใช่สถานะการเชื่อมต่อของเซนเซอร์)
          </p>
        </div>
        {sorted.length > SHOWN && (
          <Link
            href="/admin/bathrooms"
            className="inline-flex items-center gap-1 text-sm font-semibold text-accent-strong hover:underline"
          >
            ดูทั้งหมด {sorted.length} ห้อง <ArrowRight className="size-4" />
          </Link>
        )}
      </div>

      {!bathrooms && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-36 animate-pulse rounded-2xl bg-subtle" />
          ))}
        </div>
      )}

      {bathrooms && bathrooms.length === 0 && (
        <p className="py-8 text-center text-sm text-ink-subtle">
          ยังไม่มีห้องน้ำในระบบ{' '}
          <Link
            href="/admin/bathrooms"
            className="font-semibold text-primary-strong hover:underline"
          >
            เพิ่มห้องน้ำ
          </Link>
        </p>
      )}

      {bathrooms && bathrooms.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {sorted.slice(0, SHOWN).map((b) => {
            const tone = TONES[toneOf(b, now)]
            return (
              <li
                key={b.id}
                className={`flex flex-col gap-3 rounded-2xl border bg-surface/70 p-4 transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-card ${tone.card}`}
              >
                <div className="flex items-start gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-accent/15 text-accent-strong">
                    <ShowerHead className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-ink">{b.name}</p>
                    <p className="truncate text-xs text-ink-subtle">{b.house.name}</p>
                  </div>
                </div>
                <p className={`flex items-center gap-2 text-sm font-semibold ${tone.text}`}>
                  <span className="relative flex size-2.5">
                    {tone === TONES.recent && (
                      <span className="absolute inline-flex size-full animate-ping rounded-full bg-danger opacity-70" />
                    )}
                    <span className={`relative inline-flex size-2.5 rounded-full ${tone.dot}`} />
                  </span>
                  {tone.label}
                </p>
                <dl className="space-y-1 text-xs text-ink-subtle">
                  <div className="flex justify-between gap-2">
                    <dt>ล้มล่าสุด</dt>
                    <dd className="font-medium text-ink-muted" suppressHydrationWarning>
                      {b.lastFallAt ? formatAgo(b.lastFallAt, now) : 'ยังไม่เคย'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt>{days} วันล่าสุด</dt>
                    <dd className="font-medium text-ink-muted">{b.fallsInPeriod} ครั้ง</dd>
                  </div>
                </dl>
                <div className="mt-auto">
                  <CalibrationBadge calibration={b.calibration} />
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/** The current time, updated every minute, so "5 นาทีที่แล้ว" stays correct. */
function useMinuteClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])
  return now
}

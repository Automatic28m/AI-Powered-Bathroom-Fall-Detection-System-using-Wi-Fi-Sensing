// /api/stats/falls?days=7: numbers for the admin dashboard (WA-16). Admin only.
//   series        falls per Bangkok day for the last `days` days, today included,
//                 days with no falls included as 0 (for the chart)
//   totals        falls today and in the period, houses, bathrooms
//   calibration   bathrooms per calibration status (WA-11), for the status donut
//   bathrooms     each bathroom with its house, calibration status, last fall and
//                 falls in the period, for the bathroom status cards
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { withApi } from '@/lib/api'
import { calibrationOf, getRecalibrationMonths } from '@/lib/bathrooms'
import { requireApiRole } from '@/lib/session'
import { fallStatsQuerySchema } from '@/lib/validators/fall-event'

/** "YYYY-MM-DD" of a moment, in Bangkok time */
const bangkokDay = (/** @type {Date} */ d) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(d)

/** UTC moment when a Bangkok day starts @param {string} day */
const startOfBangkokDay = (day) => new Date(`${day}T00:00:00+07:00`)

export const GET = withApi(async (request) => {
  await requireApiRole('admin')
  const params = new URL(request.url).searchParams
  const { days } = fallStatsQuerySchema.parse({ days: params.get('days') || undefined })

  const today = bangkokDay(new Date())
  const todayStart = startOfBangkokDay(today)
  const firstStart = new Date(todayStart)
  firstStart.setUTCDate(firstStart.getUTCDate() - (days - 1))
  // Bangkok has no daylight saving, so every day is exactly 24 h
  const dayList = Array.from({ length: days }, (_, i) =>
    bangkokDay(new Date(firstStart.getTime() + i * 86_400_000 + 3_600_000))
  )

  const [rows, houses, bathrooms, months, lastFalls, periodFalls] = await Promise.all([
    /** @type {Promise<{ day: string, count: number }[]>} */ (
      db.$queryRaw`
        SELECT to_char(detected_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD') AS day,
               count(*)::int AS count
        FROM fall_events
        WHERE detected_at >= ${firstStart}
        GROUP BY 1`
    ),
    db.house.count(),
    db.bathroom.findMany({
      select: {
        id: true,
        name: true,
        lastCalibratedAt: true,
        house: { select: { id: true, name: true } },
      },
      orderBy: [{ house: { name: 'asc' } }, { name: 'asc' }],
    }),
    getRecalibrationMonths(),
    db.fallEvent.groupBy({ by: ['bathroomId'], _max: { detectedAt: true } }),
    db.fallEvent.groupBy({
      by: ['bathroomId'],
      where: { detectedAt: { gte: firstStart } },
      _count: { _all: true },
    }),
  ])

  const byDay = new Map(rows.map((r) => [r.day, r.count]))
  const series = dayList.map((day) => ({ day, count: byDay.get(day) ?? 0 }))

  const lastFallOf = new Map(lastFalls.map((r) => [r.bathroomId, r._max.detectedAt]))
  const periodCountOf = new Map(periodFalls.map((r) => [r.bathroomId, r._count._all]))
  const calibration = { ok: 0, due: 0, never: 0 }
  const bathroomStatus = bathrooms.map((b) => {
    const cal = calibrationOf(b.lastCalibratedAt, months)
    calibration[cal.status] += 1
    return {
      id: b.id,
      name: b.name,
      house: b.house,
      calibration: cal,
      lastFallAt: lastFallOf.get(b.id) ?? null,
      fallsInPeriod: periodCountOf.get(b.id) ?? 0,
    }
  })

  return NextResponse.json({
    days,
    series,
    totals: {
      today: byDay.get(today) ?? 0,
      period: series.reduce((sum, d) => sum + d.count, 0),
      houses,
      bathrooms: bathrooms.length,
    },
    calibration,
    bathrooms: bathroomStatus,
  })
})

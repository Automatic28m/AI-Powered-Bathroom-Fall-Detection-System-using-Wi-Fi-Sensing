// /api/stats/falls?days=30: numbers for the admin dashboard (WA-16). Admin only.
//   from          first Bangkok day of the period, "YYYY-MM-DD"
//   series        falls per Bangkok day for the last 30 days, whatever `days` is: the chart
//                 shows the end of it, so its period changes without a new request
//   earlier       the same for the 30 days before those, to compare a period with the last one
//   matrix        falls in the last `days` days, today included, by Bangkok weekday ×
//                 6-hour slot: 7 rows (Monday first) of 4 counts (00–06, … 18–24)
//   totals        falls today (every house) and in the period, houses, bathrooms
//   calibration   bathrooms per calibration status (WA-11), for the status donut
//   bathrooms     each bathroom with its house, calibration status, last fall and
//                 falls in the period, for the bathroom status cards
// ?houseId= &bathroomId= narrow the charts only: series, matrix and totals.period.
// Falls the family marked as a false alarm are left out of every number.
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { withApi } from '@/lib/api'
import { calibrationOf, getRecalibrationMonths } from '@/lib/bathrooms'
import { COUNTED_FALLS } from '@/lib/fall-events'
import { bangkokPeriod, fallMatrix, fallsPerDay, startOfBangkokDay } from '@/lib/fall-stats'
import { requireApiRole } from '@/lib/session'
import { fallStatsQuerySchema, MATRIX_DAYS } from '@/lib/validators/fall-event'

export const GET = withApi(async (request) => {
  await requireApiRole('admin')
  const params = new URL(request.url).searchParams
  const { days, houseId, bathroomId } = fallStatsQuerySchema.parse({
    days: params.get('days') || undefined,
    houseId: params.get('houseId') || undefined,
    bathroomId: params.get('bathroomId') || undefined,
  })

  const { today, start: firstStart, dayList } = bangkokPeriod(days)
  const shown = Math.max(...MATRIX_DAYS)

  const [twoPeriods, matrix, todayCount, houses, bathrooms, months, lastFalls, periodFalls] =
    await Promise.all([
      fallsPerDay(shown * 2, { houseId, bathroomId }),
      fallMatrix({ since: firstStart, houseId, bathroomId }),
      db.fallEvent.count({
        where: { AND: [COUNTED_FALLS, { detectedAt: { gte: startOfBangkokDay(today) } }] },
      }),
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
      db.fallEvent.groupBy({
        by: ['bathroomId'],
        where: COUNTED_FALLS,
        _max: { detectedAt: true },
      }),
      db.fallEvent.groupBy({
        by: ['bathroomId'],
        where: { AND: [COUNTED_FALLS, { detectedAt: { gte: firstStart } }] },
        _count: { _all: true },
      }),
    ])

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
    from: dayList[0],
    series: twoPeriods.slice(-shown),
    earlier: twoPeriods.slice(0, shown),
    matrix,
    totals: {
      today: todayCount,
      period: matrix.flat().reduce((sum, n) => sum + n, 0),
      houses,
      bathrooms: bathrooms.length,
    },
    calibration,
    bathrooms: bathroomStatus,
  })
})

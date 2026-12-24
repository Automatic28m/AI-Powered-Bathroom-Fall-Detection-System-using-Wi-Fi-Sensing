// /api/me/stats/falls?days=30: the day × time matrix of the user's own house (WU-2).
// User only. A user with no house gets an all-zero matrix.
//   days     7, 14 or 30
//   from     first Bangkok day of the period, "YYYY-MM-DD"
//   matrix   7 rows (Monday first) of 4 counts (00–06, … 18–24), Bangkok time
//   total    falls in the period, false alarms left out
//   series   falls per Bangkok day for the last 30 days, whatever `days` is, oldest first
//   earlier  the same for the 30 days before those
//   lastFallAt  the newest counted fall of the house, whenever it was, or null
//   bathrooms   the house's bathrooms, each with its last fall and falls in the period
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { withApi } from '@/lib/api'
import { COUNTED_FALLS } from '@/lib/fall-events'
import { bangkokPeriod, fallMatrix, fallsPerDay } from '@/lib/fall-stats'
import { requireApiRole } from '@/lib/session'
import { MATRIX_DAYS, myFallStatsQuerySchema } from '@/lib/validators/fall-event'

export const GET = withApi(async (request) => {
  const user = await requireApiRole('user')
  const params = new URL(request.url).searchParams
  const { days } = myFallStatsQuerySchema.parse({ days: params.get('days') || undefined })

  const { start, dayList } = bangkokPeriod(days)
  const shown = Math.max(...MATRIX_DAYS)
  // Same rule as fallScopeOf: no house matches nothing
  const houseId = user.houseId ?? -1
  const inHouse = { bathroom: { houseId } }
  const [matrix, twoPeriods, rooms, lastFalls, periodFalls] = await Promise.all([
    fallMatrix({ since: start, houseId }),
    fallsPerDay(shown * 2, { houseId }),
    db.bathroom.findMany({ where: { houseId }, select: { id: true }, orderBy: { name: 'asc' } }),
    db.fallEvent.groupBy({
      by: ['bathroomId'],
      where: { AND: [COUNTED_FALLS, inHouse] },
      _max: { detectedAt: true },
    }),
    db.fallEvent.groupBy({
      by: ['bathroomId'],
      where: { AND: [COUNTED_FALLS, inHouse, { detectedAt: { gte: start } }] },
      _count: { _all: true },
    }),
  ])
  const lastFallOf = new Map(lastFalls.map((r) => [r.bathroomId, r._max.detectedAt]))
  const periodCountOf = new Map(periodFalls.map((r) => [r.bathroomId, r._count._all]))
  const times = lastFalls.flatMap((r) => (r._max.detectedAt ? [r._max.detectedAt.getTime()] : []))

  return NextResponse.json({
    days,
    from: dayList[0],
    matrix,
    total: matrix.flat().reduce((sum, n) => sum + n, 0),
    series: twoPeriods.slice(-shown),
    earlier: twoPeriods.slice(0, shown),
    lastFallAt: times.length ? new Date(Math.max(...times)) : null,
    bathrooms: rooms.map((b) => ({
      id: b.id,
      lastFallAt: lastFallOf.get(b.id) ?? null,
      fallsInPeriod: periodCountOf.get(b.id) ?? 0,
    })),
  })
})

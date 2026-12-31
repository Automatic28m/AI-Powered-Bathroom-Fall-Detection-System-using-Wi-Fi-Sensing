// /api/me/bathrooms: GET the bathrooms the logged-in user watches, for /home/bathrooms.
// User only. Each room:
//   id, name, alertsEnabled   the user's own email switch (WU-3)
//   lastCalibratedAt, calibration   so the page can say when the sensor was last set up
//   lastFallAt                the newest counted fall, whenever it was, or null
//   fallsIn30Days             counted falls in the last 30 Bangkok days
// Rx MAC and baseline files are left out: only admins need them.
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { withApi } from '@/lib/api'
import { calibrationOf, getRecalibrationMonths } from '@/lib/bathrooms'
import { COUNTED_FALLS } from '@/lib/fall-events'
import { bangkokPeriod } from '@/lib/fall-stats'
import { requireApiRole } from '@/lib/session'

const DAYS = 30

export const GET = withApi(async () => {
  const user = await requireApiRole('user')

  const [watches, months] = await Promise.all([
    db.bathroomWatcher.findMany({
      where: { accountId: user.id },
      select: {
        alertsEnabled: true,
        bathroom: { select: { id: true, name: true, lastCalibratedAt: true } },
      },
      orderBy: { bathroom: { name: 'asc' } },
    }),
    getRecalibrationMonths(),
  ])
  const ids = watches.map((w) => w.bathroom.id)
  const { start } = bangkokPeriod(DAYS)
  const mine = { bathroomId: { in: ids } }
  const [lastFalls, periodFalls] = await Promise.all([
    db.fallEvent.groupBy({
      by: ['bathroomId'],
      where: { AND: [COUNTED_FALLS, mine] },
      _max: { detectedAt: true },
    }),
    db.fallEvent.groupBy({
      by: ['bathroomId'],
      where: { AND: [COUNTED_FALLS, mine, { detectedAt: { gte: start } }] },
      _count: { _all: true },
    }),
  ])
  const lastFallOf = new Map(lastFalls.map((r) => [r.bathroomId, r._max.detectedAt]))
  const countOf = new Map(periodFalls.map((r) => [r.bathroomId, r._count._all]))

  return NextResponse.json({
    days: DAYS,
    items: watches.map(({ alertsEnabled, bathroom: b }) => ({
      id: b.id,
      name: b.name,
      alertsEnabled,
      lastCalibratedAt: b.lastCalibratedAt,
      calibration: calibrationOf(b.lastCalibratedAt, months),
      lastFallAt: lastFallOf.get(b.id) ?? null,
      fallsIn30Days: countOf.get(b.id) ?? 0,
    })),
  })
})

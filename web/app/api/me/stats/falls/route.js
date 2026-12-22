// /api/me/stats/falls?days=30: the day × time matrix of the user's own house (WU-2).
// User only. A user with no house gets an all-zero matrix.
//   days     7, 30 or 90
//   from     first Bangkok day of the period, "YYYY-MM-DD"
//   matrix   7 rows (Monday first) of 4 counts (00–06, … 18–24), Bangkok time
//   total    falls in the period, false alarms left out
import { NextResponse } from 'next/server'
import { withApi } from '@/lib/api'
import { bangkokPeriod, fallMatrix } from '@/lib/fall-stats'
import { requireApiRole } from '@/lib/session'
import { myFallStatsQuerySchema } from '@/lib/validators/fall-event'

export const GET = withApi(async (request) => {
  const user = await requireApiRole('user')
  const params = new URL(request.url).searchParams
  const { days } = myFallStatsQuerySchema.parse({ days: params.get('days') || undefined })

  const { start, dayList } = bangkokPeriod(days)
  // Same rule as fallScopeOf: no house matches nothing
  const matrix = await fallMatrix({ since: start, houseId: user.houseId ?? -1 })

  return NextResponse.json({
    days,
    from: dayList[0],
    matrix,
    total: matrix.flat().reduce((sum, n) => sum + n, 0),
  })
})

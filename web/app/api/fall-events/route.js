// /api/fall-events: GET the fall history (WA-16, WU-2), newest first.
// Admin: every house. User: only their own house (fallScopeOf).
// Filters: ?houseId= &bathroomId= &from=YYYY-MM-DD &to=YYYY-MM-DD (Bangkok days)
//          &weekday=1–7 &slot=0–3 (a cell of the day × time matrix, Bangkok time)
//          &counted=1 (leave out false alarms, like the matrix does)
//          &real=1 (leave out seeded and simulated falls)
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { parsePaging, withApi } from '@/lib/api'
import { FALL_EVENT_SELECT, fallScopeOf } from '@/lib/fall-events'
import { fallFiltersWhere, parseFallFilters } from '@/lib/fall-stats'
import { requireApiLogin } from '@/lib/session'

export const GET = withApi(async (request) => {
  const user = await requireApiLogin()
  const params = new URL(request.url).searchParams
  const filters = parseFallFilters(params)
  const { page, pageSize, skip, take } = parsePaging(params)
  const where = { AND: [fallScopeOf(user), await fallFiltersWhere(filters)] }

  const [items, total] = await db.$transaction([
    db.fallEvent.findMany({
      where,
      select: FALL_EVENT_SELECT,
      orderBy: [{ detectedAt: 'desc' }, { id: 'desc' }],
      skip,
      take,
    }),
    db.fallEvent.count({ where }),
  ])

  return NextResponse.json({ items, total, page, pageSize })
})

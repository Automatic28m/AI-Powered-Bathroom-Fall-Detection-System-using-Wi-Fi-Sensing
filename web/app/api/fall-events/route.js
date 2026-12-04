// /api/fall-events: GET the fall history (WA-16, WU-2), newest first.
// Admin: every house. User: only their own house (fallScopeOf).
// Filters: ?houseId= &bathroomId= &from=YYYY-MM-DD &to=YYYY-MM-DD (Bangkok days)
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { parsePaging, withApi } from '@/lib/api'
import { FALL_EVENT_SELECT, fallScopeOf } from '@/lib/fall-events'
import { requireApiLogin } from '@/lib/session'
import { bangkokDayRange } from '@/lib/validators/common'
import { listFallEventsQuerySchema } from '@/lib/validators/fall-event'

export const GET = withApi(async (request) => {
  const user = await requireApiLogin()
  const params = new URL(request.url).searchParams
  const { houseId, bathroomId, from, to } = listFallEventsQuerySchema.parse({
    houseId: params.get('houseId') || undefined,
    bathroomId: params.get('bathroomId') || undefined,
    from: params.get('from') || undefined,
    to: params.get('to') || undefined,
  })
  const { page, pageSize, skip, take } = parsePaging(params)
  const { gte, lt } = bangkokDayRange(from, to)

  /** @type {import('@prisma/client').Prisma.FallEventWhereInput} */
  const where = {
    AND: [
      fallScopeOf(user),
      houseId ? { bathroom: { houseId } } : {},
      bathroomId ? { bathroomId } : {},
      gte || lt ? { detectedAt: { ...(gte ? { gte } : {}), ...(lt ? { lt } : {}) } } : {},
    ],
  }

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

// /api/fall-events/export: GET the fall history as a CSV file. Admin only.
// Same filters as GET /api/fall-events, without paging.
import { db } from '@/lib/db'
import { withApi } from '@/lib/api'
import { FALL_EVENT_SELECT } from '@/lib/fall-events'
import { fallsToCsv } from '@/lib/fall-report'
import { bangkokDay, fallFiltersWhere, parseFallFilters } from '@/lib/fall-stats'
import { requireApiRole } from '@/lib/session'

export const GET = withApi(async (request) => {
  await requireApiRole('admin')
  const filters = parseFallFilters(new URL(request.url).searchParams)
  const falls = await db.fallEvent.findMany({
    where: await fallFiltersWhere(filters),
    select: FALL_EVENT_SELECT,
    orderBy: [{ detectedAt: 'desc' }, { id: 'desc' }],
  })
  return new Response(fallsToCsv(/** @type {any} */ (falls)), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="fallsense-falls-${bangkokDay(new Date())}.csv"`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
})

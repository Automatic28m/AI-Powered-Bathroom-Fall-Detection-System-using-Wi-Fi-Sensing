// /admin/falls/report: the fall history as a printable page (print → save as PDF).
// Same filters as /admin/falls. Lives in its own route group, outside app/admin, so it has
// no menu around it; that also means the role check of app/admin/layout.js doesn't run here.
import { redirect } from 'next/navigation'
import { ZodError } from 'zod'
import FallReport from '@/components/falls/FallReport'
import { db } from '@/lib/db'
import { FALL_EVENT_SELECT } from '@/lib/fall-events'
import { fallFiltersWhere, parseFallFilters } from '@/lib/fall-stats'
import { requirePageRole } from '@/lib/session'

// The browser suggests the title as the PDF's file name
export const metadata = { title: 'รายงานเหตุการณ์การล้ม — FallSense' }

/** @param {{ searchParams: Promise<Record<string, string | string[] | undefined>> }} props */
export default async function FallReportPage({ searchParams }) {
  const user = await requirePageRole('admin')
  const params = new URLSearchParams()
  for (const [key, v] of Object.entries(await searchParams)) {
    const value = Array.isArray(v) ? v[0] : v
    if (value) params.set(key, value)
  }

  let filters
  try {
    filters = parseFallFilters(params)
  } catch (err) {
    if (err instanceof ZodError) redirect('/admin/falls')
    throw err
  }

  const [falls, house, bathroom] = await Promise.all([
    db.fallEvent.findMany({
      where: await fallFiltersWhere(filters),
      select: FALL_EVENT_SELECT,
      orderBy: [{ detectedAt: 'desc' }, { id: 'desc' }],
    }),
    filters.houseId
      ? db.house.findUnique({ where: { id: filters.houseId }, select: { name: true } })
      : null,
    filters.bathroomId
      ? db.bathroom.findUnique({ where: { id: filters.bathroomId }, select: { name: true } })
      : null,
  ])

  return (
    <FallReport
      falls={/** @type {any} */ (falls)}
      filters={filters}
      houseName={house?.name}
      bathroomName={bathroom?.name}
      query={params.toString()}
      createdBy={user.fullName}
    />
  )
}

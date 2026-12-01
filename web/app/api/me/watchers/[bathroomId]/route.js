// /api/me/watchers/:bathroomId: PATCH { alertsEnabled } turns email alerts for one
// watched bathroom on or off (WU-4). User only, and only for their own pairings:
// a bathroom they don't watch gets 404. ai-service reads alerts_enabled on each fall.
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { ApiError, parseId, readJson, withApi } from '@/lib/api'
import { writeAudit } from '@/lib/audit'
import { requireApiRole } from '@/lib/session'
import { updateMyWatcherSchema } from '@/lib/validators/fall-event'

export const PATCH = withApi(async (request, { params }) => {
  const user = await requireApiRole('user')
  const bathroomId = parseId((await params).bathroomId)
  const { alertsEnabled } = updateMyWatcherSchema.parse(await readJson(request))
  const key = { accountId_bathroomId: { accountId: user.id, bathroomId } }

  const watcher = await db.$transaction(async (tx) => {
    const before = await tx.bathroomWatcher.findUnique({
      where: key,
      select: { alertsEnabled: true, bathroom: { select: { name: true } } },
    })
    if (!before) throw new ApiError(404, 'NOT_FOUND', 'คุณไม่ได้ติดตามห้องน้ำนี้')
    const updated = await tx.bathroomWatcher.update({
      where: key,
      data: { alertsEnabled },
      select: { alertsEnabled: true, bathroom: { select: { id: true, name: true } } },
    })
    // Only a real change is logged; pressing the same switch twice writes one row
    if (before.alertsEnabled !== alertsEnabled) {
      await writeAudit(tx, user, 'update', 'bathroom_watcher', `${user.id}:${bathroomId}`, {
        username: user.username,
        bathroomId,
        bathroomName: before.bathroom.name,
        alertsEnabled: { from: before.alertsEnabled, to: alertsEnabled },
      })
    }
    return updated
  })

  return NextResponse.json(watcher)
})

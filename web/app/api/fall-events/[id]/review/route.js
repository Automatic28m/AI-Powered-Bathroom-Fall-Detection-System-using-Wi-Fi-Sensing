// /api/fall-events/:id/review: the family's answer to one detected fall.
//   PUT    { verdict: 'real' | 'false_alarm', note? }  save it, or replace the last one
//   DELETE                                             take it back ("not reviewed yet")
// User only, and only for falls in their own house (another house gets 404). Admins read
// the answer in the fall list but don't give one: only the family knows what happened.
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { ApiError, parseId, readJson, withApi } from '@/lib/api'
import { changesOf, writeAudit } from '@/lib/audit'
import { FALL_EVENT_SELECT, fallScopeOf } from '@/lib/fall-events'
import { requireApiRole } from '@/lib/session'
import { fallReviewSchema } from '@/lib/validators/fall-event'

/**
 * @param {import('@/lib/audit').Tx} tx
 * @param {import('@/lib/session').CurrentUser} user
 * @param {number} id
 */
async function findFall(tx, user, id) {
  const fall = await tx.fallEvent.findFirst({
    where: { AND: [{ id }, fallScopeOf(user)] },
    select: {
      detectedAt: true,
      bathroom: { select: { name: true } },
      review: { select: { verdict: true, note: true } },
    },
  })
  if (!fall) throw new ApiError(404, 'NOT_FOUND', 'ไม่พบเหตุการณ์นี้')
  return fall
}

export const PUT = withApi(async (request, { params }) => {
  const user = await requireApiRole('user')
  const id = parseId((await params).id)
  const input = fallReviewSchema.parse(await readJson(request))

  const event = await db.$transaction(async (tx) => {
    const fall = await findFall(tx, user, id)
    const changes = changesOf(fall.review ?? {}, input)
    // Saving the same answer again changes nothing, so it isn't logged
    if (!fall.review || Object.keys(changes).length > 0) {
      await tx.fallReview.upsert({
        where: { fallEventId: id },
        create: { fallEventId: id, ...input, reviewedById: user.id },
        update: { ...input, reviewedById: user.id },
      })
      await writeAudit(tx, user, fall.review ? 'update' : 'create', 'fall_review', id, {
        bathroomName: fall.bathroom.name,
        detectedAt: fall.detectedAt,
        ...(fall.review ? { verdict: input.verdict, ...changes } : input),
      })
    }
    return tx.fallEvent.findUnique({ where: { id }, select: FALL_EVENT_SELECT })
  })

  return NextResponse.json(event)
})

export const DELETE = withApi(async (_request, { params }) => {
  const user = await requireApiRole('user')
  const id = parseId((await params).id)

  const event = await db.$transaction(async (tx) => {
    const fall = await findFall(tx, user, id)
    if (fall.review) {
      await tx.fallReview.delete({ where: { fallEventId: id } })
      await writeAudit(tx, user, 'delete', 'fall_review', id, {
        bathroomName: fall.bathroom.name,
        detectedAt: fall.detectedAt,
        ...fall.review,
      })
    }
    return tx.fallEvent.findUnique({ where: { id }, select: FALL_EVENT_SELECT })
  })

  return NextResponse.json(event)
})

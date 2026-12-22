// /api/me/profile: GET and PATCH the signed-in user's own details. User only.
// The email is also where fall alerts go, and it can be used to log in.
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { readJson, withApi } from '@/lib/api'
import { changesOf, writeAudit } from '@/lib/audit'
import { requireApiRole } from '@/lib/session'
import { updateProfileSchema } from '@/lib/validators/account'

const PROFILE_SELECT = {
  username: true,
  fullName: true,
  phone: true,
  email: true,
  address: true,
  createdAt: true,
}

export const GET = withApi(async () => {
  const user = await requireApiRole('user')
  const profile = await db.account.findUniqueOrThrow({
    where: { id: user.id },
    select: PROFILE_SELECT,
  })
  return NextResponse.json(profile)
})

export const PATCH = withApi(async (request) => {
  const user = await requireApiRole('user')
  const input = updateProfileSchema.parse(await readJson(request))

  const profile = await db.$transaction(async (tx) => {
    const before = await tx.account.findUniqueOrThrow({
      where: { id: user.id },
      select: PROFILE_SELECT,
    })
    const changes = changesOf(before, input)
    if (Object.keys(changes).length === 0) return before
    const updated = await tx.account.update({
      where: { id: user.id },
      // A new address hasn't been checked by anyone yet
      data: { ...input, ...(changes.email ? { emailVerified: false } : {}) },
      select: PROFILE_SELECT,
    })
    await writeAudit(tx, user, 'update', 'account', user.id, {
      username: user.username,
      ...changes,
    })
    return updated
  })

  return NextResponse.json(profile)
})

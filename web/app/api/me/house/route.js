// /api/me/house: GET the logged-in user's house overview (WU-2, WU-3). User only.
//   house       the user's house, or null when an admin hasn't linked one yet
//   watches     the bathrooms they watch, with their own alerts on/off (WU-3)
//   members     other user accounts in the same house (family)
//   bathroomCount  all bathrooms in the house, watched or not
// Phone numbers and emails of family members are left out on purpose (PDPA).
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { withApi } from '@/lib/api'
import { requireApiRole } from '@/lib/session'

export const GET = withApi(async () => {
  const user = await requireApiRole('user')

  const account = await db.account.findUnique({
    where: { id: user.id },
    select: {
      house: {
        select: {
          id: true,
          name: true,
          address: true,
          _count: { select: { bathrooms: true } },
          accounts: {
            where: { role: 'user', id: { not: user.id } },
            select: { id: true, fullName: true, username: true },
            orderBy: { fullName: 'asc' },
          },
        },
      },
      watchedBathrooms: {
        select: {
          alertsEnabled: true,
          bathroom: { select: { id: true, name: true } },
        },
        orderBy: { bathroom: { name: 'asc' } },
      },
    },
  })

  const house = account?.house ?? null
  return NextResponse.json({
    house: house ? { id: house.id, name: house.name, address: house.address } : null,
    bathroomCount: house?._count.bathrooms ?? 0,
    members: house?.accounts ?? [],
    watches: account?.watchedBathrooms ?? [],
  })
})

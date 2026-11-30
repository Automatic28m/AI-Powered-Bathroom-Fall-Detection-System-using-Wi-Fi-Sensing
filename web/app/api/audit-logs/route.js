// /api/audit-logs: GET the log of additions, edits and deletions (WA-17). Admin only.
// Filters: ?action=create|update|delete &entityType=account|house|bathroom|baseline|bathroom_watcher
//          &q=<who did it, or the name of what changed> &from=YYYY-MM-DD &to=YYYY-MM-DD (Bangkok days)
// The log is read-only: there is no POST, PATCH or DELETE.
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { parsePaging, withApi } from '@/lib/api'
import { requireApiRole } from '@/lib/session'
import { bangkokDayRange, listAuditLogsQuerySchema } from '@/lib/validators/audit'

// details keys that hold the name of the changed thing (see the writeAudit calls)
const NAME_KEYS = ['username', 'name', 'bathroomName', 'houseName']

export const GET = withApi(async (request) => {
  await requireApiRole('admin')
  const params = new URL(request.url).searchParams
  const { action, entityType, q, from, to } = listAuditLogsQuerySchema.parse({
    action: params.get('action') || undefined,
    entityType: params.get('entityType') || undefined,
    q: params.get('q') || undefined,
    from: params.get('from') || undefined,
    to: params.get('to') || undefined,
  })
  const { page, pageSize, skip, take } = parsePaging(params)
  const { gte, lt } = bangkokDayRange(from, to)

  /** @type {import('@prisma/client').Prisma.AuditLogWhereInput} */
  const where = {
    ...(action ? { action } : {}),
    ...(entityType ? { entityType } : {}),
    ...(gte || lt ? { createdAt: { ...(gte ? { gte } : {}), ...(lt ? { lt } : {}) } } : {}),
    ...(q
      ? {
          OR: [
            // Who did it. actorUsername is kept even after the admin is deleted.
            { details: { path: ['actorUsername'], string_contains: q.toLowerCase() } },
            // What it was done to. An update that renames stores { from, to }, so
            // match the old and the new name too.
            ...NAME_KEYS.flatMap((key) => [
              { details: { path: [key], string_contains: q } },
              { details: { path: [key, 'from'], string_contains: q } },
              { details: { path: [key, 'to'], string_contains: q } },
            ]),
            { entityId: q },
          ],
        }
      : {}),
  }

  const [rows, total] = await db.$transaction([
    db.auditLog.findMany({
      where,
      select: {
        id: true,
        action: true,
        entityType: true,
        entityId: true,
        details: true,
        createdAt: true,
        actor: { select: { id: true, username: true, fullName: true } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip,
      take,
    }),
    db.auditLog.count({ where }),
  ])

  return NextResponse.json({ items: rows, total, page, pageSize })
})

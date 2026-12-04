// /api/fall-events/:id/heatmap: GET the DAPD heatmap PNG of one fall (WA-16, WU-2).
// Heatmaps are never in public/: every request checks that the account may see
// that bathroom (Design.md §7). A user asking for another house gets 404, so ids
// of other houses can't be probed.
import { readFile } from 'node:fs/promises'
import { db } from '@/lib/db'
import { ApiError, parseId, withApi } from '@/lib/api'
import { fallScopeOf, heatmapFile } from '@/lib/fall-events'
import { requireApiLogin } from '@/lib/session'

export const GET = withApi(async (_request, { params }) => {
  const user = await requireApiLogin()
  const id = parseId((await params).id)

  const event = await db.fallEvent.findFirst({
    where: { AND: [{ id }, fallScopeOf(user)] },
    select: { heatmapPath: true },
  })
  if (!event) throw new ApiError(404, 'NOT_FOUND', 'ไม่พบเหตุการณ์นี้')

  const file = heatmapFile(event.heatmapPath)
  if (!file) throw new ApiError(404, 'HEATMAP_MISSING', 'ไม่พบไฟล์ภาพ Heatmap')
  let bytes
  try {
    bytes = await readFile(file)
  } catch {
    throw new ApiError(404, 'HEATMAP_MISSING', 'ไม่พบไฟล์ภาพ Heatmap')
  }

  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': 'image/png',
      // The image of an event never changes, but it's private to this account
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  })
})

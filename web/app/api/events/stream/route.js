// /api/events/stream: Server-Sent Events, one new message per fall (WA-16, WU-2).
// Logged in only. An admin gets every fall; a user only falls in their own house.
//   event: fall
//   id:    <fall_event id>
//   data:  FallEventItem as JSON (same shape as GET /api/fall-events)
//   event: status
//   data:  { "live": true | false }  whether the server is really listening to the
//          database. Sent first and on every change; the page shows "live" only when true.
// A comment line is sent every 25 s so proxies (Cloudflare Tunnel) keep it open.
// `no-transform` stops Next.js from gzipping (and so buffering) the stream.
import { db } from '@/lib/db'
import { withApi } from '@/lib/api'
import { canSeeFall } from '@/lib/fall-events'
import { subscribeFalls } from '@/lib/fall-stream'
import { requireApiLogin } from '@/lib/session'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const PING_MS = 25_000

export const GET = withApi(async (request) => {
  const user = await requireApiLogin()
  const encoder = new TextEncoder()
  /** @type {() => void} */
  let cleanup = () => {}

  const stream = new ReadableStream({
    start(controller) {
      let closed = false
      /** @param {string} text */
      const send = (text) => {
        if (closed) return
        try {
          controller.enqueue(encoder.encode(text))
        } catch {
          cleanup()
        }
      }

      /** @param {boolean} live */
      const sendStatus = (live) => send(`event: status\ndata: ${JSON.stringify({ live })}\n\n`)
      // The browser waits 5 s before reconnecting after the stream drops
      send('retry: 5000\n: connected\n\n')

      const unsubscribe = subscribeFalls(async (event) => {
        // Falls are rare, so read the account again each time: a user who was
        // turned off (WA-5), deleted, or moved to another house (WA-13) stops
        // getting the other house's falls without waiting for a reconnect.
        const now = await db.account
          .findUnique({ where: { id: user.id }, select: { isActive: true, houseId: true } })
          .catch(() => null)
        if (!now?.isActive) {
          cleanup()
          return
        }
        if (!canSeeFall({ ...user, houseId: now.houseId }, event)) return
        send(`event: fall\nid: ${event.id}\ndata: ${JSON.stringify(event)}\n\n`)
      }, sendStatus)
      const ping = setInterval(() => send(': ping\n\n'), PING_MS)

      cleanup = () => {
        if (closed) return
        closed = true
        clearInterval(ping)
        unsubscribe()
        try {
          controller.close()
        } catch {
          // already closed by the client
        }
      }
      request.signal.addEventListener('abort', cleanup)
    },
    cancel() {
      cleanup()
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  })
})
